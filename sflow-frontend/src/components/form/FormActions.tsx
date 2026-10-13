/** Hàng nút cuối biểu mẫu (Lưu, Huỷ…) — canh phải, khoảng cách theo token. */
import { Flex, theme } from 'antd';
import type { ReactNode } from 'react';

export function FormActions({ children, align = 'end' }: { children: ReactNode; align?: 'end' | 'stretch' }) {
  const { token } = theme.useToken();
  return (
    <Flex justify={align === 'end' ? 'flex-end' : 'stretch'} vertical={align === 'stretch'} gap={token.marginSM}>
      {children}
    </Flex>
  );
}
