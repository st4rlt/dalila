"""Topic guard (free, keyword-based) and number guard.

topic_guard(message) -> "on" | "off" | "unsure"
- "on": AFI vocabulary or a known place  -> agent
- "off": clearly off-topic (math, sport, politics...) and no AFI word -> polite refusal, no LLM call
- "unsure": let the agent decide (prompt rule 5)
"""
import re

from agent.places import clean, find_lot_and_gouv

_AFI_WORDS = re.compile(
    r"\b(afi|zones?|lots?|terrains?|parcelles?|prix|tarifs?|m2|m²|surfaces?|superficies?|usines?|industri\w*|"
    r"invest\w*|cahiers?|charges|acqui\w*|achat|acheter|louer|location|dossiers?|procedures?|demarches?|"
    r"amenag\w*|lotissement|electricite|eau|gaz|autoroute|port|aeroport|disponibles?|land|plots?|price|factory|"
    r"industrial|soum|9at3a|ard|mante9a|manti9a|blasa|bled|"
    r"(?:ال|بال|و|ب|ف)?(?:منطق\w*|مقس\w*|ارض|قطع\w*|سعر|اسعار|ثمن|مساح\w*|مصنع|صناع\w*|استثمار|كراس|وكال\w*))\b"
)
_OFF_TOPIC = re.compile(
    r"\b(football|foot|match|messi|ronaldo|esperance|club africain|etoile du sahel|ligue|coupe du monde|"
    r"president|election\w*|politi\w*|parti|gouvernement|guerre|religion|recette|cuisine|meteo|blague|"
    r"joke|weather|recipe|poem|poeme|chanson|film|movie|"
    r"(?:ال|بال|و|ب|ف)?(?:كر[ةه]|مبارا[ةه]|انتخاب\w*|سياس\w*|رئيس|حرب|طقس|نكت[ةه]|طبخ))\b"
)
_MATH = re.compile(r"\d+\s*[-+*/x×÷^]\s*\d+|\b(calcul\w*|equation|derivee|integrale|solve)\b")


def topic_guard(message: str) -> str:
    text = clean(message)
    places = find_lot_and_gouv(message)
    if places["lot"] or places["gouvs"] or places["zones"] or _AFI_WORDS.search(text):
        return "on"
    if _OFF_TOPIC.search(text) or _MATH.search(text):
        return "off"
    return "unsure"


# ---------- number guard ----------
# Every number shown to the user must come from a tool result (or the user's own words).
# Integers below 10 are ignored ("3 options", "étape 2"): too common to check, low risk.

_TAG = re.compile(r"\[\[[^\]]*\]\]")
_URL = re.compile(r"https?://\S+|www\.\S+")
_PHONE = re.compile(r"\+?216[\s\d]{8,12}")
_TIME = re.compile(r"(?<![\d.,])([01]?\d|2[0-3])\s?[hH:]\s?([0-5]\d)(?!\d)")
_NUMBER = re.compile(r"(?<![\w.,])\d{1,3}(?:[   ]\d{3})+(?:[.,]\d+)?(?![\w])|(?<![\w])\d+(?:[.,]\d+)?")
_AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,")


def extract_numbers(text: str) -> list[tuple[str, float]]:
    """-> [(as written, value)] outside tags, links and phone numbers. '5 016' -> 5016, '70,5' -> 70.5."""
    text = text.translate(_AR_DIGITS)
    text = _PHONE.sub(" ", _URL.sub(" ", _TAG.sub(" ", text)))
    found = []
    # clock times ("13h15", "13:15", "13 h 15") are one value, 13.15, in answers and tool results alike
    for m in _TIME.finditer(text):
        found.append((m.group(0), int(m.group(1)) + int(m.group(2)) / 100))
    text = _TIME.sub(" ", text)
    for m in _NUMBER.finditer(text):
        raw = m.group(0)
        compact = re.sub(r"[   ]", "", raw).replace(",", ".")
        try:
            found.append((raw, float(compact)))
        except ValueError:
            continue
    return found


def _values(texts: list[str]) -> set[float]:
    values: set[float] = set()
    for t in texts:
        for _, v in extract_numbers(t):
            values.add(round(v, 2))
        # numbers glued in JSON ("5016", "45.0") are also caught by the plain-number pattern above
    return values


def number_guard(answer: str, tool_outputs: list[str], allowed_texts: list[str]) -> list[str]:
    """-> numbers in `answer` not found in tool outputs or allowed texts (user messages, AFI contact). [] = OK."""
    allowed = _values(tool_outputs + allowed_texts)
    bad = []
    for raw, value in extract_numbers(answer):
        if value < 10 and value.is_integer():
            continue
        if round(value, 2) not in allowed:
            bad.append(raw.strip())
    return bad
