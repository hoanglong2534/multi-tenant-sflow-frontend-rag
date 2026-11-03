"""Thử nhanh một rag-service đang chạy (ảnh Docker, pod trong cụm) qua HTTP, như trình duyệt gọi.

Đi một hành trình ngắn: kiểm tra sức khoẻ → Swagger → chặn khi thiếu mã thông báo, khi gói tắt trợ lý → tải một tài
liệu lên → chờ đánh chỉ mục xong → doanh nghiệp khác không thấy tài liệu → hỏi một câu có trích dẫn → dọn tài liệu và
phiên. Mã thông báo ký bằng `SFLOW_JWT_SECRET_BASE64` đang đặt (tệp `.env` lúc dev).

Dùng: `uv run python -m dev.smoke_image --rag-url http://localhost:18086`. Thoát 0 khi mọi bước đạt.
"""

import argparse
import json
import logging
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

from dev.mint_token import mint

LOGGER = logging.getLogger("smoke")

DEFAULT_FILE = Path("tests/fixtures/rag/build/minhlong/Quy chế nghỉ phép 2026.pdf")
"""Tệp tải thử mặc định — sinh bằng `uv run python -m tests.fixtures.rag.build_fixtures`."""

DEFAULT_QUESTION = "Mỗi năm tôi được nghỉ phép bao nhiêu ngày?"
"""Câu hỏi mặc định — có đáp án trong tệp tải thử mặc định."""

INDEX_TIMEOUT_SECONDS = 300
"""Chờ đánh chỉ mục tối đa chừng này giây."""

POLL_SECONDS = 2
"""Khoảng cách giữa hai lần hỏi trạng thái tài liệu."""

REQUEST_TIMEOUT_SECONDS = 60
"""Thời gian chờ một lời gọi — câu hỏi gọi mô hình có thể lâu."""

FINISHED_STATUSES = {"INDEXED", "FAILED"}
"""Trạng thái tài liệu đã xử lý xong, thành công hay thất bại."""


@dataclass
class SmokeOptions:
    """Tham số của một lần thử."""

    rag_url: str
    """Địa chỉ gốc của rag-service, không có `/` cuối."""
    tenant: str
    """Doanh nghiệp tải tài liệu và hỏi."""
    admin_user: int
    """Người tải tài liệu lên — cần quyền quản lý kho tri thức."""
    asker_user: int
    """Người hỏi — cần quyền hỏi trợ lý, tài liệu phạm vi toàn doanh nghiệp."""
    other_tenant: str
    """Doanh nghiệp khác, dùng để kiểm không thấy tài liệu."""
    disabled_tenant: str
    """Doanh nghiệp có gói tắt trợ lý."""
    file: Path
    """Tệp tải thử."""
    question: str
    """Câu hỏi thử."""


@dataclass
class SmokeReport:
    """Kết quả từng bước của lần thử."""

    passed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)

    def check(self, condition: bool, step: str, detail: str = "") -> bool:
        """Ghi một bước đạt hay trượt; trả lại điều kiện để bước sau quyết có làm tiếp không."""
        if condition:
            self.passed.append(step)
            LOGGER.info("ĐẠT   %s", step)
        else:
            self.failed.append(step)
            LOGGER.error("TRƯỢT %s %s", step, detail)
        return condition


def bearer(tenant: str, user_id: int) -> dict[str, str]:
    """Header xác thực của một người dùng."""
    return {"Authorization": f"Bearer {mint(tenant, user_id, 1)}"}


def error_code(response: httpx.Response) -> str | None:
    """Mã câu báo trong khuôn lỗi bốn khoá; `None` khi thân không phải khuôn đó."""
    try:
        body = response.json()
    except json.JSONDecodeError:
        return None
    error = body.get("error") if isinstance(body, dict) else None
    return error.get("code") if isinstance(error, dict) else None


def data_of(response: httpx.Response) -> Any:
    """Phần `data` của phản hồi thành công."""
    return response.json()["data"]


