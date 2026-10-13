/** Hook cho thành phần — trả cùng bộ hiển thị duy nhất với mã ngoài React (02 §15.0). */
import { notifier, type Notifier } from './notifier';

export function useNotify(): Notifier {
  return notifier;
}
