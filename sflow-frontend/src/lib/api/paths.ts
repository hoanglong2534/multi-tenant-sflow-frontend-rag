/**
 * Các nhóm tiền tố đường dẫn API và cách nhận ra điểm cuối công khai. Mọi bộ điều hợp HTTP dựng URL qua đây.
 * Ba nhóm `platformReports`, `tenantDirect`, `tenancy` theo đường máy chủ đang mở, khác tài liệu API.
 */

/** Hàm dựng đường dẫn API theo nhóm — không viết chuỗi đường dẫn rải rác. */
export const apiPaths = {
  /** Phạm vi nền tảng — Master DB */
  admin: (path: string) => `/api/admin${path}`,
  /**
   * Báo cáo nền tảng. Máy chủ mở dưới `/api/reports/admin` thay cho `/api/admin/reports` — làm khác tài liệu API
   * (EP-10-01).
   */
  platformReports: (path: string) => `/api/reports/admin${path}`,
  /** Phạm vi doanh nghiệp — máy chủ lấy mã doanh nghiệp từ mã đăng nhập, KHÔNG từ đường dẫn. */
  tenant: (path: string) => `/api/t${path}`,
  /** Trước đăng nhập — ngoại lệ duy nhất có mã doanh nghiệp trên đường dẫn. */
  tenantAuth: (tenantCode: string, path: string) => `/api/t/${encodeURIComponent(tenantCode)}/auth${path}`,
  /** Thanh toán công khai — chỉ tin chữ ký */
  payment: (path: string) => `/api/payment${path}`,
  /**
   * Trang giới thiệu công khai: bảng giá, form đăng ký tư vấn. Không mã đăng nhập. Tài liệu API chưa có nhóm này — giao
   * diện làm thêm (EP-03-57).
   */
  publicSite: (path: string) => `/api/public${path}`,
  /**
   * Phạm vi doanh nghiệp mà máy chủ mở thẳng dưới `/api`, không qua `/api/t`: cấu trúc tổ chức (`/orgs`), nhật ký,
   * gói và hoá đơn, báo cáo. Mã doanh nghiệp vẫn lấy từ mã đăng nhập — làm khác tài liệu API (EP-05-38).
   */
  tenantDirect: (path: string) => `/api${path}`,
  /** Kiểm chứng cô lập doanh nghiệp. Máy chủ mở dưới `/api/tenancy` thay cho `/api/t/system` — làm khác tài liệu API (EP-01-01). */
  tenancy: (path: string) => `/api/tenancy${path}`,
} as const;

const PRE_LOGIN_TENANT = /^\/api\/t\/[a-z0-9][a-z0-9-]*\/auth\//;
const PUBLIC_ADMIN_AUTH = /^\/api\/admin\/auth\/(login|forgot-password|reset-password)(\/|$)/;

/**
 * Điểm cuối PUBLIC không nhận mã thông báo. Không gắn `Authorization` vào chúng:
 * người đang đăng nhập doanh nghiệp A mở trang đăng nhập doanh nghiệp B thì không gửi mã của A sang B.
 */
export function isPublicEndpoint(url: string): boolean {
  return PRE_LOGIN_TENANT.test(url) || PUBLIC_ADMIN_AUTH.test(url) || url.startsWith('/api/payment/') || url.startsWith('/api/public/');
}
