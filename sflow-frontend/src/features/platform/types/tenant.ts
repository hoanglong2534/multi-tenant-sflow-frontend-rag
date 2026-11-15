/** Kiểu dữ liệu vòng đời doanh nghiệp và kỳ hợp đồng, viết tay theo tài liệu API. */
import type { PageQuery } from '@/lib/api/pagination';
import type { InvoiceStatus, Language, SubscriptionStatus, TenantStatus } from '@/types/enums';

import type { InvoiceBrief } from './invoice';
import type { QuotaKey } from './package';

/** Gói rút gọn đi kèm tenant, kỳ hợp đồng. */
export interface PackageRef {
  /** Khoá gói. */
  id: number;
  /** Tên gói. */
  packageName: string;
}

/** Một dòng danh sách doanh nghiệp. */
export interface TenantListItem {
  /** Khoá tenant. */
  id: number;
  /** Mã tenant. */
  tenantCode: string;
  /** Tên pháp lý. */
  tenantName: string;
  /** Trạng thái vòng đời. */
  status: TenantStatus;
  /** Gói đang dùng. */
  package: PackageRef;
  /** Ngày hiệu lực, `yyyy-MM-dd`. */
  effectiveDate: string;
  /** Ngày hết hạn, `yyyy-MM-dd`. */
  expireDate: string;
  /** Phiên bản cấu trúc; `null` khi khởi tạo chưa xong. */
  schemaVersion: string | null;
  /** Lý do khởi tạo lỗi, hiện khi rê chuột; `null` khi không lỗi. Tài liệu API chưa có — giao diện tự thêm, đã duyệt giữ (EP-03-08). */
  provisionError: string | null;
  /** Số người dùng hiện tại cho cột "người dùng / hạn mức"; `null` khi chưa có số liệu. Tài liệu API chưa có — giao diện tự thêm, đã duyệt giữ (EP-03-08). */
  userCount: number | null;
  /** Hạn mức người dùng của gói; `null` = không giới hạn. */
  maxUsers: number | null;
}

/** Khoảng hết hạn của bộ lọc danh sách doanh nghiệp. */
export type ExpireFilter = 'within7' | 'within30' | 'expired';

/** Bộ lọc danh sách doanh nghiệp. */
export interface TenantListQuery extends PageQuery {
  /** Chỉ các trạng thái này; rỗng = tất cả. */
  status?: TenantStatus[];
  /** Chỉ các gói này; rỗng = tất cả. */
  packageId?: number[];
  /** Hết hạn trước ngày này (`yyyy-MM-dd`, không tính ngày đó). */
  expireBefore?: string;
  /**
   * Tạo từ tháng (`yyyy-MM`) — đích của một tháng trên báo cáo tăng trưởng. Tài liệu API chưa có — giao diện tự thêm, đang
   * chờ duyệt (EP-03-08).
   */
  createdFrom?: string;
  /** Tạo tới hết tháng (`yyyy-MM`). */
  createdTo?: string;
}

/** Kết quả kiểm mã doanh nghiệp — không phải lỗi; mã đã dùng thì giao diện tự hiện câu báo trùng mã. */
export interface CodeAvailability {
  /** Mã đã kiểm. */
  code: string;
  /** `true` khi dùng được. */
  available: boolean;
  /** Lý do không dùng được: đã có, là từ khoá dành riêng, hoặc sai định dạng; `null` khi dùng được. */
  reason: 'TAKEN' | 'RESERVED' | 'INVALID_FORMAT' | null;
}

/** Thông tin doanh nghiệp sửa được ở tab Thông tin của chi tiết doanh nghiệp. Mã doanh nghiệp không sửa được. */
export interface TenantEditableInfo {
  /** Tên pháp lý. */
  tenantName: string;
  /** Mã số thuế; `null` khi bỏ trống. */
  taxCode: string | null;
  /** Thư điện tử quản trị. */
  adminEmail: string;
  /** Điện thoại; `null` khi bỏ trống. */
  phone: string | null;
  /** Địa chỉ; `null` khi bỏ trống. */
  address: string | null;
  /** Ngôn ngữ thư nền tảng gửi doanh nghiệp. */
  defaultLanguage: Language;
}

/** Thân yêu cầu khởi tạo doanh nghiệp. Ngày hết hạn do máy chủ tính. */
export interface TenantCreateInput extends TenantEditableInfo {
  /** Mã tenant, 3–30 ký tự `a-z 0-9 -`. */
  tenantCode: string;
  /** Gói đang bán được chọn. */
  packageId: number;
  /** Ngày hiệu lực, `yyyy-MM-dd`, từ hôm nay tới 90 ngày sau. */
  effectiveDate: string;
  /** Tên đăng nhập quản trị đầu tiên. */
  adminUsername: string;
  /** Họ tên quản trị đầu tiên. */
  adminFullName: string;
}

