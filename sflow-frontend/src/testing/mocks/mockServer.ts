/**
 * Hành vi chung của "máy chủ mock": độ trễ giả lập, lỗi đúng hình dạng AppError, giới hạn số lần gọi,
 * và kiểm mã thông báo như TenantFilter. Mọi bộ điều hợp mock dùng các hàm này, không tự viết lại.
 */
import { env } from '@/config/env';
import { AppError, type EndpointCode } from '@/lib/api/envelope';
import { isExpired } from '@/lib/store/token';
import type { MessageParams } from '@/types/common';
import { toApiDate } from '@/utils/format/dateTime';

import { currentMockClaims } from './mockToken';

/** Chờ một khoảng giả lập độ trễ mạng: ±30 % quanh `VITE_MOCK_LATENCY_MS`. */
export function delay(): Promise<void> {
  const base = env.mockLatencyMs;
  const ms = Math.round(base * (0.7 + Math.random() * 0.6));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Chi tiết kèm theo một lỗi mock — cùng các trường của `error` trong khung phản hồi chung. */
interface FailOptions {
  /** Giá trị điền vào câu MSG. */
  params?: MessageParams;
  /** Lỗi theo từng ô của biểu mẫu. */
  fields?: { key: string; message: string }[];
  /** Số giây phải chờ trước khi thử lại (429). */
  retryAfterSec?: number;
  /** Mã tham chiếu cho người dùng báo bộ phận hỗ trợ. */
  reference?: string;
}

/** Ném lỗi đúng hình dạng `AppError` như máy chủ thật trả về — mọi bộ mock báo lỗi qua hàm này. */
export function fail(endpoint: EndpointCode, status: number, code: string, options: FailOptions = {}): never {
  throw new AppError({
    status,
    code,
    endpoint,
    params: options.params,
    fields: options.fields,
    retryAfterSec: options.retryAfterSec,
    reference: options.reference,
  });
}

// ─── Giới hạn tần suất theo "địa chỉ IP" — ở trình duyệt là cả phiên trang ───
/** Nhóm điểm cuối có giới hạn tần suất riêng: đăng nhập, quên mật khẩu, tạo yêu cầu thanh toán, gửi yêu cầu tư vấn. */
type RateGroup = 'login' | 'forgot' | 'payment' | 'contact';
const RATE_RULES: Record<RateGroup, { limit: number; windowMs: number }> = {
  login: { limit: 10, windowMs: 60_000 },
  forgot: { limit: 5, windowMs: 15 * 60_000 },
  payment: { limit: 5, windowMs: 60_000 },
  contact: { limit: 3, windowMs: 10 * 60_000 },
};
const hits: Record<RateGroup, number[]> = { login: [], forgot: [], payment: [], contact: [] };

/** Đếm một lượt gọi của nhóm; vượt giới hạn trong cửa sổ thời gian → 429 kèm số giây phải chờ. */
export function enforceRateLimit(endpoint: EndpointCode, group: RateGroup): void {
  const { limit, windowMs } = RATE_RULES[group];
  const now = Date.now();
  hits[group] = hits[group].filter((at) => now - at < windowMs);
  if (hits[group].length >= limit) {
    const oldest = hits[group][0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    fail(endpoint, 429, 'MSG-17', { retryAfterSec, params: { n: retryAfterSec } });
  }
  hits[group].push(now);
}

/**
 * Kiểm mã đăng nhập như TenantFilter: thiếu, sai dạng, quá hạn → 401 "phiên hết hạn"; dùng mã của khu khác → 403 "không đủ quyền".
 * @returns claim của mã thông báo đang dùng.
 */
export function requireClaims(endpoint: EndpointCode, scope: 'PLATFORM' | 'TENANT') {
  const claims = currentMockClaims();
  if (!claims || isExpired(claims)) fail(endpoint, 401, 'MSG-16');
  const tokenScope = claims.tenant ? 'TENANT' : 'PLATFORM';
  // Dùng mã đăng nhập của khu khác → 403 (đăng nhập nền tảng và doanh nghiệp tách hẳn nhau)
  if (tokenScope !== scope) fail(endpoint, 403, 'MSG-30');
  return claims;
}

/**
 * Ngày `yyyy-MM-dd` theo giờ Việt Nam của một mốc thời gian — như máy chủ thật đặt múi giờ Việt Nam. Không lấy theo giờ UTC:
 * từ 0 giờ tới 7 giờ sáng ngày UTC còn là hôm trước, lệch với ngày giao diện gửi lên.
 */
export function vietnamDateOf(ms: number): string {
  return toApiDate(new Date(ms));
}

/** Ngày hôm nay dạng `yyyy-MM-dd` theo giờ Việt Nam. */
export function today(): string {
  return vietnamDateOf(Date.now());
}

/** Tháng hiện tại dạng `yyyy-MM` theo giờ Việt Nam. */
export function currentMonth(): string {
  return today().slice(0, 7);
}

/** Đổi `yyyy-MM-dd` sang `dd/MM/yyyy` để điền vào câu thông báo. */
export function displayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/** Ngày đầu tháng kế tiếp của tháng `yyyy-MM`, dạng `yyyy-MM-dd` — ngày đặt lại các bộ đếm theo tháng. */
export function firstDayOfNextMonth(month: string): string {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, monthNumber, 1));
  return next.toISOString().slice(0, 10);
}

/** Mốc 0 giờ ngày mai theo giờ Việt Nam, chuỗi ISO 8601. */
export function startOfTomorrow(): string {
  const tomorrow = vietnamDateOf(Date.now() + 86_400_000);
  return new Date(`${tomorrow}T00:00:00+07:00`).toISOString();
}
