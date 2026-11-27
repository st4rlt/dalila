"""Ask the running backend a question and print the streamed answer + final event.

Usage (from backend/, server running on port 8000):
    .\\.venv\\Scripts\\python -X utf8 -m scripts.ask "Je cherche un terrain à Monastir"
    .\\.venv\\Scripts\\python -X utf8 -m scripts.ask          (interactive, keeps history)
"""
import json
import sys

import httpx

URL = "http://localhost:8000/chat"


def ask(message: str, history: list[dict]) -> str:
    final: dict = {}
    with httpx.stream("POST", URL, json={"message": message, "history": history[-20:]}, timeout=120) as r:
        if r.status_code != 200:
            print(f"HTTP {r.status_code}: {r.read().decode('utf-8', 'replace')}")
            return ""
        event = None
        for line in r.iter_lines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data = json.loads(line[5:])
                if event == "token":
                    print(data["text"], end="", flush=True)
                elif event == "final":
                    final = data
    print("\n---")
    print(f"lang={final.get('lang')} script={final.get('script')} log_id={final.get('log_id')}")
    print("sources:", [s["title"] + (f" ({s['ref']})" if s.get("ref") else "") for s in final.get("sources", [])])
    print("tags:", [t["raw"] for t in final.get("tags", [])])
    return final.get("message", "")


def main() -> None:
    if len(sys.argv) > 1:
        ask(" ".join(sys.argv[1:]), [])
        return
    history: list[dict] = []
    while True:
        try:
            q = input("\nVous > ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if not q:
            continue
        answer = ask(q, history)
        history += [{"role": "user", "content": q}, {"role": "assistant", "content": answer}]


if __name__ == "__main__":
    main()
