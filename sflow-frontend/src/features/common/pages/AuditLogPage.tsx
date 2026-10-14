/**
 * SCR-38 · Nhật ký hoạt động tenant (Rút gọn) · FR-77 · EP-02-01, EP-02-02 · quyền AUDIT_VIEW
 *
 * Theo 02 SCR-38 + Khuôn CRUD chuẩn §13.4, với ngoại lệ của màn: không Thêm/Sửa/Xoá (bảng chỉ ghi thêm — BR-52), sắp cố định
 * mới nhất trên cùng, không ô tìm kiếm tự do. Lọc theo khoảng ngày (mặc định 7 ngày, tối đa 12 tháng), người thực hiện,
 * loại thao tác (chọn nhiều). Mở rộng một dòng để xem nội dung thay đổi *trước → sau*. Đối tượng còn tồn tại thì nhấp mở màn
 * tương ứng; đã bị xoá thì nhãn không nhấp được, dòng vẫn giữ. Cột địa chỉ truy cập ẩn, bật được. Xuất tệp đúng bộ lọc.
 * Chỉ thấy nhật ký của tenant mình — bảo đảm bởi ranh giới vùng dữ liệu ở máy chủ, không bởi điều kiện lọc ở đây.
 */
import { Alert, Avatar, DatePicker, Flex, Select, Switch, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { UserPicker } from '@/components/form/UserPicker';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag, type StatusTone } from '@/components/status/StatusTag';
import { pathOf, screenOf, type ScreenCode } from '@/config/screens';
import { checkAccess, useAccessSnapshot } from '@/hooks/usePermission';
import { useTenantCode } from '@/hooks/useTenantCode';
import { layoutSize } from '@/lib/theme/tokens';
import { AUDIT_ACTIONS, type AuditAction } from '@/types/enums';
import { formatDate, formatDateTime, toApiDate } from '@/utils/format/dateTime';

import { auditApi } from '../api/auditApi';
import { useAuditLogs } from '../api/auditQueries';
import type { AuditActor, AuditLogFilter, AuditLogRow } from '../types/audit';

/** Khoảng mặc định khi mở màn: 7 ngày gần nhất, tính cả hôm nay (02 SCR-38 mục d). */
const DEFAULT_RANGE_DAYS = 7;
/** Khoảng tra cứu tối đa — bằng thời hạn giữ nhật ký (NFR-42). */
const MAX_RANGE_MONTHS = 12;
/** Đủ rộng cho `dd/MM/yyyy HH:mm:ss` với chữ số đều nhau. */
const TIME_COLUMN_WIDTH = 190;
const DAY_MS = 86_400_000;
/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { from: 'text', to: 'text', actor: 'text', action: 'list' } as const;
const API_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Sắc thái nhãn theo mức nhạy cảm: an ninh đỏ · đổi cấu hình vàng · quản lý tài khoản xanh dương · phiên, dọn nhật ký xám. */
const ACTION_TONE: Record<AuditAction, StatusTone> = {
  LOGIN: 'neutral',
  LOGOUT: 'neutral',
  USER_CREATE: 'info',
  USER_IMPORT: 'info',
  USER_LOCK: 'error',
  USER_RESET_PASSWORD: 'error',
  USER_EXPORT_DATA: 'info',
  USER_ANONYMIZE: 'error',
  ROLE_CHANGE: 'warning',
  PERMISSION_CHANGE: 'warning',
  ORG_CHANGE: 'warning',
  FORM_PUBLISH: 'warning',
  WORKFLOW_CHANGE: 'warning',
  BRANDING_CHANGE: 'warning',
  LLM_KEY_CHANGE: 'warning',
  LLM_KEY_INVALID: 'error',
  LOG_PURGE: 'neutral',
};

/** Màn mở khi nhấp đối tượng bị tác động, theo loại đối tượng (02 SCR-38 mục e, h). */
const TARGET_SCREEN: Record<string, (id: string) => { code: ScreenCode; params: Record<string, string> }> = {
  USER: (id) => ({ code: 'SCR-36', params: { userId: id } }),
  ROLE: (id) => ({ code: 'SCR-34', params: { roleId: id } }),
  DEPARTMENT: () => ({ code: 'SCR-31', params: {} }),
  FORM: () => ({ code: 'SCR-40', params: {} }),
  WORKFLOW: () => ({ code: 'SCR-45', params: {} }),
  TENANT_SETTINGS: () => ({ code: 'SCR-37', params: {} }),
};

function isAuditAction(value: string): value is AuditAction {
  return (AUDIT_ACTIONS as readonly string[]).includes(value);
}

/** Chữ cái đầu của tên (từ cuối trong họ tên tiếng Việt) — hiện trong ảnh đại diện nhỏ. */
function initialOf(fullName: string): string {
  const lastWord = fullName.trim().split(/\s+/).at(-1) ?? '';
  return lastWord.charAt(0).toUpperCase();
}

