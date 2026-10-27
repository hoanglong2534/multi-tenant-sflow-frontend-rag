/**
 * Bản nạp lười của danh sách tự sắp xếp — cho chỗ nằm trong khung ứng dụng (bảng thả xuống của chuông thông báo). Khung ứng
 * dụng thuộc gói tải đầu; nhập thẳng `AnimatedList` sẽ kéo thư viện Motion vào gói đó. Ở đây thư viện chỉ được tải khi danh
 * sách hiện lần đầu; trong lúc tải, danh sách hiện tĩnh (cùng bố cục, chưa có hiệu ứng).
 */
import { lazy, Suspense } from 'react';

import type { AnimatedListProps } from './AnimatedList';

const AnimatedListImpl = lazy(() => import('./AnimatedList').then((module) => ({ default: module.AnimatedList })));

/** Danh sách tĩnh cùng bố cục với `AnimatedList` — hiện trong lúc thư viện chuyển động đang tải. */
function StaticList<T>({ items, getKey, renderItem, style, itemStyle, roles, ariaLabel, testId }: AnimatedListProps<T>) {
  return (
    <div style={{ position: 'relative', ...style }} role={roles?.list} aria-label={ariaLabel} data-testid={testId}>
      {items.map((item) => (
        <div key={getKey(item)} role={roles?.item} style={itemStyle}>
          {renderItem(item)}
        </div>
      ))}
    </div>
  );
}

/** Danh sách tự sắp xếp, tải thư viện chuyển động khi cần. Tham số như `AnimatedList`. */
export function LazyAnimatedList<T>(props: AnimatedListProps<T>) {
  // `lazy` làm mất tham số kiểu T của thành phần gốc — ép về dạng chung; tham số đã được kiểm kiểu ở chữ ký của hàm này
  const Impl = AnimatedListImpl as unknown as (props: AnimatedListProps<T>) => JSX.Element;
  return (
    <Suspense fallback={<StaticList {...props} />}>
      <Impl {...props} />
    </Suspense>
  );
}
