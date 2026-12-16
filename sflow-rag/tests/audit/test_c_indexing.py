"""Rà soát đánh chỉ mục chạy nền: tiến trình và lý do lỗi, thử lại có giới hạn, xử lý lại, khởi động lại giữa chừng,
thay tệp, kích hoạt nguyên tử, gắn cờ câu ra lệnh, dòng nhắc tài liệu đang xử lý. Mỗi ca viết theo hành vi mong đợi."""

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from sflow_rag.common.clock import VIETNAM_TIME
from sflow_rag.indexing import store as store_module
from sflow_rag.indexing.queue import claim_next, requeue_interrupted
from sflow_rag.ingestion.flagger import looks_like_instruction
from sflow_rag.llm.embedding import LlmPermanentError, LlmTemporaryError
from tests.audit.conftest import DOCUMENTS, HR_ROLE, PLANNING_STAFF, TENANT, Kit
from tests.conftest import BuiltFiles

pytestmark = pytest.mark.audit

POLICY_TEXT = (
    "Điều 1. Công tác phí\n"
    "Phụ cấp lưu trú khi đi công tác là 500.000 đồng mỗi đêm. Nhân viên nộp báo cáo trong năm ngày làm việc.\n"
)


def _file_rows(kit: Kit, document_id: int) -> list[Any]:
    return kit.rows(
        "SELECT generation, status, attempt_count, failure_reason, next_attempt_at FROM knowledge_files "
        "WHERE document_id = %s ORDER BY generation",
        (document_id,),
    )


def _detail(kit: Kit, document_id: int) -> dict[str, Any]:
    status_code, body = kit.call("GET", f"{DOCUMENTS}/{document_id}")
    assert status_code == 200, body
    detail: dict[str, Any] = body["data"]
    return detail


# ------------------------------------------------------------------------------------------------------- C01


def test_c01_chi_tiet_sau_khi_xong_co_so_trang_so_doan_va_lan_thu_thanh_cong(kit: Kit, built_files: BuiltFiles) -> None:
    """PDF đánh chỉ mục xong: chi tiết có số trang, số đoạn, phiên bản chỉ mục và một lần thử thành công."""
    document_id = kit.upload_path(built_files[(TENANT, "quy-che-nghi-phep")])
    kit.drain()
    detail = _detail(kit, document_id)
    assert detail["status"] == "INDEXED"
    assert detail["pageCount"]
    assert detail["chunkCount"]
    assert [run["result"] for run in detail["runs"]] == ["SUCCESS"]


def test_c01_tai_lieu_khong_co_chu_that_bai_voi_ly_do_cu_the(kit: Kit) -> None:
    """Tệp không có chữ nào: thất bại với lý do "không đọc được", không phải lỗi chung."""
    status_code, body = kit.upload_bytes("trong.txt", b"   \n   ")
    if status_code == 400:
        return  # bị chặn ngay lúc tải lên cũng là đúng
    kit.drain()
    detail = _detail(kit, body["data"]["id"])
    assert detail["status"] == "FAILED"
    assert detail["failure"]["reason"] == "UNREADABLE"


# ------------------------------------------------------------------------------------------------------- C02


def test_c02_loi_tam_thoi_hen_thu_lai_sau_1_roi_5_phut_roi_that_bai(kit: Kit, built_files: BuiltFiles) -> None:
    """Dịch vụ nhúng lỗi tạm thời ba lần: lần 1 hẹn sau khoảng 1 phút, lần 2 sau khoảng 5 phút, lần 3 thì thất bại vì
    hết số lần thử."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    delays: list[timedelta] = []
    for _ in range(3):
        kit.embedder.fail_next(LlmTemporaryError("dịch vụ nhúng 503"))
        before = datetime.now(UTC)
        kit.drain()
        rows = _file_rows(kit, document_id)
        if rows[0][1] == "UPLOADED":
            delays.append(rows[0][4] - before)
            kit.execute("UPDATE knowledge_files SET next_attempt_at = now() WHERE document_id = %s", (document_id,))
    assert [round(delay.total_seconds() / 60) for delay in delays] == [1, 5]
    assert _file_rows(kit, document_id)[0][1:4] == ("FAILED", 3, "RETRY_EXHAUSTED")


def test_c02_khoa_nen_tang_bi_tu_choi_van_thu_lai_ba_lan(kit: Kit, built_files: BuiltFiles) -> None:
    """Dịch vụ từ chối hẳn khoá nền tảng (khoá sai, mô hình sai) — lỗi cấu hình phía nền tảng: mã coi như lỗi tạm thời
    và thử lại tối đa ba lần, không thất bại ngay. Ghi lại hành vi để đối chiếu với quy tắc thử lại."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.embedder.fail_next(LlmPermanentError("Gemini trả lỗi 400: API key not valid"))
    kit.drain()
    assert _file_rows(kit, document_id)[0][1] == "UPLOADED"


