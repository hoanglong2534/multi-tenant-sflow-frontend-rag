/**
 * Kiểu dữ liệu của phiên đăng nhập (danh tính, quyền, nhận diện), viết tay theo tài liệu API.
 * Dùng chung vì khung trang, bộ chặn tuyến và đổi ngôn ngữ đều là phần dùng chung.
 */
import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';

import type { Language } from './enums';

/** Thông tin quản trị viên nền tảng đang đăng nhập (`GET /api/admin/me`). */
export interface PlatformMeResponse {
  /** Khoá tài khoản. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** Họ tên. */
  fullName: string;
  /** Địa chỉ thư. */
  email: string;
  /** Luôn là phạm vi nền tảng. */
  scope: 'PLATFORM';
  /** `true` khi phải đổi mật khẩu trước khi dùng tiếp. */
  mustChangePassword: boolean;
}

/** Nhận diện của doanh nghiệp sau đăng nhập. */
export interface TenantBrandingInfo {
  /** Mã doanh nghiệp. */
  code: string;
  /** Tên hiển thị. */
  displayName: string;
  /** Địa chỉ logo; `null` khi chưa có. */
  logoUrl: string | null;
  /** Màu chủ đạo `#RRGGBB`; `null` khi dùng màu mặc định. */
  primaryColor: string | null;
}

/** Một người đang uỷ quyền cho người dùng hiện tại. */
export interface ActingFor {
  /** Họ tên người uỷ quyền. */
  fullName: string;
  /** Ngày kết thúc uỷ quyền, `yyyy-MM-dd`. */
  toDate: string;
}

/** Thông tin người dùng doanh nghiệp đang đăng nhập (`GET /api/t/me`): danh tính, TẬP QUYỀN, mô-đun, nhận diện. Mã đăng nhập không mang quyền nên phải lấy ở đây. */
export interface TenantMeResponse {
  /** Danh tính người dùng. */
  user: {
    /** Khoá người dùng. */
    id: number;
    /** Tên đăng nhập. */
    username: string;
    /** Họ tên. */
    fullName: string;
    /** Địa chỉ ảnh đại diện; `null` khi chưa có. */
    avatarUrl: string | null;
    /** Ngôn ngữ giao diện đã lưu. */
    language: Language;
    /** Đơn vị trực thuộc; `null` khi chưa xếp. */
    departmentId: number | null;
    /** Chức danh; `null` khi chưa có. */
    positionId: number | null;
  };
  /** Nhận diện doanh nghiệp. */
  tenant: TenantBrandingInfo;
  /** Mã quyền của người dùng. */
  permissions: PermissionCode[];
  /** Chỉ để hiện mục Hợp đồng và hoá đơn và trang Kiểm chứng cô lập — hai chỗ duy nhất kiểm theo vai trò. */
  isTenantAdmin: boolean;
  /** Các đơn vị người dùng đang làm quản lý. */
  managedDepartmentIds: number[];
  /**
   * Uỷ quyền người khác giao cho người dùng đang có hiệu lực hôm nay — để mọi màn hiện dải "Bạn đang thay mặt … duyệt đơn
   * tới hết ngày …". Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-04-15).
   */
  actingFor: ActingFor[];
  /** Mô-đun đang bật theo gói. */
  modules: ModuleFlags;
  /** `true` khi phải đổi mật khẩu trước khi dùng tiếp. */
  mustChangePassword: boolean;
  /** `true` khi người dùng chưa xác nhận thông báo xử lý dữ liệu cá nhân → phải hiện màn chặn. */
  privacyNoticeRequired: boolean;
}

/** Thân yêu cầu lưu ngôn ngữ giao diện (`PUT /api/t/profile/language`). */
export interface UpdateLanguageRequest {
  /** Ngôn ngữ mới. */
  language: Language;
}
