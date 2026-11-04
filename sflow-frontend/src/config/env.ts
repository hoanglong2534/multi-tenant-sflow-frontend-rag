/**
 * Nơi DUY NHẤT đọc biến môi trường phía trình duyệt.
 * Mọi biến VITE_* lộ ra trình duyệt — không được chứa bí mật.
 */
import type { ApiMode } from '@/types/common';

function toPositiveInt(raw: string | undefined, fallback: number): number {
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Cấu hình đọc từ biến môi trường. */
export const env = {
  /** Chạy mock hay API thật — đã chốt lúc dựng ở vite.config.ts. Dùng ở chỗ chọn bộ điều hợp, chỗ nạp công cụ gỡ lỗi của mock và chỗ lưu mã đăng nhập (mock: mỗi thẻ một phiên) */
  apiMode: __SFLOW_API_MODE__ as ApiMode,
  /** `true` khi chạy `npm run dev`. */
  isDev: import.meta.env.DEV,
  /** Chỉ chế độ mock: độ trễ giả lập mỗi lời gọi */
  mockLatencyMs: toPositiveInt(import.meta.env.VITE_MOCK_LATENCY_MS, 400),
  /** Chỉ chế độ mock: hạn mã đăng nhập giả, đơn vị phút, mặc định 8 giờ như máy chủ thật */
  mockTokenTtlMin: toPositiveInt(import.meta.env.VITE_MOCK_TOKEN_TTL_MIN, 480),
} as const;
