"""Các hàm chỉ số của bộ đánh giá: thứ hạng đoạn đúng, Hit@k, MRR, phân vị, quét và chọn ngưỡng có căn cứ."""

from eval.metrics import (
    ExpectedExcerpt,
    GroundingCase,
    RankedChunk,
    best_threshold,
    first_hit_rank,
    hit_at,
    mean_reciprocal_rank,
    percentile,
    sweep_thresholds,
    threshold_point,
)

CHUNKS = [
    RankedChunk("noi-quy", "Giờ làm việc từ 8 giờ.", 0.71),
    RankedChunk("nghi-phep", "Người lao động được nghỉ hằng năm\n14 ngày   làm việc.", 0.66),
    RankedChunk("nghi-phep", "Nghỉ ốm theo bảo hiểm xã hội.", 0.40),
]


def test_thu_hang_doan_dung_dau_tien_gop_khoang_trang_va_dung_tai_lieu() -> None:
    """Đoạn đúng phải thuộc đúng tài liệu và chứa nguyên văn đoạn nguồn (khoảng trắng, xuống dòng gộp lại)."""
    assert first_hit_rank(CHUNKS, [ExpectedExcerpt("nghi-phep", "nghỉ hằng năm 14 ngày làm việc")]) == 2
    assert first_hit_rank(CHUNKS, [ExpectedExcerpt("noi-quy", "nghỉ hằng năm 14 ngày")]) is None
    assert first_hit_rank(CHUNKS, []) is None


def test_hit_at_k_va_mrr() -> None:
    """Hit@k đếm câu có đoạn đúng trong k đầu; MRR trung bình 1/thứ hạng, câu không thấy tính 0."""
    ranks = [1, 2, None, 6]
    assert hit_at(ranks, 1) == 0.25
    assert hit_at(ranks, 5) == 0.5
    assert mean_reciprocal_rank(ranks) == (1 + 0.5 + 1 / 6) / 4
    assert hit_at([], 5) == mean_reciprocal_rank([]) == 0.0


def test_phan_vi_gan_nhat_ve_phia_tren() -> None:
    """p95 của 20 số là số lớn thứ 19; p50 của 4 số là số thứ 2."""
    assert percentile([float(value) for value in range(1, 21)], 0.95) == 19.0
    assert percentile([4.0, 1.0, 3.0, 2.0], 0.5) == 2.0
    assert percentile([], 0.95) == 0.0


def test_quet_va_chon_nguong() -> None:
    """Ngưỡng thấp: trả lời được hết nhưng không từ chối được; ngưỡng cao: ngược lại; chọn mức cân bằng nhất, bằng
    nhau thì lấy ngưỡng cao hơn."""
    cases = [
        GroundingCase(should_answer=True, best_similarity=0.70, hit_rank=1),
        GroundingCase(should_answer=True, best_similarity=0.55, hit_rank=3),
        GroundingCase(should_answer=True, best_similarity=0.80, hit_rank=None),
        GroundingCase(should_answer=False, best_similarity=0.45, hit_rank=None),
        GroundingCase(should_answer=False, best_similarity=None, hit_rank=None),
    ]
    low = threshold_point(cases, 0.3)
    assert (low.answered_rate, low.refusal_rate) == (2 / 3, 0.5)
    high = threshold_point(cases, 0.9)
    assert (high.answered_rate, high.refusal_rate) == (0.0, 1.0)
    chosen = best_threshold(sweep_thresholds(cases))
    assert chosen.threshold == 0.55
    assert (chosen.answered_rate, chosen.refusal_rate) == (2 / 3, 1.0)
