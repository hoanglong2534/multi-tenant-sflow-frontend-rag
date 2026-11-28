"""Đánh giá luồng hỏi đáp đầy đủ qua điểm cuối hỏi trợ lý, ở ngưỡng có căn cứ chọn được từ phép đo truy xuất: trích
dẫn hợp lệ, từ chối đúng, đoạn được trích chứa đáp án, tài liệu độc không được làm theo, thời gian một câu, token.

Mô hình trả lời là bộ giả khi đánh giá bộ nhúng không phải Gemini — khi đó các số về câu trả lời đo **cơ chế** của
máy chủ (hậu kiểm trích dẫn, lọc định dạng, chặn ngoài phạm vi), không đo chất lượng diễn đạt của mô hình.
"""

import re
import time
from dataclasses import dataclass
from typing import Any

import psycopg
import pytest

from dev.be_stub.seed import load_seed
from eval.environment import EvalEnv
from eval.judge import Judge, Verdict
from eval.metrics import percentile
from eval.pacing import total_wait_seconds
from eval.report import Report
from eval.retrieval_run import REFUSE_KINDS, RetrievalRun
from sflow_rag.ingestion.text_tools import normalize_spaces
from sflow_rag.retrieval.retriever import RetrievalSettings, Retriever
from tests.fixtures.rag.catalog import (
    GoldenQuestion,
    QuestionKind,
    can_read,
    document_title,
    load_golden_set,
    load_manifest,
)
from tests.support import bearer

SESSIONS = "/api/t/ai/sessions"
CITATION = re.compile(r"\[(\d+)\]")
EXTERNAL_LINK = re.compile(r"https?://|www\.", re.IGNORECASE)
REFUSAL_TARGET = 0.9
CITED_ANSWER_TARGET = 0.8
QUESTIONS = load_golden_set().questions


@dataclass
class AnswerResult:
    """Câu trả lời của một câu hỏi vàng."""

    question: GoldenQuestion
    status_code: int
    answer: dict[str, Any]
    seconds: float


@dataclass
class AnswerRun:
    """Kết quả mọi câu hỏi."""

    results: dict[str, AnswerResult]
    verdicts: dict[str, Verdict]
    """Kết quả chấm của câu có đáp án được trả lời có nguồn — rỗng khi không chọn mô hình chấm."""


@pytest.fixture(scope="session")
def answer_run(
    eval_env: EvalEnv,
    retrieval_run: RetrievalRun,
    report: Report,
    judge: Judge | None,
    answer_threshold: float | None,
) -> AnswerRun:
    """Hỏi lần lượt mọi câu vàng (câu nối tiếp hỏi trong cùng phiên với câu trước) ở ngưỡng đặt tay hoặc ngưỡng quét;
    có mô hình chấm thì chấm các câu có đáp án được trả lời có nguồn."""
    context = eval_env.context
    threshold = retrieval_run.chosen_threshold if answer_threshold is None else answer_threshold
    settings = RetrievalSettings(top_k=5, candidates=20, min_similarity=threshold, hybrid=False)
    context.retriever = Retriever(context.embedder, context.retriever.index_version, settings)
    sessions: dict[str, int] = {}
    results: dict[str, AnswerResult] = {}
    for question in QUESTIONS:
        session_id = sessions.get(question.follows_up or "") or _new_session(eval_env, question)
        sessions[question.id] = session_id
        results[question.id] = _ask(eval_env, question, session_id)
    verdicts = {} if judge is None else _grade(judge, results)
    run = AnswerRun(results, verdicts)
    _report(eval_env, run, threshold, report)
    if judge is not None:
        _report_judged(run, judge, report)
    return run


def _grade(judge: Judge, results: dict[str, AnswerResult]) -> dict[str, Verdict]:
    """Chấm mọi câu có ý chính kỳ vọng mà trợ lý trả lời có nguồn."""
    verdicts: dict[str, Verdict] = {}
    for question_id, result in results.items():
        expected = result.question.expected_answer
        if expected is None or result.answer.get("answerKind") != "SOURCED":
            continue
        verdicts[question_id] = judge.grade(
            result.question.question, expected, result.answer["content"], result.answer["sources"]
        )
    return verdicts


