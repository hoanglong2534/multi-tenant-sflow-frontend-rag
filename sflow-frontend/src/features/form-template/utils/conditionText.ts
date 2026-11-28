/** Viết một vế điều kiện quy trình thành chữ gọn để hiện cho người đọc, ví dụ `so_ngay > 3`, `muc_do = Nghiêm trọng`. */
import type { TFunction } from 'i18next';

import type { ConditionRef } from '../types/form';

/** Câu ngắn của một vế điều kiện: mã trường, dấu so sánh theo ngôn ngữ giao diện, giá trị. */
export function conditionText(condition: ConditionRef, t: TFunction): string {
  return `${condition.fieldKey} ${t(`d_form:operator.${condition.operator}`)} ${condition.value}`;
}
