"""Mô hình Pydantic của mọi phản hồi mà rag-service nhận từ service Java.

Mỗi mô hình khớp một khuôn JSON đã thống nhất với service Java. BE giả lập dựng phản hồi từ chính các mô hình này, nên
hai bên không lệch nhau; trường lạ do service Java thêm sau được bỏ qua (thêm trường là thay đổi tương thích).
"""

from datetime import date, datetime
from enum import StrEnum

from pydantic import Field

from sflow_rag.common.envelope import CamelModel


class TenantStatus(StrEnum):
    """Bảy trạng thái vòng đời của một doanh nghiệp."""

    PENDING = "PENDING"
    PROVISIONING = "PROVISIONING"
    PROVISION_FAILED = "PROVISION_FAILED"
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    EXPIRED = "EXPIRED"
    TERMINATED = "TERMINATED"


class UserStatus(StrEnum):
    """Trạng thái tài khoản người dùng trong doanh nghiệp."""

    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    LOCKED = "LOCKED"


class TenantDatasource(CamelModel):
    """Thông số kết nối CSDL riêng của một doanh nghiệp."""

    host: str = Field(description="Máy chủ PostgreSQL")
    port: int = Field(ge=1, le=65535, description="Cổng PostgreSQL")
    db_name: str = Field(description="Tên CSDL, dạng `tenant_<mã>`")
    db_user: str = Field(description="Tài khoản chỉ vào được đúng CSDL này, dạng `tenant_<mã>_app`")
    db_password_encrypted: str = Field(description="Mật khẩu đã mã hoá AES-256-GCM — chỉ rag-service giải")


class TenantPackage(CamelModel):
    """Gói dịch vụ doanh nghiệp đang dùng và các hạn mức trợ lý cần tới."""

    package_code: str = Field(description="Mã gói, ví dụ `ADVANCED`")
    package_name: str = Field(description="Tên gói hiện trong câu báo, ví dụ `Nâng cao`")
    ai_enabled: bool = Field(description="Gói có bật mô-đun trợ lý ảo không")
    max_ai_calls_per_month: int | None = Field(ge=0, description="Lượt hỏi tối đa mỗi tháng; `null` = không giới hạn")
    max_knowledge_chunks: int | None = Field(ge=0, description="Số đoạn tri thức tối đa; `null` = không giới hạn")
    storage_limit_gb: int | None = Field(ge=0, description="Dung lượng tối đa, GB; `null` = không giới hạn")


class TenantRuntime(CamelModel):
    """Thông số chạy của một doanh nghiệp: trạng thái, CSDL riêng, gói."""

    tenant_code: str = Field(pattern=r"^[a-z0-9-]{3,30}$", description="Mã doanh nghiệp")
    tenant_name: str = Field(description="Tên pháp lý, hiện trong câu báo doanh nghiệp bị khoá, hết hạn")
    status: TenantStatus = Field(description="Trạng thái — service Java đã tự chuyển sang hết hạn khi quá ngày")
    effective_date: date = Field(description="Ngày bắt đầu dùng dịch vụ, giờ Việt Nam")
    expire_date: date = Field(description="Ngày hết hạn, giờ Việt Nam")
    datasource: TenantDatasource = Field(description="Thông số kết nối CSDL riêng")
    package: TenantPackage = Field(description="Gói đang dùng")


class AccessProfile(CamelModel):
    """Hồ sơ quyền của người đang hỏi, dùng để kiểm quyền và lọc tài liệu được đọc."""

    user_id: int = Field(description="Mã người dùng")
    full_name: str = Field(description="Họ tên")
    status: UserStatus = Field(description="Trạng thái tài khoản; người đã xoá hoặc ẩn danh là `INACTIVE`")
    must_change_password: bool = Field(description="Phải đổi mật khẩu trước khi dùng tiếp")
    language: str = Field(pattern=r"^(vi|en)$", description="Ngôn ngữ giao diện của người dùng")
    department_id: int | None = Field(description="Đơn vị của người dùng; `null` khi chưa xếp")
    department_chain: list[int] = Field(description="Đơn vị của người dùng rồi lần lượt các đơn vị cấp trên tới gốc")
    role_ids: list[int] = Field(description="Vai trò gán trực tiếp hợp vai trò mặc định theo chức danh")
    permissions: list[str] = Field(description="Mã quyền của các vai trò trên")
    managed_department_ids: list[int] = Field(description="Các đơn vị người dùng đang làm trưởng")


class TenantRef(CamelModel):
    """Một doanh nghiệp trong danh sách doanh nghiệp có trợ lý — bộ quét bù của hàng đợi đánh chỉ mục dùng."""

    tenant_code: str = Field(pattern=r"^[a-z0-9-]{3,30}$", description="Mã doanh nghiệp")


class DirectoryDepartment(CamelModel):
    """Tên một đơn vị."""

    id: int
    name: str
    parent_id: int | None = Field(description="Đơn vị cấp trên; `null` với đơn vị gốc")


