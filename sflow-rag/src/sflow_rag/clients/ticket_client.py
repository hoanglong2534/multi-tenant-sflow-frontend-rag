"""Gọi ticket-service: dung lượng tệp đính kèm đơn của doanh nghiệp. Chuyển tiếp mã thông báo của người đang thao
tác — ticket-service lấy doanh nghiệp từ chính mã đó."""

from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.clients.schemas import AttachmentStorage


class TicketClient:
    """Các điểm cuối của ticket-service mà rag-service dùng."""

    def __init__(self, client: ServiceClient) -> None:
        self._client = client

    def get_attachment_bytes(self, context: CallContext) -> int:
        """Tổng dung lượng tệp đính kèm đơn của doanh nghiệp người gọi, byte."""
        storage = self._client.get_data("/internal/storage/ticket-attachments", AttachmentStorage, context)
        return storage.total_bytes
