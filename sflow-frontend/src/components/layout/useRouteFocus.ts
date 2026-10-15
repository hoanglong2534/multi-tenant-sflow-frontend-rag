/**
 * Sau mỗi lần chuyển màn trong khung trang:
 * - cuộn về đầu trang (trừ khi đi bằng nút Quay lại/Tiếp — trình duyệt tự khôi phục vị trí);
 * - đưa focus vào tiêu đề của màn mới (`[data-page-title]`, do PageHeader gắn), để người dùng bàn phím và
 *   trình đọc màn hình biết đã sang màn khác mà không mất chỗ đứng.
 * Màn tải lười nên tiêu đề có thể chưa có ngay — thử lại theo khung hình trong khoảng nửa giây.
 * Chỉ chạy khi ĐƯỜNG DẪN ĐỔI so với lần trước — không dùng cờ "lần đầu", vì StrictMode chạy effect hai lần lúc gắn
 * và lần thứ hai sẽ tưởng là vừa chuyển màn (tải lại trang mà tiêu đề tự nhận focus).
 */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const MAX_FRAMES = 30;

/** Cuộn về đầu và đưa focus vào tiêu đề màn mới sau mỗi lần chuyển màn. */
export function useRouteFocus(contentRef: RefObject<HTMLElement>): void {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const previousPathname = useRef(pathname);

  useLayoutEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    let frame = 0;
    let tries = 0;
    const focusTitle = () => {
      const title = contentRef.current?.querySelector<HTMLElement>('[data-page-title]');
      if (title) {
        title.focus({ preventScroll: true });
        return;
      }
      if (++tries < MAX_FRAMES) frame = window.requestAnimationFrame(focusTitle);
    };
    focusTitle();
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, navigationType, contentRef]);
}
