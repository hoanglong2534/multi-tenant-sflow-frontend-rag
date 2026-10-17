/**
 * MÔ HÌNH DỮ LIỆU MOCK theo DATABASE-PER-TENANT — đúng ranh giới cô lập của kiến trúc thật:
 * - `master`: chỉ thứ nhà vận hành nền tảng sở hữu — danh sách tenant, hợp đồng, tài khoản System Admin.
 * - `tenantDbs[mã]`: MỖI doanh nghiệp một vùng dữ liệu riêng — cấu hình tự quản, cơ cấu tổ chức, người dùng,
 *   thông báo, nhật ký. Không bản ghi nào trong vùng tenant mang mã tenant: ranh giới chính là vùng dữ liệu.
 * Bộ mock phạm vi tenant chỉ chạm vùng của tenant trong mã thông báo, qua `tenantSession()` ở tenantContext.ts.
 */
import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import type {
  ApproverType,
  AssignmentRuleType,
  AuditAction,
  BackupStatus,
  BackupType,
  ConditionOperator,
  FieldType,
  FormArchiveReason,
  FormStatus,
  FormType,
  Gender,
  InvoiceStatus,
  Language,
  LogicOperator,
  NotificationType,
  PaymentStatus,
  PlatformAuditAction,
  SchemaUpgradeStatus,
  StepType,
  SubscriptionStatus,
  SystemAdminStatus,
  TenantStatus,
  UserStatus,
  WorkflowStatus,
} from '@/types/enums';
import type { FieldValidation } from '@/types/form';

/** Mật khẩu chung của mọi tài khoản mẫu — chỉ đúng ở chế độ mock. */
export const MOCK_PASSWORD = 'Sflow@2026';

// ─── Master DB ────────────────────────────────────────────────────────────────────────────────────────

/**
 * Bảy hạn mức của một gói. `null` = không giới hạn.
 * Tài liệu CSDL và tài liệu API mới có 6 cột — trần số đoạn tri thức chưa có cột, đã duyệt giữ (SCR-12).
 */
export interface MockPackageQuotas {
  /** Số người dùng tối đa. */
  maxUsers: number | null;
  /** Số đơn vị tổ chức tối đa. */
  maxDepartments: number | null;
  /** Dung lượng lưu trữ tối đa, đơn vị GB. */
  storageLimitGb: number | null;
  /** Số mẫu đơn được xuất bản tối đa. */
  maxFormTemplates: number | null;
  /** Số đơn mỗi tháng tối đa. */
  maxTicketsPerMonth: number | null;
  /** Số lượt gọi trợ lý ảo mỗi tháng; 0 = gói không có trợ lý ảo. */
  maxAiCallsPerMonth: number | null;
  /** Trần số đoạn tri thức; 0 = gói không có kho tri thức. */
  maxKnowledgeChunks: number | null;
}

