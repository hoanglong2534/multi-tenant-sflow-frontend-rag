"""Kiểm hạn mức của gói trước khi nhận một tài liệu tri thức: dung lượng (tính chung với tệp đính kèm đơn) và trần
số đoạn. Hàm thuần — số liệu đầu vào do nơi gọi đọc từ CSDL và service Java."""

from sflow_rag.clients.schemas import TenantPackage
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import decimal_message

BYTES_PER_GB = 1024**3
"""Số byte của 1 GB."""

GB_DIGITS = 2
"""Số chữ số thập phân khi nêu dung lượng đã dùng."""


def check_storage(package: TenantPackage, used_bytes: int, incoming_bytes: int) -> None:
    """Tệp mới cộng dung lượng đã dùng không được vượt hạn mức của gói; hạn mức `None` là không giới hạn.

    Raises:
        AppError: 429 "Không tải tệp lên được. Gói … cho phép … GB…".
    """
    if package.storage_limit_gb is None:
        return
    if used_bytes + incoming_bytes <= package.storage_limit_gb * BYTES_PER_GB:
        return
    params: dict[str, object] = {
        "ten_goi": package.package_name,
        "han_muc": package.storage_limit_gb,
        "hien_tai": decimal_message(used_bytes / BYTES_PER_GB, GB_DIGITS),
    }
    raise AppError(429, "MSG-41", params)


def check_chunk_room(package: TenantPackage, used: int) -> None:
    """Kho đã chạm trần số đoạn của gói thì không nhận thêm tài liệu; trần `None` là không giới hạn. Trần áp dụng
    cả khi doanh nghiệp dùng khoá mô hình riêng, vì kho nằm trên hạ tầng của nền tảng.

    Raises:
        AppError: 429 "Kho tri thức đã dùng …/… đoạn của gói …".
    """
    limit = package.max_knowledge_chunks
    if limit is None or used < limit:
        return
    raise AppError(429, "MSG-121", {"hien_tai": used, "tran": limit, "ten_goi": package.package_name})
