/**
 * Thời lượng đã nhân hệ số chậm của trang demo — Motion và mã JS lấy thời gian qua đây, không đọc thẳng token,
 * để nút "chậm ×5" của trang demo áp cho mọi hiệu ứng.
 */
import { motionDuration, motionEase, type MotionEaseName, type MotionSpeed } from '../tokens';

import { getMotionPreferences } from './preferences';

/** Thời lượng của một nhịp, đơn vị giây, đã nhân hệ số chậm. */
export function motionSeconds(speed: MotionSpeed, timeScale = getMotionPreferences().timeScale): number {
  return motionDuration[speed] * timeScale;
}

/** Thời lượng của một nhịp, đơn vị mili giây, đã nhân hệ số chậm. */
export function motionMs(speed: MotionSpeed, timeScale?: number): number {
  return Math.round(motionSeconds(speed, timeScale) * 1000);
}

/** Cấu hình `transition` cho Motion theo nhóm token */
export function motionTransition(speed: MotionSpeed, ease: MotionEaseName = 'out', timeScale?: number) {
  return {
    duration: motionSeconds(speed, timeScale),
    ease: [...motionEase[ease]] as [number, number, number, number],
  };
}
