/**
 * Cửa vào của ngôn ngữ chuyển động. Phần còn lại của ứng dụng import từ '@/lib/motion', không import tệp con —
 * trừ hai chỗ: lib/theme đọc thẳng '@/lib/motion/tokens'; components/motion/MotionScope tải lười
 * '@/lib/motion/core/features'. Tệp này KHÔNG được import thư viện Motion (nó nằm trong gói tải đầu).
 * Danh sách hiệu ứng và cách dùng: README mục "Chuyển động", tài liệu chuyển động, trang demo /dev/motion (chỉ khi dev).
 */
export * from './tokens';
export {
  initMotionPreferences,
  getMotionPreferences,
  useMotionPreferences,
  useReducedMotion,
  setReducedMotionOverride,
  setMotionTimeScale,
} from './core/preferences';
export { motionSeconds, motionMs, motionTransition } from './core/timing';
export {
  registerRoutePreloader,
  notifyPageMounted,
  supportsViewTransitions,
  isViewTransitionRunning,
  isSharedFlightPending,
  navigateWithTransition,
  type TransitionOptions,
} from './core/viewTransition';
export {
  markBootSessionReady,
  markBootPageReady,
  isBootDone,
  useBootProgress,
  replayBootSplash,
} from './core/bootProgress';
export { useScrolledFlag, supportsScrollTimeline } from './core/scrollFlag';
export { startFieldErrorShake } from './core/fieldErrorShake';
export { shouldPlayOnce, markPlayedOnce } from './core/playOnce';
export { drawIndexStyle } from './core/drawIndex';