/** Kết quả nhận yêu cầu khởi tạo (202). */
export interface TenantCreateResult {
  /** Khoá tenant vừa tạo — dùng để hỏi tiến trình. */
  id: number;
  /** Mã tenant. */
  tenantCode: string;
  /** Trạng thái lúc nhận yêu cầu. */
  status: TenantStatus;
}

/** Tên sáu bước con của khởi tạo. */
export type ProvisionStepName = 'CREATE_DATABASE' | 'CREATE_DB_USER' | 'MIGRATE' | 'SEED_CATALOG' | 'CREATE_ADMIN' | 'ACTIVATE';

/** Một bước con trong tiến trình khởi tạo. */
export interface ProvisionStep {
  /** Thứ tự bước, đếm từ 1. */
  no: number;
  /** Tên bước. */
  name: ProvisionStepName;
  /** Trạng thái bước. */
  state: 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';
  /** Thời gian chạy, mili giây; `null` khi chưa xong. */
  durationMs: number | null;
}

/** Tiến trình khởi tạo. */
export interface ProvisionProgress {
  /** Trạng thái tenant. */
  status: TenantStatus;
  /** Sáu bước con. */
  steps: ProvisionStep[];
  /** Thư gửi tài khoản quản trị đầu tiên; máy chủ cũ không trả khối này. */
  credentialEmail?: {
    /** Chưa xếp hàng · chờ gửi · đang gửi · đã gửi · lỗi sau khi hết lượt thử. */
    status: 'NOT_QUEUED' | 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';
    /** Số lần đã thử gửi. */
    attempts?: number;
    /** Lỗi kỹ thuật lần thử cuối — chỉ để dò lỗi, giao diện không hiện. */
    lastError?: string | null;
    /** Lúc gửi xong, ISO 8601. */
    sentAt?: string | null;
  };
  /** Lý do lỗi kèm tên bước; `null` khi không lỗi. */
  error: string | null;
}

/** Khối thông tin chung của doanh nghiệp. */
export interface TenantInfo extends TenantEditableInfo {
  /** Khoá tenant. */
  id: number;
  /** Mã tenant. */
  tenantCode: string;
  /** Trạng thái vòng đời. */
  status: TenantStatus;
  /** Lý do khởi tạo lỗi; `null` khi không lỗi. */
  provisionError: string | null;
  /** Gói đang dùng. */
  package: PackageRef;
  /** Thời điểm tạo, ISO 8601. */
  createdAt: string;
  /** Ngày hiệu lực, `yyyy-MM-dd`. */
  effectiveDate: string;
  /** Ngày hết hạn, `yyyy-MM-dd`. */
  expireDate: string;
  /** Lúc chấm dứt, ISO 8601; `null` khi chưa chấm dứt. */
  terminatedAt: string | null;
}

/** Thông số kết nối CSDL của doanh nghiệp — KHÔNG BAO GIỜ có mật khẩu. */
export interface TenantConnection {
  /** Máy chủ dữ liệu. */
  host: string;
  /** Cổng. */
  port: number;
  /** Tên vùng dữ liệu. */
  dbName: string;
  /** Tài khoản truy cập. */
  dbUser: string;
  /** Phiên bản cấu trúc đang có; `null` khi khởi tạo chưa xong. */
  schemaVersion: string | null;
  /** Phiên bản cấu trúc mới nhất của nền tảng — khác thì đánh dấu và mời sang trang Nâng cấp cấu trúc dữ liệu. */
  latestSchemaVersion: string;
}

/** Hoá đơn rút gọn của một kỳ. */
export interface InvoiceRef {
  /** Khoá hoá đơn. */
  id: number;
  /** Số hoá đơn. */
  invoiceNo: string;
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
}

/** Một kỳ hợp đồng. */
export interface Subscription {
  /** Khoá kỳ. */
  id: number;
  /** Số thứ tự kỳ, đếm theo thời điểm tạo. */
  no: number;
  /** Gói của kỳ. */
  package: PackageRef;
  /** Ngày bắt đầu, `yyyy-MM-dd`. */
  startDate: string;
  /** Ngày kết thúc, `yyyy-MM-dd`. */
  endDate: string;
  /** Giá chốt, VND. */
  price: number;
  /** Trạng thái kỳ. */
  status: SubscriptionStatus;
  /** Ghi chú; `null` khi bỏ trống. */
  note: string | null;
  /** Hoá đơn của kỳ; `null` khi chưa lập. */
  invoice: InvoiceRef | null;
}

