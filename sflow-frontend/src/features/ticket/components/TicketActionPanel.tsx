/**
 * Khối tình trạng và hành động ở đầu trang chi tiết đơn: người đang giữ bước thấy "Bạn đang giữ bước này" kèm hạn và các
 * nút xử lý; người khác thấy đơn đang chờ ai ở bước nào; đơn đã kết thúc thấy câu kết luận. Chỉ hiện nút có trong danh sách
 * thao tác máy chủ cho phép — duyệt / hoàn tất, từ chối, yêu cầu hiệu chỉnh, chuyển tiếp, ghi đè hoặc giao việc, xin chuyển
 * việc, nhận việc, trả việc; người gửi có thu hồi hoặc đề nghị huỷ, sửa và gửi lại. Nút In đơn luôn có. Đang gửi một thao
 * tác thì cả khối khoá lại để không bấm hai lần. Trên điện thoại các nút xử lý không nằm trong khối mà ở thanh dính đáy màn
 * (`PhoneTicketActionBar`): hai nút đầu hiện thẳng, còn lại gom vào "Thêm".
 */
import { CheckOutlined, CloseOutlined, MoreOutlined, RollbackOutlined, SendOutlined, ThunderboltFilled, UserSwitchOutlined } from '@ant-design/icons';
import { Alert, App, Button, Dropdown, Flex, Space, theme, type MenuProps } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { PhoneStickyBar } from '@/components/page/PhoneStickyBar';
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
  /** Các nút xử lý (từ `useTicketActions`). */
  actions: TicketActions;
  /** `false` = không vẽ các nút xử lý trong khối (trên điện thoại chúng ở thanh dính đáy). */
  showActions: boolean;
}

/** Số nút hiện thẳng trên thanh dính đáy ở điện thoại; các nút sau gom vào menu "Thêm". */
const PHONE_DIRECT_ACTIONS = 2;

/** Một nút xử lý đơn. */
interface TicketAction {
  /** Khoá duy nhất của nút. */
  key: string;
  /** Chữ trên nút. */
  label: string;
  /** Biểu tượng trước chữ, nếu có. */
  icon?: ReactNode;
  /** `true` = nút chính (tô màu chủ đạo). */
  primary?: boolean;
  /** `true` = nút đỏ (từ chối). */
  danger?: boolean;
  /** Đang gửi thao tác của chính nút này. */
  loading?: boolean;
  /** `true` = trên máy tính nằm trong menu "Thêm" (thao tác ít dùng). */
  inMore?: boolean;
  /** Bấm nút. */
  onClick: () => void;
}

