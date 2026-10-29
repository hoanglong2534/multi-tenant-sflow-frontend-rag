/**
 * Hook trả bộ tham số cho `Modal` của antd để popup phủ trọn màn trên điện thoại (không bo góc, thân popup tự cuộn, hàng nút
 * luôn ở đáy, chừa vạch an toàn của máy có tai thỏ). Trên máy tính trả đối tượng rỗng — popup giữ nguyên như cũ. Dùng bằng
 * cách trải vào popup: `<Modal {...phoneModalProps} … />`.
 */
import { theme, type ModalProps } from 'antd';
import { useMemo } from 'react';

import { useViewport } from '@/hooks/useViewport';

/** Phần tham số của `Modal` mà hook này đặt. */
export type PhoneModalProps = Pick<ModalProps, 'width' | 'style' | 'styles' | 'centered'>;

/** Không đổi gì — popup trên máy tính. */
const UNCHANGED: PhoneModalProps = {};

/** Bộ tham số làm popup phủ trọn màn trên điện thoại; trên máy tính là đối tượng rỗng. */
export function usePhoneModalProps(): PhoneModalProps {
  const { isPhone } = useViewport();
  const { token } = theme.useToken();
  return useMemo(() => {
    if (!isPhone) return UNCHANGED;
    return {
      width: '100%',
      centered: false,
      style: { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 },
      styles: {
        content: {
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100dvh',
          borderRadius: 0,
          paddingBottom: `calc(${token.paddingMD}px + env(safe-area-inset-bottom))`,
        },
        body: { flex: 1, overflowY: 'auto' },
      },
    };
  }, [isPhone, token.paddingMD]);
}
