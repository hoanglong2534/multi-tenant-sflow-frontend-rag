/** Thẻ khối nội dung (Figma: nền trắng, viền mảnh, bo 12 px) — màn chi tiết và biểu mẫu dùng chung. */
import { Card } from 'antd';
import type { ReactNode } from 'react';

export function SectionCard({ title, extra, children }: { title?: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return (
    <Card title={title} extra={extra} variant="outlined">
      {children}
    </Card>
  );
}
