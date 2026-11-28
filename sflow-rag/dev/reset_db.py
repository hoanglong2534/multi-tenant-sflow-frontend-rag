"""Dựng lại CSDL dev: mỗi doanh nghiệp mẫu một CSDL `tenant_<mã>` và một tài khoản `tenant_<mã>_app` riêng.

Làm đúng các bước khởi tạo doanh nghiệp như cụm thật: tạo tài khoản → tạo CSDL do tài khoản đó sở hữu →
`REVOKE CONNECT … FROM PUBLIC`. Sau đó tự kiểm: hai phần mở rộng `vector`, `unaccent` có sẵn, và tài khoản của
doanh nghiệp này không vào được CSDL của doanh nghiệp khác. XOÁ dữ liệu cũ của các CSDL mẫu.

Dùng: `uv run python -m dev.reset_db` (cần `docker compose -f docker-compose.dev.yml up -d` trước).
"""

import sys

import psycopg
from psycopg import sql

from dev.be_stub.seed import TENANT_CODES
from dev.dev_config import DevSettings, get_dev_settings

REQUIRED_EXTENSIONS = ("vector", "unaccent")
"""Phần mở rộng mà CSDL tenant phải có sẵn từ `template1`."""


def recreate_tenant_database(admin: psycopg.Connection[tuple[object, ...]], code: str, password: str) -> None:
    """Xoá rồi tạo lại CSDL và tài khoản của một doanh nghiệp."""
    database = sql.Identifier(f"tenant_{code}")
    role = sql.Identifier(f"tenant_{code}_app")
    admin.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(database))
    admin.execute(sql.SQL("DROP ROLE IF EXISTS {}").format(role))
    admin.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(role, sql.Literal(password)))
    admin.execute(sql.SQL("CREATE DATABASE {} OWNER {}").format(database, role))
    admin.execute(sql.SQL("REVOKE CONNECT ON DATABASE {} FROM PUBLIC").format(database))


def tenant_conninfo(settings: DevSettings, own_code: str, target_code: str) -> str:
    """Chuỗi kết nối bằng tài khoản của `own_code` tới CSDL của `target_code`."""
    return (
        f"host={settings.dev_pg_host} port={settings.dev_pg_port} dbname=tenant_{target_code} "
        f"user=tenant_{own_code}_app password={settings.tenant_db_password(own_code)}"
    )


def check_extensions(settings: DevSettings, code: str) -> list[str]:
    """Tên các phần mở rộng bắt buộc còn thiếu trong CSDL của một doanh nghiệp."""
    with psycopg.connect(tenant_conninfo(settings, code, code)) as connection:
        rows = connection.execute("SELECT extname FROM pg_extension").fetchall()
    installed = {str(row[0]) for row in rows}
    return [name for name in REQUIRED_EXTENSIONS if name not in installed]


def can_connect(settings: DevSettings, own_code: str, target_code: str) -> bool:
    """Tài khoản của `own_code` có kết nối được CSDL của `target_code` không."""
    try:
        with psycopg.connect(tenant_conninfo(settings, own_code, target_code)):
            return True
    except psycopg.OperationalError:
        return False  # bị từ chối là kết quả mong đợi khi khác doanh nghiệp


def verify(settings: DevSettings) -> list[str]:
    """Kiểm phần mở rộng và cô lập giữa các CSDL; trả danh sách lỗi, rỗng khi đạt."""
    problems: list[str] = []
    for code in TENANT_CODES:
        missing = check_extensions(settings, code)
        if missing:
            problems.append(f"tenant_{code} thiếu phần mở rộng {missing} — cài vào template1 rồi dựng lại")
        for other in TENANT_CODES:
            allowed = can_connect(settings, code, other)
            expected = code == other
            if allowed != expected:
                verb = "vào được" if allowed else "không vào được"
                problems.append(f"tài khoản tenant_{code}_app {verb} CSDL tenant_{other}")
    return problems


def main() -> int:
    """Dựng lại ba CSDL mẫu rồi in kết quả kiểm."""
    settings = get_dev_settings()
    with psycopg.connect(settings.admin_conninfo(), autocommit=True) as admin:
        for code in TENANT_CODES:
            recreate_tenant_database(admin, code, settings.tenant_db_password(code))
            print(f"đã dựng tenant_{code} · tài khoản tenant_{code}_app")
    problems = verify(settings)
    if problems:
        for problem in problems:
            print(f"LỖI: {problem}", file=sys.stderr)
        return 1
    print(
        f"đạt: {len(TENANT_CODES)} CSDL có {', '.join(REQUIRED_EXTENSIONS)}; mỗi tài khoản chỉ vào được CSDL của mình"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
