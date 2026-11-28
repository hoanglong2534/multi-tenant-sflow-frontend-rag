/**
 * Giới hạn nhập và giá trị mặc định của bảy hạn mức gói — dùng ở trang tạo/sửa gói và tab Mức sử dụng. Cách hiện một giá
 * trị hạn mức nằm ở utils/format/quota.ts (trang báo cáo nền tảng cũng dùng).
 */
import type { QuotaKey } from '../types/package';

/** Khoảng giá trị cho phép của từng hạn mức khi nhập. */
export const QUOTA_RANGES: Record<QuotaKey, { min: number; max: number }> = {
  maxUsers: { min: 1, max: 10_000 },
  maxDepartments: { min: 1, max: 1_000 },
  storageLimitGb: { min: 1, max: 1_000 },
  maxFormTemplates: { min: 1, max: 500 },
  maxTicketsPerMonth: { min: 1, max: 1_000_000 },
  maxAiCallsPerMonth: { min: 0, max: 1_000_000 },
  maxKnowledgeChunks: { min: 0, max: 1_000_000 },
};

/** Giá trị mặc định của ô hạn mức khi tạo gói mới. */
export const QUOTA_DEFAULTS: Record<QuotaKey, number> = {
  maxUsers: 20,
  maxDepartments: 10,
  storageLimitGb: 5,
  maxFormTemplates: 10,
  maxTicketsPerMonth: 500,
  maxAiCallsPerMonth: 0,
  maxKnowledgeChunks: 0,
};

/** Hai hạn mức gắn với mô-đun trợ lý ảo — bằng 0 thì gói không có trợ lý. */
export const AI_QUOTA_KEYS: readonly QuotaKey[] = ['maxAiCallsPerMonth', 'maxKnowledgeChunks'];
