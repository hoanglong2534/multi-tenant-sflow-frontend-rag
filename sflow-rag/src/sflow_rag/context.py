"""Các thành phần dùng chung của cả tiến trình — tạo một lần lúc khởi động, đóng khi dừng.

Gồm cấu hình, bộ đệm, client tới ba service Java, bộ đọc thông số doanh nghiệp, hồ sơ quyền, mức dùng, các bể kết
nối, kho tệp, bộ chọn khoá mô hình (khoá nền tảng hay khoá riêng), bộ truy xuất, mô hình trả lời, trần ngày, bộ ghi
nhật ký hoạt động và bộ chạy nền đánh chỉ mục. Kiểm thử dựng `AppContext` riêng (bộ đệm trong bộ nhớ, BE giả lập trong
tiến trình) rồi truyền vào `create_app`.
"""

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field

from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.clients.org_client import OrgClient
from sflow_rag.clients.platform_client import PlatformClient
from sflow_rag.clients.schemas import TenantPackage
from sflow_rag.clients.ticket_client import TicketClient
from sflow_rag.common.cache import Cache, RedisCache
from sflow_rag.common.clock import today_in_vietnam
from sflow_rag.config import BackendService, LlmProvider, Settings
from sflow_rag.indexing.pipeline import EmbeddingChoice, IndexingPipeline
from sflow_rag.indexing.worker import IndexingWorker
from sflow_rag.ingestion.limits import CHUNKER_VERSION
from sflow_rag.llm.chat import ChatProvider
from sflow_rag.llm.daily_cap import DailyCallCap
from sflow_rag.llm.embedding import EmbeddingProvider, index_version
from sflow_rag.llm.fake import FakeChatProvider, FakeEmbeddingProvider, fake_key_accepted
from sflow_rag.llm.gemini import GeminiChatProvider, GeminiEmbeddingProvider
from sflow_rag.llm.keys import ModelKeys, ModelPair
from sflow_rag.llm.rate_limit import MinuteRateLimiter
from sflow_rag.retrieval.retriever import RetrievalSettings, Retriever
from sflow_rag.security.access_profile import AccessProfileService
from sflow_rag.security.audit import AuditWriter
from sflow_rag.storage.file_store import FileStore
from sflow_rag.tenancy.pools import TenantConnection, TenantPools
from sflow_rag.tenancy.registry import TenantRegistry, check_serving
from sflow_rag.tenancy.usage import UsageReader

REJECTED_WHILE_INDEXING = "Dịch vụ mô hình ngôn ngữ từ chối khoá riêng khi đánh chỉ mục tài liệu tri thức"
"""Nội dung nhật ký hoạt động khi khoá riêng bị từ chối lúc đánh chỉ mục."""


