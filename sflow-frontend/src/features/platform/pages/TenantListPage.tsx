/**
 * Trang Danh sách doanh nghiệp — điểm vào của quản trị doanh nghiệp: các tab theo nhóm trạng thái (cần xử lý, đang hoạt
 * động, tạm khoá…) kèm số đếm, bảng doanh nghiệp (gói, số người dùng / hạn mức, ngày hết hạn, trạng thái), lọc và tìm kiếm,
 * nút thao tác theo trạng thái (kể cả chấm dứt, xoá dữ liệu), xuất Excel, nút khởi tạo doanh nghiệp mới.
 * Mặc định doanh nghiệp cần can thiệp lên trước (máy chủ tự sắp khi không truyền `sort`). Tab, bộ lọc, trang nằm trên địa chỉ.
 */
import { MoreOutlined, PlusOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Flex, Select, Space, Switch, Tabs, theme, Tooltip, Typography } from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { MessageText } from '@/components/feedback/MessageText';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { TENANT_STATUS_TONE } from '@/components/status/statusTones';
import { USAGE_WARNING_PERCENT } from '@/components/status/UsageBar';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { layoutSize } from '@/lib/theme/tokens';
import { TENANT_STATUSES, type TenantStatus } from '@/types/enums';
import { daysUntil, formatDate, formatMonth, MISSING_DATE_TEXT, toApiDate } from '@/utils/format/dateTime';

import { useActivePackages, usePackages, useTenantCount, useTenants } from '../api/platformQueries';
import { ProvisionRetryModal } from '../components/ProvisionRetryModal';
import { TenantDataDeletionFromList } from '../components/TenantDataDeletionFromList';
import { exportTenantList } from '../components/tenantListExport';
import {
  narrowedStatuses,
  resolveTenantTab,
  statusQueryOf,
  TENANT_TAB_STATUSES,
  TENANT_TABS,
  type TenantTab,
} from '../components/tenantListTabs';
import { TenantStatusModal, type TenantStatusAction, type TenantStatusTarget } from '../components/TenantStatusModal';
import type { ExpireFilter, TenantListItem, TenantListQuery } from '../types/tenant';

const DAY_MS = 86_400_000;
/** Còn bấy nhiêu ngày thì cảnh báo sắp hết hạn. */
const EXPIRY_WARNING_DAYS = 30;
/** Số ngày của hai lựa chọn "trong N ngày" ở bộ lọc hết hạn. */
const EXPIRE_WINDOWS: Record<Exclude<ExpireFilter, 'expired'>, number> = { within7: 7, within30: 30 };
/** Cỡ trang đủ lấy hết gói cho bộ lọc theo gói (gồm cả gói ngừng bán). */
const ALL_PACKAGES_SIZE = 100;
/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { tab: 'text', q: 'text', status: 'list', pkg: 'list', expire: 'text', createdFrom: 'text', createdTo: 'text' } as const;
/** Trạng thái còn thao tác "Chấm dứt" được. */
const TERMINABLE: readonly TenantStatus[] = ['ACTIVE', 'SUSPENDED', 'EXPIRED'];

function isTenantStatus(value: string): value is TenantStatus {
  return (TENANT_STATUSES as readonly string[]).includes(value);
}

function isExpireFilter(value: string | undefined): value is ExpireFilter {
  return value === 'within7' || value === 'within30' || value === 'expired';
}

/** Đổi bộ lọc hết hạn thành tham số `expireBefore` (hết hạn trước ngày này) gửi máy chủ. */
function toExpireBefore(filter: ExpireFilter | undefined): string | undefined {
  if (!filter) return undefined;
  if (filter === 'expired') return toApiDate(new Date());
  return toApiDate(new Date(Date.now() + EXPIRE_WINDOWS[filter] * DAY_MS));
}

/**
 * Phiên bản cấu trúc cao nhất trong các dòng đang hiện — dùng làm mốc "mới nhất" để đánh dấu doanh nghiệp còn ở bản cũ,
 * vì danh sách doanh nghiệp chưa trả phiên bản mới nhất của nền tảng (trang chi tiết thì có).
 */
function latestSchemaOf(rows: TenantListItem[]): string {
  let latest = '';
  for (const row of rows) {
    if (row.schemaVersion && row.schemaVersion > latest) latest = row.schemaVersion;
  }
  return latest;
}

/**
 * Số doanh nghiệp của từng tab, không tính bộ lọc phụ (như số trên tab của danh sách đơn) — để số trên tab không đổi theo
 * từng phím gõ ở ô tìm. Gọi đủ sáu hook theo thứ tự cố định.
 */
