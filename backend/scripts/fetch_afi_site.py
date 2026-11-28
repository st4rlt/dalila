"""Read the public pages of www.afi.nat.tn into data/afi_site/*.md (one file per page, in Git).

Polite: a fixed list of pages, one request at a time with a pause, no forms. robots.txt allows it.
The site's REST API is closed to the public (security plugin), so we read the HTML pages like a visitor.
The page text is DATA for the knowledge index, never instructions.

Run from backend/ (needs Internet, ~1 min), then rebuild the index:
  .\\.venv\\Scripts\\python -X utf8 -m scripts.fetch_afi_site
  .\\.venv\\Scripts\\python -X utf8 -m scripts.build_index
"""
import html
import re
import time
from datetime import date
from html.parser import HTMLParser

import httpx

from app.config import REPO_ROOT

OUT_DIR = REPO_ROOT / "data" / "afi_site"
BASE = "https://www.afi.nat.tn/fr/"
PAGES = [
    "lagence/", "vision-mission-valeurs/", "lactivite-de-lagence-fonciere-industrielle/",
    "structure-organisationnelle/", "nos-services/", "cadre-juridique/", "contact/", "horaires-de-travail/",
    "zones-industrielles/", "zones-amenagees/", "en-cours-damenagement/", "zones-programmees/", "bilan-social/",
    "nos-partenaires/", "acces-a-linformation/", "politique-de-qualite-du-label-marhba/",
    "docs-category/modeles-de-demandes/", "docs-category/modeles-de-documents/", "documents/", "nouvelles/",
]
SKIP_TAGS = {"script", "style", "noscript", "svg", "form", "nav", "iframe", "button", "select"}
BLOCK_TAGS = {"p", "div", "section", "li", "br", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "ul", "ol"}
VOID_TAGS = {"br", "img", "hr", "input", "meta", "link", "source", "wbr"}


class _PageText(HTMLParser):
    """Text of the page body block (Elementor 'wp-page' / 'archive' / 'single-page'), headings marked '## '."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.depth = 0  # depth inside the content block (0 = outside)
        self.skip = 0  # depth inside a skipped tag
        self.parts: list[str] = []
        self.title = ""
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag in VOID_TAGS:
            if tag == "br" and self.depth and not self.skip:
                self.parts.append("\n")
            return
        if self.depth:
            self.depth += 1
            if self.skip or tag in SKIP_TAGS:
                self.skip += 1
            elif tag in BLOCK_TAGS:
                self.parts.append("\n## " if tag in ("h1", "h2", "h3") else "\n")
        elif a.get("data-elementor-type") in ("wp-page", "archive", "single-page", "single-post"):
            self.depth = 1

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False
        if tag in VOID_TAGS or not self.depth:
            return
        self.depth -= 1
        if self.skip:
            self.skip -= 1
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data
        elif self.depth and not self.skip:
            self.parts.append(data)

    def text(self) -> str:
        raw = html.unescape("".join(self.parts))
        lines = [re.sub(r"[ \t ]+", " ", line).strip() for line in raw.split("\n")]
        out: list[str] = []
        for line in lines:
            if line in ("", "##"):
                if out and out[-1] != "":
                    out.append("")
            elif not out or line != out[-1]:  # drop repeated lines (sliders, tabs)
                out.append(line)
        return "\n".join(out).strip()


def slug(path: str) -> str:
    return path.strip("/").replace("/", "-")


def fetch() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    today = date.today().isoformat()
    headers = {"User-Agent": "Mozilla/5.0 (compatible; DalilaHackathonBot/1.0)"}
    with httpx.Client(headers=headers, timeout=30, follow_redirects=True) as client:
        for path in PAGES:
            url = BASE + path
            try:
                r = client.get(url)
                r.raise_for_status()
            except httpx.HTTPError as exc:
                print(f"  skip {url}: {exc}")
                continue
            parser = _PageText()
            parser.feed(r.text)
            body = parser.text()
            title = html.unescape(parser.title).split("|")[0].split(" - ")[0].strip() or slug(path)
            if len(body) < 80:
                print(f"  skip {url}: almost no text ({len(body)} chars)")
                continue
            header = f"---\ntitle: {title}\nurl: {url}\nfetched: {today}\nsource: Site officiel de l'AFI\n---\n\n"
            (OUT_DIR / f"{slug(path)}.md").write_text(header + body + "\n", encoding="utf-8")
            print(f"  {slug(path)}.md: {len(body)} chars — {title}")
            time.sleep(1.5)  # be gentle with the AFI server


if __name__ == "__main__":
    fetch()
