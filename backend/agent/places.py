"""Keyword place finder: governorates, zones and "lot" words in a message (fr, ar, arabizi).

From the retrieverv1 work (ketwordsearch.py). Data: backend/data/gouvernorats.json, zonenames.json.
"""
import json
import re
import unicodedata
from pathlib import Path

_DATA = Path(__file__).resolve().parents[1] / "data"

# ============================================================
# 1. Load the data once, when the file is imported
# ============================================================
with open(_DATA / "gouvernorats.json", encoding="utf-8") as f:
    GOUVS = json.load(f)

with open(_DATA / "zonenames.json", encoding="utf-8") as f:
    ZONES = json.load(f)

GOUV_NAMES: dict[int, str] = {int(g["gouv_id"]): g["fr"] for g in GOUVS}

# Words that mean "a plot of land". Later, this comes from glossary.json.
LOT_WORDS = ["قطعة", "ارض", "مقسم", "9at3a", "9a3a", "gat3a", "ard",
             "terrain", "lot", "lots", "parcelle", "land", "plot"]

# Words inside zone names that don't help to recognize the zone
NOISE_FR = {"i", "ii", "iii", "iv", "tranche", "traznche", "eme", "plan",
            "extension", "extention", "extetion", "ext", "et", "artisanale",
            "route", "rte", "nord", "zone", "zones", "divers", "les",
            "petits", "metiers", "el", "la", "al", "de"}
NOISE_AR = {"قسط", "اول", "ثاني", "توسعه", "منطقه", "حرفيه", "حره", "طريق",
            "شماليه", "مختلفه", "مناطق", "و"}

# Letters glued to the front of a word: "بصفاقس" = "in Sfax", "fsfax" = "in Sfax"
PREFIX_AR = ["وال", "بال", "فال", "كال", "لل", "ال", "و", "ب", "ف", "ل", "ك"]
PREFIX_LATIN = ["f", "b", "w", "l"]

# Zone names that are also everyday words ("جديدة" = new, "عروسة" = bride).
# Alone, they are too risky: these zones are found by their Latin name only.
AMBIGUOUS_AR = {"قلعه", "جديده", "جمال", "دخان", "طينه", "مطار", "عقبه",
                "شابه", "عروسه", "قربه", "سليمان", "حنشه"}


