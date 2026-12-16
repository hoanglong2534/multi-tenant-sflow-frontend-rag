"""Phần gọi mô hình — không cần mạng: bộ nhúng giả, bộ nhúng Gemini trên máy chủ giả (đúng đường gọi của SDK), đổi
lỗi tạm thời / vĩnh viễn, bộ giới hạn tốc độ, chọn bộ mô hình theo cấu hình."""

import json
import math
import time
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import httpx
import pytest

from sflow_rag.common.cache import MemoryCache
from sflow_rag.config import AppEnv, LlmProvider, Settings
from sflow_rag.llm.embedding import EMBEDDING_DIMENSIONS, LlmPermanentError, LlmTemporaryError, index_version
from sflow_rag.llm.fake import FakeEmbeddingProvider, fake_vector
from sflow_rag.llm.gemini import REQUEST_TIMEOUT_MS, GeminiEmbeddingProvider
from sflow_rag.llm.rate_limit import MinuteRateLimiter
from tests.conftest import TEST_ENVIRONMENT

GEMINI_BATCH_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:batchEmbedContents"


def _cosine(left: list[float], right: list[float]) -> float:
    return sum(a * b for a, b in zip(left, right, strict=True))


def test_vec_to_gia_tat_dinh_do_dai_1_chu_gan_nhau_thi_gan_nhau() -> None:
    """Cùng chữ ra cùng véc-tơ; véc-tơ độ dài 1; hai câu chung nhiều từ gần nhau hơn câu khác hẳn; có dấu hay không
    dấu như nhau."""
    leave = fake_vector("Người lao động được nghỉ phép năm 14 ngày")
    similar = fake_vector("nghỉ phép năm được bao nhiêu ngày")
    other = fake_vector("Máy ép đùn số 3 chạy ca đêm")
    assert leave == fake_vector("Nguoi lao dong duoc nghi phep nam 14 ngay")
    assert len(leave) == EMBEDDING_DIMENSIONS
    assert math.isclose(math.sqrt(_cosine(leave, leave)), 1.0)
    assert _cosine(leave, similar) > _cosine(leave, other)


def test_bo_nhung_gia_nem_loi_da_cai_roi_chay_binh_thuong() -> None:
    """Cài hai lỗi: hai lần gọi đầu ném đúng lỗi đó, lần ba trả véc-tơ; đếm đủ ba lần gọi."""
    provider = FakeEmbeddingProvider()
    provider.fail_next(LlmTemporaryError("bận", rate_limited=True), LlmPermanentError("khoá sai"))
    with pytest.raises(LlmTemporaryError):
        provider.embed_documents(["a"])
    with pytest.raises(LlmPermanentError):
        provider.embed_documents(["a"])
    assert len(provider.embed_documents(["a", "b"]).vectors) == 2
    assert provider.calls == 3


def test_phien_ban_chi_muc_ghep_mo_hinh_so_chieu_bo_chia_doan() -> None:
    """Phiên bản chỉ mục dạng `mô hình@768/c1`."""
    assert index_version("gemini-embedding-2", "c1") == "gemini-embedding-2@768/c1"


def _gemini(
    handler: Callable[[httpx.Request], httpx.Response], model: str = "gemini-embedding-2"
) -> GeminiEmbeddingProvider:
    """Bộ nhúng Gemini thật nối máy chủ giả trả lời bằng `handler`; không chờ thật trước khi thử lại."""
    transport = httpx.MockTransport(handler)
    client = httpx.Client(transport=transport)
    return GeminiEmbeddingProvider("khoa-thu", model, http_client=client, sleep=lambda _seconds: None)


def test_gemini_2_nhung_lo_tai_lieu_dung_tien_to_va_so_chieu_vec_to_duoc_chuan_hoa() -> None:
    """Gemini Embedding 2 nhận tên tài liệu trong nội dung, không nhận trường task_type."""
    requests: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        values = [3.0, 4.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2)
        return httpx.Response(200, json={"embeddings": [{"values": values}, {"values": values}]})

    batch = _gemini(answer).embed_documents(["Quy chế › Điều 1\nPhạm vi", "Quy chế › Điều 2\nGiải thích"])
    assert len(requests) == 1
    assert str(requests[0].url) == GEMINI_BATCH_URL
    assert requests[0].headers["x-goog-api-key"] == "khoa-thu"
    sent = json.loads(requests[0].content)["requests"]
    assert [item["content"]["parts"][0]["text"] for item in sent] == [
        "title: Quy chế › Điều 1 | text: Phạm vi",
        "title: Quy chế › Điều 2 | text: Giải thích",
    ]
    assert all("taskType" not in item for item in sent)
    assert {item["outputDimensionality"] for item in sent} == {EMBEDDING_DIMENSIONS}
    assert batch.vectors[0][:2] == [0.6, 0.8]
    assert batch.input_tokens > 0


