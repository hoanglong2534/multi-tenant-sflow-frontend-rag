/**
 * Trang Chi tiết đơn và dòng thời gian: đầu trang (mã đơn, trạng thái, mẫu đơn đúng phiên bản, người gửi, vòng nộp), khối
 * tình trạng và hành động cùng các popup xử lý (duyệt, từ chối, hiệu chỉnh, chuyển tiếp, ghi đè, xin chuyển việc, thu hồi,
 * đề nghị huỷ), ba tab Nội dung đơn · Tiến độ xử lý · Tệp đính kèm. Đơn nháp mở thẳng trang soạn; đơn không tồn tại hoặc
 * ngoài phạm vi xem mở trang "không tìm thấy" (do bộ xử lý lỗi chung). Trên điện thoại các nút xử lý nằm ở thanh dính đáy
 * màn, khối tài liệu liên quan xuống cuối trang. Dữ liệu lấy qua hook ở ticketQueries.ts.
 */
import { Flex, Skeleton, Space, Tabs, Typography, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { QueryStateView } from '@/components/feedback/QueryStateView';
import { WithRelatedDocuments } from '@/components/knowledge/RelatedDocumentsPanel';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { UserAvatar } from '@/components/user/UserAvatar';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { goToStatusPage } from '@/lib/api/errorHandler';
import { formatDateTime } from '@/utils/format/dateTime';

import { useTicket, useTicketTimeline } from '../api/ticketQueries';
import { ForwardStepModal, ReassignStepModal, TransferRequestModal } from '../components/StepAssignModals';
import { ApproveStepModal, RejectTicketModal, RevisionRequestModal } from '../components/StepDecisionModals';
import { PhoneTicketActionBar, TicketActionPanel, useTicketActions, type TicketModal } from '../components/TicketActionPanel';
import { TicketAttachmentsView, TicketFieldsView } from '../components/TicketContent';
import { CancelRequestModal, RecallTicketModal } from '../components/TicketRequestModals';
import { PriorityTag, TicketStatusTag } from '../components/TicketTags';
import { TicketTimeline } from '../components/TicketTimeline';
import type { TicketDetail } from '../types/ticket';

/** Đọc khoá đơn trên địa chỉ; sai dạng → `null`. */
function parseId(raw: string | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Dòng phụ đầu trang: mẫu đơn đúng phiên bản, người gửi, đơn vị, lúc gửi, vòng nộp, số lần hiệu chỉnh. */
function TicketSubtitle({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  return (
    <Space size={token.marginXS} wrap data-testid="ticket-subtitle">
      <Typography.Text>{t('detail.formVersion', { name: ticket.form.formName, version: ticket.form.version })}</Typography.Text>
      <Typography.Text type="secondary">·</Typography.Text>
      <UserAvatar fullName={ticket.creator.fullName} avatarUrl={ticket.creator.avatarUrl} size={20} />
      <Typography.Text>{ticket.creator.fullName}</Typography.Text>
      {ticket.creator.departmentName ? <Typography.Text type="secondary">· {ticket.creator.departmentName}</Typography.Text> : null}
      {ticket.submittedAt ? <Typography.Text type="secondary">· {t('detail.sentAt', { time: formatDateTime(ticket.submittedAt) })}</Typography.Text> : null}
      {ticket.submissionRound > 1 ? <Typography.Text type="secondary">· {t('detail.round', { n: ticket.submissionRound })}</Typography.Text> : null}
      {ticket.revisionCount > 0 ? <Typography.Text type="secondary">· {t('detail.revisions', { n: ticket.revisionCount })}</Typography.Text> : null}
    </Space>
  );
}

/** Nội dung trang khi đã tải xong đơn. */
function TicketView({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const now = useMemo(() => Date.now(), []);
  const [round, setRound] = useState<number | null>(null);
  const [openModal, setOpenModal] = useState<TicketModal>(null);
  const actions = useTicketActions(ticket, setOpenModal);
  const { isPhone } = useViewport();
  const allEntries = useTicketTimeline(ticket.id, null);
  const roundEntries = useTicketTimeline(ticket.id, round);
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const holderName = current?.assignee?.fullName ?? '';
  const processedSteps = ticket.steps.filter((step) => step.status === 'DONE').length;
  const closeModal = () => setOpenModal(null);
  const isOverdue = ticket.status === 'PENDING' && current?.dueDate !== null && current?.dueDate !== undefined && Date.parse(current.dueDate) < now;

  const tabs = [
    { key: 'content', label: t('detail.tabs.content'), children: <TicketFieldsView ticket={ticket} /> },
    {
      key: 'timeline',
      label: t('detail.tabs.timeline'),
      children: <TicketTimeline ticket={ticket} entries={roundEntries.data ?? []} round={round} onRoundChange={setRound} now={now} />,
    },
    { key: 'attachments', label: t('detail.tabs.attachments', { n: ticket.attachments.length }), children: <TicketAttachmentsView ticket={ticket} /> },
  ];

  const actionCard = (
    <SectionCard>
      <TicketActionPanel ticket={ticket} entries={allEntries.data ?? []} now={now} actions={actions} showActions={!isPhone} />
    </SectionCard>
  );
  const tabsCard = (
    <SectionCard>
      <Tabs items={tabs} />
    </SectionCard>
  );

  return (
    <>
      <PageHeader
        title={
          <Space wrap>
            <span style={{ fontFamily: token.fontFamilyCode }} data-testid="ticket-code" data-shared-target="">
              {ticket.ticketCode ?? t('list.draftCode')}
            </span>
            <TicketStatusTag status={ticket.status} />
            <PriorityTag priority={ticket.priority} />
            {isOverdue ? <StatusTag tone="error">{t('detail.overdue')}</StatusTag> : null}
          </Space>
        }
        description={<TicketSubtitle ticket={ticket} />}
      />
      {isPhone ? (
        // Điện thoại: tài liệu liên quan xuống cuối trang; thanh nút neo đáy màn, khoảng chừa của nó nằm sau nội dung
        <Flex vertical gap={token.margin}>
          <WithRelatedDocuments target={{ ticketId: ticket.id }}>
            {actionCard}
            {tabsCard}
          </WithRelatedDocuments>
          <PhoneTicketActionBar actions={actions} />
        </Flex>
      ) : (
        <Flex vertical gap={token.margin}>
          <WithRelatedDocuments target={{ ticketId: ticket.id }}>{actionCard}</WithRelatedDocuments>
          {tabsCard}
        </Flex>
      )}
      <ApproveStepModal ticket={ticket} open={openModal === 'approve'} onClose={closeModal} />
      <RejectTicketModal
        ticket={ticket}
        open={openModal === 'reject'}
        onClose={closeModal}
        onSwitchToRevision={ticket.allowedActions.includes('REQUEST_REVISION') ? () => setOpenModal('revision') : null}
      />
      <RevisionRequestModal ticket={ticket} open={openModal === 'revision'} onClose={closeModal} />
      <ForwardStepModal ticket={ticket} open={openModal === 'forward'} onClose={closeModal} />
      <ReassignStepModal ticket={ticket} open={openModal === 'reassign'} onClose={closeModal} />
      <TransferRequestModal ticket={ticket} open={openModal === 'transfer'} onClose={closeModal} />
      <RecallTicketModal ticket={ticket} open={openModal === 'recall'} holderName={holderName} onClose={closeModal} onSwitch={() => setOpenModal('cancel')} />
      <CancelRequestModal
        ticket={ticket}
        open={openModal === 'cancel'}
        holderName={holderName}
        processedSteps={processedSteps}
        onClose={closeModal}
        onSwitch={() => setOpenModal('recall')}
      />
    </>
  );
}

/** Trang chi tiết một đơn. */
export function TicketDetailPage() {
  const params = useParams<{ ticketId: string }>();
  const ticketId = parseId(params.ticketId);
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const ticketQuery = useTicket(ticketId);
  const ticket = ticketQuery.data;

  // Đơn nháp chưa có gì để theo dõi — mở thẳng trang soạn; khoá đơn sai dạng coi như đơn không tồn tại
  useEffect(() => {
    if (ticketId === null) goToStatusPage('not-found');
    else if (ticket?.status === 'DRAFT') navigate(screenPath('SCR-52', { ticketId: ticket.id }), { replace: true });
  }, [ticketId, ticket, navigate, screenPath]);

  return (
    <PageContainer>
      <QueryStateView isLoading={false} error={ticketQuery.error} onRetry={() => void ticketQuery.refetch()}>
        {ticket && ticket.status !== 'DRAFT' ? <TicketView key={ticket.id} ticket={ticket} /> : <Skeleton active />}
      </QueryStateView>
    </PageContainer>
  );
}