function useTabCounts(): Record<TenantTab, number | undefined> {
  return {
    all: useTenantCount({ status: TENANT_TAB_STATUSES.all }).data,
    attention: useTenantCount({ status: TENANT_TAB_STATUSES.attention }).data,
    active: useTenantCount({ status: TENANT_TAB_STATUSES.active }).data,
    suspended: useTenantCount({ status: TENANT_TAB_STATUSES.suspended }).data,
    provisioning: useTenantCount({ status: TENANT_TAB_STATUSES.provisioning }).data,
    terminated: useTenantCount({ status: TENANT_TAB_STATUSES.terminated }).data,
  };
}

/** Trang danh sách doanh nghiệp trên nền tảng. */
export function TenantListPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const params = useTableParams(FILTERS);
  const statusesOnUrl = params.filters.status.filter(isTenantStatus);
  const tab = resolveTenantTab(params.filters.tab, statusesOnUrl);
  const narrowed = narrowedStatuses(tab, statusesOnUrl);
  const packageIds = params.filters.pkg.map(Number).filter(Number.isInteger);
  const expire = isExpireFilter(params.filters.expire) ? params.filters.expire : undefined;

  // Bộ lọc của bảng, dùng chung cho nút xuất Excel (bỏ phân trang)
  const listQuery: TenantListQuery = {
    q: params.filters.q,
    status: statusQueryOf(tab, statusesOnUrl),
    packageId: packageIds,
    expireBefore: toExpireBefore(expire),
    createdFrom: params.filters.createdFrom,
    createdTo: params.filters.createdTo,
  };
  const tenants = useTenants({ ...listQuery, page: params.page, size: params.size });
  const tabCounts = useTabCounts();
  const allPackages = usePackages({ page: 0, size: ALL_PACKAGES_SIZE });
  const activePackages = useActivePackages();
  const [showSchema, setShowSchema] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{ tenant: TenantStatusTarget; action: TenantStatusAction } | null>(null);
  const [retryTarget, setRetryTarget] = useState<TenantStatusTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TenantStatusTarget | null>(null);

  // Bộ lọc phụ — tab không tính là bộ lọc: "Xoá bộ lọc" giữ nguyên tab đang mở
  const isFiltered = narrowed.length > 0 || packageIds.length > 0 || expire !== undefined || Boolean(params.filters.q) || Boolean(params.filters.createdFrom || params.filters.createdTo);
  const clearFilters = () =>
    params.setFilters({ tab, q: undefined, status: [], pkg: [], expire: undefined, createdFrom: undefined, createdTo: undefined });

  const packageOptions = (allPackages.data?.items ?? []).map((item) => ({ value: item.id, label: item.packageName }));
  const latestSchema = latestSchemaOf(tenants.data?.items ?? []);

  /** *Khởi tạo mới*: không còn gói đang bán thì chặn, kèm nút sang trang tạo gói. */
  const startProvision = () => {
    const hasActivePackage = (activePackages.data?.items.length ?? 0) > 0;
    if (hasActivePackage) {
      navigate(pathOf('SCR-14'));
      return;
    }
    modal.confirm({
      content: <MessageText code="MSG-62" />,
      okText: t('tenants.createPackage'),
      cancelText: t('common:action.close'),
      onOk: () => navigate(pathOf('SCR-12')),
    });
  };

  const toTarget = (row: TenantListItem): TenantStatusTarget => ({ id: row.id, tenantCode: row.tenantCode, tenantName: row.tenantName });

  const renderUsers = (row: TenantListItem) => {
    if (row.userCount === null) return <Typography.Text type="secondary">—</Typography.Text>;
    const limitText = row.maxUsers === null ? '∞' : String(row.maxUsers);
    const percent = row.maxUsers ? (row.userCount / row.maxUsers) * 100 : 0;
    const isOver = percent > 100;
    const isWarning = percent >= USAGE_WARNING_PERCENT;
    let type: 'danger' | 'warning' | undefined;
    if (isOver) type = 'danger';
    else if (isWarning) type = 'warning';
    return (
      <Typography.Text type={type} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {row.userCount}/{limitText}
        {isWarning ? ' ⚠' : null}
      </Typography.Text>
    );
  };

  const renderExpire = (row: TenantListItem) => {
    // Tenant đã chấm dứt thì hạn hợp đồng không còn ý nghĩa — chỉ hiện ngày, không đếm ngày còn lại
    if (row.status === 'TERMINATED') return formatDate(row.expireDate);
    // Chưa có kỳ hợp đồng (doanh nghiệp vừa khởi tạo, hoặc máy chủ không trả ngày) — không đếm ngày còn lại
    if (!row.expireDate) return <Typography.Text type="secondary">{MISSING_DATE_TEXT}</Typography.Text>;
    const days = daysUntil(row.expireDate);
    let hint = t('tenants.daysLeft', { n: days });
    let type: 'danger' | 'warning' | 'secondary' = 'secondary';
    if (days < 0) {
      hint = t('tenants.expired');
      type = 'danger';
    } else if (days <= EXPIRY_WARNING_DAYS) {
      type = 'warning';
    }
    return (
      <Flex vertical>
        <span>{formatDate(row.expireDate)}</span>
        <Typography.Text type={type} style={{ fontSize: token.fontSizeSM }}>
          {hint}
        </Typography.Text>
      </Flex>
    );
  };

  const renderStatus = (row: TenantListItem) => {
    const tag = <StatusTag tone={TENANT_STATUS_TONE[row.status]}>{t(`tenantStatus.${row.status}`)}</StatusTag>;
    if (row.status !== 'PROVISION_FAILED' || !row.provisionError) return tag;
    return (
      <Tooltip title={row.provisionError}>
        <span>{tag}</span>
      </Tooltip>
    );
  };

  /** Menu ⋯ của dòng: chấm dứt (còn hoạt động / tạm khoá / hết hạn), xoá dữ liệu (đã chấm dứt). */
  const moreMenuOf = (row: TenantListItem): MenuProps['items'] => {
    const items: MenuProps['items'] = [];
    if (TERMINABLE.includes(row.status)) {
      items.push({ key: 'terminate', danger: true, label: t('tenantActions.terminate'), onClick: () => setStatusTarget({ tenant: toTarget(row), action: 'TERMINATED' }) });
    }
    if (row.status === 'TERMINATED') {
      items.push({ key: 'deleteData', danger: true, label: t('tenantActions.deleteData'), onClick: () => setDeleteTarget(toTarget(row)) });
    }
    return items;
  };

  const renderMoreMenu = (row: TenantListItem) => {
    const items = moreMenuOf(row);
    if (!items || items.length === 0) return null;
    return (
      <Dropdown trigger={['click']} menu={{ items }}>
        <Button size="small" icon={<MoreOutlined />} aria-label={t('tenants.moreActions', { code: row.tenantCode })} />
      </Dropdown>
    );
  };

  const renderActions = (row: TenantListItem) => (
    <Space size="small" wrap>
      {row.status === 'ACTIVE' ? (
        <Button size="small" onClick={() => setStatusTarget({ tenant: toTarget(row), action: 'SUSPENDED' })}>
          {t('tenantActions.suspend')}
        </Button>
      ) : null}
      {row.status === 'SUSPENDED' ? (
        <Button size="small" onClick={() => setStatusTarget({ tenant: toTarget(row), action: 'ACTIVE' })}>
          {t('tenantActions.resume')}
        </Button>
      ) : null}
      {row.status === 'PROVISION_FAILED' ? (
        <Button size="small" danger onClick={() => setRetryTarget(toTarget(row))}>
          {t('tenantActions.retry')}
        </Button>
      ) : null}
      {row.status === 'ACTIVE' || row.status === 'EXPIRED' ? (
        <Button size="small" onClick={() => navigate(pathOf('SCR-16', { tenantId: row.id }))}>
          {t('tenantActions.renew')}
        </Button>
      ) : null}
      {renderMoreMenu(row)}
    </Space>
  );

  const columns: ColumnsType<TenantListItem> = [
    {
      key: 'code',
      title: t('tenants.column.code'),
      dataIndex: 'tenantCode',
      render: (code: string) => <Typography.Text code>{code}</Typography.Text>,
    },
    {
      key: 'name',
      title: t('tenants.column.name'),
      render: (_value, row) => (
        <Button type="link" style={{ padding: 0 }} onClick={(event) => navigate(pathOf('SCR-15', { tenantId: row.id }), { sharedElement: event.currentTarget })}>
          {row.tenantName}
        </Button>
      ),
    },
    { key: 'package', title: t('tenants.column.package'), render: (_value, row) => row.package?.packageName ?? '—' },
    { key: 'users', title: t('tenants.column.users'), render: (_value, row) => renderUsers(row) },
    { key: 'expire', title: t('tenants.column.expire'), render: (_value, row) => renderExpire(row) },
    { key: 'status', title: t('tenants.column.status'), render: (_value, row) => renderStatus(row) },
    { key: 'actions', title: t('tenants.column.actions'), fixed: 'right', render: (_value, row) => renderActions(row) },
  ];
  if (showSchema) {
    columns.splice(columns.length - 2, 0, {
      key: 'schema',
      title: t('tenants.column.schema'),
      render: (_value, row) => {
        if (!row.schemaVersion) return '—';
        const outdated = row.schemaVersion !== latestSchema;
        const label = outdated ? `V${row.schemaVersion} ⚠` : `V${row.schemaVersion}`;
        return <Typography.Text type={outdated ? 'warning' : undefined}>{label}</Typography.Text>;
      },
    });
  }

  const chips: FilterChip[] = [
    ...narrowed.map((status) => ({
      key: `status-${status}`,
      label: `${t('tenants.filter.status')}: ${t(`tenantStatus.${status}`)}`,
      onRemove: () => params.setFilters({ tab, status: narrowed.filter((value) => value !== status) }),
    })),
    ...packageIds.map((id) => ({
      key: `pkg-${id}`,
      label: `${t('tenants.filter.package')}: ${packageOptions.find((option) => option.value === id)?.label ?? id}`,
      onRemove: () => params.setFilters({ pkg: packageIds.filter((value) => value !== id).map(String) }),
    })),
  ];
  if (expire) {
    chips.push({ key: 'expire', label: t(`tenants.expireOption.${expire}`), onRemove: () => params.setFilters({ expire: undefined }) });
  }
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }
  const tabItems = TENANT_TABS.map((key) => {
    const count = tabCounts[key];
    const label = t(`tenants.tabs.${key}`);
    return { key, label: count === undefined ? label : `${label} (${count})` };
  });

  if (params.filters.createdFrom || params.filters.createdTo) {
    const range = [params.filters.createdFrom, params.filters.createdTo].map((month) => (month ? formatMonth(month) : '…')).join(' – ');
    chips.push({ key: 'created', label: t('tenants.createdChip', { range }), onRemove: () => params.setFilters({ createdFrom: undefined, createdTo: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-13')}
        description={t('tenants.description')}
        extra={
          <Space wrap>
            <ExportButton label={t('tenants.exportExcel')} onExport={() => exportTenantList(listQuery, t)} />
            <Button type="primary" icon={<PlusOutlined />} onClick={startProvision}>
              {t('tenants.create')}
            </Button>
          </Space>
        }
      />
      <SectionCard>
        <Tabs
          activeKey={tab}
          items={tabItems}
          onChange={(key) => params.setFilters({ tab: key, status: [] })}
        />
        <FilterBar
          chips={chips}
          onClearAll={clearFilters}
          extra={
            <Flex align="center" gap={token.marginXS}>
              <Switch size="small" checked={showSchema} onChange={setShowSchema} aria-label={t('tenants.showSchema')} />
              <Typography.Text>{t('tenants.showSchema')}</Typography.Text>
            </Flex>
          }
        >
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('tenants.searchPlaceholder')}
            ariaLabel={t('tenants.searchPlaceholder')}
          />
          <Select<number[]>
            mode="multiple"
            allowClear
            maxTagCount="responsive"
            aria-label={t('tenants.filter.package')}
            placeholder={t('tenants.filter.package')}
            value={packageIds}
            onChange={(value) => params.setFilters({ pkg: value.map(String) })}
            options={packageOptions}
            style={{ minWidth: layoutSize.filterSelectWidth }}
          />
          <Select<ExpireFilter>
            allowClear
            aria-label={t('tenants.filter.expire')}
            placeholder={t('tenants.filter.expire')}
            value={expire}
            onChange={(value) => params.setFilters({ expire: value })}
            options={(['within7', 'within30', 'expired'] as const).map((value) => ({ value, label: t(`tenants.expireOption.${value}`) }))}
            style={{ minWidth: layoutSize.filterSelectWidth / 2 }}
          />
        </FilterBar>
        <ServerTable<TenantListItem>
          rowKey="id"
          size="middle"
          columns={columns}
          page={tenants.data}
          loading={tenants.isFetching}
          error={tenants.error}
          onRetry={() => void tenants.refetch()}
          onPageChange={params.setPage}
          emptyText={tab === 'all' ? t('tenants.empty') : t('tenants.emptyTab')}
          isFiltered={isFiltered}
          onClearFilters={clearFilters}
          scroll={{ x: 'max-content' }}
        />
      </SectionCard>
      <TenantStatusModal tenant={statusTarget?.tenant ?? null} action={statusTarget?.action ?? 'SUSPENDED'} onClose={() => setStatusTarget(null)} />
      <ProvisionRetryModal tenant={retryTarget} onClose={() => setRetryTarget(null)} />
      <TenantDataDeletionFromList tenant={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </PageContainer>
  );
}
