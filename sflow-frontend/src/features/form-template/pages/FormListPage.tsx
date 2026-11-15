/**
 * Trang Danh sách mẫu đơn: mỗi mã mẫu đơn một dòng (phiên bản mới nhất) kèm lĩnh vực, quy trình áp dụng, phiên bản, số
 * trường, trạng thái, và số mẫu đơn đang dùng so với hạn mức gói ở đầu trang. Từ đây tạo, sửa, dựng bố cục, nhân bản, xuất
 * bản, thu hồi, xoá bản nháp và xem lịch sử phiên bản. Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { EditOutlined, LayoutOutlined, MoreOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, App, Button, Dropdown, Flex, Segmented, Select, Space, Tag, theme, Tooltip, Typography, type MenuProps } from 'antd';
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
import { CategoryIcon } from '@/components/form-category/CategoryIcon';
import { ReasonModal } from '@/components/modal/ReasonModal';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { FORM_STATUS_TONE } from '@/components/status/statusTones';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { FORM_STATUSES, FORM_TYPES, type FormStatus, type FormType } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';

import { useArchiveForm, useDeleteForm, useFormCategories, useFormList } from '../api/formQueries';
import { useCreateSuggestedForms } from '../api/formSuggestions';
import { DuplicateFormModal } from '../components/DuplicateFormModal';
import { PublishFormModal } from '../components/PublishFormModal';
import type { FormQuota, FormRow } from '../types/form';
import { baseStatusOf, isQuotaFull, isQuotaNear, rowStatusKey } from '../utils/formStatus';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', categoryId: 'list', status: 'list', formType: 'text', workflowId: 'text' } as const;
/** Mặc định chỉ xem bản nháp và đang dùng — mẫu đơn đã thu hồi ẩn tới khi người dùng chọn. */
const FILTER_DEFAULTS = { status: ['DRAFT', 'PUBLISHED'] };
const CREATED_BY_COLUMN = 'createdBy';
const CREATED_AT_COLUMN = 'createdAt';
const FILTER_WIDTH = 220;
/** Giá trị bộ lọc lĩnh vực nghĩa là "chưa phân loại". */
const UNCATEGORIZED = '0';
/** Giá trị nút "Tất cả" của bộ lọc loại mẫu đơn. */
const ALL_TYPES = 'ALL';
/** Bề rộng tối đa của dòng mô tả dưới tên mẫu đơn. */
const DESCRIPTION_WIDTH = 280;

/** Lọc bỏ giá trị trạng thái lạ trên địa chỉ trang. */
function toStatuses(values: string[]): FormStatus[] {
  return values.filter((value): value is FormStatus => (FORM_STATUSES as readonly string[]).includes(value));
}

/** Đọc loại mẫu đơn trên địa chỉ trang; giá trị lạ coi như không lọc. */
function toFormType(value: string | undefined): FormType | undefined {
  return FORM_TYPES.find((type) => type === value);
}

/** Đổi danh sách chuỗi trên địa chỉ thành danh sách số, bỏ giá trị sai. */
function toIds(values: string[]): number[] {
  return values.map((value) => Number.parseInt(value, 10)).filter((value) => Number.isInteger(value));
}

/** Các hộp đang mở của trang. */
interface OpenDialogs {
  /** Khoá phiên bản đang mở hộp xuất bản; `null` khi hộp đóng. */
  publishId: number | null;
  /** Mẫu đơn đang mở hộp thu hồi. */
  archive: FormRow | null;
  /** Mẫu đơn đang mở hộp nhân bản. */
  duplicate: FormRow | null;
}

/** Số mẫu đơn đang dùng trên hạn mức ở đầu trang, kèm dải cảnh báo khi sắp chạm hoặc đã chạm. */
function QuotaSummary({ quota }: { quota: FormQuota }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const isFull = isQuotaFull(quota);
  const isNear = isQuotaNear(quota);
  let color = token.colorText;
  if (isFull) color = token.colorError;
  else if (isNear) color = token.colorWarning;
  const limitText = quota.limit === null ? t('list.quotaUnlimited') : String(quota.limit);
  return (
    <Typography.Text strong style={{ color, fontVariantNumeric: 'tabular-nums' }} data-testid="form-quota">
      {t('list.quotaCount', { published: quota.published, limit: limitText })}
    </Typography.Text>
  );
}

