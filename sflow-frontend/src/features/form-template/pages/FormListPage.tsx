/**
 * Trang Danh sách mẫu đơn: mỗi mã mẫu đơn một dòng (phiên bản mới nhất) kèm lĩnh vực, quy trình áp dụng, phiên bản, số
 * trường, trạng thái, và số mẫu đơn đang dùng so với hạn mức gói ở đầu trang. Từ đây tạo, sửa, dựng bố cục, nhân bản, xuất
 * bản, thu hồi, xoá bản nháp và xem lịch sử phiên bản. Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { Alert, App, Button, Segmented, Select, Space, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ColumnToggle } from '@/components/data-table/ColumnToggle';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { FORM_STATUSES, FORM_TYPES, type FormStatus, type FormType } from '@/types/enums';
import { pickAllowed, toIds } from '@/components/data-table/filterValues';

import { useFormCategories, useFormList } from '../api/formQueries';
import { useCreateSuggestedForms } from '../api/formSuggestions';
import { DuplicateFormModal } from '../components/DuplicateFormModal';
import { PublishFormModal } from '../components/PublishFormModal';
import type { FormQuota, FormRow } from '../types/form';
import { isQuotaFull, isQuotaNear } from '../utils/formStatus';
import { ArchiveFormModal } from '../components/ArchiveFormModal';
import { CREATED_BY_COLUMN, CREATED_AT_COLUMN, UNCATEGORIZED, type OpenDialogs, useColumns } from '../components/FormListCells';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', categoryId: 'list', status: 'list', formType: 'text', workflowId: 'text' } as const;

/** Mặc định chỉ xem bản nháp và đang dùng — mẫu đơn đã thu hồi ẩn tới khi người dùng chọn. */
const FILTER_DEFAULTS = { status: ['DRAFT', 'PUBLISHED'] };

const FILTER_WIDTH = 220;

/** Giá trị nút "Tất cả" của bộ lọc loại mẫu đơn. */
const ALL_TYPES = 'ALL';

/** Đọc loại mẫu đơn trên địa chỉ trang; giá trị lạ coi như không lọc. */
function toFormType(value: string | undefined): FormType | undefined {
  return FORM_TYPES.find((type) => type === value);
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

/** Trạng thái rỗng khi doanh nghiệp chưa có mẫu đơn nào: lời giới thiệu, nút tạo và nút dùng mẫu đơn gợi ý. */
function NoForms({ canCreate }: { canCreate: boolean }) {
  const { t } = useTranslation('d_form');
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const createSuggested = useCreateSuggestedForms(t);

  /**
   * Tạo mẫu đơn gợi ý rồi báo kết quả. Chờ lời hứa của `mutateAsync` chứ không gắn `onSuccess` vào `mutate`: tạo xong thì danh
   * sách nạp lại có dữ liệu nên phần trống này bị gỡ, và lời gọi lại gắn qua `mutate` của thành phần đã gỡ không bao giờ chạy —
   * hộp báo kết quả sẽ không hiện.
   */
  const createSuggestions = () =>
    createSuggested
      .mutateAsync()
      .then((result) => {
        modal.info({
          title: t('suggestions.formsDone', { n: result.created }),
          content: result.skipped.length > 0 ? t('suggestions.skipped', { names: result.skipped.join(', ') }) : t('suggestions.formsHint'),
        });
      })
      // Lỗi đã được bộ xử lý chung báo — chỉ chặn để không thành lỗi chưa bắt
      .catch(() => undefined);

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
  const statuses = pickAllowed(params.filters.status, FORM_STATUSES);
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