# ============================================================
# 2. Cleaning: make different spellings look the same
# ============================================================
def clean(text):
    text = text.lower()
    # remove French accents: "à" -> "a", "é" -> "e"
    text = unicodedata.normalize("NFD", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    # unify Arabic letters people write in different ways
    text = re.sub("[أإآ]", "ا", text)
    text = text.replace("ة", "ه").replace("ى", "ي")
    # Arabic punctuation and tatweel are not letters: "المرج؟" -> "المرج "
    text = re.sub("[؟،؛ـ]", " ", text)
    return text


def one_vowel_less(word):
    """Arabic word (5+ letters) with ONE inner long vowel dropped: 'شوطرانه' -> {'شطرانه', 'شوطرنه'}.
    Matches spellings with an extra vowel ('الشوطرانة' vs the DB's 'شطرانة') without the false hits a full
    skeleton gives ('مطار' airport vs 'ماطر' Mateur, 'ميزانية' budget vs 'مزونة' Mazouna)."""
    if not is_arabic(word) or len(word) < 5:
        return set()
    return {word[:i] + word[i + 1:] for i in range(1, len(word) - 1) if word[i] in "اوي"}


def split_words(text):
    """'n7eb 9at3a f Sfax' -> ['n7eb', '9at3a', 'f', 'sfax']"""
    return re.findall(r"[a-z0-9]+|[؀-ۿ]+", clean(text))


def is_arabic(word):
    return re.match(r"[؀-ۿ]", word) is not None


def variants(word):
    """A word plus the same word without its glued prefix.
    'بالقيروان' -> {'بالقيروان', 'قيروان'}"""
    result = {word}
    if is_arabic(word):
        for p in PREFIX_AR:
            if word.startswith(p) and len(word) - len(p) >= 2:
                result.add(word[len(p):])
        result |= {v for w in list(result) for v in one_vowel_less(w)}
    else:
        for p in PREFIX_LATIN:
            if word.startswith(p) and len(word) - len(p) >= 4:
                result.add(word[len(p):])
    return result


def strip_al(word):
    """'القيروان' -> 'قيروان' (only for building the name lists)"""
    if is_arabic(word) and word.startswith("ال") and len(word) > 3:
        return word[2:]
    return word


# ============================================================
# 3. Matching: is this name in the visitor's message?
# ============================================================
def message_words(message):
    """All words of the message, with all their variants, in one set."""
    words = set()
    for w in split_words(message):
        words |= variants(w)
    return words


def has_name(msg_words, name):
    """True if EVERY word of the name is in the message.
    'ben arous' needs both 'ben' and 'arous'."""
    name_words = [strip_al(w) for w in split_words(name)]
    return len(name_words) > 0 and all(w in msg_words for w in name_words)


# ============================================================
# 4. Build the zone index once: the "core" words of each zone
#    "Ghriba Sfax"        -> ["ghriba"]          (gouv name removed)
#    "POUDRIERE II"       -> ["poudriere"]       (number removed)
#    "SOUSSE I"           -> []                  (nothing left: the gouv covers it)
# ============================================================
ALL_GOUV_NAMES = []
for g in GOUVS:
    for n in [g["fr"], g["ar"]] + g["arabizi"]:
        ALL_GOUV_NAMES.append([strip_al(w) for w in split_words(n)])


def remove_gouv_names(words):
    for gname in ALL_GOUV_NAMES:
        n = len(gname)
        i = 0
        while i <= len(words) - n:
            if words[i:i + n] == gname:
                words = words[:i] + words[i + n:]
            else:
                i += 1
    return words


def core_words(name):
    words = [strip_al(w) for w in split_words(name)]
    words = [w for w in words if not re.search(r"\d", w)]   # drop numbers
    words = [w for w in words if w not in NOISE_FR and w not in NOISE_AR]
    return remove_gouv_names(words)


ZONE_INDEX = []
for z in ZONES:
    cores = [c for c in (core_words(z["fr"]), core_words(z["ar"])) if c]
    cores = [c for c in cores if not (len(c) == 1 and c[0] in AMBIGUOUS_AR)]
    if cores:
        ZONE_INDEX.append({"code_zone": z["code_zone"], "nom": z["fr"],
                           "gouv_id": int(z["gouv_id"]), "cores": cores})


# ============================================================
# 5. The main function
# ============================================================
def find_lot_and_gouv(message):
    msg_words = message_words(message)

    lot = any(has_name(msg_words, w) for w in LOT_WORDS)

    gouvs = []
    for g in GOUVS:
        names = [g["fr"], g["ar"]] + g["arabizi"]
        if any(has_name(msg_words, n) for n in names):
            gouvs.append({"gouv_id": g["gouv_id"], "nom": g["fr"]})

    zones = []
    for z in ZONE_INDEX:
        if any(all(w in msg_words for w in core) for core in z["cores"]):
            zones.append({"code_zone": z["code_zone"], "nom": z["nom"]})
            # a zone tells us its gouvernorat too
            if z["gouv_id"] not in [g["gouv_id"] for g in gouvs]:
                g = next(x for x in GOUVS if x["gouv_id"] == z["gouv_id"])
                gouvs.append({"gouv_id": g["gouv_id"], "nom": g["fr"]})

    return {"lot": lot, "gouvs": gouvs, "zones": zones}



# ============================================================
# 6. Quick test: runs only when you do `python -m agent.places`
# ============================================================
if __name__ == "__main__":
    tests = [
        "n7eb 9at3a f sfax",
        "نحب قطعة أرض في صفاقس",
        "je cherche un terrain à Sousse",
        "chnowa les avantages f Kairouan",
        "9adech soum el ard b sfa9s",
        "n9arn bin Sousse w Monastir",
        "n7eb 9at3a f poudriere",
        "fama lots f borj cedria?",
        "نحب نعرف على منطقة البودريار",
        "terrain à Bir El Kassaa",
        "نحب قطعة جديدة في القلعة الكبيرة",
        "ana tounsi",
        "hello",
    ]
    for t in tests:
        print(t, "->", find_lot_and_gouv(t))