"""Turn one of Dalila's written answers into text she can read aloud, plus the voice direction.

The answer stays the source of truth: nothing is invented here. Tags become their label, buttons
and links are dropped, the contact block becomes one short sentence, and in Tunisian (Arabic
letters) numbers and units are written the way a Tunisian says them, so the voice does not read
them in Standard Arabic. Numbers are converted by code, never by a model (hard rule: numbers come
from tools).
"""
import re

MAX_CHARS = 1000

# ---------- tags, markdown, links ----------

_TAG = re.compile(r"\[\[([A-Z]+):([^\]]*)\]\]")
_MD_LINK = re.compile(r"\[([^\]]+)\]\((?:https?://|/)[^)]*\)")
_URL = re.compile(r"(?:https?://|www\.)\S+")
_EMAIL = re.compile(r"\S+@\S+\.\w+")
_MD = re.compile(r"(\*\*|__|`|^#{1,6}\s*|^\s*[-*•]\s+|^\s*>\s*)", re.M)
_PHONE = re.compile(r"\+?\d[\d ]{7,}\d")


def _tag_label(m: re.Match) -> str:
    kind, body = m.group(1), m.group(2)
    if kind == "CHOIX":
        return ""  # buttons are shown, not read
    if kind == "PDF":
        return body.split(":", 2)[-1] if ":" in body else ""
    parts = body.split(":", 1)  # ZONE:id:nom, LOT:id:nom
    return parts[1] if len(parts) == 2 else body


CONTACT_SAY = {
    "tn": "وتنجم تتصل بالوكالة، الكوردونيات متاعها مكتوبين تحت.",
    "dz": "وتقدر تتصل بالوكالة، المعلومات مكتوبة تحت.",
    "ly": "وتقدر تتصل بالوكالة، المعلومات مكتوبة تحت.",
    "ar": "ويمكنكم التواصل مع الوكالة، وبيانات الاتصال مكتوبة أدناه.",
    "fr": "Les coordonnées de l'AFI sont affichées ci-dessous.",
    "en": "AFI's contact details are shown below.",
    "de": "Die Kontaktdaten der AFI stehen unten.",
    "tr": "AFI'nin iletişim bilgileri aşağıda yazıyor.",
}
CONTACT_SAY_ARABIZI = "W tnajem tetasel bel AFI, el coordonnées mektoubin louta."


def _drop_contact(text: str, lang: str, arabizi: bool) -> str:
    """Lines with a phone number or a web address become one short spoken sentence (once)."""
    out, said = [], False
    for line in text.splitlines():
        if _PHONE.search(line) or _URL.search(line) or _EMAIL.search(line):
            if not said:
                out.append(CONTACT_SAY_ARABIZI if arabizi else CONTACT_SAY.get(lang, CONTACT_SAY["fr"]))
                said = True
            continue
        out.append(line)
    return "\n".join(out)


# ---------- Tunisian numbers ----------

_UNITS = ["صفر", "واحد", "زوز", "تلاثة", "أربعة", "خمسة", "ستة", "سبعة", "تمنية", "تسعة", "عشرة",
          "حداش", "طناش", "تلطاش", "أربعطاش", "خمسطاش", "سطاش", "سبعطاش", "تمنطاش", "تسعطاش"]
_TENS = {2: "عشرين", 3: "تلاثين", 4: "أربعين", 5: "خمسين", 6: "ستين", 7: "سبعين", 8: "تمانين", 9: "تسعين"}
_HUNDREDS = {1: "مية", 2: "ميتين", 3: "تلاثمية", 4: "أربعمية", 5: "خمسمية", 6: "ستمية", 7: "سبعمية",
             8: "تمنمية", 9: "تسعمية"}
_THOUSANDS_FEW = {3: "تلاث آلاف", 4: "ربع آلاف", 5: "خمس آلاف", 6: "ست آلاف", 7: "سبع آلاف",
                  8: "تمن آلاف", 9: "تسع آلاف", 10: "عشرة آلاف"}


def _below_100(n: int) -> str:
    if n < 20:
        return _UNITS[n]
    tens, unit = divmod(n, 10)
    return _TENS[tens] if unit == 0 else f"{_UNITS[unit]} و{_TENS[tens]}"


def _below_1000(n: int) -> str:
    h, rest = divmod(n, 100)
    parts = ([_HUNDREDS[h]] if h else []) + ([_below_100(rest)] if rest else [])
    return " و".join(parts) if parts else _UNITS[0]


def tunisian_number(n: int) -> str:
    """34 -> 'أربعة وتلاثين', 2763 -> 'ألفين وسبعمية وتلاثة وستين' (as said in Tunis)."""
    if n < 0:
        return "ناقص " + tunisian_number(-n)
    if n < 1000:
        return _below_1000(n)
    if n < 1_000_000:
        th, rest = divmod(n, 1000)
        if th == 1:
            head = "ألف"
        elif th == 2:
            head = "ألفين"
        elif th in _THOUSANDS_FEW:
            head = _THOUSANDS_FEW[th]
        else:
            head = f"{_below_1000(th)} ألف"
        return head if rest == 0 else f"{head} و{_below_1000(rest)}"
    mi, rest = divmod(n, 1_000_000)
    head = "مليون" if mi == 1 else "زوز ملاين" if mi == 2 else f"{_below_1000(mi)} مليون" if mi > 10 else f"{_below_1000(mi)} ملاين"
    return head if rest == 0 else f"{head} و{tunisian_number(rest)}"


# "2 763" (also no-break spaces), "1.200.000", "2,763", decimals "12,1" / "1.5", "38"
_NUMBER = re.compile(
    # Arabic letters may touch the number ("و12" = "and 12"); Latin letters or digits may not.
    r"(?<![A-Za-z0-9_.,])(\d{1,3}(?:[   ]\d{3}|[.,]\d{3}(?!\d))+|\d+)(?:[.,](\d+))?(?![A-Za-z0-9_])"
)


