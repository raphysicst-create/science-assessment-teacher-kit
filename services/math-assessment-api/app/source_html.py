"""Safe presentation repairs for source HTML preserved in the catalogue."""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser

ESCAPED_ROW_PARAGRAPH_RE = re.compile(
    r"<p>\s*(&lt;tr\b.*?&lt;/tr&gt;)\s*</p>",
    flags=re.IGNORECASE | re.DOTALL,
)
ESCAPED_TABLE_WRAPPER_RE = re.compile(
    r"<p>\s*&lt;/?table(?:\s+.*?)?&gt;\s*</p>",
    flags=re.IGNORECASE | re.DOTALL,
)
UNSAFE_BLOCK_RE = re.compile(
    r"<(script|style|iframe|object)\b.*?</\1\s*>",
    flags=re.IGNORECASE | re.DOTALL,
)
TABLE_RE = re.compile(r"<table\b.*?</table\s*>", flags=re.IGNORECASE | re.DOTALL)
PARAGRAPH_RE = re.compile(r"<p\b[^>]*>(.*?)</p\s*>", flags=re.IGNORECASE | re.DOTALL)
CRITERIA_LABEL_RE = re.compile(
    r"채점\s*(?:기준|요소)|수행\s*수준|평가\s*요소|세부\s*(?:평가\s*)?기준|평가\s*척도"
)
SCALE_LABEL_RE = re.compile(r"배점|점수|척도|성취\s*수준")
# A score cell on its own ("10", "8점", "A(50)", "우수") or closing a criterion
# ("... 설명함. 10", "... 해결함 (40점)").
SCORE_CELL_RE = re.compile(
    r"^(?:\(?\d{1,3}(?:\.\d+)?\s*점?\)?|[A-E상중하](?:\s*\([^()]{1,12}\))?|매우\s*우수|우수|보통|미흡)$"
    r"|[.함음임다]\s*\d{1,3}\s*점?$|\(\d{1,3}\s*점\)$"
)
# Header cells are labels; longer cells are content that merely mentions a label.
MAX_HEADER_CELL_LENGTH = 30
MIN_SCORED_ROWS = 2


class _SafeTableParser(HTMLParser):
    allowed_tags = {"table", "thead", "tbody", "tfoot", "tr", "th", "td", "br", "caption"}
    allowed_attrs = {"rowspan", "colspan"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.output: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        if tag not in self.allowed_tags:
            return
        safe_attrs: list[str] = []
        for name, value in attrs:
            if name.lower() not in self.allowed_attrs or value is None:
                continue
            if value.isdigit() and 1 <= int(value) <= 50:
                safe_attrs.append(f' {name.lower()}="{int(value)}"')
        self.output.append(f"<{tag}{''.join(safe_attrs)}>")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "br":
            self.output.append("<br>")

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in self.allowed_tags and tag != "br":
            self.output.append(f"</{tag}>")

    def handle_data(self, data: str) -> None:
        self.output.append(html.escape(data))


def _safe_table(value: str) -> str:
    parser = _SafeTableParser()
    parser.feed(value)
    parser.close()
    return "".join(parser.output)


def restore_escaped_table_rows(value: str) -> str:
    """Turn escaped PDF/HWP table rows into real, safe HTML tables.

    Some converters emitted each ``<tr>`` as escaped text inside a paragraph.
    Consecutive row paragraphs are one source table; the function only restores
    that lost structure and does not rewrite any cell text.
    """

    matches = list(ESCAPED_ROW_PARAGRAPH_RE.finditer(value))
    if not matches:
        return value

    source = ESCAPED_TABLE_WRAPPER_RE.sub("", value)
    matches = list(ESCAPED_ROW_PARAGRAPH_RE.finditer(source))
    output: list[str] = []
    pending_rows: list[str] = []
    cursor = 0

    def flush_rows() -> None:
        if not pending_rows:
            return
        output.append(_safe_table(f"<table>{''.join(pending_rows)}</table>"))
        pending_rows.clear()

    for match in matches:
        between = source[cursor : match.start()]
        if pending_rows and between.strip():
            flush_rows()
            output.append(between)
        elif not pending_rows:
            output.append(between)
        pending_rows.append(html.unescape(match.group(1)))
        cursor = match.end()

    tail = source[cursor:]
    flush_rows()
    output.append(tail)
    return UNSAFE_BLOCK_RE.sub("", "".join(output))


def _visible_text(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(value))).strip()


