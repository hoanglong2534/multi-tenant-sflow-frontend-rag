"""Kiểu `AuthorizedChunk`: một đoạn tri thức người hỏi được đọc, do kho véc-tơ trả về sau khi lọc phạm vi.

Phần ghép lời nhắc cho mô hình và phần dựng nguồn trích dẫn chỉ nhận kiểu này. Tạo trực tiếp ở nơi khác thì thiếu dấu
niêm phong (mypy báo thiếu tham số, chạy thật báo lỗi) — không thể đưa nhầm đoạn chưa lọc quyền cho mô hình.
"""

from dataclasses import dataclass, field

from sflow_rag.vectorstore.seal import SEAL


@dataclass(frozen=True, kw_only=True)
class AuthorizedChunk:
    """Một đoạn người hỏi được đọc, kèm đủ thông tin để trích dẫn và mở lại tệp gốc."""

    chunk_id: int
    """Khoá đoạn."""
    document_id: int
    """Khoá tài liệu chứa đoạn."""
    document_name: str
    """Tên tài liệu lúc truy xuất."""
    file_id: int
    """Khoá tệp đang phục vụ của tài liệu."""
    file_generation: int
    """Thế hệ tệp (1, 2, … mỗi lần thay tệp) — mở tệp gốc từ trích dẫn cũ thì so số này."""
    file_type: str
    """Loại tệp: `PDF`, `DOCX`, `TXT`, `XLSX`."""
    seq: int
    """Số thứ tự đoạn trong tệp, đếm từ 1."""
    section_path: str | None
    """Vị trí trong tài liệu, ví dụ `Chương II › Điều 5`; `None` khi tài liệu không có tiêu đề."""
    page_from: int | None
    """Trang đầu của đoạn (PDF); `None` với loại tệp không có trang."""
    page_to: int | None
    """Trang cuối của đoạn."""
    content: str
    """Nội dung đoạn."""
    similarity: float
    """Độ giống cô-sin giữa câu hỏi và đoạn, từ -1 tới 1 — dùng để xét ngưỡng có căn cứ."""
    score: float
    """Điểm xếp hạng: bằng độ giống khi chỉ tìm theo nghĩa; điểm hợp nhất thứ hạng khi tìm kết hợp từ khoá."""
    seal: object = field(repr=False, compare=False)
    """Dấu niêm phong của kho véc-tơ — chỉ hàm truy vấn của kho có."""

    def __post_init__(self) -> None:
        if self.seal is not SEAL:
            raise TypeError("AuthorizedChunk chỉ do hàm truy vấn của kho véc-tơ tạo, sau khi đã lọc phạm vi đọc")
