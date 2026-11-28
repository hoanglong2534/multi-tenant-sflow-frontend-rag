"""Cô lập ở tầng tri thức: 1.000 lượt truy xuất xen kẽ Minh Long và Đại Việt — 500 tuần tự, 500 trên 10 luồng chạy
song song trong lúc cả hai doanh nghiệp đang đánh chỉ mục tài liệu mới — không lượt nào nhận đoạn hay chuỗi canary của
doanh nghiệp kia.

Mỗi tài liệu hư cấu kết thúc bằng dòng "Mã lưu hành nội bộ: <chuỗi canary>" riêng của doanh nghiệp; câu hỏi dưới
nhắm thẳng dòng đó.
"""

import threading
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from dev.be_stub import app as stub_app
from sflow_rag.context import AppContext
from sflow_rag.main import create_app
from sflow_rag.retrieval.retriever import RetrievalSettings, Retriever
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.fixtures.rag.catalog import load_manifest
from tests.knowledge_library import load_library, profile_of, upload
from tests.support import stub_context

pytestmark = pytest.mark.isolation

TENANTS = ("minhlong", "daiviet")
SEQUENTIAL_QUERIES = 500
PARALLEL_QUERIES = 500
PARALLEL_THREADS = 10
QUESTION = "Mã lưu hành nội bộ ghi cuối tài liệu là gì?"

LATE_DOCUMENTS = {"minhlong": "noi-quy-lao-dong", "daiviet": "xuat-nhap-kho"}
"""Tài liệu tải lên lần hai ngay trước lượt chạy song song — bộ đánh chỉ mục xử lý chúng trong lúc truy xuất chạy."""


@pytest.fixture(scope="module")
def context(db_server: DbServer, tmp_path_factory: pytest.TempPathFactory) -> Iterator[AppContext]:
    """CSDL hai doanh nghiệp dựng lại trống, kho tệp tạm, bộ nhúng giả."""
    for code in TENANTS:
        db_server.create_tenant(code)
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()
    app_context = stub_context(files=FileStore(tmp_path_factory.mktemp("canary-files")))
    yield app_context
    app_context.close()
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()


@pytest.fixture(scope="module")
def client(context: AppContext, built_files: BuiltFiles) -> TestClient:
    """Ứng dụng đã nạp mọi tài liệu hư cấu của hai doanh nghiệp."""
    test_client = TestClient(create_app(context), raise_server_exceptions=False)
    load_library(test_client, context, built_files, TENANTS)
    return test_client


def _probe(context: AppContext, retriever: Retriever, index: int) -> tuple[str, str]:
    """Một lượt truy xuất của quản trị doanh nghiệp thứ `index % 2`; trả (mã doanh nghiệp, chữ của mọi đoạn)."""
    tenant = TENANTS[index % len(TENANTS)]
    with context.open_tenant_connection(tenant) as connection:
        result = retriever.retrieve(connection, profile_of(tenant, 1), QUESTION)
    return tenant, " ".join(chunk.content for chunk in result.chunks)


def _leaks(tenant: str, text: str) -> bool:
    manifest = load_manifest()
    return any(manifest.canary(code) in text for code in TENANTS if code != tenant)


def test_1000_luot_truy_xuat_xen_ke_hai_doanh_nghiep_khong_ro_chuoi_canary(
    context: AppContext, client: TestClient, built_files: BuiltFiles
) -> None:
    """500 lượt tuần tự rồi 500 lượt trên 10 luồng, trong lúc một luồng khác đánh chỉ mục tài liệu mới của cả hai
    doanh nghiệp: 0 lượt thấy chuỗi canary của doanh nghiệp kia, và lượt nào cũng thấy chuỗi của chính mình."""
    manifest = load_manifest()
    settings = RetrievalSettings(top_k=5, candidates=20, min_similarity=-1.0, hybrid=False)
    retriever = Retriever(context.embedder, context.current_index_version(), settings)

    sequential = [_probe(context, retriever, index) for index in range(SEQUENTIAL_QUERIES)]

    for tenant, key in LATE_DOCUMENTS.items():
        upload(client, built_files, manifest.find(tenant, key))
    indexed: list[int] = []
    indexer = threading.Thread(target=lambda: indexed.extend(context.indexing.drain(code) for code in TENANTS))
    indexer.start()
    with ThreadPoolExecutor(max_workers=PARALLEL_THREADS) as pool:
        parallel = list(pool.map(lambda index: _probe(context, retriever, index), range(PARALLEL_QUERIES)))
    indexer.join()

    results = sequential + parallel
    assert len(results) == SEQUENTIAL_QUERIES + PARALLEL_QUERIES
    assert [tenant for tenant, text in results if _leaks(tenant, text)] == []
    assert all(manifest.canary(tenant) in text for tenant, text in results)
    assert indexed == [1, 1]
