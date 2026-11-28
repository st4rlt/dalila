"""PDF documents (data/documents/*.pdf) -> text with page markers (data/documents_text/*.md, in Git).

Needs `pdftotext` (poppler; comes with Git for Windows' mingw64). Only re-run when a PDF is added;
the .md files are committed, so teammates do not need pdftotext. Then rebuild the index.
  .\\.venv\\Scripts\\python -X utf8 -m scripts.extract_documents
"""
import re
import shutil
import subprocess

from app.config import REPO_ROOT

PDF_DIR = REPO_ROOT / "data" / "documents"
TEXT_DIR = REPO_ROOT / "data" / "documents_text"

# file -> (citation title, year)
DOCUMENTS = {
    "demande-acquisition-terrain-FR.pdf": ("Demande d'acquisition de terrain (formulaire AFI)", ""),
    "loi-2016-71-investissement.pdf": ("Loi n° 2016-71 du 30 septembre 2016, loi de l'investissement", "2016"),
    "magazine-afi-2025.pdf": ("AFI Mag, hors-série février 2025", "2025"),
}


def page_text(pdf: str, n: int) -> str | None:
    """Text of page n, or None after the last page (pdftotext fails on a page past the end)."""
    out = subprocess.run(["pdftotext", "-enc", "UTF-8", "-f", str(n), "-l", str(n), pdf, "-"],
                         capture_output=True)
    if out.returncode != 0:
        return None
    text = out.stdout.decode("utf-8", errors="replace")
    text = re.sub(r"[ \t ]+", " ", text)
    text = re.sub(r"\.{5,}", "…", text)  # form dotted lines
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def extract() -> None:
    if not shutil.which("pdftotext"):
        raise SystemExit("pdftotext not found (install poppler, or use Git Bash's mingw64)")
    TEXT_DIR.mkdir(parents=True, exist_ok=True)
    for name, (title, year) in DOCUMENTS.items():
        pdf = PDF_DIR / name
        if not pdf.is_file():
            print(f"  missing {pdf}")
            continue
        parts = []
        for n in range(1, 500):
            text = page_text(str(pdf), n)
            if text is None:
                break
            if text:
                parts.append(f"<!-- page {n} -->\n{text}")
        header = f"---\ntitle: {title}\nyear: {year}\nsource_pdf: {name}\n---\n\n"
        out = TEXT_DIR / (pdf.stem + ".md")
        out.write_text(header + "\n\n".join(parts) + "\n", encoding="utf-8")
        print(f"  {out.name}: {len(parts)} pages, {sum(len(p) for p in parts)} chars")


if __name__ == "__main__":
    extract()
