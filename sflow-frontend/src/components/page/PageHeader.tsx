/**
 * Tiêu đề trang + đường dẫn phân cấp + vùng nút chính góc phải (mẫu Figma), dùng chung cho mọi màn.
 * Tiêu đề mang `data-page-title` và nhận focus sau khi chuyển màn (components/layout/useRouteFocus.ts).
 * Bảng điều khiển bật `splitTitle` để tiêu đề trượt lên theo từng từ.
 */
import { Breadcrumb, Flex, theme, Typography } from 'antd';
import type { BreadcrumbProps } from 'antd';
import type { ReactNode } from 'react';

import { SplitText } from '@/components/motion/SplitText';

/** Tham số của đầu trang. */
interface PageHeaderProps {
  /** Tiêu đề trang. */
  title: ReactNode;
  /** Câu mô tả ngắn dưới tiêu đề. */
  description?: ReactNode;
  /** Đường dẫn phân cấp phía trên tiêu đề. */
  breadcrumb?: BreadcrumbProps['items'];
  /** Nút thao tác bên phải tiêu đề. */
  extra?: ReactNode;
  /** Tiêu đề trượt lên theo từng từ khi mở màn (lời chào bảng điều khiển); chỉ áp khi `title` là chuỗi. */
  splitTitle?: boolean;
}

/** Đầu trang: đường dẫn phân cấp, tiêu đề, mô tả, nút chính. */
export function PageHeader({ title, description, breadcrumb, extra, splitTitle = false }: PageHeaderProps) {
  const { token } = theme.useToken();
  return (
    <div style={{ marginBottom: token.marginLG }}>
      {breadcrumb?.length ? <Breadcrumb items={breadcrumb} style={{ marginBottom: token.marginXS }} /> : null}
      <Flex justify="space-between" align="flex-start" gap={token.margin} wrap>
        <div>
          <Typography.Title level={3} data-page-title="" tabIndex={-1} style={{ margin: 0 }}>
            {splitTitle && typeof title === 'string' ? <SplitText text={title} /> : title}
          </Typography.Title>
          {description ? <Typography.Text type="secondary">{description}</Typography.Text> : null}
        </div>
        {extra ? <Flex gap={token.marginSM}>{extra}</Flex> : null}
      </Flex>
    </div>
  );
}
