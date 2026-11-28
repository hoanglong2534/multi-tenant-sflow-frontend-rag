"""Kiểm mã thông báo HS256 bằng cùng khoá với auth-service và đọc danh tính người hỏi.

Danh tính chỉ lấy từ mã thông báo — không bao giờ từ đường dẫn hay nội dung câu hỏi. Mã thông báo không mang
danh sách quyền; quyền tra ở hồ sơ quyền mỗi yêu cầu.
"""

import re
from dataclasses import dataclass

import jwt

from sflow_rag.common.errors import forbidden, unauthorized

ALGORITHM = "HS256"
"""Thuật toán ký mã thông báo — cố định, không đọc từ phần đầu mã để chặn mã giả không ký."""

BEARER_PREFIX = "bearer "
"""Tiền tố của tiêu đề Authorization, so không phân biệt hoa thường."""

TENANT_CODE_PATTERN = re.compile(r"^[a-z0-9-]{3,30}$")
"""Dạng hợp lệ của mã doanh nghiệp trong mã thông báo."""


@dataclass(frozen=True)
class Caller:
    """Người đang gọi, đọc từ mã thông báo đã kiểm."""

    user_id: int
    tenant_code: str
    token: str
    """Mã thông báo nguyên văn — chuyển tiếp sang service khác khi gọi thay mặt người này."""


def read_bearer_token(authorization: str | None) -> str:
    """Tách mã thông báo khỏi tiêu đề `Authorization: Bearer …`; thiếu hoặc sai dạng → 401."""
    if authorization is None or not authorization.lower().startswith(BEARER_PREFIX):
        raise unauthorized()
    token = authorization[len(BEARER_PREFIX) :].strip()
    if token == "":
        raise unauthorized()
    return token


def verify_token(token: str, key: bytes) -> Caller:
    """Kiểm chữ ký, hạn và claim; trả người gọi.

    Sai chữ ký, hết hạn, thiếu `sub` → 401. Thiếu `tenant` (mã thông báo của quản trị nền tảng) → 403, vì
    rag-service chỉ phục vụ phạm vi doanh nghiệp.
    """
    try:
        # Thuật toán khai cố định — không tin phần đầu của mã thông báo để tránh đổi sang thuật toán yếu hơn
        claims = jwt.decode(token, key, algorithms=[ALGORITHM], options={"require": ["sub", "exp"]})
    except jwt.InvalidTokenError as error:
        raise unauthorized() from error
    return _caller_from_claims(claims, token)


def _caller_from_claims(claims: dict[str, object], token: str) -> Caller:
    tenant_code = claims.get("tenant")
    if not isinstance(tenant_code, str):
        raise forbidden()
    if TENANT_CODE_PATTERN.fullmatch(tenant_code) is None:
        raise unauthorized()
    subject = str(claims.get("sub"))
    if not subject.isdigit():
        raise unauthorized()
    return Caller(user_id=int(subject), tenant_code=tenant_code, token=token)


def caller_from_header(authorization: str | None, key: bytes) -> Caller:
    """Đọc và kiểm tiêu đề `Authorization` trong một bước."""
    return verify_token(read_bearer_token(authorization), key)
