"""Topic guard, language guess, tag cleaning: no LLM call."""
import pytest

from agent.graph import clean_tags, place_hints
from agent.guards import extract_numbers, number_guard, topic_guard
from agent.language import arabizi_to_arabic, detect, reply_instruction


@pytest.mark.parametrize("msg", [
    "Je cherche un terrain à Sousse", "n7eb 9at3a f sfax", "نحب قطعة أرض في صفاقس",
    "prix du m2 à Choutrana", "What land do you have?", "cahier des charges Ras El Marj",
])
def test_on_topic(msg: str) -> None:
    assert topic_guard(msg) == "on"


@pytest.mark.parametrize("msg", [
    "Combien font 12 x 7 ?", "Qui va gagner le match de foot ?", "parle moi de politique",
    "tell me a joke", "من سيفوز في الانتخابات",
])
def test_off_topic(msg: str) -> None:
    assert topic_guard(msg) == "off"


def test_greeting_is_left_to_agent() -> None:
    assert topic_guard("bonjour") == "unsure"


@pytest.mark.parametrize("msg,lang,script", [
    ("Je cherche un terrain", "fr", "latin"),
    ("I want land please", "en", "latin"),
    ("n7eb 9at3a f sfax", "tn", "latin"),
    ("نحب قطعة أرض", "tn", "arabic"),
    ("أريد قطعة أرض صناعية في سوسة", "ar", "arabic"),
    ("واش كاين أراضي بزاف في قابس", "dz", "arabic"),
    ("شن فيه أراضي في صفاقس نبي نعرف", "ly", "arabic"),
    ("wesh kayen terrain f gabes", "dz", "latin"),
    ("shen fih ard f sfax nabi na3ref", "ly", "latin"),
    ("Ich suche ein Grundstück in Sousse", "de", "latin"),
    ("Sousse bölgesinde arsa arıyorum", "tr", "latin"),
])
def test_detect(msg: str, lang: str, script: str) -> None:
    assert detect(msg) == (lang, script)


def test_clean_tags_drops_unknown_ids() -> None:
    answer = "Voir [[ZONE:930303:CHOUTRANA]] et [[ZONE:999:Inventée]] [[CHOIX:Oui]]"
    out = clean_tags(answer, ['{"zone_id":930303}'])
    assert "[[ZONE:930303:CHOUTRANA]]" in out and "[[ZONE:999" not in out and "Inventée" in out
    assert "[[CHOIX:Oui]]" in out


def test_place_hints() -> None:
    assert "Monastir" in place_hints("terrain à Monastir")
    assert place_hints("bonjour") == ""


def test_short_message_keeps_previous_language() -> None:
    history = [{"role": "user", "content": "n7eb 9at3a f sfax"}, {"role": "assistant", "content": "..."}]
    assert detect("ok", history) == ("tn", "latin")
    assert detect("ok") == ("fr", "latin")


def test_reply_instruction_arabizi() -> None:
    assert "Latin letters" in reply_instruction("tn", "latin")
    assert "Arabic letters" in reply_instruction("tn", "arabic")


def test_arabizi_to_arabic() -> None:
    out = arabizi_to_arabic("n7eb 9at3a f sfax")
    assert "ح" in out and "ق" in out and "ع" in out and not any(c.isascii() and c.isalpha() for c in out)


TOOL = ['{"total_available":30,"lots":[{"num":"17","surface_m2":5016,"price_m2":70}],"airport":45.0}']


def test_extract_numbers_skips_tags_links_phone() -> None:
    nums = [v for _, v in extract_numbers("5 016 m² [[LOT:7059:17]] +216 71 124 260 http://x/1234.pdf ١٧١٩")]
    assert nums == [5016, 1719]


def test_number_guard_ok() -> None:
    assert number_guard("30 lots, 5 016 m² à 70 DT/m², aéroport à 45 km. Étape 2.", TOOL, []) == []


def test_number_guard_catches_invented_total() -> None:
    assert number_guard("Total : 351 120 DT", TOOL, []) == ["351 120"]


def test_number_guard_allows_user_numbers() -> None:
    assert number_guard("Pour 5000 m² :", TOOL, ["terrain de 5000 m2"]) == []


def test_inline_choix_becomes_text() -> None:
    from agent.graph import clean_tags

    answer = "l'[[CHOIX:APIA]], car X.\n\n[[CHOIX:Détails]] [[CHOIX:Autres zones]]"
    assert clean_tags(answer, []) == "l'APIA, car X.\n\n[[CHOIX:Détails]] [[CHOIX:Autres zones]]"
