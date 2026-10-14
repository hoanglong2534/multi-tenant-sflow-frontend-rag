/**
 * Thẻ số tổng hợp đặt trên đầu một màn danh sách hoặc bảng điều khiển — nhãn, con số, dòng chú thích. Bấm được thì là một
 * nút bật/tắt bộ lọc tương ứng (02 SCR-17: *Đã thu · Chưa thu · Quá hạn · Thất bại*; sau này SCR-10, 21, 29).
 */
import { Flex, theme, Typography } from 'antd';
import type { ReactNode } from 'react';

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
}

/** Một thẻ số tổng hợp. */
export function StatCard({ label, value, hint, tone, active = false, onClick }: StatCardProps) {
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
      <span style={{ fontSize: token.fontSizeHeading3, fontWeight: 600, color: valueColor, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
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
  if (!onClick) return <div style={boxStyle}>{content}</div>;
  return (
    <button type="button" aria-pressed={active} onClick={onClick} style={{ ...boxStyle, cursor: 'pointer', font: 'inherit' }}>
      {content}
    </button>
  );
}
