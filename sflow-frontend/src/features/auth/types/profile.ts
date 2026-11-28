/** Kiểu dữ liệu hồ sơ cá nhân của người đang đăng nhập và quy định ảnh đại diện — dùng cho trang Hồ sơ cá nhân và lớp gọi API. */
import type { Gender, Language } from '@/types/enums';

/** Đuôi tệp ảnh đại diện được nhận. */
export const AVATAR_EXTENSIONS = ['jpg', 'jpeg', 'png'] as const;
/** Dung lượng ảnh đại diện tối đa, MB. */
export const AVATAR_MAX_MB = 2;
/** Cạnh ngắn tối thiểu của ảnh đại diện, điểm ảnh. */
export const AVATAR_MIN_EDGE_PX = 100;

/** Hồ sơ của chính mình: trường sửa được và trường chỉ đọc. */
export interface MyProfile {
  /** Tên đăng nhập — chỉ đọc. */
  username: string;
  /** Họ và tên — chỉ đọc, do quản trị doanh nghiệp sửa. */
  fullName: string;
  /** Thư điện tử — chỉ đọc. */
  email: string;
  /** Số điện thoại; `null` khi bỏ trống. */
  phone: string | null;
  /** Giới tính; `null` khi bỏ trống. */
  gender: Gender | null;
  /** Ngày sinh `yyyy-MM-dd`; `null` khi bỏ trống. */
  dob: string | null;
  /** Địa chỉ ảnh đại diện; `null` khi chưa có. */
  avatarUrl: string | null;
  /** Đơn vị — chỉ đọc; `null` khi chưa gán. */
  departmentName: string | null;
  /** Chức danh — chỉ đọc; `null` khi chưa gán. */
  positionName: string | null;
  /** Tên các vai trò đang giữ — chỉ đọc. */
  roleNames: string[];
  /** Ngôn ngữ giao diện. */
  language: Language;
}

/** Các trường người dùng tự sửa được trên hồ sơ của mình. */
export interface MyProfileInput {
  /** Số điện thoại 9–20 ký tự; `null` khi bỏ trống. */
  phone: string | null;
  /** Giới tính; `null` khi bỏ trống. */
  gender: Gender | null;
  /** Ngày sinh `yyyy-MM-dd`, từ 16 đến 100 tuổi; `null` khi bỏ trống. */
  dob: string | null;
  /** Ngôn ngữ giao diện. */
  language: Language;
}