/** Một dòng Master `service_packages` — gói dịch vụ. */
export interface MockPackage extends MockPackageQuotas {
  /** Khoá gói. */
  id: number;
  /** Mã gói, chữ hoa — không sửa sau lần lưu đầu. */
  packageCode: string;
  /** Tên gói. */
  packageName: string;
  /** Mô tả ngắn; `null` khi bỏ trống. */
  description: string | null;
  /** Mô-đun được bật (`features_json`). */
  features: ModuleFlags;
  /** Số nhân CPU — chỉ là thông số ghi trên hợp đồng, hệ thống không giới hạn thật. */
  cpuLimitCores: number | null;
  /** RAM, đơn vị MB — chỉ là thông số ghi trên hợp đồng. */
  ramLimitMb: number | null;
  /** Giá một chu kỳ, VND, số nguyên. */
  price: number;
  /** Độ dài một chu kỳ, đơn vị tháng. */
  durationMonths: number;
  /** `true` = đang bán, `false` = ngừng bán. */
  isActive: boolean;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Sáu bước con của lần khởi tạo doanh nghiệp. */
export type ProvisionStepName = 'CREATE_DATABASE' | 'CREATE_DB_USER' | 'MIGRATE' | 'SEED_CATALOG' | 'CREATE_ADMIN' | 'ACTIVATE';

/** Trạng thái một bước con. */
export type ProvisionStepState = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';

/** Một bước con đã lưu của lần khởi tạo. */
export interface MockProvisionStep {
  /** Tên bước. */
  name: ProvisionStepName;
  /** Trạng thái hiện tại. */
  state: ProvisionStepState;
  /** Thời gian chạy, mili giây; `null` khi chưa chạy xong. */
  durationMs: number | null;
}

/** Tiến trình khởi tạo đang lưu của một doanh nghiệp — giả lập máy trạng thái chạy tiếp được từ bước lỗi. */
export interface MockProvisionRun {
  /** Lúc lần chạy hiện tại bắt đầu, mili giây. */
  startedAt: number;
  /** Chạy từ bước thứ mấy (đếm từ 0) — chạy lại từ bước lỗi thì bỏ qua các bước đã xong. */
  startIndex: number;
  /** Sáu bước con. */
  steps: MockProvisionStep[];
  /** Bước sẽ hỏng ở lần chạy này (đầu dò thử nhánh lỗi); `null` = chạy trơn. */
  failAt: ProvisionStepName | null;
  /** Tên đăng nhập của quản trị đầu tiên sẽ tạo. */
  adminUsername: string;
  /** Họ tên quản trị đầu tiên. */
  adminFullName: string;
}

/** Một dòng Master `tenants`. Nhận diện tự quản (logo, màu) nằm ở vùng dữ liệu doanh nghiệp, không ở đây. */
export interface MockTenant {
  /** Khoá doanh nghiệp — dùng trên đường dẫn chi tiết doanh nghiệp `/admin/tenants/:tenantId`. */
  id: number;
  /** Mã doanh nghiệp trên đường dẫn đăng nhập, ví dụ `bcphong` — không sửa sau khi kích hoạt. */
  code: string;
  /** Tên pháp lý (`tenants.tenant_name`). */
  name: string;
  /** Mã số thuế; `null` khi bỏ trống. */
  taxCode: string | null;
  /** Thư điện tử của quản trị doanh nghiệp — nhận thư báo khởi tạo hoàn tất và thư hoá đơn. */
  adminEmail: string;
  /** Điện thoại; `null` khi bỏ trống. */
  phone: string | null;
  /** Địa chỉ; `null` khi bỏ trống. */
  address: string | null;
  /** Ngôn ngữ thư nền tảng gửi doanh nghiệp. */
  defaultLanguage: Language;
  /** Trạng thái vòng đời. */
  status: TenantStatus;
  /** Gói đang áp dụng. */
  packageId: number;
  /** Ngày hợp đồng bắt đầu hiệu lực, dạng `yyyy-MM-dd`. */
  effectiveDate: string;
  /** Ngày hợp đồng hết hạn, dạng `yyyy-MM-dd`. */
  expireDate: string;
  /** Máy chủ cơ sở dữ liệu. */
  dbHost: string;
  /** Cổng cơ sở dữ liệu. */
  dbPort: number;
  /** Tên vùng dữ liệu, dạng `tenant_<mã>`. */
  dbName: string;
  /** Tài khoản truy cập CSDL. Mật khẩu không bao giờ lộ ra ngoài nên mock không lưu. */
  dbUser: string;
  /** Phiên bản cấu trúc; `null` khi khởi tạo chưa xong. */
  schemaVersion: string | null;
  /** Lý do khởi tạo lỗi, nêu bước lỗi; `null` khi không lỗi. */
  provisionError: string | null;
  /** Tiến trình khởi tạo gần nhất; `null` với tenant seed sẵn. */
  provision: MockProvisionRun | null;
  /** Lúc chấm dứt, chuỗi ISO 8601; `null` khi chưa chấm dứt. */
  terminatedAt: string | null;
  /** Lúc vùng dữ liệu bị xoá sau chấm dứt; `null` khi còn dữ liệu. */
  dataDeletedAt: string | null;
  /** `true` để giả lập CSDL không kết nối được → 503. */
  unreachable: boolean;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Trạng thái đăng nhập của một tài khoản — dùng chung cho người dùng tenant và System Admin. */
export interface MockAccountState {
  /** Mật khẩu dạng thô — chỉ ở mock; máy chủ thật lưu băm. */
  password: string;
  /** Số lần nhập sai mật khẩu liên tiếp (khoá tạm khi chạm 5). */
  failedAttempts: number;
  /** Khoá tạm tới mốc này, tính bằng mili giây; `null` = không bị khoá tạm. */
  lockedUntil: number | null;
  /** `true` khi phải đổi mật khẩu ở lần đăng nhập kế tiếp. */
  mustChangePassword: boolean;
}

/** Một tài khoản System Admin trong Master DB. */
export interface MockSystemAdmin extends MockAccountState {
  /** Khoá tài khoản. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** Họ và tên. */
  fullName: string;
  /** Thư điện tử. */
  email: string;
  /** Tài khoản còn dùng được hay đã ngừng. */
  status: SystemAdminStatus;
  /** Lần đăng nhập gần nhất, chuỗi ISO 8601; `null` = chưa đăng nhập lần nào. */
  lastLoginAt: string | null;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Một dòng Master `tenant_subscriptions` — kỳ hợp đồng. Mỗi lần gia hạn, đổi gói tạo dòng mới. */
export interface MockSubscription {
  /** Khoá kỳ hợp đồng. */
  id: number;
  /** Tenant của kỳ. */
  tenantId: number;
  /** Gói của kỳ. */
  packageId: number;
  /** Ngày bắt đầu, dạng `yyyy-MM-dd`. */
  startDate: string;
  /** Ngày kết thúc, dạng `yyyy-MM-dd`. */
  endDate: string;
  /** Giá chốt lúc ký, VND — không đổi khi bảng giá đổi. */
  price: number;
  /** Trạng thái kỳ. */
  status: SubscriptionStatus;
  /** Ghi chú; `null` khi bỏ trống. */
  note: string | null;
  /** Thời điểm tạo, chuỗi ISO 8601 — thứ tự kỳ đếm theo cột này. */
  createdAt: string;
}

/** Một dòng Master `tenant_usages` — mức sử dụng của doanh nghiệp trong một tháng. */
export interface MockUsage {
  /** Tenant. */
  tenantId: number;
  /** Tháng thống kê, dạng `yyyy-MM`. */
  periodMonth: string;
  /** Số người dùng. */
  userCount: number;
  /** Số đơn vị tổ chức. */
  departmentCount: number;
  /** Dung lượng đã dùng, đơn vị MB (hạn mức tính bằng GB). */
  storageUsedMb: number;
  /** Số mẫu đơn đã xuất bản. */
  formTemplateCount: number;
  /** Số đơn trong tháng. */
  ticketCount: number;
  /** Số lượt gọi trợ lý ảo trong tháng. */
  aiCallCount: number;
  /** Số đoạn tri thức đang lưu. */
  knowledgeChunkCount: number;
  /** Lần cập nhật cuối, chuỗi ISO 8601. */
  updatedAt: string;
}

/** Một thư đã "gửi" — mock không gửi thư thật, chỉ lưu lại để kiểm. */
export interface MockMail {
  /** Mã mẫu thư, ví dụ `MAIL-01` (thư báo khởi tạo doanh nghiệp hoàn tất). */
  template: string;
  /** Người nhận. */
  to: string;
  /** Tiêu đề. */
  subject: string;
  /** Lúc gửi, chuỗi ISO 8601. */
  sentAt: string;
}

/** Một dòng `system_audit_logs` — nhật ký nền tảng, chỉ ghi thêm. */
export interface MockPlatformAuditLog {
  /** Khoá dòng nhật ký. */
  id: number;
  /** System Admin thực hiện; `null` khi do hệ thống tự chạy. */
  actorAdminId: number | null;
  /** Doanh nghiệp bị tác động; `null` với thao tác không gắn tenant (đăng nhập, gói, tài khoản quản trị). */
  tenantId: number | null;
  /** Loại thao tác, ví dụ `TENANT_SUSPEND`, `PACKAGE_CHANGE`. */
  action: PlatformAuditAction;
  /** Loại đối tượng, ví dụ `TENANT`, `PACKAGE`. */
  targetType: string;
  /** Mã đối tượng. */
  targetId: string;
  /** Nội dung, ví dụ lý do tạm khoá hoặc trạng thái *trước → sau*. */
  detail: string | null;
  /** Địa chỉ IP của người thực hiện; `null` với thao tác của hệ thống. */
  ipAddress: string | null;
  /** Lúc ghi, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bộ đếm khoá chính của Master DB. */
export interface MasterSequences {
  /** Khoá gói cấp gần nhất. */
  package: number;
  /** Khoá tenant cấp gần nhất. */
  tenant: number;
  /** Khoá kỳ hợp đồng cấp gần nhất. */
  subscription: number;
  /** Khoá dòng nhật ký nền tảng cấp gần nhất. */
  platformAuditLog: number;
  /** Khoá hoá đơn cấp gần nhất. */
  invoice: number;
  /** Khoá giao dịch thanh toán cấp gần nhất. */
  paymentTransaction: number;
  /** Khoá tài khoản System Admin cấp gần nhất. */
  systemAdmin: number;
  /** Khoá dòng nâng cấp cấu trúc cấp gần nhất. */
  schemaUpgrade: number;
  /** Khoá bản sao lưu cấp gần nhất. */
  backup: number;
}

/** Bảng `invoices` — hoá đơn của một kỳ hợp đồng. */
export interface MockInvoice {
  /** Khoá hoá đơn. */
  id: number;
  /** Số hoá đơn duy nhất toàn nền tảng, dạng `HD-yyyyMM-nnnn`. */
  invoiceNo: string;
  /** Doanh nghiệp — lưu trùng từ kỳ hợp đồng để lọc theo doanh nghiệp không phải nối bảng. */
  tenantId: number;
  /** Kỳ hợp đồng được thu. */
  subscriptionId: number;
  /** Số tiền phải thu, VND, làm tròn tới đồng. */
  amount: number;
  /** Ngày lập, dạng `yyyy-MM-dd`. */
  issueDate: string;
  /** Hạn thanh toán, dạng `yyyy-MM-dd`. */
  dueDate: string;
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
  /** Mốc thanh toán thành công, chuỗi ISO 8601; `null` khi chưa thu. */
  paidAt: string | null;
  /** Mốc tạo, chuỗi ISO 8601 — doanh nghiệp tự kéo thông báo hoá đơn mới theo cột này. */
  createdAt: string;
}

/** Bảng `payment_transactions` — một lần thử thanh toán qua cổng. */
export interface MockPaymentTransaction {
  /** Khoá giao dịch. */
  id: number;
  /** Hoá đơn của giao dịch. */
  invoiceId: number;
  /** Mã giao dịch hệ thống sinh, duy nhất — nhờ đó cổng gọi ngược lặp lại cũng không ghi sổ hai lần. */
  txnRef: string;
  /** Mã giao dịch của cổng; `null` khi cổng chưa phản hồi. */
  gatewayTxnNo: string | null;
  /** Số tiền giao dịch, VND. */
  amount: number;
  /** Mã ngân hàng; `null` khi người dùng chọn ở cổng. */
  bankCode: string | null;
  /** Mã kết quả cổng trả về, ví dụ `00`, `24`; `null` khi chưa có. */
  responseCode: string | null;
  /** Trạng thái giao dịch. */
  status: PaymentStatus;
  /** Nguyên văn phản hồi của cổng, để đối soát ở chi tiết hoá đơn; `null` khi chưa có. */
  rawResponse: string | null;
  /** Thời điểm thanh toán theo cổng, chuỗi ISO 8601; `null` khi chưa có. */
  payDate: string | null;
  /** Mốc tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Một lần gọi ngược đã hẹn giờ của cổng thanh toán giả — CHỈ có ở mock, để thử ca "gọi ngược chậm" ở trang kết quả. */
export interface MockQueuedIpn {
  /** Tham số `vnp_*` cổng sẽ gửi. */
  params: Record<string, string>;
  /** Thời điểm cổng gọi ngược, chuỗi ISO 8601. */
  dueAt: string;
}

/** Lỗi định sẵn của một lần nâng cấp giả lập — tới mốc kết thúc thì ghi vào dòng nâng cấp. */
export interface MockUpgradeFailure {
  /** Tên kịch bản migration bị lỗi, ví dụ `V4__add_sla_hours.sql`. */
  script: string;
  /** Thông điệp lỗi cụ thể hiện ở trang Nâng cấp cấu trúc dữ liệu. */
  message: string;
}

/**
 * Bảng `tenant_schema_upgrades` — kết quả của MỘT doanh nghiệp trong MỘT lần nâng cấp.
 * Mock dựng sẵn mọi dòng của lần chạy với mốc bắt đầu nối tiếp nhau; dòng chỉ "hiện ra" khi tới `startedAt`.
 */
export interface MockSchemaUpgrade {
  /** Khoá dòng. */
  id: number;
  /** Mã UUID gom các dòng của một lần chạy hàng loạt. */
  runCode: string;
  /** Tenant được nâng cấp. */
  tenantId: number;
  /** Phiên bản trước khi chạy; `null` khi tenant chưa khởi tạo xong. */
  fromVersion: string | null;
  /** Phiên bản đích. */
  targetVersion: string;
  /** Phiên bản thực tế sau khi chạy; lỗi thì bằng `fromVersion`; `null` khi đang chạy. */
  toVersion: string | null;
  /** Trạng thái. */
  status: SchemaUpgradeStatus;
  /** Kịch bản bị lỗi; `null` khi không lỗi. */
  failedScript: string | null;
  /** Thông điệp lỗi; `null` khi không lỗi. */
  errorMessage: string | null;
  /** Lúc bắt đầu, chuỗi ISO 8601 — có thể nằm ở tương lai với dòng đang xếp hàng. */
  startedAt: string;
  /** Lúc kết thúc, chuỗi ISO 8601; `null` khi đang chạy. */
  finishedAt: string | null;
  /** Thời gian chạy, mili giây; `null` khi đang chạy. */
  durationMs: number | null;
  /** System Admin bấm chạy; `null` khi do hệ thống. */
  triggeredByAdminId: number | null;
  /** Chỉ mock: mốc kết thúc dự kiến, mili giây. */
  plannedEndAt: number;
  /** Chỉ mock: lỗi sẽ ghi khi tới mốc; `null` = chạy trơn. */
  plannedFailure: MockUpgradeFailure | null;
}

/** Bảng `tenant_backups` — một bản sao lưu của một doanh nghiệp. */
export interface MockBackup {
  /** Khoá bản sao lưu. */
  id: number;
  /** Tenant được sao lưu. */
  tenantId: number;
  /** Hằng ngày · bấm tay · tự sao lưu trước khi phục hồi. */
  backupType: BackupType;
  /** Trạng thái; `PURGED` = tệp đã bị dọn. */
  status: BackupStatus;
  /** Tên tệp, ví dụ `bcphong_20261015T0200Z.sql`; `null` khi sao lưu lỗi. */
  fileName: string | null;
  /** Kích thước tệp, byte; `null` khi sao lưu lỗi. */
  fileSizeBytes: number | null;
  /** Phiên bản cấu trúc trong tệp. */
  schemaVersion: string | null;
  /** Lỗi sao lưu; `null` khi không lỗi. */
  errorMessage: string | null;
  /** Lúc bắt đầu, chuỗi ISO 8601. */
  startedAt: string;
  /** Lúc kết thúc, chuỗi ISO 8601; `null` khi đang chạy. */
  finishedAt: string | null;
  /** System Admin bấm sao lưu; `null` = bộ định thời hằng ngày. */
  createdByAdminId: number | null;
  /** Chỉ mock: bản chụp vùng dữ liệu lúc sao lưu — thay cho tệp `pg_dump`; `null` khi lỗi hoặc đã dọn. */
  snapshot: TenantDb | null;
}

/** Tệp bản sao vừa tải lên để phục hồi — giữ tạm 30 phút. Chỉ có ở mock, không phải bảng thật. */
export interface MockRestoreUpload {
  /** Mã tệp tải lên, gửi lại khi bấm phục hồi. */
  uploadId: string;
  /** Tenant đích đã chọn lúc tải lên. */
  tenantId: number;
  /** Tên tệp đã tải lên — ghi vào nhật ký `RESTORE`. */
  fileName: string;
  /** Thời điểm sao lưu ghi trong tệp, chuỗi ISO 8601. */
  backedUpAt: string;
  /** Phiên bản cấu trúc ghi trong tệp; `null` khi trống. */
  schemaVersion: string | null;
  /** Bản chụp vùng dữ liệu đọc từ tệp. */
  snapshot: TenantDb;
  /** Hết hạn giữ tạm, mili giây. */
  expiresAt: number;
}

/** Toàn bộ Master DB. */
export interface MasterDb {
  /** Tài khoản System Admin. */
  systemAdmins: MockSystemAdmin[];
  /** Gói dịch vụ. */
  packages: MockPackage[];
  /** Danh sách tenant. */
  tenants: MockTenant[];
  /** Kỳ hợp đồng của mọi tenant. */
  subscriptions: MockSubscription[];
  /** Mức sử dụng theo tháng của mọi tenant. */
  usages: MockUsage[];
  /** Thư đã gửi (giả lập). */
  mailOutbox: MockMail[];
  /** Nhật ký nền tảng. */
  platformAuditLogs: MockPlatformAuditLog[];
  /** Hoá đơn của mọi tenant. */
  invoices: MockInvoice[];
  /** Các lần thử thanh toán của mọi hoá đơn. */
  paymentTransactions: MockPaymentTransaction[];
  /** Lần gọi ngược đang chờ của cổng giả — không phải bảng thật. */
  gatewayQueue: MockQueuedIpn[];
  /** Kết quả nâng cấp cấu trúc của từng tenant trong từng lần chạy. */
  schemaUpgrades: MockSchemaUpgrade[];
  /** Bản sao lưu của mọi tenant. */
  backups: MockBackup[];
  /** Tệp bản sao đang giữ tạm chờ phục hồi — không phải bảng thật. */
  restoreUploads: MockRestoreUpload[];
  /** Bộ đếm khoá chính. */
  seq: MasterSequences;
}

// ─── Tenant DB ────────────────────────────────────────────────────────────────────────────────────────

/** Bảng `tenant_settings` — cấu hình do quản trị doanh nghiệp tự quản (logo, màu, tên hiển thị…). */
export interface MockTenantSettings {
  /** Tên hiển thị; `null` thì dùng tên pháp lý ở Master. */
  displayName: string | null;
  /** Màu chủ đạo dạng `#RRGGBB`; `null` thì dùng màu mặc định của nền tảng. */
  primaryColor: string | null;
  /**
   * Địa chỉ logo; `null` khi chưa tải logo. Ở mock là địa chỉ giả `mock-logo:…` — nội dung ảnh lưu ở khoá riêng
   * (imageStore.ts) để dữ liệu mock chính không phình theo ảnh.
   */
  logoUrl: string | null;
  /** Ngôn ngữ mặc định của màn đăng nhập. */
  defaultLanguage: Language;
}

/** Bảng `org_levels` — một cấp của cây tổ chức do doanh nghiệp tự đặt tên. */
export interface MockOrgLevel {
  /** Khoá cấp. */
  id: number;
  /** Thứ tự cấp, 1 → 5; số nhỏ là cấp cao, cấp 1 là cấp gốc mang tên doanh nghiệp. */
  levelOrder: number;
  /** Tên cấp, ví dụ `Phòng ban`. */
  name: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
}

/** Bảng `departments` — một đơn vị trong cây tổ chức. */
export interface MockDepartment {
  /** Khoá đơn vị. */
  id: number;
  /** Mã đơn vị, ví dụ `KD` — không sửa sau khi lưu. */
  code: string;
  /** Tên đơn vị. */
  name: string;
  /** Mô tả chức năng; `null` khi bỏ trống. */
  description: string | null;
  /** Cấp của đơn vị (khoá `org_levels`) — đổi thứ tự cấp không phải sửa đơn vị. */
  levelId: number;
  /** Đơn vị cha; `null` với đơn vị gốc. */
  parentId: number | null;
  /** Trưởng đơn vị; `null` khi chưa gán. */
  managerId: number | null;
  /** Phó đơn vị; `null` khi chưa gán. */
  deputyManagerId: number | null;
}

/** Bảng `positions` — một chức danh kèm thứ bậc. */
export interface MockPosition {
  /** Khoá chức danh. */
  id: number;
  /** Mã chức danh, chữ hoa — không sửa sau khi lưu. */
  code: string;
  /** Tên chức danh. */
  name: string;
  /** Thứ bậc 1 → 99; số nhỏ là bậc cao. Nhiều chức danh được cùng bậc. */
  rankLevel: number;
  /** Đơn vị áp dụng; `null` = dùng chung toàn doanh nghiệp. */
  departmentId: number | null;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Vai trò tự gán cho người được đặt vào chức danh này (bảng `position_roles`). */
  defaultRoleIds: number[];
}

/** Bảng `roles` — vai trò của doanh nghiệp, kèm tập quyền (bảng `role_permissions`). */
export interface MockRole {
  /** Khoá vai trò. */
  id: number;
  /** Mã vai trò, chữ hoa — không sửa sau khi lưu. */
  code: string;
  /** Tên vai trò. */
  name: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** `true` với vai trò hệ thống Quản trị doanh nghiệp — giữ đủ mọi quyền, không sửa, không xoá được. */
  isSystem: boolean;
  /** Tập mã quyền của vai trò, chỉ gồm mã trong danh mục quyền cố định. */
  permissionCodes: PermissionCode[];
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Một người dùng trong vùng dữ liệu của tenant. */
export interface MockUser extends MockAccountState {
  /** Khoá người dùng — chỉ duy nhất trong tenant đó; hai tenant có thể cùng có người dùng số 1. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** Họ và tên. */
  fullName: string;
  /** Thư điện tử. */
  email: string;
  /** Trạng thái tài khoản. */
  status: UserStatus;
  /** Khoá các vai trò đang giữ (bảng `user_roles`) — quyền hiệu lực là hợp tập quyền của các vai trò này. */
  roleIds: number[];
  /** Đơn vị đang thuộc; `null` khi chưa xếp đơn vị. */
  departmentId: number | null;
  /** Chức danh đang giữ; `null` khi chưa xếp chức danh. */
  positionId: number | null;
  /** Ngôn ngữ giao diện người này chọn. */
  language: Language;
  /** Lúc xác nhận thông báo xử lý dữ liệu cá nhân; `null` = chưa xác nhận. */
  privacyAckAt: string | null;
  /** Số điện thoại; `null` khi bỏ trống. */
  phone: string | null;
  /** Giới tính; `null` khi bỏ trống. */
  gender: Gender | null;
  /** Ngày sinh, dạng `yyyy-MM-dd`; `null` khi bỏ trống. */
  dob: string | null;
  /**
   * Địa chỉ ảnh đại diện; `null` khi chưa có. Ở mock là địa chỉ giả `mock-avatar:…` — nội dung ảnh lưu ở khoá riêng
   * (imageStore.ts).
   */
  avatarUrl: string | null;
  /** Lần đăng nhập gần nhất, chuỗi ISO 8601; `null` = chưa đăng nhập lần nào. */
  lastLoginAt: string | null;
  /** Lúc xoá mềm hoặc ẩn danh, chuỗi ISO 8601; `null` = còn trong danh sách nhân viên. */
  deletedAt: string | null;
  /** Thời điểm tạo tài khoản, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bảng `notifications` — thông báo trong ứng dụng của người dùng. */
export interface MockNotification {
  /** Khoá thông báo. */
  id: number;
  /** Người nhận. */
  userId: number;
  /** Loại thông báo. */
  type: NotificationType;
  /** Số hoá đơn ở Master, lưu dạng chuỗi chứ không phải khoá ngoại (hai CSDL khác nhau); `null` với loại khác. */
  refCode: string | null;
  /** Tiêu đề đã dựng sẵn. */
  title: string;
  /** Nội dung đã dựng sẵn. */
  content: string;
  /** Đường dẫn tới đối tượng, tính từ gốc cây tenant; `null` = không nhấp được. */
  link: string | null;
  /** `true` khi đã đọc. */
  isRead: boolean;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bảng `tenant_audit_logs` — nhật ký hoạt động của doanh nghiệp, chỉ ghi thêm, không sửa, không xoá. */
export interface MockAuditLog {
  /** Khoá dòng nhật ký. */
  id: number;
  /** Người thực hiện; `null` khi do hệ thống tự chạy. */
  actorUserId: number | null;
  /** Loại thao tác. */
  action: AuditAction;
  /** Loại đối tượng bị tác động, ví dụ `USER`, `ROLE`; `null` khi thao tác không nhắm đối tượng nào. */
  targetType: string | null;
  /** Mã của đối tượng bị tác động. */
  targetId: string | null;
  /** Tên đối tượng lúc tra cứu; `null` = đối tượng đã bị xoá, dòng nhật ký vẫn giữ. */
  targetLabel: string | null;
  /** Nội dung thay đổi dạng *trước → sau*. */
  detail: string | null;
  /** Địa chỉ IP của người thực hiện; `null` với thao tác của hệ thống. */
  ipAddress: string | null;
  /** Thời điểm ghi, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bảng `workflows` — định nghĩa quy trình. Không đánh phiên bản: đơn chạy trên bản sao bước của riêng nó. */
export interface MockWorkflow {
  /** Khoá quy trình. */
  id: number;
  /** Mã quy trình, chữ hoa — không sửa sau khi lưu. */
  workflowCode: string;
  /** Tên quy trình. */
  workflowName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Trạng thái: nháp, đang dùng, lưu trữ. */
  status: WorkflowStatus;
  /** Người tạo quy trình. */
  createdBy: number;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
  /** Lần sửa gần nhất, chuỗi ISO 8601. */
  updatedAt: string;
}

/**
 * Bảng `workflow_steps` — một bước của quy trình, nối tiếp nhau theo `stepOrder`. Phân công hai chiều: `approverType` và các
 * ô đi kèm xác định nhóm người có thể xử lý; `assignmentRuleType` chọn một người khi nhóm có nhiều hơn một người.
 * Không có cờ "bước cuối" — bước cuối của mỗi đơn đổi theo dữ liệu người gửi điền.
 */
export interface MockWorkflowStep {
  /** Khoá bước. */
  id: number;
  /** Quy trình chứa bước. */
  workflowId: number;
  /** Thứ tự, 1 → 7, liên tục trong quy trình. */
  stepOrder: number;
  /** Mã bước, chữ hoa — duy nhất trong quy trình. */
  stepCode: string;
  /** Tên bước, hiện trên dòng thời gian của đơn. */
  stepName: string;
  /** Loại bước. */
  stepType: StepType;
  /** Cách xác định nhóm người xử lý. */
  approverType: ApproverType;
  /** Người xử lý cố định khi chọn "một người cụ thể"; `null` với cách khác. */
  approverUserId: number | null;
  /** Vai trò khi chọn "người giữ vai trò"; `null` với cách khác. */
  approverRoleId: number | null;
  /** Ngưỡng bậc khi chọn "theo cấp bậc" — lấy người có bậc chức danh nhỏ hơn hoặc bằng; `null` với cách khác. */
  approverRankLevel: number | null;
  /** Bộ phận khi chọn "bất kỳ ai trong bộ phận"; `null` với cách khác. */
  handlingDepartmentId: number | null;
  /** Luật chọn khi nhóm có nhiều hơn một người; `null` = chưa chọn (không có luật mặc định). */
  assignmentRuleType: AssignmentRuleType | null;
  /** Người được giao gần nhất của luật chia đều — con trỏ xoay vòng; `null` = chưa giao ai. */
  lastAssignedUserId: number | null;
  /** Người nhận khi nhóm không còn ai; `null` = chuyển về quản trị doanh nghiệp kèm cảnh báo cấu hình. */
  fallbackUserId: number | null;
  /** Thời hạn xử lý, giờ; `null` = không đặt hạn. */
  slaHours: number | null;
}

/** Bảng `workflow_step_conditions` — một vế điều kiện có cấu trúc (trường · toán tử · giá trị), không có biểu thức tự do. */
export interface MockStepCondition {
  /** Khoá điều kiện. */
  id: number;
  /** Bước được áp điều kiện. */
  stepId: number;
  /** Mã trường của mẫu đơn — lưu dạng chuỗi, không khoá ngoại, vì quy trình dùng chung cho nhiều mẫu đơn. */
  fieldKey: string;
  /** Toán tử so sánh. */
  operator: ConditionOperator;
  /** Giá trị so sánh; toán tử "thuộc danh sách" dùng các giá trị cách nhau bằng dấu phẩy. */
  value: string;
  /** Cách nối với điều kiện liền trước; `null` ở điều kiện đầu tiên. */
  logicOperator: LogicOperator | null;
  /** Thứ tự đánh giá, 1 → 10. */
  orderIndex: number;
}

/** Bảng `form_categories` — lĩnh vực phân loại mẫu đơn (Nhân sự, Tài chính…), giúp nhân viên tìm đúng loại đơn. */
export interface MockFormCategory {
  /** Khoá lĩnh vực. */
  id: number;
  /** Mã lĩnh vực, chữ hoa — không sửa sau khi lưu. */
  categoryCode: string;
  /** Tên lĩnh vực. */
  categoryName: string;
  /** Tên biểu tượng trong bộ biểu tượng có sẵn; `null` = biểu tượng thư mục mặc định. */
  icon: string | null;
  /** Thứ tự hiển thị, 1 → n liên tục. */
  orderIndex: number;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
}

/**
 * Bảng `form_templates` — MỘT phiên bản mẫu đơn. Các phiên bản cùng `formCode` là các bản ghi riêng; đơn trỏ thẳng vào bản
 * ghi phiên bản nên mở lại đơn cũ vẫn đúng cấu trúc cũ. Mỗi mã tối đa một bản đang dùng và một bản nháp.
 */
export interface MockFormTemplate {
  /** Khoá phiên bản mẫu đơn. */
  id: number;
  /** Mã mẫu đơn, giữ nguyên qua các phiên bản — là phần đầu của mã đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Mô tả ngắn cho nhân viên chọn đúng loại đơn; `null` khi bỏ trống. */
  description: string | null;
  /** Lĩnh vực; `null` = chưa phân loại. */
  categoryId: number | null;
  /** Loại mẫu đơn — chỉ để gợi ý cách phân công: đơn phê duyệt hay yêu cầu dịch vụ. */
  formType: FormType;
  /** Số phiên bản, từ 1. */
  version: number;
  /** Quy trình áp dụng; `null` khi chưa gán. */
  workflowId: number | null;
  /** Trạng thái phiên bản. */
  status: FormStatus;
  /** Người tạo phiên bản. */
  createdBy: number;
  /** Thời điểm tạo phiên bản, chuỗi ISO 8601. */
  createdAt: string;
  /** Lần sửa gần nhất, chuỗi ISO 8601. */
  updatedAt: string;
  /** Thời điểm chuyển sang lưu trữ; `null` khi chưa lưu trữ. */
  archivedAt: string | null;
  /** Lý do lưu trữ: thu hồi hay bị phiên bản mới thay; `null` khi chưa lưu trữ. */
  archiveReason: FormArchiveReason | null;
}

/**
 * Ràng buộc của một trường mẫu đơn — bảng `validation_rules` (1–1 với trường), gộp vào trường cho gọn ở mock. Cùng hình
 * dạng với ràng buộc API trả về; mốc ngày lưu dạng số `yyyyMMdd`.
 */
export type MockFieldRules = FieldValidation;

/** Bảng `form_fields` — một trường của một phiên bản mẫu đơn. */
export interface MockFormField {
  /** Khoá trường. */
  id: number;
  /** Phiên bản mẫu đơn chứa trường. */
  formId: number;
  /** Mã trường, chữ thường — điều kiện của quy trình tham chiếu tới mã này. */
  fieldKey: string;
  /** Nhãn hiển thị. */
  fieldLabel: string;
  /** Kiểu trường. */
  fieldType: FieldType;
  /** Thứ tự trên biểu mẫu, 1 → n. */
  orderIndex: number;
  /** Gợi ý trong ô nhập; `null` khi bỏ trống. */
  placeholder: string | null;
  /** Chú thích dưới ô; `null` khi bỏ trống. */
  helpText: string | null;
  /** Giá trị điền sẵn; `null` khi bỏ trống. */
  defaultValue: string | null;
  /** Các lựa chọn của trường chọn và hộp kiểm nhiều ô; `null` với kiểu khác và hộp kiểm một ô có/không. */
  options: string[] | null;
  /** Ràng buộc giá trị. */
  rules: MockFieldRules;
}

/** Bộ đếm khoá chính của một vùng dữ liệu — mỗi tenant tự đếm. */
export interface TenantSequences {
  /** Khoá người dùng cấp gần nhất. */
  user: number;
  /** Khoá thông báo cấp gần nhất. */
  notification: number;
  /** Khoá dòng nhật ký cấp gần nhất. */
  auditLog: number;
  /** Khoá cấp tổ chức cấp gần nhất. */
  orgLevel: number;
  /** Khoá đơn vị cấp gần nhất. */
  department: number;
  /** Khoá chức danh cấp gần nhất. */
  position: number;
  /** Khoá vai trò cấp gần nhất. */
  role: number;
  /** Khoá quy trình cấp gần nhất. */
  workflow: number;
  /** Khoá bước quy trình cấp gần nhất. */
  workflowStep: number;
  /** Khoá điều kiện áp dụng bước cấp gần nhất. */
  condition: number;
  /** Khoá phiên bản mẫu đơn cấp gần nhất. */
  formTemplate: number;
  /** Khoá trường mẫu đơn cấp gần nhất. */
  formField: number;
  /** Khoá lĩnh vực mẫu đơn cấp gần nhất. */
  formCategory: number;
}

/** Toàn bộ vùng dữ liệu của MỘT tenant. */
export interface TenantDb {
  /** Cấu hình tự quản. */
  settings: MockTenantSettings;
  /** Các cấp tổ chức. */
  orgLevels: MockOrgLevel[];
  /** Cây tổ chức dạng danh sách phẳng. */
  departments: MockDepartment[];
  /** Danh mục chức danh. */
  positions: MockPosition[];
  /** Vai trò. */
  roles: MockRole[];
  /** Người dùng. */
  users: MockUser[];
  /** Thông báo của mọi người dùng trong tenant. */
  notifications: MockNotification[];
  /** Nhật ký thao tác nhạy cảm. */
  auditLogs: MockAuditLog[];
  /** Quy trình. */
  workflows: MockWorkflow[];
  /** Bước của mọi quy trình. */
  workflowSteps: MockWorkflowStep[];
  /** Điều kiện áp dụng của mọi bước. */
  stepConditions: MockStepCondition[];
  /** Lĩnh vực mẫu đơn. */
  formCategories: MockFormCategory[];
  /** Phiên bản mẫu đơn. */
  formTemplates: MockFormTemplate[];
  /** Trường của mọi phiên bản mẫu đơn. */
  formFields: MockFormField[];
  /**
   * Mốc tạo của hoá đơn mới nhất đã kéo về thành thông báo, chuỗi ISO 8601. Tenant tự tra Master và tự ghi thông báo
   * `INVOICE_CREATED` cho hoá đơn tạo sau mốc này — nền tảng không ghi thẳng vào vùng dữ liệu doanh nghiệp.
   */
  invoicesPulledUntil: string;
  /** Bộ đếm khoá chính. */
  seq: TenantSequences;
}

/** Toàn bộ dữ liệu mock lưu ở localStorage. */
export interface MockDb {
  /** Phiên bản hình dạng dữ liệu — khác `DB_VERSION` ở db.ts thì dựng lại từ đầu. */
  version: number;
  /** Master DB. */
  master: MasterDb;
  /** Vùng dữ liệu theo mã tenant. */
  tenantDbs: Record<string, TenantDb>;
}
