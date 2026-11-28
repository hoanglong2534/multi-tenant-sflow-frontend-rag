/**
 * Trang Danh sách nhân viên: mọi nhân viên của doanh nghiệp kèm đơn vị, chức danh, vai trò, trạng thái tài khoản, và số
 * người so với hạn mức của gói ở đầu trang. Lọc theo đơn vị (gồm đơn vị con), chức danh, vai trò, trạng thái — bộ lọc nằm
 * trên địa chỉ trang. Khoá, mở khoá, gỡ khoá tạm, đặt lại mật khẩu ở menu từng dòng; chọn nhiều dòng để gán vai trò hàng
 * loạt. Dữ liệu lấy qua hook ở userQueries.ts.
 */
import { Alert, Button, Flex, Select, Space, theme, TreeSelect, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { ColumnToggle } from '@/components/data-table/ColumnToggle';
import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { USER_STATUSES, type UserStatus } from '@/types/enums';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';
import { usagePercent } from '@/utils/format/quota';
import { USAGE_WARNING_PERCENT } from '@/components/status/UsageBar';
import { pickAllowed, toIds } from '@/components/data-table/filterValues';

import { useDepartmentTree, usePositionLadder } from '../api/organizationQueries';
import { useAllRoles } from '../api/roleQueries';
import { useUsers, exportUsers } from '../api/userQueries';
import { AssignRolesModal } from '../components/AssignRolesModal';
import { findById } from '../components/departmentTree';
import { LockUserModal } from '../components/LockUserModal';
import { ResetPasswordModal } from '../components/ResetPasswordModal';
import type { UserQuota, UserQuery, UserRow } from '../types/user';
import { EMAIL_COLUMN, LAST_LOGIN_COLUMN, type OpenModals, useColumns } from '../components/EmployeeListCells';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', departmentId: 'list', positionId: 'list', roleId: 'list', status: 'list' } as const;

/** Mặc định chỉ hiện người đang hoạt động. */
const FILTER_DEFAULTS = { status: ['ACTIVE'] };

/** Bề rộng các ô lọc dạng danh sách. */
const FILTER_WIDTH = 200;

/** `true` khi đã dùng hết hạn mức số người dùng — không thêm được tài khoản mới. */
function isQuotaFull(quota: UserQuota | undefined): boolean {
  return quota !== undefined && quota.limit !== null && quota.current >= quota.limit;
}

/** Số người trên hạn mức ở đầu trang, kèm dải cảnh báo khi sắp chạm hoặc đã hết. */
function QuotaSummary({ quota }: { quota: UserQuota }) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const percent = usagePercent(quota.current, quota.limit);
  const isFull = isQuotaFull(quota);
  const isNear = percent !== null && percent >= USAGE_WARNING_PERCENT && !isFull;
  let color = token.colorText;
  if (isFull) color = token.colorError;
  else if (isNear) color = token.colorWarning;
  const limitText = quota.limit === null ? t('users.quotaUnlimited') : String(quota.limit);
  return (
    <Flex vertical gap={token.marginXS}>
      <Typography.Text strong style={{ color, fontVariantNumeric: 'tabular-nums' }} data-testid="user-quota">
        {t('users.quotaCount', { current: quota.current, limit: limitText })}
      </Typography.Text>
      {isFull ? (
        <Alert type="error" showIcon message={<MessageText code="MSG-40" params={{ tenGoi: quota.packageName, hanMuc: quota.limit ?? 0, hienTai: quota.current }} />} />
      ) : null}
      {isNear ? <Alert type="warning" showIcon message={t('users.quotaNear', { percent, packageName: quota.packageName })} /> : null}
    </Flex>
  );
}