/** Một hạn mức trong bảng mức sử dụng. */
export interface UsageMetric {
  /** Hạn mức của gói; `null` = không giới hạn. */
  limit: number | null;
  /** Mức đang dùng. Dung lượng tính bằng GB (đã đổi từ MB). */
  used: number;
  /** Phần trăm đã dùng; `null` khi không giới hạn. Từ 90 % là cảnh báo. */
  percent: number | null;
}

/** Mức sử dụng của doanh nghiệp trong một tháng; `null` ở `metrics` khi chưa có số liệu tháng đó. */
export interface TenantUsage {
  /** Tháng thống kê, `yyyy-MM`. */
  periodMonth: string;
  /** Lần cập nhật cuối, ISO 8601; `null` khi chưa có số liệu. */
  updatedAt: string | null;
  /** Bảy hạn mức; `null` khi chưa có số liệu cho tháng đã chọn. */
  metrics: Record<QuotaKey, UsageMetric> | null;
}

/** Số liệu sẽ mất, hiện ở bước 1 của popup xoá dữ liệu doanh nghiệp. Tài liệu API chưa có — giao diện tự thêm vào chi tiết doanh nghiệp, đã duyệt giữ (EP-03-11). */
export interface TenantDataSummary {
  /** Số người dùng. */
  userCount: number;
  /** Số đơn. */
  ticketCount: number;
  /** Số tài liệu tri thức. */
  documentCount: number;
}

/** Chi tiết doanh nghiệp, năm khối ứng với năm tab của trang chi tiết. */
export interface TenantDetail {
  /** Tab Thông tin. */
  info: TenantInfo;
  /** Tab Kết nối dữ liệu. */
  connection: TenantConnection;
  /** Tab Hợp đồng — 5 kỳ gần nhất. */
  subscriptions: Subscription[];
  /** Tab Hoá đơn — 5 hoá đơn gần nhất. */
  invoices: InvoiceBrief[];
  /** Tab Mức sử dụng — tháng hiện tại. */
  usage: TenantUsage;
  /** Số liệu cho popup xoá dữ liệu. */
  dataSummary: TenantDataSummary;
}

/** Thân yêu cầu đổi trạng thái vòng đời. */
export interface TenantStatusChange {
  /** Trạng thái đích. */
  targetStatus: 'SUSPENDED' | 'ACTIVE' | 'TERMINATED';
  /** Lý do 5–500 ký tự; bắt buộc trừ khi mở khoá. */
  reason?: string;
  /** Gõ lại mã tenant — bắt buộc khi chấm dứt. */
  confirmCode?: string;
}

/** Thân yêu cầu xoá CSDL của doanh nghiệp. */
export interface TenantDataDeletion {
  /** Gõ lại mã tenant. */
  confirmCode: string;
  /** Lý do 5–500 ký tự. */
  reason: string;
}

/** Kết quả thử kết nối CSDL — không bao giờ có lỗi thô của hệ quản trị CSDL. */
export interface ConnectionTestResult {
  /** `true` khi kết nối được. */
  reachable: boolean;
  /** Thời gian phản hồi, mili giây, khi kết nối được. */
  latencyMs?: number;
  /** Gợi ý kiểm tra khi không kết nối được. */
  hint?: string;
}

/** Kiểu tạo kỳ mới: gia hạn gói hiện tại hoặc đổi gói. */
export type SubscriptionKind = 'RENEW' | 'CHANGE_PACKAGE';

/** Thân yêu cầu tạo kỳ hợp đồng. */
export interface SubscriptionCreateInput {
  /** Gia hạn hay đổi gói. */
  kind: SubscriptionKind;
  /** Gói mới — bắt buộc khi đổi gói. */
  packageId?: number;
  /** Số chu kỳ 1–5 — chỉ khi gia hạn. */
  cycles?: number;
  /** Giá chốt; bỏ trống thì máy chủ tự tính (gia hạn, nâng gói, hạ gói — xem subscriptionTerms.ts). */
  price?: number;
  /** Ghi chú ≤ 500 ký tự. */
  note?: string;
  /** `true` khi đã xác nhận việc đổi sang gói có hạn mức thấp hơn mức đang dùng. */
  acknowledgeOverLimit?: boolean;
}

/** Một hạn mức bị vượt khi đổi gói. */
export interface ExceededQuota {
  /** Hạn mức bị vượt. */
  limit: QuotaKey;
  /** Mức đang dùng. */
  used: number;
  /** Hạn mức của gói mới. */
  newLimit: number;
}

/** Kết quả đối chiếu mức đang dùng với gói định chuyển. */
export interface PackageFit {
  /** `true` khi không hạn mức nào bị vượt. */
  fits: boolean;
  /** Các hạn mức bị vượt. */
  exceeded: ExceededQuota[];
}
