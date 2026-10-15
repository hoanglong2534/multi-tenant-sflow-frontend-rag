/** Hook cho thành phần — trả cùng bộ hiển thị câu báo duy nhất mà mã ngoài React dùng. */
import { notifier, type Notifier } from './notifier';

/** Trả bộ hiển thị câu báo dùng chung. */
export function useNotify(): Notifier {
  return notifier;
}
