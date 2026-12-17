/**
 * Tính SẴN kỳ hợp đồng mới để hiện trên trang hợp đồng trước khi gửi — theo ba trường hợp dưới đây. Chỉ để xem trước và điền sẵn
 * giá; máy chủ mới là nơi quyết định và tính lại.
 * - Gia hạn: nối tiếp sau kỳ mới nhất, dài `cycles × durationMonths`, giá = giá gói × số chu kỳ.
 * - Nâng gói (gói mới đắt hơn): từ hôm nay tới hết kỳ đang chạy (kỳ chứa ngày hôm nay), giá = chênh lệch × số ngày còn lại
 *   ÷ số ngày của kỳ đó. Kỳ đã gia hạn trước (chưa tới) giữ nguyên gói đã mua.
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
function latestPeriodOf(subscriptions: Subscription[]): Subscription | undefined {
  return subscriptions.filter((item) => item.status !== 'CANCELLED').sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
}

/**
 * Kỳ đang chạy: kỳ chưa huỷ có ngày bắt đầu không sau hôm nay và ngày kết thúc không trước hôm nay.
 * Khác kỳ mới nhất khi doanh nghiệp đã gia hạn trước một kỳ chưa tới.
 * @param today ngày hôm nay, `yyyy-MM-dd`.
 */
function runningPeriodOf(subscriptions: Subscription[], today: string): Subscription | undefined {
  return subscriptions.find((item) => item.status !== 'CANCELLED' && item.startDate <= today && item.endDate >= today);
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
 * @param subscriptions mọi kỳ hợp đồng của doanh nghiệp.
 */
export function computeTerms(
  kind: SubscriptionKind,
  current: ServicePackage,
  target: ServicePackage,
  subscriptions: Subscription[],
  cycles: number,
): SubscriptionTerms {
  const today = dayjs().format(API_DATE_FORMAT);
  const latest = latestPeriodOf(subscriptions);
  const running = runningPeriodOf(subscriptions, today);
  const nextStart = latest ? dayjs(latest.endDate).add(1, 'day').format(API_DATE_FORMAT) : today;

  if (kind === 'RENEW') {
    return {
      startDate: nextStart,
      endDate: endAfterMonths(nextStart, cycles * current.durationMonths),
      price: current.price * cycles,
      isUpgrade: false,
    };
  }

  // Không có kỳ đang chạy (đã hết hạn) thì không có gì để nâng giữa kỳ — gói mới áp từ kỳ kế tiếp như hạ gói
  if (target.price > current.price && running) {
    const remaining = daysInclusive(today, running.endDate);
    const period = daysInclusive(running.startDate, running.endDate);
    const difference = Math.round(((target.price - current.price) * remaining) / period);
    return { startDate: today, endDate: running.endDate, price: difference, isUpgrade: true };
  }

  return {
    startDate: nextStart,
    endDate: endAfterMonths(nextStart, target.durationMonths),
    price: target.price,
    isUpgrade: false,
  };
}