def _say_number(m: re.Match) -> str:
    whole = re.sub(r"[^\d]", "", m.group(1))
    if len(whole) > 9:  # an id or a phone number: leave it as written
        return m.group(0)
    said = tunisian_number(int(whole))
    if m.group(2):
        said += " فاصل " + " ".join(_UNITS[int(d)] for d in m.group(2))
    return said


# Units, only right after a number (so "كم" inside "عليكم" is never touched). Longest first.
_AFTER_NUMBER = r"(?:(?<=\d)|(?<=\d )|(?<=\d ))"
_END = r"(?![A-Za-z0-9_ء-ي])"  # not followed by a letter (Arabic punctuation is fine)
_UNIT_WORDS = [
    (r"(?:DT|TND|د\.?ت|دينار|د)\s*/\s*(?:m²|m2|م²|م2|متر مربع|متر)", "دينار للمتر المربع"),
    (r"(?:m²|m2|م²|م2)", "متر مربع"),
    (r"(?:ha|هك|هكتار)", "هكتار"),
    (r"(?:km|كم)", "كيلومتر"),
    (r"(?:DT|TND|د\.ت|دينار)", "دينار"),
    (r"%", "بالمية"),
]


def _tunisian_numbers_and_units(text: str) -> str:
    for pattern, word in _UNIT_WORDS:
        text = re.sub(_AFTER_NUMBER + pattern + _END, " " + word, text)
    text = re.sub(r"(\d) {2,}", r"\1 ", text)
    return _NUMBER.sub(_say_number, text)


# ---------- voice direction ----------

_ARABIC = re.compile(r"[؀-ۿ]")
_LATIN = re.compile(r"[A-Za-z]")

PERSONA = "a warm, friendly young Tunisian woman who advises investors on industrial land"
STYLE = {
    "tn": f"Read this aloud in Tunisian Derja (Tunis dialect), like {PERSONA}. "
          "Natural Tunisian pronunciation, not Standard Arabic, not Egyptian:",
    "dz": f"Read this aloud in Algerian Darja, like {PERSONA}. Natural Algerian pronunciation:",
    "ly": f"Read this aloud in Libyan Arabic, like {PERSONA}. Natural Libyan pronunciation:",
    "ar": f"Read this aloud in clear Modern Standard Arabic, like {PERSONA}:",
    "fr": f"Read this aloud in natural French, like {PERSONA}:",
    "en": f"Read this aloud in natural English, like {PERSONA}:",
    "de": f"Read this aloud in natural German, like {PERSONA}:",
    "tr": f"Read this aloud in natural Turkish, like {PERSONA}:",
}
STYLE_ARABIZI = {
    "tn": "This is Tunisian Derja written in Latin letters (arabizi: 3 = ع, 7 = ح, 9 = ق, 5 = خ). "
          f"Read it aloud in natural Tunisian Derja, like {PERSONA}:",
    "dz": "This is Algerian Darja written in Latin letters (arabizi). "
          f"Read it aloud in natural Algerian Darja, like {PERSONA}:",
    "ly": "This is Libyan Arabic written in Latin letters (arabizi). "
          f"Read it aloud in natural Libyan Arabic, like {PERSONA}:",
}


def is_arabizi(text: str, lang: str) -> bool:
    """Derja written in Latin letters. The contact block (always Latin) is not counted."""
    if lang not in STYLE_ARABIZI:
        return False
    body = "\n".join(l for l in text.splitlines() if not (_PHONE.search(l) or _URL.search(l) or _EMAIL.search(l)))
    return len(_LATIN.findall(body)) > 2 * len(_ARABIC.findall(body))


def _shorten(text: str) -> str:
    if len(text) <= MAX_CHARS:
        return text
    cut = text[:MAX_CHARS]
    end = max(cut.rfind(c) for c in ".!?؟\n")
    return cut[: end + 1] if end > MAX_CHARS // 2 else cut


def spoken_text(answer: str, lang: str) -> str:
    """Text to read aloud for one answer (lang = the answer's language code)."""
    lang = lang if lang in STYLE else "fr"
    arabizi = is_arabizi(answer, lang)
    text = _TAG.sub(_tag_label, answer)
    text = _MD_LINK.sub(r"\1", text)
    text = _drop_contact(text, lang, arabizi)
    text = _MD.sub("", text)
    text = _URL.sub("", text)
    if lang == "tn" and not arabizi:
        text = _tunisian_numbers_and_units(text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{2,}", "\n", text).strip()
    return _shorten(text)


_SENTENCE = re.compile(r"[^.!?؟\n]*(?:[.!?؟]+|\n|$)")


def speech_parts(spoken: str, first: int = 160, rest: int = 420, max_parts: int = 5) -> list[str]:
    """Split the spoken text at sentence ends: a short first part (so the voice starts within a few
    seconds) then bigger parts, generated while the first one plays."""
    sentences = [s.strip() for s in _SENTENCE.findall(spoken) if s.strip()]
    parts: list[str] = []
    for s in sentences:
        limit = first if len(parts) == 1 else rest
        fits = parts and len(parts[-1]) + 1 + len(s) <= limit
        if not parts or (not fits and len(parts) < max_parts):
            parts.append(s)
        else:
            parts[-1] = f"{parts[-1]} {s}"
    return parts or [spoken]


def voice_direction(answer: str, lang: str) -> str:
    """One line telling the voice how to speak (language, dialect, persona)."""
    lang = lang if lang in STYLE else "fr"
    return STYLE_ARABIZI[lang] if is_arabizi(answer, lang) else STYLE[lang]
