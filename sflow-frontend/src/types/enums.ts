/**
 * Kiểu liệt kê dùng ở từ hai feature trở lên.
 * Giá trị là CHUỖI đúng như máy chủ trả — không dùng số thứ tự.
 */

/** Ngôn ngữ giao diện — chỉ tiếng Việt và tiếng Anh. */
export const LANGUAGES = ['vi', 'en'] as const;
/** Một ngôn ngữ giao diện, lấy từ `LANGUAGES`. */
export type Language = (typeof LANGUAGES)[number];

/** Giá trị là một ngôn ngữ giao diện hợp lệ (`vi` hoặc `en`) — dùng khi đọc từ địa chỉ, bộ nhớ trình duyệt, máy chủ. */
export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Phạm vi phiên — mã đăng nhập có claim `tenant` là phạm vi doanh nghiệp, không có là phạm vi nền tảng. */
export type Scope = 'PLATFORM' | 'TENANT';

/** Trạng thái vòng đời của một doanh nghiệp — 7 giá trị. */
export type TenantStatus =
  | 'PENDING'
  | 'PROVISIONING'
  | 'PROVISION_FAILED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'TERMINATED';

/** Trạng thái tài khoản người dùng: đang hoạt động, đã nghỉ việc (xoá mềm), bị khoá. */
export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'LOCKED'] as const;
/** Một trạng thái tài khoản người dùng, lấy từ `USER_STATUSES`. */
export type UserStatus = (typeof USER_STATUSES)[number];

/** Giới tính ghi trong hồ sơ người dùng. */
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
/** Một giá trị giới tính, lấy từ `GENDERS`. */
export type Gender = (typeof GENDERS)[number];

/** Các loại thông báo trong ứng dụng — 13 giá trị, mỗi giá trị ứng với một mẫu câu thông báo. */
export const NOTIFICATION_TYPES = [
  'TICKET_ASSIGNED',
  'TICKET_APPROVED',
  'TICKET_REJECTED',
  'TICKET_REVISION',
  'DELEGATION_RECEIVED',
  'TICKET_OVERDUE',
  'ACCOUNT_CREATED',
  'INVOICE_CREATED',
  'TRANSFER_REQUESTED',
  'CANCEL_REQUESTED',
  'REQUEST_DECIDED',
  'CONFIG_WARNING',
  'TICKET_CANCELLED',
] as const;
/** Một loại thông báo, lấy từ `NOTIFICATION_TYPES`. */
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * Các loại thao tác nhạy cảm được ghi vào nhật ký hoạt động của doanh nghiệp — 17 giá trị.
 * Tài liệu đặc tả màn chỉ liệt 16 (thiếu `LLM_KEY_INVALID`); đang theo tài liệu CSDL vì đó là nguồn của kiểu dữ liệu,
 * chờ người dùng duyệt (SCR-38).
 */
export const AUDIT_ACTIONS = [
  'LOGIN',
  'LOGOUT',
  'USER_CREATE',
  'USER_IMPORT',
  'USER_LOCK',
  'USER_RESET_PASSWORD',
  'USER_EXPORT_DATA',
  'USER_ANONYMIZE',
  'ROLE_CHANGE',
  'PERMISSION_CHANGE',
  'ORG_CHANGE',
  'FORM_PUBLISH',
  'WORKFLOW_CHANGE',
  'BRANDING_CHANGE',
  'LLM_KEY_CHANGE',
  'LLM_KEY_INVALID',
  'LOG_PURGE',
] as const;
/** Một loại thao tác của nhật ký tenant, lấy từ `AUDIT_ACTIONS`. */
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Các loại cảnh báo nền tảng hiện cho quản trị viên nền tảng.
 * Tài liệu API chỉ kể năm nguồn cảnh báo, không đặt tên giá trị — tên dưới đây do giao diện tự đặt, chờ duyệt (EP-03-49).
 */
export const PLATFORM_ALERT_TYPES = [
  'TENANT_PROVISION_FAILED',
  'PAYMENT_SUSPICIOUS',
  'SECURITY_ALERT',
  'SCHEMA_UPGRADE_FAILED',
  'BACKUP_FAILED',
] as const;
/** Một loại cảnh báo nền tảng, lấy từ `PLATFORM_ALERT_TYPES`. */
export type PlatformAlertType = (typeof PLATFORM_ALERT_TYPES)[number];

