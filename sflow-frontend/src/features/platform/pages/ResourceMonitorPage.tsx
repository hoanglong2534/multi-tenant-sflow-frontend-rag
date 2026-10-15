/**
 * SCR-21 · Giám sát tài nguyên theo tenant · FR-07 · EP-03-32, EP-03-33, EP-03-01
 *
 * Một bảng duy nhất đặt bảy hạn mức của mọi tenant cạnh mức đã dùng (02 SCR-21). Kỳ thống kê chọn theo tháng (không vượt
 * tháng hiện tại); lọc theo tên/mã, gói (chọn nhiều) và mức: Tất cả · Sắp chạm (≥ 90 %) · Đã vượt (FR-07 kịch bản 2).
 * Mặc định sắp theo tỷ lệ cao nhất trong bảy hạn mức, giảm dần; nhấp tiêu đề cột để sắp theo cột đó. Nhấp tên doanh nghiệp
 * mở SCR-15 tab Mức sử dụng. Dòng vượt hạn mức có *Đề xuất nâng gói* → SCR-16 điền sẵn gói nhỏ nhất đủ dùng; không gói nào
 * đủ → MSG-69. Chân bảng đếm số doanh nghiệp đã vượt, sắp chạm. Bốn trạng thái rỗng theo mục f.
 */
