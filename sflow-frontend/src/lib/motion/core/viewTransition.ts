/**
 * Hiệu ứng chuyển màn bằng View Transitions API, có đường dự phòng.
 *
 * React Router 6 chỉ hỗ trợ `viewTransition` với data router; SFLOW dùng BrowserRouter khai báo,
 * nên tự gọi `document.startViewTransition`. Trình tự một lần chuyển:
 *   1. Nạp trước mã của màn đích (tối đa PRELOAD_WAIT_MS) — ảnh chụp màn mới không phải khung xương.
 *   2. startViewTransition: trình duyệt chụp màn cũ → gọi `go()` → chờ màn mới gắn xong (tối đa PAGE_WAIT_MS).
 *   3. Trình duyệt chạy hiệu ứng theo motion.css (vùng nội dung mờ dần và trồi lên; thanh bên, thanh trên đứng yên).
 * Không chuyển bằng View Transitions khi: trình duyệt không hỗ trợ · người xem bật giảm chuyển động · tab đang ẩn ·
 * chỉ đổi tham số trên cùng một màn. Khi đó trang mới vẫn có hiệu ứng vào bằng CSS (`.sflow-page-enter`).
 *
 * Phần tử chung (danh sách → chi tiết): nơi gọi đưa kèm phần tử vừa bấm (tên trong dòng). Phần tử đó mang tên chuyển cảnh
 * `sflow-shared` trong ảnh chụp màn cũ; ở màn mới, phần tử đánh dấu `data-shared-target` (tên trong tiêu đề trang chi tiết)
 * nhận cùng tên — trình duyệt cho nó "bay" từ chỗ cũ tới chỗ mới. Màn chi tiết thường hiện tiêu đề sau khi nạp xong dữ liệu,
 * nên trước khi chụp màn mới chờ phần tử đích xuất hiện thêm tối đa SHARED_TARGET_WAIT_MS; không thấy thì phần tử cũ chỉ mờ đi.
 */
import { getMotionPreferences } from './preferences';

const PRELOAD_WAIT_MS = 400;
const PAGE_WAIT_MS = 400;
const SHARED_TARGET_WAIT_MS = 600;
/** Khoảng kiểm lại phần tử đích, mili giây (khoảng một khung hình). */
const SHARED_TARGET_POLL_MS = 16;
/** Tên chuyển cảnh của phần tử chung — motion.css đặt nhịp cho nó. */
const SHARED_NAME = 'sflow-shared';
/** Bộ chọn phần tử đích ở màn mới. */
const SHARED_TARGET_SELECTOR = '[data-shared-target]';

/** Tuỳ chọn của một lần chuyển màn có hiệu ứng. */
export interface TransitionOptions {
  /** Phần tử ở màn cũ bay sang chỗ phần tử đích của màn mới (tên trong dòng danh sách → tiêu đề trang chi tiết). */
  sharedElement?: HTMLElement | null;
}

/** Hàm nạp trước mã của màn ứng với đường dẫn; trả `undefined` khi không biết màn đó. */
type RoutePreloader = (pathname: string) => Promise<unknown> | undefined;

let preloader: RoutePreloader | null = null;
let pageWaiters: Array<() => void> = [];

/** routes/ đăng ký hàm nạp trước mã màn theo đường dẫn (lib không được import routes nên phải đăng ký ngược). */
export function registerRoutePreloader(fn: RoutePreloader | null): void {
  preloader = fn;
}

/** Gọi khi một màn vừa gắn xong (từ LazyScreen) — đánh thức lần chuyển màn đang chờ */
export function notifyPageMounted(): void {
  const waiters = pageWaiters;
  pageWaiters = [];
  waiters.forEach((resolve) => resolve());
}

function waitForNextPageMount(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, timeoutMs);
    function done() {
      clearTimeout(timer);
      pageWaiters = pageWaiters.filter((waiter) => waiter !== done);
      resolve();
    }
    pageWaiters.push(done);
  });
}

/**
 * Chờ phần tử đích của phần tử chung xuất hiện ở màn mới, tối đa `timeoutMs`. Kiểm bằng hẹn giờ, KHÔNG bằng
 * requestAnimationFrame: hàm này chạy trong lúc View Transition chờ cập nhật — trình duyệt tạm dừng vẽ nên khung hình không
 * tới, vòng chờ treo tới khi trình duyệt tự huỷ chuyển cảnh (đã gặp khi dựng hiệu ứng này).
 */
