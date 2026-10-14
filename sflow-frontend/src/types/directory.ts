/**
 * Danh bạ người dùng trong tenant — tập con của một dòng EP-05-22 `GET /api/t/users` (07 §8) đủ cho ô chọn người.
 * Dùng chung vì ô chọn người có ở nhiều feature: bộ lọc người thực hiện SCR-38, chọn trưởng đơn vị SCR-31-M1,
 * chọn người duyệt SCR-47.
 */
import type { UserStatus } from './enums';

/** Thông tin rút gọn của một người dùng, đủ để hiện trong ô chọn người. */
export interface UserSummary {
  /** Khoá người dùng trong tenant. */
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
