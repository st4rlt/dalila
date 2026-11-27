"""Place finder (agent/places.py): governorates, zones, lot words in fr / ar / arabizi."""
import pytest

from agent.places import GOUV_NAMES, find_lot_and_gouv


def _gouvs(msg: str) -> set[int]:
    return {g["gouv_id"] for g in find_lot_and_gouv(msg)["gouvs"]}


def _zones(msg: str) -> set[int]:
    return {z["code_zone"] for z in find_lot_and_gouv(msg)["zones"]}


@pytest.mark.parametrize("msg,gouv", [
    ("n7eb 9at3a f sfax", 20),
    ("نحب قطعة أرض في صفاقس", 20),
    ("je cherche un terrain à Sousse", 21),
    ("9adech soum el ard b sfa9s", 20),
    ("chnowa les avantages f Kairouan", 10),
])
def test_governorate_found(msg: str, gouv: int) -> None:
    assert gouv in _gouvs(msg)


def test_lot_words() -> None:
    assert find_lot_and_gouv("n7eb 9at3a f sfax")["lot"] is True
    assert find_lot_and_gouv("n9arn bin Sousse w Monastir")["lot"] is False


def test_two_governorates() -> None:
    assert _gouvs("n9arn bin Sousse w Monastir") == {16, 21}


@pytest.mark.parametrize("msg,zone", [
    ("n7eb 9at3a f poudriere", 931001),
    ("نحب نعرف على منطقة البودريار", 931001),
    ("fama lots f borj cedria?", 930202),
    ("terrain à Bir El Kassaa", 930205),
    ("نحب قطعة جديدة في القلعة الكبيرة", 930603),
])
def test_zone_found(msg: str, zone: int) -> None:
    assert zone in _zones(msg)


@pytest.mark.parametrize("msg", ["ana tounsi", "hello"])
def test_nothing_found(msg: str) -> None:
    r = find_lot_and_gouv(msg)
    assert not r["gouvs"] and not r["zones"] and not r["lot"]


def test_gouv_names_cover_24() -> None:
    assert len(GOUV_NAMES) == 24 and GOUV_NAMES[7] == "Gabès"


@pytest.mark.parametrize("text, zone", [("ما هو سعر المتر المربع في الشوطرانة؟", 930303),
                                         ("شن سعر المتر في شوطرانة؟", 930303),
                                         ("واش كاين مقاسم في رأس المرج؟", 932119)])
def test_arabic_spelling_and_question_mark(text: str, zone: int) -> None:
    assert zone in [z["code_zone"] for z in find_lot_and_gouv(text)["zones"]]


@pytest.mark.parametrize("text", ["مطار وميناء", "ميزانية المشروع"])
def test_vowel_rule_no_false_zone(text: str) -> None:
    assert find_lot_and_gouv(text)["zones"] == []