def test_gemini_2_nhung_cau_hoi_dung_tien_to_truy_van() -> None:
    """Gemini Embedding 2 dùng tiền tố tìm kiếm thay cho trường task_type."""
    sent: list[dict[str, Any]] = []

    def answer(request: httpx.Request) -> httpx.Response:
        sent.extend(json.loads(request.content)["requests"])
        values = [0.0, 2.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2)
        return httpx.Response(200, json={"embeddings": [{"values": values}]})

    batch = _gemini(answer).embed_query("Nghỉ phép năm được bao nhiêu ngày?")
    assert sent[0]["content"]["parts"][0]["text"] == ("task: search result | query: Nghỉ phép năm được bao nhiêu ngày?")
    assert "taskType" not in sent[0]
    assert batch.vectors == [[0.0, 1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2)]


def test_gemini_001_van_gui_truong_task_type() -> None:
    """Mô hình Gemini Embedding 1 tiếp tục dùng trường task_type."""
    sent: list[dict[str, Any]] = []

    def answer(request: httpx.Request) -> httpx.Response:
        sent.extend(json.loads(request.content)["requests"])
        values = [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1)
        return httpx.Response(200, json={"embeddings": [{"values": values}]})

    _gemini(answer, model="gemini-embedding-001").embed_query("câu hỏi thử")

    assert sent[0]["taskType"] == "RETRIEVAL_QUERY"
    assert sent[0]["content"]["parts"][0]["text"] == "câu hỏi thử"


def test_gemini_nhung_cau_hoi_chi_cho_toi_moc_han_nhung_lo_tai_lieu_cho_du_30_giay() -> None:
    """Nhúng câu hỏi có mốc hạn còn 5 giây: lần gọi chỉ chờ phần còn lại. Nhúng lô đoạn tài liệu (đánh chỉ mục chạy
    nền, không ai đứng chờ) vẫn chờ 30 giây như cấu hình."""
    waits: list[object] = []

    def answer(request: httpx.Request) -> httpx.Response:
        waits.append(request.extensions["timeout"]["read"])
        values = [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1)
        count = len(json.loads(request.content)["requests"])
        return httpx.Response(200, json={"embeddings": [{"values": values}] * count})

    provider = _gemini(answer)
    provider.embed_query("Nghỉ phép năm được bao nhiêu ngày?", deadline=time.monotonic() + 5)
    provider.embed_documents(["Quy chế › Điều 1\nPhạm vi"])
    assert isinstance(waits[0], float)
    assert 4 < waits[0] <= 5
    assert waits[1] == REQUEST_TIMEOUT_MS / 1000


def test_bo_nhung_gia_nhung_cau_hoi_cung_cach_voi_doan() -> None:
    """Bộ giả nhúng câu hỏi ra đúng véc-tơ như nhúng một đoạn cùng chữ, và cũng ném lỗi đã cài."""
    provider = FakeEmbeddingProvider()
    assert provider.embed_query("nghỉ phép năm").vectors == [fake_vector("nghỉ phép năm")]
    provider.fail_next(LlmTemporaryError("bận"))
    with pytest.raises(LlmTemporaryError):
        provider.embed_query("nghỉ phép năm")


@pytest.mark.parametrize(
    ("status", "expected", "rate_limited"),
    [
        (429, LlmTemporaryError, True),
        (503, LlmTemporaryError, False),
        (500, LlmTemporaryError, False),
        (400, LlmPermanentError, False),
        (403, LlmPermanentError, False),
    ],
)
def test_gemini_doi_ma_loi_thanh_loi_tam_thoi_hoac_vinh_vien(
    status: int, expected: type[Exception], rate_limited: bool
) -> None:
    """429 và lỗi phía máy chủ là tạm thời (429 đánh dấu quá tốc độ); khoá sai, yêu cầu sai là vĩnh viễn."""
    body = {"error": {"code": status, "message": "lỗi thử", "status": "X"}}
    with pytest.raises(expected) as caught:
        _gemini(lambda _request: httpx.Response(status, json=body)).embed_documents(["a"])
    if isinstance(caught.value, LlmTemporaryError):
        assert caught.value.rate_limited is rate_limited


