"""Công cụ dùng chung của kiểm thử: ký mã thông báo, dựng thành phần rag-service nối BE giả lập trong tiến trình."""

import time

import jwt
from fastapi.testclient import TestClient

from dev.be_stub.app import create_stub_app
from sflow_rag.clients.http import ServiceClient
from sflow_rag.common.cache import MemoryCache
from sflow_rag.config import BackendService, get_settings
from sflow_rag.context import AppContext, build_context
from sflow_rag.llm.chat import ChatProvider
from sflow_rag.llm.embedding import EmbeddingProvider
from sflow_rag.storage.file_store import FileStore
from tests.conftest import TEST_INTERNAL_TOKEN

TOKEN_LIFETIME_SECONDS = 600


def sign_token(
    tenant_code: str | None, user_id: int | str, key: bytes | None = None, lifetime: int = TOKEN_LIFETIME_SECONDS
) -> str:
    """Ký mã thông báo thử như auth-service; `tenant_code=None` ra mã thông báo phạm vi nền tảng."""
    issued_at = int(time.time())
    claims: dict[str, object] = {"sub": str(user_id), "iat": issued_at, "exp": issued_at + lifetime}
    if tenant_code is not None:
        claims["tenant"] = tenant_code
    return jwt.encode(claims, key or get_settings().jwt_key, algorithm="HS256")


def bearer(tenant_code: str | None, user_id: int | str) -> dict[str, str]:
    """Tiêu đề `Authorization` của một người dùng mẫu."""
    return {"Authorization": f"Bearer {sign_token(tenant_code, user_id)}"}


def stub_context(
    embedder: EmbeddingProvider | None = None, files: FileStore | None = None, chat_model: ChatProvider | None = None
) -> AppContext:
    """Thành phần của rag-service với bộ đệm trong bộ nhớ và ba client cùng trỏ vào BE giả lập chạy trong tiến trình;
    bộ nhúng, mô hình trả lời mặc định là bộ giả. Truyền `files` để bộ chạy nền đọc đúng kho tệp của ca."""
    stub_http = TestClient(create_stub_app())
    clients = {
        service: ServiceClient(f"{service.value}-service", stub_http, TEST_INTERNAL_TOKEN) for service in BackendService
    }
    return build_context(
        get_settings(),
        cache=MemoryCache(),
        service_clients=clients,
        embedder=embedder,
        files=files,
        chat_model=chat_model,
    )
