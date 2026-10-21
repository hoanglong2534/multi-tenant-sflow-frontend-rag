/**
 * Thẻ số tổng hợp đặt trên đầu một màn danh sách hoặc bảng điều khiển — nhãn, con số, dòng chú thích. Bấm được thì là một
 * nút bật/tắt bộ lọc tương ứng (ví dụ danh sách hoá đơn: *Đã thu · Chưa thu · Quá hạn · Thất bại*), hoặc là liên kết sang
 * trang khác (bảng điều khiển: thẻ *Chờ tôi xử lý* mở danh sách đơn). Thẻ bấm được nhấc lên khi rê chuột (lớp `sflow-lift`).
 */
import { Flex, theme, Typography } from 'antd';
import type { ReactNode } from 'react';

import { TransitionLink } from '@/components/motion/TransitionLink';
import type { StatusTone } from '@/components/status/StatusTag';

/** Props của `StatCard`. */
interface StatCardProps {
  /** Nhãn của con số. */
  label: ReactNode;
  /** Con số đã định dạng. */
  value: ReactNode;
  /** Dòng chú thích nhỏ dưới con số; bỏ trống thì không hiện. */
  hint?: ReactNode;
  /** Sắc thái tô con số; mặc định màu chữ thường. */
  tone?: StatusTone;
  /** Thẻ đang là bộ lọc được chọn. */
  active?: boolean;
  /** Bấm thẻ; bỏ trống thì thẻ chỉ để xem. */
  onClick?: () => void;
  /** Địa chỉ mở khi bấm thẻ — thẻ thành liên kết; không dùng cùng `onClick`. */
  to?: string;
  /** Khoá kiểm thử. */
  testId?: string;
}

/** Một thẻ số tổng hợp. */
export function StatCard({ label, value, hint, tone, active = false, onClick, to, testId }: StatCardProps) {
  const { token } = theme.useToken();
  const toneColors: Record<StatusTone, string> = {
    success: token.colorSuccess,
    warning: token.colorWarning,
    error: token.colorError,
    info: token.colorInfo,
    neutral: token.colorText,
  };
  const valueColor = tone ? toneColors[tone] : token.colorText;
  const borderColor = active ? token.colorPrimary : token.colorBorderSecondary;

  const content = (
    <Flex vertical gap={token.marginXXS} align="flex-start">
      <Typography.Text type="secondary">{label}</Typography.Text>
      <span data-stat-value="" style={{ fontSize: token.fontSizeHeading3, fontWeight: 600, color: valueColor, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      {hint ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {hint}
        </Typography.Text>
      ) : null}
    </Flex>
  );

  const boxStyle = {
    width: '100%',
    padding: token.padding,
    border: `1px solid ${borderColor}`,
    borderRadius: token.borderRadiusLG,
    background: token.colorBgContainer,
    textAlign: 'left' as const,
  };
  if (to) {
    return (
      <TransitionLink to={to} data-testid={testId} className="sflow-lift" style={{ ...boxStyle, display: 'block', height: '100%', color: 'inherit' }}>
        {content}
      </TransitionLink>
    );
  }
  if (!onClick) {
    return (
      <div data-testid={testId} style={{ ...boxStyle, height: '100%' }}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className="sflow-lift"
      style={{ ...boxStyle, cursor: 'pointer', font: 'inherit' }}
    >
      {content}
    </button>
  );
}
