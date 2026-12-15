"""Kiểm bộ áp cấu trúc 7 bảng tri thức trên PostgreSQL thật, dưới tài khoản của doanh nghiệp (không phải quản trị)."""

import threading

import psycopg
import pytest

from sflow_rag.migrations.runner import (
    VERSION_TABLE_SQL,
    MigrationError,
    current_version,
    ensure_schema,
    load_scripts,
)
from sflow_rag.tenancy.pools import prepare_connection
from tests.db_server import DbServer

KNOWLEDGE_TABLES = {
    "knowledge_documents",
    "knowledge_files",
    "knowledge_chunks",
    "knowledge_index_runs",
    "chat_sessions",
    "chat_messages",
    "llm_usage_logs",
    "rag_schema_version",
}
VECTOR_DIMENSIONS = 768
LATEST_VERSIONS = [1, 2, 3]
"""Các phiên bản cấu trúc hiện có, theo thứ tự áp."""


def _connect(server: DbServer, code: str) -> psycopg.Connection[tuple[object, ...]]:
    return psycopg.connect(server.tenant_conninfo(code, f"tenant_{code}"))


def test_ap_hai_lan_lan_sau_khong_doi_gi(db_server: DbServer) -> None:
    """Lần đầu áp mọi phiên bản và tạo đủ 7 bảng + bảng phiên bản; lần hai không áp gì thêm."""
    db_server.create_tenant("migmot")
    with _connect(db_server, "migmot") as connection:
        assert ensure_schema(connection) == LATEST_VERSIONS
        assert ensure_schema(connection) == []
        rows = connection.execute(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
        ).fetchall()
        assert {str(row[0]) for row in rows} == KNOWLEDGE_TABLES
        assert current_version(connection) == LATEST_VERSIONS[-1]


def test_khong_co_khoa_ngoai_sang_bang_cua_module_khac(db_server: DbServer) -> None:
    """Mọi khoá ngoại của 7 bảng đều trỏ vào chính 7 bảng — không trỏ `users`, `departments`, `roles`."""
    db_server.create_tenant("migkhoa")
    with _connect(db_server, "migkhoa") as connection:
        ensure_schema(connection)
        rows = connection.execute(
            "SELECT DISTINCT confrelid::regclass::text FROM pg_constraint WHERE contype = 'f'"
        ).fetchall()
    assert {str(row[0]) for row in rows} <= KNOWLEDGE_TABLES


