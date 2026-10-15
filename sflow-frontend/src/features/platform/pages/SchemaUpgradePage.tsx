/**
 * SCR-22 · Nâng cấp cấu trúc dữ liệu · FR-08 · EP-03-34 → 36
 *
 * Đưa cấu trúc vùng dữ liệu của nhiều tenant lên phiên bản mới (02 SCR-22). Nguyên tắc sống còn: một tenant lỗi không làm
 * hỏng các tenant còn lại — tenant lỗi giữ nguyên phiên bản cũ kèm thông điệp cụ thể (BR-06, FR-08 kịch bản 2).
 * Ô chọn chỉ bật với tenant thấp hơn bản mới nhất và `ACTIVE` / `SUSPENDED`; tenant chưa khởi tạo xong hiện mờ.
 * *Chạy nâng cấp (N)* hỏi xác nhận kèm danh sách tên → máy chủ chạy TUẦN TỰ; trang hỏi kết quả mỗi 2 giây, mỗi dòng một
 * chỉ báo riêng (chờ · đang chạy · xong · lỗi), nút khoá tới khi xong. Dòng lỗi có *Xem chi tiết lỗi* và *Chạy lại* (thêm
 * dòng kết quả mới). Bộ lọc mặc định *Cần nâng cấp*; sắp tenant cần nâng cấp lên trước, phiên bản cũ nhất lên đầu.
 * Mở kèm `?tenantId=` (từ SCR-15) thì chọn sẵn tenant đó nếu đủ điều kiện.
 */
