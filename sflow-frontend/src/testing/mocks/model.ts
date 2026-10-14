/**
 * MÔ HÌNH DỮ LIỆU MOCK theo DATABASE-PER-TENANT — đúng ranh giới cô lập của kiến trúc thật:
 * - `master`: chỉ thứ nhà vận hành nền tảng sở hữu — danh sách tenant, hợp đồng, tài khoản System Admin.
 * - `tenantDbs[mã]`: MỖI tenant một vùng dữ liệu riêng — cấu hình tự quản (CH-15), cơ cấu tổ chức, người dùng,
 *   thông báo, nhật ký. Không bản ghi nào trong vùng tenant mang mã tenant: ranh giới chính là vùng dữ liệu.
 * Bộ mock phạm vi tenant chỉ chạm vùng của tenant trong mã thông báo, qua `tenantSession()` ở tenantContext.ts.
 */
import type { ModuleFlags } from '@/config/modules';
import { PERMISSIONS, type PermissionCode } from '@/config/permissions';
import type { AuditAction, Language, NotificationType, PlatformAlertType, TenantStatus, UserStatus } from '@/types/enums';

/** Mật khẩu chung của mọi tài khoản mẫu — chỉ đúng ở chế độ mock. */
export const MOCK_PASSWORD = 'Sflow@2026';

/** Ba vai trò mẫu seed sẵn cho mỗi tenant (06 §9.2). */
export type RoleCode = 'TENANT_ADMIN' | 'MANAGER' | 'STAFF';
/** Ba gói dịch vụ mẫu (06 §9.3). */
export type PackageCode = 'BASIC' | 'ADVANCED' | 'ENTERPRISE';

/** Tập quyền của từng vai trò mẫu — đúng 06 §9.2 `V2__seed_catalog.sql`. */
export const ROLE_PERMISSIONS: Record<RoleCode, readonly PermissionCode[]> = {
  TENANT_ADMIN: PERMISSIONS,
  MANAGER: [
    'ORG_VIEW',
    'USER_VIEW',
    'FORM_VIEW',
    'WORKFLOW_VIEW',
    'TICKET_CREATE',
    'TICKET_VIEW_OWN',
    'TICKET_VIEW_DEPT',
    'TICKET_APPROVE',
    'TICKET_PROCESS',
    'TICKET_FORWARD',
    'TICKET_REASSIGN',
    'DELEGATION_MANAGE',
    'REPORT_VIEW',
    'REPORT_EXPORT',
    'KNOWLEDGE_QUERY',
  ],
  STAFF: ['ORG_VIEW', 'FORM_VIEW', 'TICKET_CREATE', 'TICKET_VIEW_OWN', 'TICKET_PROCESS', 'KNOWLEDGE_QUERY'],
};

/** Mô-đun được bật theo từng gói — 06 §9.3 `features_json`. */
export const PACKAGE_MODULES: Record<PackageCode, ModuleFlags> = {
  BASIC: { tickets: true, report: true, ai: false },
  ADVANCED: { tickets: true, report: true, ai: true },
  ENTERPRISE: { tickets: true, report: true, ai: true },
};

// ─── Master DB ────────────────────────────────────────────────────────────────────────────────────────

/** Một dòng Master `tenants`: tên pháp lý, trạng thái, hợp đồng, gói. Nhận diện tự quản nằm ở vùng tenant (CH-15). */
export interface MockTenant {
  /** Mã tenant trên đường dẫn đăng nhập, ví dụ `bcphong`. */
  code: string;
  /** Tên pháp lý (`tenants.tenant_name`). */
  name: string;
  /** Trạng thái vòng đời của tenant. */
  status: TenantStatus;
  /** Ngày hợp đồng bắt đầu hiệu lực, dạng `yyyy-MM-dd`. */
  effectiveDate: string;
  /** Ngày hợp đồng hết hạn, dạng `yyyy-MM-dd`. */
  expireDate: string;
  /** Gói dịch vụ đang dùng. */
  packageCode: PackageCode;
  /** Mô-đun được bật theo gói. */
  modules: ModuleFlags;
  /** `true` để giả lập vùng dữ liệu không kết nối được → 503 MSG-51. */
  unreachable: boolean;
}

/** Trạng thái đăng nhập của một tài khoản — dùng chung cho người dùng tenant và System Admin. */
export interface MockAccountState {
  /** Mật khẩu dạng thô — chỉ ở mock; máy chủ thật lưu băm. */
  password: string;
  /** Số lần nhập sai liên tiếp (khoá tạm khi chạm 5 — BR-18). */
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
  status: 'ACTIVE' | 'INACTIVE';
}

