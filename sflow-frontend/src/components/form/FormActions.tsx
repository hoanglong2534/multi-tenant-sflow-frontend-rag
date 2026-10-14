/** Hàng nút cuối biểu mẫu (Lưu, Huỷ…) — canh phải, khoảng cách theo token. */
import { Flex, theme } from 'antd';
import type { ReactNode } from 'react';

/** Props của `FormActions`. */
interface FormActionsProps {
  /** Các nút. */
  children: ReactNode;
  /** `end` = một hàng canh phải (mặc định); `stretch` = xếp dọc, giãn hết bề rộng (thẻ hẹp như màn đăng nhập). */
  align?: 'end' | 'stretch';
}

/** Hàng nút cuối biểu mẫu. */
export function FormActions({ children, align = 'end' }: FormActionsProps) {
  const { token } = theme.useToken();
  const isStretch = align === 'stretch';
  return (
    <Flex justify={isStretch ? 'stretch' : 'flex-end'} vertical={isStretch} gap={token.marginSM}>
      {children}
    </Flex>
  );
}
