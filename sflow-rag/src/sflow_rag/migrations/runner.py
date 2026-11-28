"""Áp các kịch bản `sql/V<số>__<mô tả>.sql` còn thiếu cho CSDL của một doanh nghiệp.

Chạy trong một giao dịch dưới khoá tư vấn `pg_advisory_xact_lock`: hai bản sao của rag-service cùng chạm một
doanh nghiệp thì bản sau chờ bản trước xong rồi thấy đã áp — không áp hai lần. Kịch bản đã áp mà bị sửa nội dung
thì dừng và báo, vì CSDL đang chạy không còn khớp tệp.
"""

import hashlib
import re
from dataclasses import dataclass
from importlib import resources

import psycopg

MIGRATION_LOCK_KEY = 0x53464C4F57524147
"""Khoá tư vấn của bộ áp — số 64 bit ghép từ chữ `SFLOWRAG`, không trùng khoá nào khác của hệ thống."""

REQUIRED_EXTENSIONS = ("vector", "unaccent")
"""Phần mở rộng phải có sẵn trong CSDL tenant (cài ở template1 của cụm) — tài khoản tenant không tự cài được."""

OWNED_TABLES = (
    "knowledge_documents",
    "knowledge_files",
    "knowledge_chunks",
    "knowledge_index_runs",
    "chat_sessions",
    "chat_messages",
    "llm_usage_logs",
)
"""Bảy bảng tri thức do rag-service tạo — service khác không được tạo trước bằng cấu trúc riêng của họ."""

SCRIPT_NAME = re.compile(r"^V(\d+)__[a-z0-9_]+\.sql$")
"""Tên tệp kịch bản cấu trúc: `V<số phiên bản>__<mô tả>.sql`."""

VERSION_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS rag_schema_version (
  version INTEGER PRIMARY KEY,
  script VARCHAR(200) NOT NULL,
  checksum CHAR(64) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
)
"""
"""Bảng ghi phiên bản cấu trúc đã áp cho CSDL tenant, kèm băm của kịch bản để phát hiện kịch bản bị sửa."""


class MigrationError(RuntimeError):
    """CSDL tenant không áp được cấu trúc — thiếu phần mở rộng, bảng tri thức đã do service khác tạo, hoặc kịch bản
    đã áp bị sửa."""


@dataclass(frozen=True)
class Script:
    """Một kịch bản migration."""

    version: int
    name: str
    sql: str

    @property
    def checksum(self) -> str:
        """SHA-256 của nội dung, để phát hiện kịch bản bị sửa sau khi đã áp."""
        return hashlib.sha256(self.sql.encode("utf-8")).hexdigest()


def load_scripts() -> list[Script]:
    """Các kịch bản trong gói, xếp theo số phiên bản; tên sai quy ước thì báo lỗi."""
    scripts: list[Script] = []
    for entry in resources.files("sflow_rag.migrations").joinpath("sql").iterdir():
        if not entry.name.endswith(".sql"):
            continue
        match = SCRIPT_NAME.fullmatch(entry.name)
        if match is None:
            raise MigrationError(f"Tên kịch bản sai quy ước V<số>__<mô_tả>.sql: {entry.name}")
        scripts.append(Script(version=int(match.group(1)), name=entry.name, sql=entry.read_text(encoding="utf-8")))
    scripts.sort(key=lambda script: script.version)
    versions = [script.version for script in scripts]
    if len(set(versions)) != len(versions):
        raise MigrationError(f"Trùng số phiên bản kịch bản: {versions}")
    return scripts


def missing_extensions(connection: psycopg.Connection[tuple[object, ...]]) -> list[str]:
    """Phần mở rộng bắt buộc chưa có trong CSDL đang kết nối."""
    rows = connection.execute(
        "SELECT extname FROM pg_extension WHERE extname = ANY(%s)", (list(REQUIRED_EXTENSIONS),)
    ).fetchall()
    installed = {str(row[0]) for row in rows}
    return [name for name in REQUIRED_EXTENSIONS if name not in installed]


def foreign_tables(connection: psycopg.Connection[tuple[object, ...]]) -> list[str]:
    """Bảng tri thức đã có trong CSDL dù rag-service chưa áp phiên bản nào — tức do service khác tạo."""
    found: list[str] = []
    for table in OWNED_TABLES:
        row = connection.execute("SELECT to_regclass(%s) IS NOT NULL", (table,)).fetchone()
        if row is not None and row[0] is True:
            found.append(table)
    return found


def ensure_schema(connection: psycopg.Connection[tuple[object, ...]]) -> list[int]:
    """Áp các kịch bản còn thiếu; trả số phiên bản vừa áp (rỗng khi đã đủ). Xác nhận giao dịch khi xong."""
    missing = missing_extensions(connection)
    if missing:
        connection.rollback()
        raise MigrationError(f"CSDL thiếu phần mở rộng {missing} — cài vào template1 của cụm rồi tạo lại CSDL")
    applied_now: list[int] = []
    with connection.transaction():
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (MIGRATION_LOCK_KEY,))
        connection.execute(VERSION_TABLE_SQL)
        rows = connection.execute("SELECT version, checksum FROM rag_schema_version").fetchall()
        applied = {int(str(row[0])): str(row[1]) for row in rows}
        if not applied:
            # Kịch bản đầu dùng CREATE TABLE thuần — gặp bảng trùng tên sẽ vỡ giữa chừng, nên báo rõ trước
            taken = foreign_tables(connection)
            if taken:
                raise MigrationError(
                    f"CSDL đã có bảng {taken} do service khác tạo — bỏ chúng khỏi migration của service đó rồi xoá"
                )
        for script in load_scripts():
            if script.version in applied:
                if applied[script.version] != script.checksum:
                    raise MigrationError(f"Kịch bản {script.name} đã áp nhưng nội dung đã bị sửa")
                continue
            connection.execute(script.sql.encode("utf-8"))
            connection.execute(
                "INSERT INTO rag_schema_version (version, script, checksum) VALUES (%s, %s, %s)",
                (script.version, script.name, script.checksum),
            )
            applied_now.append(script.version)
    connection.commit()
    return applied_now


def current_version(connection: psycopg.Connection[tuple[object, ...]]) -> int | None:
    """Phiên bản cấu trúc cao nhất đã áp; `None` khi chưa áp lần nào."""
    row = connection.execute("SELECT to_regclass('rag_schema_version') IS NOT NULL").fetchone()
    if row is None or row[0] is not True:
        return None
    version_row = connection.execute("SELECT max(version) FROM rag_schema_version").fetchone()
    if version_row is None or version_row[0] is None:
        return None
    return int(str(version_row[0]))
