/**
 * Tính SẴN kỳ hợp đồng mới để hiện trên trang hợp đồng trước khi gửi — theo ba trường hợp dưới đây. Chỉ để xem trước và điền sẵn
 * giá; máy chủ mới là nơi quyết định và tính lại.
 * - Gia hạn: nối tiếp sau kỳ mới nhất, dài `cycles × durationMonths`, giá = giá gói × số chu kỳ.
 * - Nâng gói (gói mới đắt hơn): từ hôm nay tới hết kỳ hiện tại, giá = chênh lệch × số ngày còn lại ÷ số ngày của kỳ.
 * - Hạ gói (rẻ hơn hoặc bằng): áp dụng từ kỳ kế tiếp, dài một chu kỳ, giá = giá gói mới.
 */
import dayjs from 'dayjs';

import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import type { ServicePackage } from '../types/package';
import type { Subscription, SubscriptionKind } from '../types/tenant';

/** Kỳ mới đã tính sẵn. */
interface SubscriptionTerms {
  /** Ngày bắt đầu, `yyyy-MM-dd`. */
  startDate: string;
  /** Ngày kết thúc, `yyyy-MM-dd`. */
  endDate: string;
  /** Giá đề xuất, VND. */
  price: number;
  /** `true` khi là nâng gói giữa kỳ. */
  isUpgrade: boolean;
}


/** Kỳ chưa huỷ có ngày kết thúc muộn nhất — kỳ mới nối tiếp sau kỳ này. */
export function latestPeriodOf(subscriptions: Subscription[]): Subscription | undefined {
  return subscriptions.filter((item) => item.status !== 'CANCELLED').sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
}

/** Ngày kết thúc của khoảng `months` tháng từ `start` (01/09/2026 + 12 tháng → 31/08/2027). */
function endAfterMonths(start: string, months: number): string {
  return dayjs(start).add(months, 'month').subtract(1, 'day').format(API_DATE_FORMAT);
}

/** Số ngày từ `from` tới `to`, tính cả hai đầu. */
function daysInclusive(from: string, to: string): number {
  return dayjs(to).diff(dayjs(from), 'day') + 1;
}

/**
 * Tính sẵn kỳ mới.
 * @param current gói đang dùng.
 * @param target gói của kỳ mới — trùng `current` khi gia hạn.
 * @param latest kỳ mới nhất chưa huỷ; không có thì kỳ mới bắt đầu từ hôm nay.
 */
export function computeTerms(
  kind: SubscriptionKind,
  current: ServicePackage,
  target: ServicePackage,
  latest: Subscription | undefined,
  cycles: number,
): SubscriptionTerms {
  const today = dayjs().format(API_DATE_FORMAT);
  const nextStart = latest ? dayjs(latest.endDate).add(1, 'day').format(API_DATE_FORMAT) : today;

  if (kind === 'RENEW') {
    return {
      startDate: nextStart,
      endDate: endAfterMonths(nextStart, cycles * current.durationMonths),
      price: current.price * cycles,
      isUpgrade: false,
    };
  }

  const isUpgrade = target.price > current.price && latest !== undefined;
  if (isUpgrade && latest) {
    const remaining = daysInclusive(today, latest.endDate);
    const period = daysInclusive(latest.startDate, latest.endDate);
    const difference = Math.round(((target.price - current.price) * remaining) / period);
    return { startDate: today, endDate: latest.endDate, price: difference, isUpgrade: true };
  }

  return {
    startDate: nextStart,
    endDate: endAfterMonths(nextStart, target.durationMonths),
    price: target.price,
    isUpgrade: false,
  };
}
