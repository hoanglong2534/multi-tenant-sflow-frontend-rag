"""Chia chữ đã bóc thành đoạn theo cấu trúc tài liệu.

- Tiêu đề (Phần › Chương › Mục › Điều…) xếp thành ngăn xếp; mỗi đoạn mang vị trí mục, kế thừa qua trang.
- Không gộp chữ của hai mục vào một đoạn. Trong một mục, câu được gói tới khoảng 512 token, đoạn sau chồng lên
  đoạn trước tối đa 50 token, luôn cắt ở ranh giới câu.
- Dòng bảng gói tối đa 20 dòng một đoạn, không chồng lấn; dòng bảng tính ghi thêm "Dòng a–b" vào vị trí.
- Đoạn văn có câu giống lời ra lệnh cho trợ lý đứng thành đoạn riêng và bị gắn cờ, để phần còn lại của tài liệu
  vẫn được dùng trả lời.
"""

import re
from dataclasses import dataclass

from sflow_rag.ingestion.flagger import looks_like_instruction
from sflow_rag.ingestion.limits import MAX_CHUNK_CHARS, MAX_ROWS_PER_CHUNK, MAX_SECTION_PATH_CHARS, OVERLAP_CHARS
from sflow_rag.ingestion.model import Block, BlockKind, Chunk, ExtractedDocument

SECTION_SEPARATOR = " › "
"""Dấu nối các cấp trong vị trí mục."""

SENTENCE_BREAK = re.compile(r"(?<=[.!?…])\s+")
"""Chỗ có thể là ranh giới câu: sau dấu kết câu và khoảng trắng."""


@dataclass(frozen=True)
class _Unit:
    """Một mẩu không cắt nhỏ hơn được: một câu hoặc một dòng bảng."""

    text: str
    page: int | None
    starts_block: bool
    """Mẩu mở đầu một khối mới — nối với mẩu trước bằng xuống dòng thay vì dấu cách."""
    is_row: bool = False
    """Mẩu là một dòng bảng."""
    row_number: int | None = None
    """Số dòng trên trang tính; dòng bảng của văn bản Word không có."""


def chunk_document(document: ExtractedDocument) -> list[Chunk]:
    """Chia tài liệu thành các đoạn, đánh số từ 1 theo thứ tự trong tệp."""
    builder = _ChunkBuilder()
    for block in document.blocks:
        if block.kind is BlockKind.HEADING:
            builder.open_section(block)
        elif block.kind is BlockKind.ROW:
            builder.add_row(block)
        elif looks_like_instruction(block.text):
            builder.add_isolated_text(block)
        else:
            builder.add_text(block)
    builder.flush()
    return builder.chunks


def split_sentences(text: str) -> list[str]:
    """Tách câu. Chỗ sau dấu kết câu mà chữ kế tiếp viết thường (viết tắt như "v.v. và") không phải ranh giới câu.
    Câu dài quá cỡ một đoạn bị cắt ở khoảng trắng."""
    sentences: list[str] = []
    for piece in SENTENCE_BREAK.split(text.strip()):
        if sentences and piece[:1].islower():
            sentences[-1] += " " + piece
        elif piece:
            sentences.append(piece)
    return [part for sentence in sentences for part in _hard_split(sentence)]


def _hard_split(text: str) -> list[str]:
    """Cắt chữ dài hơn cỡ một đoạn ở khoảng trắng; một từ dài quá cỡ thì cắt ngang từ."""
    parts: list[str] = []
    current = ""
    for word in text.split(" "):
        while len(word) > MAX_CHUNK_CHARS:
            if current:
                parts.append(current)
                current = ""
            parts.append(word[:MAX_CHUNK_CHARS])
            word = word[MAX_CHUNK_CHARS:]
        candidate = f"{current} {word}" if current else word
        if len(candidate) > MAX_CHUNK_CHARS:
            parts.append(current)
            candidate = word
        current = candidate
    if current:
        parts.append(current)
    return parts


