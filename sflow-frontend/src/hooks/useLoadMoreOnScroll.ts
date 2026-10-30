/**
 * Hook "cuộn để tải thêm": gắn vào một phần tử mốc đặt ở cuối danh sách; khi mốc sắp lộ ra trong khung nhìn thì gọi hàm tải
 * lô kế. Dùng cho danh sách trên điện thoại thay cho thanh phân trang.
 */
import { useEffect, useRef } from 'react';

/** Bắt đầu tải lô kế khi mốc còn cách mép dưới khung nhìn bấy nhiêu điểm ảnh — người dùng ít phải chờ ở cuối danh sách. */
const PRELOAD_MARGIN_PX = 200;

/** Tham số của `useLoadMoreOnScroll`. */
interface LoadMoreOptions {
  /** `true` khi còn lô chưa tải và không có lần tải nào đang chạy. */
  canLoadMore: boolean;
  /** Tải lô kế. */
  onLoadMore: () => void;
}

/**
 * Trả `ref` để gắn vào phần tử mốc ở cuối danh sách.
 * Mốc vẫn đang lộ sau khi lô mới về (danh sách ngắn hơn màn) thì tự tải tiếp, vì bộ quan sát được gắn lại mỗi khi
 * `canLoadMore` đổi và báo ngay trạng thái hiện tại.
 */
export function useLoadMoreOnScroll<T extends Element>({ canLoadMore, onLoadMore }: LoadMoreOptions) {
  const sentinelRef = useRef<T>(null);
  // Giữ hàm mới nhất mà không phải gắn lại bộ quan sát mỗi lần trang vẽ lại
  const loadMoreRef = useRef(onLoadMore);
  loadMoreRef.current = onLoadMore;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!canLoadMore || !sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { rootMargin: `0px 0px ${PRELOAD_MARGIN_PX}px 0px` },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoadMore]);

  return sentinelRef;
}