/** `true` khi khoảng ngày đúng dạng, ngày đầu không sau ngày cuối, và dài tối đa 12 tháng (02 SCR-38 mục d). */
function isValidRange(from: string, to: string): boolean {
  if (!API_DATE.test(from) || !API_DATE.test(to) || from > to) {
    return false;
  }
  const latestAllowedEnd = dayjs(from).add(MAX_RANGE_MONTHS, 'month');
  return !dayjs(to).isAfter(latestAllowedEnd);
}

/** Ô "Người thực hiện": ảnh nhỏ + họ tên, hoặc chữ "Hệ thống" khi do hệ thống tự chạy. */
function ActorCell({ actor }: { actor: AuditActor | null }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  if (!actor) {
    return (
      <Typography.Text type="secondary" italic>
        {t('audit.system')}
      </Typography.Text>
    );
  }
  return (
    <Flex align="center" gap={token.marginXS}>
      <Avatar size="small" style={{ background: token.colorPrimaryBg, color: token.colorPrimary, flex: 'none' }}>
        {initialOf(actor.fullName)}
      </Avatar>
      <span>{actor.fullName}</span>
    </Flex>
  );
}

/** Ô "Đối tượng bị tác động": tên (nhấp được nếu còn tồn tại và có quyền mở) + loại đối tượng. */
function TargetCell({ row, tenantCode }: { row: AuditLogRow; tenantCode: string }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const access = useAccessSnapshot();
  if (!row.targetType) {
    return <Typography.Text type="secondary">—</Typography.Text>;
  }
  const typeLabel = t(`audit.targetType.${row.targetType}`, { defaultValue: row.targetType });
  const secondaryStyle = { fontSize: token.fontSizeSM };

  if (!row.targetLabel) {
    return (
      <Flex vertical>
        <Typography.Text type="secondary">{t('audit.deletedTarget')}</Typography.Text>
        <Typography.Text type="secondary" style={secondaryStyle}>
          {typeLabel} · {row.targetId}
        </Typography.Text>
      </Flex>
    );
  }

  const target = row.targetId ? TARGET_SCREEN[row.targetType]?.(row.targetId) : undefined;
  const canOpen = target !== undefined && !checkAccess(screenOf(target.code).access, access);
  return (
    <Flex vertical>
      {canOpen ? (
        <TransitionLink to={pathOf(target.code, { ...target.params, tenantCode }, 'tenant')}>{row.targetLabel}</TransitionLink>
      ) : (
        <Typography.Text>{row.targetLabel}</Typography.Text>
      )}
      <Typography.Text type="secondary" style={secondaryStyle}>
        {typeLabel}
      </Typography.Text>
    </Flex>
  );
}

/** Các cột của bảng nhật ký; cột địa chỉ truy cập chỉ có khi bật `showIp`. */
function useAuditColumns(tenantCode: string, showIp: boolean): ColumnsType<AuditLogRow> {
  const { t } = useTranslation('common');
  const columns: ColumnsType<AuditLogRow> = [
    {
      key: 'time',
      title: t('audit.column.time'),
      dataIndex: 'createdAt',
      width: TIME_COLUMN_WIDTH,
      render: (value: string) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(value, { seconds: true })}</span>,
    },
    {
      key: 'actor',
      title: t('audit.column.actor'),
      render: (_value, row) => <ActorCell actor={row.actor} />,
    },
    {
      key: 'action',
      title: t('audit.column.action'),
      dataIndex: 'action',
      render: (action: AuditAction) => <StatusTag tone={ACTION_TONE[action]}>{t(`audit.action.${action}`)}</StatusTag>,
    },
    {
      key: 'target',
      title: t('audit.column.target'),
      render: (_value, row) => <TargetCell row={row} tenantCode={tenantCode} />,
    },
  ];
  if (showIp) {
    columns.push({
      key: 'ip',
      title: t('audit.column.ip'),
      dataIndex: 'ipAddress',
      render: (value: string | null) => value ?? '—',
    });
  }
  return columns;
}

