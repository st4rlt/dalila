"""Language + script detection, arabizi -> Arabic letters (full version: step 6).

Step 5 keeps a minimal guess, used for the refusal / fallback texts and the final event.
"""
import re

_ARABIC = re.compile(r"[؀-ۿ]")
_ARABIZI = re.compile(r"\b\w*[2379]\w*[a-z]\w*\b|\b(n7eb|nheb|chnowa|chnia|9adech|famma|fama|3and|bech|mte3|"
                      r"barcha|behi|ya3tik|choufli|n7ebb|ena|enti|lmante9a)\b", re.I)
_EN = re.compile(r"\b(the|is|are|what|where|how|i|want|land|price|zone|lots?|please|hello|hi|which)\b", re.I)
_FR = re.compile(r"\b(le|la|les|un|une|des|je|vous|est|quel|quelle|prix|terrain|bonjour|pour|dans|à)\b", re.I)


def detect(message: str) -> tuple[str, str]:
    """-> (lang, script). lang in fr, en, ar, tn; script in latin, arabic."""
    if _ARABIC.search(message):
        return "ar", "arabic"
    if _ARABIZI.search(message):
        return "tn", "latin"
    en, fr = len(_EN.findall(message)), len(_FR.findall(message))
    return ("en", "latin") if en > fr else ("fr", "latin")
