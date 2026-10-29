/** Khung nội dung của mọi màn sau đăng nhập — lề theo token (Figma: 32 px ở máy tính, thu lại trên điện thoại). */
import { theme } from 'antd';
import type { ReactNode } from 'react';

import { useViewport } from '@/hooks/useViewport';

/** Khung nội dung có lề chuẩn, bọc quanh mỗi màn. */
export function PageContainer({ children }: { children: ReactNode }) {
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  return <div style={{ padding: isPhone ? token.padding : token.paddingXL }}>{children}</div>;
}
