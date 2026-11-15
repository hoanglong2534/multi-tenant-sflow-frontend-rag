/**
 * Trang Hàng đợi việc chung: các việc chưa có người nhận mà người xem thuộc nhóm ứng viên của bước (nhóm tính lại mỗi lần
 * mở, không lưu). Thứ tự cố định — quá hạn lên đầu, rồi hạn gần nhất, rồi ưu tiên — không cho đổi để ai cũng nhận việc
 * theo đúng thứ tự. Lọc theo bộ phận, loại đơn, chỉ việc sắp quá hạn. Nhận việc thì việc thuộc về mình và mở trang chi tiết
 * đơn; người khác vừa nhận trước thì báo tên người đó và bỏ việc khỏi danh sách. Trên điện thoại ô lọc giãn hết bề ngang.
 * Dữ liệu lấy qua hook ở ticketQueries.ts.
 */
import { CheckCircleFilled, CheckOutlined, ClockCircleOutlined, ExclamationCircleFilled } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Flex, Pagination, Select, Skeleton, Space, Typography, theme } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/feedback/EmptyState';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { formatDateTime } from '@/utils/format/dateTime';

import { useClaimStep, useQueue } from '../api/ticketQueries';
import { DeadlineTag, PriorityTag } from '../components/TicketTags';
import type { QueueRow } from '../types/ticket';
import { refreshOnConflict } from '../utils/conflict';

const FILTER_WIDTH = 220;

/** Props của `QueueCard`. */
interface QueueCardProps {
  /** Việc. */
  row: QueueRow;
  /** Mốc so sánh để tính hạn còn lại, mili giây. */
  now: number;
  /** Đang gửi yêu cầu nhận chính việc này. */
  claiming: boolean;
  /** Bấm nhận việc. */
  onClaim: () => void;
}

/** Thẻ một việc trong hàng đợi. */
function QueueCard({ row, now, claiming, onClaim }: QueueCardProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  let signal = null;
  if (row.overdue === 'OVERDUE') signal = <ExclamationCircleFilled aria-label={t('list.overdueIcon')} style={{ color: token.colorError }} />;
  else if (row.overdue === 'NEAR') signal = <ClockCircleOutlined aria-label={t('list.nearIcon')} style={{ color: token.colorWarning }} />;
  return (
    <Card size="small" data-testid="queue-card">
      <Flex vertical gap={token.marginXXS}>
        <Flex justify="space-between" align="center" wrap gap={token.marginXS}>
          <Space size={token.marginXS}>
            {signal}
            <TransitionLink to={screenPath('SCR-54', { ticketId: row.ticketId })} style={{ fontFamily: token.fontFamilyCode }}>
              {row.ticketCode}
            </TransitionLink>
            <PriorityTag priority={row.priority} />
          </Space>
          <Space size={token.marginXS}>
            {row.dueDate ? <DeadlineTag dueDate={row.dueDate} isNear={row.overdue === 'NEAR'} now={now} /> : null}
            {row.department ? <Typography.Text type="secondary">{row.department.name}</Typography.Text> : null}
          </Space>
        </Flex>
        <Typography.Text type="secondary">
          {row.formName} · {row.creator?.fullName ?? '—'} · {t('queue.entered', { time: formatDateTime(row.enteredAt) })}
        </Typography.Text>
        <Typography.Text>{t('queue.step', { name: row.stepName })}</Typography.Text>
        {row.summary ? (
          <Typography.Text italic ellipsis>
            “{row.summary}”
          </Typography.Text>
        ) : null}
        <Flex justify="space-between" align="center">
          <Typography.Text type="secondary">{t('queue.candidates', { n: row.candidateCount })}</Typography.Text>
          <Button type="primary" icon={<CheckOutlined />} loading={claiming} onClick={onClaim} data-testid="queue-claim">
            {t('queue.claim')}
          </Button>
        </Flex>
      </Flex>
    </Card>
  );
}

