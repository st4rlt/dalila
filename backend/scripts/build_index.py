"""Build the knowledge index (SEARCH teammate's hybrid search, extended).

Sources:
  1. chatbot_connaissances (85 validated answers, MariaDB)
  2. chatbot_sources (150 web extracts: tia, apia, apii, fipa, sicad) cut into ~1000-char windows
  3. data/cahier_text/*.md (OCR of 23 cahiers des charges) cut by ARTICLE, with zone, year and page

Output (settings.index_dir, gitignored): kb_rows.json (passages + citation metadata), kb_emb.npy (e5 vectors).
Run from backend/:  .\\.venv\\Scripts\\python -X utf8 -m scripts.build_index
"""
import json
import re
import time
from pathlib import Path

import numpy as np
from sqlalchemy import text

from app.config import REPO_ROOT, get_settings
from tools.db import CAHIER_DIR, engine

CAHIER_TEXT_DIR = REPO_ROOT / "data" / "cahier_text"
WINDOW = 1000  # chars per passage (e5-small reads ~512 tokens)
OVERLAP = 150

_ARTICLE = re.compile(r"^\s*\**\s*ARTICLE\s+([0-9IVXL]+(?:[\s.-]*\d+)?|PREMIER|UNIQUE)\s*\**\s*[—–:\-.]?\s*(.*)$", re.I)
_PAGE = re.compile(r"<!--\s*page\s+(\d+)\s*-->")
_TOC_LINE = re.compile(r"\.{4,}|…{2,}|\s\d{1,3}\s*$")


def windows(body: str, size: int = WINDOW, overlap: int = OVERLAP) -> list[str]:
    body = re.sub(r"\s+", " ", body).strip()
    if len(body) <= size:
        return [body] if body else []
    out, start = [], 0
    while start < len(body):
        end = min(len(body), start + size)
        if end < len(body):  # cut at a sentence or word end
            cut = max(body.rfind(". ", start, end), body.rfind(" ", start, end))
            end = cut + 1 if cut > start + size // 2 else end
        out.append(body[start:end].strip())
        if end >= len(body):
            break
        start = end - overlap
    return out


# ---------- 1. validated answers ----------


def validated_answers() -> list[dict]:
    with engine().connect() as c:
        rows = c.execute(text("SELECT id, question, reponse FROM chatbot_connaissances WHERE actif = 1")).all()
    return [
        {
            "kind": "answer", "id": f"ans-{r.id}", "zone_id": None,
            "title": "Réponse validée AFI", "ref": r.question.strip()[:120], "url": None,
            # same text as the teammate's index: question + start of the answer
            "index_text": f"{r.question} {r.reponse[:300]}",
            "text": r.reponse.strip()[:800],
        }
        for r in rows
    ]


# ---------- 2. web extracts ----------


def web_sources() -> list[dict]:
    with engine().connect() as c:
        rows = c.execute(text("SELECT id, source, titre, url, contenu FROM chatbot_sources")).all()
    out = []
    for r in rows:
        for i, w in enumerate(windows(r.contenu or "")):
            out.append({
                "kind": "source", "id": f"src-{r.id}-{i}", "zone_id": None,
                "title": f"{(r.titre or '').strip()} ({r.source.upper()})", "ref": None, "url": r.url,
                "index_text": f"{r.titre}: {w}", "text": w[:800],
            })
    return out


# ---------- 3. cahiers des charges ----------


def _header(md: str) -> dict:
    m = re.match(r"---\s*\n(.*?)\n---", md, re.S)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
    return meta


def cahier_chunks(path: Path) -> list[dict]:
    md = path.read_text(encoding="utf-8")
    meta = _header(md)
    zone, year = meta.get("zone", path.stem), meta.get("year", "")
    zone_id = int(meta["zone_code"]) if meta.get("zone_code", "").isdigit() else None
    pdf = meta.get("source_pdf")
    url = None
    if pdf and (CAHIER_DIR / pdf).is_file():
        url = f"{get_settings().public_base_url.rstrip('/')}/files/cahier_charges/{pdf}"
    title = f"Cahier des charges {zone} {year}".strip()

    articles: list[dict] = []
    page, current = 1, None
    for line in md.split("\n"):
        pm = _PAGE.search(line)
        if pm:
            page = int(pm.group(1))
            continue
        am = _ARTICLE.match(line)
        if am and not _TOC_LINE.search(line):
            current = {"num": am.group(1).strip(), "name": am.group(2).strip(" .=|"), "page": page, "body": []}
            articles.append(current)
        elif current is not None:
            current["body"].append(line)

    out = []
    for a in articles:
        body = "\n".join(a["body"])
        if len(re.sub(r"\s+", " ", body)) < 120:  # table-of-contents stub or OCR noise
            continue
        if re.search(r"\.{5,}", body) or len(re.findall(r"ARTI[CG]LE", body, re.I)) >= 2:
            continue  # table of contents (dotted leaders, lists of articles)
        ref = f"art. {a['num']}" + (f" ({a['name'][:60]})" if a["name"] else "") + f", p. {a['page']}"
        for i, w in enumerate(windows(body)):
            out.append({
                "kind": "cahier", "id": f"cc-{zone_id}-{len(out)}", "zone_id": zone_id,
                "title": title, "ref": ref, "url": url,
                "index_text": f"{title}, article {a['num']} {a['name']}: {w}", "text": w[:800],
            })
    return out


def build() -> None:
    from sentence_transformers import SentenceTransformer

    t0 = time.time()
    rows = validated_answers()
    print(len(rows), "validated answers")
    src = web_sources()
    print(len(src), "web passages")
    cc = []
    for p in sorted(CAHIER_TEXT_DIR.glob("*.md")):
        chunks = cahier_chunks(p)
        print(f"  {p.name}: {len(chunks)} passages")
        cc += chunks
    print(len(cc), "cahier passages")
    rows += src + cc

    model = SentenceTransformer(get_settings().embedding_model)
    emb = model.encode(["passage: " + r["index_text"] for r in rows], normalize_embeddings=True,
                       batch_size=16, show_progress_bar=True)
    out = Path(get_settings().index_dir)
    out.mkdir(parents=True, exist_ok=True)
    np.save(out / "kb_emb.npy", emb.astype(np.float32))
    (out / "kb_rows.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print(f"saved {len(rows)} passages to {out} in {time.time() - t0:.0f}s")


if __name__ == "__main__":
    build()
