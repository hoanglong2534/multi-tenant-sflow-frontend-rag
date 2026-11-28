"""Thăm dò Gemini bằng khoá thật để chốt cấu hình trợ lý: thông tin mô hình, token báo về (kể cả token suy nghĩ), hạn
mức theo phút của mô hình trả lời, và nhúng theo lô tính một lượt hay mỗi đoạn một lượt.

Chạy trong sflow-rag/:  uv run python -m eval.probes.gemini_probes [models|tokens|chat-rpm|embed-batch|all]
Khoá đọc từ `EVAL_GEMINI_API_KEY`, không có thì từ `GEMINI_API_KEY` của `.env`. Kết quả ghi vào
`eval/results/gemini-probes.json` và `.md`. Hai phép đo hạn mức cố ý gọi tới khi bị chặn — tốn vài chục tới khoảng 200
lượt của hạn mức ngày, nên chạy một lần rồi đọc kết quả, không chạy lặp.
"""

import json
import os
import sys
import time
from collections.abc import Callable
from pathlib import Path

from google import genai
from google.genai import errors, types

from eval.report import Report, Row
from sflow_rag.config import get_settings

EMBEDDING_MODEL = "gemini-embedding-2"
CHAT_MODEL = "gemini-flash-lite-latest"
DIMENSIONS = 768

RESULTS_DIR = Path(__file__).resolve().parents[1] / "results"
"""Thư mục kết quả chung của bộ đánh giá."""

CHAT_RPM_MAX_CALLS = 30
"""Số lượt hỏi tối đa khi dò hạn mức phút của mô hình trả lời — tài liệu ghi 15 lượt/phút ở gói miễn phí."""

BATCH_SIZE = 20
"""Số đoạn mỗi lô nhúng — bằng cấu hình `EMBEDDING_BATCH_SIZE` của rag-service."""

BATCH_MAX_LOTS = 10
"""Số lô tối đa khi dò cách tính lượt nhúng: 10 × 20 = 200 đoạn trong vòng một phút."""

TOO_MANY_REQUESTS = 429
SERVICE_UNAVAILABLE = 503

MAX_OVERLOADED = 20
"""Số lần tối đa chịu lỗi 503 trong một phép đo trước khi bỏ cuộc."""

OVERLOADED_WAIT_SECONDS = 2.0
"""Chờ trước khi gọi lại sau lỗi 503 — ngắn để không lỡ cửa sổ một phút đang đo."""


def _api_key() -> str:
    key = os.environ.get("EVAL_GEMINI_API_KEY", "").strip()
    if key:
        return key
    configured = get_settings().gemini_api_key
    if configured is None or not configured.get_secret_value().strip():
        raise SystemExit("Chưa có khoá Gemini — đặt EVAL_GEMINI_API_KEY hoặc GEMINI_API_KEY trong .env")
    return configured.get_secret_value().strip()


def _quota_details(error: errors.APIError) -> list[Row]:
    """Các hạn mức bị vượt mà Gemini nêu trong lỗi 429 (mã hạn mức, giá trị, số đo)."""
    details = (error.details or {}).get("error", {}).get("details", []) if isinstance(error.details, dict) else []
    found: list[Row] = []
    for detail in details:
        for violation in detail.get("violations", []) if isinstance(detail, dict) else []:
            found.append({
                "quotaId": violation.get("quotaId"),
                "quotaValue": violation.get("quotaValue"),
                "quotaMetric": violation.get("quotaMetric"),
            })  # fmt: skip
        if isinstance(detail, dict) and detail.get("retryDelay"):
            found.append({"retryDelay": detail["retryDelay"]})
    return found


def probe_models(client: genai.Client) -> list[Row]:
    """Tên thật, phiên bản, giới hạn token của hai mô hình mặc định — bí danh `-latest` trỏ bản nào."""
    rows: list[Row] = []
    for name in (EMBEDDING_MODEL, CHAT_MODEL):
        model = client.models.get(model=name)
        rows.append({
            "mô hình cấu hình": name,
            "tên hiển thị": model.display_name,
            "phiên bản": model.version,
            "token vào tối đa": model.input_token_limit,
            "token ra tối đa": model.output_token_limit,
            "có suy nghĩ": getattr(model, "thinking", None),
        })  # fmt: skip
    return rows


def _usage_row(label: str, response: types.GenerateContentResponse, seconds: float) -> Row:
    usage = response.usage_metadata
    return {
        "lượt": label,
        "token vào": usage.prompt_token_count if usage else None,
        "token ra": usage.candidates_token_count if usage else None,
        "token suy nghĩ": usage.thoughts_token_count if usage else None,
        "tổng": usage.total_token_count if usage else None,
        "giây": round(seconds, 2),
        "trả lời": (response.text or "").strip()[:40],
    }


def probe_tokens(client: genai.Client) -> list[Row]:
    """SDK có báo token vào, ra, suy nghĩ không; tắt suy nghĩ được không; bộ nhúng có báo token không."""
    prompt = "Theo quy định, nhân viên chính thức được nghỉ phép năm bao nhiêu ngày? Trả lời một câu ngắn."
    rows: list[Row] = []
    variants: list[tuple[str, types.ThinkingConfig | None]] = [
        ("mặc định (không đặt mức suy nghĩ)", None),
        ("thinking_budget = 0", types.ThinkingConfig(thinking_budget=0)),
        ("thinking_level = MINIMAL", types.ThinkingConfig(thinking_level=types.ThinkingLevel.MINIMAL)),
        ("thinking_level = LOW", types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)),
    ]
    for label, thinking in variants:
        config = types.GenerateContentConfig(max_output_tokens=200, temperature=0.2, thinking_config=thinking)
        started = time.perf_counter()
        try:
            response = client.models.generate_content(model=CHAT_MODEL, contents=prompt, config=config)
            rows.append(_usage_row(label, response, time.perf_counter() - started))
        except errors.APIError as error:
            rows.append({"lượt": label, "lỗi": f"{error.code} {error.message}"})
    embed = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=[types.Content(parts=[types.Part(text=f"task: search result | query: {prompt}")])],
        config=types.EmbedContentConfig(output_dimensionality=DIMENSIONS),
    )
    statistics = (embed.embeddings or [types.ContentEmbedding()])[0].statistics
    rows.append({
        "lượt": "nhúng một câu",
        "token vào": statistics.token_count if statistics else None,
        "trả lời": "có báo token" if statistics and statistics.token_count else "không báo token — ước theo ký tự",
    })  # fmt: skip
    return rows


