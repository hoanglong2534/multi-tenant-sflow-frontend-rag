"""Rà soát khoá mô hình riêng và trang mức dùng: kiểm dạng khoá, khoá không lộ ở phản hồi và nhật ký, thử khoá phân biệt
từng trường hợp lỗi, số liệu trang mức dùng khớp CSDL sau chuỗi thao tác. Mỗi ca viết theo hành vi mong đợi."""

import logging
import os
import shutil
import subprocess
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

from dev.be_stub import app as stub_app
from sflow_rag.llm.embedding import LlmTemporaryError
from tests.audit.conftest import DOCUMENTS, TENANT, Kit
from tests.conftest import BuiltFiles

pytestmark = pytest.mark.audit

CONFIG = "/api/t/ai/config"
USAGE = "/api/t/ai/usage"
GOOD_KEY = "AIzaKhoaRiengCuaMinhLong0000000000000"
"""Khoá bộ giả chấp nhận (bắt đầu bằng AIza)."""

REJECTED_KEY = "sk-khoa-khong-hop-le-0000000000"
"""Khoá bộ giả từ chối — như khoá gõ nhầm, khoá đã bị thu hồi."""

FRONTEND = Path(__file__).resolve().parents[3] / "sflow-frontend"


@pytest.fixture(autouse=True)
def clean_keys() -> Iterator[None]:
    """Khoá riêng và nhật ký hoạt động của BE giả lập về trạng thái ban đầu trước và sau mỗi ca."""
    stub_app.LLM_KEY_OVERRIDES.clear()
    stub_app.AUDIT_LOGS.clear()
    yield
    stub_app.LLM_KEY_OVERRIDES.clear()
    stub_app.AUDIT_LOGS.clear()


# ------------------------------------------------------------------------------------------------------- G01


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (f"  {GOOD_KEY}  ", 200),
        ("AIza khoa co khoang trang 000000", 400),
        ("AIza0123456789abcde", 400),
        ("AIza" + "0" * 337, 400),
        ("", 400),
    ],
    ids=["khoang-trang-dau-cuoi", "khoang-trang-giua", "19-ky-tu", "341-ky-tu", "rong"],
)
def test_g01_luu_khoa_kiem_dang(kit: Kit, raw: str, expected: int) -> None:
    """Khoảng trắng đầu cuối được bỏ; khoảng trắng giữa, ngắn hơn 20, dài hơn 340 ký tự, rỗng → 400."""
    status_code, body = kit.call("PUT", CONFIG, json={"apiKey": raw})
    assert status_code == expected, body


def test_g01_khoa_day_du_khong_xuat_hien_o_phan_hoi_nhat_ky_hay_nhat_ky_hoat_dong(
    kit: Kit, built_files: BuiltFiles, caplog: pytest.LogCaptureFixture
) -> None:
    """Lưu, xem, thử khoá, đánh chỉ mục và hỏi bằng khoá riêng: khoá đầy đủ không có trong mọi phản hồi, mọi dòng nhật
    ký của tiến trình và mọi dòng nhật ký hoạt động gửi org-service."""
    caplog.set_level(logging.DEBUG)
    responses: list[str] = []
    calls: list[tuple[str, str, dict[str, Any]]] = [
        ("PUT", CONFIG, {"json": {"apiKey": GOOD_KEY}}),
        ("GET", CONFIG, {}),
        ("POST", f"{CONFIG}/test", {"json": {}}),
        ("POST", f"{CONFIG}/test", {"json": {"apiKey": REJECTED_KEY}}),
        ("GET", USAGE, {}),
    ]
    for method, path, kwargs in calls:
        responses.append(str(kit.call(method, path, **kwargs)))
    kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    _status_code, body = kit.call("POST", "/api/t/ai/sessions")
    responses.append(
        str(
            kit.call(
                "POST",
                f"/api/t/ai/sessions/{body['data']['id']}/messages",
                json={"question": "Giờ làm việc trong ngày là mấy giờ?"},
            )
        )
    )
    audit = [entry.model_dump_json() for _, entry in stub_app.AUDIT_LOGS]
    leaked = [text for text in [*responses, caplog.text, *audit] if GOOD_KEY in text or REJECTED_KEY in text]
    assert leaked == []


def test_g01_mo_ta_truong_khoa_khop_gioi_han_that() -> None:
    """Mô tả trường khoá trên Swagger nói đúng giới hạn độ dài mà máy chủ kiểm (20–340 ký tự)."""
    from sflow_rag.knowledge.ai_schemas import KEY_MAX_CHARS, AiKeyInput

    description = AiKeyInput.model_fields["api_key"].description or ""
    assert f"{KEY_MAX_CHARS}" in description, description


