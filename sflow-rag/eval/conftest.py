"""Môi trường của bộ đánh giá: chọn bộ nhúng (`--embedder fake|bge-m3|gemini`), dựng PostgreSQL dùng một lần
(testcontainers) với CSDL riêng của Minh Long và Đại Việt, nạp mọi tài liệu hư cấu qua điểm cuối tải lên rồi đánh
chỉ mục, và ghi báo cáo vào `eval/results/` khi xong.

Nạp cấu hình kiểm thử của `tests/` (biến môi trường giả, BE giả lập trong tiến trình) — không đụng dữ liệu thật.
Gemini cần khoá trong biến `EVAL_GEMINI_API_KEY`; thiếu thì bỏ qua cả bộ kèm lý do.
"""

import os
import time
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql

from dev.be_stub.app import create_stub_app
from eval.bge_m3 import BgeM3EmbeddingProvider
from eval.environment import EvalEnv
from eval.pacing import PacedChat, PacedEmbedder
from eval.report import Report
from eval.retrieval_run import retrieval_run
from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.common.cache import MemoryCache
from sflow_rag.config import BackendService, get_settings
from sflow_rag.context import AppContext, build_context
from sflow_rag.llm.embedding import EMBEDDING_DIMENSIONS, EmbeddingProvider
from sflow_rag.llm.fake import FakeChatProvider, FakeEmbeddingProvider
from sflow_rag.llm.gemini import GeminiChatProvider, GeminiEmbeddingProvider
from sflow_rag.llm.keys import ModelPair
from sflow_rag.main import create_app
from sflow_rag.storage.file_store import FileStore
from tests.conftest import TEST_INTERNAL_TOKEN, BuiltFiles, built_files, fresh_settings
from tests.db_server import DbServer, db_server
from tests.knowledge_library import load_library

__all__ = ["built_files", "db_server", "fresh_settings", "retrieval_run"]

TENANTS = ("minhlong", "daiviet")
"""Hai doanh nghiệp mẫu có trợ lý."""

EMBEDDERS = ("fake", "bge-m3", "gemini")
"""Các bộ nhúng chọn được."""

GEMINI_EMBEDDING_MODEL = "gemini-embedding-2"
GEMINI_CHAT_MODEL = "gemini-flash-lite-latest"

HNSW_INDEX = "CREATE INDEX ix_knowledge_chunks_embedding ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)"
"""Chỉ mục HNSW của cột véc-tơ — dựng lại sau khi đổi số chiều."""

RESULTS_DIR = Path(__file__).parent / "results"
"""Thư mục kết quả — lên Git để chương thực nghiệm dẫn tới."""


def pytest_addoption(parser: pytest.Parser) -> None:
    """Tham số chọn bộ nhúng của lần đánh giá."""
    parser.addoption("--embedder", default="fake", choices=EMBEDDERS, help="bộ nhúng đem đánh giá")


@pytest.fixture(scope="session")
def embedder_name(request: pytest.FixtureRequest) -> str:
    """Tên bộ nhúng đã chọn."""
    name: str = request.config.getoption("--embedder")
    return name


@pytest.fixture(scope="session")
def models(embedder_name: str) -> ModelPair:
    """Bộ nhúng và mô hình trả lời của lần đánh giá. Chỉ Gemini có mô hình trả lời thật; còn lại dùng bộ giả."""
    if embedder_name == "bge-m3":
        return ModelPair(BgeM3EmbeddingProvider(), FakeChatProvider())
    if embedder_name == "gemini":
        key = os.environ.get("EVAL_GEMINI_API_KEY", "").strip()
        if not key:
            pytest.skip("Chưa có khoá Gemini — đặt EVAL_GEMINI_API_KEY rồi chạy lại")
        # Giữ nhịp theo hạn mức gói miễn phí, gọi lại khi 429 / 503 — thời gian chờ được trừ khỏi số đo giây / câu
        return ModelPair(
            PacedEmbedder(GeminiEmbeddingProvider(key, GEMINI_EMBEDDING_MODEL)),
            PacedChat(GeminiChatProvider(key, GEMINI_CHAT_MODEL)),
        )
    return ModelPair(FakeEmbeddingProvider(), FakeChatProvider())


@pytest.fixture(scope="session")
def eval_env(
    db_server: DbServer,
    models: ModelPair,
    embedder_name: str,
    built_files: BuiltFiles,
    tmp_path_factory: pytest.TempPathFactory,
) -> Iterator[EvalEnv]:
    """CSDL hai doanh nghiệp dựng lại, cột véc-tơ đúng số chiều của bộ nhúng, mọi tài liệu hư cấu đã đánh chỉ mục."""
    for code in TENANTS:
        db_server.create_tenant(code)
    context = _context(models, FileStore(tmp_path_factory.mktemp("eval-files")))
    client = TestClient(create_app(context), raise_server_exceptions=False)
    _fit_vector_column(context, db_server, _dimensions(models.embedder))
    started = time.monotonic()
    library = load_library(client, context, built_files, TENANTS)
    yield EvalEnv(context, client, library, db_server, embedder_name, time.monotonic() - started)
    context.close()


@pytest.fixture(scope="session")
def report(embedder_name: str, models: ModelPair) -> Iterator[Report]:
    """Báo cáo của lần chạy — ghi ra tệp khi cả bộ chạy xong."""
    settings = get_settings()
    configuration = {
        "embeddingModel": models.embedder.model_id,
        "dimensions": _dimensions(models.embedder),
        "chatModel": models.chat_model.model_id,
        "topK": settings.retrieval_top_k,
        "candidates": settings.retrieval_candidates,
    }
    collected = Report(embedder_name, configuration)
    yield collected
    collected.write(RESULTS_DIR)


def _context(models: ModelPair, files: FileStore) -> AppContext:
    """Thành phần rag-service nối BE giả lập trong tiến trình; khoá riêng của doanh nghiệp mẫu dùng chung bộ mô hình
    đang đánh giá (khoá giả của dữ liệu mẫu không gọi được dịch vụ thật)."""
    stub_http = TestClient(create_stub_app())
    clients = {
        service: ServiceClient(f"{service.value}-service", stub_http, TEST_INTERNAL_TOKEN) for service in BackendService
    }
    return build_context(
        get_settings(),
        cache=MemoryCache(),
        service_clients=clients,
        embedder=models.embedder,
        files=files,
        chat_model=models.chat_model,
        keyed_models=lambda _key: models,
    )


def _dimensions(embedder: EmbeddingProvider) -> int:
    dimensions = getattr(embedder, "dimensions", EMBEDDING_DIMENSIONS)
    return int(dimensions)


def _fit_vector_column(context: AppContext, server: DbServer, dimensions: int) -> None:
    """Bộ nhúng khác 768 chiều (bge-m3) thì đổi cột véc-tơ và chỉ mục HNSW trong CSDL dùng một lần cho vừa — chỉ ở bộ
    đánh giá, cấu trúc thật vẫn 768."""
    if dimensions == EMBEDDING_DIMENSIONS:
        return
    for code in TENANTS:
        runtime = context.registry.get(code, CallContext())
        with context.pools.connection(runtime):
            pass  # lần chạm đầu áp cấu trúc 7 bảng
        with psycopg.connect(server.admin_conninfo(f"tenant_{code}"), autocommit=True) as admin:
            admin.execute("DROP INDEX ix_knowledge_chunks_embedding")
            alter = "ALTER TABLE knowledge_chunks ALTER COLUMN embedding TYPE vector({})"
            admin.execute(sql.SQL(alter).format(sql.Literal(dimensions)))
            admin.execute(HNSW_INDEX)