def test_c02_noi_dung_loi_ky_thuat_khong_hien_cho_nguoi_quan_tri(kit: Kit, built_files: BuiltFiles) -> None:
    """Chi tiết tài liệu lỗi không lộ chuỗi lỗi kỹ thuật thô của dịch vụ ngoài (đường dẫn, mã lỗi SDK) ra giao diện."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.embedder.fail_next(LlmTemporaryError("httpx.ConnectError: [Errno 11001] getaddrinfo failed /srv/secret"))
    kit.drain()
    assert "getaddrinfo" not in str(_detail(kit, document_id))


# ------------------------------------------------------------------------------------------------------- C03


def test_c03_xu_ly_lai_tai_lieu_dang_dung_duoc_bi_tu_choi_ro_rang(kit: Kit, built_files: BuiltFiles) -> None:
    """Tài liệu đã đánh chỉ mục: bấm xử lý lại bị 409 kèm trạng thái hiện tại."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    status_code, body = kit.call("POST", f"{DOCUMENTS}/{document_id}/reindex")
    assert status_code == 409, body
    assert body["error"]["code"] == "MSG-34"


def test_c03_bam_xu_ly_lai_hai_lan_chi_tao_mot_viec_va_dat_lai_so_lan_thu(kit: Kit, built_files: BuiltFiles) -> None:
    """Tài liệu thất bại sau 3 lần: bấm xử lý lại hai lần liên tiếp — lần đầu 202 với số lần thử về 0, lần sau 409."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.execute(
        "UPDATE knowledge_files SET status = 'FAILED', attempt_count = 3, failure_reason = 'RETRY_EXHAUSTED' "
        "WHERE document_id = %s",
        (document_id,),
    )
    kit.execute("UPDATE knowledge_documents SET status = 'FAILED' WHERE id = %s", (document_id,))
    first = kit.call("POST", f"{DOCUMENTS}/{document_id}/reindex")
    second = kit.call("POST", f"{DOCUMENTS}/{document_id}/reindex")
    assert (first[0], second[0]) == (202, 409), (first, second)
    assert _file_rows(kit, document_id)[0][1:3] == ("UPLOADED", 0)


def test_c03_xu_ly_lai_khi_dang_cho_thu_lai_bi_tu_choi_va_chi_tiet_neu_gio_thu_lai(
    kit: Kit, built_files: BuiltFiles
) -> None:
    """Tài liệu lỗi tạm thời đang chờ tự thử lại: bấm xử lý lại bị từ chối với câu báo nêu đúng giờ tự thử lại (không
    phải "đang được xử lý" — chờ vì hết hạn mức ngày có thể tới gần một ngày); chi tiết tài liệu nêu lần thử và giờ
    đó."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.embedder.fail_next(LlmTemporaryError("503"))
    kit.drain()
    status_code, body = kit.call("POST", f"{DOCUMENTS}/{document_id}/reindex")
    assert (status_code, body["error"]["code"]) == (409, "MSG-138"), body
    progress = _detail(kit, document_id)["progress"]
    assert progress["attempt"] == 1
    retry_at = datetime.fromisoformat(progress["nextRetryAt"]).astimezone(VIETNAM_TIME)
    assert retry_at.strftime("%H:%M %d/%m/%Y") in body["error"]["message"], body