/**
 * Một sự kiện vận hành mà EP-03-49 dựng cảnh báo từ đó (tenant khởi tạo lỗi, giao dịch đáng ngờ, cảnh báo an ninh,
 * nâng cấp lỗi, sao lưu lỗi). Là chỗ đứng tạm cho các bảng Master tương ứng — lô L02 → L04 thay bằng bảng thật.
 */
export interface MockPlatformEvent {
  /** Loại cảnh báo. */
  type: PlatformAlertType;
  /** Đối tượng để điền vào câu cảnh báo — tên tenant, số hoá đơn… */
  subject: string;
  /** Thời điểm xảy ra, chuỗi ISO 8601. */
  occurredAt: string;
  /** Đường dẫn tính từ gốc cây admin; `null` = không nhấp được. */
  link: string | null;
}

/** Toàn bộ Master DB. */
export interface MasterDb {
  /** Tài khoản System Admin. */
  systemAdmins: MockSystemAdmin[];
  /** Danh sách tenant. */
  tenants: MockTenant[];
  /** Sự kiện vận hành để tính cảnh báo nền tảng. */
  platformEvents: MockPlatformEvent[];
}

// ─── Tenant DB ────────────────────────────────────────────────────────────────────────────────────────

/** Bảng `tenant_settings` — cấu hình do Tenant Admin tự quản (CH-15). */
export interface MockTenantSettings {
  /** Tên hiển thị; `null` thì dùng tên pháp lý ở Master. */
  displayName: string | null;
  /** Màu chủ đạo dạng `#RRGGBB`; `null` thì dùng màu mặc định của nền tảng. */
  primaryColor: string | null;
  /** Địa chỉ logo; `null` khi chưa tải logo. */
  logoUrl: string | null;
  /** Ngôn ngữ mặc định của màn đăng nhập. */
  defaultLanguage: Language;
}

/** Một đơn vị trong cây tổ chức. */
export interface MockDepartment {
  /** Khoá đơn vị. */
  id: number;
  /** Mã đơn vị, ví dụ `KD`. */
  code: string;
  /** Tên đơn vị. */
  name: string;
  /** Cấp của đơn vị, cấp 1 là gốc mang tên doanh nghiệp. */
  levelOrder: number;
  /** Đơn vị cha; `null` với đơn vị gốc. */
  parentId: number | null;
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
  /** Vai trò đang giữ. */
  roles: RoleCode[];
  /** Đơn vị đang thuộc; `null` khi chưa xếp đơn vị. */
  departmentId: number | null;
  /** Ngôn ngữ giao diện người này chọn. */
  language: Language;
  /** Lúc xác nhận thông báo xử lý dữ liệu cá nhân (NFR-47); `null` = chưa xác nhận. */
  privacyAckAt: string | null;
}

/** Bảng `notifications` (06 §3.3.27). */
export interface MockNotification {
  /** Khoá thông báo. */
  id: number;
  /** Người nhận. */
  userId: number;
  /** Loại thông báo. */
  type: NotificationType;
  /** Số hoá đơn ở Master, lưu dạng chuỗi chứ không phải khoá ngoại (BR-88); `null` với loại khác. */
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

/** Bảng `tenant_audit_logs` (06 §3.3.28) — chỉ ghi thêm, không sửa, không xoá (BR-52). */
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
  /** Tên đối tượng lúc tra cứu; `null` = đối tượng đã bị xoá, dòng nhật ký vẫn giữ (02 SCR-38 mục e). */
  targetLabel: string | null;
  /** Nội dung thay đổi dạng *trước → sau*. */
  detail: string | null;
  /** Địa chỉ IP của người thực hiện; `null` với thao tác của hệ thống. */
  ipAddress: string | null;
  /** Thời điểm ghi, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bộ đếm khoá chính của một vùng dữ liệu — mỗi tenant tự đếm. */
export interface TenantSequences {
  /** Khoá người dùng cấp gần nhất. */
  user: number;
  /** Khoá thông báo cấp gần nhất. */
  notification: number;
  /** Khoá dòng nhật ký cấp gần nhất. */
  auditLog: number;
}

/** Toàn bộ vùng dữ liệu của MỘT tenant. */
export interface TenantDb {
  /** Cấu hình tự quản. */
  settings: MockTenantSettings;
  /** Tên các cấp tổ chức, phần tử đầu là cấp gốc. */
  orgLevels: string[];
  /** Cây tổ chức dạng danh sách phẳng. */
  departments: MockDepartment[];
  /** Người dùng. */
  users: MockUser[];
  /** Thông báo của mọi người dùng trong tenant. */
  notifications: MockNotification[];
  /** Nhật ký thao tác nhạy cảm. */
  auditLogs: MockAuditLog[];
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
