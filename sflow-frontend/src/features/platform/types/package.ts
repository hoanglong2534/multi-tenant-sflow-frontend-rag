/** Hợp đồng dữ liệu của GÓI DỊCH VỤ (MOD-03) — viết tay từ 07 §7.1 (EP-03-01 → 07). */
import type { ModuleFlags } from '@/config/modules';
import type { PageQuery } from '@/lib/api/pagination';

/** Tên bảy hạn mức của gói, đúng tên trường trong thân yêu cầu của 07 EP-03-03. */
export const QUOTA_KEYS = [
  'maxUsers',
  'maxDepartments',
  'storageLimitGb',
  'maxFormTemplates',
  'maxTicketsPerMonth',
  'maxAiCallsPerMonth',
  'maxKnowledgeChunks',
] as const;
/** Một hạn mức, lấy từ `QUOTA_KEYS`. */
export type QuotaKey = (typeof QUOTA_KEYS)[number];

/**
 * Bảy hạn mức của gói; `null` = không giới hạn (BR-84).
 * `maxKnowledgeChunks` (trần số đoạn tri thức, BR-90) có ở 02 SCR-12 nhưng `06`/`07` chưa có cột — nợ thiết kế L02.
 */
export type PackageQuotas = Record<QuotaKey, number | null>;

/** Một gói dịch vụ (EP-03-01, EP-03-02). */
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
  /** Số nhân CPU — chỉ ghi trên hợp đồng, không thực thi (OS-08). */
  cpuLimitCores: number | null;
  /** RAM, đơn vị MB — chỉ ghi trên hợp đồng (OS-08). */
  ramLimitMb: number | null;
  /** Giá một chu kỳ, VND. */
  price: number;
  /** Độ dài một chu kỳ, đơn vị tháng. */
  durationMonths: number;
  /** `true` = đang bán. */
  isActive: boolean;
  /** Số hợp đồng đang tham chiếu gói — khác 0 thì không xoá được, chỉ ngừng bán (BR-03). */
  activeSubscriptionCount: number;
  /** Số doanh nghiệp đang dùng gói. */
  tenantCount: number;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Bộ lọc danh sách gói (EP-03-01). */
export interface PackageListQuery extends PageQuery {
  /** `true` chỉ gói đang bán, `false` chỉ gói ngừng bán, bỏ trống = tất cả. */
  active?: boolean;
}

/** Thân yêu cầu tạo / sửa gói (EP-03-03, EP-03-04). */
export interface PackageInput extends PackageQuotas {
  /** Mã gói — máy chủ bỏ qua khi sửa. */
  packageCode: string;
  /** Tên gói. */
  packageName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Mô-đun được bật; `tickets` luôn `true`. */
  features: ModuleFlags;
  /** Số nhân CPU. */
  cpuLimitCores: number | null;
  /** RAM, MB. */
  ramLimitMb: number | null;
  /** Giá một chu kỳ, VND. */
  price: number;
  /** Số tháng một chu kỳ. */
  durationMonths: number;
  /** Đang bán. */
  isActive: boolean;
  /** Chỉ khi sửa: `true` = đã xem và chấp nhận việc có tenant vượt hạn mức mới (BR-08). */
  acknowledgeOverLimit?: boolean;
}

/** Một tenant sẽ vượt một hạn mức nếu gói giảm hạn mức (EP-03-07). */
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
