/**
 * Trang Đề nghị chờ tôi quyết định: gom hai loại đề nghị cần một người quyết — xin chuyển việc (người trong đơn vị mình
 * phụ trách xin) và đề nghị huỷ đơn (người gửi đơn mình đang giữ xin). Hai tab Chờ quyết định · Đã quyết định kèm số; mỗi
 * đề nghị một thẻ có lý do đầy đủ và hai nút Chấp thuận · Từ chối. Chỉ gọi danh sách của loại người xem có quyền quyết;
 * hai danh sách ghép lại ở trình duyệt, chờ lâu nhất lên đầu. Dữ liệu lấy qua hook ở requestQueries.ts.
 */
import { CheckCircleFilled, StopOutlined, SwapOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Pagination, Skeleton, Space, Tabs, Typography, theme } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/feedback/EmptyState';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { REQUEST_STATUS_TONE } from '@/components/status/statusTones';
import { UserAvatar } from '@/components/user/UserAvatar';
import { usePermission } from '@/hooks/usePermission';
import { useViewport } from '@/hooks/useViewport';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDateTime, formatRelativeTime } from '@/utils/format/dateTime';

import { useCancelRequests, useTransferRequests } from '../api/requestQueries';
import { ApproveRequestModal, RejectRequestModal, type RequestTarget } from '../components/RequestDecisionModals';
import type { RequestTab } from '../types/request';

/** Số đề nghị tối đa mỗi loại tải về để ghép — đề nghị chờ một người thường ít. */
const FETCH_SIZE = 100;
/** Số thẻ mỗi trang. */
const PAGE_SIZE = 20;
/** Số ngày từ đó lúc gửi hiện ngày giờ thay vì "… trước". */
const RELATIVE_DAYS = 7;
const DAY_MS = 86_400_000;
const AVATAR_SIZE = 20;

/** Lúc gửi: dạng tương đối dưới 7 ngày, ngày giờ khi cũ hơn. */
function useSentText() {
  const language = useSessionStore((state) => state.language);
  return (iso: string) => (Date.now() - Date.parse(iso) < RELATIVE_DAYS * DAY_MS ? formatRelativeTime(iso, language) : formatDateTime(iso));
}

/** Props của `RequestCard`. */
interface RequestCardProps {
  /** Đề nghị: loại và dòng. */
  target: RequestTarget;
  /** Tab đang xem — tab đã quyết hiện kết quả, không hiện nút. */
  tab: RequestTab;
  /** Mở popup chấp thuận. */
  onApprove: () => void;
  /** Mở popup từ chối. */
  onReject: () => void;
}

/** Thẻ một đề nghị. */
function RequestCard({ target, tab, onApprove, onReject }: RequestCardProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const sentText = useSentText();
  const { row } = target;
  const isTransfer = target.kind === 'transfer';
  const ticketLink = (
    <TransitionLink to={screenPath('SCR-54', { ticketId: row.ticket.id })} style={{ fontFamily: token.fontFamilyCode }}>
      {row.ticket.ticketCode}
    </TransitionLink>
  );
  return (
    <Card size="small" data-testid="request-card" data-kind={target.kind}>
      <Flex vertical gap={token.marginXS}>
        <Flex justify="space-between" align="center" wrap gap={token.marginXS}>
          <Space>
            {isTransfer ? <SwapOutlined /> : <StopOutlined />}
            <Typography.Text strong>{t(isTransfer ? 'requests.kindTransfer' : 'requests.kindCancel')}</Typography.Text>
            {tab === 'DECIDED' ? <StatusTag tone={REQUEST_STATUS_TONE[row.status]}>{t(`requests.status.${row.status}`)}</StatusTag> : null}
          </Space>
          <Typography.Text type="secondary">{t('requests.sent', { time: sentText(row.createdAt) })}</Typography.Text>
        </Flex>
        <Space size={4} wrap>
          <UserAvatar fullName={row.requester.fullName} avatarUrl={row.requester.avatarUrl} size={AVATAR_SIZE} />
          <Typography.Text>{t(isTransfer ? 'requests.transferLine' : 'requests.cancelLine', { name: row.requester.fullName })}</Typography.Text>
          {ticketLink}
          <Typography.Text type="secondary">· {row.ticket.formName}</Typography.Text>
        </Space>
        {target.kind === 'transfer' ? (
          <>
            <Typography.Text type="secondary">{t('requests.step', { k: target.row.step.stepNo, name: target.row.step.stepName })}</Typography.Text>
            <Typography.Text type="secondary">
              {target.row.proposedUser
                ? t('requests.proposed', { name: target.row.proposedUser.fullName, n: target.row.proposedUser.openStepCount })
                : t('requests.proposedNone')}
            </Typography.Text>
          </>
        ) : (
          <Typography.Text type="secondary">{t('requests.cancelProgress', { n: target.row.processedSteps, k: target.row.holderStepNo ?? '' })}</Typography.Text>
        )}
        <Typography.Text italic data-testid="request-reason">
          💬 “{row.reason}”
        </Typography.Text>
        {tab === 'DECIDED' && row.decidedBy ? (
          <Typography.Text type="secondary">
            {t('requests.decidedBy', { name: row.decidedBy.fullName, time: row.decidedAt ? formatDateTime(row.decidedAt) : '' })}
            {row.decisionNote ? ` — “${row.decisionNote}”` : ''}
          </Typography.Text>
        ) : null}
        {tab === 'PENDING' ? (
          <Flex justify="flex-end" gap={token.marginSM}>
            <Button type="primary" onClick={onApprove}>
              {t('requests.approve')}
            </Button>
            <Button danger onClick={onReject}>
              {t('requests.reject')}
            </Button>
          </Flex>
        ) : null}
      </Flex>
    </Card>
  );
}

