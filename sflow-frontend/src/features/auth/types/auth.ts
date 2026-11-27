/**
 * Kiểu dữ liệu đăng nhập và mật khẩu, viết tay theo JSON máy chủ trả. Tên trường camelCase đúng như JSON của API.
 */
import type { Language } from '@/types/enums';

/** Thân yêu cầu đăng nhập. */
export interface LoginRequest {
  /** Tên đăng nhập, 3–50 ký tự: chữ không dấu, số, `.`, `_`, `-`. */
  username: string;
  /** Mật khẩu, 8–100 ký tự. */
  password: string;
}

/** Kết quả đăng nhập nền tảng — mã đăng nhập KHÔNG có claim `tenant`. */
export interface PlatformLoginResponse {
  /** Mã đăng nhập (JWT). */
  token: string;
  /** Thời điểm mã hết hạn, ISO 8601. */
  expiresAt: string;
  /** Người vừa đăng nhập. */
  user: { id: number; username: string; fullName: string; scope: 'PLATFORM' };
}

/** Kết quả đăng nhập doanh nghiệp — mã đăng nhập chỉ mang danh tính `{ sub, tenant, iat, exp }`, không kèm tập quyền. */
export interface TenantLoginResponse {
  /** Mã đăng nhập (JWT). */
  token: string;
  /** Thời điểm mã hết hạn, ISO 8601. */
  expiresAt: string;
  /** `true` khi phải đổi mật khẩu trước khi dùng tiếp. */
  mustChangePassword: boolean;
  /** `true` khi phải xác nhận thông báo xử lý dữ liệu cá nhân. */
  privacyNoticeRequired: boolean;
  /** Người vừa đăng nhập. */
  user: { id: number; username: string; fullName: string; language: Language };
}

/** Nhận diện cho màn đăng nhập doanh nghiệp. KHÔNG có trạng thái doanh nghiệp, để người lạ không dò được. */
export interface LoginBrandingResponse {
  /** Mã doanh nghiệp. */
  tenantCode: string;
  /** Tên hiển thị. */
  displayName: string;
  /** Địa chỉ logo; `null` khi chưa có. */
  logoUrl: string | null;
  /** Màu chủ đạo `#RRGGBB`; `null` khi dùng màu mặc định. */
  primaryColor: string | null;
  /** Ngôn ngữ mặc định của doanh nghiệp. */
  defaultLanguage: Language;
}

/** Thân yêu cầu gửi thư đặt lại mật khẩu — máy chủ luôn trả thành công, kể cả khi địa chỉ không tồn tại. */
export interface ForgotPasswordRequest {
  /** Địa chỉ thư của tài khoản. */
  email: string;
}

/** Thân yêu cầu kiểm liên kết đặt lại mật khẩu. */
export interface VerifyResetTokenRequest {
  /** Mã đặt lại lấy từ liên kết trong thư. */
  token: string;
}

/** Kết quả kiểm liên kết đặt lại mật khẩu. */
export interface VerifyResetTokenResponse {
  /** `true` khi liên kết còn dùng được. */
  valid: boolean;
  /** Thời điểm liên kết hết hạn, ISO 8601. */
  expiresAt: string;
}

/** Thân yêu cầu đặt mật khẩu mới bằng liên kết đặt lại. */
export interface ResetPasswordRequest {
  /** Mã đặt lại lấy từ liên kết trong thư. */
  token: string;
  /** Mật khẩu mới. */
  newPassword: string;
  /** Nhập lại mật khẩu mới. */
  confirmPassword: string;
}

/** Thân yêu cầu đổi mật khẩu khi đã đăng nhập. */
export interface ChangePasswordRequest {
  /** Mật khẩu hiện tại. */
  currentPassword: string;
  /** Mật khẩu mới. */
  newPassword: string;
  /** Nhập lại mật khẩu mới. */
  confirmPassword: string;
}

/** Thao tác trước đăng nhập nhắm tới phạm vi nào — quyết định gọi nhóm /api/admin/auth hay /api/t/{code}/auth */
export type AuthTarget = { scope: 'PLATFORM' } | { scope: 'TENANT'; tenantCode: string };
