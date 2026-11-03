/**
 * Kiểu dữ liệu của phần vận hành nền tảng, viết tay theo tài liệu API: giám sát mức sử dụng, nâng cấp cấu trúc dữ liệu,
 * sao lưu và phục hồi, nhật ký nền tảng, tài khoản quản trị nền tảng.
 */
import type { Page, PageQuery } from '@/lib/api/pagination';
import type {
  BackupStatus,
  BackupType,
  PlatformAuditAction,
  SchemaUpgradeStatus,
  SystemAdminStatus,
  TenantStatus,
} from '@/types/enums';

import type { QuotaKey } from './package';
import type { UsageMetric } from './tenant';

// ─── Giám sát tài nguyên ───────────────────────────────────────────────────────────────────

/** Bộ lọc mức sử dụng: tất cả · sắp chạm (một hạn mức từ 90 % tới 100 %) · đã vượt (một hạn mức quá 100 %). */
export type UsageLevelFilter = 'ALL' | 'NEAR' | 'EXCEEDED';

/** Một dòng bảng giám sát: bảy hạn mức của một doanh nghiệp đặt cạnh mức đã dùng. */
export interface UsageRow {
  /** Khoá doanh nghiệp — để mở trang chi tiết doanh nghiệp. */
  tenantId: number;
  /** Mã tenant. */
  tenantCode: string;
  /** Tên pháp lý. */
  tenantName: string;
  /** Khoá gói đang dùng. */
  packageId: number;
  /** Tên gói đang dùng. */
  packageName: string;
  /** Bảy cặp *hạn mức / đã dùng / phần trăm* theo `QUOTA_KEYS`. */
  metrics: Record<QuotaKey, UsageMetric>;
  /** Tỷ lệ cao nhất trong bảy hạn mức, phần trăm; `null` khi mọi hạn mức không giới hạn. */
  maxPercent: number | null;
  /** Lần cập nhật số liệu cuối, chuỗi ISO 8601. */
  updatedAt: string;
}

/** Số đếm ở chân bảng giám sát — tính trên mọi doanh nghiệp của kỳ, không chỉ trang đang xem. */
export interface UsageSummary {
  /** Số tenant vượt ít nhất một hạn mức. */
  exceededCount: number;
  /** Số tenant có ít nhất một hạn mức từ 90 % tới 100 % và không vượt hạn mức nào. */
  nearCount: number;
  /** `false` khi kỳ đã chọn chưa có số liệu của tenant nào. */
  periodHasData: boolean;
}

/** Bộ lọc của bảng giám sát (dùng cho cả tra cứu và xuất tệp). */
export interface UsageFilter {
  /** Kỳ thống kê `yyyy-MM`. */
  month: string;
  /** Mức sử dụng cần lọc. */
  level: UsageLevelFilter;
  /** Chỉ các gói này; rỗng = tất cả (nợ `07`: chưa có tham số này). */
  packageId?: number[];
  /** Tìm theo tên hoặc mã doanh nghiệp. */
  q?: string;
}

/** Truy vấn một trang bảng giám sát. `sort` nhận `maxPercent`, `tenantName` hoặc tên một hạn mức, kèm `,asc|desc`. */
export interface UsageQuery extends UsageFilter, Pick<PageQuery, 'page' | 'size' | 'sort'> {}

/** Một trang bảng giám sát kèm số đếm chân bảng — máy chủ trả `summary` trong `meta`; tài liệu API chưa có, giao diện tự thêm, chờ duyệt (EP-03-32). */
export interface UsagePage extends Page<UsageRow> {
  /** Số đếm chân bảng. Không có khi máy chủ chưa trả khối này. */
  summary?: UsageSummary;
}

// ─── Nâng cấp cấu trúc dữ liệu ─────────────────────────────────────────────────────────────────────

/** Kết quả của một doanh nghiệp trong một lần nâng cấp. */
export interface SchemaUpgradeRow {
  /** Khoá dòng. */
  id: number;
  /** Mã lần chạy (UUID). */
  runCode: string;
  /** Khoá tenant. */
  tenantId: number;
  /** Phiên bản trước khi chạy; `null` khi tenant chưa khởi tạo xong. */
  fromVersion: string | null;
  /** Phiên bản đích. */
  targetVersion: string;
  /** Phiên bản sau khi chạy; lỗi thì bằng `fromVersion`; `null` khi đang chạy. */
  toVersion: string | null;
  /** Trạng thái. */
  status: SchemaUpgradeStatus;
  /** Kịch bản bị lỗi, ví dụ `V4__add_sla_hours.sql`; `null` khi không lỗi. */
  failedScript: string | null;
  /** Thông điệp lỗi cụ thể; `null` khi không lỗi. */
  errorMessage: string | null;
  /** Lúc bắt đầu, ISO 8601. */
  startedAt: string;
  /** Lúc kết thúc, ISO 8601; `null` khi đang chạy. */
  finishedAt: string | null;
  /** Thời gian chạy, mili giây; `null` khi đang chạy. */
  durationMs: number | null;
}

