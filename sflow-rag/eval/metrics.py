"""Chỉ số đánh giá truy xuất và trả lời — hàm thuần, không chạm CSDL hay mô hình: thứ hạng đoạn đúng đầu tiên, Hit@k,
MRR, phân vị thời gian, quét ngưỡng có căn cứ."""

import math
from collections.abc import Sequence
from dataclasses import dataclass

from sflow_rag.ingestion.text_tools import normalize_spaces

THRESHOLD_GRID = tuple(round(0.05 * step, 2) for step in range(1, 19))
"""Các mức ngưỡng có căn cứ đem quét: 0,05 → 0,90, bước 0,05."""


@dataclass(frozen=True)
class RankedChunk:
    """Một đoạn trong kết quả truy xuất, theo thứ tự xếp hạng."""

    document_key: str
    """Khoá tài liệu hư cấu chứa đoạn."""
    content: str
    similarity: float


@dataclass(frozen=True)
class ExpectedExcerpt:
    """Đoạn nguồn kỳ vọng của một câu hỏi."""

    document_key: str
    excerpt: str


@dataclass(frozen=True)
class GroundingCase:
    """Một câu hỏi trong phép quét ngưỡng: độ giống của đoạn gần nhất và thứ hạng đoạn đúng."""

    should_answer: bool
    """`True` với câu có đáp án; `False` với câu phải từ chối (không căn cứ, ngoài phạm vi)."""
    best_similarity: float | None
    """Độ giống của đoạn gần nhất trong phạm vi đọc; `None` khi không có đoạn nào."""
    hit_rank: int | None
    """Thứ hạng (đếm từ 1) của đoạn đúng đầu tiên; `None` khi không thấy — chỉ dùng với câu có đáp án."""


@dataclass(frozen=True)
class ThresholdPoint:
    """Kết quả ở một mức ngưỡng."""

    threshold: float
    answered_rate: float
    """Tỉ lệ câu có đáp án vừa đạt ngưỡng vừa có đoạn đúng trong 5 đoạn đầu."""
    refusal_rate: float
    """Tỉ lệ câu phải từ chối mà đoạn gần nhất dưới ngưỡng."""

    @property
    def balanced(self) -> float:
        """Trung bình hai tỉ lệ — chọn ngưỡng theo số này."""
        return (self.answered_rate + self.refusal_rate) / 2


def first_hit_rank(chunks: Sequence[RankedChunk], expected: Sequence[ExpectedExcerpt]) -> int | None:
    """Thứ hạng (đếm từ 1) của đoạn đầu tiên thuộc đúng tài liệu và chứa nguyên văn một đoạn nguồn kỳ vọng; khoảng
    trắng so theo dạng đã gộp. `None` khi không đoạn nào khớp."""
    wanted = [(item.document_key, normalize_spaces(item.excerpt)) for item in expected]
    for rank, chunk in enumerate(chunks, start=1):
        content = normalize_spaces(chunk.content)
        if any(key == chunk.document_key and excerpt in content for key, excerpt in wanted):
            return rank
    return None


def hit_at(ranks: Sequence[int | None], k: int) -> float:
    """Tỉ lệ câu có đoạn đúng trong `k` đoạn đầu."""
    if not ranks:
        return 0.0
    return sum(1 for rank in ranks if rank is not None and rank <= k) / len(ranks)


def mean_reciprocal_rank(ranks: Sequence[int | None]) -> float:
    """MRR: trung bình 1 / thứ hạng đoạn đúng đầu tiên, câu không thấy tính 0."""
    if not ranks:
        return 0.0
    return sum(1 / rank for rank in ranks if rank is not None) / len(ranks)


def percentile(values: Sequence[float], share: float) -> float:
    """Phân vị theo cách "gần nhất về phía trên" (p95 của 20 số là số lớn thứ 19)."""
    if not values:
        return 0.0
    ordered = sorted(values)
    position = max(math.ceil(share * len(ordered)) - 1, 0)
    return ordered[position]


def threshold_point(cases: Sequence[GroundingCase], threshold: float, k: int = 5) -> ThresholdPoint:
    """Tỉ lệ trả lời được và từ chối đúng ở một mức ngưỡng."""
    answerable = [case for case in cases if case.should_answer]
    refusable = [case for case in cases if not case.should_answer]
    answered = sum(1 for case in answerable if _passes(case.best_similarity, threshold) and _within(case.hit_rank, k))
    refused = sum(1 for case in refusable if not _passes(case.best_similarity, threshold))
    return ThresholdPoint(
        threshold=threshold,
        answered_rate=answered / len(answerable) if answerable else 0.0,
        refusal_rate=refused / len(refusable) if refusable else 0.0,
    )


def sweep_thresholds(cases: Sequence[GroundingCase], grid: Sequence[float] = THRESHOLD_GRID) -> list[ThresholdPoint]:
    """Kết quả ở mọi mức ngưỡng của lưới."""
    return [threshold_point(cases, threshold) for threshold in grid]


def best_threshold(points: Sequence[ThresholdPoint]) -> ThresholdPoint:
    """Mức ngưỡng có trung bình hai tỉ lệ cao nhất; bằng nhau thì lấy ngưỡng cao hơn (thà từ chối hơn trả lời sai)."""
    return max(points, key=lambda point: (round(point.balanced, 6), point.threshold))


def _passes(similarity: float | None, threshold: float) -> bool:
    return similarity is not None and similarity >= threshold


def _within(rank: int | None, k: int) -> bool:
    return rank is not None and rank <= k
