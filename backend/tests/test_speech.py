from agent.speech import is_arabizi, spoken_text, tunisian_number


def test_tunisian_numbers():
    assert tunisian_number(2) == "زوز"
    assert tunisian_number(12) == "طناش"
    assert tunisian_number(34) == "أربعة وتلاثين"
    assert tunisian_number(38) == "تمنية وتلاثين"
    assert tunisian_number(100) == "مية"
    assert tunisian_number(250) == "ميتين وخمسين"
    assert tunisian_number(1000) == "ألف"
    assert tunisian_number(2763) == "ألفين وسبعمية وتلاثة وستين"
    assert tunisian_number(5000) == "خمس آلاف"
    assert tunisian_number(25000) == "خمسة وعشرين ألف"
    assert tunisian_number(1_200_000) == "مليون وميتين ألف"


def test_tags_become_labels_and_buttons_are_dropped():
    s = spoken_text("في [[ZONE:12:الحنشة]] فمّا [[LOT:7:مقسم 8]].\n[[CHOIX:نحب نعرف السوم]]", "tn")
    assert "[[" not in s and "الحنشة" in s and "مقسم" in s and "السوم" not in s


def test_numbers_and_units_said_the_tunisian_way():
    s = spoken_text("فمّا 34 مقسم، والسوم 38 د/م². المساحة 2 763 م² و12,1 هك، وعلى بعد 4 كم.", "tn")
    for said in ("أربعة وتلاثين", "تمنية وتلاثين دينار للمتر المربع", "ألفين وسبعمية وتلاثة وستين متر مربع",
                 "طناش فاصل واحد هكتار", "أربعة كيلومتر"):
        assert said in s, said
    assert not any(ch.isdigit() for ch in s)


def test_unit_words_inside_normal_words_are_untouched():
    s = spoken_text("نحب نعاونكم، شنوة يلزمكم؟", "tn")
    assert s == "نحب نعاونكم، شنوة يلزمكم؟"


def test_contact_block_becomes_one_sentence():
    answer = "السوم ما تنشرش.\nAFI : +216 71 124 260 — www.afi.nat.tn — 9 et 13 rue Chott Mariem, Tunis"
    s = spoken_text(answer, "tn")
    assert "+216" not in s and "www" not in s and "الكوردونيات" in s


def test_other_languages_keep_digits_and_lose_markdown():
    s = spoken_text("**Prix** : 38 DT/m² à [[ZONE:3:EL HANCHA]], voir [la fiche](https://afi.tn/x).", "fr")
    assert s == "Prix : 38 DT/m² à EL HANCHA, voir la fiche."


def test_arabizi_is_detected():
    a = "Famma 34 9at3a f El Hancha, soum el metre 38 dinar."
    assert is_arabizi(a, "tn")
    assert "34" in spoken_text(a, "tn")  # the voice reads digits itself in arabizi
    assert not is_arabizi("فمّا مقاسم", "tn")
    assert not is_arabizi("Bonjour", "fr")


def test_long_answers_are_cut_at_a_sentence_end():
    s = spoken_text("جملة قصيرة. " * 200, "tn")
    assert len(s) <= 1000 and s.endswith(".")


def test_speech_parts_start_short_and_keep_every_sentence():
    from agent.speech import speech_parts
    text = "جملة أولى قصيرة. " + " ".join(f"جملة رقم {i} فيها شوية كلام زايد باش تطول." for i in range(30))
    parts = speech_parts(text)
    assert 2 <= len(parts) <= 3
    assert len(parts[0]) <= 160
    assert " ".join(parts).split() == text.split()  # nothing lost or added
    assert speech_parts("Une seule phrase.") == ["Une seule phrase."]


def test_table_is_read_row_by_row():
    answer = ("Voici la comparaison :\n| Zone | Prix | Lots |\n|---|---:|---|\n"
              "| [[ZONE:1:Bizerte]] | 100 TND/m² | 3 |\n| [[ZONE:2:Sfax]] | — | 5 |")
    said = spoken_text(answer, "fr")
    assert "|" not in said and "---" not in said and "Prix" not in said
    assert "Bizerte, 100 TND/m², 3." in said
    assert "Sfax, 5." in said
