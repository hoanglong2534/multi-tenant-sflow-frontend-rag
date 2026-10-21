/**
 * Ghi token chuyển động thành biến CSS trên <html>, để motion.css không phải viết lại con số nào.
 * Hệ số `timeScale` chỉ khác 1 ở trang demo (nút "chậm ×5").
 */
import { cubicBezier, motionDistance, motionDuration, motionStagger, type MotionSpeed } from '../tokens';

/** Ghi thời lượng, đường cong, khoảng dịch, lệch nhịp thành biến `--motion-*` trên <html>; `timeScale` > 1 làm chậm mọi hiệu ứng. */
export function applyMotionCssVariables(timeScale = 1): void {
  const style = document.documentElement.style;
  for (const speed of Object.keys(motionDuration) as MotionSpeed[]) {
    style.setProperty(`--motion-${speed}`, `${Math.round(motionDuration[speed] * timeScale * 1000)}ms`);
  }
  style.setProperty('--motion-ease-out', cubicBezier('out'));
  style.setProperty('--motion-ease-in-out', cubicBezier('inOut'));
  style.setProperty('--motion-distance-enter', `${motionDistance.enter}px`);
  style.setProperty('--motion-distance-micro', `${motionDistance.micro}px`);
  style.setProperty('--motion-distance-lift', `${motionDistance.lift}px`);
  style.setProperty('--motion-stagger-step', `${Math.round(motionStagger.step * timeScale * 1000)}ms`);
  style.setProperty('--motion-stagger-max', `${Math.round(motionStagger.max * timeScale * 1000)}ms`);
}
