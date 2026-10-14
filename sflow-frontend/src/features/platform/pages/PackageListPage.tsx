/**
 * SCR-11 · Danh sách gói dịch vụ (Rút gọn) · FR-01 · EP-03-01, 05, 06
 *
 * Theo 02 SCR-11 + Khuôn CRUD chuẩn §13.4: bảng gói kèm số doanh nghiệp đang dùng và số hợp đồng tham chiếu; lọc Đang bán
 * (mặc định) · Ngừng bán · Tất cả; tìm theo mã hoặc tên. Nút theo trạng thái gói: *Ngừng bán* mở SCR-12-M1, *Bán lại* báo
 * MSG-01. Nút *Xoá* CHỈ hiện khi không có hợp đồng nào tham chiếu (BR-03) — còn hợp đồng thì chỉ ngừng bán được.
 */
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { App, Button, Flex, Segmented, Space, Tag, theme, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { useNotify } from '@/components/feedback/useNotify';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { MODULE_CODES } from '@/config/modules';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatVnd } from '@/utils/format/number';

import { useDeletePackage, usePackages, useSetPackageActive } from '../api/platformQueries';
import { formatQuotaValue } from '../components/quotaFormat';
import { StopSellingPackageModal } from '../components/StopSellingPackageModal';
import type { ServicePackage } from '../types/package';

/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { sale: 'text', q: 'text' } as const;
/** Bộ lọc trạng thái bán: mặc định chỉ gói đang bán (02 SCR-11 mục d). */
type SaleFilter = 'active' | 'inactive' | 'all';
const DEFAULT_SALE: SaleFilter = 'active';

/** Đổi bộ lọc trên địa chỉ thành tham số `active` của EP-03-01. */
function toActiveParam(sale: SaleFilter): boolean | undefined {
  if (sale === 'all') return undefined;
  return sale === 'active';
}

/** Đọc bộ lọc trạng thái bán từ địa chỉ; giá trị lạ dùng mặc định. */
function toSaleFilter(value: string | undefined): SaleFilter {
  return value === 'inactive' || value === 'all' || value === 'active' ? value : DEFAULT_SALE;
}