class DirectoryRole(CamelModel):
    """Tên một vai trò."""

    id: int
    name: str


class DirectoryUser(CamelModel):
    """Tên một người dùng — người đã ẩn danh trả tên đã ẩn danh."""

    id: int
    full_name: str


class Directory(CamelModel):
    """Tên theo id của đơn vị, vai trò, người dùng. Id không còn tồn tại thì không có trong danh sách."""

    departments: list[DirectoryDepartment]
    roles: list[DirectoryRole]
    users: list[DirectoryUser]

    def department_name(self, department_id: int) -> str | None:
        """Tên đơn vị; `None` khi đơn vị không còn."""
        return next((item.name for item in self.departments if item.id == department_id), None)

    def role_name(self, role_id: int) -> str | None:
        """Tên vai trò; `None` khi vai trò không còn."""
        return next((item.name for item in self.roles if item.id == role_id), None)

    def user_name(self, user_id: int) -> str | None:
        """Họ tên người dùng; `None` khi người dùng không còn."""
        return next((item.full_name for item in self.users if item.id == user_id), None)


class AttachmentStorage(CamelModel):
    """Dung lượng tệp đính kèm đơn của doanh nghiệp — tính chung hạn mức dung lượng với tài liệu tri thức."""

    total_bytes: int = Field(ge=0, description="Tổng kích thước mọi tệp đính kèm, kể cả của đơn nháp, byte")


class KnowledgeChunkUsage(CamelModel):
    """Số đoạn tri thức platform-service đã ghi cho tháng hiện tại — phục vụ màn giám sát mức dùng của nền tảng."""

    month: str = Field(pattern=r"^\d{4}-\d{2}$", description="Tháng, dạng `yyyy-MM` giờ Việt Nam")
    count: int = Field(ge=0, description="Tổng số đoạn của các tài liệu đang dùng được")


class TenantUsage(CamelModel):
    """Mức dùng của doanh nghiệp trong một tháng, kèm danh sách các tháng có số liệu."""

    month: str = Field(pattern=r"^\d{4}-\d{2}$", description="Tháng, dạng `yyyy-MM` giờ Việt Nam")
    has_data: bool = Field(description="`false` khi tháng chưa có dòng mức dùng — các số bằng 0")
    ai_call_count: int = Field(ge=0, description="Lượt hỏi trợ lý đã tính vào hạn mức trong tháng")
    knowledge_chunk_count: int = Field(ge=0, description="Số đoạn tri thức ghi lần cuối trong tháng")
    months: list[str] = Field(description="Các tháng có số liệu, mới nhất trước")


class AiCallReservation(CamelModel):
    """Kết quả giữ chỗ một lượt hỏi trong hạn mức tháng. Hết lượt không phải lỗi: `granted = false`."""

    granted: bool = Field(description="`true` khi đã giữ được chỗ — bộ đếm đã tăng 1")
    month: str = Field(pattern=r"^\d{4}-\d{2}$", description="Tháng đã giữ chỗ, `yyyy-MM` giờ Việt Nam")
    used: int = Field(ge=0, description="Số lượt đã dùng trong tháng sau lần giữ chỗ này")
    limit: int | None = Field(ge=0, description="Hạn mức lượt hỏi mỗi tháng; `null` = không giới hạn")


class AiCallRelease(CamelModel):
    """Kết quả hoàn một lượt hỏi đã giữ chỗ."""

    month: str = Field(pattern=r"^\d{4}-\d{2}$", description="Tháng được hoàn lượt")
    used: int = Field(ge=0, description="Số lượt đã dùng trong tháng sau khi hoàn")


class LlmKeyConfig(CamelModel):
    """Khoá mô hình ngôn ngữ riêng của doanh nghiệp, dạng đã mã hoá — org-service không bao giờ giải mã."""

    encrypted_key: str | None = Field(description="Khoá đã mã hoá AES-256-GCM; `null` khi dùng khoá của nền tảng")
    updated_at: datetime | None = Field(description="Mốc lưu cấu hình doanh nghiệp gần nhất; `null` khi chưa lưu")


class AuditLogEntry(CamelModel):
    """Một dòng nhật ký hoạt động của doanh nghiệp mà rag-service nhờ org-service ghi — không bao giờ chứa giá trị
    khoá."""

    actor_user_id: int | None = Field(description="Người thao tác; `null` khi hệ thống tự phát hiện (khoá hỏng)")
    action: str = Field(pattern=r"^(LLM_KEY_CHANGE|LLM_KEY_INVALID)$", description="Loại thao tác")
    target_type: str = Field(description="Loại đối tượng, ở đây luôn là `TENANT_SETTINGS`")
    target_id: str = Field(description="Khoá đối tượng dạng chuỗi")
    detail: str = Field(max_length=500, description="Mô tả thao tác bằng lời")
    ip_address: str | None = Field(description="Địa chỉ IP của người thao tác; `null` với việc nền")


