"""Topic guard (free, keyword-based). Number guard comes in step 6.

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
