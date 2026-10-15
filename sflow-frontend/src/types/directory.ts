/**
 * Kiểu dữ liệu danh bạ người dùng trong doanh nghiệp — phần đủ cho ô chọn người, lấy từ API `GET /api/t/users`.
 * Dùng chung vì ô chọn người có ở nhiều feature: lọc người thực hiện ở nhật ký, chọn trưởng đơn vị, chọn người duyệt.
 */
import type { UserStatus } from './enums';

/** Thông tin rút gọn của một người dùng, đủ để hiện trong ô chọn người. */
export interface UserSummary {
  /** Khoá người dùng trong doanh nghiệp. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** Họ và tên. */
  fullName: string;
  /** Địa chỉ ảnh đại diện; `null` khi chưa có ảnh. */
  avatarUrl: string | null;
  /** Trạng thái tài khoản — đang hoạt động, ngừng hay bị khoá. */
  status: UserStatus;
}
