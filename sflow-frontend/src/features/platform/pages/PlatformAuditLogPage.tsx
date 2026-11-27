/**
 * Trang Nhật ký nền tảng: bảng các thao tác quan trọng của quản trị viên nền tảng (ai làm, lúc nào, với doanh nghiệp nào),
 * lọc theo thời gian, doanh nghiệp, loại thao tác và xuất ra tệp. Chỉ xem — nhật ký không sửa, không xoá được.
 */
import { Alert, Flex, Select, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ActorCell } from '@/components/data-table/ActorCell';
import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { defaultLogRange, displayLogRange, isValidLogRange, LogRangePicker } from '@/components/data-table/LogRangePicker';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag, type StatusTone } from '@/components/status/StatusTag';
import { pathOf } from '@/config/screens';
import { layoutSize } from '@/lib/theme/tokens';
import { PLATFORM_AUDIT_ACTIONS, type PlatformAuditAction } from '@/types/enums';
import { auditTimeColumn, auditIpColumn, IpToggle, useAuditDetailExpandable } from '@/components/data-table/auditLogParts';
import { parseId } from '@/utils/route/parseId';

import { usePlatformAuditLogs, exportPlatformAuditLogs } from '../api/operationsQueries';
import { TenantSelect } from '../components/TenantSelect';
import type { PlatformAuditFilter, PlatformAuditRow } from '../types/operations';

/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { from: 'text', to: 'text', tenant: 'text', action: 'list' } as const;

/**
 * Sắc thái nhãn theo mức nhạy cảm: an ninh, xoá dữ liệu, phục hồi đỏ · vòng đời tenant, nâng cấp vàng · tạo mới, sao lưu
 * xanh dương · thu tiền xanh lá · phiên, dọn nhật ký xám.
 */
const ACTION_TONE: Record<PlatformAuditAction, StatusTone> = {
  LOGIN: 'neutral',
  LOGOUT: 'neutral',
  TENANT_CREATE: 'info',
  TENANT_SUSPEND: 'warning',
  TENANT_RESUME: 'success',
  TENANT_TERMINATE: 'error',
  PACKAGE_CHANGE: 'warning',
  INVOICE_CREATE: 'info',
  PAYMENT_RECONCILE: 'success',
  SECURITY_ALERT: 'error',
  SCHEMA_UPGRADE: 'warning',
  BACKUP: 'info',
  RESTORE: 'error',
  DATA_DELETE: 'error',
  ADMIN_CREATE: 'info',
  ADMIN_LOCK: 'warning',
  LOG_PURGE: 'neutral',
  TENANT_UPDATE: 'info',
  TENANT_PROVISION_RETRY: 'warning',
  TENANT_PROVISION_RESET: 'warning',
  PACKAGE_CREATE: 'info',
  PACKAGE_UPDATE: 'warning',
  INVOICE_CANCEL: 'warning',
};

/** `true` khi chuỗi là một loại thao tác của nhật ký nền tảng. */
function isPlatformAuditAction(value: string): value is PlatformAuditAction {
  return (PLATFORM_AUDIT_ACTIONS as readonly string[]).includes(value);
}

/** Ô "Doanh nghiệp bị tác động": tên nhấp được mở chi tiết doanh nghiệp; dữ liệu đã xoá thì chữ thường kèm ghi chú. */
function TenantCell({ row }: { row: PlatformAuditRow }) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  if (!row.tenant) {
    return <Typography.Text type="secondary">—</Typography.Text>;
  }
  const codeLine = (
    <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
      {row.tenant.deleted ? t('platformAudit.tenantDeleted', { code: row.tenant.tenantCode }) : row.tenant.tenantCode}
    </Typography.Text>
  );
  return (
    <Flex vertical>
      {row.tenant.deleted ? (
        <Typography.Text>{row.tenant.tenantName}</Typography.Text>
      ) : (
        <TransitionLink to={pathOf('SCR-15', { tenantId: row.tenant.id })}>{row.tenant.tenantName}</TransitionLink>
      )}
      {codeLine}
    </Flex>
  );
}

/** Các cột của bảng nhật ký nền tảng; cột địa chỉ truy cập chỉ có khi bật `showIp`. */
function useColumns(showIp: boolean): ColumnsType<PlatformAuditRow> {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const columns: ColumnsType<PlatformAuditRow> = [
    auditTimeColumn(t('platformAudit.column.time')),
    {
      key: 'actor',
      title: t('platformAudit.column.actor'),
      render: (_value, row) => <ActorCell actor={row.actor} systemLabel={t('common:audit.system')} />,
    },
    {
      key: 'action',
      title: t('platformAudit.column.action'),
      dataIndex: 'action',
      render: (action: PlatformAuditAction) => <StatusTag tone={ACTION_TONE[action]}>{t(`platformAudit.action.${action}`)}</StatusTag>,
    },
    {
      key: 'tenant',
      title: t('platformAudit.column.tenant'),
      render: (_value, row) => <TenantCell row={row} />,
    },
    {
      key: 'target',
      title: t('platformAudit.column.target'),
      render: (_value, row) =>
        row.targetType ? (
          <Flex vertical>
            <span style={{ fontFamily: token.fontFamilyCode }}>{row.targetId}</span>
            <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
              {t(`platformAudit.targetType.${row.targetType}`, { defaultValue: row.targetType })}
            </Typography.Text>
          </Flex>
        ) : (
          '—'
        ),
    },
  ];
  if (showIp) columns.push(auditIpColumn(t('platformAudit.column.ip')));
  return columns;
}