@dataclass
class AppContext:
    """Thành phần dùng chung của rag-service."""

    settings: Settings
    cache: Cache
    service_clients: list[ServiceClient]
    platform: PlatformClient
    org: OrgClient
    ticket: TicketClient
    registry: TenantRegistry
    profiles: AccessProfileService
    usage: UsageReader
    """Mức dùng của doanh nghiệp — tháng hiện tại có đệm."""
    pools: TenantPools
    files: FileStore
    embedder: EmbeddingProvider
    """Bộ nhúng bằng khoá nền tảng."""
    retriever: Retriever
    chat_model: ChatProvider
    """Mô hình trả lời bằng khoá nền tảng."""
    models: ModelKeys
    """Bộ chọn khoá: trả bộ mô hình theo khoá doanh nghiệp đang dùng."""
    daily_cap: DailyCallCap
    """Trần ngày toàn nền tảng cho lượt gọi mô hình bằng khoá nền tảng."""
    audit: AuditWriter
    """Ghi nhật ký hoạt động về khoá riêng."""
    indexing: IndexingWorker = field(init=False)
    """Bộ chạy nền đánh chỉ mục — dựng sau cùng vì cần chính các thành phần ở trên."""

    def wake_indexing(self, tenant_code: str) -> None:
        """Báo bộ chạy nền doanh nghiệp vừa có tài liệu mới."""
        self.indexing.wake(tenant_code)

    def start_background(self) -> None:
        """Khởi động bộ chạy nền — gọi khi ứng dụng bắt đầu nhận yêu cầu."""
        self.indexing.start()

    def current_index_version(self) -> str:
        """Phiên bản chỉ mục hiện hành: mô hình nhúng, số chiều và cách chia đoạn đang dùng — tài liệu đánh chỉ mục bằng
        phiên bản khác thì cần đánh chỉ mục lại."""
        return index_version(self.embedder.model_id, CHUNKER_VERSION)

    def package_of(self, tenant_code: str) -> TenantPackage:
        """Gói đang dùng của một doanh nghiệp, cho việc nền không có người dùng."""
        return self.registry.get(tenant_code, CallContext()).package

    @contextmanager
    def open_tenant_connection(self, tenant_code: str) -> Iterator[TenantConnection]:
        """Kết nối tới CSDL của một doanh nghiệp cho việc nền không có người dùng — mã doanh nghiệp truyền tường minh.

        Doanh nghiệp không còn được phục vụ (khoá, hết hạn) thì báo lỗi như khi có người gọi.
        """
        runtime = self.registry.get(tenant_code, CallContext())
        check_serving(runtime, today_in_vietnam())
        with self.pools.connection(runtime) as connection:
            yield connection

    def close(self) -> None:
        """Dừng bộ chạy nền, đóng bể kết nối và kết nối HTTP giữ sẵn."""
        self.indexing.stop()
        self.pools.close_all()
        for client in self.service_clients:
            client.close()


def build_context(
    settings: Settings,
    cache: Cache | None = None,
    service_clients: dict[BackendService, ServiceClient] | None = None,
    embedder: EmbeddingProvider | None = None,
    files: FileStore | None = None,
    chat_model: ChatProvider | None = None,
    keyed_models: Callable[[str], ModelPair] | None = None,
) -> AppContext:
    """Dựng các thành phần từ cấu hình. Kiểm thử truyền bộ đệm, client, bộ nhúng, mô hình trả lời, kho tệp, cách dựng
    mô hình theo khoá riêng; chạy thật thì để trống."""
    internal_token = settings.sflow_internal_token.get_secret_value()
    clients = service_clients or {
        service: ServiceClient.create(f"{service.value}-service", settings.service_url(service), internal_token)
        for service in BackendService
    }
    used_cache = cache if cache is not None else RedisCache.from_url(settings.redis_url)
    platform_models = ModelPair(embedder or build_embedder(settings), chat_model or build_chat_model(settings))
    platform = PlatformClient(clients[BackendService.PLATFORM])
    org = OrgClient(clients[BackendService.ORG])
    build_for_key = keyed_models or build_keyed_models(settings, platform_models)
    context = AppContext(
        settings=settings,
        cache=used_cache,
        service_clients=list(clients.values()),
        platform=platform,
        org=org,
        ticket=TicketClient(clients[BackendService.TICKET]),
        registry=TenantRegistry(platform, used_cache),
        profiles=AccessProfileService(org, used_cache),
        usage=UsageReader(platform, used_cache),
        pools=TenantPools(settings.aes_key, settings.tenant_pool_max_size, settings.tenant_pool_idle_seconds),
        files=files or FileStore(settings.upload_dir),
        embedder=platform_models.embedder,
        retriever=build_retriever(settings, platform_models.embedder),
        chat_model=platform_models.chat_model,
        models=ModelKeys(org, used_cache, settings.aes_key, platform_models, build_for_key),
        daily_cap=DailyCallCap(used_cache, settings.ai_daily_call_cap),
        audit=AuditWriter(org, used_cache),
    )
    context.indexing = IndexingWorker(
        context.platform.list_ai_tenants, context.open_tenant_connection, build_pipeline(context, used_cache)
    )
    return context


