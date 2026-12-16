"""Rà soát cổng vào của rag-service: mọi điểm cuối đều chặn doanh nghiệp không còn được phục vụ, gói tắt trợ lý,
tài khoản bị khoá / ngừng / phải đổi mật khẩu, người thiếu quyền; service khác lỗi thì đóng an toàn; đường nội bộ chỉ
nhận mã xác thực nội bộ. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

import re
from typing import Any

import httpx
import pytest

from sflow_rag.clients.http import UpstreamResponseError
from tests.audit.conftest import Kit
from tests.conftest import TEST_INTERNAL_TOKEN
from tests.support import bearer

pytestmark = pytest.mark.audit

PUBLIC_PREFIXES = ("/api/t/ai", "/api/t/knowledge")
"""Hai nhóm đường phạm vi doanh nghiệp của rag-service."""

READER_ONLY = 6
"""Trưởng phòng Nhân sự — chỉ được hỏi trợ lý, không quản lý kho."""

PATH_PARAM = re.compile(r"\{[^}]+\}")


def _public_routes(kit: Kit) -> list[tuple[str, str]]:
    """Mọi cặp (phương thức, đường) của hai nhóm đường phạm vi doanh nghiệp, đọc từ lược đồ OpenAPI; tham số đường điền
    số 1."""
    schema: dict[str, Any] = kit.client.get("/openapi.json").json()
    pairs = [
        (method.upper(), PATH_PARAM.sub("1", path))
        for path, operations in schema["paths"].items()
        if path.startswith(PUBLIC_PREFIXES)
        for method in operations
    ]
    assert len(pairs) >= 20, pairs
    return pairs


def _manager_routes(kit: Kit) -> list[tuple[str, str]]:
    """Các đường chỉ dành cho người quản lý kho: cả nhóm kho tri thức trừ tải tệp gốc, khoá mô hình và mức dùng."""
    return [
        (method, path)
        for method, path in _public_routes(kit)
        if (path.startswith("/api/t/knowledge") and (method, path) != ("GET", "/api/t/knowledge/documents/1/file"))
        or path.startswith(("/api/t/ai/config", "/api/t/ai/usage"))
    ]


def _call_all(kit: Kit, pairs: list[tuple[str, str]], user: int, tenant: str) -> dict[tuple[str, str], Any]:
    results: dict[tuple[str, str], Any] = {}
    for method, path in pairs:
        status_code, body = kit.call(method, path, user, tenant)
        error = body.get("error") or {}
        results[(method, path)] = (status_code, error.get("code"))
    return results


# ------------------------------------------------------------------------------------------------------- A03 · A04


@pytest.mark.parametrize(
    ("tenant", "expected"),
    [
        ("anphat", (403, "MSG-31")),
        ("tamkhoa", (403, "MSG-13")),
        ("hethan", (403, "MSG-14")),
        ("chuamo", (403, "MSG-18")),
    ],
)
def test_a03_a04_moi_diem_cuoi_deu_chan_doanh_nghiep_khong_duoc_phuc_vu(
    kit: Kit, tenant: str, expected: tuple[int, str]
) -> None:
    """Gói tắt trợ lý, doanh nghiệp tạm khoá, hết hạn, chưa tới ngày hiệu lực: TỪNG điểm cuối hỏi đáp và kho tri thức
    trả đúng mã chặn của trường hợp đó — kể cả tải tệp gốc, nguồn trích dẫn, tài liệu liên quan, mức dùng, khoá."""
    results = _call_all(kit, _public_routes(kit), 1, tenant)
    wrong = {pair: result for pair, result in results.items() if result != expected}
    assert wrong == {}, wrong


# ------------------------------------------------------------------------------------------------------- A06


@pytest.mark.parametrize(("user", "expected"), [(13, (403, "MSG-12")), (15, (401, "MSG-16"))])
def test_a06_tai_khoan_khoa_hoac_ngung_bi_chan_o_moi_diem_cuoi(kit: Kit, user: int, expected: tuple[int, str]) -> None:
    """Người bị khoá → 403 "tài khoản đang bị khoá"; người đã ngừng → 401 hết phiên — ở mọi điểm cuối."""
    results = _call_all(kit, _public_routes(kit), user, "minhlong")
    wrong = {pair: result for pair, result in results.items() if result != expected}
    assert wrong == {}, wrong


def test_a06_nguoi_phai_doi_mat_khau_bi_chan_o_moi_diem_cuoi(kit: Kit) -> None:
    """Người phải đổi mật khẩu lần đầu bị chặn ở mọi điểm cuối (chặt hơn service Java, vốn không chặn). Câu báo là
    "không có quyền" — giao diện gặp 403 thì nạp lại phiên, thấy cờ phải đổi mật khẩu và chuyển sang màn đổi mật khẩu,
    nên người dùng không đọc câu này (ghi hành vi — nghi vấn mức thấp)."""
    results = _call_all(kit, _public_routes(kit), 14, "minhlong")
    assert all(status_code in (401, 403) for status_code, _ in results.values()), results


# ------------------------------------------------------------------------------------------------------- A07


def test_a07_nguoi_chi_duoc_hoi_tro_ly_khong_vao_duoc_diem_cuoi_quan_ly_kho(kit: Kit) -> None:
    """Người chỉ có quyền hỏi trợ lý gọi từng điểm cuối quản lý kho (trừ tải tệp gốc, vốn mở cho người được đọc) → 403
    "không có quyền" nêu tên quyền quản lý tài liệu tri thức."""
    pairs = _manager_routes(kit)
    assert len(pairs) >= 10, pairs
    results = _call_all(kit, pairs, READER_ONLY, "minhlong")
    wrong = {pair: result for pair, result in results.items() if result != (403, "MSG-30")}
    assert wrong == {}, wrong


# ------------------------------------------------------------------------------------------------------- A09


def test_a09_platform_service_loi_thi_dong_an_toan_khong_lo_chi_tiet(kit: Kit, monkeypatch: pytest.MonkeyPatch) -> None:
    """platform-service trả 500 khi đọc thông số chạy của doanh nghiệp: rag-service báo lỗi rõ ràng (không 200, không
    coi như gói có trợ lý), phản hồi không chứa dấu vết ngăn xếp hay địa chỉ nội bộ."""
    registry = kit.context.registry

    def broken(*_args: object, **_kwargs: object) -> None:
        leaked = "Traceback (most recent call last): db=10.0.0.5"
        raise UpstreamResponseError("platform-service", "GET", "/internal/tenants/minhlong/runtime", 500, leaked)

    monkeypatch.setattr(registry._platform_client, "get_runtime", broken)
    response = kit.client.get("/api/t/ai/sessions", headers=bearer("minhlong", 1))
    assert response.status_code >= 500, response.text
    assert "Traceback" not in response.text
    assert "10.0.0.5" not in response.text


def test_a09_org_service_tra_ho_so_sai_khuon_thi_dong_an_toan(kit: Kit, monkeypatch: pytest.MonkeyPatch) -> None:
    """org-service trả hồ sơ quyền thiếu trường: không được coi là đọc được mọi tài liệu — chặn, không 200."""
    org = kit.context.profiles._org_client

    def malformed(*_args: object, **_kwargs: object) -> None:
        raise httpx.DecodingError("JSON hỏng")

    monkeypatch.setattr(org, "get_access_profile", malformed)
    response = kit.client.get("/api/t/knowledge/documents/1/file", headers=bearer("minhlong", 6))
    assert response.status_code >= 500 or response.status_code in (401, 403), response.text
    assert "JSON hỏng" not in response.text


# ------------------------------------------------------------------------------------------------------- A10


@pytest.mark.parametrize("token", [None, "", "sai-ma-noi-bo", TEST_INTERNAL_TOKEN + "x"])
def test_a10_duong_noi_bo_thieu_hoac_sai_ma_noi_bo_bi_chan(kit: Kit, token: str | None) -> None:
    """Gọi đường nội bộ bằng mã thông báo người dùng hợp lệ nhưng thiếu hay sai mã xác thực nội bộ → 403, không lộ
    gì."""
    headers = bearer("minhlong", 1)
    if token is not None:
        headers["X-Internal-Token"] = token
    for method, path in (
        ("GET", "/internal/personal-data/1"),
        ("POST", "/internal/personal-data/1/anonymize"),
        ("GET", "/internal/storage/knowledge-files"),
    ):
        response = kit.client.request(method, path, headers=headers)
        assert response.status_code == 403, (method, path, response.text)
