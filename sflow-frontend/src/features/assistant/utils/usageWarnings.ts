/**
 * Chọn các hạn mức trợ lý đã dùng từ 90 % trở lên để hiện dải cảnh báo ở trang Kho tri thức và trang Mức dùng trợ lý:
 * lượt hỏi trong tháng (chỉ khi dùng khoá của nền tảng) và số đoạn tri thức (áp cả khi dùng khoá riêng).
 */
import { USAGE_WARNING_PERCENT } from '@/components/status/UsageBar';

import { usagePercent } from './knowledgeStatus';

/** Hạn mức được cảnh báo: lượt hỏi trong tháng · số đoạn tri thức. */
export type UsageMetric = 'aiCalls' | 'chunks';

/** Một hạn mức đã dùng từ 90 % trở lên. */
export interface UsageWarning {
  /** Hạn mức nào. */
  metric: UsageMetric;
  /** Phần trăm đã dùng. */
  percent: number;
  /** Mức đã dùng. */
  used: number;
  /** Hạn mức. */
  limit: number;
}

/** Số đo đầu vào — trang Kho tri thức và trang Mức dùng có cùng các trường này. */
export interface UsageNumbers {
  /** Lượt hỏi trong tháng. */
  aiCallUsed: number;
  /** Hạn mức lượt hỏi; `null` = không giới hạn. */
  aiCallLimit: number | null;
  /** `true` khi dùng khoá riêng — lượt hỏi không tính vào hạn mức gói. */
  usesOwnKey: boolean;
  /** Số đoạn đang lưu. */
  chunkUsed: number;
  /** Trần số đoạn; `null` = không giới hạn. */
  chunkLimit: number | null;
}

/** Một hạn mức nếu đã dùng từ 90 % trở lên; không thì `null`. */
function warningOf(metric: UsageMetric, used: number, limit: number | null): UsageWarning | null {
  const percent = usagePercent(used, limit);
  if (percent === null || limit === null || percent < USAGE_WARNING_PERCENT) return null;
  return { metric, percent, used, limit };
}

/** Các hạn mức cần cảnh báo, lượt hỏi trước. */
export function usageWarnings(numbers: UsageNumbers): UsageWarning[] {
  const calls = numbers.usesOwnKey ? null : warningOf('aiCalls', numbers.aiCallUsed, numbers.aiCallLimit);
  const chunks = warningOf('chunks', numbers.chunkUsed, numbers.chunkLimit);
  return [calls, chunks].filter((warning): warning is UsageWarning => warning !== null);
}
