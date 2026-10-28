"""Các thành phần dùng chung của cả tiến trình — tạo một lần lúc khởi động, đóng khi dừng.

Gồm cấu hình, bộ đệm, client tới ba service Java, bộ đọc thông số doanh nghiệp, hồ sơ quyền và các bể kết nối.
Kiểm thử dựng `AppContext` riêng (bộ đệm trong bộ nhớ, BE giả lập trong tiến trình) rồi truyền vào `create_app`.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.clients.org_client import OrgClient
from sflow_rag.clients.platform_client import PlatformClient
from sflow_rag.common.cache import Cache, RedisCache
from sflow_rag.common.clock import today_in_vietnam
from sflow_rag.config import BackendService, Settings
from sflow_rag.security.access_profile import AccessProfileService
from sflow_rag.tenancy.pools import TenantConnection, TenantPools
from sflow_rag.tenancy.registry import TenantRegistry, check_serving


@dataclass
class AppContext:
    """Thành phần dùng chung của rag-service."""

    settings: Settings
    cache: Cache
    service_clients: list[ServiceClient]
    platform: PlatformClient
    org: OrgClient
    registry: TenantRegistry
    profiles: AccessProfileService
    pools: TenantPools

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
        """Đóng bể kết nối và kết nối HTTP giữ sẵn."""
        self.pools.close_all()
        for client in self.service_clients:
            client.close()


def build_context(
    settings: Settings, cache: Cache | None = None, service_clients: dict[BackendService, ServiceClient] | None = None
) -> AppContext:
    """Dựng các thành phần từ cấu hình. Kiểm thử truyền bộ đệm và client riêng; chạy thật thì để trống."""
    internal_token = settings.sflow_internal_token.get_secret_value()
    clients = service_clients or {
        service: ServiceClient.create(f"{service.value}-service", settings.service_url(service), internal_token)
        for service in BackendService
    }
    used_cache = cache if cache is not None else RedisCache.from_url(settings.redis_url)
    platform = PlatformClient(clients[BackendService.PLATFORM])
    org = OrgClient(clients[BackendService.ORG])
    return AppContext(
        settings=settings,
        cache=used_cache,
        service_clients=list(clients.values()),
        platform=platform,
        org=org,
        registry=TenantRegistry(platform, used_cache),
        profiles=AccessProfileService(org, used_cache),
        pools=TenantPools(settings.aes_key, settings.tenant_pool_max_size, settings.tenant_pool_idle_seconds),
    )
