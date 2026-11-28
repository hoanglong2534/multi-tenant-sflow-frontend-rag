"""Phần không cần CSDL của kho véc-tơ: đoạn đã kiểm quyền chỉ tạo được bằng dấu niêm phong của kho, biểu thức từ khoá
rút từ câu hỏi."""

import dataclasses

import pytest

from sflow_rag.vectorstore.authorized import AuthorizedChunk
from sflow_rag.vectorstore.pg_vector_store import MAX_KEYWORDS, keyword_query
from sflow_rag.vectorstore.seal import SEAL

FIELDS: dict[str, object] = {
    "chunk_id": 1,
    "document_id": 2,
    "document_name": "Quy chế nghỉ phép",
    "file_id": 3,
    "file_generation": 1,
    "file_type": "PDF",
    "seq": 4,
    "section_path": "Chương II › Điều 5",
    "page_from": 1,
    "page_to": 2,
    "content": "Người lao động được nghỉ 14 ngày phép năm.",
    "similarity": 0.8,
    "score": 0.8,
}


def test_doan_da_kiem_quyen_chi_tao_duoc_bang_dau_cua_kho_vec_to() -> None:
    """Mang dấu niêm phong của kho thì tạo được; dấu giả hay đối tượng bất kỳ → báo lỗi; đoạn không sửa được."""
    chunk = AuthorizedChunk(**FIELDS, seal=SEAL)  # type: ignore[arg-type]  # dựng từ từ điển chung của ca
    assert chunk.content.startswith("Người lao động")
    with pytest.raises(TypeError, match="kho véc-tơ"):
        AuthorizedChunk(**FIELDS, seal=object())  # type: ignore[arg-type]
    with pytest.raises(dataclasses.FrozenInstanceError):
        chunk.content = "nội dung khác"  # type: ignore[misc]


def test_dau_niem_phong_khong_hien_khi_in_doan() -> None:
    """In đoạn ra nhật ký không kèm dấu niêm phong; hai đoạn cùng nội dung so bằng nhau."""
    chunk = AuthorizedChunk(**FIELDS, seal=SEAL)  # type: ignore[arg-type]
    assert "seal" not in repr(chunk)
    assert chunk == AuthorizedChunk(**FIELDS, seal=SEAL)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("Nghỉ phép năm được bao nhiêu ngày?", "nghỉ | phép | năm | được | bao | nhiêu | ngày"),
        ("phép & (năm | !ngày) <-> 'x'", "phép | năm | ngày | x"),
        ("so_tien A4 a4", "so | tien | a4"),
        ("?!…", ""),
    ],
)
def test_bieu_thuc_tu_khoa_chi_gom_chu_va_so_khong_lap(question: str, expected: str) -> None:
    """Từ khoá viết thường, bỏ lặp, bỏ mọi ký tự đặc biệt của cú pháp tìm toàn văn (không thể làm câu SQL lỗi)."""
    assert keyword_query(question) == expected


def test_bieu_thuc_tu_khoa_cat_bot_cau_hoi_qua_dai() -> None:
    """Câu hỏi rất dài chỉ lấy số từ khoá tối đa."""
    question = " ".join(f"tu{index}" for index in range(MAX_KEYWORDS + 10))
    assert len(keyword_query(question).split(" | ")) == MAX_KEYWORDS