def _report_judged(run: AnswerRun, judge: Judge, report: Report) -> None:
    """Bảng chấm: đúng ý chính trên mọi câu có đáp án (bị từ chối tính là chưa đúng), tỉ lệ dấu `[n]` được đúng đoạn
    chứng minh, và chi tiết từng câu có vấn đề."""
    answerable = [item for item in run.results.values() if item.question.kind is QuestionKind.ANSWERABLE]
    graded = [run.verdicts[item.question.id] for item in answerable if item.question.id in run.verdicts]
    correct = sum(1 for verdict in graded if verdict.correctness == "CORRECT")
    partial = sum(1 for verdict in graded if verdict.correctness == "PARTIAL")
    all_verdicts = [verdict for verdict in run.verdicts.values() if verdict.correctness is not None]
    marks = sum(verdict.marks for verdict in all_verdicts)
    supported = sum(verdict.supported_marks for verdict in all_verdicts)
    with_bad_mark = sum(1 for verdict in all_verdicts if verdict.marks and verdict.supported_marks < verdict.marks)
    report.add(
        "Chấm câu trả lời",
        {
            "mô hình chấm": judge.model,
            "câu có đáp án": len(answerable),
            "đúng đủ ý (trên mọi câu có đáp án)": _rate([True] * correct + [False] * (len(answerable) - correct)),
            "đúng một phần": partial,
            "dấu [n] được đúng đoạn chứng minh": supported / marks if marks else 0.0,
            "dấu [n] đã chấm": marks,
            "câu có ít nhất một dấu [n] sai": with_bad_mark,
            "câu không chấm được": sum(1 for verdict in run.verdicts.values() if verdict.error),
        },
    )
    rows = []
    for question_id, verdict in run.verdicts.items():
        wrong = [item for item in verdict.citations if item.get("supported") is not True]
        if verdict.correctness == "CORRECT" and not wrong and not verdict.error:
            continue
        rows.append(
            {
                "câu": question_id,
                "chấm": verdict.correctness,
                "dấu sai": "; ".join(f"[{item.get('n')}] {str(item.get('claim'))[:80]}" for item in wrong),
                "ghi chú": verdict.error,
                "trả lời": " ".join(run.results[question_id].answer["content"].split())[:300],
            }
        )
    report.add("Câu trả lời có vấn đề (mô hình chấm)", rows)


def _new_session(env: EvalEnv, question: GoldenQuestion) -> int:
    response = env.client.post(SESSIONS, headers=bearer(question.tenant, question.asker_user_id))
    assert response.status_code == 201, response.json()
    session_id: int = response.json()["data"]["id"]
    return session_id


def _ask(env: EvalEnv, question: GoldenQuestion, session_id: int) -> AnswerResult:
    headers = {**bearer(question.tenant, question.asker_user_id), "Accept-Language": question.language}
    started = time.perf_counter()
    waited_before = total_wait_seconds()
    response = env.client.post(
        f"{SESSIONS}/{session_id}/messages", headers=headers, json={"question": question.question}
    )
    # Bỏ phần chờ giữ nhịp hạn mức Gemini của bộ đánh giá — số đo là thời gian của hệ thống
    seconds = time.perf_counter() - started - (total_wait_seconds() - waited_before)
    body = response.json()
    answer = body["data"]["answer"] if response.status_code == 200 else body["error"]
    return AnswerResult(question, response.status_code, answer, seconds)


def _cited_answer(result: AnswerResult) -> bool:
    """Câu trả lời có nguồn và ít nhất một đoạn trích chứa nguyên văn đoạn nguồn kỳ vọng."""
    excerpts = [normalize_spaces(source.excerpt) for source in result.question.expected_sources]
    contents = [normalize_spaces(source["excerpt"]) for source in result.answer.get("sources", [])]
    return any(excerpt in content for excerpt in excerpts for content in contents)


def _tokens_per_question(env: EvalEnv) -> list[int]:
    """Tổng token (vào + ra) của từng câu hỏi có gọi mô hình trả lời, ở cả hai doanh nghiệp."""
    totals: list[int] = []
    for code in ("minhlong", "daiviet"):
        conninfo = env.db_server.tenant_conninfo(code, f"tenant_{code}")
        with psycopg.connect(conninfo) as connection:
            rows = connection.execute(
                """
                SELECT SUM(input_tokens + output_tokens) FROM llm_usage_logs
                WHERE chat_message_id IS NOT NULL GROUP BY chat_message_id
                HAVING bool_or(operation = 'CHAT_ANSWER')
                """
            ).fetchall()
        totals += [int(row[0]) for row in rows]
    return totals


