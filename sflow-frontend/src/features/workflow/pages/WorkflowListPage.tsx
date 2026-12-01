/**
 * Trang Danh sách quy trình: các quy trình của doanh nghiệp kèm số bước, số mẫu đơn đang dùng, trạng thái. Quy trình định
 * nghĩa độc lập với mẫu đơn và dùng lại được cho nhiều mẫu đơn; không có cột phiên bản vì quy trình không đánh phiên bản.
 * Từ đây tạo, sửa, nhân bản, xuất bản, lưu trữ, xoá quy trình và mở sơ đồ. Dữ liệu lấy qua hook ở workflowQueries.ts.
 */
import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Flex, Select, Space, theme, Typography, type MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ColumnToggle } from '@/components/data-table/ColumnToggle';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { DisabledReason } from '@/components/feedback/DisabledReason';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { WORKFLOW_STATUS_TONE } from '@/components/status/statusTones';
import { isMsgCode } from '@/config/messages';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';
import { WORKFLOW_STATUSES, type WorkflowStatus } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';
import { useConfirmDanger } from '@/components/modal/useConfirmDanger';
import { pickAllowed } from '@/components/data-table/filterValues';

import { useDeleteWorkflow, useWorkflowList } from '../api/workflowQueries';
import { useCreateSuggestedWorkflows, type SuggestionResult } from '../api/workflowSuggestions';
import { ArchiveWorkflowModal, type ArchiveTarget } from '../components/ArchiveWorkflowModal';
import { PublishCheckModal } from '../components/PublishCheckModal';
import { MAX_STEPS, type WorkflowRow } from '../types/workflow';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', status: 'list' } as const;
/** Mặc định chỉ xem bản nháp và đang dùng — bản lưu trữ ẩn tới khi người dùng chọn. */
const FILTER_DEFAULTS = { status: ['DRAFT', 'PUBLISHED'] };
const CREATED_BY_COLUMN = 'createdBy';
const CREATED_AT_COLUMN = 'createdAt';
const FILTER_WIDTH = 220;

/** Các hộp đang mở của trang. */
interface OpenDialogs {
  /** Quy trình đang mở hộp xuất bản. */
  publish: WorkflowRow | null;
  /** Quy trình đang mở hộp lưu trữ. */
  archive: ArchiveTarget | null;
}

/** Ô số mẫu đơn: liên kết sang danh sách mẫu đơn đã lọc theo quy trình khi được xem mẫu đơn. */
function FormCountCell({ row }: { row: WorkflowRow }) {
  const { t } = useTranslation('e_workflow');
  const screenPath = useTenantScreenPath();
  const canViewForms = usePermission('FORM_VIEW');
  if (!canViewForms || row.formCount === 0) return <span>{row.formCount}</span>;
  return (
    <TransitionLink to={`${screenPath('SCR-40')}?workflowId=${row.id}`} aria-label={t('list.viewForms', { n: row.formCount, name: row.workflowName })}>
      {row.formCount}
    </TransitionLink>
  );
}

/** Nút Sửa, Sơ đồ và menu thao tác khác trên một dòng — chỉ mục người dùng có quyền và hợp trạng thái. */
function RowActions({ row, onOpen }: { row: WorkflowRow; onOpen: (patch: Partial<OpenDialogs>) => void }) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { modal } = App.useApp();
  const confirmDanger = useConfirmDanger();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  const canPublish = usePermission('WORKFLOW_PUBLISH');
  const deleteWorkflow = useDeleteWorkflow();

  /** Xoá bị từ chối vì còn mẫu đơn tham chiếu — hiện câu kèm danh sách mẫu đơn. */
  const showDeleteError = (error: unknown) => {
    if (!isAppError(error)) return;
    modal.error({
      title: t('list.deleteBlockedTitle'),
      content: <MessageText code={isMsgCode(error.code) ? error.code : 'MSG-89'} params={error.params} />,
      okText: t('common:action.understood'),
    });
  };

  const confirmDelete = () =>
    confirmDanger({
      title: t('list.deleteTitle', { name: row.workflowName }),
      content: t('list.deleteBody'),
      onOk: () =>
        deleteWorkflow
          .mutateAsync(row.id)
          .then(() => notify.showDeleted(t('list.deletedName', { name: row.workflowName })))
          .catch(showDeleteError),
    });

  const items: MenuProps['items'] = [];
  if (canEdit) {
    items.push({ key: 'clone', label: t('list.clone'), onClick: () => navigate(`${screenPath('SCR-46')}?copyFrom=${row.id}`) });
  }
  if (canPublish && row.status === 'DRAFT') {
    items.push({ key: 'publish', label: t('list.publish'), onClick: () => onOpen({ publish: row }) });
  }
  if (canEdit && row.status === 'PUBLISHED') {
    items.push({ key: 'archive', label: t('list.archive'), onClick: () => onOpen({ archive: { id: row.id, workflowName: row.workflowName } }) });
  }
  // Bản nháp đã có mẫu đơn gán thì không xoá được — vẫn hiện mục, khoá kèm lý do thay vì để mục biến mất không lời giải thích
  if (canEdit && row.status === 'DRAFT') {
    const deleteBlocked = row.formCount > 0;
    const deleteLabel = t('common:action.delete');
    items.push({
      key: 'delete',
      label: deleteBlocked ? <DisabledReason reason={t('list.deleteBlockedReason', { n: row.formCount })}>{deleteLabel}</DisabledReason> : deleteLabel,
      danger: !deleteBlocked,
      disabled: deleteBlocked,
      onClick: confirmDelete,
    });
  }

  const diagramButton = (
    <Button size="small" disabled={row.stepCount === 0} onClick={() => navigate(screenPath('SCR-49', { workflowId: row.id }))}>
      {t('list.diagram')}
    </Button>
  );

  return (
    <Space size="small">
      <Button size="small" onClick={() => navigate(screenPath('SCR-46', { workflowId: row.id }))}>
        {canEdit ? t('common:action.edit') : t('list.view')}
      </Button>
      {row.stepCount === 0 ? <DisabledReason reason={t('list.diagramDisabled')}>{diagramButton}</DisabledReason> : diagramButton}
      {items.length > 0 ? (
        <Dropdown menu={{ items }} trigger={['click']}>
          <Button size="small" icon={<MoreOutlined />} aria-label={t('list.more', { name: row.workflowName })} loading={deleteWorkflow.isPending} />
        </Dropdown>
      ) : null}
    </Space>
  );
}

