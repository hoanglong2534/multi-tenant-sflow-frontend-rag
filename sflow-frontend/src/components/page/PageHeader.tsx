/** Tiêu đề trang + đường dẫn phân cấp + vùng nút chính góc phải (mẫu Figma), dùng chung cho mọi màn. */
import { Breadcrumb, Flex, theme, Typography } from 'antd';
import type { BreadcrumbProps } from 'antd';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  breadcrumb?: BreadcrumbProps['items'];
  extra?: ReactNode;
}

export function PageHeader({ title, description, breadcrumb, extra }: PageHeaderProps) {
  const { token } = theme.useToken();
  return (
    <div style={{ marginBottom: token.marginLG }}>
      {breadcrumb?.length ? <Breadcrumb items={breadcrumb} style={{ marginBottom: token.marginXS }} /> : null}
      <Flex justify="space-between" align="flex-start" gap={token.margin} wrap>
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          {description ? <Typography.Text type="secondary">{description}</Typography.Text> : null}
        </div>
        {extra ? <Flex gap={token.marginSM}>{extra}</Flex> : null}
      </Flex>
    </div>
  );
}