/** Trạng thái một kỳ hợp đồng của doanh nghiệp. */
export const SUBSCRIPTION_STATUSES = ['PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED'] as const;
/** Một trạng thái kỳ hợp đồng, lấy từ `SUBSCRIPTION_STATUSES`. */
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Trạng thái hoá đơn. */
export const INVOICE_STATUSES = ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED'] as const;
/** Một trạng thái hoá đơn, lấy từ `INVOICE_STATUSES`. */
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Trạng thái một lần thử thanh toán qua cổng. */
export const PAYMENT_STATUSES = ['INITIATED', 'SUCCESS', 'FAILED', 'SUSPICIOUS'] as const;
/** Một trạng thái giao dịch thanh toán, lấy từ `PAYMENT_STATUSES`. */
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Bảy trạng thái vòng đời doanh nghiệp theo thứ tự hiển thị. */
export const TENANT_STATUSES = [
  'PENDING',
  'PROVISIONING',
  'PROVISION_FAILED',
  'ACTIVE',
  'SUSPENDED',
  'EXPIRED',
  'TERMINATED',
] as const satisfies readonly TenantStatus[];

/**
 * Loại thao tác của nhật ký nền tảng. 17 giá trị đầu đúng tài liệu CSDL; 6 giá trị sau là thao tác của gói dịch vụ,
 * doanh nghiệp, hoá đơn mà tài liệu CSDL chưa có — giao diện tự thêm, chờ người dùng duyệt (SCR-24).
 */
export const PLATFORM_AUDIT_ACTIONS = [
  'LOGIN',
  'LOGOUT',
  'TENANT_CREATE',
  'TENANT_SUSPEND',
  'TENANT_RESUME',
  'TENANT_TERMINATE',
  'PACKAGE_CHANGE',
  'INVOICE_CREATE',
  'PAYMENT_RECONCILE',
  'SECURITY_ALERT',
  'SCHEMA_UPGRADE',
  'BACKUP',
  'RESTORE',
  'DATA_DELETE',
  'ADMIN_CREATE',
  'ADMIN_LOCK',
  'LOG_PURGE',
  'TENANT_UPDATE',
  'TENANT_PROVISION_RETRY',
  'TENANT_PROVISION_RESET',
  'PACKAGE_CREATE',
  'PACKAGE_UPDATE',
  'INVOICE_CANCEL',
] as const;
/** Một loại thao tác của nhật ký nền tảng, lấy từ `PLATFORM_AUDIT_ACTIONS`. */
export type PlatformAuditAction = (typeof PLATFORM_AUDIT_ACTIONS)[number];

/** Trạng thái một lần nâng cấp cấu trúc dữ liệu của một doanh nghiệp. */
export const SCHEMA_UPGRADE_STATUSES = ['RUNNING', 'SUCCESS', 'FAILED'] as const;
/** Một trạng thái nâng cấp cấu trúc, lấy từ `SCHEMA_UPGRADE_STATUSES`. */
export type SchemaUpgradeStatus = (typeof SCHEMA_UPGRADE_STATUSES)[number];

/** Loại bản sao lưu: hằng ngày · bấm tay ở trang Sao lưu và phục hồi · tự sao lưu ngay trước khi phục hồi. */
export const BACKUP_TYPES = ['SCHEDULED', 'MANUAL', 'PRE_RESTORE'] as const;
/** Một loại bản sao lưu, lấy từ `BACKUP_TYPES`. */
export type BackupType = (typeof BACKUP_TYPES)[number];

/** Trạng thái bản sao lưu; `PURGED` = tệp đã bị dọn theo chính sách chỉ giữ 7 bản gần nhất. */
export const BACKUP_STATUSES = ['RUNNING', 'SUCCESS', 'FAILED', 'PURGED'] as const;
/** Một trạng thái bản sao lưu, lấy từ `BACKUP_STATUSES`. */
export type BackupStatus = (typeof BACKUP_STATUSES)[number];

/** Trạng thái tài khoản quản trị viên nền tảng. */
export type SystemAdminStatus = 'ACTIVE' | 'INACTIVE';

/** Trạng thái quy trình: nháp · đang dùng · lưu trữ. */
export const WORKFLOW_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
/** Một trạng thái quy trình, lấy từ `WORKFLOW_STATUSES`. */
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

/** Loại bước: phê duyệt (duyệt, từ chối, yêu cầu hiệu chỉnh) · thực hiện (đánh dấu hoàn tất). */
export const STEP_TYPES = ['APPROVAL', 'TASK'] as const;
/** Một loại bước, lấy từ `STEP_TYPES`. */
export type StepType = (typeof STEP_TYPES)[number];