/** Các nút xử lý người xem được bấm, cùng trạng thái gửi của chúng — dựng một lần, khối hành động và thanh đáy dùng chung. */
export interface TicketActions {
  /** Các nút theo thứ tự hiện. */
  items: TicketAction[];
  /** Đang gửi một thao tác — khoá mọi nút. */
  busy: boolean;
  /** Lỗi của lần nhận việc / trả việc gần nhất. */
  error: unknown;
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

/**
 * Dựng danh sách nút xử lý theo các thao tác máy chủ cho phép trên đơn, kèm việc nhận việc / trả việc (gửi ngay, không mở
 * popup); các thao tác khác mở popup qua `onOpen`.
 */
export function useTicketActions(ticket: TicketDetail, onOpen: (modal: TicketModal) => void): TicketActions {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { modal } = App.useApp();
  const userId = useSessionStore((state) => state.user?.id);
  const screenPath = useTenantScreenPath();
  const navigate = useAppNavigate();
  const claim = useClaimStep();
  const release = useReleaseStep();
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const isCreator = ticket.creator.id === userId;
  const allowed = new Set(ticket.allowedActions);
  const isTask = current?.stepType === 'TASK';

  const onRelease = () =>
    modal.confirm({
      title: t('detail.releaseTitle'),
      content: t('detail.releaseConfirm'),
      okText: t('detail.release'),
      cancelText: t('common:action.cancel'),
      onOk: () => release.mutateAsync({ id: ticket.id, version: ticket.version }).catch(refreshOnConflict),
    });
  const onClaim = () => claim.mutate({ id: ticket.id, version: ticket.version }, { onError: refreshOnConflict });
  const reassignLabel = t(current?.assignee ? 'detail.reassign' : 'detail.assignManual');

  const candidates: (TicketAction | null)[] = [
    allowed.has('APPROVE')
      ? { key: 'approve', label: t(isTask ? 'detail.complete' : 'detail.approve'), icon: <CheckOutlined />, primary: true, onClick: () => onOpen('approve') }
      : null,
    allowed.has('REJECT') ? { key: 'reject', label: t('detail.reject'), icon: <CloseOutlined />, danger: true, onClick: () => onOpen('reject') } : null,
    allowed.has('REQUEST_REVISION') ? { key: 'revision', label: t('detail.requestRevision'), icon: <RollbackOutlined />, onClick: () => onOpen('revision') } : null,
    allowed.has('FORWARD') ? { key: 'forward', label: t('detail.forward'), icon: <SendOutlined />, onClick: () => onOpen('forward') } : null,
    allowed.has('REASSIGN') ? { key: 'reassign', label: reassignLabel, icon: <UserSwitchOutlined />, onClick: () => onOpen('reassign') } : null,
    allowed.has('CLAIM') ? { key: 'claim', label: t('detail.claim'), primary: true, loading: claim.isPending, onClick: onClaim } : null,
    // Thao tác ít dùng gom vào menu "Thêm" để hàng nút chính không quá dài
    allowed.has('TRANSFER_REQUEST') ? { key: 'transfer', label: t('detail.transferRequest'), inMore: true, onClick: () => onOpen('transfer') } : null,
    allowed.has('RELEASE') ? { key: 'release', label: t('detail.release'), inMore: true, onClick: onRelease } : null,
    allowed.has('RECALL') ? { key: 'recall', label: t('detail.recall'), onClick: () => onOpen('recall') } : null,
    allowed.has('CANCEL_REQUEST') ? { key: 'cancel', label: t('detail.cancelRequest'), onClick: () => onOpen('cancel') } : null,
    allowed.has('RESUBMIT')
      ? { key: 'resubmit', label: t('detail.resubmit'), primary: true, onClick: () => navigate(screenPath('SCR-55', { ticketId: ticket.id })) }
      : null,
    isCreator && ticket.status === 'RECALLED'
      ? { key: 'editRecalled', label: t('detail.editRecalled'), primary: true, onClick: () => navigate(screenPath('SCR-52', { ticketId: ticket.id })) }
      : null,
  ];
  return {
    items: candidates.filter((action) => action !== null),
    busy: claim.isPending || release.isPending,
    error: claim.error ?? release.error,
  };
}

/** Một nút xử lý dạng nút bấm. */
function ActionButton({ action, busy }: { action: TicketAction; busy: boolean }) {
  return (
    <Button
      type={action.primary ? 'primary' : 'default'}
      danger={action.danger}
      icon={action.icon}
      loading={action.loading}
      disabled={busy && !action.loading}
      onClick={action.onClick}
    >
      {action.label}
    </Button>
  );
}

/** Nút "Thêm" mở menu các thao tác còn lại. */
function MoreButton({ actions, busy }: { actions: TicketAction[]; busy: boolean }) {
  const { t } = useTranslation('f_ticket');
  const items: MenuProps['items'] = actions.map((action) => ({ key: action.key, label: action.label, onClick: action.onClick }));
  return (
    <Dropdown menu={{ items }} trigger={['click']} disabled={busy}>
      <Button icon={<MoreOutlined />}>{t('detail.more')}</Button>
    </Dropdown>
  );
}

/** Hàng nút trên máy tính: đúng thứ tự, menu "Thêm" đặt ở chỗ của thao tác ít dùng đầu tiên. */
function DesktopActionButtons({ actions }: { actions: TicketActions }) {
  const moreActions = actions.items.filter((action) => action.inMore);
  const firstMoreKey = moreActions[0]?.key;
  return actions.items.map((action) => {
    if (!action.inMore) return <ActionButton key={action.key} action={action} busy={actions.busy} />;
    if (action.key !== firstMoreKey) return null;
    return <MoreButton key="more" actions={moreActions} busy={actions.busy} />;
  });
}

/**
 * Thanh nút xử lý dính đáy màn trên điện thoại: hai nút đầu hiện thẳng, còn lại gom vào "Thêm". Không có thao tác nào thì
 * không vẽ gì. Đặt làm phần tử cuối của khối bọc cả trang chi tiết.
 */
export function PhoneTicketActionBar({ actions }: { actions: TicketActions }) {
  const { token } = theme.useToken();
  if (actions.items.length === 0) return null;
  const direct = actions.items.slice(0, PHONE_DIRECT_ACTIONS);
  const rest = actions.items.slice(PHONE_DIRECT_ACTIONS);
  return (
    <PhoneStickyBar testId="ticket-actions">
      <Flex gap={token.marginSM}>
        {direct.map((action) => (
          <ActionButton key={action.key} action={action} busy={actions.busy} />
        ))}
        {rest.length > 0 ? <MoreButton actions={rest} busy={actions.busy} /> : null}
      </Flex>
    </PhoneStickyBar>
  );
}

/** Khối tình trạng, hành động của đơn. */
export function TicketActionPanel({ ticket, entries, now, actions, showActions }: TicketActionPanelProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const userId = useSessionStore((state) => state.user?.id);
  const conclusion = useConclusion(ticket, entries, now);
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const isHolder = ticket.status === 'PENDING' && current?.status === 'IN_PROGRESS' && current.assignee?.id === userId;

  return (
    <Flex vertical gap={token.marginSM}>
      <StatusBanner ticket={ticket} conclusion={conclusion} isHolder={isHolder} />
      {ticket.pendingRequests.cancelRequest ? (
        <Alert type="warning" showIcon message={t('detail.pendingCancel', { name: current?.assignee?.fullName ?? '' })} data-testid="pending-cancel" />
      ) : null}
      {ticket.pendingRequests.transferRequest ? <Alert type="warning" showIcon message={t('detail.pendingTransfer')} /> : null}
      <FormErrorAlert error={actions.error} />
      <Space wrap data-testid={showActions ? 'ticket-actions' : undefined}>
        {showActions ? <DesktopActionButtons actions={actions} /> : null}
        <TicketPrintButton ticket={ticket} entries={entries} />
      </Space>
    </Flex>
  );
}