class AuditLogCreated(CamelModel):
    """Kết quả ghi một dòng nhật ký hoạt động."""

    id: int = Field(description="Khoá dòng nhật ký vừa ghi")


class FormCategoryRef(CamelModel):
    """Lĩnh vực của mẫu đơn ở danh mục mẫu đơn."""

    id: int = Field(description="Khoá lĩnh vực")
    category_name: str = Field(description="Tên lĩnh vực")


class FormStructure(CamelModel):
    """Cấu trúc một phiên bản mẫu đơn đang dùng — chỉ những trường trợ lý đọc để dựng câu tìm tài liệu liên quan."""

    id: int = Field(description="Khoá phiên bản mẫu đơn")
    form_code: str = Field(description="Mã mẫu đơn — giống nhau ở mọi phiên bản")
    form_name: str = Field(description="Tên mẫu đơn")
    category: FormCategoryRef | None = Field(description="Lĩnh vực; `null` khi chưa phân loại")


class TicketPerson(CamelModel):
    """Một người nhắc tới trong đơn: người gửi, người giữ bước, người uỷ quyền."""

    id: int = Field(description="Mã người dùng")
    full_name: str = Field(description="Họ tên")


class TicketFormRef(CamelModel):
    """Mẫu đơn của một dòng danh sách đơn."""

    form_name: str = Field(description="Tên mẫu đơn")


class TicketCurrentStep(CamelModel):
    """Bước đang xử lý của đơn."""

    step_no: int = Field(ge=1, description="Số thứ tự bước, đếm từ 1")
    step_count: int = Field(ge=1, description="Tổng số bước của đơn")
    step_name: str = Field(description="Tên bước")


class TicketListRow(CamelModel):
    """Một dòng của các danh sách đơn — chỉ những trường trợ lý đọc."""

    id: int = Field(description="Khoá đơn")
    ticket_code: str | None = Field(description="Mã đơn; `null` khi còn là bản nháp")
    form: TicketFormRef = Field(description="Mẫu đơn")
    creator: TicketPerson = Field(description="Người gửi")
    submitted_at: datetime | None = Field(description="Lúc gửi; `null` khi còn là bản nháp")
    status: str = Field(description="Trạng thái đơn, ví dụ `PENDING`")
    current_step: TicketCurrentStep | None = Field(description="Bước đang xử lý; `null` khi đơn không còn bước chờ")
    assignee: TicketPerson | None = Field(description="Người đang giữ bước; `null` ở hàng đợi chung")
    due_date: datetime | None = Field(description="Hạn của bước đang xử lý")
    overdue: str | None = Field(description="`OVERDUE` quá hạn, `NEAR` sắp hạn, `null` còn hạn")
    priority: str = Field(description="Độ ưu tiên, ví dụ `NORMAL`")


class TicketCategoryRef(CamelModel):
    """Lĩnh vực của mẫu đơn."""

    category_name: str = Field(description="Tên lĩnh vực")


class TicketDetailForm(CamelModel):
    """Mẫu đơn mà đơn neo vào."""

    form_code: str = Field(description="Mã mẫu đơn")
    form_name: str = Field(description="Tên mẫu đơn")
    category: TicketCategoryRef | None = Field(description="Lĩnh vực; `null` khi chưa phân loại")


class TicketStepInfo(CamelModel):
    """Một bước của đơn."""

    id: int = Field(description="Khoá bước")
    step_no: int = Field(ge=1, description="Số thứ tự bước, đếm từ 1")
    step_name: str = Field(description="Tên bước")
    status: str = Field(description="Trạng thái bước, ví dụ `IN_PROGRESS`")
    assignee: TicketPerson | None = Field(description="Người giữ bước; `null` khi chưa giao")
    delegated_from: TicketPerson | None = Field(description="Người uỷ quyền khi bước do người được uỷ quyền xử lý")
    completed_at: datetime | None = Field(description="Lúc xong bước")
    due_date: datetime | None = Field(description="Hạn của bước")


class TicketDetailView(CamelModel):
    """Chi tiết một đơn — chỉ những trường trợ lý đọc, không đọc nội dung trường và tệp đính kèm."""

    id: int = Field(description="Khoá đơn")
    ticket_code: str | None = Field(description="Mã đơn; `null` khi còn là bản nháp")
    status: str = Field(description="Trạng thái đơn")
    priority: str = Field(description="Độ ưu tiên")
    form: TicketDetailForm = Field(description="Mẫu đơn")
    creator: TicketPerson = Field(description="Người gửi")
    submitted_at: datetime | None = Field(description="Lúc gửi")
    completed_at: datetime | None = Field(description="Lúc kết thúc; `null` khi đơn còn chạy")
    current_step_id: int | None = Field(description="Khoá bước đang xử lý")
    steps: list[TicketStepInfo] = Field(description="Mọi bước của đơn theo thứ tự")
