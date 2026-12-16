"""Rà soát hợp đồng và xử lý lỗi: tham số phân trang vượt khoảng, đường không có, thân JSON hỏng đều trả đúng khuôn bốn
khoá với mã 4xx, không phải 500. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

import pytest

from tests.audit.conftest import Kit
from tests.support import bearer

pytestmark = pytest.mark.audit

ENVELOPE_KEYS = ["data", "error", "meta", "success"]
"""Bốn khoá của mọi phản hồi."""

HUGE_NUMBERS = ("9223372036854775808", "99999999999999999999")
"""Số vượt kiểu số nguyên 64 bit của CSDL."""


@pytest.mark.parametrize("path", ["/api/t/knowledge/documents", "/api/t/ai/sessions"])
@pytest.mark.parametrize("page", HUGE_NUMBERS)
def test_j03_so_trang_qua_lon_tra_400_khong_phai_500(kit: Kit, path: str, page: str) -> None:
    """Số trang cực lớn → 400 lỗi ô `page`, không đẩy xuống CSDL thành lỗi tràn số 500."""
    status_code, body = kit.call("GET", path, params={"page": page})
    assert (status_code, body["error"]["code"]) == (400, "MSG-58"), body
    assert [field["key"] for field in body["error"]["fields"]] == ["page"]


@pytest.mark.parametrize("value", ["abc", "-1", "0", *HUGE_NUMBERS])
@pytest.mark.parametrize(
    "path", ["/api/t/knowledge/documents/{x}", "/api/t/ai/sessions/{x}/messages", "/api/t/ai/sources/{x}"]
)
def test_j03_khoa_tren_duong_dan_sai_kieu_tra_4xx_dung_khuon(kit: Kit, path: str, value: str) -> None:
    """Khoá chữ, âm, 0 hay cực lớn → 400 hoặc 404, phản hồi đủ bốn khoá, `error.fields` là mảng."""
    status_code, body = kit.call("GET", path.replace("{x}", value))
    assert status_code in (400, 404), body
    assert sorted(body) == ENVELOPE_KEYS
    assert isinstance(body["error"]["fields"], list)


def test_j01_duong_khong_co_va_than_json_hong_dung_khuon(kit: Kit) -> None:
    """Đường không có → 404; thân JSON hỏng → 400; cả hai đủ bốn khoá, không lộ chi tiết kỹ thuật."""
    status_code, body = kit.call("GET", "/api/t/khong-co")
    assert (status_code, sorted(body)) == (404, ENVELOPE_KEYS)
    response = kit.client.post(
        "/api/t/ai/sessions/1/messages",
        content=b"{hong",
        headers={**bearer("minhlong", 1), "content-type": "application/json"},
    )
    body = response.json()
    assert (response.status_code, sorted(body), body["error"]["code"]) == (400, ENVELOPE_KEYS, "MSG-58")
    assert "Traceback" not in response.text
    assert "psycopg" not in response.text