# ------------------------------------------------------------------------------------------------------- G02


def test_g02_thu_khoa_phan_biet_khoa_sai_voi_dich_vu_loi(kit: Kit) -> None:
    """Thử khoá: khoá sai → `valid=false`; dịch vụ hết giờ → 503 "dịch vụ không phản hồi"."""
    status_code, body = kit.call("POST", f"{CONFIG}/test", json={"apiKey": REJECTED_KEY})
    assert (status_code, body["data"]["valid"]) == (200, False), body
    kit.embedder.fail_next(LlmTemporaryError("hết giờ", timed_out=True))
    status_code, body = kit.call("POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})
    assert status_code == 503, body


def test_g02_thu_khoa_het_han_muc_bao_khac_voi_dich_vu_khong_phan_hoi(kit: Kit) -> None:
    """Khoá đúng nhưng đã hết hạn mức của nhà cung cấp: câu báo phải khác câu "dịch vụ không phản hồi" — người quản trị
    cần biết khoá đúng nhưng hết lượt, không phải đi kiểm mạng."""
    kit.embedder.fail_next(LlmTemporaryError("hết giờ", timed_out=True))
    timeout = kit.call("POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})
    kit.embedder.fail_next(LlmTemporaryError("429 hết hạn mức ngày", rate_limited=True, daily_quota=True))
    quota = kit.call("POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})
    assert (quota[0], quota[1].get("error")) != (timeout[0], timeout[1].get("error")), (quota, timeout)


# ------------------------------------------------------------------------------------------------------- G03


def test_g03_luu_khoa_bi_dich_vu_tu_choi_thi_bao_ngay(kit: Kit) -> None:
    """Lưu một khoá mà dịch vụ từ chối: người quản trị được báo ngay lúc lưu (hoặc khoá không được lưu), thay vì lưu
    thành công rồi mọi câu hỏi sau đó đều báo "dịch vụ không phản hồi"."""
    status_code, body = kit.call("PUT", CONFIG, json={"apiKey": REJECTED_KEY})
    assert status_code != 200 or body["data"]["mode"] != "TENANT_KEY", body


def test_g03_go_khoa_quay_ve_khoa_nen_tang_ngay(kit: Kit) -> None:
    """Gỡ khoá riêng: trang cấu hình và trang mức dùng cùng về khoá nền tảng ngay lần đọc kế tiếp."""
    assert kit.call("PUT", CONFIG, json={"apiKey": GOOD_KEY})[0] == 200
    assert kit.call("GET", USAGE)[1]["data"]["keyMode"] == "TENANT_KEY"
    assert kit.call("DELETE", CONFIG)[0] == 200
    assert kit.call("GET", CONFIG)[1]["data"]["mode"] == "PLATFORM_KEY"
    assert kit.call("GET", USAGE)[1]["data"]["keyMode"] == "PLATFORM_KEY"


# ------------------------------------------------------------------------------------------------------- G04


def test_g04_trang_muc_dung_khoa_rieng_van_hien_tran_so_doan(kit: Kit) -> None:
    """Doanh nghiệp dùng khoá riêng: trang mức dùng ghi nguồn khoá riêng, trần số đoạn vẫn có."""
    assert kit.call("PUT", CONFIG, json={"apiKey": GOOD_KEY})[0] == 200
    status_code, body = kit.call("GET", USAGE)
    assert status_code == 200, body
    assert body["data"]["keyMode"] == "TENANT_KEY"
    assert body["data"]["chunkLimit"] == 5000


@pytest.mark.parametrize("month", ["2099-01", "2026-13", "2026-1", "abc"])
def test_g04_thang_tuong_lai_hoac_sai_dang_bao_400(kit: Kit, month: str) -> None:
    """Chọn tháng ở tương lai hoặc sai dạng `yyyy-MM`: 400, không phải 500."""
    status_code, body = kit.call("GET", USAGE, params={"month": month})
    assert status_code == 400, body


def _node_usage_warnings(used: int, limit: int) -> str:
    """Chạy hàm tính phần trăm thật của giao diện (dịch bằng esbuild có sẵn trong thư mục giao diện) rồi so với ngưỡng
    cảnh báo 90 % như dải cảnh báo đang so."""
    node = shutil.which("node")
    esbuild = shutil.which("esbuild", path=str(FRONTEND / "node_modules" / ".bin"))
    if node is None or esbuild is None:
        pytest.skip("máy không có Node hoặc chưa cài gói của giao diện")
    # Đối số cố định do chính ca này dựng, không lấy từ ngoài
    bundled = subprocess.run(  # noqa: S603
        [esbuild, "src/utils/format/quota.ts", "--bundle", "--format=cjs", "--platform=node", "--log-level=warning"],
        cwd=FRONTEND,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout
    script = (
        "const module = { exports: {} };"
        "new Function('module', 'exports', 'require', process.env.QUOTA_JS)(module, module.exports, require);"
        f"process.stdout.write(String(module.exports.usagePercent({used}, {limit}) >= 90));"
    )
    environment = {**os.environ, "QUOTA_JS": bundled}
    return subprocess.run(  # noqa: S603
        [node, "-e", script], capture_output=True, text=True, check=True, env=environment
    ).stdout


@pytest.mark.parametrize(("used", "warn"), [(450, "true"), (449, "false"), (448, "false"), (4499, "false")])
def test_g04_canh_bao_tu_dung_90_phan_tram(used: int, warn: str) -> None:
    """Cảnh báo hạn mức hiện từ đúng 90 %: 450/500 có, 449/500 và 448/500 không, 4.499/5.000 đoạn không."""
    limit = 5000 if used > 1000 else 500
    assert _node_usage_warnings(used, limit) == warn


# ------------------------------------------------------------------------------------------------------- G05


def test_g05_so_doan_trang_muc_dung_bang_so_doan_that_sau_chuoi_thao_tac(kit: Kit, built_files: BuiltFiles) -> None:
    """Tải 3 tài liệu → xoá 1 → thay tệp 1 → làm 1 tài liệu lỗi rồi xử lý lại: số đoạn ở trang mức dùng và ở đầu bảng
    tài liệu bằng đúng số đoạn của các tệp đang phục vụ trong CSDL."""
    keys = ["noi-quy-lao-dong", "du-lich-he", "cong-tac-phi"]
    ids = [kit.upload_path(built_files[(TENANT, key)]) for key in keys]
    kit.drain()
    assert kit.call("DELETE", f"{DOCUMENTS}/{ids[0]}")[0] == 200
    replacement = built_files[(TENANT, "huong-dan-email")]
    files = {"file": ("thay.pdf", replacement.read_bytes())}
    status_code, body = kit.call("PUT", f"{DOCUMENTS}/{ids[1]}/file", files=files)
    if status_code == 400:  # đuôi khác loại tài liệu cũ — dùng lại đúng loại
        files = {"file": ("thay.txt", built_files[(TENANT, "noi-quy-lao-dong")].read_bytes())}
        status_code, body = kit.call("PUT", f"{DOCUMENTS}/{ids[1]}/file", files=files)
    assert status_code == 202, body
    kit.drain()
    kit.execute(
        "UPDATE knowledge_files SET status = 'FAILED', failure_reason = 'RETRY_EXHAUSTED', attempt_count = 3 "
        "WHERE document_id = %s",
        (ids[2],),
    )
    kit.execute("UPDATE knowledge_documents SET status = 'FAILED', active_file_id = NULL WHERE id = %s", (ids[2],))
    assert kit.call("POST", f"{DOCUMENTS}/{ids[2]}/reindex")[0] == 202
    kit.drain()
    real = kit.rows(
        "SELECT COUNT(*) FROM knowledge_chunks c JOIN knowledge_documents d ON d.active_file_id = c.file_id"
    )[0][0]
    usage: dict[str, Any] = kit.call("GET", USAGE)[1]["data"]
    summary: dict[str, Any] = kit.call("GET", DOCUMENTS)[1]["meta"]["summary"]
    assert (usage["chunkUsed"], summary["chunkUsed"]) == (real, real)
    leftover = kit.rows(
        "SELECT COUNT(*) FROM knowledge_chunks c LEFT JOIN knowledge_documents d ON d.active_file_id = c.file_id "
        "WHERE d.id IS NULL"
    )[0][0]
    assert leftover == 0, "còn đoạn của tệp không còn phục vụ"


def test_g04_tran_luot_ngay_khong_bi_vuot_khi_hai_cau_hoi_cung_luc() -> None:
    """Trần lượt gọi mỗi ngày của khoá nền tảng còn đúng một chỗ, hai câu hỏi tới cùng lúc: chỉ một câu được đi, số đã
    dùng không vượt trần."""
    from sflow_rag.common.cache import MemoryCache
    from sflow_rag.llm.daily_cap import DailyCallCap

    cap = DailyCallCap(MemoryCache(), cap=10)
    for _ in range(9):
        cap.count_call()
    admitted = [cap.try_reserve(1), cap.try_reserve(1)]  # hai yêu cầu cùng xin chỗ trước khi gọi
    assert admitted.count(True) == 1, admitted
    assert not cap.has_room(1), "số đã dùng phải chạm trần, không vượt"
