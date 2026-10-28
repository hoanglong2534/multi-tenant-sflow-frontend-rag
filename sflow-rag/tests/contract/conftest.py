"""Chọn đích cho bộ kiểm hợp đồng: BE giả lập trong tiến trình, hoặc service thật khi truyền `--platform-url`…"""

import time
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient

from dev.be_stub.app import create_stub_app
from sflow_rag.config import get_settings
from tests.conftest import TEST_INTERNAL_TOKEN

TOKEN_LIFETIME_SECONDS = 600


@dataclass(frozen=True)
class ContractTarget:
    """Một service cần kiểm và mã xác thực nội bộ dùng với nó."""

    client: httpx.Client
    internal_token: str
    is_stub: bool


def _open_target(request: pytest.FixtureRequest, option: str) -> Iterator[ContractTarget]:
    url = request.config.getoption(option)
    token = request.config.getoption("--internal-token") or TEST_INTERNAL_TOKEN
    if url is None:
        with TestClient(create_stub_app()) as client:
            yield ContractTarget(client=client, internal_token=TEST_INTERNAL_TOKEN, is_stub=True)
        return
    with httpx.Client(base_url=url, timeout=10) as client:
        yield ContractTarget(client=client, internal_token=token, is_stub=False)


@pytest.fixture
def platform_target(request: pytest.FixtureRequest) -> Iterator[ContractTarget]:
    """platform-service cần kiểm."""
    yield from _open_target(request, "--platform-url")


@pytest.fixture
def org_target(request: pytest.FixtureRequest) -> Iterator[ContractTarget]:
    """org-service cần kiểm."""
    yield from _open_target(request, "--org-url")


@pytest.fixture
def ticket_target(request: pytest.FixtureRequest) -> Iterator[ContractTarget]:
    """ticket-service cần kiểm."""
    yield from _open_target(request, "--ticket-url")


def user_headers(target: ContractTarget, token: str | None) -> dict[str, str]:
    """Tiêu đề của lời gọi nội bộ chuyển tiếp mã thông báo người dùng; `token=None` để thử thiếu mã thông báo."""
    headers = {"X-Internal-Token": target.internal_token}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def sign_token(claims: dict[str, Any], key: bytes | None = None) -> str:
    """Ký mã thông báo thử bằng khoá dùng chung (hoặc khoá truyền vào để thử chữ ký sai)."""
    issued_at = int(time.time())
    full_claims = {"iat": issued_at, "exp": issued_at + TOKEN_LIFETIME_SECONDS, **claims}
    return jwt.encode(full_claims, key or get_settings().jwt_key, algorithm="HS256")


def assert_envelope_error(response: httpx.Response, status_code: int, code: str) -> None:
    """Phản hồi lỗi đúng mã HTTP, đúng mã câu báo và đủ bốn khoá; `error.fields` là mảng."""
    assert response.status_code == status_code, response.text
    body = response.json()
    assert set(body) == {"success", "data", "meta", "error"}
    assert body["success"] is False
    assert body["error"]["code"] == code
    assert isinstance(body["error"]["fields"], list)