def check_service_up(client: httpx.Client, report: SmokeReport) -> bool:
    """Điểm kiểm tra sức khoẻ và trang Swagger."""
    health = client.get("/health")
    up = report.check(health.status_code == 200 and health.json() == {"status": "UP"}, "GET /health trả UP")
    spec = client.get("/openapi.json")
    path_count = len(spec.json().get("paths", {})) if spec.status_code == 200 else 0
    report.check(path_count > 0, f"đặc tả OpenAPI có {path_count} đường dẫn")
    report.check(client.get("/docs").status_code == 200, "trang Swagger /docs mở được")
    return up


def check_guards(client: httpx.Client, options: SmokeOptions, report: SmokeReport) -> None:
    """Thiếu mã thông báo bị chặn; doanh nghiệp tắt trợ lý bị chặn."""
    anonymous = client.get("/api/t/knowledge/documents")
    report.check(anonymous.status_code == 401, "thiếu mã thông báo → 401", f"được {anonymous.status_code}")
    disabled = client.get("/api/t/knowledge/documents", headers=bearer(options.disabled_tenant, options.admin_user))
    report.check(
        disabled.status_code == 403 and error_code(disabled) == "MSG-31",
        f"{options.disabled_tenant} tắt trợ lý → 403 gói không có mô-đun",
        f"được {disabled.status_code} {error_code(disabled)}",
    )


def upload_document(client: httpx.Client, options: SmokeOptions, report: SmokeReport) -> int | None:
    """Tải tệp thử lên với phạm vi toàn doanh nghiệp; trả khoá tài liệu."""
    meta = {"docName": f"Thử ảnh {int(time.time())}", "scopeType": "ALL"}
    with options.file.open("rb") as handle:
        response = client.post(
            "/api/t/knowledge/documents",
            headers=bearer(options.tenant, options.admin_user),
            files={"file": (options.file.name, handle)},
            data={"meta": json.dumps(meta)},
        )
    if not report.check(response.status_code == 202, "tải tài liệu lên → 202", response.text[:300]):
        return None
    document_id: int = data_of(response)["id"]
    return document_id


def wait_indexed(client: httpx.Client, options: SmokeOptions, document_id: int, report: SmokeReport) -> bool:
    """Hỏi trạng thái tới khi tài liệu xử lý xong hoặc hết giờ chờ."""
    started = time.monotonic()
    status = None
    while time.monotonic() - started < INDEX_TIMEOUT_SECONDS:
        response = client.get(
            f"/api/t/knowledge/documents/{document_id}", headers=bearer(options.tenant, options.admin_user)
        )
        status = data_of(response)["status"] if response.status_code == 200 else None
        if status in FINISHED_STATUSES:
            break
        time.sleep(POLL_SECONDS)
    elapsed = time.monotonic() - started
    return report.check(status == "INDEXED", f"đánh chỉ mục xong sau {elapsed:.1f} giây", f"trạng thái {status}")


def check_isolation(client: httpx.Client, options: SmokeOptions, document_id: int, report: SmokeReport) -> None:
    """Quản trị của doanh nghiệp khác mở đúng khoá tài liệu đó thì không thấy."""
    response = client.get(
        f"/api/t/knowledge/documents/{document_id}", headers=bearer(options.other_tenant, options.admin_user)
    )
    report.check(
        response.status_code == 404,
        f"{options.other_tenant} mở tài liệu của {options.tenant} → 404",
        f"được {response.status_code}",
    )