def _call_until_limited(name: str, max_calls: int, call: Callable[[int], None]) -> Row:
    """Gọi liên tục tới khi bị 429 hoặc đủ `max_calls` lượt thành công; trả số lượt đã qua, thời gian, hạn mức Gemini
    nêu. Lỗi 503 (dịch vụ quá tải) không phải hạn mức của khoá: chờ rồi gọi lại, đếm riêng."""
    started = time.perf_counter()
    succeeded = 0
    overloaded = 0
    while succeeded < max_calls:
        try:
            call(succeeded + 1)
        except errors.APIError as error:
            if error.code == SERVICE_UNAVAILABLE and overloaded < MAX_OVERLOADED:
                overloaded += 1
                time.sleep(OVERLOADED_WAIT_SECONDS)
                continue
            if error.code != TOO_MANY_REQUESTS:
                raise
            return {
                "phép đo": name,
                "lượt thành công trước khi bị chặn": succeeded,
                "giây": round(time.perf_counter() - started, 1),
                "bị chặn": True,
                "lỗi 503 gặp": overloaded,
                "hạn mức Gemini nêu": json.dumps(_quota_details(error), ensure_ascii=False),
            }
        succeeded += 1
    return {
        "phép đo": name,
        "lượt thành công trước khi bị chặn": succeeded,
        "giây": round(time.perf_counter() - started, 1),
        "bị chặn": False,
        "lỗi 503 gặp": overloaded,
        "hạn mức Gemini nêu": "",
    }


def probe_chat_rpm(client: genai.Client) -> list[Row]:
    """Hỏi liên tục những câu rất ngắn tới khi bị chặn — ra hạn mức theo phút thật của mô hình trả lời."""
    config = types.GenerateContentConfig(max_output_tokens=5, temperature=0)

    def ask(number: int) -> None:
        client.models.generate_content(model=CHAT_MODEL, contents=f"Số {number} cộng 1 bằng mấy?", config=config)

    return [_call_until_limited(f"hỏi liên tục {CHAT_MODEL}", CHAT_RPM_MAX_CALLS, ask)]


def probe_embed_batch(client: genai.Client) -> list[Row]:
    """Nhúng liên tục các lô 20 đoạn: bị chặn khi số **đoạn** chạm hạn mức phút → mỗi đoạn tính một lượt; qua hết
    200 đoạn mà không bị chặn → mỗi lô tính một lượt."""
    config = types.EmbedContentConfig(output_dimensionality=DIMENSIONS)

    def embed_lot(number: int) -> None:
        texts = [
            f"title: Điều {number}.{index} | text: Đoạn thử số {index} của lô {number}." for index in range(BATCH_SIZE)
        ]
        contents = [types.Content(parts=[types.Part(text=text)]) for text in texts]
        client.models.embed_content(model=EMBEDDING_MODEL, contents=contents, config=config)

    row = _call_until_limited(f"nhúng lô {BATCH_SIZE} đoạn {EMBEDDING_MODEL}", BATCH_MAX_LOTS, embed_lot)
    lots = int(row["lượt thành công trước khi bị chặn"])
    row["đoạn đã nhúng"] = lots * BATCH_SIZE
    return [row]


PROBES: dict[str, tuple[str, Callable[[genai.Client], list[Row]]]] = {
    "models": ("Mô hình", probe_models),
    "tokens": ("Token báo về", probe_tokens),
    "chat-rpm": ("Hạn mức phút của mô hình trả lời", probe_chat_rpm),
    "embed-batch": ("Nhúng theo lô tính lượt thế nào", probe_embed_batch),
}


def _same_columns(rows: list[Row]) -> list[Row]:
    """Mọi dòng cùng đủ cột — bảng markdown lấy cột theo dòng đầu, dòng lỗi có cột riêng sẽ bị mất."""
    columns: list[str] = []
    for row in rows:
        columns += [column for column in row if column not in columns]
    return [{column: row.get(column) for column in columns} for row in rows]


def main(argv: list[str]) -> int:
    wanted = argv[1:] or ["all"]
    names = list(PROBES) if wanted == ["all"] else wanted
    client = genai.Client(api_key=_api_key())
    report = Report("gemini-probes", {"embeddingModel": EMBEDDING_MODEL, "chatModel": CHAT_MODEL})
    previous = RESULTS_DIR / "gemini-probes.json"
    if previous.exists():
        # giữ kết quả các phép đo không chạy lần này — mỗi phép chỉ cần chạy một lần
        report.sections.update(json.loads(previous.read_text(encoding="utf-8")).get("sections", {}))
    for name in names:
        title, probe = PROBES[name]
        print(f"== {title}")
        rows = probe(client)
        for row in rows:
            print("  ", row)
        report.add(title, _same_columns(rows))
    report.write(RESULTS_DIR)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
