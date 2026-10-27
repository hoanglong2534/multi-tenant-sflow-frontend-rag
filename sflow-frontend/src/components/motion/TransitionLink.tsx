/**
 * Liên kết nội bộ có hiệu ứng chuyển màn — dùng thay `Link` của React Router.
 * Vẫn là thẻ <a href> thật: Ctrl/⌘ + bấm, chuột giữa, "mở trong thẻ mới" giữ nguyên hành vi của trình duyệt.
 * `underline` bật gạch chân chạy từ trái sang phải khi rê chuột — cho liên kết chữ đứng riêng (màn trước đăng nhập).
 * `shared` bật hiệu ứng phần tử chung: chữ của liên kết (tên trong dòng danh sách) bay sang tiêu đề trang chi tiết.
 */
import type { MouseEvent } from 'react';
import { Link, type LinkProps } from 'react-router';

import { useAppNavigate } from '@/hooks/useAppNavigate';

/** Thuộc tính của liên kết có hiệu ứng chuyển màn — như `Link`, riêng `to` là chuỗi. */
export interface TransitionLinkProps extends Omit<LinkProps, 'to'> {
  /** Đường dẫn tuyệt đối dựng bằng pathOf() */
  to: string;
  /** `true` = gạch chân chạy từ trái sang phải khi rê chuột hoặc đi bằng bàn phím tới liên kết. */
  underline?: boolean;
  /** `true` = chữ của liên kết bay sang phần tử đánh dấu `data-shared-target` của màn mới (danh sách → chi tiết). */
  shared?: boolean;
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Liên kết nội bộ; bấm chuột trái thường thì chuyển màn có hiệu ứng. */
export function TransitionLink({ to, replace, state, onClick, target, underline = false, shared = false, className, ...rest }: TransitionLinkProps) {
  const navigate = useAppNavigate();
  const classNames = [className, underline ? 'sflow-link-underline' : null].filter(Boolean).join(' ');
  return (
    <Link
      {...rest}
      className={classNames || undefined}
      to={to}
      replace={replace}
      state={state}
      target={target}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !isPlainLeftClick(event) || (target && target !== '_self')) return;
        event.preventDefault();
        navigate(to, { replace, state, sharedElement: shared ? event.currentTarget : null });
      }}
    />
  );
}
