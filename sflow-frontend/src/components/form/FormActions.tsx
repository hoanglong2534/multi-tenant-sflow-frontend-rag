/**
 * Hàng nút cuối biểu mẫu (Lưu, Huỷ…) — canh phải, khoảng cách theo token. Biểu mẫu dài trên điện thoại bật `stickyOnPhone`
 * để hàng nút neo ở đáy màn (thanh dùng chung ở components/page/PhoneStickyBar.tsx).
 */
import { Flex, theme } from 'antd';
import type { ReactNode } from 'react';

import { PhoneStickyBar } from '@/components/page/PhoneStickyBar';

/** Props của `FormActions`. */
interface FormActionsProps {
  /** Các nút. */
  children: ReactNode;
  /** `end` = một hàng canh phải (mặc định); `stretch` = xếp dọc, giãn hết bề rộng (thẻ hẹp như màn đăng nhập). */
  align?: 'end' | 'stretch';
  /** `true` = trên điện thoại hàng nút neo ở đáy màn, các nút chia đều bề ngang. */
  stickyOnPhone?: boolean;
}

/** Hàng nút cuối biểu mẫu. */
export function FormActions({ children, align = 'end', stickyOnPhone = false }: FormActionsProps) {
  const { token } = theme.useToken();
  const isStretch = align === 'stretch';
  const row = (
    <Flex justify={isStretch ? 'stretch' : 'flex-end'} vertical={isStretch} gap={token.marginSM}>
      {children}
    </Flex>
  );
  if (!stickyOnPhone) return row;
  return <PhoneStickyBar>{row}</PhoneStickyBar>;
}
