"""Hợp đồng giữ chỗ và hoàn lượt hỏi ở platform-service: giữ chỗ tăng bộ đếm tháng, hết lượt trả `granted: false`
(không phải lỗi), hoàn lượt giảm đúng tháng đã giữ, tháng sai dạng bị từ chối."""

import re
from collections.abc import Iterator

import pytest

from dev.be_stub import app as stub_app
from sflow_rag.clients.schemas import AiCallRelease, AiCallReservation
from tests.contract.conftest import ContractTarget, assert_envelope_error

pytestmark = pytest.mark.contract

MONTH = re.compile(r"^\d{4}-\d{2}$")
RESERVE = "/internal/tenants/minhlong/usage/ai-calls/reserve"
RELEASE = "/internal/tenants/minhlong/usage/ai-calls/release"


@pytest.fixture(autouse=True)
def clean_counter() -> Iterator[None]:
    """Bộ đếm lượt của BE giả lập về số mẫu trước và sau mỗi ca."""
    stub_app.AI_CALL_DELTAS.clear()
    yield
    stub_app.AI_CALL_DELTAS.clear()


def _internal(target: ContractTarget) -> dict[str, str]:
    return {"X-Internal-Token": target.internal_token}


def test_giu_cho_roi_hoan_luot_doc_duoc_bang_mo_hinh(platform_target: ContractTarget) -> None:
    """Giữ chỗ → `granted: true`, số đã dùng tăng 1; hoàn đúng tháng đó → số đã dùng giảm 1."""
    reserved = platform_target.client.post(RESERVE, json={}, headers=_internal(platform_target))
    assert reserved.status_code == 200, reserved.text
    reservation = AiCallReservation.model_validate(reserved.json()["data"])
    assert reservation.granted
    assert MONTH.match(reservation.month)
    released = platform_target.client.post(
        RELEASE, json={"month": reservation.month}, headers=_internal(platform_target)
    )
    assert released.status_code == 200, released.text
    release = AiCallRelease.model_validate(released.json()["data"])
    assert (release.month, release.used) == (reservation.month, reservation.used - 1)


def test_het_luot_thang_tra_granted_false_khong_phai_loi(platform_target: ContractTarget) -> None:
    """Đã dùng bằng hạn mức → 200 `granted: false`, số đã dùng không tăng."""
    if not platform_target.is_stub:
        pytest.skip("Chỉ dựng được doanh nghiệp hết lượt trên BE giả lập")
    stub_app.AI_CALL_DELTAS["minhlong"] = 500 - 243
    response = platform_target.client.post(RESERVE, json={}, headers=_internal(platform_target))
    reservation = AiCallReservation.model_validate(response.json()["data"])
    assert (reservation.granted, reservation.used, reservation.limit) == (False, 500, 500)


def test_hoan_luot_thang_sai_dinh_dang_bi_tu_choi(platform_target: ContractTarget) -> None:
    """`month` không đúng dạng `yyyy-MM` → 400 "Dữ liệu gửi lên chưa hợp lệ"."""
    response = platform_target.client.post(RELEASE, json={"month": "10/2026"}, headers=_internal(platform_target))
    assert_envelope_error(response, 400, "MSG-58")


def test_giu_cho_thieu_ma_noi_bo_bi_tu_choi(platform_target: ContractTarget) -> None:
    """Không có `X-Internal-Token` → 403."""
    response = platform_target.client.post(RESERVE, json={})
    assert_envelope_error(response, 403, "MSG-30")
