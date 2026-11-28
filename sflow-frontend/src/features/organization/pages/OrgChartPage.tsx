/**
 * Trang Sơ đồ tổ chức: dựng và xem cây đơn vị, gán trưởng và phó đơn vị. Hai cách xem — Cây (thụt lề, kéo thả đổi đơn vị
 * cha, tìm kiếm tự mở tới nút khớp) và Bảng (phân trang, lọc theo cấp, lọc đơn vị chưa có trưởng). Xuất sơ đồ ra PNG hoặc PDF.
 * Cách xem, từ khoá và bộ lọc nằm trên địa chỉ trang. Dữ liệu lấy qua hook ở organizationQueries.ts.
 */
import { Button, Checkbox, Flex, Result, Segmented, Select, Skeleton, Space, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useSessionStore } from '@/lib/store/sessionStore';

import { useDepartments, useDepartmentTree, useMoveDepartment, useOrgLevels } from '../api/organizationQueries';
import { DeleteDepartmentModal } from '../components/DeleteDepartmentModal';
import { DepartmentFormModal } from '../components/DepartmentFormModal';
import { DepartmentTreeView } from '../components/DepartmentTreeView';
import { branchIds, expandableKeys, findById, keysToReveal } from '../components/departmentTree';
import { OrgChartExportButton } from '../components/OrgChartExportButton';
import type { DepartmentNode, DepartmentRow } from '../types/organization';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { view: 'text', q: 'text', levelId: 'text', withoutManager: 'text' } as const;
/** Bề rộng ô lọc cấp tổ chức. */
const LEVEL_FILTER_WIDTH = 200;

/** Trạng thái hộp biểu mẫu đơn vị: đóng, thêm mới, hoặc sửa một đơn vị. */
type FormState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; department: DepartmentNode };

/** Đọc số nguyên dương từ chuỗi trên địa chỉ; sai thì `undefined`. */
function toPositiveInt(value: string | undefined): number | undefined {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/** Ô số nhân viên: liên kết sang danh sách nhân viên đã lọc khi được xem nhân viên. */
function MemberCountCell({ row, canViewUsers }: { row: DepartmentRow; canViewUsers: boolean }) {
  const { t } = useTranslation('c_org');
  const screenPath = useTenantScreenPath();
  if (!canViewUsers) return <span>{row.memberCount}</span>;
  return (
    <TransitionLink
      to={`${screenPath('SCR-35')}?departmentId=${row.id}`}
      aria-label={t('chart.viewMembers', { n: row.memberCount, name: row.deptName })}
    >
      {row.memberCount}
    </TransitionLink>
  );
}

/** Các cột của chế độ bảng. */
function useColumns(canViewUsers: boolean, canEdit: boolean, onEdit: (row: DepartmentRow) => void, onDelete: (row: DepartmentRow) => void) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const columns: ColumnsType<DepartmentRow> = [
    {
      key: 'deptCode',
      title: t('chart.code'),
      dataIndex: 'deptCode',
      sorter: true,
      render: (value: string) => <span style={{ fontFamily: token.fontFamilyCode }}>{value}</span>,
    },
    { key: 'deptName', title: t('chart.name'), dataIndex: 'deptName', sorter: true },
    { key: 'level', title: t('chart.level'), sorter: true, render: (_value, row) => row.level.levelName },
    { key: 'parent', title: t('chart.parent'), render: (_value, row) => row.parent?.deptName ?? '—' },
    {
      key: 'manager',
      title: t('chart.managerColumn'),
      render: (_value, row) =>
        row.manager ? row.manager.fullName : <Typography.Text type="warning">{t('chart.noManager')}</Typography.Text>,
    },
    { key: 'deputy', title: t('chart.deputyColumn'), render: (_value, row) => row.deputyManager?.fullName ?? '—' },
    {
      key: 'memberCount',
      title: t('chart.members'),
      sorter: true,
      align: 'right',
      render: (_value, row) => <MemberCountCell row={row} canViewUsers={canViewUsers} />,
    },
    { key: 'childCount', title: t('chart.children'), dataIndex: 'childCount', align: 'right' },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      title: t('chart.actions'),
      render: (_value, row) => (
        <Space size="small">
          <Button size="small" onClick={() => onEdit(row)}>
            {t('common:action.edit')}
          </Button>
          <Button size="small" danger onClick={() => onDelete(row)}>
            {t('common:action.delete')}
          </Button>
        </Space>
      ),
    });
  }
  return columns;
}

