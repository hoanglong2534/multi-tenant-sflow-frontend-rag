/**
 * Liên kết nội bộ có hiệu ứng chuyển màn (HU-01) — dùng thay `Link` của React Router.
 * Vẫn là thẻ <a href> thật: Ctrl/⌘ + bấm, chuột giữa, "mở trong thẻ mới" giữ nguyên hành vi của trình duyệt.
 * Tầng 4 mở rộng thêm phần tử chung danh sách → chi tiết (HU-02).
 */
import type { MouseEvent } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

import { useAppNavigate } from '@/hooks/useAppNavigate';

export interface TransitionLinkProps extends Omit<LinkProps, 'to'> {
  /** Đường dẫn tuyệt đối dựng bằng pathOf() */
  to: string;
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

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
