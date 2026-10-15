/**
 * Tiến trình khởi động THẬT cho màn chờ khởi động — không phải thanh chạy giả theo thời gian.
 *
 * Hai mốc phải cùng xong: (1) phiên đã kiểm (`bootstrapSession` xong, có hay không có mã đăng nhập)
 * và (2) màn đầu tiên đã gắn (LazyScreen báo). Ba nấc hiển thị: bắt đầu · đã có phiên · sẵn sàng.
 * Trang demo phát lại được bằng `replayBootSplash()` — chỉ mô phỏng thời gian, không đụng tới phiên thật.
 */
import { useSyncExternalStore } from 'react';

/** Trạng thái khởi động mà màn chờ đọc để vẽ. */
export interface BootProgress {
  /** Đã kiểm xong phiên (có hay không có mã đăng nhập). */
  sessionReady: boolean;
  /** Màn đầu tiên đã gắn. */
  pageReady: boolean;
  /** 0 → 1, để vẽ thanh tiến trình */
  ratio: number;
  /** `true` khi cả hai mốc đã xong. */
  done: boolean;
  /** Tăng mỗi lần phát lại ở trang demo — màn chờ dựa vào đây để hiện lại */
  run: number;
}

let state = { sessionReady: false, pageReady: false, run: 0 };
let snapshot: BootProgress = toSnapshot();
const listeners = new Set<() => void>();

function toSnapshot(): BootProgress {
  const ratio =
    state.sessionReady && state.pageReady ? 1 : state.sessionReady || state.pageReady ? 0.6 : 0.15;
  return { ...state, ratio, done: ratio === 1 };
}

function set(next: Partial<typeof state>): void {
  state = { ...state, ...next };
  snapshot = toSnapshot();
  listeners.forEach((listener) => listener());
}

/** Báo mốc "đã kiểm xong phiên". */
export function markBootSessionReady(): void {
  if (!state.sessionReady) set({ sessionReady: true });
}

/** Báo mốc "màn đầu tiên đã gắn". */
export function markBootPageReady(): void {
  if (!state.pageReady) set({ pageReady: true });
}

/** Khởi động đã xong (có phiên + màn đầu đã gắn) — màn gắn trước mốc này là màn ĐẦU TIÊN của lần tải trang */
export function isBootDone(): boolean {
  return snapshot.done;
}

/** Hook đọc tiến trình khởi động, tự vẽ lại khi có mốc mới. */
export function useBootProgress(): BootProgress {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => snapshot,
  );
}

/** Chỉ trang demo: diễn lại một lần khởi động mất khoảng `totalMs` */
export function replayBootSplash(totalMs = 1100): void {
  set({ sessionReady: false, pageReady: false, run: state.run + 1 });
  setTimeout(() => set({ sessionReady: true }), totalMs * 0.5);
  setTimeout(() => set({ pageReady: true }), totalMs);
}