/**
 * Hai danh sách đề nghị của một tab đã ghép và sắp: tab chờ theo lúc gửi tăng dần (chờ lâu nhất lên đầu), tab đã quyết
 * giảm dần. Chỉ tải loại người xem có quyền quyết.
 */
function useMergedRequests(tab: RequestTab) {
  const canTransfer = usePermission('TICKET_REASSIGN');
  const canCancel = usePermission('TICKET_CANCEL');
  const query = { status: tab, page: 0, size: FETCH_SIZE };
  const transfers = useTransferRequests(query, canTransfer);
  const cancels = useCancelRequests(query, canCancel);
  const items: RequestTarget[] = [
    ...(transfers.data?.items ?? []).map((row): RequestTarget => ({ kind: 'transfer', row })),
    ...(cancels.data?.items ?? []).map((row): RequestTarget => ({ kind: 'cancel', row })),
  ];
  items.sort((a, b) => a.row.createdAt.localeCompare(b.row.createdAt));
  if (tab === 'DECIDED') items.reverse();
  const total = (transfers.data?.meta.totalElements ?? 0) + (cancels.data?.meta.totalElements ?? 0);
  return {
    items,
    total,
    isLoading: (canTransfer && transfers.isLoading) || (canCancel && cancels.isLoading),
    error: transfers.error ?? cancels.error,
    refetch: () => {
      void transfers.refetch();
      void cancels.refetch();
    },
  };
}

/** Trang đề nghị chờ người xem quyết định. */
export function PendingRequestsPage() {
  const { t } = useTranslation('f_ticket');
  const { isPhone } = useViewport();
  const { token } = theme.useToken();
  const [tab, setTab] = useState<RequestTab>('PENDING');
  const [page, setPage] = useState(1);
  const [approving, setApproving] = useState<RequestTarget | null>(null);
  const [rejecting, setRejecting] = useState<RequestTarget | null>(null);
  const merged = useMergedRequests(tab);
  const pendingCount = useMergedRequests('PENDING').total;
  const visible = merged.items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const emptyText =
    tab === 'PENDING' ? (
      <Space>
        <CheckCircleFilled style={{ color: token.colorSuccess }} />
        {t('requests.emptyPending')}
      </Space>
    ) : (
      t('requests.emptyDecided')
    );

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-56')} />
      <SectionCard>
        <Tabs
          activeKey={tab}
          onChange={(key) => {
            setTab(key === 'DECIDED' ? 'DECIDED' : 'PENDING');
            setPage(1);
          }}
          items={[
            { key: 'PENDING', label: `${t('requests.tabPending')} (${pendingCount})` },
            { key: 'DECIDED', label: t('requests.tabDecided') },
          ]}
        />
        <QueryStateView isLoading={false} error={merged.error} onRetry={merged.refetch}>
          {merged.isLoading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : (
            <Flex vertical gap={token.marginSM} data-testid="request-list">
              {visible.length === 0 ? <EmptyState description={<span data-testid="request-empty">{emptyText}</span>} /> : null}
              {/* Đề nghị vừa quyết xong mờ đi, các thẻ còn lại trượt lên thay chỗ */}
              <AnimatedList
                items={visible}
                getKey={(target) => `${target.kind}-${target.row.id}`}
                style={{ display: 'flex', flexDirection: 'column', gap: token.marginSM }}
                renderItem={(target) => (
                  <RequestCard target={target} tab={tab} onApprove={() => setApproving(target)} onReject={() => setRejecting(target)} />
                )}
              />
              {merged.items.length > PAGE_SIZE ? (
                <Pagination align="end" current={page} pageSize={PAGE_SIZE} total={merged.items.length} onChange={setPage} showSizeChanger={false} simple={isPhone} />
              ) : null}
            </Flex>
          )}
        </QueryStateView>
      </SectionCard>
      <ApproveRequestModal target={approving} onClose={() => setApproving(null)} />
      <RejectRequestModal target={rejecting} onClose={() => setRejecting(null)} />
    </PageContainer>
  );
}
