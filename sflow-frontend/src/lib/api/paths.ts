/**
 * Bốn nhóm tiền tố đường dẫn API (07 §1.1). Mọi bộ điều hợp HTTP dựng URL qua đây, không viết chuỗi rải rác.
 */
export const apiPaths = {
  /** Phạm vi nền tảng — Master DB */
  admin: (path: string) => `/api/admin${path}`,
  /** Phạm vi tenant — mã tenant lấy từ mã thông báo, KHÔNG từ đường dẫn (BR-16) */
  tenant: (path: string) => `/api/t${path}`,
  /** Trước đăng nhập — ngoại lệ duy nhất có mã tenant trên đường dẫn (07 §1.1, §9.3) */
  tenantAuth: (tenantCode: string, path: string) => `/api/t/${encodeURIComponent(tenantCode)}/auth${path}`,
  /** Thanh toán công khai — chỉ tin chữ ký */
  payment: (path: string) => `/api/payment${path}`,
} as const;

const PRE_LOGIN_TENANT = /^\/api\/t\/[a-z0-9][a-z0-9-]*\/auth\//;
const PUBLIC_ADMIN_AUTH = /^\/api\/admin\/auth\/(login|forgot-password|reset-password)(\/|$)/;

/**
 * Điểm cuối PUBLIC không nhận mã thông báo. Không gắn `Authorization` vào chúng:
 * người đang đăng nhập tenant A mở trang đăng nhập tenant B không gửi mã của A sang B (07 §9.3).
 */
export function isPublicEndpoint(url: string): boolean {
  return PRE_LOGIN_TENANT.test(url) || PUBLIC_ADMIN_AUTH.test(url) || url.startsWith('/api/payment/');
}
