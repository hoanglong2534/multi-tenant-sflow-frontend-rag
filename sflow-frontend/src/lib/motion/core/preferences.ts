/**
 * Ưu tiên chuyển động của người xem — MỘT chỗ đọc `prefers-reduced-motion`, khả năng hover và màn hẹp.
 *
 * - Giảm chuyển động lấy từ hệ điều hành, cập nhật ngay khi người dùng đổi cài đặt (không cần tải lại).
 * - Trang demo được ghi đè tạm (`setReducedMotionOverride`) và làm chậm cả hệ thống (`setMotionTimeScale`)
 *   để soi hiệu ứng; ngoài trang demo hai giá trị này luôn là mặc định.
 * - Kết quả ghi lên <html> dạng `data-motion="full|reduce"` để CSS ở motion.css dùng chung một nguồn.
 */
import { useSyncExternalStore } from 'react';

import { applyMotionCssVariables } from './cssVariables';

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
const HOVER_QUERY = '(hover: hover) and (pointer: fine)';

/** Ưu tiên chuyển động hiện tại của người xem. */
export interface MotionPreferences {
  /** true = chỉ dùng mờ dần hoặc hiện ngay, không dịch chuyển, không chuyển màn bằng View Transitions */
  reduced: boolean;
  /** Thiết bị có chuột thật — hiệu ứng hover chỉ bật khi true */
  canHover: boolean;
  /** Hệ số làm chậm (1 = bình thường) — chỉ trang demo đổi */
  timeScale: number;
}

function media(query: string): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : null;
}

const reduceMedia = media(REDUCE_QUERY);
const hoverMedia = media(HOVER_QUERY);

let reducedOverride: boolean | null = null;
let timeScale = 1;
let snapshot: MotionPreferences = compute();
const listeners = new Set<() => void>();

function compute(): MotionPreferences {
  return {
    reduced: reducedOverride ?? reduceMedia?.matches ?? false,
    canHover: hoverMedia?.matches ?? true,
    timeScale,
  };
}

function publish(): void {
  snapshot = compute();
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.motion = snapshot.reduced ? 'reduce' : 'full';
    applyMotionCssVariables(snapshot.timeScale);
  }
  listeners.forEach((listener) => listener());
}

reduceMedia?.addEventListener('change', publish);
hoverMedia?.addEventListener('change', publish);

/** Gọi một lần ở main.tsx trước khi gắn React — CSS có biến và `data-motion` ngay từ khung hình đầu */
export function initMotionPreferences(): void {
  publish();
}

/** Đọc ưu tiên chuyển động hiện tại (dùng ngoài React). */
export function getMotionPreferences(): MotionPreferences {
  return snapshot;
}

/** Đăng ký nghe khi ưu tiên chuyển động đổi; trả hàm huỷ đăng ký. */
export function subscribeMotionPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Hook đọc ưu tiên chuyển động, tự vẽ lại khi người dùng đổi cài đặt. */
export function useMotionPreferences(): MotionPreferences {
  return useSyncExternalStore(subscribeMotionPreferences, getMotionPreferences, getMotionPreferences);
}

/** Hook trả `true` khi người xem bật giảm chuyển động. */
export function useReducedMotion(): boolean {
  return useMotionPreferences().reduced;
}

/** Chỉ trang demo: null = theo hệ điều hành */
export function setReducedMotionOverride(value: boolean | null): void {
  reducedOverride = value;
  publish();
}

/** Chỉ trang demo: 1 = bình thường, 5 = chậm năm lần */
export function setMotionTimeScale(value: number): void {
  timeScale = value > 0 ? value : 1;
  publish();
}