/** Ô tên: liên kết mở thông tin chung (khi được sửa), mô tả một dòng, số trường và số đơn. */
function NameCell({ row }: { row: FormRow }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('FORM_EDIT');
  const canSeeTickets = usePermission('TICKET_VIEW_ALL');
  const ticketText = t('list.ticketCount', { n: row.ticketCount });
  return (
    <Flex vertical>
      {canEdit ? <TransitionLink to={screenPath('SCR-41', { formId: row.id })} shared>{row.formName}</TransitionLink> : <Typography.Text>{row.formName}</Typography.Text>}
      {row.description ? (
        <Typography.Text type="secondary" ellipsis style={{ maxWidth: DESCRIPTION_WIDTH, fontSize: token.fontSizeSM }}>
          {row.description}
        </Typography.Text>
      ) : null}
      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM, maxWidth: DESCRIPTION_WIDTH }}>
        <CategoryIcon icon={row.category?.icon ?? null} /> {row.category?.categoryName ?? t('list.uncategorized')} · {t(`formType.${row.formType}`)} ·{' '}
        {t('list.fieldCount', { n: row.fieldCount })} ·{' '}
        {canSeeTickets ? <TransitionLink to={`${screenPath('SCR-53')}?tab=all&formId=${row.publishedId ?? row.id}`}>{ticketText}</TransitionLink> : ticketText}
      </Typography.Text>
    </Flex>
  );
}

/** Ô quy trình áp dụng: liên kết sơ đồ quy trình khi được xem quy trình; chưa gán thì cảnh báo. */
function WorkflowCell({ row }: { row: FormRow }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const canViewWorkflow = usePermission('WORKFLOW_VIEW');
  if (!row.workflow) {
    return (
      <Typography.Text style={{ color: token.colorWarning }}>
        <WarningOutlined aria-hidden /> {t('list.noWorkflow')}
      </Typography.Text>
    );
  }
  if (!canViewWorkflow) return <span>{row.workflow.workflowName}</span>;
  return <TransitionLink to={screenPath('SCR-49', { workflowId: row.workflow.id })}>{row.workflow.workflowName}</TransitionLink>;
}

/** Ô phiên bản: phiên bản đang dùng (hoặc mới nhất), kèm thẻ khi đang có bản nháp phiên bản mới. */
function VersionCell({ row }: { row: FormRow }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const shown = row.publishedVersion ?? row.version;
  return (
    <Flex vertical gap={token.marginXXS} align="flex-start">
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>v{shown}</span>
      {row.hasDraft && row.publishedVersion !== null ? <Tag style={{ marginInlineEnd: 0 }}>{t('list.draftOf', { version: row.version })}</Tag> : null}
    </Flex>
  );
}