/** Trang hàng đợi việc chung. */
export function SharedQueuePage() {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const now = useMemo(() => Date.now(), []);
  const { isPhone } = useViewport();
  const [page, setPage] = useState(1);
  const [departmentId, setDepartmentId] = useState<number[]>([]);
  const [formId, setFormId] = useState<number[]>([]);
  const [nearDueOnly, setNearDueOnly] = useState(false);
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const queue = useQueue({ page: page - 1, size: DEFAULT_PAGE_SIZE, departmentId, formId, nearDueOnly });
  const claim = useClaimStep();
  const filters = queue.data?.filters;
  const isFiltered = departmentId.length > 0 || formId.length > 0 || nearDueOnly;
  const total = queue.data?.meta.totalElements ?? 0;

  const clearFilters = () => {
    setDepartmentId([]);
    setFormId([]);
    setNearDueOnly(false);
    setPage(1);
  };
  const onClaim = (row: QueueRow) => {
    setClaimingId(row.ticketId);
    claim.mutate(
      { id: row.ticketId, version: row.version },
      {
        onSuccess: () => navigate(screenPath('SCR-54', { ticketId: row.ticketId })),
        onError: refreshOnConflict,
        onSettled: () => setClaimingId(null),
      },
    );
  };

  let empty = null;
  if (filters && !filters.isQueueMember) empty = t('queue.notMember');
  else if (isFiltered) empty = t('queue.emptyFiltered');
  else
    empty = (
      <Space>
        <CheckCircleFilled style={{ color: token.colorSuccess }} />
        {t('queue.empty')}
      </Space>
    );

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-58')}
        extra={
          // Chỉ hiện số khi đã tải xong — đang tải mà hiện "0 việc" dễ hiểu nhầm là hàng đợi trống
          queue.data ? (
            <Typography.Text type="secondary" data-testid="queue-total">
              {t('queue.total', { n: total })}
            </Typography.Text>
          ) : null
        }
      />
      <Flex vertical gap={token.margin}>
        <Alert type="info" showIcon message={t('queue.intro')} />
        <SectionCard>
          <Flex gap={token.marginSM} wrap align="center" style={{ marginBottom: token.margin }}>
            <Select<number[]>
              mode="multiple"
              allowClear
              aria-label={t('queue.departmentFilter')}
              placeholder={t('queue.departmentFilter')}
              value={departmentId}
              onChange={(values) => {
                setDepartmentId(values);
                setPage(1);
              }}
              options={(filters?.departments ?? []).map((department) => ({ value: department.id, label: department.name }))}
              optionFilterProp="label"
              style={{ minWidth: FILTER_WIDTH, width: isPhone ? '100%' : undefined }}
            />
            <Select<number[]>
              mode="multiple"
              allowClear
              aria-label={t('queue.formFilter')}
              placeholder={t('queue.formFilter')}
              value={formId}
              onChange={(values) => {
                setFormId(values);
                setPage(1);
              }}
              options={(filters?.forms ?? []).map((form) => ({ value: form.id, label: form.formName }))}
              optionFilterProp="label"
              style={{ minWidth: FILTER_WIDTH, width: isPhone ? '100%' : undefined }}
            />
            <Checkbox
              checked={nearDueOnly}
              onChange={(event) => {
                setNearDueOnly(event.target.checked);
                setPage(1);
              }}
            >
              {t('queue.nearDueOnly')}
            </Checkbox>
          </Flex>
          <FormErrorAlert error={claim.error} />
          <QueryStateView isLoading={false} error={queue.error} onRetry={() => void queue.refetch()}>
            {queue.isLoading ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <Flex vertical gap={token.marginSM} data-testid="queue-list">
                {queue.data?.items.length === 0 ? (
                  <EmptyState
                    description={<span data-testid="queue-empty">{empty}</span>}
                    action={isFiltered ? <Button onClick={clearFilters}>{t('picker.clearFilters')}</Button> : undefined}
                  />
                ) : null}
                {/* Việc vừa có người nhận mờ đi, các thẻ còn lại trượt lên thay chỗ */}
                <AnimatedList
                  items={queue.data?.items ?? []}
                  getKey={(row) => row.ticketId}
                  style={{ display: 'flex', flexDirection: 'column', gap: token.marginSM }}
                  renderItem={(row) => <QueueCard row={row} now={now} claiming={claimingId === row.ticketId} onClaim={() => onClaim(row)} />}
                />
                {total > DEFAULT_PAGE_SIZE ? <Pagination align="end" current={page} pageSize={DEFAULT_PAGE_SIZE} total={total} onChange={setPage} showSizeChanger={false} simple={isPhone} /> : null}
              </Flex>
            )}
          </QueryStateView>
        </SectionCard>
      </Flex>
    </PageContainer>
  );
}
