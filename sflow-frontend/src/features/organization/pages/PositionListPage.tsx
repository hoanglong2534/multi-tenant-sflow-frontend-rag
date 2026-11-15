/**
 * Trang Danh mục chức danh: bảng chức danh kèm thứ bậc (số nhỏ là bậc cao), đơn vị áp dụng, vai trò gán mặc định và số người
 * giữ; thêm, sửa trong ngăn kéo bên phải; không xoá được chức danh còn người giữ. Cuối trang có khối "Xem trước thang bậc"
 * xếp mọi chức danh theo thứ bậc. Dữ liệu lấy qua hook ở organizationQueries.ts.
 */
import { App, Button, Flex, Space, Tag, theme, TreeSelect, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';

import { useDeletePosition, useDepartmentTree, usePositionLadder, usePositions } from '../api/organizationQueries';
import { findById } from '../components/departmentTree';
import { PositionDrawer } from '../components/PositionDrawer';
import type { PositionRow } from '../types/organization';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', departmentId: 'text' } as const;
/** Bề rộng ô lọc đơn vị. */
const DEPARTMENT_FILTER_WIDTH = 240;
/** Bề rộng cột nhãn "Bậc n" của khối thang bậc — để các hàng thẳng cột. */
const LADDER_LABEL_WIDTH = 64;

/** Trạng thái ngăn kéo: đóng, thêm mới, hoặc sửa một chức danh. */
type DrawerState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; position: PositionRow };

/** Ô số người giữ: liên kết sang danh sách nhân viên đã lọc khi được xem nhân viên. */
function HolderCountCell({ row, canViewUsers }: { row: PositionRow; canViewUsers: boolean }) {
  const { t } = useTranslation('c_org');
  const screenPath = useTenantScreenPath();
  if (!canViewUsers) return <span>{row.holderCount}</span>;
  return (
    <TransitionLink
      to={`${screenPath('SCR-35')}?positionId=${row.id}`}
      aria-label={t('positions.viewHolders', { n: row.holderCount, name: row.positionName })}
    >
      {row.holderCount}
    </TransitionLink>
  );
}

/** Nút sửa, xoá trên một dòng; còn người giữ thì nút xoá vô hiệu kèm chú giải. */
function RowActions({ row, onEdit }: { row: PositionRow; onEdit: (row: PositionRow) => void }) {
  const { t } = useTranslation(['c_org', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const deletePosition = useDeletePosition();
  const isHeld = row.holderCount > 0;

  const confirmDelete = () =>
    modal.confirm({
      title: t('positions.deleteTitle', { name: row.positionName }),
      content: t('positions.deleteBody'),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        deletePosition
          .mutateAsync(row.id)
          .then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('positions.deletedName', { name: row.positionName }) } }))
          // Lỗi đã được bộ xử lý chung báo — chỉ nuốt để hộp xác nhận đóng lại
          .catch(() => undefined),
    });

  const deleteButton = (
    <Button size="small" danger disabled={isHeld} onClick={confirmDelete}>
      {t('common:action.delete')}
    </Button>
  );
  return (
    <Space size="small">
      <Button size="small" onClick={() => onEdit(row)}>
        {t('common:action.edit')}
      </Button>
      {isHeld ? (
        <DisabledReason reason={<MessageText code="MSG-78" params={{ ten: row.positionName, n: row.holderCount }} />}>{deleteButton}</DisabledReason>
      ) : (
        deleteButton
      )}
    </Space>
  );
}

/** Các cột của bảng chức danh. */
function useColumns(canEdit: boolean, canViewUsers: boolean, onEdit: (row: PositionRow) => void): ColumnsType<PositionRow> {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const columns: ColumnsType<PositionRow> = [
    {
      key: 'positionCode',
      title: t('positions.code'),
      dataIndex: 'positionCode',
      sorter: true,
      render: (value: string) => <span style={{ fontFamily: token.fontFamilyCode }}>{value}</span>,
    },
    { key: 'positionName', title: t('positions.name'), dataIndex: 'positionName', sorter: true },
    { key: 'rankLevel', title: t('positions.rank'), dataIndex: 'rankLevel', sorter: true, align: 'right', width: 110 },
    {
      key: 'department',
      title: t('positions.department'),
      render: (_value, row) => row.department?.deptName ?? <Typography.Text type="secondary">{t('positions.shared')}</Typography.Text>,
    },
    {
      key: 'defaultRoles',
      title: t('positions.defaultRoles'),
      render: (_value, row) => (
        <Flex wrap gap={token.marginXXS}>
          {row.defaultRoles.map((role) => (
            <Tag key={role.id} style={{ marginInlineEnd: 0 }}>
              {role.roleName}
            </Tag>
          ))}
        </Flex>
      ),
    },
    {
      key: 'holderCount',
      title: t('positions.holders'),
      align: 'right',
      render: (_value, row) => <HolderCountCell row={row} canViewUsers={canViewUsers} />,
    },
  ];
  if (canEdit) {
    columns.push({ key: 'actions', title: t('positions.actions'), render: (_value, row) => <RowActions row={row} onEdit={onEdit} /> });
  }
  return columns;
}

