/**
 * Khối tình trạng và hành động ở đầu trang chi tiết đơn: người đang giữ bước thấy "Bạn đang giữ bước này" kèm hạn và các
 * nút xử lý; người khác thấy đơn đang chờ ai ở bước nào; đơn đã kết thúc thấy câu kết luận. Chỉ hiện nút có trong danh sách
 * thao tác máy chủ cho phép — duyệt / hoàn tất, từ chối, yêu cầu hiệu chỉnh, chuyển tiếp, ghi đè hoặc giao việc, xin chuyển
 * việc, nhận việc, trả việc; người gửi có thu hồi hoặc đề nghị huỷ, sửa và gửi lại. Nút In đơn luôn có. Đang gửi một thao
 * tác thì cả khối khoá lại để không bấm hai lần.
 */
import { CheckOutlined, CloseOutlined, MoreOutlined, RollbackOutlined, SendOutlined, ThunderboltFilled, UserSwitchOutlined } from '@ant-design/icons';
import { Alert, App, Button, Dropdown, Flex, Space, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDate, formatDateTime } from '@/utils/format/dateTime';

import { useClaimStep, useReleaseStep } from '../api/ticketQueries';
import type { TicketDetail, TimelineEntry } from '../types/ticket';
import { refreshOnConflict } from '../utils/conflict';
import { durationBetween } from '../utils/ticketTime';

import { TicketPrintButton } from './TicketPrintButton';

/** Popup trên trang chi tiết đơn. */
export type TicketModal = 'approve' | 'reject' | 'revision' | 'forward' | 'reassign' | 'transfer' | 'recall' | 'cancel' | null;

/** Props của `TicketActionPanel`. */
interface TicketActionPanelProps {
  /** Đơn. */
  ticket: TicketDetail;
  /** Nhật ký xử lý mọi vòng — để dựng câu kết luận và bản in. */
  entries: TimelineEntry[];
  /** Mốc so sánh, mili giây. */
  now: number;
  /** Mở một popup. */
  onOpen: (modal: TicketModal) => void;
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

/** Dải tình trạng: kết luận, chờ hiệu chỉnh, đang giữ bước, hoặc đơn đang chờ ai. */
function StatusBanner({ ticket, conclusion, isHolder }: { ticket: TicketDetail; conclusion: string | null; isHolder: boolean }) {
  const { t } = useTranslation('f_ticket');
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  if (conclusion) return <Alert type={ticket.status === 'REJECTED' ? 'error' : 'info'} showIcon message={conclusion} data-testid="ticket-conclusion" />;
  if (ticket.status === 'REVISION_REQUESTED') return <Alert type="warning" showIcon message={t('detail.revisionConclusion')} />;
  if (!current) return null;
  if (isHolder) {
    return (
      <Alert
        type="info"
        icon={<ThunderboltFilled />}
        showIcon
        data-testid="holder-banner"
        message={t('detail.holding', { k: current.stepNo, n: ticket.steps.length, step: current.stepName })}
        description={current.dueDate ? t('detail.holdingDue', { time: formatDateTime(current.dueDate) }) : t('detail.holdingNoDue')}
      />
    );
  }
  let message = t('detail.waitingQueue', { step: current.stepName });
  if (current.assignee) message = t('detail.waitingFor', { name: current.assignee.fullName, step: current.stepName });
  else if (current.assignedByRule === 'MANUAL') message = t('detail.waitingManual', { step: current.stepName });
  return <Alert type="info" showIcon message={message} data-testid="waiting-banner" />;
}

/** Khối tình trạng, hành động của đơn. */
export function TicketActionPanel({ ticket, entries, now, onOpen }: TicketActionPanelProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const userId = useSessionStore((state) => state.user?.id);
  const screenPath = useTenantScreenPath();
  const navigate = useAppNavigate();
  const claim = useClaimStep();
  const release = useReleaseStep();
  const conclusion = useConclusion(ticket, entries, now);
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const isHolder = ticket.status === 'PENDING' && current?.status === 'IN_PROGRESS' && current.assignee?.id === userId;
  const isCreator = ticket.creator.id === userId;
  const allowed = new Set(ticket.allowedActions);
  const busy = claim.isPending || release.isPending;
  const isTask = current?.stepType === 'TASK';

  const onRelease = () =>
    modal.confirm({
      title: t('detail.releaseTitle'),
      content: t('detail.releaseConfirm'),
      okText: t('detail.release'),
      cancelText: t('common:action.cancel'),
      onOk: () => release.mutateAsync({ id: ticket.id, version: ticket.version }).catch(refreshOnConflict),
    });

  // Nút ít dùng gom vào menu "Thêm" để hàng nút chính không quá dài
  const moreItems = [
    allowed.has('TRANSFER_REQUEST') ? { key: 'transfer', label: t('detail.transferRequest'), onClick: () => onOpen('transfer') } : null,
    allowed.has('RELEASE') ? { key: 'release', label: t('detail.release'), onClick: onRelease } : null,
  ].filter((item) => item !== null);

  return (
    <Flex vertical gap={token.marginSM}>
      <StatusBanner ticket={ticket} conclusion={conclusion} isHolder={isHolder} />
      {ticket.pendingRequests.cancelRequest ? (
        <Alert type="warning" showIcon message={t('detail.pendingCancel', { name: current?.assignee?.fullName ?? '' })} data-testid="pending-cancel" />
      ) : null}
      {ticket.pendingRequests.transferRequest ? <Alert type="warning" showIcon message={t('detail.pendingTransfer')} /> : null}
      <FormErrorAlert error={claim.error ?? release.error} />
      <Space wrap data-testid="ticket-actions">
        {allowed.has('APPROVE') ? (
          <Button type="primary" icon={<CheckOutlined />} disabled={busy} onClick={() => onOpen('approve')}>
            {t(isTask ? 'detail.complete' : 'detail.approve')}
          </Button>
        ) : null}
        {allowed.has('REJECT') ? (
          <Button danger icon={<CloseOutlined />} disabled={busy} onClick={() => onOpen('reject')}>
            {t('detail.reject')}
          </Button>
        ) : null}
        {allowed.has('REQUEST_REVISION') ? (
          <Button icon={<RollbackOutlined />} disabled={busy} onClick={() => onOpen('revision')}>
            {t('detail.requestRevision')}
          </Button>
        ) : null}
        {allowed.has('FORWARD') ? (
          <Button icon={<SendOutlined />} disabled={busy} onClick={() => onOpen('forward')}>
            {t('detail.forward')}
          </Button>
        ) : null}
        {allowed.has('REASSIGN') ? (
          <Button icon={<UserSwitchOutlined />} disabled={busy} onClick={() => onOpen('reassign')}>
            {t(current?.assignee ? 'detail.reassign' : 'detail.assignManual')}
          </Button>
        ) : null}
        {allowed.has('CLAIM') ? (
          <Button
            type="primary"
            loading={claim.isPending}
            onClick={() => claim.mutate({ id: ticket.id, version: ticket.version }, { onError: refreshOnConflict })}
          >
            {t('detail.claim')}
          </Button>
        ) : null}
        {moreItems.length > 0 ? (
          <Dropdown menu={{ items: moreItems }} trigger={['click']} disabled={busy}>
            <Button icon={<MoreOutlined />}>{t('detail.more')}</Button>
          </Dropdown>
        ) : null}
        {allowed.has('RECALL') ? <Button onClick={() => onOpen('recall')}>{t('detail.recall')}</Button> : null}
        {allowed.has('CANCEL_REQUEST') ? <Button onClick={() => onOpen('cancel')}>{t('detail.cancelRequest')}</Button> : null}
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
