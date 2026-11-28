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

/** Một đơn vị trong cây đơn vị rút gọn — đủ cho ô chọn đơn vị. */
export interface DirectoryDepartment {
  /** Khoá đơn vị. */
  id: number;
  /** Mã đơn vị. */
  deptCode: string;
  /** Tên đơn vị. */
  deptName: string;
  /** Các đơn vị con. */
  children: DirectoryDepartment[];
}

/** Một vai trò rút gọn — đủ cho ô chọn vai trò. */
export interface DirectoryRole {
  /** Khoá vai trò. */
  id: number;
  /** Mã vai trò. */
  roleCode: string;
  /** Tên vai trò. */
  roleName: string;
}

/** Một chức danh rút gọn kèm thứ bậc. */
export interface DirectoryPosition {
  /** Khoá chức danh. */
  id: number;
  /** Mã chức danh. */
  positionCode: string;
  /** Tên chức danh. */
  positionName: string;
  /** Thứ bậc 1 → 99; số nhỏ là bậc cao. */
  rankLevel: number;
}

/** Một quy trình đang dùng rút gọn — đủ cho ô chọn quy trình áp dụng của mẫu đơn. */
export interface DirectoryWorkflow {
  /** Khoá quy trình. */
  id: number;
  /** Mã quy trình. */
  workflowCode: string;
  /** Tên quy trình. */
  workflowName: string;
  /** Số bước. */
  stepCount: number;
}
