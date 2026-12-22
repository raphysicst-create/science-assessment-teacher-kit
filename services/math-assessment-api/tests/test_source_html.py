import pytest

from app.source_html import restore_escaped_table_rows, rubric_tables_from_source_html


def test_restores_pdf_escaped_rows_as_a_safe_html_table() -> None:
    escaped = (
        "<p>&lt;tr&gt;&lt;th colspan=&quot;2&quot;&gt;수행평가명&lt;/th&gt;"
        "&lt;td&gt;열의 이동 실험&lt;/td&gt;&lt;/tr&gt;</p>"
        "<p>&lt;tr&gt;&lt;th&gt;반영비율&lt;/th&gt;&lt;td&gt;20%&lt;/td&gt;"
        "&lt;td onclick=&quot;alert(1)&quot;&gt;원문 값&lt;/td&gt;&lt;/tr&gt;</p>"
        "<script>alert('unsafe')</script>"
    )

    restored = restore_escaped_table_rows(escaped)

    assert "&lt;tr" not in restored
    assert '<table><tr><th colspan="2">수행평가명</th>' in restored
    assert "열의 이동 실험" in restored
    assert "onclick" not in restored
    assert "<script" not in restored


def test_keeps_already_safe_source_html_unchanged() -> None:
    source = "<table><tr><th>평가명</th><td>과학 독서 글쓰기</td></tr></table>"

    assert restore_escaped_table_rows(source) == source


def test_reads_rubric_tables_from_the_restored_source_without_rewriting_cells() -> None:
    source = (
        "<table><tr><th>평가명</th><td>과학 독서 글쓰기</td></tr></table>"
        "<table><tr><th>평가요소</th><th>채점기준</th><th>배점</th></tr>"
        "<tr><td>근거</td><td>과학적 근거가 타당함</td><td>10점</td></tr></table>"
    )

    rubric = rubric_tables_from_source_html(source)

    assert "평가명" not in rubric
    assert "평가요소" in rubric
    assert "과학적 근거가 타당함" in rubric
    assert rubric.startswith("<table>")


FLATTENED_CARD = (
    "<p>열의 이동 실험</p>"
    "<p>| 성취기준 | 성취기준별 성취수준 |</p>"
    "<p>| [9과03-01] | A | 열의 이동을 설명할 수 있다. |</p>"
    "<p>| 평가 요소 | 실험 설계, 결과 해석 |</p>"
    "<p>| 평가 방법 | ■ 실험·실습 □ 포트폴리오 |</p>"
    "<p>| 평가 요소 | 수행 수준(채점기준) | 배점 |</p>"
    "<p>| 결과</p><p>해석 | 결과를 근거를 들어 정확하게 해석함. | 10 |</p>"
    "<p>| 결과 해석이 일부 부정확함. | 8 |</p>"
    "<p>| 장기 미인정 결석자 | 5</p>"
)


def test_reads_the_rubric_from_rows_flattened_to_pipe_paragraphs() -> None:
    rubric = rubric_tables_from_source_html(FLATTENED_CARD)

    assert rubric.startswith("<p>| 평가 요소 | 수행 수준(채점기준) | 배점 |</p>")
    assert "<p>| 결과</p><p>해석 | 결과를 근거를 들어 정확하게 해석함. | 10 |</p>" in rubric
    assert rubric.endswith("<p>| 장기 미인정 결석자 | 5</p>")
    assert "성취기준별" not in rubric
    assert "포트폴리오" not in rubric


@pytest.mark.parametrize(
    "header, rows",
    [
        ("| 채점요소 | 기대수행 | 척도 |", ("| 설계 | 바르게 함 | 우수 |", "| 덜 함 | 미흡 |")),
        ("| 평가요소 | 채점기준 |", ("| 설계 | 바르게 설계함. 10 |", "| 일부 설계함. 6점 |")),
        ("| 평가요소 | 수행수준(채점기준) 배점 |", ("| 설계 (40점) |", "| 일부 설계함 (20점) |")),
    ],
)
def test_reads_the_score_styles_schools_use(header, rows) -> None:
    source = "".join(f"<p>{row}</p>" for row in (header, *rows))

    assert rubric_tables_from_source_html(source) == source


@pytest.mark.parametrize(
    "source",
    [
        # Points per element, but no description of what earns them.
        "<p>| 성취기준 | [9과08-01] 밀도를 설명할 수 있다. |</p>"
        "<p>| 평가요소 (배점) | 실험 도구 사용 (20) | 측정의 정확성 (50) |</p>",
        # The words appear, the scored rows do not.
        "<p>| 평가 요소 | 탄성력 설명하기 |</p><p>| 평가 시기 | 9월 4주 |</p>",
        "<p>| 평가 요소 | 채점기준 | 배점 |</p><p>| 내부 규정에 의해 비공개 처리함 |</p>",
        "<p>평가요소와 채점기준은 수업 시간에 안내하며 배점은 10점이다.</p>",
    ],
)
def test_does_not_call_a_mention_of_criteria_a_rubric(source) -> None:
    assert rubric_tables_from_source_html(source) == ""