/** Màn SCR-38: bảng nhật ký thao tác nhạy cảm của tenant, có bộ lọc và xuất tệp. */
export function AuditLogPage() {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const tenantCode = useTenantCode() ?? '';
  const [showIp, setShowIp] = useState(false);

  // Khoảng mặc định chốt một lần khi mở màn — không trượt theo giờ trong lúc người dùng đang xem
  const defaults = useMemo(() => {
    const today = new Date();
    const firstDay = new Date(today.getTime() - (DEFAULT_RANGE_DAYS - 1) * DAY_MS);
    return { from: toApiDate(firstDay), to: toApiDate(today) };
  }, []);
  const params = useTableParams(FILTERS, { defaults });
  const from = params.filters.from ?? defaults.from;
  const to = params.filters.to ?? defaults.to;
  const actions = params.filters.action.filter(isAuditAction);
  const actorText = params.filters.actor;
  const actorId = actorText && /^\d+$/.test(actorText) ? Number(actorText) : undefined;
  const rangeValid = isValidRange(from, to);

  const filter: AuditLogFilter = { from, to, actorUserId: actorId, action: actions };
  const logs = useAuditLogs({ ...filter, page: params.page, size: params.size }, rangeValid);
  const actorLabel = logs.data?.items.find((row) => row.actor?.id === actorId)?.actor?.fullName;
  const columns = useAuditColumns(tenantCode, showIp);

  const chips: FilterChip[] = [];
  if (params.isSet('from') || params.isSet('to')) {
    const fromText = API_DATE.test(from) ? formatDate(from) : from;
    const toText = API_DATE.test(to) ? formatDate(to) : to;
    chips.push({
      key: 'range',
      label: t('audit.rangeChip', { from: fromText, to: toText }),
      onRemove: () => params.setFilters({ from: undefined, to: undefined }),
    });
  }
  if (actorId !== undefined) {
    chips.push({
      key: 'actor',
      label: `${t('audit.filterActor')}: ${actorLabel ?? `#${actorId}`}`,
      onRemove: () => params.setFilters({ actor: undefined }),
    });
  }
  for (const action of actions) {
    chips.push({
      key: `action-${action}`,
      label: t(`audit.action.${action}`),
      onRemove: () => params.setFilters({ action: actions.filter((value) => value !== action) }),
    });
  }

  const rangeValue: [Dayjs, Dayjs] | null = API_DATE.test(from) && API_DATE.test(to) ? [dayjs(from), dayjs(to)] : null;
  /** Không cho chọn ngày tương lai, và không cho kéo khoảng dài quá 12 tháng tính từ ngày đã chọn trước. */
  const isDateDisabled = (current: Dayjs, info: { from?: Dayjs }) => {
    if (current.isAfter(dayjs(), 'day')) {
      return true;
    }
    if (!info.from) {
      return false;
    }
    return Math.abs(current.diff(info.from, 'month', true)) > MAX_RANGE_MONTHS;
  };

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-38')} description={t('audit.description')} />
      <SectionCard>
        <FilterBar
          chips={chips}
          onClearAll={params.clearFilters}
          extra={<ExportButton disabled={!rangeValid} onExport={() => auditApi.exportAuditLogs(filter)} />}
        >
          <Flex vertical gap={token.marginXXS}>
            <span id="audit-range-filter">{t('audit.filterRange')}</span>
            <DatePicker.RangePicker
              aria-labelledby="audit-range-filter"
              format="DD/MM/YYYY"
              allowClear={false}
              value={rangeValue}
              disabledDate={isDateDisabled}
              onChange={(value) => {
                const [start, end] = value ?? [];
                if (start && end) {
                  params.setFilters({ from: start.format('YYYY-MM-DD'), to: end.format('YYYY-MM-DD') });
                }
              }}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="audit-actor-filter">{t('audit.filterActor')}</label>
            <UserPicker
              id="audit-actor-filter"
              includeInactive
              value={actorId}
              selectedLabel={actorLabel}
              placeholder={t('audit.filterActorPlaceholder')}
              onChange={(value) => params.setFilters({ actor: value === undefined ? undefined : String(value) })}
              width={layoutSize.filterSelectWidth}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="audit-action-filter">{t('audit.filterAction')}</label>
            <Select<AuditAction[]>
              id="audit-action-filter"
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              placeholder={t('audit.filterActionPlaceholder')}
              value={actions}
              onChange={(value) => params.setFilters({ action: value })}
              options={AUDIT_ACTIONS.map((action) => ({ value: action, label: t(`audit.action.${action}`) }))}
              style={{ minWidth: layoutSize.filterSelectWidth }}
            />
          </Flex>
          <Flex align="center" gap={token.marginXS} style={{ height: token.controlHeight }}>
            <Switch size="small" checked={showIp} onChange={setShowIp} aria-label={t('audit.showIp')} />
            <Typography.Text>{t('audit.showIp')}</Typography.Text>
          </Flex>
        </FilterBar>

        {rangeValid ? (
          <ServerTable<AuditLogRow>
            rowKey="id"
            size="middle"
            columns={columns}
            page={logs.data}
            loading={logs.isFetching}
            error={logs.error}
            onRetry={() => void logs.refetch()}
            onPageChange={params.setPage}
            emptyText={t('audit.empty')}
            isFiltered={params.isFiltered}
            onClearFilters={params.clearFilters}
            expandable={{
              rowExpandable: (row) => Boolean(row.detail),
              expandedRowRender: (row) => (
                <Flex vertical gap={token.marginXXS} style={{ paddingInlineStart: token.paddingLG }}>
                  <Typography.Text type="secondary">{t('audit.column.detail')}</Typography.Text>
                  <Typography.Text>{row.detail}</Typography.Text>
                </Flex>
              ),
            }}
          />
        ) : (
          <Alert type="error" showIcon message={t('audit.rangeInvalid')} />
        )}
      </SectionCard>
    </PageContainer>
  );
}
