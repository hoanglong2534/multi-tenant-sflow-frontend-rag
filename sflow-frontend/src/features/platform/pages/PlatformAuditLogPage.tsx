/**
 * SCR-24 · Nhật ký nền tảng (Rút gọn) · FR-10 · EP-03-42, EP-03-43
 *
 * Theo 02 SCR-24 + Khuôn CRUD chuẩn §13.4, với ngoại lệ của màn: không Thêm/Sửa/Xoá — bảng chỉ ghi thêm, không tồn tại
 * chức năng nào sửa hay xoá (BR-52, NFR-17, FR-10 kịch bản 2); sắp cố định mới nhất trên cùng; không ô tìm kiếm tự do.
 * Ba bộ lọc: khoảng ngày (mặc định 7 ngày, tối đa 12 tháng), doanh nghiệp, loại thao tác (chọn nhiều). Mở rộng một dòng để
 * xem nội dung *trước → sau*. Nhấp tên doanh nghiệp mở SCR-15; dữ liệu tenant đã xoá thì tên không nhấp được, dòng vẫn giữ.
 * Cột địa chỉ truy cập ẩn, bật được. Xuất tệp đúng bộ lọc.
 */
import { Alert, Flex, Select, Switch, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ActorCell } from '@/components/data-table/ActorCell';
import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { defaultLogRange, isApiDate, isValidLogRange, LogRangePicker } from '@/components/data-table/LogRangePicker';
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
import { formatDate, formatDateTime } from '@/utils/format/dateTime';

import { platformAuditApi } from '../api/platformAuditApi';
import { usePlatformAuditLogs } from '../api/operationsQueries';
import { TenantSelect } from '../components/TenantSelect';
import type { PlatformAuditFilter, PlatformAuditRow } from '../types/operations';

/** Đủ rộng cho `dd/MM/yyyy HH:mm:ss` với chữ số đều nhau. */
const TIME_COLUMN_WIDTH = 190;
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

/** Ô "Doanh nghiệp bị tác động": tên nhấp được mở SCR-15; dữ liệu đã xoá thì chữ thường kèm ghi chú. */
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
    {
      key: 'time',
      title: t('platformAudit.column.time'),
      dataIndex: 'createdAt',
      width: TIME_COLUMN_WIDTH,
      render: (value: string) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(value, { seconds: true })}</span>,
    },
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
  if (showIp) {
    columns.push({
      key: 'ip',
      title: t('platformAudit.column.ip'),
      dataIndex: 'ipAddress',
      render: (value: string | null) => value ?? '—',
    });
  }
  return columns;
}

/** Màn SCR-24: bảng nhật ký thao tác nhạy cảm ở phạm vi nền tảng, có bộ lọc và xuất tệp. */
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
  const tenantText = params.filters.tenant;
  const tenantId = tenantText && /^\d+$/.test(tenantText) ? Number(tenantText) : undefined;
  const rangeValid = isValidLogRange(from, to);

  const filter: PlatformAuditFilter = { from, to, tenantId, action: actions };
  const logs = usePlatformAuditLogs({ ...filter, page: params.page, size: params.size }, rangeValid);
  // Tên doanh nghiệp cho chip lọc lấy từ chính các dòng đang hiện — không gọi thêm máy chủ
  const tenantLabel = logs.data?.items.find((row) => row.tenant?.id === tenantId)?.tenant?.tenantName;
  const columns = useColumns(showIp);

  const chips: FilterChip[] = [];
  if (params.isSet('from') || params.isSet('to')) {
    const fromText = isApiDate(from) ? formatDate(from) : from;
    const toText = isApiDate(to) ? formatDate(to) : to;
    chips.push({
      key: 'range',
      label: t('common:audit.rangeChip', { from: fromText, to: toText }),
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
      <PageHeader title={t('screens.SCR-24')} description={t('platformAudit.description')} />
      <SectionCard>
        <FilterBar
          chips={chips}
          onClearAll={params.clearFilters}
          extra={<ExportButton disabled={!rangeValid} onExport={() => platformAuditApi.exportPlatformAuditLogs(filter)} />}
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
          <Flex align="center" gap={token.marginXS} style={{ height: token.controlHeight }}>
            <Switch size="small" checked={showIp} onChange={setShowIp} aria-label={t('common:audit.showIp')} />
            <Typography.Text>{t('common:audit.showIp')}</Typography.Text>
          </Flex>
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
            expandable={{
              rowExpandable: (row) => Boolean(row.detail),
              expandedRowRender: (row) => (
                <Flex vertical gap={token.marginXXS} style={{ paddingInlineStart: token.paddingLG }}>
                  <Typography.Text type="secondary">{t('platformAudit.column.detail')}</Typography.Text>
                  <Typography.Text>{row.detail}</Typography.Text>
                </Flex>
              ),
            }}
          />
        ) : (
          <Alert type="error" showIcon message={t('common:audit.rangeInvalid')} />
        )}
      </SectionCard>
    </PageContainer>
  );
}