/** Nút Sửa, Dựng bố cục và menu thao tác khác trên một dòng — chỉ mục người dùng có quyền và hợp trạng thái. */
function RowActions({ row, quota, onOpen }: { row: FormRow; quota: FormQuota | undefined; onOpen: (patch: Partial<OpenDialogs>) => void }) {
  const { t } = useTranslation(['d_form', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canCreate = usePermission('FORM_CREATE');
  const canEdit = usePermission('FORM_EDIT');
  const canPublish = usePermission('FORM_PUBLISH');
  const canArchive = usePermission('FORM_ARCHIVE');
  const deleteForm = useDeleteForm();

  // Xuất bản bản nháp khi mã đã có bản đang dùng chỉ thay phiên bản — không tính thêm vào hạn mức
  const blockedByQuota = quota !== undefined && isQuotaFull(quota) && row.publishedId === null;
  const isWithdrawnLatest = row.status === 'ARCHIVED' && !row.hasDraft && row.publishedId === null;

  const confirmDelete = () =>
    modal.confirm({
      title: t('list.deleteTitle', { name: row.formName, version: row.version }),
      content: row.publishedId === null ? t('list.deleteBody') : t('list.deleteDraftBody', { version: row.publishedVersion }),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        deleteForm.mutateAsync(row.id).then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('list.deletedName', { name: row.formName }) } })),
    });

  const quotaReason = quota ? <MessageText code="MSG-43" params={{ tenGoi: quota.packageName, hanMuc: quota.limit ?? 0, hienTai: quota.published }} /> : null;
  /** Mục menu xuất bản: khoá kèm câu hạn mức khi đã chạm hạn mức. */
  const publishItem = (key: string, label: string) => ({
    key,
    label: blockedByQuota ? <DisabledReason reason={quotaReason}>{label}</DisabledReason> : label,
    disabled: blockedByQuota,
    onClick: () => onOpen({ publishId: row.id }),
  });

  const items: MenuProps['items'] = [];
  if (canCreate) items.push({ key: 'duplicate', label: t('list.duplicate'), onClick: () => onOpen({ duplicate: row }) });
  if (canPublish && isWithdrawnLatest) items.push(publishItem('republish', t('list.republish')));
  if (canArchive && row.publishedId !== null) {
    items.push({ key: 'archive', label: t('list.archive'), onClick: () => onOpen({ archive: row }) });
  }
  if (row.version > 1) items.push({ key: 'versions', label: t('list.versions'), onClick: () => navigate(screenPath('SCR-44', { formId: row.id })) });
  if (canEdit && row.status === 'DRAFT') items.push({ key: 'delete', label: t('common:action.delete'), danger: true, onClick: confirmDelete });

  return (
    <Space size={4}>
      {canEdit ? (
        <>
          <Tooltip title={t('common:action.edit')}>
            <Button size="small" icon={<EditOutlined />} aria-label={t('list.editLabel', { name: row.formName })} onClick={() => navigate(screenPath('SCR-41', { formId: row.id }))} />
          </Tooltip>
          <Tooltip title={t('list.builder')}>
            <Button size="small" icon={<LayoutOutlined />} aria-label={t('list.builderLabel', { name: row.formName })} onClick={() => navigate(screenPath('SCR-42', { formId: row.id }))} />
          </Tooltip>
        </>
      ) : null}
      {canPublish && row.status === 'DRAFT' && blockedByQuota ? (
        <DisabledReason reason={quotaReason}>
          <Button size="small" disabled>
            {t('list.publish')}
          </Button>
        </DisabledReason>
      ) : null}
      {canPublish && row.status === 'DRAFT' && !blockedByQuota ? (
        <Button size="small" data-testid="row-publish" onClick={() => onOpen({ publishId: row.id })}>
          {t('list.publish')}
        </Button>
      ) : null}
      {items.length > 0 ? (
        <Dropdown menu={{ items }} trigger={['click']}>
          <Button size="small" icon={<MoreOutlined />} aria-label={t('list.more', { name: row.formName })} loading={deleteForm.isPending} />
        </Dropdown>
      ) : null}
    </Space>
  );
}

/** Các cột của bảng mẫu đơn. */
function useColumns(visibleOptional: string[], quota: FormQuota | undefined, onOpen: (patch: Partial<OpenDialogs>) => void): ColumnsType<FormRow> {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const columns: ColumnsType<FormRow> = [
    {
      key: 'formCode',
      title: t('list.code'),
      dataIndex: 'formCode',
      width: 130,
      sorter: true,
      render: (value: string) => <span style={{ fontFamily: token.fontFamilyCode, wordBreak: 'break-all' }}>{value}</span>,
    },
    { key: 'formName', title: t('list.name'), sorter: true, render: (_value, row) => <NameCell row={row} /> },
    { key: 'workflow', title: t('list.workflow'), width: 170, render: (_value, row) => <WorkflowCell row={row} /> },
    { key: 'version', title: t('list.version'), render: (_value, row) => <VersionCell row={row} /> },
    {
      key: 'status',
      title: t('list.status'),
      render: (_value, row) => {
        const statusKey = rowStatusKey(row);
        return <StatusTag tone={FORM_STATUS_TONE[baseStatusOf(statusKey)]}>{t(`status.${statusKey}`)}</StatusTag>;
      },
    },
  ];
  if (visibleOptional.includes(CREATED_BY_COLUMN)) {
    columns.push({ key: CREATED_BY_COLUMN, title: t('list.createdBy'), render: (_value, row) => row.createdBy?.name ?? '—' });
  }
  if (visibleOptional.includes(CREATED_AT_COLUMN)) {
    columns.push({ key: CREATED_AT_COLUMN, title: t('list.createdAt'), dataIndex: 'createdAt', sorter: true, render: (value: string) => formatDateTime(value) });
  }
  columns.push({ key: 'actions', title: t('list.actions'), fixed: 'right', render: (_value, row) => <RowActions row={row} quota={quota} onOpen={onOpen} /> });
  return columns;
}

