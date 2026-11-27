"""Runs tests/questions.csv through the agent and prints a score per language.

Calls run_chat() in-process (no server, nothing written to chatbot_logs). Uses OpenRouter = costs a little.
  .\\.venv\\Scripts\\python -X utf8 -m tests.run_tests              all questions
  .\\.venv\\Scripts\\python -X utf8 -m tests.run_tests --lang fr,tn  some languages
  .\\.venv\\Scripts\\python -X utf8 -m tests.run_tests --dry         language detection only (free)

A question passes when the script is right AND
  - expect=answer: success and one of the keywords ("a|b") is in the answer or its tags
  - expect=refusal: the answer is Dalila's off-topic refusal (or an answer with no zone, lot or source)
Writes tests/last_scores.json (shown by GET /admin/scores).
"""
import argparse
import asyncio
import csv
import json
import re
import statistics
import time
from datetime import datetime
from pathlib import Path

from agent.language import detect
from agent.prompts import REFUSAL

HERE = Path(__file__).resolve().parent
QUESTIONS = HERE / "questions.csv"
SCORES = HERE / "last_scores.json"


def load(langs: set[str] | None) -> list[dict]:
    with QUESTIONS.open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return [r for r in rows if not langs or r["lang"] in langs]


def _tag_type(tag) -> str:
    return tag["type"] if isinstance(tag, dict) else tag.type  # run_chat returns Tag models


def content_ok(row: dict, result: dict) -> bool:
    text = result["message"]
    if row["expect"] == "refusal":
        if text in REFUSAL.values():
            return True
        return not result["sources"] and not any(_tag_type(t) in ("ZONE", "LOT") for t in result["tags"])
    keywords = [k.strip().lower() for k in row["keywords"].split("|") if k.strip()]
    return result["success"] and any(k in text.lower() for k in keywords)


async def run_one(row: dict, dry: bool) -> dict:
    lang, script = detect(row["question"], [])
    out = {"id": row["id"], "lang": row["lang"], "detected_lang": lang, "lang_ok": lang == row["lang"],
           "script_ok": script == row["script"]}
    if dry:
        out["passed"] = out["script_ok"]
        return out
    from agent.graph import run_chat  # imported late so --dry needs no LLM / DB

    t0 = time.time()
    result = await run_chat(row["question"], [])
    out.update(seconds=round(time.time() - t0, 1), answer=result["message"],
               script_ok=result["script"] == row["script"], content_ok=content_ok(row, result))
    out["passed"] = out["script_ok"] and out["content_ok"]
    out["numeric"] = row["expect"] == "answer" and bool(re.fullmatch(r"\d+(\|\d+)*", row["keywords"]))
    out["fallback"] = not result["success"]
    return out


def summary(results: list[dict]) -> dict:
    per: dict[str, dict] = {}
    for r in results:
        s = per.setdefault(r["lang"], {"n": 0, "passed": 0, "lang_ok": 0, "script_ok": 0})
        s["n"] += 1
        s["passed"] += r["passed"]
        s["lang_ok"] += r["lang_ok"]
        s["script_ok"] += r["script_ok"]
    total = {"n": len(results), "passed": sum(r["passed"] for r in results)}
    out = {"per_lang": per, "total": total}
    times = sorted(r["seconds"] for r in results if r.get("seconds") is not None)
    if times:  # response time, LLM questions only (off-topic refusals take ~0 s, they skip the LLM)
        llm = [t for t in times if t >= 0.5] or times
        out["seconds"] = {"median": statistics.median(llm), "p90": llm[int(0.9 * (len(llm) - 1))], "max": llm[-1]}
    numeric = [r for r in results if r.get("numeric")]
    if numeric:  # questions whose right answer is a DB number (price, lot count)
        out["numbers"] = {"n": len(numeric), "right": sum(r.get("content_ok", False) for r in numeric)}
    out["fallbacks"] = sum(r.get("fallback", False) for r in results)
    return out


def print_table(sm: dict, results: list[dict]) -> None:
    for r in results:
        if not r["passed"]:
            print(f"  FAIL {r['id']} (detected {r['detected_lang']}): {r.get('answer', '')[:150]!r}")
    print(f"\n{'lang':<5} {'score':>7} {'lang ok':>8} {'script':>7}")
    for lang, s in sm["per_lang"].items():
        print(f"{lang:<5} {s['passed']:>3}/{s['n']:<3} {s['lang_ok']:>4}/{s['n']:<3} {s['script_ok']:>3}/{s['n']}")
    t = sm["total"]
    print(f"TOTAL {t['passed']}/{t['n']} = {100 * t['passed'] / max(1, t['n']):.0f} %")
    if "seconds" in sm:
        sec = sm["seconds"]
        print(f"time (s): median {sec['median']}, p90 {sec['p90']}, max {sec['max']}")
    if "numbers" in sm:
        print(f"numbers right: {sm['numbers']['right']}/{sm['numbers']['n']}; fallbacks (AFI contact): {sm['fallbacks']}")


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", help="comma-separated languages, e.g. fr,tn")
    ap.add_argument("--dry", action="store_true", help="language detection only, no LLM call")
    args = ap.parse_args()
    rows = load(set(args.lang.split(",")) if args.lang else None)
    results = []
    for row in rows:  # one at a time: kind to the rate limit and the budget
        try:
            r = await run_one(row, args.dry)
        except Exception as exc:  # one broken question must not stop the run
            r = {"id": row["id"], "lang": row["lang"], "detected_lang": "?", "lang_ok": False, "script_ok": False,
                 "passed": False, "answer": f"RUNNER ERROR: {exc!r}"}
        print(f"{'ok  ' if r['passed'] else 'FAIL'} {r['id']} {r.get('seconds', '')}")
        results.append(r)
    sm = summary(results)
    print_table(sm, results)
    if not args.dry:
        SCORES.write_text(json.dumps({"date": datetime.now().isoformat(timespec="seconds"), **sm,
                                      "failed": {r["id"]: r.get("answer", "") for r in results if not r["passed"]},
                                      "seconds": {r["id"]: r.get("seconds") for r in results}},
                                     ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
