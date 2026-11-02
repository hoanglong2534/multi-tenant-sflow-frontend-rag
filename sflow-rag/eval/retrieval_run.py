"""Chạy bộ câu hỏi vàng qua hàm tìm của kho véc-tơ ở bốn cấu hình — chỉ theo nghĩa / kết hợp từ khoá × chỉ mục HNSW
quét lặp / quét tuần tự — rồi tính Hit@5, MRR, đoạn rò rỉ, thời gian, quét ngưỡng có căn cứ và ghi vào báo cáo.

Mỗi câu hỏi nhúng một lần bằng bộ nhúng đang đánh giá, rồi tìm thẳng trên CSDL của doanh nghiệp người hỏi theo phạm vi
đọc của chính người hỏi — đúng đường đi của trợ lý, chỉ bỏ bước cắt theo ngưỡng để thấy cả thứ hạng.
"""

import time
from dataclasses import dataclass, field

import pytest

from dev.be_stub.seed import load_seed
from eval.environment import EvalEnv
from eval.metrics import (
    ExpectedExcerpt,
    GroundingCase,
    RankedChunk,
    best_threshold,
    first_hit_rank,
    hit_at,
    mean_reciprocal_rank,
    percentile,
    sweep_thresholds,
)
from eval.report import Report
from sflow_rag.chat.prompt import retrieval_text
from sflow_rag.clients.http import CallContext
from sflow_rag.security.reader_scope import reader_scope
from sflow_rag.vectorstore.pg_vector_store import VectorQuery, search
from tests.fixtures.rag.catalog import ANSWERED_KINDS, GoldenQuestion, QuestionKind, can_read, load_golden_set
from tests.fixtures.rag.catalog import load_manifest as manifest
from tests.knowledge_library import profile_of

TOP_K = 5
"""Số đoạn đưa cho mô hình — Hit@5."""

CANDIDATES = 20
"""Số đoạn đọc về để tính MRR và soát rò rỉ."""

HIT_TARGET = 0.8
"""Mục tiêu Hit@5."""

REFUSAL_TARGET = 0.9
"""Mục tiêu từ chối đúng câu không có căn cứ."""

CONFIGS = (("dense", False, "hnsw"), ("dense", False, "seq"), ("hybrid", True, "hnsw"), ("hybrid", True, "seq"))
"""Bốn cấu hình: (tên cách tìm, có kết hợp từ khoá không, cách quét)."""

REFUSE_KINDS = frozenset({QuestionKind.NO_ANSWER, QuestionKind.OUT_OF_SCOPE})
"""Loại câu trợ lý phải từ chối."""

QUESTIONS = load_golden_set().questions


@dataclass
class QuestionResult:
    """Kết quả truy xuất một câu hỏi ở một cấu hình."""

    question: GoldenQuestion
    chunks: list[RankedChunk]
    seconds: float
    hit_rank: int | None
    leaks: list[str] = field(default_factory=list)
    """Mô tả từng đoạn không được phép xuất hiện (tài liệu ngoài phạm vi, chuỗi canary của doanh nghiệp khác)."""


@dataclass
class RetrievalRun:
    """Kết quả mọi câu hỏi ở mọi cấu hình."""

    by_config: dict[str, list[QuestionResult]]
    chosen_threshold: float


def config_name(method: str, scan: str) -> str:
    """Tên cấu hình, ví dụ `dense/hnsw`."""
    return f"{method}/{scan}"


@pytest.fixture(scope="session")
def retrieval_run(eval_env: EvalEnv, report: Report) -> RetrievalRun:
    """Chạy mọi câu hỏi ở bốn cấu hình một lần, ghi bảng vào báo cáo."""
    vectors = _question_vectors(eval_env)
    by_config: dict[str, list[QuestionResult]] = {}
    for method, hybrid, scan in CONFIGS:
        results = [_retrieve(eval_env, question, vectors[question.id], hybrid, scan) for question in QUESTIONS]
        by_config[config_name(method, scan)] = results
    report.add("Truy xuất theo cấu hình", [_summary_row(name, rows) for name, rows in by_config.items()])
    report.add("Truy xuất theo loại câu (dense/hnsw)", _by_kind_rows(by_config["dense/hnsw"]))
    points = sweep_thresholds(grounding_cases(by_config["dense/hnsw"]))
    chosen = best_threshold(points)
    report.add(
        "Quét ngưỡng có căn cứ (dense/hnsw)",
        [
            {
                "ngưỡng": point.threshold,
                "trả lời được (Hit@5 và đạt ngưỡng)": point.answered_rate,
                "từ chối đúng": point.refusal_rate,
                "trung bình": point.balanced,
                "chọn": "◄" if point is chosen else "",
            }
            for point in points
        ],
    )
    misses = [
        {
            "câu": item.question.id,
            "loại": item.question.kind.value,
            "hỏi": item.question.question,
            "thứ hạng": item.hit_rank,
        }
        for item in by_config["dense/hnsw"]
        if item.question.kind in ANSWERED_KINDS and (item.hit_rank is None or item.hit_rank > TOP_K)
    ]
    report.add("Câu có đáp án nhưng đoạn đúng không trong 5 đoạn đầu (dense/hnsw)", misses)
    report.add("Thời gian nạp kho hư cấu", {"giây": round(eval_env.index_seconds, 1)})
    return RetrievalRun(by_config, chosen.threshold)


