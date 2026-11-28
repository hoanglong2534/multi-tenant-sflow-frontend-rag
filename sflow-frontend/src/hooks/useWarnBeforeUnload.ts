/**
 * Cảnh báo của trình duyệt khi người dùng đóng thẻ hoặc tải lại trang lúc biểu mẫu còn thay đổi chưa lưu. Chuyển trang
 * trong ứng dụng không đi qua đây — các trang tự hỏi bằng hộp "Lưu và rời đi / Rời đi không lưu / Ở lại".
 */
import { useEffect } from 'react';

/** Bật cảnh báo đóng thẻ khi `active` là `true`, tự gỡ khi về `false` hoặc rời trang. */
export function useWarnBeforeUnload(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);
}
