"""Điểm cuối tải tài liệu lên — các nhánh từ chối xảy ra trước khi chạm CSDL: chưa đăng nhập, thiếu quyền, gói không
có trợ lý, thông tin đi kèm sai, thiếu tệp, tệp sai loại, đơn vị không còn tồn tại."""

import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from sflow_rag.main import create_app
from tests.fixtures.rag import bad_files
from tests.support import bearer, stub_context

UPLOAD_PATH = "/api/t/knowledge/documents"
VALID_META = json.dumps({"docName": "Nội quy lao động"})
TEXT_FILE = ("Nội quy.txt", "Điều 1. Giờ làm việc từ 8 giờ.".encode(), "text/plain")

MINHLONG_ADMIN = 1
"""Quản trị doanh nghiệp Minh Long — có quyền quản lý tài liệu tri thức."""

MINHLONG_STAFF = 10
"""Nhân viên Minh Long — không có quyền quản lý tài liệu tri thức."""


@pytest.fixture
def client() -> TestClient:
    """Ứng dụng nối BE giả lập trong tiến trình, không cần CSDL."""
    return TestClient(create_app(stub_context()), raise_server_exceptions=False)


def _error(response: httpx.Response) -> dict[str, Any]:
    """Phần `error` của phản hồi lỗi."""
    body = response.json()
    assert body["success"] is False
    error: dict[str, Any] = body["error"]
    return error


def _field_messages(response: httpx.Response) -> dict[str, str]:
    """Lỗi từng ô: tên ô → câu báo."""
    return {item["key"]: item["message"] for item in _error(response)["fields"]}


def test_chua_dang_nhap_thi_het_phien(client: TestClient) -> None:
    """Không có mã thông báo → 401 "Phiên làm việc đã hết hạn"."""
    response = client.post(UPLOAD_PATH, files={"file": TEXT_FILE}, data={"meta": VALID_META})
    assert response.status_code == 401
    assert _error(response)["code"] == "MSG-16"


def test_nhan_vien_khong_co_quyen_quan_ly_tai_lieu_bi_tu_choi(client: TestClient) -> None:
    """Nhân viên Minh Long → 403 kèm tên quyền "Quản lý tài liệu tri thức"."""
    headers = bearer("minhlong", MINHLONG_STAFF)
    response = client.post(UPLOAD_PATH, files={"file": TEXT_FILE}, data={"meta": VALID_META}, headers=headers)
    assert response.status_code == 403
    error = _error(response)
    assert error["code"] == "MSG-30"
    assert "Quản lý tài liệu tri thức" in str(error["message"])


def test_goi_khong_co_tro_ly_bi_chan(client: TestClient) -> None:
    """Quản trị An Phát (gói Cơ bản không có trợ lý) → 403 "Gói dịch vụ … không bao gồm mô-đun Trợ lý ảo"."""
    headers = bearer("anphat", 1)
    response = client.post(UPLOAD_PATH, files={"file": TEXT_FILE}, data={"meta": VALID_META}, headers=headers)
    assert response.status_code == 403
    assert _error(response)["code"] == "MSG-31"


def test_thong_tin_di_kem_sai_bao_tung_o(client: TestClient) -> None:
    """Tên 2 ký tự, phạm vi theo đơn vị mà không chọn đơn vị → 400 kèm hai ô lỗi có câu báo riêng."""
    meta = json.dumps({"docName": "ab", "scopeType": "DEPARTMENT"})
    headers = bearer("minhlong", MINHLONG_ADMIN)
    response = client.post(UPLOAD_PATH, files={"file": TEXT_FILE}, data={"meta": meta}, headers=headers)
    assert response.status_code == 400
    error = _error(response)
    assert error["code"] == "MSG-58"
    assert _field_messages(response) == {"docName": "Cần ít nhất 3 ký tự."}


def test_pham_vi_thieu_don_vi_bao_o_don_vi(client: TestClient) -> None:
    """Tên hợp lệ, phạm vi theo đơn vị mà không chọn đơn vị → ô đơn vị "Bắt buộc nhập"."""
    meta = json.dumps({"docName": "Quy chế", "scopeType": "DEPARTMENT"})
    headers = bearer("minhlong", MINHLONG_ADMIN)
    response = client.post(UPLOAD_PATH, files={"file": TEXT_FILE}, data={"meta": meta}, headers=headers)
    assert _field_messages(response) == {"scopeDeptId": "Bắt buộc nhập."}


def test_thieu_tep_bao_o_tep(client: TestClient) -> None:
    """Gửi thông tin mà không kèm tệp → 400, ô `file` "Bắt buộc nhập"."""
    response = client.post(UPLOAD_PATH, data={"meta": VALID_META}, headers=bearer("minhlong", MINHLONG_ADMIN))
    assert response.status_code == 400
    assert list(_field_messages(response)) == ["file"]


def test_tep_doi_duoi_bi_tu_choi_cau_bao_theo_ngon_ngu(client: TestClient) -> None:
    """PDF mang đuôi .docx → 400 "Tệp không hợp lệ", câu tiếng Anh khi trình duyệt xin tiếng Anh."""
    bad_file = bad_files.pdf_named_as_docx()
    headers = {**bearer("minhlong", MINHLONG_ADMIN), "Accept-Language": "en"}
    files = {"file": (bad_file.file_name, bad_file.content, "application/octet-stream")}
    response = client.post(UPLOAD_PATH, files=files, data={"meta": VALID_META}, headers=headers)
    assert response.status_code == 400
    error = _error(response)
    assert error["code"] == "MSG-84"
    assert "DOCX but the content is PDF" in str(error["message"])


def test_don_vi_khong_con_ton_tai_phai_chon_lai(client: TestClient) -> None:
    """Chọn đơn vị 999 mà Minh Long không có → 400, ô đơn vị "Không còn tồn tại — hãy chọn lại"."""
    meta = json.dumps({"docName": "Quy chế", "scopeType": "DEPARTMENT", "scopeDeptId": 999})
    headers = bearer("minhlong", MINHLONG_ADMIN)
    response = client.post(UPLOAD_PATH, files={"file": TEXT_FILE}, data={"meta": meta}, headers=headers)
    assert response.status_code == 400
    assert _field_messages(response) == {"scopeDeptId": "Không còn tồn tại — hãy chọn lại."}