def ask_question(client: httpx.Client, options: SmokeOptions, report: SmokeReport) -> int | None:
    """Mở phiên rồi hỏi một câu; trả khoá phiên để dọn."""
    asker = bearer(options.tenant, options.asker_user)
    session = client.post("/api/t/ai/sessions", headers=asker)
    if not report.check(session.status_code == 201, "mở phiên hỏi đáp → 201", session.text[:300]):
        return None
    session_id: int = data_of(session)["id"]
    started = time.monotonic()
    answer = client.post(
        f"/api/t/ai/sessions/{session_id}/messages", headers=asker, json={"question": options.question}
    )
    elapsed = time.monotonic() - started
    if not report.check(answer.status_code == 200, f"hỏi trợ lý → 200 sau {elapsed:.1f} giây", answer.text[:300]):
        return session_id
    reply = data_of(answer)["answer"]
    source_count = len(reply.get("sources") or [])
    report.check(
        reply.get("answerKind") == "SOURCED" and source_count > 0,
        f"câu trả lời có trích dẫn ({source_count} nguồn)",
        f"loại {reply.get('answerKind')}: {str(reply.get('content'))[:200]}",
    )
    return session_id


def clean_up(client: httpx.Client, options: SmokeOptions, document_id: int | None, session_id: int | None) -> None:
    """Xoá phiên và tài liệu đã tạo, để chạy lại nhiều lần không đầy kho."""
    if session_id is not None:
        client.delete(f"/api/t/ai/sessions/{session_id}", headers=bearer(options.tenant, options.asker_user))
    if document_id is not None:
        client.delete(f"/api/t/knowledge/documents/{document_id}", headers=bearer(options.tenant, options.admin_user))


def run(options: SmokeOptions) -> SmokeReport:
    """Chạy cả hành trình, dọn dữ liệu thử dù có bước trượt."""
    report = SmokeReport()
    with httpx.Client(base_url=options.rag_url, timeout=REQUEST_TIMEOUT_SECONDS) as client:
        if not check_service_up(client, report):
            return report
        check_guards(client, options, report)
        document_id = upload_document(client, options, report)
        session_id = None
        try:
            if document_id is not None and wait_indexed(client, options, document_id, report):
                check_isolation(client, options, document_id, report)
                session_id = ask_question(client, options, report)
        finally:
            clean_up(client, options, document_id, session_id)
    return report


def parse_options(argv: list[str]) -> SmokeOptions:
    """Đọc tham số dòng lệnh; mặc định khớp dữ liệu mẫu của BE giả lập."""
    parser = argparse.ArgumentParser(description="Thử nhanh một rag-service đang chạy qua HTTP")
    parser.add_argument("--rag-url", default="http://localhost:8086", help="địa chỉ gốc của rag-service")
    parser.add_argument("--tenant", default="minhlong", help="doanh nghiệp tải tài liệu và hỏi")
    parser.add_argument("--admin-user", type=int, default=1, help="id người có quyền quản lý kho tri thức")
    parser.add_argument("--asker-user", type=int, default=10, help="id người hỏi")
    parser.add_argument("--other-tenant", default="daiviet", help="doanh nghiệp khác để kiểm cô lập")
    parser.add_argument("--disabled-tenant", default="anphat", help="doanh nghiệp có gói tắt trợ lý")
    parser.add_argument("--file", type=Path, default=DEFAULT_FILE, help="tệp tải thử")
    parser.add_argument("--question", default=DEFAULT_QUESTION, help="câu hỏi thử")
    args = parser.parse_args(argv)
    return SmokeOptions(
        rag_url=args.rag_url.rstrip("/"),
        tenant=args.tenant,
        admin_user=args.admin_user,
        asker_user=args.asker_user,
        other_tenant=args.other_tenant,
        disabled_tenant=args.disabled_tenant,
        file=args.file,
        question=args.question,
    )


def main(argv: list[str]) -> int:
    """Chạy thử rồi tóm tắt; mã thoát 1 khi có bước trượt."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    options = parse_options(argv)
    if not options.file.is_file():
        LOGGER.error("Không thấy tệp %s — sinh bằng: uv run python -m tests.fixtures.rag.build_fixtures", options.file)
        return 1
    report = run(options)
    LOGGER.info("Tổng: %d bước đạt, %d bước trượt", len(report.passed), len(report.failed))
    return 0 if not report.failed else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