/** Trang sơ đồ tổ chức của doanh nghiệp. */
export function OrgChartPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const canEdit = usePermission('ORG_EDIT');
  const canViewUsers = usePermission('USER_VIEW');
  const screenPath = useTenantScreenPath();
  const branding = useSessionStore((state) => state.branding);
  const tenantCode = useSessionStore((state) => state.tenantCode);
  const params = useTableParams(FILTERS);
  const isTableView = params.filters.view === 'table';
  const search = params.filters.q ?? '';
  const levelId = toPositiveInt(params.filters.levelId);
  const withoutManager = params.filters.withoutManager === 'true';
  const [sort, setSort] = useState<string | undefined>();

  const levelsQuery = useOrgLevels();
  const treeQuery = useDepartmentTree();
  const tableQuery = useDepartments(
    { page: params.page, size: params.size, q: search, levelId, withoutManager, sort: sort ? [sort] : undefined },
    isTableView,
  );
  const moveDepartment = useMoveDepartment();
  const [formState, setFormState] = useState<FormState>({ mode: 'closed' });
  const [deleting, setDeleting] = useState<DepartmentNode | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);

  const tree = useMemo(() => treeQuery.data ?? [], [treeQuery.data]);
  const levels = levelsQuery.data ?? [];
  const hasLevels = levels.length > 0;
  // Chỉ khoá nút thêm khi đã tải xong mà thật sự chưa có cấp nào — không khoá trong lúc đang tải
  const isMissingLevels = levelsQuery.isSuccess && !hasLevels;
  const reveal = useMemo(() => keysToReveal(tree, search), [tree, search]);

  // Lần đầu có cây thì mở hết; gõ từ khoá thì mở thêm tới các nút khớp
  const [treeLoadedOnce, setTreeLoadedOnce] = useState(false);
  useEffect(() => {
    if (treeLoadedOnce || tree.length === 0) return;
    setExpandedKeys(expandableKeys(tree));
    setTreeLoadedOnce(true);
  }, [tree, treeLoadedOnce]);
  useEffect(() => {
    if (search.trim() === '') return;
    setExpandedKeys((current) => [...new Set([...current, ...reveal.keys])]);
  }, [search, reveal]);

  /** Bảng trả dòng phẳng — tìm lại nút cây tương ứng để mở hộp sửa, xoá với đủ số liệu. */
  const nodeOfRow = (row: DepartmentRow) => findById(tree, row.id);
  const openEdit = (department: DepartmentNode | null) => department && setFormState({ mode: 'edit', department });
  const columns = useColumns(
    canViewUsers,
    canEdit,
    (row) => openEdit(nodeOfRow(row)),
    (row) => setDeleting(nodeOfRow(row)),
  );

  /** Kéo thả: đơn vị chuyển sang cha mới, cấp tự thành cấp liền sau cấp của cha mới. */
  const moveTo = (department: DepartmentNode, newParent: DepartmentNode) => {
    if (department.parent?.id === newParent.id) return;
    const nextLevel = levels.find((level) => level.levelOrder === newParent.level.levelOrder + 1);
    // Không còn cấp phía sau — gửi cấp cũ để máy chủ báo đúng câu "sai bậc cấp"
    const levelIdForMove = nextLevel?.id ?? department.level.id;
    moveDepartment.mutate(
      { id: department.id, input: { parentId: newParent.id, levelId: levelIdForMove } },
      // Mở nhánh cha mới để thấy ngay đơn vị vừa chuyển tới
      { onSuccess: () => setExpandedKeys((current) => [...new Set([...current, String(newParent.id)])]) },
    );
  };

  const levelChip = levels.find((level) => level.id === levelId);
  const chips: FilterChip[] = [];
  if (search) chips.push({ key: 'q', label: `"${search}"`, onRemove: () => params.setFilters({ q: undefined }) });
  if (isTableView && levelChip) {
    chips.push({ key: 'levelId', label: levelChip.levelName, onRemove: () => params.setFilters({ levelId: undefined }) });
  }
  if (isTableView && withoutManager) {
    chips.push({ key: 'withoutManager', label: t('chart.withoutManager'), onRemove: () => params.setFilters({ withoutManager: undefined }) });
  }

  const renderTree = () => {
    if (treeQuery.isLoading || levelsQuery.isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;
    if (treeQuery.error || levelsQuery.error) {
      return (
        <Result
          status="warning"
          title={<MessageText code="MSG-50" />}
          extra={
            <Button
              onClick={() => {
                void treeQuery.refetch();
                void levelsQuery.refetch();
              }}
            >
              {t('common:action.retry')}
            </Button>
          }
        />
      );
    }
    if (!hasLevels) {
      return <EmptyState description={t('chart.noLevels')} action={<TransitionLink to={screenPath('SCR-30')}>{t('chart.toLevels')}</TransitionLink>} />;
    }
    if (tree.length === 0) {
      const addAction = canEdit ? (
        <Button type="primary" onClick={() => setFormState({ mode: 'create' })}>
          {t('chart.add')}
        </Button>
      ) : undefined;
      return <EmptyState description={t('chart.emptyTree')} action={addAction} />;
    }
    if (search.trim() !== '' && reveal.matchCount === 0) {
      return (
        <EmptyState
          description={t('chart.emptySearch')}
          action={<Button onClick={() => params.setFilters({ q: undefined })}>{t('chart.clearSearch')}</Button>}
        />
      );
    }
    return (
      <Flex vertical gap={token.marginSM}>
        {canEdit ? <Typography.Text type="secondary">{t('chart.dragHint')}</Typography.Text> : null}
        <DepartmentTreeView
          tree={tree}
          search={search}
          expandedKeys={expandedKeys}
          onExpandedKeysChange={setExpandedKeys}
          canEdit={canEdit}
          canViewUsers={canViewUsers}
          onEdit={openEdit}
          onDelete={setDeleting}
          onMove={moveTo}
        />
      </Flex>
    );
  };

  const allExpanded = expandedKeys.length >= expandableKeys(tree).length;

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-31')}
        description={t('chart.description')}
        extra={
          <Space wrap>
            <Segmented
              aria-label={t('chart.viewMode')}
              value={isTableView ? 'table' : 'tree'}
              onChange={(value) => params.setFilters({ view: value === 'table' ? 'table' : undefined })}
              options={[
                { value: 'tree', label: t('chart.viewTree') },
                { value: 'table', label: t('chart.viewTable') },
              ]}
            />
            {tree.length > 0 ? <OrgChartExportButton tree={tree} title={branding?.displayName ?? tenantCode ?? ''} /> : null}
            {canEdit ? (
              <Button type="primary" disabled={isMissingLevels} onClick={() => setFormState({ mode: 'create' })}>
                {t('chart.add')}
              </Button>
            ) : null}
          </Space>
        }
      />
      <SectionCard>
        <FilterBar
          chips={chips}
          onClearAll={params.clearFilters}
          extra={
            isTableView ? null : (
              <Button onClick={() => setExpandedKeys(allExpanded ? [] : expandableKeys(tree))}>
                {allExpanded ? t('chart.collapseAll') : t('chart.expandAll')}
              </Button>
            )
          }
        >
          <SearchInput
            value={search}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('chart.searchPlaceholder')}
            ariaLabel={t('chart.searchPlaceholder')}
          />
          {isTableView ? (
            <>
              <Select<number>
                allowClear
                aria-label={t('chart.levelFilter')}
                placeholder={t('chart.levelFilterPlaceholder')}
                value={levelId}
                onChange={(value) => params.setFilters({ levelId: value === undefined ? undefined : String(value) })}
                options={levels.map((level) => ({ value: level.id, label: level.levelName }))}
                style={{ minWidth: LEVEL_FILTER_WIDTH }}
              />
              <Checkbox checked={withoutManager} onChange={(event) => params.setFilters({ withoutManager: event.target.checked ? 'true' : undefined })}>
                {t('chart.withoutManager')}
              </Checkbox>
            </>
          ) : null}
        </FilterBar>
        {isTableView ? (
          <ServerTable<DepartmentRow>
            rowKey="id"
            size="middle"
            columns={columns}
            page={tableQuery.data}
            loading={tableQuery.isFetching}
            error={tableQuery.error}
            onRetry={() => void tableQuery.refetch()}
            onPageChange={params.setPage}
            onSortChange={setSort}
            emptyText={t('chart.emptyTable')}
            isFiltered={params.isSet('q') || params.isSet('levelId') || params.isSet('withoutManager')}
            onClearFilters={params.clearFilters}
          />
        ) : (
          renderTree()
        )}
      </SectionCard>
      <DepartmentFormModal
        open={formState.mode !== 'closed'}
        department={formState.mode === 'edit' ? formState.department : null}
        defaultParentId={tree[0]?.id ?? null}
        tree={tree}
        levels={levels}
        onClose={() => setFormState({ mode: 'closed' })}
        onSaved={(saved) => {
          if (saved.parent) setExpandedKeys((current) => [...new Set([...current, String(saved.parent?.id)])]);
        }}
      />
      <DeleteDepartmentModal
        department={deleting}
        canViewUsers={canViewUsers}
        onClose={() => setDeleting(null)}
        onShowChildren={(department) => {
          params.setFilters({ view: undefined });
          setExpandedKeys((current) => [...new Set([...current, ...branchIds(department).map(String)])]);
        }}
      />
    </PageContainer>
  );
}