/**
 * Cách xác định nhóm người có thể xử lý một bước: trưởng đơn vị của người gửi · người có chức danh từ một bậc trở lên ·
 * một người cụ thể · người giữ một vai trò · bất kỳ ai trong một bộ phận.
 */
export const APPROVER_TYPES = ['DEPARTMENT_MANAGER', 'RANK_THRESHOLD', 'SPECIFIC_USER', 'SPECIFIC_ROLE', 'DEPARTMENT_POOL'] as const;
/** Một cách xác định nhóm người xử lý, lấy từ `APPROVER_TYPES`. */
export type ApproverType = (typeof APPROVER_TYPES)[number];

/**
 * Luật chọn một người khi nhóm người xử lý có nhiều hơn một người: chia đều xoay vòng · ít việc nhất · hàng đợi chung ai cũng
 * nhận được · trưởng đơn vị giao tay.
 */
export const ASSIGNMENT_RULE_TYPES = ['ROUND_ROBIN', 'LOAD_BALANCING', 'QUEUE', 'MANUAL'] as const;
/** Một luật chọn, lấy từ `ASSIGNMENT_RULE_TYPES`. */
export type AssignmentRuleType = (typeof ASSIGNMENT_RULE_TYPES)[number];

/** Toán tử so sánh của điều kiện áp dụng bước. */
export const CONDITION_OPERATORS = ['EQ', 'NE', 'GT', 'GTE', 'LT', 'LTE', 'CONTAINS', 'IN'] as const;
/** Một toán tử so sánh, lấy từ `CONDITION_OPERATORS`. */
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

/** Cách nối hai điều kiện liền nhau: VÀ · HOẶC. */
export const LOGIC_OPERATORS = ['AND', 'OR'] as const;
/** Một cách nối điều kiện, lấy từ `LOGIC_OPERATORS`. */
export type LogicOperator = (typeof LOGIC_OPERATORS)[number];

