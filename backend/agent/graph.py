"""LangGraph agent: topic_guard -> agent <-> tools -> number_guard -> END | (retry agent once) -> fallback.

Language/script are detected before the graph (agent/language.py) and given to the agent as one prompt line.
"""
import json
import logging
import re
from typing import Annotated, Optional, TypedDict

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode

from agent.guards import number_guard, topic_guard
from agent.language import detect, reply_instruction
from agent.llm import get_llm
from agent.places import find_lot_and_gouv
from agent.prompts import REFUSAL, afi_contact, fallback_text, system_prompt, text_lang
from agent.tools import DB_ERROR, NOT_FOUND, TOOLS
from app.config import get_settings
from app.schemas import Source
from app.tags import parse_tags
from tools.ontology import concept_hints

log = logging.getLogger(__name__)
MAX_TOOL_ROUNDS = 4


class State(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    hints: str
    language_line: str
    user_name: str  # logged-in user's name ("" = anonymous)
    allowed_texts: list[str]  # user messages + AFI contact: numbers the answer may repeat
    topic: str
    rounds: int
    retried: bool
    number_fail: bool


# ---------- nodes ----------


def guard_node(state: State) -> dict:
    last = state["messages"][-1].content
    return {"topic": topic_guard(last if isinstance(last, str) else str(last))}


def agent_node(state: State) -> dict:
    llm = get_llm(with_tools=True)
    system = SystemMessage(system_prompt(state["hints"], state.get("language_line", ""), state.get("user_name", "")))
    reply = llm.invoke([system] + state["messages"])
    return {"messages": [reply], "rounds": state.get("rounds", 0) + 1}


def number_guard_node(state: State) -> dict:
    answer = _text(state["messages"][-1].content)
    outputs = [m.content for m in state["messages"] if isinstance(m, ToolMessage)]
    bad = number_guard(answer, outputs, state.get("allowed_texts", []))
    if not bad:
        return {"number_fail": False}
    log.warning("number guard: %s not in tool results (retried=%s)", bad, state.get("retried"))
    if state.get("retried"):
        return {"number_fail": True}
    note = (f"CHECK FAILED: these numbers are not in any tool result: {', '.join(bad)}. "
            "Rewrite your answer using only numbers copied from tool results (call a tool if needed). "
            "Do not compute totals. Same language as before.")
    return {"messages": [HumanMessage(content=note)], "retried": True, "number_fail": False}


def after_guard(state: State) -> str:
    return END if state["topic"] == "off" else "agent"


def after_agent(state: State) -> str:
    last = state["messages"][-1]
    if isinstance(last, AIMessage) and last.tool_calls and state.get("rounds", 0) <= MAX_TOOL_ROUNDS:
        return "tools"
    return "number_guard"


def after_number_guard(state: State) -> str:
    return "agent" if isinstance(state["messages"][-1], HumanMessage) else END


def build_graph():
    g = StateGraph(State)
    g.add_node("topic_guard", guard_node)
    g.add_node("agent", agent_node)
    g.add_node("tools", ToolNode(list(TOOLS)))
    g.add_node("number_guard", number_guard_node)
    g.add_edge(START, "topic_guard")
    g.add_conditional_edges("topic_guard", after_guard, ["agent", END])
    g.add_conditional_edges("agent", after_agent, ["tools", "number_guard"])
    g.add_edge("tools", "agent")
    g.add_conditional_edges("number_guard", after_number_guard, ["agent", END])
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
    lines = [("Places detected in the user's message: " + "; ".join(parts)) if parts else "", concept_hints(message)]
    return "\n".join(line for line in lines if line)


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
    # CHOIX buttons belong at the end: one followed by more text on its line is turned back into plain text
    return re.sub(r"\[\[CHOIX:([^\]]*)\]\](?=[^\n\[]*[^\s\[])", r"\1", answer)


def sources_from(tool_msgs: list[ToolMessage]) -> list[Source]:
    sources: list[Source] = []
    db_tools = ("search_lots", "zone_details", "zones_near", "compare_zones")
    if any(m.name in db_tools and not m.content.startswith((NOT_FOUND, DB_ERROR)) for m in tool_msgs):
        sources.append(Source(title="Base de données AFI", ref="zones et lots"))
    seen = set()
    for m in tool_msgs:
        if m.name in ("search_knowledge", "find_concept") and m.content.startswith(("[", "{")):
            try:
                hits = json.loads(m.content)
            except ValueError:
                continue
            if isinstance(hits, dict):  # find_concept: only its validated answers are citable
                hits = hits.get("validated_answers", [])
            for hit in hits:
                key = (hit.get("title"), hit.get("ref"))
                if key not in seen:
                    seen.add(key)
                    sources.append(Source(title=hit.get("title") or "AFI", ref=hit.get("ref"), url=hit.get("url")))
    return sources


# ---------- entry point ----------


async def run_chat(message: str, history: list[dict], lang: Optional[str] = None,
                   user_name: Optional[str] = None) -> dict:
    """-> {message, lang, script, tags, sources, success}. Never raises."""
    detected_lang, script = detect(message, history)
    lang = lang or detected_lang
    fixed = text_lang(lang, script)
    allowed = [message, afi_contact()] + [h["content"] for h in history]

    try:
        state = await GRAPH.ainvoke(
            {"messages": to_messages(history, message), "hints": place_hints(message),
             "language_line": reply_instruction(lang, script), "allowed_texts": allowed,
             "user_name": (user_name or "")[:80],
             "rounds": 0, "retried": False, "number_fail": False},
            config={"recursion_limit": 2 * MAX_TOOL_ROUNDS + 8},
        )
    except Exception:  # LLM down, 429 on both models, no credit, DB down...
        log.exception("agent failed")
        return _result(fallback_text(fixed), lang, script, [], success=False)

    if state.get("topic") == "off":
        return _result(REFUSAL[fixed], lang, script, [], success=True)
    if state.get("number_fail"):
        return _result(fallback_text(fixed), lang, script, [], success=False)

    tool_msgs = [m for m in state["messages"] if isinstance(m, ToolMessage)]
    outputs = [m.content for m in tool_msgs]
    answer = _text(state["messages"][-1].content) if isinstance(state["messages"][-1], AIMessage) else ""
    if not answer:
        return _result(fallback_text(fixed), lang, script, [], success=False)

    found_nothing = bool(tool_msgs) and all(o.startswith((NOT_FOUND, DB_ERROR)) for o in outputs)
    if found_nothing and get_settings().afi_phone not in answer:
        answer += "\n" + afi_contact()
    answer = clean_tags(answer, outputs)
    return _result(answer, lang, script, sources_from(tool_msgs), success=not found_nothing)


def _result(text: str, lang: str, script: str, sources: list[Source], success: bool) -> dict:
    return {"message": text, "lang": lang, "script": script, "tags": parse_tags(text),
            "sources": sources, "success": success}
