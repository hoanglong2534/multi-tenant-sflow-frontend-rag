/**
 * Hiện giá trị hạn mức của gói dịch vụ — dùng chung cho các trang gói, doanh nghiệp, giám sát và bảng điều khiển nền tảng.
 */
import type { Language, QuotaKey } from '@/types/enums';

import { formatNumber } from './number';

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

/**
 * Phần trăm đã dùng so với hạn mức, làm tròn xuống số nguyên.
 * @returns `null` khi không giới hạn hoặc hạn mức bằng 0.
 */
export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null || limit === 0) return null;
  // Làm tròn xuống: làm tròn thường thì 449/500 (89,8 %) hiện "90%" và bật cảnh báo từ 90 % khi chưa tới,
  // 4.999/5.000 hiện "100%" khi chưa đầy
  return Math.floor((used * 100) / limit);
}
