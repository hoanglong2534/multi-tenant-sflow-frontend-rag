/**
 * Khung của hai trang thanh toán công khai SCR-19, SCR-20 (02 SCR-19 mục b, c): logo nền tảng, tiêu đề, một thẻ ở giữa.
 * KHÔNG có menu, KHÔNG có đường đi tiếp vào bất kỳ màn quản trị nào — ranh giới bắt buộc của trang duy nhất người dùng
 * tenant truy cập được thuộc phạm vi nền tảng.
 */
import { Card, Flex, theme, Typography } from 'antd';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/brand/BrandMark';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';

/** Bề rộng tối đa của thẻ thanh toán, px. */
const CARD_MAX_WIDTH = 560;

/** Props của `PaymentShell`. */
interface PaymentShellProps {
  /** Tiêu đề in hoa dưới logo, ví dụ "Thanh toán hoá đơn dịch vụ". */
  title: ReactNode;
  /** Nội dung thẻ. */
  children: ReactNode;
}

/** Khung trang thanh toán công khai. */
export function PaymentShell({ title, children }: PaymentShellProps) {
  const { token } = theme.useToken();
  return (
    <main style={{ minHeight: '100vh', background: token.colorBgLayout, padding: token.padding }}>
      <Flex vertical align="center" gap={token.marginLG} style={{ paddingTop: token.paddingXL }}>
        <Flex vertical align="center" gap={token.marginXS}>
          <BrandMark size="md" />
          <Typography.Title level={4} style={{ margin: 0, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center' }}>
            {title}
          </Typography.Title>
        </Flex>
        <Card style={{ width: '100%', maxWidth: CARD_MAX_WIDTH }}>{children}</Card>
        <LanguageSwitcher />
      </Flex>
    </main>
  );
}