function waitForSharedTarget(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const check = () => {
      const found = document.querySelector(SHARED_TARGET_SELECTOR) !== null;
      if (found || performance.now() - startedAt > timeoutMs) {
        resolve();
        return;
      }
      setTimeout(check, SHARED_TARGET_POLL_MS);
    };
    check();
  });
}

function withTimeout(promise: Promise<unknown> | undefined, timeoutMs: number): Promise<void> {
  if (!promise) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    promise.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      () => {
        clearTimeout(timer);
        resolve();
      },
    );
  });
}

/** Đang có View Transition chạy (cờ do runViewTransition gắn lên <html>) */
export function isViewTransitionRunning(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-vt-active');
}

/**
 * Đang có lần chuyển màn mà một phần tử sẽ bay từ màn cũ sang tiêu đề màn mới (cờ `data-vt-shared-pending` trên <html>,
 * gắn từ lúc bắt đầu chuyển tới khi xong). Tiêu đề gắn trong lúc đó không tự trượt lên — tên đã có hiệu ứng bay.
 */
export function isSharedFlightPending(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-vt-shared-pending');
}

/** `true` khi trình duyệt có View Transitions API. */
export function supportsViewTransitions(): boolean {
  return typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
}

/** Có dùng View Transitions cho lần cập nhật này không */
function canUseViewTransition(): boolean {
  return (
    supportsViewTransitions() && !getMotionPreferences().reduced && document.visibilityState === 'visible'
  );
}

/**
 * Chạy một lần cập nhật giao diện trong View Transition (nếu được), không thì chạy thẳng.
 * Trong lúc chạy, <html> mang `data-vt-active`: màn nào gắn lúc đó thì PageEnter không gắn hiệu ứng vào dự phòng
 * — tránh hai hiệu ứng chồng nhau.
 */
async function runViewTransition(update: () => void | Promise<void>): Promise<void> {
  if (!canUseViewTransition()) {
    await update();
    return;
  }
  const root = document.documentElement;
  root.dataset.vtActive = 'true';
  try {
    const transition = document.startViewTransition(update);
    await transition.updateCallbackDone;
    await transition.finished.catch(() => undefined);
  } finally {
    delete root.dataset.vtActive;
  }
}

function targetPath(to: string): { pathname: string; search: string } {
  const url = new URL(to, window.location.href);
  return { pathname: url.pathname, search: url.search };
}

/**
 * Chuyển màn có hiệu ứng. `go` là lời gọi điều hướng thật (navigate của React Router); `to` là đường dẫn đích
 * dạng chuỗi tuyệt đối — mọi đường dẫn trong SFLOW dựng bằng `pathOf()` nên luôn là chuỗi.
 */
export async function navigateWithTransition(go: () => void, to: string, options: TransitionOptions = {}): Promise<void> {
  const target = targetPath(to);
  const samePage = target.pathname === window.location.pathname;
  if (samePage || !canUseViewTransition()) {
    go();
    return;
  }
  await withTimeout(preloader?.(target.pathname), PRELOAD_WAIT_MS);
  const shared = options.sharedElement?.isConnected ? options.sharedElement : null;
  const root = document.documentElement;
  // Đặt tên ngay trước khi trình duyệt chụp màn cũ
  if (shared) {
    shared.style.viewTransitionName = SHARED_NAME;
    root.dataset.vtSharedPending = 'true';
  }
  try {
    await runViewTransition(async () => {
      // Màn cũ đã chụp xong — gỡ tên ở phần tử cũ để màn mới không có hai phần tử cùng tên
      if (shared) shared.style.viewTransitionName = '';
      const mounted = waitForNextPageMount(PAGE_WAIT_MS);
      go();
      await mounted;
      if (!shared) return;
      await waitForSharedTarget(SHARED_TARGET_WAIT_MS);
      root.dataset.vtShared = 'true';
    });
  } finally {
    if (shared) shared.style.viewTransitionName = '';
    delete root.dataset.vtShared;
    delete root.dataset.vtSharedPending;
  }
}
