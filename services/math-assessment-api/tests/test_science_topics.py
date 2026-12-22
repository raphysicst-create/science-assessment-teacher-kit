"""Verify word search, subtopics and folded course-wide tasks on /references.

Run pytest services/math-assessment-api/tests/test_science_topics.py.
"""

import sqlite3
import unicodedata
from contextlib import closing

import pytest

from app.science_topics import TOPIC_LABELS, UNIT_PATTERNS, card_topics, is_common_task
from app.settings import science_axes

SPECIFIC_HEAT = "03-3"
HEAT_TRANSFER = "03-2"
# (제목, 평가 개요) 네 장을 모두 열 단원으로 둔다.
HEAT_CARDS = (
    ("비열 측정 실험", "물질의 비열을 비교한다."),
    ("탐구 보고서", "열의 이동 방식을 비교한다."),
    ("포트폴리오", "수업 활동지를 모아 정리한다."),
    ("상태 변화와 100% BTB", "제목만으로는 소주제를 알 수 없다."),
)


@pytest.fixture
def heat(science_demo):
    with closing(sqlite3.connect(science_demo["database"])) as connection, connection:
        items = [
            row[0]
            for row in connection.execute("SELECT item_id FROM assessment_items ORDER BY item_id")
        ]
        connection.execute("DELETE FROM assessment_item_axes WHERE axis = 'unit'")
        for item_id, (title, overview) in zip(items, HEAT_CARDS, strict=True):
            connection.execute(
                "UPDATE assessment_items SET title = ?, overview = ? WHERE item_id = ?",
                (title, overview, item_id),
            )
            connection.execute(
                "INSERT INTO assessment_item_axes "
                "(item_id, axis, value, rank, status, basis, evidence, locator, rule_version) "
                "VALUES (?, 'unit', '03', 1, 'confirmed', 'area_name', '열', '{}', 'test')",
                (item_id,),
            )

    def get(status=200, **params):
        response = science_demo["client"].get("/api/v1/references", params=params)
        assert response.status_code == status, response.text
        return response.json()

    return get


def titles(payload) -> set[str]:
    assert payload["total_items"] == len(payload["items"])
    return {card["title"] for card in payload["items"]}


def test_every_unit_with_rules_exists_and_ids_are_unique():
    assert set(UNIT_PATTERNS) <= set(science_axes()["units"])
    assert len(TOPIC_LABELS) == sum(len(rules) for rules in UNIT_PATTERNS.values())
    assert TOPIC_LABELS[SPECIFIC_HEAT] == "비열"


def test_title_decides_before_the_overview():
    assert card_topics("03", "비열 측정", "열의 이동도 다룬다") == [SPECIFIC_HEAT]
    assert card_topics("03", "탐구 보고서", "전도와 대류") == [HEAT_TRANSFER]
    assert card_topics("16", "비열 측정", "") == []


def test_common_task_never_names_a_subtopic():
    assert is_common_task("03", "포트폴리오", "수업 참여")
    assert not is_common_task("03", "비열 포트폴리오", "")
    # 규칙이 없는 단원에서는 소주제가 없다는 것을 확인할 수 없으므로 접지 않는다.
    assert not is_common_task("16", "포트폴리오", "")


def test_search_reads_title_and_overview_and_ignores_spacing(heat):
    assert titles(heat(q="비열")) == {"비열 측정 실험"}
    assert titles(heat(q="열의이동")) == {"탐구 보고서"}
    assert titles(heat(q="상태변화")) == titles(heat(q="상태 변화")) == {"상태 변화와 100% BTB"}
    assert titles(heat(q="btb")) == {"상태 변화와 100% BTB"}
    assert titles(heat(q="비열 포트폴리오")) == set()
    assert titles(heat(q=unicodedata.normalize("NFD", "비열"))) == {"비열 측정 실험"}


def test_two_letter_words_do_not_join_neighbours(heat):
    # "이동 방식"의 띄어 쓴 글자를 붙여 "동방"을 찾지 않는다.
    assert titles(heat(q="동방")) == set()


def test_search_symbols_are_plain_text(heat):
    for symbol in ("%", "_", "\\", "'"):
        expected = {"상태 변화와 100% BTB"} if symbol == "%" else set()
        assert titles(heat(q=symbol)) == expected
    assert heat(q="   ")["total_items"] == len(HEAT_CARDS)


def test_topic_counts_match_the_filtered_list(heat):
    payload = heat(unit="03")
    counts = {row["value"]: row["item_count"] for row in payload["axes"]["topics"]}
    assert list(counts) == [topic for topic in TOPIC_LABELS if topic.startswith("03")]
    for topic, count in counts.items():
        listed = heat(unit="03", topic=topic)
        assert listed["total_items"] == count
        # 고른 소주제가 있어도 다른 소주제의 수는 그대로 보여야 바꿔 누를 수 있다.
        assert listed["axes"]["topics"] == payload["axes"]["topics"]
    assert titles(heat(unit="03", topic=SPECIFIC_HEAT)) == {"비열 측정 실험"}


def test_common_tasks_split_the_unit_without_losing_cards(heat):
    everything = heat(unit="03")
    kept = heat(unit="03", common="exclude")
    folded = heat(unit="03", common="only")
    assert titles(folded) == {"포트폴리오"}
    assert titles(kept) | titles(folded) == titles(everything)
    assert {page["common_items"] for page in (everything, kept, folded)} == {1}
    # 단원 목록의 수는 접은 카드까지 세고, 활동 탭의 수는 보이는 목록과 맞는다.
    unit = next(row for row in kept["axes"]["units"] if row["value"] == "03")
    assert unit["item_count"] == len(HEAT_CARDS)
    assert sum(row["item_count"] for row in kept["axes"]["activities"]) <= kept["total_items"]


def test_groups_need_their_unit(heat):
    assert heat()["axes"]["topics"] == []
    assert heat(unit="16")["axes"]["topics"] == []
    for params in (
        {"topic": SPECIFIC_HEAT},
        {"topic": SPECIFIC_HEAT, "unit": "04"},
        {"topic": "03-9", "unit": "03"},
        {"common": "only"},
        {"common": "hide", "unit": "03"},
        {"q": "가" * 101},
    ):
        heat(status=422, **params)
