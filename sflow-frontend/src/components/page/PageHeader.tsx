/**
 * Tiêu đề trang + đường dẫn phân cấp + vùng nút chính góc phải (mẫu Figma), dùng chung cho mọi màn.
 * Tiêu đề mang `data-page-title` và nhận focus sau khi chuyển màn (components/layout/useRouteFocus.ts).
 * Mọi tiêu đề trượt lên khi mở màn: chữ thuần thì theo từng từ, tiêu đề kèm nhãn trạng thái thì cả khối.
 */
import { Breadcrumb, Flex, theme, Typography } from 'antd';
import type { BreadcrumbProps } from 'antd';
import type { ReactNode } from 'react';

import { SplitText } from '@/components/motion/SplitText';
import { TitleRise } from '@/components/motion/TitleRise';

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
}

/** Đầu trang: đường dẫn phân cấp, tiêu đề, mô tả, nút chính. */
export function PageHeader({ title, description, breadcrumb, extra }: PageHeaderProps) {
  const { token } = theme.useToken();
  const animatedTitle = typeof title === 'string' ? <SplitText text={title} /> : <TitleRise>{title}</TitleRise>;
  return (
    <div style={{ marginBottom: token.marginLG }}>
      {breadcrumb?.length ? <Breadcrumb items={breadcrumb} style={{ marginBottom: token.marginXS }} /> : null}
      <Flex justify="space-between" align="flex-start" gap={token.margin} wrap>
        <div>
          <Typography.Title level={3} data-page-title="" tabIndex={-1} style={{ margin: 0 }}>
            {animatedTitle}
          </Typography.Title>
          {description ? <Typography.Text type="secondary">{description}</Typography.Text> : null}
        </div>
        {extra ? <Flex gap={token.marginSM}>{extra}</Flex> : null}
      </Flex>
    </div>
  );
}