import { CheckCircleTwoTone } from '@ant-design/icons';
import { Button, DatePicker, Empty, Flex, Radio, Result, Select, Switch, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { SortOrder } from 'antd/es/table/interface';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { layoutSize } from '@/lib/theme/tokens';
import { formatDateTime } from '@/utils/format/dateTime';

import { useUsages } from '../api/operationsQueries';
import { operationsApi } from '../api/operationsApi';
import { useActivePackages } from '../api/platformQueries';
import { suggestPackage } from '../components/packageSuggestion';
import { UsageCell } from '../components/UsageCell';
import { QUOTA_KEYS, type QuotaKey } from '../types/package';
import type { UsageFilter, UsageLevelFilter, UsageRow } from '../types/operations';

/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { month: 'text', q: 'text', pkg: 'list', level: 'text', sort: 'text' } as const;
const LEVELS: readonly UsageLevelFilter[] = ['ALL', 'NEAR', 'EXCEEDED'];
/** Cách sắp mặc định: tenant nguy cấp nhất lên đầu (02 SCR-21 mục g). */
const DEFAULT_SORT = 'maxPercent,desc';
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Quá mức này (phần trăm) là vượt hạn mức — dòng có nút *Đề xuất nâng gói*. */
const FULL_PERCENT = 100;
/** Bề rộng cột tên doanh nghiệp — tên pháp lý thường dài. */
const TENANT_COLUMN_WIDTH = 220;

/** Tháng hiện tại dạng `yyyy-MM`. */
function thisMonth(): string {
  return dayjs().format('YYYY-MM');
}

/** `true` khi chuỗi là một mức lọc hợp lệ. */
function isLevel(value: string | undefined): value is UsageLevelFilter {
  return value !== undefined && (LEVELS as readonly string[]).includes(value);
}

/** Thứ tự sắp antd của một cột, đọc từ tham số `sort` trên địa chỉ trang. */
function sortOrderOf(sort: string, columnKey: string): SortOrder {
  const [field, direction] = sort.split(',');
  if (field !== columnKey) return null;
  return direction === 'asc' ? 'ascend' : 'descend';
}

/** Các cột của bảng giám sát; cột cập nhật lần cuối chỉ có khi bật `showUpdatedAt`. */
function useColumns(sort: string, showUpdatedAt: boolean, onSuggest: (row: UsageRow) => void): ColumnsType<UsageRow> {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const quotaColumns: ColumnsType<UsageRow> = QUOTA_KEYS.map((key: QuotaKey) => ({
    key,
    title: t(`quota.short.${key}`),
    sorter: true,
    sortOrder: sortOrderOf(sort, key),
    render: (_value: unknown, row: UsageRow) => <UsageCell quotaKey={key} metric={row.metrics[key]} />,
  }));
  const columns: ColumnsType<UsageRow> = [
    {
      key: 'tenantName',
      title: t('monitoring.column.tenant'),
      width: TENANT_COLUMN_WIDTH,
      fixed: 'left',
      sorter: true,
      sortOrder: sortOrderOf(sort, 'tenantName'),
      render: (_value, row) => (
        <Flex vertical>
          <TransitionLink to={`${pathOf('SCR-15', { tenantId: row.tenantId })}?tab=usage`}>{row.tenantName}</TransitionLink>
          {/* Gói đặt chung ô với doanh nghiệp để bảy cột hạn mức và cột thao tác vừa khung 1440 px */}
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            {row.tenantCode} · {t('monitoring.packageLine', { name: row.packageName })}
          </Typography.Text>
        </Flex>
      ),
    },
    ...quotaColumns,
    {
      key: 'maxPercent',
      title: t('monitoring.column.maxPercent'),
      sorter: true,
      sortOrder: sortOrderOf(sort, 'maxPercent'),
      render: (_value, row) => (row.maxPercent === null ? '—' : `${row.maxPercent}%`),
    },
  ];
  if (showUpdatedAt) {
    columns.push({
      key: 'updatedAt',
      title: t('monitoring.column.updatedAt'),
      render: (_value, row) => formatDateTime(row.updatedAt),
    });
  }
  columns.push({
    key: 'actions',
    title: t('monitoring.column.actions'),
    // Ghim phải: bảng rộng cuộn ngang mà nút *Đề xuất nâng gói* vẫn luôn thấy
    fixed: 'right',
    render: (_value, row) =>
      (row.maxPercent ?? 0) > FULL_PERCENT ? (
        <Button size="small" onClick={() => onSuggest(row)}>
          {t('monitoring.suggestUpgrade')}
        </Button>
      ) : null,
  });
  return columns;
}

/** Màn SCR-21: bảng mức sử dụng của mọi tenant so với hạn mức gói. */
export function ResourceMonitorPage() {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const notify = useNotify();
  const [showUpdatedAt, setShowUpdatedAt] = useState(false);
  const defaults = useMemo(() => ({ month: thisMonth(), level: 'ALL' }), []);
  const params = useTableParams(FILTERS, { defaults });

  const monthParam = params.filters.month ?? defaults.month;
  const month = MONTH_PATTERN.test(monthParam) ? monthParam : defaults.month;
  const level = isLevel(params.filters.level) ? params.filters.level : 'ALL';
  const packageIds = params.filters.pkg.map(Number).filter(Number.isInteger);
  const sort = params.filters.sort ?? DEFAULT_SORT;
  const filter: UsageFilter = { month, level, packageId: packageIds, q: params.filters.q };
  const usages = useUsages({ ...filter, page: params.page, size: params.size, sort: [sort] });
  const packages = useActivePackages();

  /** *Đề xuất nâng gói*: gói nhỏ nhất đủ mức dùng → SCR-16 kiểu đổi gói; không có → MSG-69. */
  const onSuggest = (row: UsageRow) => {
    const suggested = suggestPackage(row.packageId, row.metrics, packages.data?.items ?? []);
    if (!suggested) {
      notify.show({ code: 'MSG-69' });
      return;
    }
    navigate(`${pathOf('SCR-16', { tenantId: row.tenantId })}?packageId=${suggested.id}`);
  };
  const columns = useColumns(sort, showUpdatedAt, onSuggest);

  const packageOptions = (packages.data?.items ?? []).map((item) => ({ value: item.id, label: item.packageName }));
  const chips: FilterChip[] = [];
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }
  for (const id of packageIds) {
    const name = packageOptions.find((option) => option.value === id)?.label ?? `#${id}`;
    chips.push({ key: `pkg-${id}`, label: name, onRemove: () => params.setFilters({ pkg: packageIds.filter((value) => value !== id).map(String) }) });
  }

  const summary = usages.data?.summary;
  const hasPeriodData = summary?.periodHasData ?? true;
  const total = usages.data?.meta.totalElements ?? 0;
  const otherFiltersSet = Boolean(params.filters.q) || packageIds.length > 0;
  const noneExceeded = usages.data !== undefined && level === 'EXCEEDED' && total === 0 && !otherFiltersSet;

  let body;
  if (!hasPeriodData) {
    body = (
      <Empty description={t('monitoring.emptyPeriod', { month })}>
        <Button onClick={() => params.setFilters({ month: undefined })}>{t('monitoring.toThisMonth')}</Button>
      </Empty>
    );
  } else if (noneExceeded) {
    // Rỗng do lọc "Đã vượt" là trạng thái TỐT — hiện tích xanh, không phải hình rỗng (02 SCR-21 mục f)
    body = <Result icon={<CheckCircleTwoTone twoToneColor={token.colorSuccess} />} title={t('monitoring.noneExceeded')} />;
  } else {
    body = (
      <ServerTable<UsageRow>
        rowKey="tenantId"
        size="middle"
        scroll={{ x: 'max-content' }}
        columns={columns}
        page={usages.data}
        loading={usages.isFetching}
        error={usages.error}
        onRetry={() => void usages.refetch()}
        onPageChange={params.setPage}
        onSortChange={(next) => params.setFilters({ sort: next })}
        emptyText={t('monitoring.emptyTenants')}
        isFiltered={params.isFiltered}
        onClearFilters={params.clearFilters}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-21')} description={t('monitoring.description')} />
      <SectionCard>
        <FilterBar
          chips={chips}
          onClearAll={params.clearFilters}
          extra={<ExportButton onExport={() => operationsApi.exportUsages(filter)} />}
        >
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="usage-period">{t('monitoring.period')}</label>
            <DatePicker
              id="usage-period"
              picker="month"
              format="MM/YYYY"
              allowClear={false}
              value={dayjs(`${month}-01`)}
              disabledDate={(current) => current.isAfter(dayjs(), 'month')}
              onChange={(value) => params.setFilters({ month: value ? value.format('YYYY-MM') : undefined })}
            />
          </Flex>
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('monitoring.searchPlaceholder')}
            ariaLabel={t('monitoring.searchPlaceholder')}
          />
          <Select<number[]>
            mode="multiple"
            allowClear
            maxTagCount="responsive"
            aria-label={t('monitoring.filterPackage')}
            placeholder={t('monitoring.filterPackage')}
            value={packageIds}
            onChange={(value) => params.setFilters({ pkg: value.map(String) })}
            options={packageOptions}
            style={{ minWidth: layoutSize.filterSelectWidth }}
          />
          <Radio.Group
            optionType="button"
            aria-label={t('monitoring.filterLevel')}
            value={level}
            onChange={(event) => params.setFilters({ level: event.target.value === 'ALL' ? undefined : String(event.target.value) })}
            options={LEVELS.map((value) => ({ value, label: t(`monitoring.level.${value}`) }))}
          />
          <Flex align="center" gap={token.marginXS} style={{ height: token.controlHeight }}>
            <Switch size="small" checked={showUpdatedAt} onChange={setShowUpdatedAt} aria-label={t('monitoring.showUpdatedAt')} />
            <Typography.Text>{t('monitoring.showUpdatedAt')}</Typography.Text>
          </Flex>
        </FilterBar>
        {body}
        {summary && hasPeriodData ? (
          <Typography.Paragraph style={{ marginTop: token.margin, marginBottom: 0 }} data-testid="usage-summary">
            {t('monitoring.summary', { exceeded: summary.exceededCount, near: summary.nearCount })}
          </Typography.Paragraph>
        ) : null}
      </SectionCard>
    </PageContainer>
  );
}
