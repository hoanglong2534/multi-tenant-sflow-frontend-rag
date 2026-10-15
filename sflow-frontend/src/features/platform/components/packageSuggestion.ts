/**
 * Gợi ý gói cho nút *Đề xuất nâng gói* của SCR-21 (02 SCR-21 mục e): gói ĐANG BÁN rẻ nhất, khác gói hiện tại, mà mọi mức
 * đang dùng đều không vượt hạn mức. `07` chưa có điểm cuối riêng nên giao diện tự tính từ danh sách gói (nợ tài liệu).
 */
import type { PackageQuotas, ServicePackage } from '../types/package';
import { QUOTA_KEYS } from '../types/package';
import type { UsageMetric } from '../types/tenant';

/** `true` khi bộ hạn mức `quotas` chứa được mọi mức đang dùng; hạn mức `null` là không giới hạn. */
function fitsUsage(quotas: PackageQuotas, metrics: Record<keyof PackageQuotas, UsageMetric>): boolean {
  return QUOTA_KEYS.every((key) => {
    const limit = quotas[key];
    return limit === null || metrics[key].used <= limit;
  });
}

/**
 * Gói nhỏ nhất đáp ứng đủ mức dùng hiện tại.
 * @param packages danh sách gói — chỉ xét gói đang bán.
 * @returns gói gợi ý; `null` khi không gói nào đủ (giao diện báo MSG-69).
 */
export function suggestPackage(
  currentPackageId: number,
  metrics: Record<keyof PackageQuotas, UsageMetric>,
  packages: readonly ServicePackage[],
): ServicePackage | null {
  const candidates = packages
    .filter((item) => item.isActive && item.id !== currentPackageId && fitsUsage(item, metrics))
    .sort((a, b) => a.price - b.price);
  return candidates[0] ?? null;
}
