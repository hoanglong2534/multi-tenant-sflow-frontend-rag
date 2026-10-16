/** Kiểu dữ liệu cơ cấu tổ chức: cấp tổ chức, đơn vị, chức danh và danh sách vai trò để chọn — dùng chung cho các trang tổ chức và lớp gọi API. */
import type { PageQuery } from '@/lib/api/pagination';

/** Số cấp tổ chức tối đa của một doanh nghiệp, tính cả cấp gốc mang tên doanh nghiệp. */
export const MAX_ORG_LEVELS = 5;

/** Một cấp tổ chức. */
export interface OrgLevel {
  /** Khoá cấp. */
  id: number;
  /** Thứ tự cấp 1 → 5; số nhỏ là cấp cao. */
  levelOrder: number;
  /** Tên cấp, ví dụ `Phòng ban`. */
  levelName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Số đơn vị đang ở cấp này. */
  departmentCount: number;
}

/** Dữ liệu gửi lên khi thêm hoặc sửa cấp — thứ tự do máy chủ tự gán khi thêm. */
export interface OrgLevelInput {
  /** Tên cấp, 2–100 ký tự. */
  levelName: string;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
}

/** Một người được nhắc tới trong dòng đơn vị (trưởng, phó). */
export interface PersonRef {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
}

/** Cấp của một đơn vị, kèm tên để hiện ngay. */
export interface DepartmentLevelRef {
  /** Khoá cấp. */
  id: number;
  /** Thứ tự cấp. */
  levelOrder: number;
  /** Tên cấp. */
  levelName: string;
}

/** Một dòng đơn vị — dùng cho cả bảng lẫn từng nút của cây. */
export interface DepartmentRow {
  /** Khoá đơn vị. */
  id: number;
  /** Mã đơn vị — không sửa sau khi lưu. */
  deptCode: string;
  /** Tên đơn vị. */
  deptName: string;
  /** Mô tả chức năng; `null` khi bỏ trống. */
  description: string | null;
  /** Cấp của đơn vị. */
  level: DepartmentLevelRef;
  /** Đơn vị cha; `null` với đơn vị gốc. */
  parent: { id: number; deptName: string } | null;
  /** Trưởng đơn vị; `null` khi chưa gán. */
  manager: PersonRef | null;
  /** Phó đơn vị; `null` khi chưa gán. */
  deputyManager: PersonRef | null;
  /** Số nhân viên trực thuộc trực tiếp. */
  memberCount: number;
  /** Số đơn vị con trực tiếp. */
  childCount: number;
}

/** Một nút của cây đơn vị: dòng đơn vị kèm các đơn vị con. */
export interface DepartmentNode extends DepartmentRow {
  /** Đơn vị con, sắp theo tên. */
  children: DepartmentNode[];
}

/** Tham số bảng đơn vị. */
export interface DepartmentQuery extends PageQuery {
  /** Chỉ đơn vị ở cấp này. */
  levelId?: number;
  /**
   * `true` = chỉ đơn vị chưa gán trưởng. Tài liệu API chưa có tham số này — giao diện tự thêm theo bộ lọc của trang
   * Sơ đồ tổ chức, đang chờ duyệt (EP-05-06).
   */
  withoutManager?: boolean;
}

/** Dữ liệu gửi lên khi thêm hoặc sửa đơn vị; mã bị bỏ qua khi sửa. */
export interface DepartmentInput {
  /** Mã đơn vị 2–30 ký tự, chữ hoa, số, `_`, `-`. */
  deptCode: string;
  /** Tên đơn vị 2–150 ký tự. */
  deptName: string;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
  /** Cấp — phải là cấp liền sau cấp của đơn vị cha. */
  levelId: number;
  /** Đơn vị cha; `null` = đơn vị gốc. */
  parentId: number | null;
  /** Trưởng đơn vị; `null` khi chưa gán. */
  managerId: number | null;
  /** Phó đơn vị — phải khác trưởng; `null` khi chưa gán. */
  deputyManagerId: number | null;
}

/** Dữ liệu kéo thả một đơn vị (cả nhánh) sang đơn vị cha khác. */
export interface DepartmentMoveInput {
  /** Đơn vị cha mới. */
  parentId: number;
  /** Cấp mới của đơn vị được kéo — các đơn vị con trong nhánh tự đánh lại cấp theo. */
  levelId: number;
}

/** Một dòng chức danh. */
export interface PositionRow {
  /** Khoá chức danh. */
  id: number;
  /** Mã chức danh — không sửa sau khi lưu. */
  positionCode: string;
  /** Tên chức danh. */
  positionName: string;
  /** Thứ bậc 1 → 99; số nhỏ là bậc cao. */
  rankLevel: number;
  /** Đơn vị áp dụng; `null` = dùng chung toàn doanh nghiệp. */
  department: { id: number; deptName: string } | null;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Vai trò tự gán cho người được đặt vào chức danh. */
  defaultRoles: { id: number; roleName: string }[];
  /** Số nhân viên đang giữ chức danh. */
  holderCount: number;
}

/** Kết quả lưu chức danh. */
export interface PositionSaveResult extends PositionRow {
  /** Câu nhắc khi đổi thứ bậc mà có bước quy trình đang xác định người xử lý theo cấp bậc; `null` khi không có gì cần nhắc. */
  rankWarning: string | null;
}

/** Tham số bảng chức danh. */
export interface PositionQuery extends PageQuery {
  /** Chỉ chức danh áp dụng cho đơn vị này. */
  departmentId?: number;
}

/** Dữ liệu gửi lên khi thêm hoặc sửa chức danh; mã bị bỏ qua khi sửa. */
export interface PositionInput {
  /** Mã chức danh 2–30 ký tự, chữ hoa, số, `_`, `-`. */
  positionCode: string;
  /** Tên chức danh 2–100 ký tự. */
  positionName: string;
  /** Thứ bậc 1 → 99. */
  rankLevel: number;
  /** Đơn vị áp dụng; `null` = dùng chung. */
  departmentId: number | null;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
  /** Vai trò mặc định — ghi lại toàn bộ mỗi lần lưu. */
  defaultRoleIds: number[];
}

/** Một vai trò trong danh sách chọn. */
export interface RoleOption {
  /** Khoá vai trò. */
  id: number;
  /** Mã vai trò. */
  roleCode: string;
  /** Tên vai trò. */
  roleName: string;
  /** `true` với vai trò hệ thống Quản trị doanh nghiệp. */
  isSystem: boolean;
  /** Số quyền của vai trò. */
  permissionCount: number;
  /** Số người đang giữ vai trò. */
  holderCount: number;
}