/** Màn SCR-11: danh sách gói dịch vụ. */
export function PackageListPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const params = useTableParams(FILTERS);
  const sale = toSaleFilter(params.filters.sale);
  const packages = usePackages({ page: params.page, size: params.size, active: toActiveParam(sale), q: params.filters.q });
  const setActive = useSetPackageActive();
  const deletePackage = useDeletePackage();
  const [stopping, setStopping] = useState<ServicePackage | null>(null);

  const unlimited = t('quota.unlimited');
  const confirmDelete = (row: ServicePackage) =>
    modal.confirm({
      title: t('packages.deleteTitle'),
      content: t('packages.deleteBody', { ten: row.packageName }),
      okText: t('common:action.delete'),
      cancelText: t('common:action.cancel'),
      okButtonProps: { danger: true },
      onOk: () =>
        deletePackage.mutateAsync(row.id).then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: row.packageName } })),
    });

  const columns: ColumnsType<ServicePackage> = [
    { key: 'code', title: t('packages.column.code'), dataIndex: 'packageCode', render: (code: string) => <Tag>{code}</Tag> },
    {
      key: 'name',
      title: t('packages.column.name'),
      render: (_value, row) => (
        <Button type="link" style={{ padding: 0 }} onClick={() => navigate(pathOf('SCR-12', { packageId: row.id }))}>
          {row.packageName}
        </Button>
      ),
    },
    {
      key: 'price',
      title: t('packages.column.price'),
      align: 'right',
      render: (_value, row) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatVnd(row.price, language)}</span>,
    },
    { key: 'cycle', title: t('packages.column.cycle'), render: (_value, row) => t('packages.months', { n: row.durationMonths }) },
    { key: 'users', title: t('quota.short.maxUsers'), render: (_value, row) => formatQuotaValue('maxUsers', row.maxUsers, language, unlimited) },
    {
      key: 'departments',
      title: t('quota.short.maxDepartments'),
      render: (_value, row) => formatQuotaValue('maxDepartments', row.maxDepartments, language, unlimited),
    },
    {
      key: 'storage',
      title: t('quota.short.storageLimitGb'),
      render: (_value, row) => formatQuotaValue('storageLimitGb', row.storageLimitGb, language, unlimited),
    },
    {
      key: 'modules',
      title: t('packages.column.modules'),
      render: (_value, row) => (
        <Flex gap={token.marginXXS} wrap>
          {MODULE_CODES.filter((code) => row.features[code]).map((code) => (
            <Tag key={code} bordered={false}>
              {t(`common:module.${code}`)}
            </Tag>
          ))}
        </Flex>
      ),
    },
    { key: 'tenants', title: t('packages.column.tenants'), align: 'right', dataIndex: 'tenantCount' },
    { key: 'contracts', title: t('packages.column.contracts'), align: 'right', dataIndex: 'activeSubscriptionCount' },
    {
      key: 'status',
      title: t('packages.column.status'),
      render: (_value, row) =>
        row.isActive ? <StatusTag tone="success">{t('packages.onSale')}</StatusTag> : <StatusTag tone="neutral">{t('packages.offSale')}</StatusTag>,
    },
    {
      key: 'actions',
      title: t('packages.column.actions'),
      // Bảng nhiều cột: ghim cột thao tác bên phải để không phải cuộn ngang mới thấy nút
      fixed: 'right',
      render: (_value, row) => {
        // Xoá chỉ hiện khi không có hợp đồng nào tham chiếu; còn thì chỉ ngừng bán được (02 SCR-11, BR-03)
        const canDelete = row.activeSubscriptionCount === 0 && row.tenantCount === 0;
        return (
          <Space size="small" wrap>
            <Tooltip title={t('common:action.edit')}>
              <Button
                type="text"
                icon={<EditOutlined />}
                aria-label={t('packages.editAria', { ten: row.packageName })}
                onClick={() => navigate(pathOf('SCR-12', { packageId: row.id }))}
              />
            </Tooltip>
            {row.isActive ? (
              <Button size="small" onClick={() => setStopping(row)}>
                {t('packages.stopSelling')}
              </Button>
            ) : (
              <Button size="small" loading={setActive.isPending} onClick={() => setActive.mutate({ id: row.id, isActive: true })}>
                {t('packages.resume')}
              </Button>
            )}
            {canDelete ? (
              <Tooltip title={t('common:action.delete')}>
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t('packages.deleteAria', { ten: row.packageName })}
                  onClick={() => confirmDelete(row)}
                />
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
  ];

  const saleChip = sale !== DEFAULT_SALE ? [{ key: 'sale', label: t(`packages.sale.${sale}`), onRemove: () => params.setFilters({ sale: undefined }) }] : [];
  const queryChip = params.filters.q ? [{ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) }] : [];

  return (
    <PageContainer>
      <PageHeader
        title={t('screens.SCR-11')}
        description={t('packages.description')}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate(pathOf('SCR-12'))}>
            {t('packages.create')}
          </Button>
        }
      />
      <SectionCard>
        <FilterBar chips={[...saleChip, ...queryChip]} onClearAll={params.clearFilters}>
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('packages.searchPlaceholder')}
            ariaLabel={t('packages.searchPlaceholder')}
          />
          <Segmented<SaleFilter>
            value={sale}
            onChange={(value) => params.setFilters({ sale: value === DEFAULT_SALE ? undefined : value })}
            options={(['active', 'inactive', 'all'] as const).map((value) => ({ value, label: t(`packages.sale.${value}`) }))}
          />
        </FilterBar>
        <ServerTable<ServicePackage>
          rowKey="id"
          size="middle"
          columns={columns}
          page={packages.data}
          loading={packages.isFetching}
          error={packages.error}
          onRetry={() => void packages.refetch()}
          onPageChange={params.setPage}
          emptyText={t('packages.empty')}
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
          scroll={{ x: 'max-content' }}
        />
      </SectionCard>
      <StopSellingPackageModal
        open={stopping !== null}
        packageName={stopping?.packageName ?? ''}
        tenantCount={stopping?.tenantCount ?? 0}
        loading={setActive.isPending}
        onCancel={() => setStopping(null)}
        onConfirm={() => {
          if (!stopping) return;
          setActive.mutate({ id: stopping.id, isActive: false }, { onSuccess: () => setStopping(null) });
        }}
      />
    </PageContainer>
  );
}