/** Các cột của bảng quy trình. */
function useColumns(visibleOptional: string[], onOpen: (patch: Partial<OpenDialogs>) => void): ColumnsType<WorkflowRow> {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const columns: ColumnsType<WorkflowRow> = [
    {
      key: 'workflowCode',
      title: t('list.code'),
      dataIndex: 'workflowCode',
      sorter: true,
      render: (value: string) => <span style={{ fontFamily: token.fontFamilyCode }}>{value}</span>,
    },
    {
      key: 'workflowName',
      title: t('list.name'),
      render: (_value, row) => (
        <Flex vertical>
          <TransitionLink to={screenPath('SCR-46', { workflowId: row.id })}>{row.workflowName}</TransitionLink>
          {row.description ? (
            <Typography.Text type="secondary" ellipsis style={{ maxWidth: 420, fontSize: token.fontSizeSM }}>
              {row.description}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    {
      key: 'stepCount',
      title: t('list.steps'),
      align: 'right',
      render: (_value, row) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{t('list.stepCount', { n: row.stepCount, max: MAX_STEPS })}</span>,
    },
    { key: 'formCount', title: t('list.forms'), align: 'right', render: (_value, row) => <FormCountCell row={row} /> },
    {
      key: 'status',
      title: t('list.status'),
      render: (_value, row) => <StatusTag tone={WORKFLOW_STATUS_TONE[row.status]}>{t(`status.${row.status}`)}</StatusTag>,
    },
  ];
  if (visibleOptional.includes(CREATED_BY_COLUMN)) {
    columns.push({ key: CREATED_BY_COLUMN, title: t('list.createdBy'), render: (_value, row) => row.createdBy?.name ?? '—' });
  }
  if (visibleOptional.includes(CREATED_AT_COLUMN)) {
    columns.push({ key: CREATED_AT_COLUMN, title: t('list.createdAt'), dataIndex: 'createdAt', sorter: true, render: (value: string) => formatDateTime(value) });
  }
  columns.push({ key: 'actions', title: t('list.actions'), render: (_value, row) => <RowActions row={row} onOpen={onOpen} /> });
  return columns;
}

/** Trạng thái rỗng khi doanh nghiệp chưa có quy trình nào: lời giới thiệu, nút tạo và nút dùng quy trình gợi ý. */
function NoWorkflows({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation('e_workflow');
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const createSuggested = useCreateSuggestedWorkflows(t);

  /** Báo số quy trình đã tạo và những bước phải bỏ qua. */
  const showResult = (result: SuggestionResult) => {
    const skipped = [...result.skippedWorkflows.map((name) => t('suggestions.skippedWorkflow', { name })), ...result.skippedSteps];
    modal.info({
      title: t('suggestions.done', { n: result.created }),
      content:
        skipped.length > 0 ? (
          <Flex vertical>
            <Typography.Text>{t('suggestions.skippedIntro')}</Typography.Text>
            <ul data-testid="suggestion-skipped">
              {skipped.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </Flex>
        ) : (
          t('suggestions.reviewHint')
        ),
    });
  };

  /**
   * Tạo quy trình gợi ý rồi báo kết quả. Chờ lời hứa của `mutateAsync` chứ không gắn `onSuccess` vào `mutate`: tạo xong thì danh
   * sách nạp lại có dữ liệu nên phần trống này bị gỡ, và lời gọi lại gắn qua `mutate` của thành phần đã gỡ không bao giờ chạy —
   * hộp báo kết quả sẽ không hiện.
   */
  const createSuggestions = () =>
    createSuggested
      .mutateAsync()
      .then(showResult)
      // Lỗi đã được bộ xử lý chung báo — chỉ chặn để không thành lỗi chưa bắt
      .catch(() => undefined);

  return (
    <EmptyState
      description={t('list.emptyIntro')}
      action={
        canEdit ? (
          <Space>
            <Button type="primary" onClick={() => navigate(screenPath('SCR-46'))}>
              {t('list.add')}
            </Button>
            <Button loading={createSuggested.isPending} onClick={createSuggestions}>
              {t('list.useSuggestions')}
            </Button>
          </Space>
        ) : null
      }
    />
  );
}

/** Trang danh sách quy trình của doanh nghiệp. */
export function WorkflowListPage() {
  const { t } = useTranslation(['e_workflow', 'common']);
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  const params = useTableParams(FILTERS, { defaults: FILTER_DEFAULTS });
  const [sort, setSort] = useState<string | undefined>();
  const [visibleOptional, setVisibleOptional] = useState<string[]>([]);
  const [dialogs, setDialogs] = useState<OpenDialogs>({ publish: null, archive: null });
  const statuses = pickAllowed(params.filters.status, WORKFLOW_STATUSES);
  const workflows = useWorkflowList({ page: params.page, size: params.size, q: params.filters.q, status: statuses, sort: sort ? [sort] : undefined });
  // Bộ lọc mặc định ẩn quy trình đã lưu trữ — đếm riêng để nhắc người dùng chúng vẫn còn
  const hidesArchived = !statuses.includes('ARCHIVED');
  const archived = useWorkflowList({ page: 0, size: 1, q: params.filters.q, status: ['ARCHIVED'] }, hidesArchived);
  const hiddenArchivedCount = hidesArchived ? (archived.data?.meta.totalElements ?? 0) : 0;
  const openDialog = (patch: Partial<OpenDialogs>) => setDialogs((current) => ({ ...current, ...patch }));
  const columns = useColumns(visibleOptional, openDialog);
  const hasNoWorkflows = !params.isFiltered && workflows.data?.meta.totalElements === 0;

  const chips: FilterChip[] = [];
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }
  if (params.isSet('status')) {
    const label = statuses.map((status) => t(`status.${status}`)).join(', ');
    chips.push({ key: 'status', label, onRemove: () => params.setFilters({ status: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-45')}
        description={t('list.description')}
        extra={
          canEdit ? (
            <Button type="primary" onClick={() => navigate(screenPath('SCR-46'))}>
              {t('list.add')}
            </Button>
          ) : null
        }
      />
      <SectionCard>
        {hasNoWorkflows ? (
          <NoWorkflows canEdit={canEdit} />
        ) : (
          <>
            <FilterBar chips={chips} onClearAll={params.clearFilters}>
              <SearchInput
                value={params.filters.q ?? ''}
                onSearch={(q) => params.setFilters({ q: q || undefined })}
                placeholder={t('list.searchPlaceholder')}
                ariaLabel={t('list.searchPlaceholder')}
              />
              <Select<WorkflowStatus[]>
                mode="multiple"
                optionFilterProp="label"
                aria-label={t('list.statusFilter')}
                placeholder={t('list.statusFilter')}
                value={statuses}
                onChange={(values) => params.setFilters({ status: values })}
                options={WORKFLOW_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) }))}
                style={{ minWidth: FILTER_WIDTH }}
                maxTagCount="responsive"
              />
              <ColumnToggle
                columns={[
                  { key: CREATED_BY_COLUMN, label: t('list.createdBy') },
                  { key: CREATED_AT_COLUMN, label: t('list.createdAt') },
                ]}
                visible={visibleOptional}
                onChange={setVisibleOptional}
              />
            </FilterBar>
            <ServerTable<WorkflowRow>
              rowKey="id"
              size="middle"
              columns={columns}
              page={workflows.data}
              loading={workflows.isFetching}
              error={workflows.error}
              onRetry={() => void workflows.refetch()}
              onPageChange={params.setPage}
              onSortChange={setSort}
              emptyText={t('list.empty')}
              isFiltered={params.isFiltered}
              onClearFilters={params.clearFilters}
            />
            {hiddenArchivedCount > 0 ? (
              <Typography.Text type="secondary" data-testid="hidden-archived">
                {t('list.hiddenArchived', { n: hiddenArchivedCount })}{' '}
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => params.setFilters({ status: [...statuses, 'ARCHIVED'] })}>
                  {t('list.showArchived')}
                </Button>
              </Typography.Text>
            ) : null}
          </>
        )}
      </SectionCard>
      <PublishCheckModal
        workflowId={dialogs.publish?.id ?? null}
        workflowName={dialogs.publish?.workflowName ?? ''}
        onClose={() => openDialog({ publish: null })}
      />
      <ArchiveWorkflowModal target={dialogs.archive} onClose={() => openDialog({ archive: null })} />
    </PageContainer>
  );
}