/** Bảy kiểu trường của mẫu đơn. */
export const FIELD_TYPES = ['TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'CHECKBOX', 'FILE'] as const;
/** Một kiểu trường, lấy từ `FIELD_TYPES`. */
export type FieldType = (typeof FIELD_TYPES)[number];

/** Trạng thái một phiên bản mẫu đơn: nháp · đang dùng (nhân viên chọn được để gửi đơn) · đã thu hồi hoặc lưu trữ. */
export const FORM_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
/** Một trạng thái mẫu đơn, lấy từ `FORM_STATUSES`. */
export type FormStatus = (typeof FORM_STATUSES)[number];

/** Loại mẫu đơn — chỉ để gợi ý cách phân công: đơn phê duyệt · yêu cầu dịch vụ. */
export const FORM_TYPES = ['APPROVAL', 'SERVICE'] as const;
/** Một loại mẫu đơn, lấy từ `FORM_TYPES`. */
export type FormType = (typeof FORM_TYPES)[number];

/** Lý do một phiên bản mẫu đơn bị lưu trữ: người quản trị thu hồi · bị phiên bản mới thay thế khi xuất bản. */
export const FORM_ARCHIVE_REASONS = ['WITHDRAWN', 'SUPERSEDED'] as const;
/** Một lý do lưu trữ mẫu đơn, lấy từ `FORM_ARCHIVE_REASONS`. */
export type FormArchiveReason = (typeof FORM_ARCHIVE_REASONS)[number];

/** Bộ biểu tượng chọn được cho lĩnh vực mẫu đơn; `folder` là biểu tượng mặc định khi bỏ trống. */
export const FORM_CATEGORY_ICONS = [
  'folder',
  'team',
  'wallet',
  'file',
  'laptop',
  'car',
  'calendar',
  'tool',
  'shopping',
  'medicine',
  'book',
  'home',
  'safety',
  'support',
] as const;
/** Một biểu tượng lĩnh vực, lấy từ `FORM_CATEGORY_ICONS`. */
export type FormCategoryIcon = (typeof FORM_CATEGORY_ICONS)[number];

/** Trạng thái đơn: nháp · chờ xử lý · chờ hiệu chỉnh · đã duyệt · bị từ chối · đã huỷ · đã thu hồi. */
export const TICKET_STATUSES = ['DRAFT', 'PENDING', 'REVISION_REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RECALLED'] as const;
/** Một trạng thái đơn, lấy từ `TICKET_STATUSES`. */
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Tên bảy hạn mức của gói, đúng tên trường trong thân yêu cầu tạo gói. */
export const QUOTA_KEYS = [
  'maxUsers',
  'maxDepartments',
  'storageLimitGb',
  'maxFormTemplates',
  'maxTicketsPerMonth',
  'maxAiCallsPerMonth',
  'maxKnowledgeChunks',
] as const;
/** Một hạn mức, lấy từ `QUOTA_KEYS`. */
export type QuotaKey = (typeof QUOTA_KEYS)[number];

/**
 * Bốn khoảng thời gian xử lý trọn một đơn (từ lúc gửi tới lúc kết thúc), dùng ở báo cáo thời gian xử lý và bộ lọc danh sách
 * đơn: dưới 1 ngày · 1–3 ngày · 3–7 ngày · trên 7 ngày.
 */
export const PROCESSING_DURATION_BUCKETS = ['UNDER_1D', 'D1_TO_3', 'D3_TO_7', 'OVER_7D'] as const;
/** Một khoảng thời gian xử lý, lấy từ `PROCESSING_DURATION_BUCKETS`. */
export type ProcessingDurationBucket = (typeof PROCESSING_DURATION_BUCKETS)[number];

/** Trạng thái một bước của đơn: chờ tới lượt · đang xử lý · hoàn tất · đã chuyển tiếp · bỏ qua. */
export const TICKET_STEP_STATUSES = ['WAITING', 'IN_PROGRESS', 'DONE', 'FORWARDED', 'SKIPPED'] as const;
/** Một trạng thái bước của đơn, lấy từ `TICKET_STEP_STATUSES`. */
export type TicketStepStatus = (typeof TICKET_STEP_STATUSES)[number];

/** Độ ưu tiên của đơn, từ thấp tới khẩn; mặc định `NORMAL`. */
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
/** Một độ ưu tiên, lấy từ `PRIORITIES`. */
export type Priority = (typeof PRIORITIES)[number];

/** Loại hành động ghi vào nhật ký xử lý của đơn — mỗi thao tác trên đơn là một dòng, chỉ ghi thêm. */
export const APPROVAL_ACTIONS = [
  'SUBMIT',
  'RESUBMIT',
  'APPROVE',
  'REJECT',
  'REQUEST_REVISION',
  'FORWARD',
  'REASSIGN',
  'RECALL',
  'CANCEL',
  'AUTO_ASSIGN',
  'CLAIM',
  'TRANSFER_REQUEST',
  'CANCEL_REQUEST',
  'REQUEST_DECLINED',
  'RELEASE',
] as const;
/** Một loại hành động trên đơn, lấy từ `APPROVAL_ACTIONS`. */
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

/** Nguồn sinh một bước của đơn: theo quy trình · do người xử lý chuyển tiếp · do uỷ quyền. */
export const STEP_CREATED_FROM = ['RULE', 'MANUAL_FORWARD', 'DELEGATION'] as const;
/** Một nguồn sinh bước, lấy từ `STEP_CREATED_FROM`. */
export type StepCreatedFrom = (typeof STEP_CREATED_FROM)[number];

/** Trạng thái đề nghị huỷ đơn và đề nghị chuyển việc: đang chờ · chấp thuận · từ chối · tự huỷ do đơn đã kết thúc. */
export const REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
/** Một trạng thái đề nghị, lấy từ `REQUEST_STATUSES`. */
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/**
 * Thao tác người xem làm được trên đơn ngay lúc này — máy chủ trả kèm chi tiết đơn, giao diện chỉ hiện nút có trong danh
 * sách, không tự suy điều kiện.
 */
export const TICKET_ACTIONS = [
  'APPROVE',
  'REJECT',
  'REQUEST_REVISION',
  'FORWARD',
  'REASSIGN',
  'RECALL',
  'CANCEL_REQUEST',
  'TRANSFER_REQUEST',
  'RESUBMIT',
  'CLAIM',
  'RELEASE',
  'ADD_ATTACHMENT',
] as const;
/** Một thao tác trên đơn, lấy từ `TICKET_ACTIONS`. */
export type TicketAction = (typeof TICKET_ACTIONS)[number];

/** Trạng thái xử lý tài liệu tri thức: chờ xử lý · đang xử lý · dùng được · lỗi. */
export const DOC_STATUSES = ['UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED'] as const;
/** Một trạng thái tài liệu tri thức, lấy từ `DOC_STATUSES`. */
export type DocStatus = (typeof DOC_STATUSES)[number];

/** Phạm vi được đọc một tài liệu tri thức: toàn doanh nghiệp · một đơn vị và các đơn vị con · một vai trò. */
export const DOC_SCOPE_TYPES = ['ALL', 'DEPARTMENT', 'ROLE'] as const;
/** Một loại phạm vi tài liệu, lấy từ `DOC_SCOPE_TYPES`. */
export type DocScopeType = (typeof DOC_SCOPE_TYPES)[number];

/** Bốn loại tệp kho tri thức nhận. */
export const KNOWLEDGE_FILE_TYPES = ['PDF', 'DOCX', 'TXT', 'XLSX'] as const;
/** Một loại tệp tri thức, lấy từ `KNOWLEDGE_FILE_TYPES`. */
export type KnowledgeFileType = (typeof KNOWLEDGE_FILE_TYPES)[number];

/** Năm giai đoạn đánh chỉ mục một tài liệu, theo thứ tự: đọc chữ · chia đoạn · nhúng · ghi chỉ mục · kích hoạt. */
export const KNOWLEDGE_STAGES = ['EXTRACT', 'CHUNK', 'EMBED', 'INDEX', 'ACTIVATE'] as const;
/** Một giai đoạn đánh chỉ mục, lấy từ `KNOWLEDGE_STAGES`. */
export type KnowledgeStage = (typeof KNOWLEDGE_STAGES)[number];

/**
 * Lý do một tài liệu xử lý lỗi: bản quét ảnh không có chữ · vượt trần số đoạn của gói · hết số lần thử · vượt số trang hoặc
 * số dòng.
 */
export const KNOWLEDGE_FAILURE_REASONS = ['SCANNED', 'CHUNK_LIMIT', 'RETRY_EXHAUSTED', 'TOO_LARGE', 'UNREADABLE'] as const;
/** Một lý do lỗi tài liệu, lấy từ `KNOWLEDGE_FAILURE_REASONS`. */
export type KnowledgeFailureReason = (typeof KNOWLEDGE_FAILURE_REASONS)[number];

/** Nguồn khoá dịch vụ mô hình ngôn ngữ: khoá của nền tảng · khoá riêng của doanh nghiệp. */
export const LLM_KEY_MODES = ['PLATFORM_KEY', 'TENANT_KEY'] as const;
/** Một nguồn khoá, lấy từ `LLM_KEY_MODES`. */
export type LlmKeyMode = (typeof LLM_KEY_MODES)[number];

/** Người gửi một tin nhắn hỏi đáp: người hỏi · trợ lý. */
export const SENDER_TYPES = ['USER', 'ASSISTANT'] as const;
/** Một người gửi tin nhắn, lấy từ `SENDER_TYPES`. */
export type SenderType = (typeof SENDER_TYPES)[number];

/** Đánh giá một câu trả lời của trợ lý: hữu ích · không hữu ích. */
export const MESSAGE_RATINGS = ['HELPFUL', 'NOT_HELPFUL'] as const;
/** Một đánh giá câu trả lời, lấy từ `MESSAGE_RATINGS`. */
export type MessageRating = (typeof MESSAGE_RATINGS)[number];

/**
 * Loại câu trả lời của trợ lý — quyết cách hiện: có nguồn tài liệu · tra cứu đơn · từ chối (không có căn cứ hoặc yêu cầu
 * ngoài khả năng) · lời chào (không tính lượt).
 */
export const ANSWER_KINDS = ['SOURCED', 'TICKET_LOOKUP', 'REFUSED', 'GREETING'] as const;
/** Một loại câu trả lời, lấy từ `ANSWER_KINDS`. */
export type AnswerKind = (typeof ANSWER_KINDS)[number];

/**
 * Bốn hàm tra cứu đơn chỉ đọc của trợ lý: đơn của tôi · chi tiết một đơn · việc đang chờ tôi xử lý · đơn của đơn vị tôi phụ
 * trách. Không có hàm ghi nào.
 */
export const ASSISTANT_FUNCTIONS = ['MY_TICKETS', 'TICKET_DETAIL', 'MY_PENDING_STEPS', 'DEPARTMENT_TICKETS'] as const;
/** Một hàm tra cứu, lấy từ `ASSISTANT_FUNCTIONS`. */
export type AssistantFunction = (typeof ASSISTANT_FUNCTIONS)[number];
