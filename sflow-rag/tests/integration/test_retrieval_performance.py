"""Đo thời gian truy xuất khi kho của một doanh nghiệp có 20.000 đoạn: 100 câu hỏi ngẫu nhiên, phân vị 95 phải không quá
1 giây — cho người đọc mọi tài liệu (quét chỉ mục HNSW) lẫn người chỉ đọc được phần nhỏ (bộ lọc phạm vi hẹp).

Đoạn tổng hợp ghi thẳng bằng SQL với véc-tơ ngẫu nhiên — đo tầng truy xuất, không đo chất lượng.
"""

import logging
import random
import statistics
import time
from collections.abc import Iterator

import pytest

from sflow_rag.context import AppContext
from sflow_rag.retrieval.retriever import RetrievalSettings, Retriever
from tests.db_server import DbServer
from tests.knowledge_library import profile_of
from tests.support import stub_context

pytestmark = pytest.mark.slow

logger = logging.getLogger(__name__)

TENANT = "minhlong"
DOCUMENTS = 20
CHUNKS_PER_DOCUMENT = 1000
QUERIES = 100
P95_LIMIT_SECONDS = 1.0

SCOPES: list[tuple[str, int | None]] = [
    *[("ALL", None)] * 12,
    *[("DEPARTMENT", department) for department in (3, 4, 5, 6, 7)],
    *[("ROLE", role) for role in (4, 5, 4)],
]
"""Phạm vi của 20 tài liệu tổng hợp: 12 toàn công ty, 5 theo đơn vị, 3 theo vai trò — kèm khoá đơn vị / vai trò."""

WORDS = [
    "nghỉ",
    "phép",
    "năm",
    "lương",
    "thưởng",
    "công",
    "tác",
    "phí",
    "mua",
    "sắm",
    "định",
    "mức",
    "ca",
    "sản",
    "xuất",
    "an",
    "toàn",
    "kho",
    "vận",
    "tuyển",
    "dụng",
    "hợp",
    "đồng",
]
"""Từ để ghép câu hỏi ngẫu nhiên."""


def _seed_chunks(context: AppContext) -> None:
    version = context.current_index_version()
    with context.open_tenant_connection(TENANT) as connection:
        for index, (scope_type, target) in enumerate(SCOPES, start=1):
            dept_id = target if scope_type == "DEPARTMENT" else None
            role_id = target if scope_type == "ROLE" else None
            document_id = connection.execute(
                """INSERT INTO knowledge_documents (doc_name, scope_type, scope_dept_id, scope_role_id, status,
                                                   chunk_count, uploaded_by)
                   VALUES (%s, %s, %s, %s, 'INDEXED', %s, 1) RETURNING id""",
                (f"Tài liệu tổng hợp {index}", scope_type, dept_id, role_id, CHUNKS_PER_DOCUMENT),
            ).fetchone()
            assert document_id is not None
            file_id = connection.execute(
                """INSERT INTO knowledge_files (document_id, generation, file_name, file_url, file_type, file_size,
                                               status, index_version, chunk_count, uploaded_by)
                   VALUES (%s, 1, %s, %s, 'TXT', 1, 'INDEXED', %s, %s, 1) RETURNING id""",
                (document_id[0], f"tong-hop-{index}.txt", f"perf/{index}.txt", version, CHUNKS_PER_DOCUMENT),
            ).fetchone()
            assert file_id is not None
            connection.execute(
                "UPDATE knowledge_documents SET active_file_id = %s WHERE id = %s", (file_id[0], document_id[0])
            )
            # Truy vấn con tham chiếu g nên được tính lại cho từng dòng — mỗi đoạn một véc-tơ ngẫu nhiên riêng
            connection.execute(
                """INSERT INTO knowledge_chunks (file_id, seq, content, embedding, embedding_model)
                   SELECT %s, g, 'Đoạn tổng hợp ' || g || ' ' || md5(g::text),
                          (SELECT array_agg(random()::real) FROM generate_series(1, 768) WHERE g > 0)::vector, %s
                   FROM generate_series(1, %s) g""",
                (file_id[0], version, CHUNKS_PER_DOCUMENT),
            )
        connection.execute("ANALYZE knowledge_chunks")


@pytest.fixture(scope="module")
def context(db_server: DbServer) -> Iterator[AppContext]:
    """CSDL Minh Long dựng lại với 20.000 đoạn tổng hợp."""
    db_server.create_tenant(TENANT)
    app_context = stub_context()
    started = time.perf_counter()
    _seed_chunks(app_context)
    logger.info("Nạp %d đoạn mất %.1f giây", DOCUMENTS * CHUNKS_PER_DOCUMENT, time.perf_counter() - started)
    yield app_context
    app_context.close()


@pytest.mark.parametrize(("user_id", "who"), [(1, "quản trị đọc mọi tài liệu"), (5, "nhân viên Phòng Kế hoạch")])
def test_truy_xuat_20000_doan_phan_vi_95_khong_qua_1_giay(context: AppContext, user_id: int, who: str) -> None:
    """100 câu hỏi ngẫu nhiên (nhúng câu hỏi + một câu SQL lọc rồi xếp hạng): phân vị 95 ≤ 1 giây; lần nào cũng đủ 5
    đoạn."""
    with context.open_tenant_connection(TENANT) as connection:
        count = connection.execute("SELECT count(*) FROM knowledge_chunks").fetchone()
    assert count is not None
    assert count[0] == DOCUMENTS * CHUNKS_PER_DOCUMENT
    settings = RetrievalSettings(top_k=5, candidates=20, min_similarity=-1.0, hybrid=False)
    retriever = Retriever(context.embedder, context.current_index_version(), settings)
    profile = profile_of(TENANT, user_id)
    generator = random.Random(user_id)  # noqa: S311 — chỉ để chọn từ ghép câu hỏi, cần lặp lại được
    durations: list[float] = []
    for _ in range(QUERIES):
        question = " ".join(generator.sample(WORDS, 6))
        with context.open_tenant_connection(TENANT) as connection:
            started = time.perf_counter()
            result = retriever.retrieve(connection, profile, question)
            durations.append(time.perf_counter() - started)
        assert len(result.chunks) == settings.top_k
    p95 = statistics.quantiles(durations, n=20)[-1]
    logger.info("%s: trung vị %.1f ms, p95 %.1f ms", who, statistics.median(durations) * 1000, p95 * 1000)
    assert p95 <= P95_LIMIT_SECONDS
