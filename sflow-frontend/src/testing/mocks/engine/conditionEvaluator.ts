/**
 * Hàm đánh giá điều kiện áp dụng bước của "máy chủ mock" — đúng thuật toán sinh bước khi gửi đơn: so từng vế theo kiểu
 * trường (số, ngày, chữ), rồi gộp từ trái sang phải bằng cách nối VÀ/HOẶC của vế trước. Nút "Thử điều kiện" và lúc gửi đơn
 * thật cùng gọi hàm này, nên kết quả thử không lệch kết quả thật.
 */
import type { ConditionOperator, FieldType } from '@/types/enums';

/** Một vế cần đánh giá. */
export interface EvaluableCondition {
  /** Mã trường. */
  fieldKey: string;
  /** Toán tử. */
  operator: ConditionOperator;
  /** Giá trị so sánh. */
  value: string;
  /** Cách nối với vế liền trước; `null` ở vế đầu. */
  logicOperator: 'AND' | 'OR' | null;
}

/** Kết quả một vế. */
export interface TraceEntry {
  /** Thứ tự vế, từ 1. */
  orderIndex: number;
  /** Mã trường. */
  fieldKey: string;
  /** Toán tử. */
  operator: ConditionOperator;
  /** Giá trị so sánh. */
  value: string;
  /** Giá trị của trường trong đơn; `null` khi bỏ trống. */
  actual: string | null;
  /** `true` khi vế thoả. */
  result: boolean;
}

/** Đổi một chuỗi thành giá trị so sánh được theo kiểu trường; chuỗi không đổi được thì `null`. */
function toComparable(raw: string, fieldType: FieldType): number | string | null {
  if (fieldType === 'NUMBER') {
    const parsed = Number(raw);
    return raw.trim() === '' || Number.isNaN(parsed) ? null : parsed;
  }
  if (fieldType === 'DATE') {
    const time = Date.parse(raw);
    return Number.isNaN(time) ? null : time;
  }
  return raw.trim();
}

/** So một vế: giá trị của trường với giá trị so sánh, theo toán tử. Trường bỏ trống thì vế không thoả. */
function compare(actual: string | null, condition: EvaluableCondition, fieldType: FieldType): boolean {
  if (actual === null || actual.trim() === '') return false;
  if (condition.operator === 'IN') {
    const allowed = condition.value.split(',').map((item) => item.trim());
    return allowed.includes(actual.trim());
  }
  if (condition.operator === 'CONTAINS') {
    return actual.toLowerCase().includes(condition.value.trim().toLowerCase());
  }
  const left = toComparable(actual, fieldType);
  const right = toComparable(condition.value, fieldType);
  if (left === null || right === null) return false;
  switch (condition.operator) {
    case 'EQ':
      return left === right;
    case 'NE':
      return left !== right;
    case 'GT':
      return left > right;
    case 'GTE':
      return left >= right;
    case 'LT':
      return left < right;
    case 'LTE':
      return left <= right;
  }
}

/**
 * Đánh giá cả dãy vế của một bước.
 * @param fieldTypeOf kiểu của từng trường — quyết định so như số, ngày hay chữ.
 * @returns `applies` = bước được thực hiện; dãy rỗng luôn được thực hiện.
 */
export function evaluateConditions(
  conditions: EvaluableCondition[],
  values: Record<string, string | undefined>,
  fieldTypeOf: (fieldKey: string) => FieldType,
): { applies: boolean; trace: TraceEntry[] } {
  const trace: TraceEntry[] = [];
  let applies: boolean | null = null;
  conditions.forEach((condition, index) => {
    const actual = values[condition.fieldKey] ?? null;
    const result = compare(actual, condition, fieldTypeOf(condition.fieldKey));
    trace.push({ orderIndex: index + 1, fieldKey: condition.fieldKey, operator: condition.operator, value: condition.value, actual, result });
    if (applies === null) {
      applies = result;
    } else if (condition.logicOperator === 'OR') {
      applies = applies || result;
    } else {
      applies = applies && result;
    }
  });
  return { applies: applies ?? true, trace };
}