/** Trang nhật ký thao tác nhạy cảm ở khu quản trị nền tảng, có bộ lọc và xuất tệp. */
export function PlatformAuditLogPage() {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const [showIp, setShowIp] = useState(false);

  // Khoảng mặc định chốt một lần khi mở màn — không trượt theo giờ trong lúc đang xem
  const defaults = useMemo(() => defaultLogRange(), []);
  const params = useTableParams(FILTERS, { defaults });
  const from = params.filters.from ?? defaults.from;
  const to = params.filters.to ?? defaults.to;
  const actions = params.filters.action.filter(isPlatformAuditAction);
  const tenantId = parseId(params.filters.tenant) ?? undefined;
  const rangeValid = isValidLogRange(from, to);

  const filter: PlatformAuditFilter = { from, to, tenantId, action: actions };
  const logs = usePlatformAuditLogs({ ...filter, page: params.page, size: params.size }, rangeValid);
  // Tên doanh nghiệp cho chip lọc lấy từ chính các dòng đang hiện — không gọi thêm máy chủ
  const tenantLabel = logs.data?.items.find((row) => row.tenant?.id === tenantId)?.tenant?.tenantName;
  const columns = useColumns(showIp);

  const detailExpandable = useAuditDetailExpandable<PlatformAuditRow>(t('platformAudit.column.detail'));

  const chips: FilterChip[] = [];
  if (params.isSet('from') || params.isSet('to')) {
    chips.push({
      key: 'range',
      label: t('common:audit.rangeChip', displayLogRange(from, to)),
      onRemove: () => params.setFilters({ from: undefined, to: undefined }),
    });
  }
  if (tenantId !== undefined) {
    chips.push({
      key: 'tenant',
      label: `${t('platformAudit.filterTenant')}: ${tenantLabel ?? `#${tenantId}`}`,
      onRemove: () => params.setFilters({ tenant: undefined }),
    });
  }
  for (const action of actions) {
    chips.push({
      key: `action-${action}`,
      label: t(`platformAudit.action.${action}`),
      onRemove: () => params.setFilters({ action: actions.filter((value) => value !== action) }),
    });
  }

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-24')} description={t('platformAudit.description')} />
      <SectionCard>
        <FilterBar
          chips={chips}
          onClearAll={params.clearFilters}
          extra={<ExportButton disabled={!rangeValid} onExport={() => exportPlatformAuditLogs(filter)} />}
        >
          <Flex vertical gap={token.marginXXS}>
            <span id="platform-audit-range">{t('common:audit.filterRange')}</span>
            <LogRangePicker
              ariaLabelledBy="platform-audit-range"
              from={from}
              to={to}
              onChange={(nextFrom, nextTo) => params.setFilters({ from: nextFrom, to: nextTo })}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="platform-audit-tenant">{t('platformAudit.filterTenant')}</label>
            <TenantSelect
              id="platform-audit-tenant"
              allowClear
              value={tenantId}
              placeholder={t('platformAudit.filterTenantPlaceholder')}
              onChange={(value) => params.setFilters({ tenant: value === undefined ? undefined : String(value) })}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="platform-audit-action">{t('common:audit.filterAction')}</label>
            <Select<PlatformAuditAction[]>
              id="platform-audit-action"
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              placeholder={t('common:audit.filterActionPlaceholder')}
              value={actions}
              onChange={(value) => params.setFilters({ action: value })}
              options={PLATFORM_AUDIT_ACTIONS.map((action) => ({ value: action, label: t(`platformAudit.action.${action}`) }))}
              style={{ minWidth: layoutSize.filterSelectWidth }}
            />
          </Flex>
          <IpToggle checked={showIp} onChange={setShowIp} label={t('common:audit.showIp')} />
        </FilterBar>

        {rangeValid ? (
          <ServerTable<PlatformAuditRow>
            rowKey="id"
            size="middle"
            columns={columns}
            page={logs.data}
            loading={logs.isFetching}
            error={logs.error}
            onRetry={() => void logs.refetch()}
            onPageChange={params.setPage}
            emptyText={t('platformAudit.empty')}
            isFiltered={params.isFiltered}
            onClearFilters={params.clearFilters}
            expandable={detailExpandable}
          />
        ) : (
          <Alert type="error" showIcon message={t('common:audit.rangeInvalid')} />
        )}
      </SectionCard>
    </PageContainer>
  );
}
