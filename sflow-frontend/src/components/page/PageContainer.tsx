/** Khung nội dung của mọi màn sau đăng nhập — lề theo token (Figma: 32 px ở máy tính, thu lại trên điện thoại). */
import { Grid, theme } from 'antd';
import type { ReactNode } from 'react';

export function PageContainer({ children }: { children: ReactNode }) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  return <div style={{ padding: screens.md ? token.paddingXL : token.padding }}>{children}</div>;
}