/** Khối "Xem trước thang bậc": các chức danh gom theo thứ bậc, bậc cao ở trên. */
function RankLadder() {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const ladder = usePositionLadder();
  const rows = ladder.data?.items ?? [];
  const ranks = [...new Set(rows.map((row) => row.rankLevel))];
  if (rows.length === 0) return null;
  return (
    <SectionCard title={t('positions.ladder')}>
      <Typography.Paragraph type="secondary">{t('positions.ladderHint')}</Typography.Paragraph>
      <Flex vertical gap={token.marginXS} data-testid="rank-ladder">
        {ranks.map((rank) => (
          <Flex key={rank} align="center" gap={token.marginSM}>
            <Typography.Text strong style={{ minWidth: LADDER_LABEL_WIDTH, fontVariantNumeric: 'tabular-nums' }}>
              {t('positions.ladderRank', { n: rank })}
            </Typography.Text>
            <Flex wrap gap={token.marginXXS}>
              {rows
                .filter((row) => row.rankLevel === rank)
                .map((row) => (
                  <Tag key={row.id} color="processing" style={{ marginInlineEnd: 0 }}>
                    {row.positionName}
                  </Tag>
                ))}
            </Flex>
          </Flex>
        ))}
      </Flex>
    </SectionCard>
  );
}

/** Trang danh mục chức danh của doanh nghiệp. */
export function PositionListPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const canEdit = usePermission('POSITION_EDIT');
  const canViewUsers = usePermission('USER_VIEW');
  const params = useTableParams(FILTERS);
  const [sort, setSort] = useState<string | undefined>();
  const [drawer, setDrawer] = useState<DrawerState>({ mode: 'closed' });
  const departmentId = Number.parseInt(params.filters.departmentId ?? '', 10) || undefined;
  const positions = usePositions({
    page: params.page,
    size: params.size,
    q: params.filters.q,
    departmentId,
    sort: sort ? [sort] : undefined,
  });
  const treeQuery = useDepartmentTree();
  const tree = treeQuery.data ?? [];
  const columns = useColumns(canEdit, canViewUsers, (position) => setDrawer({ mode: 'edit', position }));

  const chips: FilterChip[] = [];
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }
  const filteredDepartment = findById(tree, departmentId ?? null);
  if (filteredDepartment) {
    chips.push({ key: 'departmentId', label: filteredDepartment.deptName, onRemove: () => params.setFilters({ departmentId: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-32')}
        description={t('positions.description')}
        extra={
          canEdit ? (
            <Button type="primary" onClick={() => setDrawer({ mode: 'create' })}>
              {t('positions.add')}
            </Button>
          ) : null
        }
      />
      <SectionCard>
        <FilterBar chips={chips} onClearAll={params.clearFilters}>
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('positions.searchPlaceholder')}
            ariaLabel={t('positions.searchPlaceholder')}
          />
          <TreeSelect<number> {...DEPARTMENT_TREE_POPUP}
            allowClear
            showSearch
            treeNodeFilterProp="title"
            treeDefaultExpandAll
            aria-label={t('positions.departmentFilter')}
            placeholder={t('positions.departmentFilterPlaceholder')}
            value={departmentId}
            onChange={(value) => params.setFilters({ departmentId: value === undefined ? undefined : String(value) })}
            treeData={toDepartmentOptions(tree)}
            style={{ minWidth: DEPARTMENT_FILTER_WIDTH }}
          />
        </FilterBar>
        <ServerTable<PositionRow>
          rowKey="id"
          size="middle"
          columns={columns}
          page={positions.data}
          loading={positions.isFetching}
          error={positions.error}
          onRetry={() => void positions.refetch()}
          onPageChange={params.setPage}
          onSortChange={setSort}
          emptyText={t('positions.empty')}
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
        />
      </SectionCard>
      <RankLadder />
      <PositionDrawer
        open={drawer.mode !== 'closed'}
        position={drawer.mode === 'edit' ? drawer.position : null}
        tree={tree}
        onClose={() => setDrawer({ mode: 'closed' })}
      />
    </PageContainer>
  );
}
