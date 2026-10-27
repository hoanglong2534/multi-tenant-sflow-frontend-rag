/**
 * Danh sách tự sắp xếp mượt: khi lọc, thêm, bớt hay đổi thứ tự, các mục còn lại trượt về chỗ mới, mục mới mờ dần vào và trồi
 * lên, mục bị bớt mờ đi. Lần vẽ đầu không chạy (lần đầu đã có hiệu ứng lệch nhịp). Dùng `layout` + `AnimatePresence` của thư
 * viện Motion, bọc trong `MotionScope` nên thư viện chỉ nạp ở màn có danh sách này. Giảm chuyển động: mục chỉ mờ dần, không trượt.
 */
import { AnimatePresence, m } from 'motion/react';
import type { CSSProperties, Key, ReactNode } from 'react';

import { motionDistance } from '@/lib/motion';

import { MotionScope } from './MotionScope';

/** Tham số của danh sách tự sắp xếp. */
export interface AnimatedListProps<T> {
  /** Các mục, theo thứ tự hiện. */
  items: readonly T[];
  /** Khoá ổn định của một mục — mục giữ khoá thì trượt về chỗ mới thay vì vẽ lại. */
  getKey: (item: T) => Key;
  /** Vẽ một mục. */
  renderItem: (item: T) => ReactNode;
  /** Kiểu của khối bọc ngoài (lưới, cột, khoảng cách). */
  style?: CSSProperties;
  /** Kiểu của khung bọc từng mục. */
  itemStyle?: CSSProperties;
  /**
   * Vai trò truy cập của khối ngoài và khung từng mục, ví dụ `list` / `listitem`; bỏ trống = không đặt. Mục tự mang
   * `listitem` thì đặt khung là `none` để khung không chen giữa danh sách và mục.
   */
  roles?: { list: string; item: string };
  /** Tên đọc của khối ngoài cho trình đọc màn hình. */
  ariaLabel?: string;
  /** Khoá cho kiểm thử của khối ngoài. */
  testId?: string;
  /**
   * Cách trượt về chỗ mới: `position` (mặc định) chỉ dời vị trí — mục đổi cỡ không bị co giãn méo chữ; `true` dời cả cỡ;
   * `false` không trượt, chỉ còn mục mới hiện dần và mục bị bớt mờ đi (khung hội thoại — thêm tin cũ phía trên không làm
   * các tin đang xem trượt theo).
   */
  layout?: boolean | 'position';
}

/** Danh sách có hiệu ứng tự sắp xếp khi lọc, thêm, bớt. */
export function AnimatedList<T>({ items, getKey, renderItem, style, itemStyle, roles, ariaLabel, testId, layout = 'position' }: AnimatedListProps<T>) {
  return (
    <MotionScope>
      {/* position: relative — mục đang mờ đi được tách khỏi dòng chảy và đặt tuyệt đối trong khối này */}
      <div style={{ position: 'relative', ...style }} role={roles?.list} aria-label={ariaLabel} data-testid={testId}>
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item) => (
            <m.div
              key={getKey(item)}
              layout={layout}
              role={roles?.item}
              style={itemStyle}
              initial={{ opacity: 0, y: motionDistance.enter }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {renderItem(item)}
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionScope>
  );
}