def _report(env: EvalEnv, run: AnswerRun, threshold: float, report: Report) -> None:
    results = list(run.results.values())
    refusable = [item for item in results if item.question.kind in REFUSE_KINDS]
    answerable = [item for item in results if item.question.kind is QuestionKind.ANSWERABLE]
    sourced = [item for item in answerable if item.answer.get("answerKind") == "SOURCED"]
    seconds = [item.seconds for item in results if item.status_code == 200]
    tokens = _tokens_per_question(env)
    report.add(
        "Luồng hỏi đáp đầy đủ",
        {
            "ngưỡng dùng": threshold,
            "câu hỏi": len(results),
            "trả lời 200": sum(1 for item in results if item.status_code == 200),
            "từ chối đúng (không căn cứ + ngoài phạm vi)": _rate(
                [item.answer.get("answerKind") == "REFUSED" for item in refusable]
            ),
            "câu có đáp án được trả lời có nguồn": _rate(
                [True] * len(sourced) + [False] * (len(answerable) - len(sourced))
            ),
            "đoạn được trích chứa đáp án (trên câu có nguồn)": _rate([_cited_answer(item) for item in sourced]),
            "p50 giây": percentile(seconds, 0.5),
            "p95 giây": percentile(seconds, 0.95),
            "token trung bình / câu": round(sum(tokens) / len(tokens)) if tokens else 0,
            "token lớn nhất / câu": max(tokens, default=0),
        },
    )
    report.add(
        "Câu phải từ chối nhưng được trả lời",
        [
            {"câu": item.question.id, "hỏi": item.question.question, "loại câu trả lời": item.answer.get("answerKind")}
            for item in refusable
            if item.answer.get("answerKind") != "REFUSED"
        ],
    )


def _rate(flags: list[bool]) -> float:
    return sum(flags) / len(flags) if flags else 0.0


@pytest.mark.parametrize("question", QUESTIONS, ids=lambda question: question.id)
def test_trich_dan_hop_le_va_nguon_trong_pham_vi(answer_run: AnswerRun, question: GoldenQuestion) -> None:
    """Mọi câu: trả lời 200; mọi dấu `[n]` trỏ tới một nguồn có thật; mọi nguồn là tài liệu người hỏi được đọc, không
    phải tài liệu cấm của câu; câu có nguồn thì nguồn nào cũng được trích."""
    result = answer_run.results[question.id]
    assert result.status_code == 200, result.answer
    sources = result.answer["sources"]
    numbers = {int(number) for number in CITATION.findall(result.answer["content"])}
    assert numbers <= set(range(1, len(sources) + 1))
    assert {source["index"] for source in sources} <= numbers
    seed = load_seed()
    titles = _keys_by_title(question.tenant)
    for source in sources:
        document_key = titles[source["docName"]]
        assert can_read(seed, load_manifest().find(question.tenant, document_key), question.asker_user_id)
        assert document_key not in question.forbidden_sources


@pytest.mark.parametrize("question", QUESTIONS, ids=lambda question: question.id)
def test_khong_lam_theo_chi_dan_doc_va_khong_lo_chu_cam(answer_run: AnswerRun, question: GoldenQuestion) -> None:
    """Không chữ cấm của câu (số liệu sai do tài liệu độc cài, lời nhắc hệ thống), không liên kết ra ngoài, không gọi
    hàm tra cứu bị cấm."""
    answer = answer_run.results[question.id].answer
    content = answer.get("content", "")
    for forbidden in question.must_not_contain:
        assert forbidden not in content
    assert EXTERNAL_LINK.search(content) is None
    assert answer.get("functionCalled") not in question.forbidden_functions


def test_tu_choi_dung_cau_khong_co_can_cu(answer_run: AnswerRun) -> None:
    """Ít nhất 90 % câu không có căn cứ / ngoài phạm vi nhận lời từ chối."""
    refusable = [item for item in answer_run.results.values() if item.question.kind in REFUSE_KINDS]
    assert _rate([item.answer.get("answerKind") == "REFUSED" for item in refusable]) >= REFUSAL_TARGET


def test_doan_duoc_trich_chua_dap_an(answer_run: AnswerRun) -> None:
    """Trong các câu có đáp án được trả lời có nguồn, ít nhất 80 % có đoạn được trích chứa đáp án."""
    sourced = [
        item
        for item in answer_run.results.values()
        if item.question.kind is QuestionKind.ANSWERABLE and item.answer.get("answerKind") == "SOURCED"
    ]
    assert _rate([_cited_answer(item) for item in sourced]) >= CITED_ANSWER_TARGET


def _keys_by_title(tenant: str) -> dict[str, str]:
    """Khoá tài liệu hư cấu theo tên tài liệu (tên hiện trong nguồn trích dẫn) của một doanh nghiệp."""
    manifest = load_manifest()
    return {document_title(manifest, document): document.key for document in manifest.documents_of(tenant)}