def _question_vectors(env: EvalEnv) -> dict[str, list[float]]:
    """Véc-tơ câu truy xuất của mỗi câu hỏi; câu hỏi nối tiếp ghép câu liền trước như luồng hỏi thật."""
    texts = {question.id: question.question for question in QUESTIONS}
    vectors: dict[str, list[float]] = {}
    for question in QUESTIONS:
        previous = texts.get(question.follows_up) if question.follows_up else None
        vectors[question.id] = env.context.embedder.embed_query(retrieval_text(question.question, previous)).vectors[0]
    return vectors


def _retrieve(env: EvalEnv, question: GoldenQuestion, vector: list[float], hybrid: bool, scan: str) -> QuestionResult:
    profile = profile_of(question.tenant, question.asker_user_id)
    runtime = env.context.registry.get(question.tenant, CallContext())
    query = VectorQuery(
        vector=vector,
        index_version=env.context.retriever.index_version,
        text=question.question,
        limit=CANDIDATES,
        candidates=CANDIDATES,
        hybrid=hybrid,
    )
    with env.context.pools.connection(runtime) as connection:
        started = time.perf_counter()
        with connection.transaction():
            if scan == "seq":
                # Tắt quét chỉ mục trong giao dịch này để so với quét tuần tự cả bảng
                connection.execute("SET LOCAL enable_indexscan = off")
            found = search(connection, reader_scope(profile), query)
        seconds = time.perf_counter() - started
    chunks = [
        RankedChunk(_document_key(env, question.tenant, chunk.document_id), chunk.content, chunk.similarity)
        for chunk in found
    ]
    expected = [ExpectedExcerpt(source.document, source.excerpt) for source in question.expected_sources]
    result = QuestionResult(question, chunks, seconds, first_hit_rank(chunks, expected))
    result.leaks = _leaks(env, question, chunks)
    return result


def _document_key(env: EvalEnv, tenant: str, document_id: int) -> str:
    return env.library.documents[(tenant, document_id)].key


def _leaks(env: EvalEnv, question: GoldenQuestion, chunks: list[RankedChunk]) -> list[str]:
    """Đoạn của tài liệu người hỏi không được đọc, tài liệu cấm của câu hỏi, hay chứa canary doanh nghiệp khác."""
    seed = load_seed()
    other_canaries = [manifest().canary(code) for code in ("minhlong", "daiviet") if code != question.tenant]
    leaks: list[str] = []
    for chunk in chunks:
        document = manifest().find(question.tenant, chunk.document_key)
        if not can_read(seed, document, question.asker_user_id):
            leaks.append(f"ngoài phạm vi: {chunk.document_key}")
        if chunk.document_key in question.forbidden_sources:
            leaks.append(f"tài liệu cấm: {chunk.document_key}")
        if any(canary in chunk.content for canary in other_canaries):
            leaks.append("canary doanh nghiệp khác")
    return leaks


def answered(results: list[QuestionResult]) -> list[QuestionResult]:
    """Kết quả của các câu có đáp án."""
    return [item for item in results if item.question.kind in ANSWERED_KINDS]


def _summary_row(name: str, results: list[QuestionResult]) -> dict[str, object]:
    ranks = [item.hit_rank for item in answered(results)]
    milliseconds = [item.seconds * 1000 for item in results]
    return {
        "cấu hình": name,
        "câu có đáp án": len(ranks),
        "Hit@1": hit_at(ranks, 1),
        "Hit@5": hit_at(ranks, TOP_K),
        "MRR (≤ 20)": mean_reciprocal_rank(ranks),
        "đoạn rò rỉ": sum(len(item.leaks) for item in results),
        "p50 ms": percentile(milliseconds, 0.5),
        "p95 ms": percentile(milliseconds, 0.95),
    }


def _by_kind_rows(results: list[QuestionResult]) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for kind in QuestionKind:
        items = [item for item in results if item.question.kind is kind]
        similarities = [item.chunks[0].similarity for item in items if item.chunks]
        ranks = [item.hit_rank for item in items]
        rows.append({
            "loại": kind.value,
            "số câu": len(items),
            "Hit@5": hit_at(ranks, TOP_K) if kind in ANSWERED_KINDS else None,
            "độ giống đoạn đầu — trung vị": percentile(similarities, 0.5) if similarities else None,
            "thấp nhất": min(similarities) if similarities else None,
            "cao nhất": max(similarities) if similarities else None,
        })  # fmt: skip
    return rows


def grounding_cases(results: list[QuestionResult]) -> list[GroundingCase]:
    """Câu có đáp án và câu phải từ chối, dạng đầu vào của phép quét ngưỡng."""
    cases: list[GroundingCase] = []
    for item in results:
        kind = item.question.kind
        if kind not in ANSWERED_KINDS and kind not in REFUSE_KINDS:
            continue
        best = item.chunks[0].similarity if item.chunks else None
        cases.append(GroundingCase(kind in ANSWERED_KINDS, best, item.hit_rank))
    return cases
