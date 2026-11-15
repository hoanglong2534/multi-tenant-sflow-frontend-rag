/**
 * Trang Danh sách vai trò: các vai trò doanh nghiệp tự tạo kèm số quyền và số người giữ. Vai trò hệ thống (quản trị doanh
 * nghiệp) có biểu tượng khoá, không sửa, không xoá được. Doanh nghiệp không tạo được quyền mới — chỉ kết hợp các quyền có
 * sẵn. Dữ liệu lấy qua hook ở roleQueries.ts.
 */
import { LockOutlined } from '@ant-design/icons';
import { App, Button, Flex, Space, theme, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ColumnToggle } from '@/components/data-table/ColumnToggle';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { isMsgCode } from '@/config/messages';
import { PERMISSIONS } from '@/config/permissions';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';
import { formatDateTime } from '@/utils/format/dateTime';

import { useDeleteRole, useRoleList } from '../api/roleQueries';
import type { RoleRow } from '../types/rbac';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text' } as const;
/** Khoá cột ngày tạo — cột ẩn, người dùng tự bật. */
const CREATED_AT_COLUMN = 'createdAt';

/** Ô số người giữ: liên kết sang danh sách nhân viên đã lọc theo vai trò khi được xem nhân viên. */
function HolderCountCell({ row, canViewUsers }: { row: RoleRow; canViewUsers: boolean }) {
  const { t } = useTranslation('c_org');
  const screenPath = useTenantScreenPath();
  if (!canViewUsers) return <span>{row.holderCount}</span>;
  return (
    <TransitionLink to={`${screenPath('SCR-35')}?roleId=${row.id}`} aria-label={t('roles.viewHolders', { n: row.holderCount, name: row.roleName })}>
      {row.holderCount}
    </TransitionLink>
  );
}

/** Nút sửa, nhân bản, xoá trên một dòng; vai trò hệ thống không có nút sửa, xoá; vai trò còn người giữ không có nút xoá. */
function RowActions({ row }: { row: RoleRow }) {
  const { t } = useTranslation(['c_org', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const deleteRole = useDeleteRole();
  const canDelete = !row.isSystem && row.holderCount === 0;

  /**
   * Bị từ chối vì vẫn còn người giữ (có người vừa được gán trong lúc trang chưa làm mới) — hiện tên họ và lối sang danh sách.
   * Hộp của antd dựng ngoài bộ định tuyến nên dùng nút gọi điều hướng, không dùng thẻ liên kết.
   */
  const showHeldError = (error: unknown) => {
    if (!isAppError(error)) return;
    const openHolders = () => {
      dialog.destroy();
      navigate(`${screenPath('SCR-35')}?roleId=${row.id}`);
    };
    const dialog = modal.error({
      title: t('roles.deleteBlockedTitle'),
      content: (
        <Flex vertical gap="small" align="flex-start">
          <MessageText code={isMsgCode(error.code) ? error.code : 'MSG-79'} params={error.params} />
          <Button type="link" style={{ padding: 0 }} onClick={openHolders}>
            {t('roles.openHolders')}
          </Button>
        </Flex>
      ),
      okText: t('common:action.understood'),
    });
  };

  const confirmDelete = () =>
    modal.confirm({
      title: t('roles.deleteTitle', { name: row.roleName }),
      content: t('roles.deleteBody'),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        deleteRole
          .mutateAsync(row.id)
          .then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('roles.deletedName', { name: row.roleName }) } }))
          .catch(showHeldError),
    });

  return (
    <Space size="small">
      {row.isSystem ? null : (
        <Button size="small" onClick={() => navigate(screenPath('SCR-34', { roleId: row.id }))}>
          {t('common:action.edit')}
        </Button>
      )}
      <Button size="small" onClick={() => navigate(`${screenPath('SCR-34')}?copyFrom=${row.id}`)}>
        {t('roles.clone')}
      </Button>
      {canDelete ? (
        <Button size="small" danger onClick={confirmDelete}>
          {t('common:action.delete')}
        </Button>
      ) : null}
    </Space>
  );
}

