/**
 * Một dòng thông báo — dùng chung cho bảng thả xuống của chuông và trang Trung tâm thông báo:
 * chấm tròn đặc + nền nhạt khi chưa đọc · biểu tượng loại · tiêu đề đậm · nội dung (cắt sau 2 dòng ở bảng thả xuống) ·
 * thời điểm. Cả dòng nhấp được khi có đối tượng liên quan. Nút "Đánh dấu đã đọc" hiện khi rê chuột hoặc khi focus bàn phím
 * vào dòng chưa đọc — nằm CẠNH vùng nhấp, không lồng nút trong nút.
 */
import { CheckOutlined } from '@ant-design/icons';
import { Button, Flex, theme, Tooltip, Typography, type GlobalToken } from 'antd';
import { useState, type CSSProperties, type FocusEvent, type ReactNode } from 'react';

import { VisuallyHidden } from '@/components/a11y/VisuallyHidden';
import { useViewport } from '@/hooks/useViewport';

import type { NotificationTone } from './notificationVisual';

/** Bao nhiêu phần trăm màu nền chủ đạo pha vào nền dòng chưa đọc — nhạt hơn ô biểu tượng để ô vẫn nổi. */
const UNREAD_TINT_PERCENT = 45;
/** Số dòng nội dung tối đa ở bảng thả xuống của chuông. */
const COMPACT_CONTENT_LINES = 2;

/** Props của `NotificationRow`. */
interface NotificationRowProps {
  /** Biểu tượng của loại thông báo. */
  icon: ReactNode;
  /** Sắc thái màu của ô biểu tượng. */
  tone: NotificationTone;
  /** Tiêu đề. */
  title: string;
  /** Nội dung chi tiết; bỏ trống thì không hiện dòng nội dung. */
  content?: string;
  /** Thời điểm đã định dạng sẵn, ví dụ "5 phút trước". */
  time: string;
  /** `true` chưa đọc, `false` đã đọc, `undefined` = loại không có trạng thái đọc (cảnh báo nền tảng). */
  unread?: boolean;
  /** Dạng gọn cho bảng thả xuống: chữ nhỏ hơn, nội dung cắt sau 2 dòng. */
  compact?: boolean;
  /** Bấm vào dòng; bỏ trống thì dòng không nhấp được. */
  onOpen?: () => void;
  /** Bấm nút "Đánh dấu đã đọc"; bỏ trống thì không có nút. */
  onMarkRead?: () => void;
  /** Chữ của nút đánh dấu đã đọc (tooltip và tên cho trình đọc màn hình). */
  markReadLabel?: string;
  /** Chữ "Chưa đọc" đọc cho trình đọc màn hình. */
  unreadLabel?: string;
}

/** Chấm tròn đầu dòng: đặc khi chưa đọc, rỗng viền mảnh khi đã đọc, không có khi loại không có trạng thái đọc. */
function ReadDot({ unread }: { unread?: boolean }) {
  const { token } = theme.useToken();
  return (
    <span
      aria-hidden
      style={{
        flex: 'none',
        width: token.marginXS,
        height: token.marginXS,
        marginTop: token.marginSM,
        borderRadius: '50%',
        background: unread ? token.colorPrimary : 'transparent',
        border: unread === false ? `${token.lineWidth}px ${token.lineType} ${token.colorBorder}` : 'none',
      }}
    />
  );
}

/** Ô vuông chứa biểu tượng loại thông báo, tô theo sắc thái. */
function ToneIcon({ icon, tone }: { icon: ReactNode; tone: NotificationTone }) {
  const { token } = theme.useToken();
  const colors: Record<NotificationTone, { color: string; background: string }> = {
    primary: { color: token.colorPrimary, background: token.colorPrimaryBg },
    success: { color: token.colorSuccess, background: token.colorSuccessBg },
    warning: { color: token.colorWarning, background: token.colorWarningBg },
    error: { color: token.colorError, background: token.colorErrorBg },
  };
  return (
    <span
      aria-hidden
      style={{
        ...colors[tone],
        flex: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: token.controlHeight,
        height: token.controlHeight,
        borderRadius: token.borderRadius,
        fontSize: token.fontSizeLG,
      }}
    >
      {icon}
    </span>
  );
}

