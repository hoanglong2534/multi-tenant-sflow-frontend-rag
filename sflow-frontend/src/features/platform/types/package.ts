/** Kiểu dữ liệu gói dịch vụ, viết tay theo tài liệu API. */
import type { ModuleFlags } from '@/config/modules';
import type { PageQuery } from '@/lib/api/pagination';

import type { QuotaKey } from '@/types/enums';

// Bảy hạn mức nằm ở kiểu dùng chung (báo cáo nền tảng cũng cần); xuất lại để các tệp của feature này giữ đường import cũ
export { QUOTA_KEYS, type QuotaKey } from '@/types/enums';

/**
 * Bảy hạn mức của gói; `null` = không giới hạn.
 * `maxKnowledgeChunks` (trần số đoạn tri thức) có ở tài liệu đặc tả màn nhưng tài liệu CSDL và tài liệu API chưa có —
 * giao diện vẫn gửi, người dùng đã duyệt giữ, chờ cập nhật tài liệu (SCR-12).
 */
export type PackageQuotas = Record<QuotaKey, number | null>;

/** Một gói dịch vụ. */
export interface ServicePackage extends PackageQuotas {
  /** Khoá gói. */
  id: number;
  /** Mã gói, chữ hoa — không sửa sau lần lưu đầu. */
  packageCode: string;
  /** Tên gói. */
  packageName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Mô-đun được bật. */
  features: ModuleFlags;
  /** Số nhân CPU theo cách ghi cũ — máy chủ vẫn trả, giao diện không cho sửa; trần CPU thật là `cpuLimitMillicores`. */
  cpuLimitCores: number | null;
  /** Trần CPU của cụm CSDL riêng của mỗi doanh nghiệp dùng gói, millicore (1000 = 1 nhân), 250–64000; `null` = mặc định của máy chủ. */
  cpuLimitMillicores: number | null;
  /** Trần RAM của cụm CSDL riêng của mỗi doanh nghiệp dùng gói, MB; `null` = mặc định của máy chủ. */
  ramLimitMb: number | null;
  /** Giá một chu kỳ, VND. */
  price: number;
  /** Độ dài một chu kỳ, đơn vị tháng. */
  durationMonths: number;
  /** `true` = đang bán. */
  isActive: boolean;
  /** Số hợp đồng đang tham chiếu gói — khác 0 thì không xoá được, chỉ ngừng bán. */
  activeSubscriptionCount: number;
  /** Số doanh nghiệp đang dùng gói. */
  tenantCount: number;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bộ lọc danh sách gói. */
export interface PackageListQuery extends PageQuery {
  /** `true` chỉ gói đang bán, `false` chỉ gói ngừng bán, bỏ trống = tất cả. */
  active?: boolean;
}

/** Thân yêu cầu tạo / sửa gói. */
export interface PackageInput extends PackageQuotas {
  /** Mã gói — máy chủ bỏ qua khi sửa. */
  packageCode: string;
  /** Tên gói. */
  packageName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Mô-đun được bật; `tickets` luôn `true`. */
  features: ModuleFlags;
  /** Số nhân CPU theo cách ghi cũ — gửi lại nguyên giá trị đang có. */
  cpuLimitCores: number | null;
  /** Trần CPU, millicore. */
  cpuLimitMillicores: number | null;
  /** RAM, MB. */
  ramLimitMb: number | null;
  /** Giá một chu kỳ, VND. */
  price: number;
  /** Số tháng một chu kỳ. */
  durationMonths: number;
  /** Đang bán. */
  isActive: boolean;
  /** Chỉ khi sửa: `true` = đã xem và chấp nhận việc có doanh nghiệp vượt hạn mức mới. */
  acknowledgeOverLimit?: boolean;
}

/** Một doanh nghiệp sẽ vượt một hạn mức nếu gói giảm hạn mức. */
export interface LimitImpactRow {
  /** Mã tenant. */
  tenantCode: string;
  /** Tên tenant. */
  tenantName: string;
  /** Hạn mức bị vượt. */
  limit: QuotaKey;
  /** Mức đang dùng. */
  current: number;
  /** Hạn mức mới. */
  newLimit: number;
}
