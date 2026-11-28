/**
 * Thanh "đang dùng / hạn mức" của một hạn mức gói (tab Mức sử dụng của chi tiết doanh nghiệp, trang giám sát tài nguyên):
 * từ 90 % chuyển màu cảnh báo, quá 100 % báo vượt; hạn mức `null` = không giới hạn thì không vẽ thanh;
 * hạn mức 0 thì hiện câu riêng (ví dụ "Gói không bao gồm mô-đun trợ lý ảo").
 */
import { Flex, Progress, theme, Typography } from 'antd';
import type { ReactNode } from 'react';

/** Từ mức này (phần trăm) là cảnh báo sắp chạm hạn mức. */
export const USAGE_WARNING_PERCENT = 90;
const FULL_PERCENT = 100;

/** Props của `UsageBar`. */
interface UsageBarProps {
  /** Tên hạn mức, ví dụ "Số người dùng". */
  label: ReactNode;
  /** Mức đang dùng đã định dạng, ví dụ "52" hoặc "2,3 GB". */
  usedText: string;
  /** Hạn mức đã định dạng; `null` = không giới hạn. */
  limitText: string | null;
  /** Phần trăm đã dùng; `null` khi không giới hạn hoặc hạn mức 0. */
  percent: number | null;
  /** Chữ "Không giới hạn". */
  unlimitedText: string;
  /** Câu thay cho thanh khi hạn mức bằng 0; bỏ trống thì vẫn vẽ thanh. */
  zeroLimitText?: string;
  /** `true` khi hạn mức bằng 0. */
  isZeroLimit?: boolean;
  /** Chữ "Vượt hạn mức" hiện khi quá 100 %. */
  overText: string;
}

/** Một thanh tiến trình mức dùng so với hạn mức. */
export function UsageBar(props: UsageBarProps) {
  const { label, usedText, limitText, percent, unlimitedText, zeroLimitText, isZeroLimit, overText } = props;
  const { token } = theme.useToken();
  const isOver = percent !== null && percent > FULL_PERCENT;
  const isWarning = percent !== null && percent >= USAGE_WARNING_PERCENT;

  // Mức bình thường tô xanh dương, không dùng màu chủ đạo — màu chủ đạo của nền tảng là đỏ, dễ nhầm với "vượt"
  let barColor = token.colorInfo;
  if (isOver) barColor = token.colorError;
  else if (isWarning) barColor = token.colorWarning;

  const amount = limitText === null ? `${usedText} / ${unlimitedText}` : `${usedText} / ${limitText}`;

  return (
    <Flex vertical gap={token.marginXXS}>
      <Flex justify="space-between" gap={token.marginSM}>
        <Typography.Text>{label}</Typography.Text>
        <Typography.Text type={isOver ? 'danger' : 'secondary'} style={{ fontVariantNumeric: 'tabular-nums' }}>
          {amount}
          {isOver ? ` · ${overText}` : null}
        </Typography.Text>
      </Flex>
      {isZeroLimit && zeroLimitText ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {zeroLimitText}
        </Typography.Text>
      ) : null}
      {!isZeroLimit && percent !== null ? (
        <Progress percent={Math.min(percent, FULL_PERCENT)} showInfo={false} strokeColor={barColor} size="small" aria-label={String(label)} />
      ) : null}
    </Flex>
  );
}
