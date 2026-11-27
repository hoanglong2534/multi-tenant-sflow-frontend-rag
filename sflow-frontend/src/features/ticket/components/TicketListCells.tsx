/**
 * Các ô của bảng danh sách đơn (mã và tên đơn, người đang giữ, hạn xử lý, trạng thái, thao tác, duyệt nhanh), thẻ đơn
 * trên điện thoại và bộ cột theo phạm vi xem.
 */
import { ClockCircleOutlined, ExclamationCircleFilled } from '@ant-design/icons';
import { Button, Flex, Modal, Space, Typography, theme } from 'antd';
import type { TFunction } from 'i18next';
import type { ColumnsType } from 'antd/es/table';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDate, formatRelativeTime } from '@/utils/format/dateTime';

import { useTicket } from '../api/ticketQueries';
import { ApproveStepModal } from './StepDecisionModals';
import { DeadlineTag, PriorityTag, TicketStatusTag } from './TicketTags';
import type { TicketRow } from '../types/ticket';

/** Ai đang giữ bước hiện tại; chưa ai giữ thì nói đơn đang chờ gì để người xem biết vì sao. */
function holderTextOf(row: TicketRow, t: TFunction): string {
  if (row.assignee) return row.assignee.fullName;
  if (row.currentStep?.assignedByRule === 'QUEUE') return t('list.waitingQueue');
  if (row.currentStep?.assignedByRule === 'MANUAL') return t('list.waitingManual');
  return t('list.noHolder');
}

/**
 * Ô đơn ba tầng: mã đơn kèm chỉ báo hạn · loại đơn, người gửi, thời điểm · bước đang xử lý và người giữ.
 * @param tags nhãn đặt cạnh mã đơn ở tầng đầu — thẻ đơn trên điện thoại đưa trạng thái lên đây.
 */
function TicketCell({ row, tags }: { row: TicketRow; tags?: ReactNode }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const language = useSessionStore((state) => state.language);
  const screenPath = useTenantScreenPath();
  const isDraft = row.status === 'DRAFT';
  const target = isDraft
    ? screenPath('SCR-52', { ticketId: row.id })
    : screenPath('SCR-54', { ticketId: row.id });
  const sentText = row.submittedAt
    ? t('list.sent', { time: formatRelativeTime(row.submittedAt, language) })
    : t('list.edited', { time: formatRelativeTime(row.updatedAt, language) });
  let signal = null;
  if (row.overdue === 'OVERDUE')
    signal = (
      <ExclamationCircleFilled aria-label={t('list.overdueIcon')} style={{ color: token.colorError }} />
    );
  else if (row.overdue === 'NEAR')
    signal = <ClockCircleOutlined aria-label={t('list.nearIcon')} style={{ color: token.colorWarning }} />;
  const holder = holderTextOf(row, t);
  return (
    <Flex vertical gap={2} data-testid="ticket-row">
      <Space size={token.marginXS} wrap>
        {signal}
        <TransitionLink to={target} style={{ fontFamily: token.fontFamilyCode }} shared={!isDraft}>
          {row.ticketCode ?? t('list.draftCode')}
        </TransitionLink>
        {tags}
      </Space>
      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
        {/* Máy chủ có lúc trả dòng thiếu mẫu đơn, người gửi — hiện "—" để cả danh sách không sập */}
        {row.form?.formName ?? '—'} · {row.creator?.fullName ?? '—'} · {sentText}
      </Typography.Text>
      {row.currentStep && row.status === 'PENDING' ? (
        <Typography.Text style={{ fontSize: token.fontSizeSM }}>
          {t('list.at', {
            k: row.currentStep.stepNo,
            n: row.currentStep.stepCount,
            step: row.currentStep.stepName,
          })}{' '}
          — {holder}
        </Typography.Text>
      ) : null}
      {row.lastRevisionComment ? (
        <Typography.Text type="warning" style={{ fontSize: token.fontSizeSM }}>
          “{row.lastRevisionComment}”
        </Typography.Text>
      ) : null}
    </Flex>
  );
}

/** Ô hạn: còn bao lâu / quá hạn bao lâu với đơn đang chờ; ngày xong với đơn đã kết thúc; số lần hiệu chỉnh còn lại. */
function DeadlineCell({ row, now }: { row: TicketRow; now: number }) {
  const { t } = useTranslation('f_ticket');
  if (row.status === 'PENDING' && row.dueDate)
    return <DeadlineTag dueDate={row.dueDate} isNear={row.overdue === 'NEAR'} now={now} />;
  if (row.status === 'REVISION_REQUESTED')
    return (
      <Typography.Text type="warning">{t('list.revisionsLeft', { n: row.revisionsLeft })}</Typography.Text>
    );
  if (row.completedAt)
    return (
      <Typography.Text type="secondary">
        {t('deadline.doneOn', { date: formatDate(row.completedAt) })}
      </Typography.Text>
    );
  return null;
}

/**
 * Nút trên dòng: duyệt nhanh việc đang chờ mình (chỉ ở tab "Chờ tôi xử lý"); với người gửi thì tiếp tục soạn nháp, sửa và
 * gửi lại đơn chờ hiệu chỉnh.
 */
