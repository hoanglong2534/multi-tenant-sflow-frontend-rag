/**
 * Khối tình trạng và hành động ở đầu trang chi tiết đơn: người đang giữ bước thấy "Bạn đang giữ bước này" kèm hạn; người
 * khác thấy đơn đang chờ ai ở bước nào; đơn đã kết thúc thấy câu kết luận. Người gửi có nút Thu hồi hoặc Đề nghị huỷ, Sửa và
 * gửi lại — chỉ hiện nút có trong danh sách thao tác máy chủ cho phép. Nút In đơn luôn có.
 */
import { ThunderboltFilled } from '@ant-design/icons';
import { Alert, Button, Flex, Space, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDate, formatDateTime } from '@/utils/format/dateTime';

import type { TicketDetail, TimelineEntry } from '../types/ticket';
import { durationBetween } from '../utils/ticketTime';

import { TicketPrintButton } from './TicketPrintButton';

/** Props của `TicketActionPanel`. */
interface TicketActionPanelProps {
  /** Đơn. */
  ticket: TicketDetail;
  /** Nhật ký xử lý mọi vòng — để dựng câu kết luận và bản in. */
  entries: TimelineEntry[];
  /** Mốc so sánh, mili giây. */
  now: number;
  /** Mở popup thu hồi. */
  onRecall: () => void;
  /** Mở popup đề nghị huỷ. */
  onCancelRequest: () => void;
}

/** Câu kết luận của đơn đã kết thúc hoặc đã thu hồi; `null` khi đơn còn đang chạy. */
function useConclusion(ticket: TicketDetail, entries: TimelineEntry[], now: number): string | null {
  const { t } = useTranslation('f_ticket');
  const completedDate = ticket.completedAt ? formatDate(ticket.completedAt) : '';
  if (ticket.status === 'APPROVED' && ticket.submittedAt) {
    const total = durationBetween(ticket.submittedAt, ticket.completedAt, now);
    return t('detail.approvedConclusion', { date: completedDate, duration: t(total.key, { d: total.d, h: total.h, m: total.m }) });
  }
  if (ticket.status === 'REJECTED') {
    const reject = [...entries].reverse().find((entry) => entry.action === 'REJECT' || entry.action === 'REQUEST_REVISION');
    return t('detail.rejectedConclusion', { name: reject?.actor?.fullName ?? '', date: completedDate, reason: reject?.comment ?? '' });
  }
  if (ticket.status === 'CANCELLED') return t('detail.cancelledConclusion', { date: completedDate });
  if (ticket.status === 'RECALLED') return t('detail.recalledConclusion');
  return null;
}

/** Khối tình trạng, hành động của đơn. */
export function TicketActionPanel({ ticket, entries, now, onRecall, onCancelRequest }: TicketActionPanelProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const userId = useSessionStore((state) => state.user?.id);
  const screenPath = useTenantScreenPath();
  const navigate = useAppNavigate();
  const conclusion = useConclusion(ticket, entries, now);
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const isHolder = ticket.status === 'PENDING' && current?.assignee?.id === userId;
  const isCreator = ticket.creator.id === userId;
  const allowed = new Set(ticket.allowedActions);

  let state = null;
  if (conclusion) {
    state = <Alert type={ticket.status === 'REJECTED' ? 'error' : 'info'} showIcon message={conclusion} data-testid="ticket-conclusion" />;
  } else if (ticket.status === 'REVISION_REQUESTED') {
    state = <Alert type="warning" showIcon message={t('detail.revisionConclusion')} />;
  } else if (isHolder && current) {
    state = (
      <Alert
        type="info"
        icon={<ThunderboltFilled />}
        showIcon
        data-testid="holder-banner"
        message={t('detail.holding', { k: current.stepNo, n: ticket.steps.length, step: current.stepName })}
        description={current.dueDate ? t('detail.holdingDue', { time: formatDateTime(current.dueDate) }) : t('detail.holdingNoDue')}
      />
    );
  } else if (current) {
    const message = current.assignee ? t('detail.waitingFor', { name: current.assignee.fullName, step: current.stepName }) : t('detail.waitingQueue', { step: current.stepName });
    state = <Alert type="info" showIcon message={message} data-testid="waiting-banner" />;
  }

  return (
    <Flex vertical gap={token.marginSM}>
      {state}
      {ticket.pendingRequests.cancelRequest ? (
        <Alert type="warning" showIcon message={t('detail.pendingCancel', { name: current?.assignee?.fullName ?? '' })} data-testid="pending-cancel" />
      ) : null}
      {ticket.pendingRequests.transferRequest ? <Alert type="warning" showIcon message={t('detail.pendingTransfer')} /> : null}
      <Space wrap>
        {allowed.has('RECALL') ? <Button onClick={onRecall}>{t('detail.recall')}</Button> : null}
        {allowed.has('CANCEL_REQUEST') ? <Button onClick={onCancelRequest}>{t('detail.cancelRequest')}</Button> : null}
        {allowed.has('RESUBMIT') ? (
          <Button type="primary" onClick={() => navigate(screenPath('SCR-55', { ticketId: ticket.id }))}>
            {t('detail.resubmit')}
          </Button>
        ) : null}
        {isCreator && ticket.status === 'RECALLED' ? (
          <Button type="primary" onClick={() => navigate(screenPath('SCR-52', { ticketId: ticket.id }))}>
            {t('detail.editRecalled')}
          </Button>
        ) : null}
        <TicketPrintButton ticket={ticket} entries={entries} />
      </Space>
    </Flex>
  );
}