def _pipe_row_runs(value: str) -> list[list[tuple[int, int, list[str]]]]:
    """Group flattened "| cell | cell |" paragraphs into runs of (start, end, cells) rows.

    The science builder flattens a table that a card covers only in part, so one
    row can span several paragraphs and ends at the first one closed by "|".
    apps/math-assessment-web/app/lib/pipe-row-tables.ts reads the same shape.
    """

    runs: list[list[tuple[int, int, list[str]]]] = [[]]
    row_start: int | None = None
    lines: list[str] = []
    previous_end = 0

    def close_row(end: int) -> None:
        nonlocal row_start
        if row_start is not None:
            cells = [cell.strip() for cell in " ".join(lines).strip("| ").split("|")]
            runs[-1].append((row_start, end, cells))
        row_start = None
        lines.clear()

    for match in PARAGRAPH_RE.finditer(value):
        if value[previous_end : match.start()].strip():
            close_row(previous_end)
            runs.append([])
        text = _visible_text(match.group(1))
        if row_start is None and "|" in text:
            row_start = match.start()
        if row_start is not None:
            lines.append(text)
            if text.endswith("|"):
                close_row(match.end())
        elif runs[-1] and text:
            runs.append([])
        previous_end = match.end()
    close_row(previous_end)
    return [run for run in runs if run]


def _pipe_rubric_header(rows: list[tuple[int, int, list[str]]]) -> int | None:
    """Return the index of the row that heads a scored criteria block.

    A "평가요소 | 채점기준 | 배점" row wins over an earlier row that only lists 평가요소.
    """

    criteria_only: int | None = None
    for index, (_, _, cells) in enumerate(rows):
        labels = [cell for cell in cells if len(cell) <= MAX_HEADER_CELL_LENGTH]
        if not any(CRITERIA_LABEL_RE.search(label) for label in labels):
            continue
        scored = sum(
            any(SCORE_CELL_RE.search(cell) for cell in row[2]) for row in rows[index + 1 :]
        )
        if scored and any(SCALE_LABEL_RE.search(label) for label in labels):
            return index
        if criteria_only is None and scored >= MIN_SCORED_ROWS:
            criteria_only = index
    return criteria_only


def rubric_rows_from_pipe_paragraphs(value: str) -> str:
    """Return the scored criteria rows of flattened tables, as the source paragraphs."""

    source = TABLE_RE.sub("", value)
    blocks: list[str] = []
    for rows in _pipe_row_runs(source):
        header = _pipe_rubric_header(rows)
        if header is not None:
            blocks.append(source[rows[header][0] : rows[-1][1]])
    return "\n".join(blocks)


def rubric_tables_from_source_html(value: str) -> str:
    """Return only the source tables or flattened rows that hold criteria with scores."""

    rubric_tables: list[str] = []
    for match in TABLE_RE.finditer(value):
        table = match.group(0)
        visible = _visible_text(table)
        has_criteria = re.search(
            r"채점\s*기준|평가\s*요소|세부\s*(?:평가\s*)?기준|평가\s*척도",
            visible,
        )
        has_scale = SCALE_LABEL_RE.search(visible)
        if has_criteria and has_scale:
            rubric_tables.append(_safe_table(table))
    pipe_rows = rubric_rows_from_pipe_paragraphs(value)
    if pipe_rows:
        rubric_tables.append(pipe_rows)
    return "\n".join(rubric_tables)
