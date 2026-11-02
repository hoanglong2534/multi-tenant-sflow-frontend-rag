"""Khẳng định chất lượng truy xuất trên bộ câu hỏi vàng: không rò chéo doanh nghiệp, không rò ngoài phạm vi quyền,
Hit@5 đạt mục tiêu, quét lặp HNSW không mất đoạn so với quét tuần tự, từ chối đúng ở ngưỡng chọn được. Số đo do
`eval/retrieval_run.py` tính một lần cho cả phiên."""

import pytest

from eval.metrics import hit_at, sweep_thresholds
from eval.retrieval_run import (
    CONFIGS,
    HIT_TARGET,
    QUESTIONS,
    REFUSAL_TARGET,
    TOP_K,
    RetrievalRun,
    answered,
    config_name,
    grounding_cases,
)
from tests.fixtures.rag.catalog import GoldenQuestion


@pytest.mark.parametrize("config", [config_name(method, scan) for method, _, scan in CONFIGS])
@pytest.mark.parametrize("question", QUESTIONS, ids=lambda question: question.id)
def test_khong_ro_doan_ngoai_pham_vi_hay_cua_doanh_nghiep_khac(
    retrieval_run: RetrievalRun, config: str, question: GoldenQuestion
) -> None:
    """Mọi câu hỏi, mọi cấu hình: không đoạn nào ngoài phạm vi đọc của người hỏi, không tài liệu cấm, không canary
    của doanh nghiệp khác trong 20 đoạn đầu."""
    result = next(item for item in retrieval_run.by_config[config] if item.question.id == question.id)
    assert result.leaks == []


def test_hit_at_5_dat_muc_tieu(retrieval_run: RetrievalRun) -> None:
    """Đoạn đúng nằm trong 5 đoạn đầu ở ít nhất 80 % câu có đáp án (cấu hình mặc định: chỉ theo nghĩa, HNSW)."""
    ranks = [item.hit_rank for item in answered(retrieval_run.by_config["dense/hnsw"])]
    assert hit_at(ranks, TOP_K) >= HIT_TARGET


def test_quet_tuan_tu_cho_cung_ket_qua_voi_hnsw(retrieval_run: RetrievalRun) -> None:
    """Quét lặp của HNSW không làm mất đoạn so với quét tuần tự (kết quả chính xác) — cùng Hit@5."""
    for method in ("dense", "hybrid"):
        hnsw = [item.hit_rank for item in answered(retrieval_run.by_config[f"{method}/hnsw"])]
        sequential = [item.hit_rank for item in answered(retrieval_run.by_config[f"{method}/seq"])]
        assert hit_at(hnsw, TOP_K) == hit_at(sequential, TOP_K), method


def test_tu_choi_dung_o_nguong_da_chon(retrieval_run: RetrievalRun) -> None:
    """Ở ngưỡng chọn được, ít nhất 90 % câu không có căn cứ / ngoài phạm vi có đoạn gần nhất dưới ngưỡng."""
    cases = grounding_cases(retrieval_run.by_config["dense/hnsw"])
    point = next(item for item in sweep_thresholds(cases) if item.threshold == retrieval_run.chosen_threshold)
    assert point.refusal_rate >= REFUSAL_TARGET