/** Trang danh sách nhân viên của doanh nghiệp. */
export function EmployeeListPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [searchParams] = useSearchParams();
  const canCreate = usePermission('USER_CREATE');
  const canAssignRoles = usePermission('ROLE_EDIT');
  const canLock = usePermission('USER_LOCK');
  const canReset = usePermission('USER_RESET_PASSWORD');
  // Người chỉ có quyền xem nhân viên (ví dụ trưởng phòng) không xem được danh mục chức danh, vai trò — ẩn hai ô lọc đó
  const canViewPositions = usePermission('POSITION_VIEW');
  const canViewRoles = usePermission('ROLE_VIEW');
  const params = useTableParams(FILTERS, { defaults: FILTER_DEFAULTS });
  // Trang nhập hàng loạt mở trang này kèm `?sort=` để người vừa nhập nằm đầu bảng
  const [sort, setSort] = useState<string | undefined>(searchParams.get('sort') ?? undefined);
  const [visibleOptional, setVisibleOptional] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [modals, setModals] = useState<OpenModals>({ lock: null, reset: null, assign: null });
  const openModal = (patch: Partial<OpenModals>) => setModals((current) => ({ ...current, ...patch }));

  const query: UserQuery = {
    page: params.page,
    size: params.size,
    q: params.filters.q,
    departmentId: toIds(params.filters.departmentId),
    positionId: toIds(params.filters.positionId),
    roleId: toIds(params.filters.roleId),
    status: pickAllowed(params.filters.status, USER_STATUSES),
    sort: sort ? [sort] : undefined,
  };
  const users = useUsers(query);
  const tree = useDepartmentTree().data ?? [];
  const positions = usePositionLadder(canViewPositions).data?.items ?? [];
  const roles = useAllRoles(canViewRoles).data?.items ?? [];
  const quota = users.data?.quota;
  const isFull = isQuotaFull(quota);
  const columns = useColumns(visibleOptional, canLock || canReset, openModal);
  const rows = users.data?.items ?? [];

  const chips: FilterChip[] = [];
  if (params.filters.q) chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  for (const id of toIds(params.filters.departmentId)) {
    const department = findById(tree, id);
    const remaining = params.filters.departmentId.filter((value) => value !== String(id));
    chips.push({ key: `d${id}`, label: department?.deptName ?? `#${id}`, onRemove: () => params.setFilters({ departmentId: remaining }) });
  }
  for (const id of toIds(params.filters.positionId)) {
    const position = positions.find((candidate) => candidate.id === id);
    const remaining = params.filters.positionId.filter((value) => value !== String(id));
    chips.push({ key: `p${id}`, label: position?.positionName ?? `#${id}`, onRemove: () => params.setFilters({ positionId: remaining }) });
  }
  for (const id of toIds(params.filters.roleId)) {
    const role = roles.find((candidate) => candidate.id === id);
    const remaining = params.filters.roleId.filter((value) => value !== String(id));
    chips.push({ key: `r${id}`, label: role?.roleName ?? `#${id}`, onRemove: () => params.setFilters({ roleId: remaining }) });
  }
  if (params.isSet('status')) {
    const label = pickAllowed(params.filters.status, USER_STATUSES).map((status) => t(`users.status.${status}`)).join(', ');
    chips.push({ key: 'status', label, onRemove: () => params.setFilters({ status: undefined }) });
  }

  const addButton = (
    <Button type="primary" disabled={isFull} onClick={() => navigate(screenPath('SCR-36'))}>
      {t('users.add')}
    </Button>
  );
  const importButton = (
    <Button disabled={isFull} onClick={() => navigate(screenPath('SCR-65'))}>
      {t('users.import')}
    </Button>
  );
  const quotaReason = quota ? <MessageText code="MSG-40" params={{ tenGoi: quota.packageName, hanMuc: quota.limit ?? 0, hienTai: quota.current }} /> : null;
  const selectedRows = rows.filter((row) => selectedIds.includes(row.id));
  const onlyFirstAccount = quota?.current === 1 && !params.isFiltered;

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-35')}
        description={t('users.description')}
        extra={
          canCreate ? (
            <Space>
              {isFull ? <DisabledReason reason={quotaReason}>{importButton}</DisabledReason> : importButton}
              {isFull ? <DisabledReason reason={quotaReason}>{addButton}</DisabledReason> : addButton}
            </Space>
          ) : null
        }
      />
      {quota ? <QuotaSummary quota={quota} /> : null}
      {onlyFirstAccount ? <Alert type="info" showIcon message={t('users.onlyFirstAccount')} style={{ marginTop: token.margin }} /> : null}
      <div style={{ height: token.margin }} />
      <SectionCard>
        <FilterBar
          chips={chips}
          onClearAll={params.clearFilters}
          extra={
            <Space>
              <ColumnToggle
                columns={[
                  { key: EMAIL_COLUMN, label: t('users.email') },
                  { key: LAST_LOGIN_COLUMN, label: t('users.lastLogin') },
                ]}
                visible={visibleOptional}
                onChange={setVisibleOptional}
              />
              <ExportButton onExport={() => exportUsers(query)} />
            </Space>
          }
        >
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('users.searchPlaceholder')}
            ariaLabel={t('users.searchPlaceholder')}
          />
          <TreeSelect<number[]> {...DEPARTMENT_TREE_POPUP}
            multiple
            allowClear
            showSearch
            treeNodeFilterProp="title"
            treeDefaultExpandAll
            aria-label={t('users.departmentFilter')}
            placeholder={t('users.departmentFilter')}
            value={toIds(params.filters.departmentId)}
            onChange={(values) => params.setFilters({ departmentId: (values ?? []).map(String) })}
            treeData={toDepartmentOptions(tree)}
            style={{ minWidth: FILTER_WIDTH }}
            maxTagCount="responsive"
          />
          {canViewPositions && (
            <Select<number[]>
              mode="multiple"
              allowClear
              optionFilterProp="label"
              aria-label={t('users.positionFilter')}
              placeholder={t('users.positionFilter')}
              value={toIds(params.filters.positionId)}
              onChange={(values) => params.setFilters({ positionId: values.map(String) })}
              options={positions.map((position) => ({ value: position.id, label: position.positionName }))}
              style={{ minWidth: FILTER_WIDTH }}
              maxTagCount="responsive"
            />
          )}
          {canViewRoles && (
            <Select<number[]>
              mode="multiple"
              allowClear
              optionFilterProp="label"
              aria-label={t('users.roleFilter')}
              placeholder={t('users.roleFilter')}
              value={toIds(params.filters.roleId)}
              onChange={(values) => params.setFilters({ roleId: values.map(String) })}
              options={roles.map((role) => ({ value: role.id, label: role.roleName }))}
              style={{ minWidth: FILTER_WIDTH }}
              maxTagCount="responsive"
            />
          )}
          <Select<UserStatus[]>
            mode="multiple"
            optionFilterProp="label"
            aria-label={t('users.statusFilter')}
            placeholder={t('users.statusFilter')}
            value={pickAllowed(params.filters.status, USER_STATUSES)}
            onChange={(values) => params.setFilters({ status: values })}
            options={USER_STATUSES.map((status) => ({ value: status, label: t(`users.status.${status}`) }))}
            style={{ minWidth: FILTER_WIDTH }}
            maxTagCount="responsive"
          />
        </FilterBar>
        {canAssignRoles && selectedRows.length > 0 ? (
          <Flex align="center" gap={token.marginSM} style={{ marginBottom: token.margin }}>
            <Typography.Text>{t('users.selected', { n: selectedRows.length })}</Typography.Text>
            <Button onClick={() => openModal({ assign: selectedRows.map((row) => ({ id: row.id, fullName: row.fullName, roleIds: row.roles.map((role) => role.id) })) })}>
              {t('users.bulkAssign')}
            </Button>
          </Flex>
        ) : null}
        <ServerTable<UserRow>
          rowKey="id"
          size="middle"
          columns={columns}
          page={users.data}
          loading={users.isFetching}
          error={users.error}
          onRetry={() => void users.refetch()}
          onPageChange={params.setPage}
          onSortChange={setSort}
          emptyText={t('users.empty')}
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
          rowSelection={
            canAssignRoles
              ? { selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(Number)), preserveSelectedRowKeys: false }
              : undefined
          }
        />
      </SectionCard>
      <LockUserModal target={modals.lock} onClose={() => openModal({ lock: null })} />
      <ResetPasswordModal target={modals.reset} onClose={() => openModal({ reset: null })} />
      <AssignRolesModal
        targets={modals.assign}
        onClose={() => {
          openModal({ assign: null });
          setSelectedIds([]);
        }}
      />
    </PageContainer>
  );
}
