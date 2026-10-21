/**
 * Ô nhập sai rung một nhịp ngang — áp cho mọi biểu mẫu antd mà không phải sửa từng biểu mẫu.
 * Một bộ theo dõi DOM nhìn lớp trạng thái lỗi của antd: lỗi vừa xuất hiện trên một ô KHÔNG đang được gõ (người dùng bấm
 * Gửi, bấm OK của hộp, rời ô) thì ô đó rung. Ô đang được gõ không rung: antd đổi ô sang "đang kiểm" rồi lại "lỗi" sau mỗi
 * phím, rung theo từng phím sẽ rất khó chịu. Giảm chuyển động thì không rung — màu viền đỏ đã đủ báo.
 */
import { cubicBezier, motionDistance } from '../tokens';

import { getMotionPreferences } from './preferences';
import { motionMs } from './timing';

/** Lớp trạng thái lỗi của các loại ô antd: ô chữ, ô có biểu tượng hoặc phần gắn kèm, ô số, ô chọn, ô ngày. */
const FIELD_ERROR_CLASSES = [
  'ant-input-status-error',
  'ant-input-affix-wrapper-status-error',
  'ant-input-group-wrapper-status-error',
  'ant-input-number-status-error',
  'ant-input-number-affix-wrapper-status-error',
  'ant-input-number-group-wrapper-status-error',
  'ant-select-status-error',
  'ant-picker-status-error',
];

/** Lớp bọc ngoài của ô — ô bên trong lớp bọc cũng mang trạng thái lỗi, chỉ rung lớp ngoài cùng để không rung chồng hai lần. */
const FIELD_WRAPPER_SELECTOR = '.ant-input-affix-wrapper, .ant-input-group-wrapper, .ant-input-number-affix-wrapper, .ant-input-number-group-wrapper';

/** Tỷ lệ biên độ của từng nhịp rung so với khoảng dịch vi tương tác: trái, phải, trái nửa, phải nửa. */
const SHAKE_STEPS = [0, -1, 1, -0.5, 0.5, 0];

function hasFieldError(className: string): boolean {
  return FIELD_ERROR_CLASSES.some((name) => className.split(' ').includes(name));
}

function shake(field: HTMLElement): void {
  const keyframes = SHAKE_STEPS.map((step) => ({ transform: `translateX(${step * motionDistance.micro}px)` }));
  field.animate(keyframes, { duration: motionMs('ui'), easing: cubicBezier('out') });
}

/** Xét một lần đổi lớp: ô ngoài cùng vừa chuyển sang lỗi, không chứa chỗ đang gõ → rung. */
function handleClassChange(target: Element, oldClassName: string): void {
  if (!(target instanceof HTMLElement)) return;
  if (!hasFieldError(target.className) || hasFieldError(oldClassName)) return;
  if (target.parentElement?.closest(FIELD_WRAPPER_SELECTOR)) return;
  if (target.contains(document.activeElement)) return;
  if (getMotionPreferences().reduced) return;
  shake(target);
}

/** Bật bộ theo dõi ô lỗi cho cả trang — gọi một lần ở main.tsx. */
export function startFieldErrorShake(): void {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      // Lọc nhanh trước: đa số lần đổi lớp trong trang không liên quan tới trạng thái lỗi
      if (!(record.target as Element).className?.toString().includes('status-error')) continue;
      handleClassChange(record.target as Element, record.oldValue ?? '');
    }
  });
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
}
