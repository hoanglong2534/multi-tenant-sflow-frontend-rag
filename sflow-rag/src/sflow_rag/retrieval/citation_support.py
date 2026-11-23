"""Sửa số trích dẫn trỏ nhầm đoạn — hàm thuần, chạy trước hậu kiểm trích dẫn.

Mô hình đôi khi ghi `[2]` sau một ý nằm ở đoạn 1. Với mỗi cụm dấu `[n]`, lấy phần câu đứng ngay trước nó làm "ý được
trích", rồi đo mức các từ của ý đó có mặt trong từng đoạn đã cấp (bỏ dấu tiếng Việt, bỏ từ nối; con số trong ý phải có
trong đoạn). Dấu nào trỏ đúng đoạn chứa ý thì giữ. Không dấu nào trong cụm trỏ đúng mà có một đoạn khác chứa rõ ý đó
thì đổi sang đoạn ấy. Không đoạn nào chứa rõ thì giữ nguyên — so từ ngữ không đủ chắc để xoá trích dẫn của một ý viết
lại bằng lời khác.
"""

import re

from sflow_rag.ingestion.text_tools import strip_accents

MARK_GROUP = re.compile(r"(?:\[\d{1,3}\][ \t]*,?[ \t]*)*\[\d{1,3}\]")
"""Một cụm dấu trích dẫn liền nhau, ví dụ `[1]`, `[1][3]`, `[1], [2]`."""

MARK_NUMBER = re.compile(r"\[(\d{1,3})\]")
"""Số trong một dấu."""

WORD = re.compile(r"[^\W_]+")
"""Một từ hoặc một con số."""

NUMBER = re.compile(r"\d+")
"""Con số trong ý được trích."""

STOP_WORDS_TEXT = (
    "va la cua cac nhung duoc trong cho voi khi thi de co khong mot nay do theo ve tu den tai se da neu hoac bi "
    "nhu sau truoc moi vao ra con phai ma cung hon nhat tren duoi nao gi rang nen vi boi hay chi cu tung nhieu it "
    "the and or of to in on for is are be by with from as at that this it an a"
)
STOP_WORDS = frozenset(STOP_WORDS_TEXT.split())
"""Từ nối, từ chức năng (đã bỏ dấu) — không dùng để so ý."""

SUPPORT_TO_KEEP = 0.5
"""Ít nhất chừng này phần từ của ý có trong đoạn thì coi là đoạn chứa ý."""

NUMBER_MISSING_FACTOR = 0.5
"""Ý có con số mà đoạn không có con số nào trong đó thì mức chứa bị nhân hệ số này."""

MIN_CLAIM_WORDS = 3
"""Ý ngắn hơn chừng này từ (sau khi bỏ từ nối) thì không đủ căn cứ để sửa — giữ nguyên dấu của mô hình."""


def align_citations(text: str, contents: list[str]) -> str:
    """Câu trả lời với dấu `[n]` trỏ nhầm đã được đổi sang đoạn chứa ý; `contents[i]` là chữ của đoạn số `i + 1`."""
    if not contents:
        return text
    chunk_words = [_words(content) for content in contents]
    chunk_numbers = [set(NUMBER.findall(content)) for content in contents]
    parts: list[str] = []
    position = 0
    for group in MARK_GROUP.finditer(text):
        claim = _claim_before(text, position, group.start())
        numbers = [int(number) for number in MARK_NUMBER.findall(group.group())]
        replacement = _better_numbers(claim, numbers, chunk_words, chunk_numbers)
        parts.append(text[position : group.start()])
        parts.append(group.group() if replacement is None else "".join(f"[{n}]" for n in replacement))
        position = group.end()
    parts.append(text[position:])
    return "".join(parts)


def support(claim: str, chunk_words: set[str], chunk_numbers: set[str]) -> float:
    """Mức đoạn chứa ý: phần từ của ý có trong đoạn, giảm một nửa khi ý có con số mà đoạn thiếu số đó."""
    words = _words(claim)
    if not words:
        return 0.0
    share = len(words & chunk_words) / len(words)
    claim_numbers = set(NUMBER.findall(claim))
    if claim_numbers and not claim_numbers <= chunk_numbers:
        share *= NUMBER_MISSING_FACTOR
    return share


def _better_numbers(
    claim: str, numbers: list[int], chunk_words: list[set[str]], chunk_numbers: list[set[str]]
) -> list[int] | None:
    """Số đoạn thay cho cụm dấu; `None` khi giữ nguyên cụm."""
    count = len(chunk_words)
    valid = [n for n in numbers if 1 <= n <= count]
    if not valid or len(_words(claim)) < MIN_CLAIM_WORDS:
        return None
    scores = {n: support(claim, chunk_words[n - 1], chunk_numbers[n - 1]) for n in range(1, count + 1)}
    if any(scores[n] >= SUPPORT_TO_KEEP for n in valid):
        return None
    best = max(scores, key=lambda n: scores[n])
    if scores[best] < SUPPORT_TO_KEEP:
        return None
    return [best]


def _claim_before(text: str, start: int, end: int) -> str:
    """Ý được trích: chữ từ dấu trước (hoặc đầu dòng) tới cụm dấu này. Không lấy rộng ra cả dòng — dòng có thể gồm
    nhiều ý trích từ những đoạn khác nhau."""
    line_start = text.rfind("\n", 0, end) + 1
    return text[max(start, line_start) : end]


def _words(text: str) -> set[str]:
    plain = strip_accents(text).lower()
    return {word for word in WORD.findall(plain) if word not in STOP_WORDS and (len(word) > 1 or word.isdigit())}
