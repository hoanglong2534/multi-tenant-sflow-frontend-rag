/**
 * Nhãn trạng thái dạng viên thuốc (mẫu Figma): thành công xanh · chờ vàng · lỗi đỏ · thông tin xanh dương · trung tính xám.
 * Màu lấy từ token của theme (lib/theme/tokens.ts) — màn hình chỉ chọn sắc thái, không viết mã màu.
 */
import { Tag, theme } from 'antd';
import type { ReactNode } from 'react';

/** Bo góc đủ lớn để hai đầu nhãn tròn hẳn như viên thuốc, dù nhãn dài hay ngắn. */
const PILL_RADIUS = 999;

/** Sắc thái của nhãn. */
export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

/** Props của `StatusTag`. */
interface StatusTagProps {
  /** Sắc thái màu của nhãn. */
  tone: StatusTone;
  /** Chữ trong nhãn. */
  children: ReactNode;
}

/** Nhãn trạng thái bo tròn hai đầu, nền nhạt chữ đậm cùng màu theo sắc thái. */
export function StatusTag({ tone, children }: StatusTagProps) {
  const { token } = theme.useToken();
  const colors: Record<StatusTone, { color: string; background: string }> = {
    success: { color: token.colorSuccessText, background: token.colorSuccessBg },
    warning: { color: token.colorWarningText, background: token.colorWarningBg },
    error: { color: token.colorErrorText, background: token.colorErrorBg },
    info: { color: token.colorInfoText, background: token.colorInfoBg },
    neutral: { color: token.colorTextSecondary, background: token.colorFillSecondary },
  };
  return (
    <Tag
      bordered={false}
      style={{
        ...colors[tone],
        borderRadius: PILL_RADIUS,
        paddingInline: token.paddingSM,
        fontWeight: token.fontWeightStrong,
        marginInlineEnd: 0,
      }}
    >
      {children}
    </Tag>
  );
}
