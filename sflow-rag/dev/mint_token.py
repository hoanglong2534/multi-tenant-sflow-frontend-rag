"""Ký mã thông báo thử đúng dạng auth-service, để dán vào nút Authorize của Swagger.

Dùng: `uv run python -m dev.mint_token minhlong 6` (người dùng id 6 của Minh Long) ·
`uv run python -m dev.mint_token minhlong --list` (xem danh sách người dùng mẫu).
"""

import argparse
import sys
import time

import jwt

from dev.be_stub.seed import ALL_TENANT_CODES, load_seed
from sflow_rag.config import get_settings

DEFAULT_HOURS = 8
"""Thời hạn mặc định của mã thông báo, giờ — bằng thời hạn thật."""

SECONDS_PER_HOUR = 3600
"""Số giây của một giờ."""


def mint(tenant_code: str | None, user_id: int, hours: float) -> str:
    """Ký mã thông báo HS256 với claim `sub`, `tenant` (bỏ khi là mã thông báo nền tảng), `iat`, `exp`."""
    issued_at = int(time.time())
    claims: dict[str, object] = {
        "sub": str(user_id),
        "iat": issued_at,
        "exp": issued_at + int(hours * SECONDS_PER_HOUR),
    }
    if tenant_code is not None:
        claims["tenant"] = tenant_code
    return jwt.encode(claims, get_settings().jwt_key, algorithm="HS256", headers={"alg": "HS256"})


def list_users(tenant_code: str) -> None:
    """In danh sách người dùng mẫu của một doanh nghiệp."""
    tenant = load_seed().tenants[tenant_code]
    for seed_user in tenant.users:
        print(f"{seed_user.id:>3}  {seed_user.username:<14} {seed_user.full_name}")


def main(argv: list[str]) -> int:
    """Đọc tham số dòng lệnh rồi in mã thông báo hoặc danh sách người dùng."""
    parser = argparse.ArgumentParser(description="Ký mã thông báo thử cho rag-service")
    parser.add_argument("tenant", choices=ALL_TENANT_CODES, help="mã doanh nghiệp mẫu")
    parser.add_argument("user_id", nargs="?", type=int, help="id người dùng (xem bằng --list)")
    parser.add_argument("--list", action="store_true", help="in danh sách người dùng mẫu rồi thoát")
    parser.add_argument("--hours", type=float, default=DEFAULT_HOURS, help="thời hạn, giờ; số âm để thử mã hết hạn")
    parser.add_argument("--platform", action="store_true", help="mã thông báo phạm vi nền tảng (không có claim tenant)")
    args = parser.parse_args(argv)

    if args.list:
        list_users(args.tenant)
        return 0
    if args.user_id is None:
        parser.error("cần id người dùng — xem bằng --list")
    seed_user = load_seed().tenants[args.tenant].find_user(args.user_id)
    if seed_user is None and not args.platform:
        print(f"Cảnh báo: {args.tenant} không có người dùng id {args.user_id}", file=sys.stderr)
    print(mint(None if args.platform else args.tenant, args.user_id, args.hours))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
