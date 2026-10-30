/**
 * Thẻ khối nội dung (Figma: nền trắng, viền mảnh, bo 12 px) — màn chi tiết và biểu mẫu dùng chung. Trên điện thoại dùng cỡ nhỏ
 * của antd (lề 12 px) để nội dung không bị lề trang, lề thẻ cộng dồn ép hẹp; tiêu đề dài
 * xuống dòng thay vì bị cắt (lớp `sflow-phone-card` ở lib/theme/responsive.css).
 */
import { Card } from 'antd';
import type { ReactNode } from 'react';

import { useViewport } from '@/hooks/useViewport';

/** Thẻ khối nội dung có tiêu đề và nút phụ tuỳ chọn. */
export function SectionCard({ title, extra, children }: { title?: ReactNode; extra?: ReactNode; children: ReactNode }) {
  const { isPhone } = useViewport();
  return (
    <Card title={title} extra={extra} variant="outlined" size={isPhone ? 'small' : 'default'} className={isPhone ? 'sflow-phone-card' : undefined}>
      {children}
    </Card>
  );
}