/** Các cột của bảng vai trò. */
function useColumns(canEdit: boolean, canViewUsers: boolean, visibleOptional: string[]): ColumnsType<RoleRow> {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const columns: ColumnsType<RoleRow> = [
    {
      key: 'roleCode',
      title: t('roles.code'),
      dataIndex: 'roleCode',
      render: (value: string, row) => (
        <Space size={token.marginXXS}>
          {row.isSystem ? (
            <Tooltip title={t('roles.systemHint')}>
              <LockOutlined aria-label={t('roles.systemLabel')} />
            </Tooltip>
          ) : null}
          <span style={{ fontFamily: token.fontFamilyCode }}>{value}</span>
        </Space>
      ),
    },
    {
      key: 'roleName',
      title: t('roles.name'),
      dataIndex: 'roleName',
      sorter: true,
      render: (value: string, row) => <TransitionLink to={screenPath('SCR-34', { roleId: row.id })}>{value}</TransitionLink>,
    },
    {
      key: 'description',
      title: t('roles.descriptionColumn'),
      dataIndex: 'description',
      ellipsis: true,
      render: (value: string | null) => value ?? <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      key: 'permissionCount',
      title: t('roles.permissionCount'),
      align: 'right',
      render: (_value, row) => (
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {row.permissionCount}/{PERMISSIONS.length}
        </span>
      ),
    },
    { key: 'holderCount', title: t('roles.holders'), align: 'right', render: (_value, row) => <HolderCountCell row={row} canViewUsers={canViewUsers} /> },
  ];
  if (visibleOptional.includes(CREATED_AT_COLUMN)) {
    columns.push({ key: CREATED_AT_COLUMN, title: t('roles.createdAt'), dataIndex: 'createdAt', sorter: true, render: (value: string) => formatDateTime(value) });
  }
  if (canEdit) {
    columns.push({ key: 'actions', title: t('roles.actions'), render: (_value, row) => <RowActions row={row} /> });
  }
  return columns;
}

/** Trang danh sách vai trò của doanh nghiệp. */
export function RoleListPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('ROLE_EDIT');
  const canViewUsers = usePermission('USER_VIEW');
  const params = useTableParams(FILTERS);
  const [sort, setSort] = useState<string | undefined>();
  const [visibleOptional, setVisibleOptional] = useState<string[]>([]);
  const roles = useRoleList({ page: params.page, size: params.size, q: params.filters.q, sort: sort ? [sort] : undefined });
  const columns = useColumns(canEdit, canViewUsers, visibleOptional);

  const chips: FilterChip[] = [];
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-33')}
        description={t('roles.description')}
        extra={
          canEdit ? (
            <Button type="primary" onClick={() => navigate(screenPath('SCR-34'))}>
              {t('roles.add')}
            </Button>
          ) : null
        }
      />
      <SectionCard>
        <FilterBar chips={chips} onClearAll={params.clearFilters}>
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('roles.searchPlaceholder')}
            ariaLabel={t('roles.searchPlaceholder')}
          />
          <ColumnToggle columns={[{ key: CREATED_AT_COLUMN, label: t('roles.createdAt') }]} visible={visibleOptional} onChange={setVisibleOptional} />
        </FilterBar>
        <ServerTable<RoleRow>
          rowKey="id"
          size="middle"
          columns={columns}
          page={roles.data}
          loading={roles.isFetching}
          error={roles.error}
          onRetry={() => void roles.refetch()}
          onPageChange={params.setPage}
          onSortChange={setSort}
          emptyText={t('roles.empty')}
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
          onRow={(row) => (row.isSystem ? { style: { background: token.colorFillAlter } } : {})}
        />
        <Typography.Paragraph type="secondary" style={{ marginTop: token.margin, marginBottom: 0 }}>
          {t('roles.catalogNote')}
        </Typography.Paragraph>
      </SectionCard>
    </PageContainer>
  );
}
