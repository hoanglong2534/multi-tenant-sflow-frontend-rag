/**
 * Nơi DUY NHẤT đọc biến môi trường phía trình duyệt (11 §7.1, §9 dòng 34).
 * Mọi biến VITE_* lộ ra trình duyệt — không chứa bí mật (NFR-15).
 */
import type { ApiMode } from '@/types/common';

function toPositiveInt(raw: string | undefined, fallback: number): number {
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const env = {
  /** Đã chốt lúc dựng ở vite.config.ts — chỉ lib/api/selectAdapter.ts dùng giá trị này */
  apiMode: __SFLOW_API_MODE__ as ApiMode,
  isDev: import.meta.env.DEV,
  /** Chỉ chế độ mock: độ trễ giả lập mỗi lời gọi */
  mockLatencyMs: toPositiveInt(import.meta.env.VITE_MOCK_LATENCY_MS, 400),
  /** Chỉ chế độ mock: hạn mã thông báo giả, mặc định 8 giờ như NFR-18 */
  mockTokenTtlMin: toPositiveInt(import.meta.env.VITE_MOCK_TOKEN_TTL_MIN, 480),
} as const;