/** Trạng thái rỗng khi doanh nghiệp chưa có mẫu đơn nào: lời giới thiệu, nút tạo và nút dùng mẫu đơn gợi ý. */
function NoForms({ canCreate }: { canCreate: boolean }) {
  const { t } = useTranslation('d_form');
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const createSuggested = useCreateSuggestedForms(t);

  const createSuggestions = () =>
    createSuggested.mutate(undefined, {
      onSuccess: (result) =>
        modal.info({
          title: t('suggestions.formsDone', { n: result.created }),
          content: result.skipped.length > 0 ? t('suggestions.skipped', { names: result.skipped.join(', ') }) : t('suggestions.formsHint'),
        }),
    });

  return (
    <EmptyState
      description={t('list.emptyIntro')}
      action={
        canCreate ? (
          <Space>
            <Button type="primary" onClick={() => navigate(screenPath('SCR-41'))}>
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

/** Hộp thu hồi mẫu đơn đang dùng: lý do tuỳ chọn, nói rõ đơn đang chạy vẫn chạy tiếp. */
function ArchiveFormModal({ row, onClose }: { row: FormRow | null; onClose: () => void }) {
  const { t } = useTranslation('d_form');
  const archive = useArchiveForm();
  const close = () => {
    archive.reset();
    onClose();
  };
  return (
    <ReasonModal
      open={row !== null}
      title={t('archive.title', { name: row?.formName ?? '' })}
      description={t('archive.body', { name: row?.formName ?? '', n: row?.runningTicketCount ?? 0 })}
      reason="optional"
      reasonLabel={t('archive.reason')}
      confirmLabel={t('archive.submit')}
      danger
      loading={archive.isPending}
      error={archive.error}
      onConfirm={({ reason }) => {
        if (!row?.publishedId) return;
        archive.mutate({ id: row.publishedId, reason: reason || null }, { onSuccess: close });
      }}
      onCancel={close}
    />
  );
}

/** Trang danh sách mẫu đơn của doanh nghiệp. */
export function FormListPage() {
  const { t } = useTranslation(['d_form', 'common']);
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canCreate = usePermission('FORM_CREATE');
  const params = useTableParams(FILTERS, { defaults: FILTER_DEFAULTS });
  const [sort, setSort] = useState<string | undefined>();
  const [visibleOptional, setVisibleOptional] = useState<string[]>([]);
  const [dialogs, setDialogs] = useState<OpenDialogs>({ publishId: null, archive: null, duplicate: null });
  const categories = useFormCategories();
  const statuses = toStatuses(params.filters.status);
  const formType = toFormType(params.filters.formType);
  const workflowId = params.filters.workflowId ? Number.parseInt(params.filters.workflowId, 10) : undefined;
  const forms = useFormList({
    page: params.page,
    size: params.size,
    q: params.filters.q,
    status: statuses,
    categoryId: toIds(params.filters.categoryId),
    formType,
    workflowId: Number.isInteger(workflowId) ? workflowId : undefined,
    sort: sort ? [sort] : undefined,
  });
  const quota = forms.data?.quota;
  const openDialog = (patch: Partial<OpenDialogs>) => setDialogs((current) => ({ ...current, ...patch }));
  const columns = useColumns(visibleOptional, quota, openDialog);
  const hasNoForms = !params.isFiltered && forms.data?.meta.totalElements === 0;
  const hidesWithdrawn = !statuses.includes('ARCHIVED');
  const withdrawn = useFormList(
    { page: 0, size: 1, q: params.filters.q, status: ['ARCHIVED'], categoryId: toIds(params.filters.categoryId), formType },
    hidesWithdrawn,
  );
  const hiddenWithdrawnCount = hidesWithdrawn ? (withdrawn.data?.meta.totalElements ?? 0) : 0;

  const categoryOptions = [
    ...(categories.data ?? []).map((category) => ({ value: String(category.id), label: category.categoryName })),
    { value: UNCATEGORIZED, label: t('list.uncategorized') },
  ];

  const chips: FilterChip[] = [];
  if (params.filters.q) chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  if (params.filters.categoryId.length > 0) {
    const label = params.filters.categoryId.map((id) => categoryOptions.find((option) => option.value === id)?.label ?? id).join(', ');
    chips.push({ key: 'categoryId', label, onRemove: () => params.setFilters({ categoryId: undefined }) });
  }
  if (params.isSet('status')) {
    chips.push({ key: 'status', label: statuses.map((status) => t(`statusFilter.${status}`)).join(', '), onRemove: () => params.setFilters({ status: undefined }) });
  }
  if (formType) chips.push({ key: 'formType', label: t(`formType.${formType}`), onRemove: () => params.setFilters({ formType: undefined }) });
  if (params.filters.workflowId) {
    const workflowName = forms.data?.items.find((row) => row.workflow?.id === workflowId)?.workflow?.workflowName ?? `#${params.filters.workflowId}`;
    chips.push({ key: 'workflowId', label: t('list.workflowChip', { name: workflowName }), onRemove: () => params.setFilters({ workflowId: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-40')}
        description={t('list.description')}
        extra={
          <Space size="large">
            {quota ? <QuotaSummary quota={quota} /> : null}
            {canCreate ? (
              <Button type="primary" onClick={() => navigate(screenPath('SCR-41'))}>
                {t('list.add')}
              </Button>
            ) : null}
          </Space>
        }
      />
      {quota && isQuotaFull(quota) ? (
        <Alert type="error" showIcon style={{ marginBottom: 16 }} message={<MessageText code="MSG-43" params={{ tenGoi: quota.packageName, hanMuc: quota.limit ?? 0, hienTai: quota.published }} />} />
      ) : null}
      {quota && isQuotaNear(quota) ? <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={t('list.quotaNear', { packageName: quota.packageName })} /> : null}
      <SectionCard>
        {hasNoForms ? (
          <NoForms canCreate={canCreate} />
        ) : (
          <>
            <FilterBar chips={chips} onClearAll={params.clearFilters}>
              <SearchInput
                value={params.filters.q ?? ''}
                onSearch={(q) => params.setFilters({ q: q || undefined })}
                placeholder={t('list.searchPlaceholder')}
                ariaLabel={t('list.searchPlaceholder')}
              />
              <Select<string[]>
                mode="multiple"
                optionFilterProp="label"
                aria-label={t('list.categoryFilter')}
                placeholder={t('list.categoryFilter')}
                value={params.filters.categoryId}
                onChange={(values) => params.setFilters({ categoryId: values })}
                options={categoryOptions}
                style={{ minWidth: FILTER_WIDTH }}
                maxTagCount="responsive"
              />
              <Select<FormStatus[]>
                mode="multiple"
                optionFilterProp="label"
                aria-label={t('list.statusFilter')}
                placeholder={t('list.statusFilter')}
                value={statuses}
                onChange={(values) => params.setFilters({ status: values })}
                options={FORM_STATUSES.map((status) => ({ value: status, label: t(`statusFilter.${status}`) }))}
                style={{ minWidth: FILTER_WIDTH }}
                maxTagCount="responsive"
              />
              <Segmented<string>
                aria-label={t('list.typeFilter')}
                value={formType ?? ALL_TYPES}
                onChange={(value) => params.setFilters({ formType: value === ALL_TYPES ? undefined : value })}
                options={[{ value: ALL_TYPES, label: t('list.allTypes') }, ...FORM_TYPES.map((type) => ({ value: type, label: t(`formType.${type}`) }))]}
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
            <ServerTable<FormRow>
              rowKey="id"
              size="middle"
              columns={columns}
              page={forms.data}
              loading={forms.isFetching}
              error={forms.error}
              onRetry={() => void forms.refetch()}
              onPageChange={params.setPage}
              onSortChange={setSort}
              emptyText={t('list.empty')}
              isFiltered={params.isFiltered}
              onClearFilters={params.clearFilters}
              scroll={{ x: 'max-content' }}
            />
            {hiddenWithdrawnCount > 0 ? (
              <Typography.Text type="secondary" data-testid="hidden-withdrawn">
                {t('list.hiddenWithdrawn', { n: hiddenWithdrawnCount })}{' '}
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => params.setFilters({ status: [...statuses, 'ARCHIVED'] })}>
                  {t('list.showWithdrawn')}
                </Button>
              </Typography.Text>
            ) : null}
          </>
        )}
      </SectionCard>
      <PublishFormModal formId={dialogs.publishId} onClose={() => openDialog({ publishId: null })} />
      <ArchiveFormModal row={dialogs.archive} onClose={() => openDialog({ archive: null })} />
      <DuplicateFormModal
        source={dialogs.duplicate}
        onClose={() => openDialog({ duplicate: null })}
        onDuplicated={(copy) => navigate(screenPath('SCR-42', { formId: copy.id }))}
      />
    </PageContainer>
  );
}
