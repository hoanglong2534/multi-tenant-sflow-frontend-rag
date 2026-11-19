"""Kiểm lớp chặn cỡ thân yêu cầu tải tệp: yêu cầu quá trần bị trả "Tệp không hợp lệ…" trước khi tới điểm cuối,
yêu cầu vừa trần và yêu cầu không phải tải tệp đi qua nguyên vẹn."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import FastAPI, File, UploadFile
from fastapi.testclient import TestClient

from sflow_rag.common.errors import install_error_handlers
from sflow_rag.knowledge.upload_limit import UploadSizeLimitMiddleware

SMALL_LIMIT_BYTES = 2048
"""Trần nhỏ cho kiểm thử, khỏi phải gửi thân 21 MB."""


def _client() -> tuple[TestClient, list[int]]:
    """Ứng dụng thử có một điểm cuối tải tệp; danh sách trả kèm ghi cỡ mỗi tệp điểm cuối nhận được."""
    app = FastAPI()
    install_error_handlers(app)
    app.add_middleware(UploadSizeLimitMiddleware, max_bytes=SMALL_LIMIT_BYTES)
    received: list[int] = []

    @app.post("/tai-len")
    def upload(file: Annotated[UploadFile, File()]) -> dict[str, int]:
        size = len(file.file.read())
        received.append(size)
        return {"size": size}

    @app.post("/json")
    def plain(body: dict[str, str]) -> dict[str, int]:
        return {"keys": len(body)}

    return TestClient(app), received


def test_tep_vua_tran_di_qua_toi_diem_cuoi() -> None:
    client, received = _client()
    response = client.post("/tai-len", files={"file": ("a.txt", b"x" * 500, "text/plain")})
    assert response.status_code == 200
    assert received == [500]


def test_than_khai_cot_qua_tran_bi_tra_tep_khong_hop_le_va_khong_toi_diem_cuoi() -> None:
    client, received = _client()
    response = client.post("/tai-len", files={"file": ("a.txt", b"x" * 5000, "text/plain")})
    assert response.status_code == 400
    body = response.json()
    assert body["success"] is False
    assert body["error"]["code"] == "MSG-84"
    assert set(body["error"]) == {"code", "message", "action", "fields", "reference"}
    assert received == []


BOUNDARY = "ranhgioi"
"""Ranh giới multipart của thân gửi từng khúc."""


def _post_in_chunks(client: TestClient, chunk_count: int) -> int:
    """Gửi một tệp gồm `chunk_count` khúc 1.000 byte, không khai `Content-Length`; trả mã HTTP."""
    head = f'--{BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\n\r\n'.encode()
    tail = f"\r\n--{BOUNDARY}--\r\n".encode()

    def chunks() -> Iterator[bytes]:
        yield head
        for _ in range(chunk_count):
            yield b"x" * 1000
        yield tail

    response = client.post(
        "/tai-len",
        content=chunks(),
        headers={"Content-Type": f"multipart/form-data; boundary={BOUNDARY}"},
    )
    status_code: int = response.status_code
    return status_code


def test_than_gui_tung_khuc_duoi_tran_di_qua() -> None:
    client, received = _client()
    assert _post_in_chunks(client, 1) == 200
    assert received == [1000]


def test_than_gui_tung_khuc_vuot_tran_bi_dung_doc_va_bao_than_hong() -> None:
    client, received = _client()
    assert _post_in_chunks(client, 10) == 400
    assert received == []


def test_yeu_cau_khong_phai_tai_tep_khong_bi_gioi_han() -> None:
    client, _ = _client()
    response = client.post("/json", json={"noi_dung": "x" * 5000})
    assert response.status_code == 200