def build_embedder(settings: Settings) -> EmbeddingProvider:
    """Bộ nhúng theo cấu hình: Gemini bằng khoá nền tảng, hoặc bộ giả khi máy phát triển chưa có khoá."""
    if settings.resolved_llm_provider() is LlmProvider.FAKE or settings.gemini_api_key is None:
        return FakeEmbeddingProvider()
    return GeminiEmbeddingProvider(settings.gemini_api_key.get_secret_value(), settings.embedding_model)


def build_chat_model(settings: Settings) -> ChatProvider:
    """Mô hình trả lời theo cấu hình: Gemini bằng khoá nền tảng, hoặc bộ giả khi máy phát triển chưa có khoá."""
    if settings.resolved_llm_provider() is LlmProvider.FAKE or settings.gemini_api_key is None:
        return FakeChatProvider()
    return GeminiChatProvider(
        settings.gemini_api_key.get_secret_value(), settings.chat_model, thinking_level=settings.chat_thinking_level
    )


def build_keyed_models(settings: Settings, platform_models: ModelPair) -> Callable[[str], ModelPair]:
    """Cách dựng bộ mô hình từ một khoá riêng. Gemini: bộ nhúng và mô hình trả lời mới dùng khoá đó. Bộ giả (máy phát
    triển chưa có khoá): khoá bắt đầu bằng `AIza` hoặc `AQ.` dùng chung bộ giả của nền tảng — không gọi mạng nên khoá
    nào cũng như nhau; khoá khác thành bộ giả luôn bị từ chối."""
    if settings.resolved_llm_provider() is LlmProvider.FAKE or settings.gemini_api_key is None:

        def fake_for_key(api_key: str) -> ModelPair:
            if fake_key_accepted(api_key):
                return platform_models
            return ModelPair(FakeEmbeddingProvider(rejected=True), FakeChatProvider(rejected=True))

        return fake_for_key

    def gemini_for_key(api_key: str) -> ModelPair:
        embedder = GeminiEmbeddingProvider(api_key, settings.embedding_model)
        return ModelPair(
            embedder, GeminiChatProvider(api_key, settings.chat_model, thinking_level=settings.chat_thinking_level)
        )

    return gemini_for_key


def build_retriever(settings: Settings, embedder: EmbeddingProvider) -> Retriever:
    """Bộ truy xuất theo cấu hình, so véc-tơ câu hỏi với đoạn cùng phiên bản chỉ mục của bộ nhúng đang dùng."""
    retrieval = RetrievalSettings(
        top_k=settings.retrieval_top_k,
        candidates=max(settings.retrieval_candidates, settings.retrieval_top_k),
        min_similarity=settings.resolved_min_similarity(),
        hybrid=settings.retrieval_hybrid,
    )
    return Retriever(embedder, index_version(embedder.model_id, CHUNKER_VERSION), retrieval)


def build_pipeline(context: AppContext, cache: Cache) -> IndexingPipeline:
    """Bộ xử lý một việc đánh chỉ mục. Giới hạn tốc độ chỉ áp cho Gemini — bộ giả không gọi mạng."""
    settings = context.settings
    limiter = None
    if isinstance(context.embedder, GeminiEmbeddingProvider):
        limiter = MinuteRateLimiter(cache, "embed", settings.embedding_requests_per_minute)

    def embedder_of(tenant_code: str) -> EmbeddingChoice:
        models = context.models.resolve(tenant_code)
        return EmbeddingChoice(models.embedder, models.key_source)

    def report_rejected_key(tenant_code: str) -> None:
        context.audit.key_rejected_in_use(tenant_code, REJECTED_WHILE_INDEXING)

    return IndexingPipeline(
        context.open_tenant_connection,
        context.files,
        context.embedder,
        context.package_of,
        context.platform.set_knowledge_chunk_count,
        batch_size=settings.embedding_batch_size,
        limiter=limiter,
        embedder_of=embedder_of,
        report_rejected_key=report_rejected_key,
    )