function RowAction({
  row,
  onQuickApprove,
}: {
  row: TicketRow;
  onQuickApprove: ((ticketId: number) => void) | null;
}) {
  const { t } = useTranslation('f_ticket');
  const userId = useSessionStore((state) => state.user?.id);
  const screenPath = useTenantScreenPath();
  const { isPhone } = useViewport();
  const isMine = row.status === 'PENDING' && row.assignee?.id === userId;
  if (onQuickApprove && isMine) {
    return (
      <Button
        size={isPhone ? 'middle' : 'small'}
        onClick={() => onQuickApprove(row.id)}
        data-testid="quick-approve"
      >
        {t('list.quickApprove')}
      </Button>
    );
  }
  if (row.creator?.id !== userId) return null;
  if (row.status === 'DRAFT')
    return (
      <TransitionLink to={screenPath('SCR-52', { ticketId: row.id })}>
        {t('list.continueDraft')}
      </TransitionLink>
    );
  if (row.status === 'REVISION_REQUESTED')
    return (
      <TransitionLink to={screenPath('SCR-55', { ticketId: row.id })}>{t('list.resubmit')}</TransitionLink>
    );
  return null;
}

/**
 * Popup duyệt nhanh một đơn từ danh sách: tải chi tiết đơn rồi mở popup duyệt. Đơn không duyệt nhanh được (người khác vừa
 * xử lý, hoặc bước cần thao tác khác ở trang chi tiết) thì báo lý do và cho mở đơn — không im lặng như chưa bấm.
 */
export function QuickApprove({ ticketId, onClose }: { ticketId: number; onClose: () => void }) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const ticketQuery = useTicket(ticketId);
  const ticket = ticketQuery.data;
  // Chốt hộp nào ở lần nạp đầu: duyệt xong thì đơn nạp lại hết quyền duyệt — đổi hộp lúc đó sẽ tháo hộp duyệt trước khi nó
  // kịp tự đóng, và hộp "không duyệt được" hiện nhầm
  const [canApproveAtOpen, setCanApproveAtOpen] = useState<boolean | null>(null);
  if (ticket && canApproveAtOpen === null) setCanApproveAtOpen(ticket.allowedActions.includes('APPROVE'));
  if (!ticket || canApproveAtOpen === null) return null;
  if (canApproveAtOpen) return <ApproveStepModal ticket={ticket} open onClose={onClose} />;
  const openTicket = () => {
    onClose();
    navigate(screenPath('SCR-54', { ticketId }));
  };
  return (
    <Modal
      open
      title={t('list.quickApproveUnavailableTitle')}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          {t('common:action.close')}
        </Button>,
        <Button key="open" type="primary" onClick={openTicket}>
          {t('list.openTicket')}
        </Button>,
      ]}
    >
      <Typography.Paragraph data-testid="quick-approve-unavailable">
        {t('list.quickApproveUnavailable')}
      </Typography.Paragraph>
    </Modal>
  );
}

/** Nhãn trạng thái và độ ưu tiên của đơn. */
function StatusTags({ row }: { row: TicketRow }) {
  return (
    <Space size={4} wrap>
      <TicketStatusTag status={row.status} />
      <PriorityTag priority={row.priority} />
    </Space>
  );
}

/**
 * Thẻ đơn trên điện thoại (bảng một cột): ba tầng của ô đơn với trạng thái cạnh mã đơn, rồi một dòng hạn và nút trên dòng.
 */
function PhoneTicketCard({
  row,
  now,
  onQuickApprove,
}: {
  row: TicketRow;
  now: number;
  onQuickApprove: ((ticketId: number) => void) | null;
}) {
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginXS}>
      <TicketCell row={row} tags={<StatusTags row={row} />} />
      <Flex justify="space-between" align="center" gap={token.marginSM} wrap>
        <DeadlineCell row={row} now={now} />
        <RowAction row={row} onQuickApprove={onQuickApprove} />
      </Flex>
    </Flex>
  );
}

/** Các cột của bảng đơn; trên điện thoại chỉ một cột thẻ đơn. */
export function useColumns(
  now: number,
  onQuickApprove: ((ticketId: number) => void) | null,
  isPhone: boolean,
): ColumnsType<TicketRow> {
  const { t } = useTranslation('f_ticket');
  if (isPhone) {
    return [
      {
        key: 'card',
        title: t('list.ticket'),
        render: (_value, row) => <PhoneTicketCard row={row} now={now} onQuickApprove={onQuickApprove} />,
      },
    ];
  }
  return [
    {
      key: 'submittedAt',
      title: t('list.ticket'),
      sorter: true,
      render: (_value, row) => <TicketCell row={row} />,
    },
    {
      key: 'priority',
      title: t('list.status'),
      sorter: true,
      width: 170,
      render: (_value, row) => <StatusTags row={row} />,
    },
    {
      key: 'dueDate',
      title: t('list.deadline'),
      sorter: true,
      width: 150,
      render: (_value, row) => <DeadlineCell row={row} now={now} />,
    },
    {
      key: 'actions',
      title: t('list.actions'),
      width: 140,
      render: (_value, row) => <RowAction row={row} onQuickApprove={onQuickApprove} />,
    },
  ];
}