def test_hai_ban_sao_cung_ap_mot_luc_chi_ap_mot_lan(db_server: DbServer) -> None:
    """Hai luồng cùng chạm một doanh nghiệp mới: khoá tư vấn bắt bên sau chờ, tổng cộng chỉ áp đúng một lần."""
    db_server.create_tenant("migdong")
    results: list[list[int]] = []
    errors: list[BaseException] = []

    def apply() -> None:
        try:
            with _connect(db_server, "migdong") as connection:
                results.append(ensure_schema(connection))
        except BaseException as error:  # gom lỗi của luồng phụ để kiểm ở luồng chính
            errors.append(error)

    threads = [threading.Thread(target=apply) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert errors == []
    assert sorted(results) == [[], LATEST_VERSIONS]


def test_kich_ban_da_ap_bi_sua_thi_dung_va_bao(db_server: DbServer) -> None:
    """Băm của kịch bản đã áp không khớp tệp → dừng, báo "đã bị sửa", không áp đè."""
    db_server.create_tenant("migsua")
    with _connect(db_server, "migsua") as connection:
        ensure_schema(connection)
        connection.execute("UPDATE rag_schema_version SET checksum = repeat('0', 64)")
        connection.commit()
        with pytest.raises(MigrationError, match="đã bị sửa"):
            ensure_schema(connection)


def test_csdl_thieu_phan_mo_rong_thi_bao_ro_cach_sua(db_server: DbServer) -> None:
    """CSDL tạo từ template0 (không có `vector`) → báo thiếu phần mở rộng và cách sửa, không áp dở dang."""
    db_server.create_tenant("migthieu")
    with psycopg.connect(db_server.admin_conninfo(), autocommit=True) as admin:
        admin.execute("DROP DATABASE tenant_migthieu WITH (FORCE)")
        admin.execute("CREATE DATABASE tenant_migthieu OWNER tenant_migthieu_app TEMPLATE template0")
    with _connect(db_server, "migthieu") as connection, pytest.raises(MigrationError, match="vector"):
        ensure_schema(connection)


def test_ket_noi_cua_be_vao_csdl_thieu_vector_van_mo_duoc_de_bao_dung_loi(db_server: DbServer) -> None:
    """Bước chuẩn bị kết nối của bể không ném lỗi khi CSDL thiếu `vector` (trước đây bể chỉ báo chung chung "không lấy
    được kết nối"); kết nối vẫn dùng được và bước áp cấu trúc ngay sau báo đúng thiếu phần mở rộng."""
    db_server.create_tenant("migthieu2")
    with psycopg.connect(db_server.admin_conninfo(), autocommit=True) as admin:
        admin.execute("DROP DATABASE tenant_migthieu2 WITH (FORCE)")
        admin.execute("CREATE DATABASE tenant_migthieu2 OWNER tenant_migthieu2_app TEMPLATE template0")
    with _connect(db_server, "migthieu2") as connection:
        prepare_connection(connection)
        assert connection.execute("SELECT 1").fetchone() == (1,)
        with pytest.raises(MigrationError, match="vector"):
            ensure_schema(connection)


def test_bang_tri_thuc_do_service_khac_tao_thi_bao_ro_ten_bang(db_server: DbServer) -> None:
    """Service khác đã tạo `knowledge_documents`, `chat_sessions` theo cấu trúc riêng → báo đúng tên hai bảng đó, không
    áp dở dang (bảng phiên bản cũng không còn)."""
    db_server.create_tenant("migtrung")
    with _connect(db_server, "migtrung") as connection:
        connection.execute("CREATE TABLE knowledge_documents (id BIGSERIAL PRIMARY KEY, title TEXT, file BYTEA)")
        connection.execute("CREATE TABLE chat_sessions (id BIGSERIAL PRIMARY KEY, user_id BIGINT)")
        connection.commit()
        with pytest.raises(MigrationError, match=r"knowledge_documents.*chat_sessions"):
            ensure_schema(connection)
        assert current_version(connection) is None


def test_bang_dung_duoc_ve_tinh_va_tim_toan_van_bo_dau(db_server: DbServer) -> None:
    """Ghi được một đoạn kèm véc-tơ 768 chiều; cột tìm toàn văn tự sinh và bỏ dấu: "nghi phep" khớp "Nghỉ phép"."""
    db_server.create_tenant("migghi")
    with _connect(db_server, "migghi") as connection:
        ensure_schema(connection)
        document_id = connection.execute(
            "INSERT INTO knowledge_documents (doc_name, uploaded_by) VALUES ('Quy chế', 1) RETURNING id"
        ).fetchone()
        assert document_id is not None
        file_row = connection.execute(
            "INSERT INTO knowledge_files (document_id, generation, file_name, file_url, file_type, file_size,"
            " uploaded_by) VALUES (%s, 1, 'a.txt', 'tenant_migghi/knowledge/a.txt', 'TXT', 10, 1) RETURNING id",
            (document_id[0],),
        ).fetchone()
        assert file_row is not None
        vector_text = "[" + ",".join(["0.01"] * VECTOR_DIMENSIONS) + "]"
        connection.execute(
            "INSERT INTO knowledge_chunks (file_id, seq, content, embedding, embedding_model)"
            " VALUES (%s, 1, 'Điều 5. Nghỉ phép năm được 12 ngày', %s::vector, 'thu-nghiem')",
            (file_row[0], vector_text),
        )
        hit = connection.execute(
            "SELECT count(*) FROM knowledge_chunks WHERE search_text @@ plainto_tsquery('sflow_vi', 'nghi phep')"
        ).fetchone()
        assert hit is not None
        assert hit[0] == 1


def test_csdl_dang_o_phien_ban_1_nang_len_2_doi_ket_qua_huy_thanh_loi(db_server: DbServer) -> None:
    """CSDL đã áp phiên bản 1 và có một lần thử "huỷ": áp tiếp chỉ chạy các phiên bản sau, lần thử đó thành "lỗi hẳn",
    từ đó không ghi được kết quả "huỷ" nữa."""
    db_server.create_tenant("migvhai")
    first = load_scripts()[0]
    with _connect(db_server, "migvhai") as connection:
        connection.execute(first.sql.encode("utf-8"))
        connection.execute(VERSION_TABLE_SQL)
        connection.execute(
            "INSERT INTO rag_schema_version (version, script, checksum) VALUES (%s, %s, %s)",
            (first.version, first.name, first.checksum),
        )
        connection.execute("INSERT INTO knowledge_documents (doc_name, uploaded_by) VALUES ('Tài liệu', 1)")
        connection.execute(
            "INSERT INTO knowledge_files (document_id, generation, file_name, file_url, file_type, file_size, "
            "uploaded_by) VALUES (1, 1, 'a.txt', 'tenant_migvhai/knowledge/a.txt', 'TXT', 1, 1)"
        )
        connection.execute(
            "INSERT INTO knowledge_index_runs (file_id, attempt_no, started_at, result) "
            "VALUES (1, 1, now(), 'CANCELLED')"
        )
        connection.commit()
        assert ensure_schema(connection) == LATEST_VERSIONS[1:]
        assert connection.execute("SELECT result FROM knowledge_index_runs").fetchall() == [("FAILED",)]
        with pytest.raises(psycopg.errors.CheckViolation):
            connection.execute(
                "INSERT INTO knowledge_index_runs (file_id, attempt_no, started_at, result) "
                "VALUES (1, 2, now(), 'CANCELLED')"
            )
