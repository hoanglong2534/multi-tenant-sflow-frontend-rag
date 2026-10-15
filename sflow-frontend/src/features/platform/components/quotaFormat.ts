/**
 * Định dạng và giới hạn nhập của bảy hạn mức gói — dùng chung cho danh sách gói (cột), trang tạo/sửa gói (ô nhập), trang
 * khởi tạo doanh nghiệp (thẻ gói), tab Mức sử dụng, popup cảnh báo vượt hạn mức.
 */
import type { Language } from '@/types/enums';
import { formatNumber } from '@/utils/format/number';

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

/**
 * Hiện một giá trị hạn mức hoặc mức dùng: dung lượng kèm "GB" (giữ một chữ số thập phân), số khác định dạng theo ngôn ngữ.
 * @param unlimitedLabel chữ hiện khi `value` là `null` (không giới hạn).
 */
export function formatQuotaValue(key: QuotaKey, value: number | null, language: Language, unlimitedLabel: string): string {
  if (value === null) {
    return unlimitedLabel;
  }
  if (key === 'storageLimitGb') {
    // Dưới 1 GB giữ hai chữ số lẻ — một chữ số thì 40 MB hiện thành "0 GB", dễ hiểu nhầm là chưa dùng gì
    const fractionDigits = value > 0 && value < 1 ? 2 : 1;
    return `${formatNumber(value, language, fractionDigits)} GB`;
  }
  return formatNumber(value, language);
}
