/**
 * Hook cho biết khổ màn đang xem: điện thoại (hẹp hơn 768 px) hay hẹp hơn khổ máy tính tối thiểu (1280 px).
 * Mọi chỗ cần đổi bố cục theo khổ màn đọc qua hook này, không tự đọc bề rộng cửa sổ.
 */
import { useSyncExternalStore } from 'react';

import { layoutSize } from '@/lib/theme/tokens';

/** Khổ màn đang xem. */
export interface Viewport {
  /** Hẹp hơn 768 px — bố cục điện thoại (menu ngăn kéo, bảng gọn, bộ lọc trong ngăn kéo). */
  isPhone: boolean;
  /** Hẹp hơn 1280 px — các màn chỉ dành cho máy tính hiện dải báo. */
  isBelowDesktop: boolean;
}

const PHONE_QUERY = `(max-width: ${layoutSize.mobileBreakpoint - 1}px)`;
const BELOW_DESKTOP_QUERY = `(max-width: ${layoutSize.desktopMinWidth - 1}px)`;

/** Đăng ký nghe đổi khổ màn của một câu truy vấn media. */
function subscribeTo(query: string) {
  return (onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  };
}

const subscribePhone = subscribeTo(PHONE_QUERY);
const subscribeBelowDesktop = subscribeTo(BELOW_DESKTOP_QUERY);

/** Khổ màn đang xem; đổi ngay khi người dùng xoay máy hoặc kéo cửa sổ. */
export function useViewport(): Viewport {
  // Đọc đồng bộ bằng matchMedia nên lần vẽ đầu đã đúng khổ, không nháy bố cục máy tính trên điện thoại
  const isPhone = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches);
  const isBelowDesktop = useSyncExternalStore(subscribeBelowDesktop, () => window.matchMedia(BELOW_DESKTOP_QUERY).matches);
  return { isPhone, isBelowDesktop };
}

/**
 * Cỡ của nút phụ đặt sát nội dung (đánh giá, xoá dòng, tải thêm): nút nhỏ trên máy tính, cỡ thường trên điện thoại — cỡ
 * thường mới đủ vùng chạm 44 px. Dùng: `<Button size={useCompactButtonSize()} … />`.
 */
export function useCompactButtonSize(): 'small' | 'middle' {
  return useViewport().isPhone ? 'middle' : 'small';
}