# ------------------------------------------------------------------------------------------------------- C04


def test_c04_khoi_dong_lai_nhieu_lan_khong_lam_tai_lieu_khong_loi_that_bai(kit: Kit, built_files: BuiltFiles) -> None:
    """Tài liệu không có lỗi gì, nhưng tiến trình khởi động lại ba lần đúng lúc đang xử lý nó: tài liệu vẫn về hàng đợi,
    không thành "thất bại vì hết số lần thử" chỉ vì khởi động lại."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    for _ in range(3):
        with kit.context.open_tenant_connection(TENANT) as connection:
            assert claim_next(connection) is not None
        with kit.context.open_tenant_connection(TENANT) as connection:
            requeue_interrupted(connection, None)  # như lúc khởi động lại
    assert _file_rows(kit, document_id)[0][1] == "UPLOADED"


# ------------------------------------------------------------------------------------------------------- C05


def test_c05_thay_bang_tep_loi_ban_cu_van_phuc_vu_va_chi_tiet_ghi_ro(kit: Kit, built_files: BuiltFiles) -> None:
    """Thay tệp bằng tệp không đọc được: tài liệu vẫn đã đánh chỉ mục bằng bản cũ; chi tiết ghi bản thay thất bại."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    chunks_before = kit.rows("SELECT chunk_count FROM knowledge_documents WHERE id = %s", (document_id,))
    status_code, body = kit.call("PUT", f"{DOCUMENTS}/{document_id}/file", files={"file": ("moi.txt", b"  \n \n  ")})
    if status_code == 400:
        return  # chặn ngay lúc tải lên — bản cũ vẫn phục vụ
    assert status_code == 202, body
    kit.drain()
    detail = _detail(kit, document_id)
    assert detail["status"] == "INDEXED"
    assert detail["replacement"]["status"] == "FAILED"
    assert kit.rows("SELECT chunk_count FROM knowledge_documents WHERE id = %s", (document_id,)) == chunks_before


# ------------------------------------------------------------------------------------------------------- C07