/** Phiên bản cấu trúc dữ liệu của một doanh nghiệp. */
export interface SchemaTenantRow {
  /** Khoá tenant. */
  tenantId: number;
  /** Mã tenant. */
  tenantCode: string;
  /** Tên pháp lý. */
  tenantName: string;
  /** Trạng thái vòng đời — chỉ `ACTIVE`, `SUSPENDED` được chọn để nâng cấp. */
  tenantStatus: TenantStatus;
  /** Phiên bản hiện tại; `null` khi chưa khởi tạo xong. */
  schemaVersion: string | null;
  /** Kết quả lần chạy gần nhất; `null` khi chưa chạy lần nào. */
  lastRun: SchemaUpgradeRow | null;
}

/** Phiên bản đích và phiên bản của từng doanh nghiệp. */
export interface SchemaVersions {
  /** Phiên bản mới nhất của nhánh migration `tenant/`. */
  targetVersion: string;
  /** Mọi doanh nghiệp, không phân trang (dưới 100 doanh nghiệp). */
  tenants: SchemaTenantRow[];
}

// ─── Sao lưu và phục hồi ───────────────────────────────────────────────────────────────────

/** Một bản sao lưu trong lịch sử của doanh nghiệp. */
export interface BackupRow {
  /** Khoá bản sao. */
  id: number;
  /** Hằng ngày · bấm tay · trước khi phục hồi. */
  backupType: BackupType;
  /** Trạng thái; `PURGED` = tệp đã bị dọn theo chính sách giữ 7 bản. */
  status: BackupStatus;
  /** Tên tệp; `null` khi sao lưu lỗi. */
  fileName: string | null;
  /** Kích thước tệp, byte; `null` khi sao lưu lỗi. */
  fileSizeBytes: number | null;
  /** Phiên bản cấu trúc trong tệp. */
  schemaVersion: string | null;
  /** Lúc sao lưu, ISO 8601. */
  startedAt: string;
  /** Người bấm sao lưu; `null` = bộ định thời hằng ngày. */
  createdBy: { id: number; fullName: string } | null;
}

/** Số liệu tóm tắt một CSDL cho bảng so sánh ở popup xác nhận phục hồi. Tài liệu API chưa trả — giao diện tự thêm, chờ duyệt (EP-03-40). */
export interface DataSummary {
  /** Số người dùng. */
  users: number;
  /** Số đơn. */
  tickets: number;
  /** Số tài liệu tri thức. */
  documents: number;
}

/** Thông tin đọc từ phần đầu tệp bản sao. */
export interface RestoreInspection {
  /** Mã tệp đã tải lên, giữ tạm 30 phút — gửi lại khi phục hồi. */
  uploadId: string;
  /** Mã tenant ghi trong tệp. */
  tenantCodeInFile: string;
  /** Thời điểm sao lưu ghi trong tệp, ISO 8601. */
  backedUpAt: string;
  /** Phiên bản cấu trúc trong tệp. */
  schemaVersion: string | null;
  /** `true` khi mã trong tệp khớp tenant đích. */
  matchesTarget: boolean;
  /** Số liệu của dữ liệu trong tệp. */
  fileSummary: DataSummary;
  /** Số liệu của dữ liệu hiện tại — sẽ bị ghi đè. */
  currentSummary: DataSummary;
}

/** Thân yêu cầu phục hồi. Trang Sao lưu và phục hồi chỉ phục hồi từ tệp tải lên. */
export interface RestoreInput {
  /** Nguồn dữ liệu. */
  source: 'UPLOAD' | 'BACKUP';
  /** Mã tệp tải lên — bắt buộc khi `UPLOAD`. */
  uploadId?: string;
  /** Khoá bản sao có sẵn — bắt buộc khi `BACKUP`. */
  backupId?: number;
  /** Mã doanh nghiệp gõ lại khít (bước 2 của popup xác nhận phục hồi). */
  confirmCode: string;
  /** Luôn `true` — *"Tôi đã sao lưu dữ liệu hiện tại trước khi phục hồi"*. */
  acknowledgeBackedUp: boolean;
}

