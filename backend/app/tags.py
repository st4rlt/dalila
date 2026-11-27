"""Parse answer tags: [[ZONE:id:nom]], [[LOT:id:nom]], [[CHOIX:texte]], [[PDF:url:libelle]]."""
import re

from app.schemas import Tag

_ID_TAG = re.compile(r"\[\[(ZONE|LOT):([^:\]]+):([^\]]+)\]\]")
_CHOIX_TAG = re.compile(r"\[\[CHOIX:([^\]]+)\]\]")
_PDF_TAG = re.compile(r"\[\[PDF:([^\]]+):([^:\]]+)\]\]")  # url may contain ':', label is after the last ':'


def parse_tags(text: str) -> list[Tag]:
    found: list[tuple[int, Tag]] = []
    for m in _ID_TAG.finditer(text):
        found.append((m.start(), Tag(type=m.group(1), raw=m.group(0), id=m.group(2).strip(),
                                     label=m.group(3).strip())))
    for m in _CHOIX_TAG.finditer(text):
        found.append((m.start(), Tag(type="CHOIX", raw=m.group(0), label=m.group(1).strip())))
    for m in _PDF_TAG.finditer(text):
        found.append((m.start(), Tag(type="PDF", raw=m.group(0), url=m.group(1).strip(),
                                     label=m.group(2).strip())))
    return [tag for _, tag in sorted(found, key=lambda x: x[0])]
