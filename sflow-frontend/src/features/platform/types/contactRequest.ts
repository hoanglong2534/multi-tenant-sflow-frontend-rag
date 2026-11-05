/**
 * Kiểu dữ liệu của trang giới thiệu công khai (bảng giá, form đăng ký tư vấn) và màn Yêu cầu tư vấn của quản trị nền tảng.
 * Tài liệu API chưa có các điểm cuối này — giao diện làm thêm, chờ duyệt (EP-03-57).
 */
import type { ModuleFlags } from '@/config/modules';
import type { PageQuery } from '@/lib/api/pagination';

import type { PackageQuotas } from './package';

/** Trạng thái xử lý một yêu cầu tư vấn. */
export const CONTACT_REQUEST_STATUSES = ['NEW', 'CONTACTED', 'CONVERTED', 'REJECTED'] as const;

/** Mới gửi · đã liên hệ · đã tạo doanh nghiệp · không tiếp tục. */
export type ContactRequestStatus = (typeof CONTACT_REQUEST_STATUSES)[number];

/** Một gói đang bán hiện trên bảng giá công khai — không có số liệu nội bộ (số hợp đồng, số doanh nghiệp). */
export interface PublicPackage extends PackageQuotas {
  /** Khoá gói — gửi kèm khi khách chọn gói quan tâm. */
  id: number;
  /**
   * Mã gói, chữ hoa — trang giới thiệu dùng để đánh dấu gói "Phổ biến nhất". Tuỳ chọn: thiếu thì không gói nào được đánh dấu.
   * Giao diện tự thêm vào điểm cuối bảng giá công khai, chờ duyệt (EP-03-57).
   */
  packageCode?: string;
  /** Tên gói. */
  packageName: string;
  /** Mô tả ngắn; `null` khi bỏ trống. */
  description: string | null;
  /** Mô-đun được bật (đơn từ, báo cáo, trợ lý ảo). */
  features: ModuleFlags;
  /** Giá một chu kỳ, VND, chưa gồm thuế GTGT. */
  price: number;
  /** Độ dài một chu kỳ, đơn vị tháng. */
  durationMonths: number;
}

/** Thân yêu cầu gửi từ form đăng ký tư vấn trên trang giới thiệu. */
export interface ContactRequestInput {
  /** Tên công ty, 2–255 ký tự. */
  companyName: string;
  /** Họ tên người liên hệ, 2–100 ký tự. */
  contactName: string;
  /** Thư điện tử để nền tảng liên hệ lại. */
  email: string;
  /** Số điện thoại, 9–15 chữ số (cho phép dấu cách, `+`, `.`, `-`). */
  phone: string;
  /** Gói quan tâm; `null` = chưa chọn. */
  packageId: number | null;
  /** Số người dùng dự kiến; `null` khi bỏ trống. */
  expectedUsers: number | null;
  /** Lời nhắn, tối đa 1000 ký tự; `null` khi bỏ trống. */
  message: string | null;
  /** Ô bẫy chống máy gửi tự động — người thật không thấy nên luôn rỗng. Có chữ thì máy chủ bỏ qua yêu cầu. */
  website: string;
}

/** Một dòng yêu cầu tư vấn ở màn quản trị nền tảng. */
export interface ContactRequestRow {
  /** Khoá yêu cầu. */
  id: number;
  /** Tên công ty. */
  companyName: string;
  /** Họ tên người liên hệ. */
  contactName: string;
  /** Thư điện tử. */
  email: string;
  /** Số điện thoại. */
  phone: string;
  /** Gói quan tâm `{ id, name }`; `null` khi khách chưa chọn hoặc gói đã bị xoá. */
  package: { id: number; name: string } | null;
  /** Số người dùng dự kiến; `null` khi khách bỏ trống. */
  expectedUsers: number | null;
  /** Lời nhắn; `null` khi bỏ trống. */
  message: string | null;
  /** Trạng thái xử lý. */
  status: ContactRequestStatus;
  /** Ghi chú nội bộ của quản trị nền tảng; `null` khi chưa ghi. */
  note: string | null;
  /** Doanh nghiệp đã tạo từ yêu cầu `{ id, code, name }`; `null` khi chưa tạo. */
  tenant: { id: number; code: string; name: string } | null;
  /** Thời điểm gửi, chuỗi ISO 8601. */
  createdAt: string;
  /** Lần đổi gần nhất, chuỗi ISO 8601. */
  updatedAt: string;
}

/** Bộ lọc danh sách yêu cầu tư vấn. */
export interface ContactRequestQuery extends PageQuery {
  /** Từ khoá tìm trong tên công ty, người liên hệ, thư, số điện thoại. */
  q?: string;
  /** Lọc theo trạng thái; bỏ trống = tất cả. */
  status?: ContactRequestStatus;
}

/** Thân yêu cầu đổi trạng thái, ghi chú hoặc gắn doanh nghiệp đã tạo. */
export interface ContactRequestUpdate {
  /** Trạng thái mới. */
  status: ContactRequestStatus;
  /** Ghi chú nội bộ, tối đa 1000 ký tự; `null` để xoá. */
  note: string | null;
  /** Khoá doanh nghiệp đã tạo — chỉ gửi khi chuyển sang "đã tạo doanh nghiệp". */
  tenantId?: number;
}
