"""LangGraph agent: topic_guard -> agent <-> tools -> END (respond / fallback done in run_chat).

Step 6 adds: detect_language node (full), number_guard before respond.
"""
import logging
from typing import Annotated, Optional, TypedDict

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode

from agent.guards import topic_guard
from agent.language import detect
from agent.llm import get_llm
from agent.places import find_lot_and_gouv
from agent.prompts import REFUSAL, afi_contact, fallback_text, system_prompt
from agent.tools import DB_ERROR, NOT_FOUND, TOOLS
from app.config import get_settings
from app.schemas import Source
from app.tags import parse_tags

log = logging.getLogger(__name__)
MAX_TOOL_ROUNDS = 4


class State(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    hints: str
    topic: str
    rounds: int


# ---------- nodes ----------


def guard_node(state: State) -> dict:
    last = state["messages"][-1].content
    return {"topic": topic_guard(last if isinstance(last, str) else str(last))}


def agent_node(state: State) -> dict:
    llm = get_llm(with_tools=True)
    reply = llm.invoke([SystemMessage(system_prompt(state["hints"]))] + state["messages"])
    return {"messages": [reply], "rounds": state.get("rounds", 0) + 1}


def after_guard(state: State) -> str:
    return END if state["topic"] == "off" else "agent"


def after_agent(state: State) -> str:
    last = state["messages"][-1]
    if isinstance(last, AIMessage) and last.tool_calls and state.get("rounds", 0) <= MAX_TOOL_ROUNDS:
        return "tools"
    return END


def build_graph():
    g = StateGraph(State)
    g.add_node("topic_guard", guard_node)
    g.add_node("agent", agent_node)
    g.add_node("tools", ToolNode(list(TOOLS)))
    g.add_edge(START, "topic_guard")
    g.add_conditional_edges("topic_guard", after_guard, ["agent", END])
    g.add_conditional_edges("agent", after_agent, ["tools", END])
    g.add_edge("tools", "agent")
    return g.compile()


GRAPH = build_graph()


# ---------- helpers ----------


def place_hints(message: str) -> str:
    p = find_lot_and_gouv(message)
    parts = []
    if p["gouvs"]:
        parts.append("governorates: " + ", ".join(g["nom"] for g in p["gouvs"]))
    if p["zones"]:
        parts.append("zones: " + ", ".join(f"{z['nom']} (id {z['code_zone']})" for z in p["zones"][:5]))
    return ("Places detected in the user's message: " + "; ".join(parts)) if parts else ""


def to_messages(history: list[dict], message: str) -> list[BaseMessage]:
    n = get_settings().history_limit
    msgs: list[BaseMessage] = []
    for h in history[-n:]:
        cls = HumanMessage if h["role"] == "user" else AIMessage
        msgs.append(cls(content=h["content"][:1500]))
    msgs.append(HumanMessage(content=message))
    return msgs


def _text(content: object) -> str:
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):  # some providers return content parts
        return "".join(p.get("text", "") if isinstance(p, dict) else str(p) for p in content).strip()
    return str(content or "").strip()


def clean_tags(answer: str, tool_outputs: list[str]) -> str:
    """ZONE/LOT tags whose id is not in any tool result are replaced by their label (no broken map links)."""
    blob = " ".join(tool_outputs)
    for tag in parse_tags(answer):
        if tag.type in ("ZONE", "LOT") and tag.id and tag.id not in blob:
            answer = answer.replace(tag.raw, tag.label)
    return answer


def sources_from(tool_msgs: list[ToolMessage]) -> list[Source]:
    import json

    sources: list[Source] = []
    if any(m.name in ("search_lots", "zone_details") and not m.content.startswith((NOT_FOUND, DB_ERROR))
           for m in tool_msgs):
        sources.append(Source(title="Base de données AFI", ref="zones et lots"))
    for m in tool_msgs:
        if m.name == "search_knowledge" and m.content.startswith("["):
            try:
                for hit in json.loads(m.content):
                    sources.append(Source(title=hit.get("title") or "AFI", ref=hit.get("ref"), url=hit.get("url")))
            except ValueError:
                pass
    return sources


# ---------- entry point ----------


async def run_chat(message: str, history: list[dict], lang: Optional[str] = None) -> dict:
    """-> {message, lang, script, tags, sources, success}. Never raises."""
    detected_lang, script = detect(message)
    lang = lang or detected_lang
    text_lang = "ar" if script == "arabic" else ("en" if lang == "en" else "fr")

    try:
        state = await GRAPH.ainvoke(
            {"messages": to_messages(history, message), "hints": place_hints(message), "rounds": 0},
            config={"recursion_limit": 2 * MAX_TOOL_ROUNDS + 4},
        )
    except Exception:  # LLM down, 429 on both models, no credit, DB down...
        log.exception("agent failed")
        return _result(fallback_text(text_lang), lang, script, [], success=False)

    if state.get("topic") == "off":
        return _result(REFUSAL[text_lang], lang, script, [], success=True)

    tool_msgs = [m for m in state["messages"] if isinstance(m, ToolMessage)]
    outputs = [m.content for m in tool_msgs]
    answer = _text(state["messages"][-1].content) if isinstance(state["messages"][-1], AIMessage) else ""
    if not answer:
        return _result(fallback_text(text_lang), lang, script, [], success=False)

    found_nothing = bool(tool_msgs) and all(o.startswith((NOT_FOUND, DB_ERROR)) for o in outputs)
    if found_nothing and get_settings().afi_phone not in answer:
        answer += "\n" + afi_contact()
    answer = clean_tags(answer, outputs)
    return _result(answer, lang, script, sources_from(tool_msgs), success=not found_nothing)


def _result(text: str, lang: str, script: str, sources: list[Source], success: bool) -> dict:
    return {"message": text, "lang": lang, "script": script, "tags": parse_tags(text),
            "sources": sources, "success": success}
