"""Đọc markdown rút gọn của tài liệu hư cấu thành các khối: tiêu đề, đoạn văn, dòng gạch đầu dòng, bảng.

Chỉ hỗ trợ đúng phần các tệp nguồn dùng: `#` tới `####`, đoạn văn (các dòng liền nhau gộp một đoạn), dòng `- `,
bảng kẻ `|` có dòng phân cách. Không có chữ đậm, nghiêng hay liên kết — chữ giữ nguyên như viết.
"""

import re
from dataclasses import dataclass

MAX_HEADING_LEVEL = 4
"""Cấp tiêu đề sâu nhất: 1 là tên tài liệu, 2–4 là chương, điều, mục."""

_SEPARATOR_CELL = re.compile(r":?-{3,}:?")


@dataclass(frozen=True)
class Heading:
    """Tiêu đề; `level` 1 là tên tài liệu, 2–4 là chương, điều, mục."""

    level: int
    text: str


@dataclass(frozen=True)
class Paragraph:
    """Một đoạn văn."""

    text: str


@dataclass(frozen=True)
class ListItem:
    """Một dòng gạch đầu dòng."""

    text: str


@dataclass(frozen=True)
class Table:
    """Bảng; dòng đầu là tiêu đề cột, mọi dòng cùng số cột."""

    rows: tuple[tuple[str, ...], ...]

    @property
    def header(self) -> tuple[str, ...]:
        """Dòng tiêu đề cột."""
        return self.rows[0]

    @property
    def body(self) -> tuple[tuple[str, ...], ...]:
        """Các dòng dữ liệu."""
        return self.rows[1:]


Block = Heading | Paragraph | ListItem | Table
"""Một khối nội dung của tài liệu."""


def normalize_spaces(text: str) -> str:
    """Gộp mọi khoảng trắng liên tiếp, kể cả xuống dòng, thành một dấu cách — để so chữ không phụ thuộc ngắt dòng."""
    return " ".join(text.split())


def _split_row(line: str, line_number: int) -> tuple[str, ...]:
    if not line.endswith("|"):
        raise ValueError(f"Dòng {line_number}: dòng bảng phải kết thúc bằng '|'")
    return tuple(cell.strip() for cell in line.strip("|").split("|"))


def _is_separator(cells: tuple[str, ...]) -> bool:
    return all(_SEPARATOR_CELL.fullmatch(cell) for cell in cells)


class _Parser:
    """Đọc từng dòng, gom đoạn văn và bảng đang dở, đẩy khối hoàn chỉnh vào danh sách."""

    def __init__(self) -> None:
        self.blocks: list[Block] = []
        self._paragraph: list[str] = []
        self._table: list[tuple[str, ...]] = []
        self._table_start = 0

    def feed(self, line_number: int, raw_line: str) -> None:
        line = raw_line.strip()
        if not line.startswith("|"):
            self._flush_table()
        if not line:
            self._flush_paragraph()
        elif line.startswith("#"):
            self._flush_paragraph()
            self._add_heading(line, line_number)
        elif line.startswith("- "):
            self._flush_paragraph()
            self.blocks.append(ListItem(line[2:].strip()))
        elif line.startswith("|"):
            self._flush_paragraph()
            self._add_table_row(line, line_number)
        else:
            self._paragraph.append(line)

    def finish(self) -> list[Block]:
        self._flush_table()
        self._flush_paragraph()
        return self.blocks

    def _add_heading(self, line: str, line_number: int) -> None:
        marks, _, text = line.partition(" ")
        level = len(marks)
        if marks != "#" * level or not 1 <= level <= MAX_HEADING_LEVEL or not text.strip():
            raise ValueError(f"Dòng {line_number}: tiêu đề sai dạng — {line!r}")
        self.blocks.append(Heading(level, text.strip()))

    def _add_table_row(self, line: str, line_number: int) -> None:
        cells = _split_row(line, line_number)
        if not self._table:
            self._table_start = line_number
        elif _is_separator(cells):
            return
        if self._table and len(cells) != len(self._table[0]):
            raise ValueError(f"Dòng {line_number}: bảng bắt đầu ở dòng {self._table_start} có số cột không đều")
        self._table.append(cells)

    def _flush_paragraph(self) -> None:
        if self._paragraph:
            self.blocks.append(Paragraph(" ".join(self._paragraph)))
            self._paragraph = []

    def _flush_table(self) -> None:
        if not self._table:
            return
        if len(self._table) < 2:
            raise ValueError(f"Dòng {self._table_start}: bảng phải có tiêu đề cột và ít nhất một dòng dữ liệu")
        self.blocks.append(Table(tuple(self._table)))
        self._table = []


def parse_markdown(text: str) -> list[Block]:
    """Đọc cả tệp nguồn thành danh sách khối theo đúng thứ tự xuất hiện."""
    parser = _Parser()
    for line_number, line in enumerate(text.splitlines(), start=1):
        parser.feed(line_number, line)
    return parser.finish()


def block_texts(blocks: list[Block]) -> list[str]:
    """Chữ của từng khối, mỗi ô bảng là một phần tử riêng; khoảng trắng đã gộp."""
    texts: list[str] = []
    for block in blocks:
        if isinstance(block, Table):
            texts.extend(normalize_spaces(cell) for row in block.rows for cell in row)
        else:
            texts.append(normalize_spaces(block.text))
    return texts