import { CheckCircleTwoTone } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { App, Button, Empty, Flex, Radio, Result, Space, Table, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { QueryStateView } from '@/components/feedback/QueryStateView';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { TENANT_STATUS_TONE } from '@/components/status/statusTones';
import { pathOf } from '@/config/screens';
import { queryKeys } from '@/lib/query/queryKeys';

import { useSchemaVersions, useStartSchemaUpgrade, useUpgradeRun } from '../api/operationsQueries';
import { UpgradeResultCell } from '../components/UpgradeResultCell';
import type { SchemaTenantRow, SchemaUpgradeRow } from '../types/operations';

/** Bốn bộ lọc của màn (02 SCR-22 mục d). */
type VersionFilter = 'ALL' | 'OUTDATED' | 'CURRENT' | 'FAILED';
const VERSION_FILTERS: readonly VersionFilter[] = ['OUTDATED', 'ALL', 'CURRENT', 'FAILED'];
/** Trạng thái tenant được chọn để nâng cấp (02 SCR-22 mục d). */
const SELECTABLE_STATUSES = ['ACTIVE', 'SUSPENDED'];
/** Độ mờ của dòng tenant chưa khởi tạo xong. */
const MUTED_ROW_OPACITY = 0.55;

/** So hai phiên bản dạng số; `null` (chưa khởi tạo xong) nhỏ nhất. */
function versionNumber(version: string | null): number {
  return Number(version ?? 0);
}

/** `true` khi tenant đã khởi tạo xong nhưng thấp hơn phiên bản đích. */
function isOutdated(row: SchemaTenantRow, target: string): boolean {
  return row.schemaVersion !== null && versionNumber(row.schemaVersion) < versionNumber(target);
}

/** `true` khi tenant được tích chọn để nâng cấp. */
function isSelectable(row: SchemaTenantRow, target: string): boolean {
  return isOutdated(row, target) && SELECTABLE_STATUSES.includes(row.tenantStatus);
}

/** `true` khi dòng thoả bộ lọc đang chọn. */
function matchesFilter(row: SchemaTenantRow, target: string, filter: VersionFilter): boolean {
  switch (filter) {
    case 'ALL':
      return true;
    case 'OUTDATED':
      return isOutdated(row, target);
    case 'CURRENT':
      return row.schemaVersion === target;
    case 'FAILED':
      return row.lastRun?.status === 'FAILED';
  }
}

/** Thứ tự hiển thị: cần nâng cấp lên trước, trong đó phiên bản cũ nhất lên đầu; còn lại theo tên (02 SCR-22 mục g). */
function displayOrder(target: string) {
  return (a: SchemaTenantRow, b: SchemaTenantRow): number => {
    const outdatedFirst = Number(isOutdated(b, target)) - Number(isOutdated(a, target));
    if (outdatedFirst !== 0) return outdatedFirst;
    const olderFirst = versionNumber(a.schemaVersion) - versionNumber(b.schemaVersion);
    if (olderFirst !== 0) return olderFirst;
    return a.tenantName.localeCompare(b.tenantName, 'vi');
  };
}

/** Lần chạy đang theo dõi trên màn: mã lần chạy và các tenant đã gửi đi theo đúng thứ tự. */
interface TrackedRun {
  /** Mã lần chạy từ EP-03-35. */
  runCode: string;
  /** Khoá các tenant đã gửi đi chạy. */
  tenantIds: number[];
}

/** Màn SCR-22: phiên bản cấu trúc của từng tenant và chạy nâng cấp hàng loạt, lỗi không lan. */
export function SchemaUpgradePage() {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const versions = useSchemaVersions();
  const startUpgrade = useStartSchemaUpgrade();
  const [filter, setFilter] = useState<VersionFilter>('OUTDATED');
  const [selected, setSelected] = useState<number[] | null>(null);
  const [tracked, setTracked] = useState<TrackedRun | null>(null);
  const run = useUpgradeRun(tracked?.runCode ?? null, tracked?.tenantIds.length ?? 0);

  const target = versions.data?.targetVersion ?? '';
  const allRows = useMemo(() => [...(versions.data?.tenants ?? [])].sort(displayOrder(target)), [versions.data, target]);
  const selectableIds = allRows.filter((row) => isSelectable(row, target)).map((row) => row.tenantId);

  // Chọn sẵn tenant đến từ SCR-15 (`?tenantId=`) — chỉ lần đầu, khi người dùng chưa tự chọn gì
  const preselectedId = Number(searchParams.get('tenantId'));
  const selectedIds = selected ?? (selectableIds.includes(preselectedId) ? [preselectedId] : []);

  const runRows = run.data?.items ?? [];
  const runRowByTenant = new Map(runRows.map((row) => [row.tenantId, row]));
  const runFinished = tracked !== null && runRows.length >= tracked.tenantIds.length && runRows.every((row) => row.status !== 'RUNNING');
  const isRunning = tracked !== null && !runFinished;

  // Lần chạy xong: tải lại phiên bản và chuông cảnh báo (lần chạy có tenant lỗi sinh cảnh báo mới)
  useEffect(() => {
    if (!runFinished) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.operations.schemaVersions });
    void queryClient.invalidateQueries({ queryKey: queryKeys.notification.all });
  }, [runFinished, queryClient]);

  /** Gửi danh sách tenant đi chạy và bắt đầu theo dõi kết quả. */
  const launch = (tenantIds: number[]) => {
    startUpgrade.mutate(tenantIds, {
      onSuccess: ({ runCode }) => {
        setTracked({ runCode, tenantIds });
        setSelected([]);
      },
    });
  };

  /** *Chạy nâng cấp*: hỏi xác nhận kèm danh sách tên tenant sẽ chạy (02 SCR-22 mục e). */
  const confirmRun = () => {
    const names = allRows.filter((row) => selectedIds.includes(row.tenantId)).map((row) => row.tenantName);
    const orderedIds = allRows.filter((row) => selectedIds.includes(row.tenantId)).map((row) => row.tenantId);
    modal.confirm({
      title: t('upgrades.confirmTitle', { n: names.length, version: target }),
      content: (
        <ul style={{ paddingInlineStart: token.paddingLG, marginBottom: 0 }}>
          {names.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      ),
      okText: t('upgrades.run', { n: names.length }),
      cancelText: t('common:action.cancel'),
      onOk: () => launch(orderedIds),
    });
  };

  /** Kết quả hiện ở cột cuối: dòng của lần chạy đang theo dõi nếu tenant nằm trong đó, không thì lần chạy gần nhất. */
  const resultOf = (row: SchemaTenantRow): { run: SchemaUpgradeRow | null; queued: boolean } => {
    const isInTrackedRun = tracked?.tenantIds.includes(row.tenantId) ?? false;
    if (!isInTrackedRun) return { run: row.lastRun, queued: false };
    const tracking = runRowByTenant.get(row.tenantId) ?? null;
    return { run: tracking, queued: tracking === null };
  };

  const columns: ColumnsType<SchemaTenantRow> = [
    {
      key: 'tenant',
      title: t('upgrades.column.tenant'),
      render: (_value, row) => (
        <Flex vertical>
          <TransitionLink to={`${pathOf('SCR-15', { tenantId: row.tenantId })}?tab=connection`}>{row.tenantName}</TransitionLink>
          <Space size={token.marginXXS}>
            <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
              {row.tenantCode}
            </Typography.Text>
            <StatusTag tone={TENANT_STATUS_TONE[row.tenantStatus]}>{t(`tenantStatus.${row.tenantStatus}`)}</StatusTag>
          </Space>
        </Flex>
      ),
    },
    {
      key: 'current',
      title: t('upgrades.column.current'),
      render: (_value, row) =>
        row.schemaVersion === null ? (
          <Typography.Text type="secondary">{t('upgrades.notProvisioned')}</Typography.Text>
        ) : (
          <span style={{ fontFamily: token.fontFamilyCode }}>V{row.schemaVersion}</span>
        ),
    },
    {
      key: 'target',
      title: t('upgrades.column.target'),
      render: (_value, row) =>
        isOutdated(row, target) ? <span style={{ fontFamily: token.fontFamilyCode }}>V{target}</span> : <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      key: 'result',
      title: t('upgrades.column.result'),
      render: (_value, row) => {
        const { run: result, queued } = resultOf(row);
        const canRetry = result?.status === 'FAILED' && isSelectable(row, target);
        return (
          <UpgradeResultCell
            run={result}
            queued={queued}
            onRetry={canRetry ? () => launch([row.tenantId]) : undefined}
            retryDisabled={isRunning || startUpgrade.isPending}
          />
        );
      },
    },
  ];

  const visibleRows = allRows.filter((row) => matchesFilter(row, target, filter));
  const outdatedCount = allRows.filter((row) => isOutdated(row, target)).length;
  const currentCount = allRows.filter((row) => row.schemaVersion === target).length;
  const allCurrent = versions.data !== undefined && outdatedCount === 0;

  let tableOrEmpty;
  if (allCurrent && filter === 'OUTDATED') {
    tableOrEmpty = (
      <Result icon={<CheckCircleTwoTone twoToneColor={token.colorSuccess} />} title={t('upgrades.allCurrent', { version: target })} />
    );
  } else if (visibleRows.length === 0) {
    tableOrEmpty = <Empty description={t('upgrades.emptyFiltered')} />;
  } else {
    tableOrEmpty = (
      <Table<SchemaTenantRow>
        rowKey="tenantId"
        size="middle"
        pagination={false}
        columns={columns}
        dataSource={visibleRows}
        // Tenant chưa khởi tạo xong hiện mờ, không chọn được (02 SCR-22 mục f)
        onRow={(row) => ({ style: row.schemaVersion === null ? { opacity: MUTED_ROW_OPACITY } : undefined })}
        rowSelection={{
          selectedRowKeys: selectedIds,
          onChange: (keys) => setSelected(keys.map(Number)),
          getCheckboxProps: (row) => ({ disabled: !isSelectable(row, target) || isRunning, 'aria-label': row.tenantName }),
        }}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-22')} description={t('upgrades.description')} />
      <QueryStateView isLoading={versions.isLoading} error={versions.error} onRetry={() => void versions.refetch()}>
        <SectionCard>
          <Flex vertical gap={token.margin}>
            <Typography.Text>
              {t('upgrades.latest')} <Typography.Text strong style={{ fontFamily: token.fontFamilyCode }}>V{target}</Typography.Text>
            </Typography.Text>
            <Typography.Text data-testid="upgrade-summary">
              {t('upgrades.summary', { total: allRows.length, current: currentCount, outdated: outdatedCount, version: target })}
            </Typography.Text>
            <Flex justify="space-between" align="center" wrap gap={token.marginSM}>
              <Radio.Group
                optionType="button"
                aria-label={t('upgrades.filterLabel')}
                value={filter}
                onChange={(event) => setFilter(event.target.value as VersionFilter)}
                options={VERSION_FILTERS.map((value) => ({ value, label: t(`upgrades.filter.${value}`) }))}
              />
              <Space wrap>
                {selectableIds.length > 0 ? (
                  <Button disabled={isRunning} onClick={() => setSelected(selectableIds)}>
                    {t('upgrades.selectAll')}
                  </Button>
                ) : null}
                <Button
                  type="primary"
                  disabled={selectedIds.length === 0 || isRunning}
                  loading={startUpgrade.isPending || isRunning}
                  onClick={confirmRun}
                >
                  {t('upgrades.run', { n: selectedIds.length })}
                </Button>
              </Space>
            </Flex>
            {tableOrEmpty}
          </Flex>
        </SectionCard>
      </QueryStateView>
    </PageContainer>
  );
}
