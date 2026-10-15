/**
 * Liên kết nội bộ có hiệu ứng chuyển màn — dùng thay `Link` của React Router.
 * Vẫn là thẻ <a href> thật: Ctrl/⌘ + bấm, chuột giữa, "mở trong thẻ mới" giữ nguyên hành vi của trình duyệt.
 * Sau này mở rộng thêm hiệu ứng phần tử chung khi đi từ danh sách sang chi tiết.
 */
import type { MouseEvent } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

import { useAppNavigate } from '@/hooks/useAppNavigate';

/** Thuộc tính của liên kết có hiệu ứng chuyển màn — như `Link`, riêng `to` là chuỗi. */
export interface TransitionLinkProps extends Omit<LinkProps, 'to'> {
  /** Đường dẫn tuyệt đối dựng bằng pathOf() */
  to: string;
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Liên kết nội bộ; bấm chuột trái thường thì chuyển màn có hiệu ứng. */
export function TransitionLink({ to, replace, state, onClick, target, ...rest }: TransitionLinkProps) {
  const navigate = useAppNavigate();
  return (
    <Link
      {...rest}
      to={to}
      replace={replace}
      state={state}
      target={target}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !isPlainLeftClick(event) || (target && target !== '_self')) return;
        event.preventDefault();
        navigate(to, { replace, state });
      }}
    />
  );
}
