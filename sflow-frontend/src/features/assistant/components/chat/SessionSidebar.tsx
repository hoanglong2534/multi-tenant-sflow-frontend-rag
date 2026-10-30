/**
 * Cột phiên hỏi đáp bên trái trang hỏi đáp: nút Phiên mới, 10 phiên gần nhất của chính người dùng (tiêu đề, thời điểm cập
 * nhật dạng tương đối, phiên đang mở được tô), nút xoá từng phiên và liên kết sang trang lịch sử đầy đủ.
 */
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Flex, Skeleton, Tooltip, Typography, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useCompactButtonSize } from '@/hooks/useViewport';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatRelativeTime } from '@/utils/format/dateTime';

import type { ChatSessionRow } from '../../types/chat';

/** Props của `SessionSidebar`. */
interface SessionSidebarProps {
  /** Các phiên gần nhất; `undefined` khi đang tải. */
  sessions: ChatSessionRow[] | undefined;
  /** Phiên đang mở; `null` khi đang ở phiên mới chưa có câu hỏi. */
  activeId: number | null;
  /** Mở một phiên. */
  onOpen: (id: number) => void;
  /** Sang phiên mới. */
  onNew: () => void;
  /** Xoá một phiên (trang tự hỏi xác nhận). */
  onDelete: (session: ChatSessionRow) => void;
  /** `true` khi cột nằm trong ngăn kéo đã có tiêu đề riêng (điện thoại) — không lặp dòng tiêu đề "Phiên hỏi đáp". */
  hideHeading?: boolean;
}

/** Cột phiên hỏi đáp. */
export function SessionSidebar({ sessions, activeId, onOpen, onNew, onDelete, hideHeading = false }: SessionSidebarProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const buttonSize = useCompactButtonSize();

  return (
    <Flex vertical gap={token.marginSM} style={{ height: '100%' }}>
      {hideHeading ? null : (
        <Typography.Text strong style={{ textTransform: 'uppercase', fontSize: token.fontSizeSM }} type="secondary">
          {t('chat.sessions')}
        </Typography.Text>
      )}
      <Button icon={<PlusOutlined />} onClick={onNew} block>
        {t('chat.newSession')}
      </Button>
      {sessions === undefined ? <Skeleton active title={false} paragraph={{ rows: 4 }} /> : null}
      <Flex vertical gap={2} style={{ flex: 1, overflowY: 'auto' }} data-testid="session-list">
        {sessions?.map((session) => {
          const isActive = session.id === activeId;
          const title = session.title ?? t('chat.untitled');
          return (
            <Flex
              key={session.id}
              align="center"
              gap={4}
              style={{ borderRadius: token.borderRadius, background: isActive ? token.colorPrimaryBg : undefined }}
              data-active={isActive}
            >
              <Button
                type="text"
                onClick={() => onOpen(session.id)}
                aria-current={isActive ? 'page' : undefined}
                style={{ flex: 1, minWidth: 0, height: 'auto', padding: `${token.paddingXXS}px ${token.paddingXS}px`, textAlign: 'left', justifyContent: 'flex-start' }}
              >
                <Flex vertical style={{ minWidth: 0 }}>
                  <Typography.Text ellipsis={{ tooltip: title }} strong={isActive}>
                    {title}
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                    {formatRelativeTime(session.updatedAt, language)}
                  </Typography.Text>
                </Flex>
              </Button>
              <Tooltip title={t('chat.deleteSession')}>
                <Button type="text" size={buttonSize} icon={<DeleteOutlined />} aria-label={t('chat.deleteSessionNamed', { name: title })} onClick={() => onDelete(session)} />
              </Tooltip>
            </Flex>
          );
        })}
        {sessions?.length === 0 ? <Typography.Text type="secondary">{t('chat.noSessions')}</Typography.Text> : null}
      </Flex>
      <TransitionLink to={screenPath('SCR-68')}>{t('chat.viewHistory')}</TransitionLink>
    </Flex>
  );
}