/** Nền của dòng: nhạt theo màu chủ đạo khi chưa đọc, xám rất nhạt khi rê chuột lên dòng nhấp được. */
function rowBackground(unread: boolean | undefined, hovered: boolean, clickable: boolean, token: GlobalToken): string {
  if (unread) {
    return `color-mix(in srgb, ${token.colorPrimaryBg} ${UNREAD_TINT_PERCENT}%, ${token.colorBgContainer})`;
  }
  if (hovered && clickable) {
    return token.colorFillQuaternary;
  }
  return 'transparent';
}

/** Lề của vùng nhấp: gọn ở bảng của chuông, gọn hơn nữa trên điện thoại (màn hẹp), rộng ở trang thông báo trên máy tính. */
function rowPadding(token: GlobalToken, compact: boolean, isPhone: boolean): string {
  if (isPhone) return `${token.paddingSM}px ${token.paddingXS}px`;
  if (compact) return `${token.paddingSM}px ${token.padding}px`;
  return `${token.padding}px ${token.paddingLG}px`;
}

/** Một dòng thông báo: chấm đọc, biểu tượng, tiêu đề, nội dung, thời điểm và nút đánh dấu đã đọc. */
export function NotificationRow(props: NotificationRowProps) {
  const { icon, tone, title, content, time, unread, compact = false, onOpen, onMarkRead, markReadLabel, unreadLabel } = props;
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  // Dòng đang được rê chuột hoặc có focus bàn phím — để hiện nút đánh dấu đã đọc
  const [active, setActive] = useState(false);

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    const focusStillInside = event.currentTarget.contains(event.relatedTarget as Node | null);
    if (!focusStillInside) setActive(false);
  };

  const contentStyle: CSSProperties = { fontSize: token.fontSizeSM };
  if (compact) {
    Object.assign(contentStyle, {
      display: '-webkit-box',
      WebkitLineClamp: COMPACT_CONTENT_LINES,
      WebkitBoxOrient: 'vertical',
      overflow: 'hidden',
    });
  }

  const body = (
    <Flex gap={token.marginSM} align="flex-start" style={{ width: '100%', textAlign: 'start' }}>
      <ReadDot unread={unread} />
      <ToneIcon icon={icon} tone={tone} />
      <Flex vertical gap={token.marginXXS} style={{ minWidth: 0, flex: 1 }}>
        <Typography.Text strong={unread !== false} style={{ fontSize: compact ? token.fontSizeSM + 1 : token.fontSize }}>
          {unread ? <VisuallyHidden>{unreadLabel} · </VisuallyHidden> : null}
          {title}
        </Typography.Text>
        {content ? (
          <Typography.Text type="secondary" style={contentStyle}>
            {content}
          </Typography.Text>
        ) : null}
        <Typography.Text style={{ fontSize: token.fontSizeSM, color: token.colorTextTertiary }}>{time}</Typography.Text>
      </Flex>
    </Flex>
  );

  // Vùng nhấp là <button> thật — bấm được bằng bàn phím; bỏ kiểu mặc định của nút để trông như một dòng
  const areaStyle: CSSProperties = {
    flex: 1,
    minWidth: 0,
    padding: rowPadding(token, compact, isPhone),
    background: 'transparent',
    border: 'none',
    font: 'inherit',
    color: 'inherit',
    cursor: onOpen ? 'pointer' : 'default',
  };

  return (
    <Flex
      role="listitem"
      align="center"
      data-unread={unread === undefined ? undefined : String(unread)}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={handleBlur}
      style={{
        background: rowBackground(unread, active, Boolean(onOpen), token),
        borderRadius: token.borderRadius,
        transition: `background ${token.motionDurationMid}`,
      }}
    >
      {onOpen ? (
        <button type="button" onClick={onOpen} style={areaStyle}>
          {body}
        </button>
      ) : (
        <div style={areaStyle}>{body}</div>
      )}
      {unread && onMarkRead ? (
        <Tooltip title={markReadLabel}>
          <Button
            type="text"
            size={isPhone ? 'middle' : 'small'}
            icon={<CheckOutlined />}
            aria-label={markReadLabel}
            onClick={onMarkRead}
            // Ẩn bằng độ trong suốt, không gỡ khỏi trang — vẫn nhận được focus bàn phím. Điện thoại không rê chuột được nên luôn hiện
            style={{ marginInlineEnd: token.marginSM, opacity: active || isPhone ? 1 : 0, transition: `opacity ${token.motionDurationMid}` }}
          />
        </Tooltip>
      ) : null}
    </Flex>
  );
}