class _ChunkBuilder:
    """Gom mẩu chữ của mục đang mở thành đoạn."""

    def __init__(self) -> None:
        self.chunks: list[Chunk] = []
        self.headings: list[tuple[int, str]] = []
        self.window: list[_Unit] = []

    def open_section(self, heading: Block) -> None:
        """Đóng mục đang mở, đặt tiêu đề mới vào đúng cấp của ngăn xếp."""
        self.flush()
        rank = heading.heading_rank if heading.heading_rank is not None else 0
        while self.headings and self.headings[-1][0] >= rank:
            self.headings.pop()
        self.headings.append((rank, heading.text))

    def add_text(self, block: Block) -> None:
        """Thêm một đoạn văn: gói từng câu, đầy cỡ thì sang đoạn mới có chồng lấn."""
        if self._window_has_rows():
            self.flush()
        for index, sentence in enumerate(split_sentences(block.text)):
            self._add_sentence(_Unit(sentence, block.page, starts_block=index == 0))

    def add_isolated_text(self, block: Block) -> None:
        """Thêm đoạn văn giống lời ra lệnh thành đoạn riêng, không chồng lấn với đoạn trước hay sau."""
        self.flush()
        self.add_text(block)
        self.flush()

    def add_row(self, block: Block) -> None:
        """Thêm một dòng bảng; đủ số dòng hoặc đầy cỡ thì sang đoạn mới, không chồng lấn."""
        if self.window and not self._window_has_rows():
            self.flush()
        unit = _Unit(block.text, block.page, starts_block=True, is_row=True, row_number=block.row_number)
        is_full = len(self.window) >= MAX_ROWS_PER_CHUNK
        if is_full or self._window_chars() + len(unit.text) + 1 > MAX_CHUNK_CHARS:
            self.flush()
        self.window.append(unit)

    def flush(self) -> None:
        """Ghi các mẩu đang gom thành một đoạn rồi bắt đầu đoạn mới không chồng lấn."""
        if self.window:
            self._emit(self.window)
        self.window = []

    def _add_sentence(self, unit: _Unit) -> None:
        if self.window and self._window_chars() + len(unit.text) + 1 > MAX_CHUNK_CHARS:
            self._emit(self.window)
            self.window = _overlap_tail(self.window, len(unit.text))
        self.window.append(unit)

    def _window_has_rows(self) -> bool:
        return any(unit.is_row for unit in self.window)

    def _window_chars(self) -> int:
        return sum(len(unit.text) + 1 for unit in self.window)

    def _emit(self, units: list[_Unit]) -> None:
        content = _join(units)
        pages = [unit.page for unit in units if unit.page is not None]
        self.chunks.append(
            Chunk(
                seq=len(self.chunks) + 1,
                content=content,
                section_path=self._section_path(units),
                page_from=min(pages) if pages else None,
                page_to=max(pages) if pages else None,
                flagged=looks_like_instruction(content),
            )
        )

    def _section_path(self, units: list[_Unit]) -> str | None:
        parts = [text for _, text in self.headings]
        rows = [unit.row_number for unit in units if unit.row_number is not None]
        if rows:
            parts.append(f"Dòng {rows[0]}" if rows[0] == rows[-1] else f"Dòng {rows[0]}–{rows[-1]}")
        if not parts:
            return None
        return SECTION_SEPARATOR.join(parts)[:MAX_SECTION_PATH_CHARS]


def _overlap_tail(units: list[_Unit], incoming_chars: int) -> list[_Unit]:
    """Các câu cuối của đoạn vừa ghi, tổng không quá phần chồng lấn, mang sang đầu đoạn mới.

    Không mang câu đầu tiên (để đoạn mới luôn tiến lên) và không mang đến mức đoạn mới không còn chỗ cho câu kế.
    """
    tail: list[_Unit] = []
    total = 0
    for unit in reversed(units[1:]):
        size = len(unit.text) + 1
        if total + size > OVERLAP_CHARS or total + size + incoming_chars > MAX_CHUNK_CHARS:
            break
        tail.insert(0, unit)
        total += size
    return tail


def _join(units: list[_Unit]) -> str:
    """Nối các mẩu: mẩu mở đầu khối mới xuống dòng, câu trong cùng khối cách nhau dấu cách."""
    pieces = [units[0].text]
    for unit in units[1:]:
        pieces.append(("\n" if unit.starts_block else " ") + unit.text)
    return "".join(pieces)