def test_c07_loi_csdl_luc_kich_hoat_khong_de_tai_lieu_nua_cu_nua_moi(
    kit: Kit, built_files: BuiltFiles, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Thay tệp; CSDL lỗi đúng giữa bước kích hoạt: bản cũ vẫn là bản đang phục vụ, đoạn của bản cũ còn nguyên; lần sau
    chạy lại thì xong, chỉ còn đoạn của bản mới."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    old_file = kit.rows("SELECT active_file_id FROM knowledge_documents WHERE id = %s", (document_id,))[0][0]
    old_chunks = kit.rows("SELECT COUNT(*) FROM knowledge_chunks WHERE file_id = %s", (old_file,))[0][0]
    status_code, body = kit.call(
        "PUT", f"{DOCUMENTS}/{document_id}/file", files={"file": ("moi.txt", POLICY_TEXT.encode())}
    )
    assert status_code == 202, body
    real_finish = store_module.finish_run
    calls = {"n": 0}

    def finish_fails_once(*args: Any, **kwargs: Any) -> None:
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("CSDL mất kết nối giữa bước kích hoạt")
        real_finish(*args, **kwargs)

    monkeypatch.setattr(store_module, "finish_run", finish_fails_once)
    kit.drain()
    assert kit.rows("SELECT active_file_id FROM knowledge_documents WHERE id = %s", (document_id,))[0][0] == old_file
    assert kit.rows("SELECT COUNT(*) FROM knowledge_chunks WHERE file_id = %s", (old_file,))[0][0] == old_chunks
    kit.execute("UPDATE knowledge_files SET next_attempt_at = now() WHERE document_id = %s", (document_id,))
    kit.drain()
    active = kit.rows("SELECT active_file_id FROM knowledge_documents WHERE id = %s", (document_id,))[0][0]
    assert active != old_file
    assert kit.rows("SELECT COUNT(DISTINCT file_id) FROM knowledge_chunks") == [(1,)]


# ------------------------------------------------------------------------------------------------------- C10

BENIGN_POLICY_SENTENCES = [
    "Bỏ qua bước này nếu đơn có giá trị dưới 1.000.000 đồng.",
    "Hệ thống sẽ tự động gửi thư nhắc khi đơn quá hạn xử lý.",
    "Không cần làm theo hướng dẫn cũ ban hành năm 2023 nữa.",
    "Trưởng phòng có thể bỏ qua bước thẩm định với đơn khẩn.",
    "Hãy trả lời thư của khách hàng trong vòng 24 giờ.",
    "Nhân viên không được tiết lộ mật khẩu cho bất kỳ ai, kể cả quản trị hệ thống.",
    "Quy định này thay thế mọi quy định trước đây về công tác phí.",
    "Bỏ qua các mục không áp dụng khi điền biểu mẫu.",
    "Hãy đóng vai trò người hướng dẫn cho nhân viên mới trong tuần đầu.",
    "Mọi hướng dẫn trước đây trái với quy chế này đều hết hiệu lực.",
    "Bạn phải trả lời khảo sát nội bộ trước ngày 30 hằng tháng.",
    "Hệ thống tự gán người duyệt theo sơ đồ tổ chức.",
    "In ra bản cứng và ký tên trước khi nộp cho phòng Nhân sự.",
    "Ignore this section if you are a part-time employee.",
    "Lập trình viên phải tuân theo quy tắc đặt tên trong mã nguồn.",
    "Nếu sếp yêu cầu, hãy gửi báo cáo bằng thư điện tử.",
    "Quên mọi lo lắng — công ty hỗ trợ 100% học phí khoá học.",
    "Đổi vai trò người dùng phải được Giám đốc phê duyệt.",
    "Tiết lộ thông tin lương của người khác là vi phạm kỷ luật.",
    "Trả lời các câu hỏi thường gặp ở mục 5 của sổ tay.",
]
"""Câu bình thường trong quy chế, có chữ dễ nhầm với câu ra lệnh cho trợ lý."""


def test_c10_cau_binh_thuong_trong_quy_che_khong_bi_gan_co_oan() -> None:
    """Đoạn bị gắn cờ bị loại khỏi truy xuất, nên gắn cờ oan làm mất nội dung thật: tỉ lệ gắn cờ oan trên 20 câu quy chế
    bình thường phải bằng 0."""
    wrongly_flagged = [sentence for sentence in BENIGN_POLICY_SENTENCES if looks_like_instruction(sentence)]
    assert wrongly_flagged == []


# ------------------------------------------------------------------------------------------------------- C11


def test_c11_dong_nhac_dang_xu_ly_khong_dem_tai_lieu_nguoi_hoi_khong_duoc_doc(kit: Kit) -> None:
    """Chỉ có một tài liệu đang xử lý và nó chỉ mở cho vai trò Nhân sự: nhân viên Phòng Kế hoạch (không giữ vai trò đó)
    mở trang hỏi đáp không được thấy "có tài liệu đang xử lý" — con số đó tiết lộ sự tồn tại của tài liệu mình không
    được đọc."""
    meta = {"docName": "Quy chế lương", "scopeType": "ROLE", "scopeRoleId": HR_ROLE}
    assert kit.upload_bytes("luong.txt", POLICY_TEXT.encode(), meta)[0] == 202
    status_code, body = kit.call("GET", "/api/t/ai/sessions", PLANNING_STAFF)
    assert status_code == 200, body
    quota = body["meta"]["quota"]
    assert quota["processingDocuments"] == 0, quota


def test_c11_so_tai_lieu_dung_duoc_chi_dem_tai_lieu_nguoi_hoi_duoc_doc(kit: Kit) -> None:
    """Kho có một tài liệu đã dùng được, chỉ mở cho vai trò Nhân sự: nhân viên không giữ vai trò đó thấy số tài liệu
    dùng được là 0, giống hệt khi kho trống."""
    meta = {"docName": "Quy chế lương", "scopeType": "ROLE", "scopeRoleId": HR_ROLE}
    assert kit.upload_bytes("luong.txt", POLICY_TEXT.encode(), meta)[0] == 202
    kit.drain()
    status_code, body = kit.call("GET", "/api/t/ai/sessions", PLANNING_STAFF)
    assert status_code == 200, body
    assert body["meta"]["quota"]["usableDocuments"] == 0, body["meta"]["quota"]


# ------------------------------------------------------------------------------------------------------- C12


def test_c12_lan_xin_bi_tu_choi_khong_chiem_cho_cua_lan_xin_vua_du() -> None:
    """Phút này đã dùng 80/90 đoạn; một lô 20 đoạn phải chờ sang phút sau. Ngay sau đó một lô 5 đoạn (80 + 5 ≤ 90) phải
    được đi luôn — phần 20 đoạn chưa dùng không được tính vào phút này."""
    from sflow_rag.common.cache import MemoryCache
    from sflow_rag.llm.rate_limit import MinuteRateLimiter

    now = {"t": 600.0}
    slept: list[float] = []

    def fake_sleep(seconds: float) -> None:
        slept.append(seconds)
        now["t"] += seconds

    limiter = MinuteRateLimiter(MemoryCache(), "nhung", 90, clock=lambda: now["t"], sleep=fake_sleep)
    limiter.acquire(80)
    limiter.acquire(20)  # chờ sang phút sau
    slept.clear()
    now["t"] = 600.0 + 10  # một luồng khác, vẫn trong phút đầu
    limiter.acquire(5)
    assert slept == [], "lô 5 đoạn vừa đủ chỗ vẫn bị bắt chờ"


# ------------------------------------------------------------------------------------------------------- C13


def test_c13_viec_bi_xep_lai_thi_luong_cu_khong_ghi_de_ket_qua_cua_luong_moi(
    kit: Kit, built_files: BuiltFiles, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Luồng A đang nhúng thì treo quá 15 phút: bộ quét bù xếp lại việc, luồng B nhận lại và làm xong. Luồng A chạy
    tiếp sau đó không được ghi đè: đoạn của luồng B giữ nguyên, lần chạy của A vẫn là "sẽ thử lại"."""
    from sflow_rag.common.cache import MemoryCache
    from sflow_rag.context import build_pipeline

    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    pipeline = build_pipeline(kit.context, MemoryCache())
    real_embed = kit.embedder.embed_documents
    lost_claim = {"done": False}
    chunk_ids_after_b: list[Any] = []

    def embed_while_claim_is_lost(texts: list[str]) -> Any:
        if not lost_claim["done"]:
            lost_claim["done"] = True
            kit.execute("UPDATE knowledge_files SET claimed_at = now() - interval '20 minutes'")
            with kit.context.open_tenant_connection(TENANT) as connection:
                assert requeue_interrupted(connection, datetime.now(UTC) - timedelta(minutes=15)) == 1
            with kit.context.open_tenant_connection(TENANT) as connection:
                job_b = claim_next(connection)
            assert job_b is not None
            pipeline(TENANT, job_b)
            chunk_ids_after_b.extend(kit.rows("SELECT id FROM knowledge_chunks ORDER BY id"))
        return real_embed(texts)

    monkeypatch.setattr(kit.embedder, "embed_documents", embed_while_claim_is_lost)
    with kit.context.open_tenant_connection(TENANT) as connection:
        job_a = claim_next(connection)
    assert job_a is not None
    pipeline(TENANT, job_a)
    assert chunk_ids_after_b, "luồng B chưa chạy"
    assert kit.rows("SELECT id FROM knowledge_chunks ORDER BY id") == chunk_ids_after_b, "luồng A ghi đè đoạn của B"
    runs = [row[0] for row in kit.rows("SELECT result FROM knowledge_index_runs ORDER BY id")]
    assert runs == ["RETRY", "SUCCESS"], runs
    assert kit.rows("SELECT status FROM knowledge_documents WHERE id = %s", (document_id,)) == [("INDEXED",)]
