/**
 * Giá trị trễ: chỉ đổi theo giá trị gốc sau khi giá trị gốc đứng yên một khoảng — dùng để gọi máy chủ khi người dùng ngừng
 * gõ thay vì mỗi phím (ví dụ xem trước đường đi của đơn khi đang nhập).
 */
import { useEffect, useState } from 'react';

/**
 * Trả giá trị chậm hơn `value` một khoảng `delayMs` mili giây; giá trị đổi liên tục thì chỉ lấy lần cuối.
 * So sánh theo nội dung JSON nên đối tượng mới mà nội dung không đổi không làm giá trị trễ đổi theo.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  const serialized = JSON.stringify(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(JSON.parse(serialized) as T), delayMs);
    return () => window.clearTimeout(timer);
  }, [serialized, delayMs]);
  return debounced;
}
