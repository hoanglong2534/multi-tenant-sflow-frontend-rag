/** Kiểu dữ liệu nhân viên: danh sách, hồ sơ, khoá tài khoản, đặt lại mật khẩu, gán vai trò, dữ liệu cá nhân và nhập hàng loạt. */
import type { PermissionCode } from '@/config/permissions';
import type { Page, PageQuery } from '@/lib/api/pagination';
import type { Gender, Language, UserStatus } from '@/types/enums';

/** Vai trò rút gọn gắn trên một người. */
export interface UserRoleRef {
  /** Khoá vai trò. */
  id: number;
  /** Tên vai trò. */
  roleName: string;
}

/** Chức danh rút gọn gắn trên một người. */
export interface UserPositionRef {
  /** Khoá chức danh. */
  id: number;
  /** Tên chức danh. */
  positionName: string;
  /** Thứ bậc; số nhỏ là bậc cao. */
  rankLevel: number;
}

/** Một dòng của bảng nhân viên. */
export interface UserRow {
  /** Khoá người dùng. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** Họ và tên. */
  fullName: string;
  /** Thư điện tử. */
  email: string;
  /** Địa chỉ ảnh đại diện; `null` khi chưa có. */
  avatarUrl: string | null;
  /** Đơn vị; `isManager` = người này là trưởng đơn vị đó. `null` khi chưa gán. */
  department: { id: number; deptName: string; isManager: boolean } | null;
  /** Chức danh; `null` khi chưa gán. */
  position: UserPositionRef | null;
  /** Vai trò đang giữ. */
  roles: UserRoleRef[];
  /** Trạng thái tài khoản. */
  status: UserStatus;
  /** Khoá tạm do nhập sai mật khẩu tới mốc này, chuỗi ISO 8601; `null` khi không bị khoá tạm. */
  lockedUntil: string | null;
  /** Lần đăng nhập gần nhất, chuỗi ISO 8601; `null` = chưa đăng nhập. */
  lastLoginAt: string | null;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Hạn mức số người dùng của gói đang áp dụng. */
export interface UserQuota {
  /** Tên gói dịch vụ. */
  packageName: string;
  /** Số người dùng tối đa; `null` = không giới hạn. */
  limit: number | null;
  /** Số người dùng hiện có (không tính người đã xoá). */
  current: number;
}

/**
 * Một trang nhân viên kèm hạn mức số người dùng cho đầu trang. Máy chủ trả hạn mức trong `meta.quota` — tài liệu API chưa
 * có trường này, giao diện tự thêm, đang chờ duyệt (EP-05-22).
 */
export interface UserPage extends Page<UserRow> {
  /** Hạn mức số người dùng. */
  quota: UserQuota;
}

/** Tham số bảng nhân viên. Bộ lọc nhiều giá trị gửi lặp tham số. */
export interface UserQuery extends PageQuery {
  /** Đơn vị — gồm cả đơn vị con. */
  departmentId?: number[];
  /** Chức danh. */
  positionId?: number[];
  /** Vai trò. */
  roleId?: number[];
  /** Trạng thái; bỏ trống thì máy chủ chỉ trả người đang hoạt động. */
  status?: UserStatus[];
}

/** Một đơn vị người này đang làm trưởng. */
export interface ManagedDepartment {
  /** Khoá đơn vị. */
  id: number;
  /** Tên đơn vị. */
  deptName: string;
  /** Số nhân viên trực thuộc trực tiếp. */
  memberCount: number;
}

/**
 * Thống kê đơn từ của một người, hiện ở popup xoá và ẩn danh. Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ
 * duyệt (EP-05-24).
 */
export interface UserTicketStats {
  /** Số đơn đã gửi. */
  submitted: number;
  /** Số bước đã xử lý. */
  processed: number;
  /** Số việc đang giữ chưa xong. */
  pending: number;
}

/** Hồ sơ đầy đủ một nhân viên. */
export interface UserProfile {
  /** Khoá người dùng. */
  id: number;
  /** Tên đăng nhập — không sửa sau khi tạo. */
  username: string;
  /** Thư điện tử. */
  email: string;
  /** Họ và tên. */
  fullName: string;
  /** Số điện thoại; `null` khi bỏ trống. */
  phone: string | null;
  /** Giới tính; `null` khi bỏ trống. */
  gender: Gender | null;
  /** Ngày sinh `yyyy-MM-dd`; `null` khi bỏ trống. */
  dob: string | null;
  /** Địa chỉ ảnh đại diện; `null` khi chưa có. */
  avatarUrl: string | null;
  /** Đơn vị; `null` khi chưa gán. */
  department: { id: number; deptName: string } | null;
  /** Chức danh; `null` khi chưa gán. */
  position: UserPositionRef | null;
  /** Ngôn ngữ giao diện. */
  language: Language;
  /** `true` khi phải đổi mật khẩu ở lần đăng nhập kế. */
  mustChangePassword: boolean;
  /** Trạng thái tài khoản. */
  status: UserStatus;
  /** Khoá tạm tới mốc này, chuỗi ISO 8601; `null` khi không bị khoá tạm. */
  lockedUntil: string | null;
  /** Vai trò đang giữ. */
  roles: UserRoleRef[];
  /** Quyền hiệu lực — hợp tập quyền của các vai trò, bỏ trùng. */
  effectivePermissions: PermissionCode[];
  /** Các đơn vị người này đang làm trưởng. */
  managedDepartments: ManagedDepartment[];
  /** Thống kê đơn từ. */
  ticketStats: UserTicketStats;
}

/** Dữ liệu gửi lên khi tạo hoặc sửa hồ sơ nhân viên; tên đăng nhập bị bỏ qua khi sửa. */
export interface UserInput {
  /** Tên đăng nhập 3–50 ký tự: chữ, số, `.`, `_`, `-`. */
  username: string;
  /** Thư điện tử 6–100 ký tự. */
  email: string;
  /** Họ và tên 3–100 ký tự. */
  fullName: string;
  /** Số điện thoại 9–20 ký tự; `null` khi bỏ trống. */
  phone: string | null;
  /** Giới tính; `null` khi bỏ trống. */
  gender: Gender | null;
  /** Ngày sinh `yyyy-MM-dd`, từ 16 đến 100 tuổi; `null` khi bỏ trống. */
  dob: string | null;
  /** Đơn vị. */
  departmentId: number;
  /** Chức danh. */
  positionId: number;
  /** Ngôn ngữ giao diện. */
  language: Language;
  /** Buộc đổi mật khẩu ở lần đăng nhập đầu. */
  mustChangePassword: boolean;
}

/** Kết quả tạo tài khoản. */
export interface UserCreateResult {
  /** Khoá người dùng vừa tạo. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** `false` khi dịch vụ thư lỗi — tài khoản vẫn được tạo. */
  mailSent: boolean;
}

/** Dữ liệu khoá hoặc mở khoá tài khoản. */
export interface UserStatusInput {
  /** `LOCKED` = khoá, `ACTIVE` = mở khoá. */
  targetStatus: 'LOCKED' | 'ACTIVE';
  /** Lý do 5–500 ký tự — bắt buộc khi khoá; `null` khi bỏ trống. */
  reason: string | null;
}

/** Cách đặt lại mật khẩu: sinh ngẫu nhiên và gửi thư, hoặc đặt mật khẩu cụ thể. */
export type ResetPasswordMode = 'GENERATE' | 'SPECIFIC';

/** Dữ liệu đặt lại mật khẩu cho nhân viên. */
export interface ResetPasswordInput {
  /** Cách đặt lại. */
  mode: ResetPasswordMode;
  /** Mật khẩu mới khi đặt cụ thể; `null` khi sinh ngẫu nhiên. */
  newPassword: string | null;
  /** Buộc đổi ở lần đăng nhập kế. */
  mustChangePassword: boolean;
}

/** Cách gán vai trò hàng loạt: thêm vào vai trò hiện có, hoặc thay toàn bộ. */
export type BulkRoleMode = 'ADD' | 'REPLACE';

/** Dữ liệu gán vai trò hàng loạt. */
export interface BulkRoleInput {
  /** Những người được gán. */
  userIds: number[];
  /** Vai trò được gán. */
  roleIds: number[];
  /** Cách gán. */
  mode: BulkRoleMode;
}

/** Dữ liệu ẩn danh một nhân viên. */
export interface AnonymizeInput {
  /** Họ tên gõ lại — phải khớp chính xác họ tên hiện tại. */
  confirmFullName: string;
  /** Lý do 5–500 ký tự. */
  reason: string;
}

/** Định dạng tệp dữ liệu cá nhân: bảng tính, hoặc dữ liệu để trình duyệt tự dựng PDF. */
export type PersonalDataFormat = 'xlsx' | 'json';

/** Một đơn đã gửi trong tệp dữ liệu cá nhân. */
export interface PersonalDataTicket {
  /** Mã đơn. */
  ticketCode: string;
  /** Tiêu đề đơn. */
  title: string;
  /** Lúc gửi, chuỗi ISO 8601. */
  submittedAt: string;
}

/** Dữ liệu cá nhân của một nhân viên dạng có cấu trúc — dùng để dựng tệp PDF ở trình duyệt. */
export interface PersonalData {
  /** Thông tin định danh: tên đăng nhập, họ tên, giới tính, ngày sinh. */
  identity: { username: string; fullName: string; gender: Gender | null; dob: string | null };
  /** Thông tin liên hệ. */
  contact: { email: string; phone: string | null };
  /** Đơn vị và chức danh hiện tại. */
  organization: { departmentName: string | null; positionName: string | null };
  /** Tên các vai trò đang giữ. */
  roles: string[];
  /** Đơn đã gửi. */
  tickets: PersonalDataTicket[];
  /** Số bước đã xử lý. */
  processedStepCount: number;
  /** Lúc xuất, chuỗi ISO 8601. */
  exportedAt: string;
}

/** Một lỗi trên một dòng của tệp nhập. */
export interface ImportRowError {
  /** Cột bị lỗi, ví dụ `username`. */
  column: string;
  /** Lý do lỗi, đã dựng thành câu. */
  message: string;
}

/** Một dòng của tệp nhập sau khi kiểm. */
export interface ImportRow {
  /** Số dòng trong tệp (dòng tiêu đề là dòng 1). */
  row: number;
  /** `true` khi dòng hợp lệ. */
  valid: boolean;
  /** Tên đăng nhập đọc được. */
  username: string;
  /** Họ tên đọc được. */
  fullName: string;
  /** Các lỗi của dòng; rỗng khi hợp lệ. */
  errors: ImportRowError[];
}

/** Kết quả đọc và kiểm tệp nhập — chưa ghi gì. */
export interface ImportPreview {
  /** Tên tệp đã tải lên. */
  fileName: string;
  /** Số dòng hợp lệ. */
  validCount: number;
  /** Số dòng lỗi. */
  errorCount: number;
  /** Hạn mức số người dùng: tối đa, đang dùng, còn lại; `limit`, `remaining` là `null` khi không giới hạn. */
  quota: { limit: number | null; current: number; remaining: number | null };
  /** Mọi dòng của tệp, theo thứ tự trong tệp. */
  rows: ImportRow[];
}

/** Kết quả nhập hàng loạt. */
export interface ImportResult {
  /** Số tài khoản đã tạo. */
  created: number;
  /** Số dòng lỗi bị bỏ qua. */
  skipped: number;
  /** Số thư thông báo gửi lỗi. */
  mailFailed: number;
}