def _quota_body(quota_id: str, retry_delay: str | None) -> dict[str, Any]:
    """Thân lỗi 429 đúng dạng Gemini trả: khối QuotaFailure nêu hạn mức bị vượt, khối RetryInfo hẹn giờ gọi lại."""
    details: list[dict[str, Any]] = [
        {"@type": "type.googleapis.com/google.rpc.Help", "links": []},
        {
            "@type": "type.googleapis.com/google.rpc.QuotaFailure",
            "violations": [{"quotaMetric": "generativelanguage.googleapis.com/x", "quotaId": quota_id}],
        },
    ]
    if retry_delay is not None:
        details.append({"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": retry_delay})
    return {
        "error": {
            "code": 429,
            "message": "You exceeded your current quota",
            "status": "RESOURCE_EXHAUSTED",
            "details": details,
        }
    }


@pytest.mark.parametrize(
    ("quota_id", "retry_delay", "daily", "seconds"),
    [
        ("EmbedContentRequestsPerDayPerProjectPerModel-FreeTier", "18607s", True, 18607.0),
        ("EmbedContentRequestsPerMinutePerProjectPerModel-FreeTier", "31.5s", False, 31.5),
        ("GenerateRequestsPerDayPerProjectPerModel-FreeTier", None, True, None),
        ("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "sai-dang", True, None),
    ],
)
def test_gemini_429_phan_biet_het_han_muc_ngay_voi_qua_toc_do_va_doc_gio_hen(
    quota_id: str, retry_delay: str | None, daily: bool, seconds: float | None
) -> None:
    """Hết hạn mức ngày (tên hạn mức chứa `PerDay`) khác quá tốc độ theo phút; khoảng chờ đọc từ khối RetryInfo, không
    có hay sai dạng thì để trống."""
    body = _quota_body(quota_id, retry_delay)
    with pytest.raises(LlmTemporaryError) as caught:
        _gemini(lambda _request: httpx.Response(429, json=body)).embed_documents(["a"])
    assert caught.value.rate_limited
    assert caught.value.daily_quota is daily
    waited = caught.value.retry_after
    assert (waited.total_seconds() if waited else None) == seconds


def test_gemini_429_than_loi_khong_co_chi_tiet_thi_la_qua_toc_do_thuong() -> None:
    """Thân 429 không có khối chi tiết: vẫn là quá tốc độ, không coi là hết hạn mức ngày."""
    body = {"error": {"code": 429, "message": "Resource exhausted", "status": "RESOURCE_EXHAUSTED"}}
    with pytest.raises(LlmTemporaryError) as caught:
        _gemini(lambda _request: httpx.Response(429, json=body)).embed_documents(["a"])
    assert caught.value.rate_limited
    assert not caught.value.daily_quota
    assert caught.value.retry_after is None


def test_het_han_muc_ngay_cho_dung_moc_hen_khong_hen_thi_mot_gio_toi_da_25_gio() -> None:
    """Khoảng chờ khi hết hạn mức ngày — dùng chung cho chặn câu hỏi mới và hẹn lại việc đánh chỉ mục: đúng mốc dịch vụ
    hẹn; không hẹn thì một giờ; hẹn quá 25 giờ coi như sai, chỉ chờ 25 giờ."""
    assert LlmTemporaryError("429 ngày", daily_quota=True).quota_wait() == timedelta(hours=1)
    promised = timedelta(hours=3, minutes=20)
    assert LlmTemporaryError("429 ngày", daily_quota=True, retry_after=promised).quota_wait() == promised
    too_long = LlmTemporaryError("429 ngày", daily_quota=True, retry_after=timedelta(days=3))
    assert too_long.quota_wait() == timedelta(hours=25)


def test_gemini_het_thoi_gian_cho_la_loi_tam_thoi() -> None:
    """Mạng treo quá thời hạn → lỗi tạm thời đánh dấu hết thời gian chờ."""

    def hang(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("hết giờ", request=request)

    with pytest.raises(LlmTemporaryError) as caught:
        _gemini(hang).embed_documents(["a"])
    assert caught.value.timed_out


def test_gemini_tra_thieu_vec_to_la_loi_tam_thoi() -> None:
    """Gửi hai đoạn, nhận một véc-tơ → không dùng kết quả lệch, coi như lỗi tạm thời."""
    values = [1.0] * EMBEDDING_DIMENSIONS
    with pytest.raises(LlmTemporaryError):
        _gemini(lambda _request: httpx.Response(200, json={"embeddings": [{"values": values}]})).embed_documents(
            ["a", "b"]
        )


class _Clock:
    """Đồng hồ giả: `sleep` chỉ cộng thời gian."""

    def __init__(self, start: float) -> None:
        self.now = start
        self.slept: list[float] = []

    def time(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.slept.append(seconds)
        self.now += seconds


def test_gioi_han_toc_do_cho_sang_phut_ke_khi_het_luot() -> None:
    """3 lượt mỗi phút: lượt thứ 4 trong cùng phút chờ tới đầu phút kế rồi mới đi."""
    clock = _Clock(start=600.0 + 45)
    limiter = MinuteRateLimiter(MemoryCache(), "embed", 3, clock=clock.time, sleep=clock.sleep)
    for _ in range(3):
        limiter.acquire()
    assert clock.slept == []
    limiter.acquire()
    assert clock.slept == [15.0]


def test_gioi_han_toc_do_dem_theo_so_doan_cua_lo() -> None:
    """100 đoạn mỗi phút, lô 20 đoạn: 5 lô đi ngay, lô thứ 6 chờ sang phút kế; lô lớn hơn cả hạn mức vẫn đi được."""
    clock = _Clock(start=600.0 + 40)
    limiter = MinuteRateLimiter(MemoryCache(), "embed", 100, clock=clock.time, sleep=clock.sleep)
    for _ in range(5):
        limiter.acquire(20)
    assert clock.slept == []
    limiter.acquire(20)
    assert clock.slept == [20.0]
    limiter.acquire(500)
    assert clock.slept == [20.0, 60.0]


def test_bo_dem_khong_dung_duoc_thi_cho_qua() -> None:
    """Redis không dùng được (bộ đếm trả `None`) → không chặn, lỗi quá tốc độ của dịch vụ sẽ được xử lý sau."""

    class _BrokenCache(MemoryCache):
        def increment(self, key: str, ttl_seconds: int, amount: int = 1) -> int | None:
            return None

    clock = _Clock(start=0.0)
    limiter = MinuteRateLimiter(_BrokenCache(), "embed", 1, clock=clock.time, sleep=clock.sleep)
    for _ in range(5):
        limiter.acquire()
    assert clock.slept == []


def _settings(**changes: object) -> Settings:
    """Cấu hình thử dựng từ biến môi trường của kiểm thử cộng thay đổi; không đọc tệp `.env` hay môi trường máy."""
    values: dict[str, object] = {key.lower(): value for key, value in TEST_ENVIRONMENT.items()}
    values.update(changes)
    return Settings.model_validate(values)


def test_chon_bo_mo_hinh_theo_khoa_va_moi_truong() -> None:
    """Để trống: có khoá → Gemini; chưa có khoá ở dev → bộ giả. Khai rõ thì theo khai báo."""
    assert _settings(llm_provider=None, gemini_api_key="khoa").resolved_llm_provider() is LlmProvider.GEMINI
    assert _settings(llm_provider=None, gemini_api_key="").resolved_llm_provider() is LlmProvider.FAKE
    assert _settings(llm_provider="fake", gemini_api_key="khoa").resolved_llm_provider() is LlmProvider.FAKE


@pytest.mark.parametrize(
    "placeholder", ["YOUR_ACTUAL_GEMINI_KEY", " REPLACE_WITH_GEMINI_API_KEY ", "REPLACE_WITH_PLATFORM_GEMINI_API_KEY"]
)
def test_khoa_giu_cho_coi_nhu_chua_co_khoa(placeholder: str) -> None:
    """Chuỗi giữ chỗ chép từ tệp mẫu: ở dev dùng bộ giả; đòi Gemini hoặc chạy thật thì dừng như khi thiếu khoá."""
    assert _settings(llm_provider=None, gemini_api_key=placeholder).resolved_llm_provider() is LlmProvider.FAKE
    with pytest.raises(ValueError, match="cần GEMINI_API_KEY"):
        _settings(llm_provider="gemini", gemini_api_key=placeholder)
    with pytest.raises(ValueError, match="chỉ dùng ở APP_ENV=dev"):
        _settings(llm_provider=None, gemini_api_key=placeholder, app_env=AppEnv.PROD)


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"llm_provider": "gemini", "gemini_api_key": ""}, "cần GEMINI_API_KEY"),
        ({"llm_provider": None, "gemini_api_key": "", "app_env": AppEnv.PROD}, "chỉ dùng ở APP_ENV=dev"),
    ],
)
def test_cau_hinh_mo_hinh_sai_thi_dung_luc_khoi_dong(changes: dict[str, object], message: str) -> None:
    """Đòi Gemini mà không có khoá, hoặc chạy thật mà không có khoá → dừng ngay lúc đọc cấu hình."""
    with pytest.raises(ValueError, match=message):
        _settings(**changes)