// ─── Nhật ký nền tảng ──────────────────────────────────────────────────────────────────────

/** Doanh nghiệp bị tác động của một dòng nhật ký nền tảng. */
export interface PlatformAuditTenant {
  /** Khoá tenant. */
  id: number;
  /** Mã tenant — vẫn còn sau khi dữ liệu tenant bị xoá. */
  tenantCode: string;
  /** Tên pháp lý. */
  tenantName: string;
  /** `true` khi dữ liệu doanh nghiệp đã bị xoá — tên không nhấp được, dòng nhật ký vẫn giữ. */
  deleted: boolean;
}

/** Một dòng nhật ký nền tảng. */
export interface PlatformAuditRow {
  /** Khoá dòng. */
  id: number;
  /** Thời điểm, ISO 8601 — hiện tới giây. */
  createdAt: string;
  /** Người thực hiện; `null` = hệ thống tự chạy. */
  actor: { id: number; fullName: string } | null;
  /** Loại thao tác. */
  action: PlatformAuditAction;
  /** Doanh nghiệp bị tác động; `null` với thao tác không gắn tenant. */
  tenant: PlatformAuditTenant | null;
  /** Loại đối tượng, ví dụ `TENANT`, `INVOICE`. */
  targetType: string | null;
  /** Mã đối tượng. */
  targetId: string | null;
  /** Nội dung thay đổi dạng *trước → sau*. */
  detail: string | null;
  /** Địa chỉ IP; `null` với thao tác của hệ thống. */
  ipAddress: string | null;
}

/** Bộ lọc nhật ký nền tảng (dùng cho cả tra cứu và xuất tệp). Khoảng ngày luôn gửi tường minh, tối đa 12 tháng. */
export interface PlatformAuditFilter {
  /** Ngày đầu `yyyy-MM-dd`, giờ Việt Nam. */
  from: string;
  /** Ngày cuối `yyyy-MM-dd`, giờ Việt Nam. */
  to: string;
  /** Chỉ một doanh nghiệp. */
  tenantId?: number;
  /** Chỉ các loại thao tác này; rỗng = tất cả. */
  action?: PlatformAuditAction[];
}

/** Truy vấn một trang nhật ký nền tảng — luôn mới nhất trước. */
export interface PlatformAuditQuery extends PlatformAuditFilter {
  /** Trang, đếm từ 0. */
  page: number;
  /** Số dòng mỗi trang. */
  size: number;
}

// ─── Tài khoản quản trị nền tảng ───────────────────────────────────────────────────────────

/** Một tài khoản quản trị viên nền tảng. */
export interface SystemAdminRow {
  /** Khoá tài khoản. */
  id: number;
  /** Tên đăng nhập — không sửa sau khi tạo. */
  username: string;
  /** Họ và tên. */
  fullName: string;
  /** Thư điện tử. */
  email: string;
  /** Còn hoạt động hay đã khoá. */
  status: SystemAdminStatus;
  /** Lần đăng nhập gần nhất, ISO 8601; `null` = chưa đăng nhập lần nào. */
  lastLoginAt: string | null;
  /** Khoá tạm do dò mật khẩu tới mốc này, ISO 8601; `null` khi không bị khoá tạm. */
  lockedUntil: string | null;
  /** Ngày tạo, ISO 8601. */
  createdAt: string;
}

/** Truy vấn danh sách tài khoản quản trị. */
export interface SystemAdminQuery extends PageQuery {
  /** Chỉ trạng thái này; bỏ trống = tất cả. */
  status?: SystemAdminStatus;
}

/** Thân yêu cầu tạo tài khoản quản trị. */
export interface SystemAdminCreateInput {
  /** Tên đăng nhập 3–50 ký tự `^[a-zA-Z0-9._-]+$`. */
  username: string;
  /** Họ và tên 3–100 ký tự. */
  fullName: string;
  /** Thư điện tử 6–100 ký tự. */
  email: string;
  /** Mật khẩu ban đầu (ít nhất 8 ký tự, có chữ cái và chữ số); bỏ trống thì máy chủ sinh ngẫu nhiên 12 ký tự. */
  initialPassword?: string;
}

/** Kết quả một thao tác có gửi thư mật khẩu: thư lỗi thì `mailSent = false` nhưng thao tác vẫn có hiệu lực. */
export interface MailResult {
  /** `true` khi thư đã gửi được. */
  mailSent: boolean;
}

/** Kết quả tạo tài khoản quản trị. */
export interface SystemAdminCreateResult extends MailResult {
  /** Tài khoản vừa tạo. */
  admin: SystemAdminRow;
}
