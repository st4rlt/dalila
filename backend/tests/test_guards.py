"""Topic guard, language guess, tag cleaning: no LLM call."""
import pytest

from agent.graph import clean_tags, place_hints
from agent.guards import topic_guard
from agent.language import detect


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
    ("نحب قطعة أرض", "ar", "arabic"),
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
