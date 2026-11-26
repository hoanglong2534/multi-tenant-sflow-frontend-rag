/**
 * Trang Danh sách nhân viên: mọi nhân viên của doanh nghiệp kèm đơn vị, chức danh, vai trò, trạng thái tài khoản, và số
 * người so với hạn mức của gói ở đầu trang. Lọc theo đơn vị (gồm đơn vị con), chức danh, vai trò, trạng thái — bộ lọc nằm
 * trên địa chỉ trang. Khoá, mở khoá, gỡ khoá tạm, đặt lại mật khẩu ở menu từng dòng; chọn nhiều dòng để gán vai trò hàng
 * loạt. Dữ liệu lấy qua hook ở userQueries.ts.
 */
import { CrownOutlined, LockOutlined, MoreOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Dropdown, Flex, Select, Space, Tag, theme, Tooltip, TreeSelect, Typography } from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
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
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { USER_STATUS_TONE } from '@/components/status/statusTones';
import { UserAvatar } from '@/components/user/UserAvatar';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useSessionStore } from '@/lib/store/sessionStore';
import { USER_STATUSES, type UserStatus } from '@/types/enums';
import { formatDateTime, formatRelativeTime } from '@/utils/format/dateTime';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';

import { useDepartmentTree, usePositionLadder } from '../api/organizationQueries';
import { useAllRoles } from '../api/roleQueries';
import { useUnlockLogin, useUsers } from '../api/userQueries';
import { userApi } from '../api/userApi';
import { AssignRolesModal, type RoleAssignTarget } from '../components/AssignRolesModal';
import { findById } from '../components/departmentTree';
import { LockUserModal, type LockTarget } from '../components/LockUserModal';
import { ResetPasswordModal, type ResetPasswordTarget } from '../components/ResetPasswordModal';
import type { UserQuota, UserQuery, UserRow } from '../types/user';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', departmentId: 'list', positionId: 'list', roleId: 'list', status: 'list' } as const;
/** Mặc định chỉ hiện người đang hoạt động. */
const FILTER_DEFAULTS = { status: ['ACTIVE'] };
/** Từ mức này (phần trăm hạn mức) đầu trang cảnh báo sắp chạm hạn mức. */
const QUOTA_WARNING_PERCENT = 90;
/** Số thẻ vai trò hiện trên một dòng; còn lại gộp thành "+N". */
const VISIBLE_ROLE_TAGS = 2;
/** Bề rộng các ô lọc dạng danh sách. */
const FILTER_WIDTH = 200;
/** Khoá hai cột ẩn bật được. */
const EMAIL_COLUMN = 'email';
const LAST_LOGIN_COLUMN = 'lastLoginAt';

/** Đổi danh sách chuỗi trên địa chỉ thành danh sách số, bỏ giá trị sai. */
function toIds(values: string[]): number[] {
  return values.map((value) => Number.parseInt(value, 10)).filter((value) => Number.isInteger(value));
}

/** Chỉ giữ giá trị trạng thái hợp lệ. */
function toStatuses(values: string[]): UserStatus[] {
  return values.filter((value): value is UserStatus => (USER_STATUSES as readonly string[]).includes(value));
}

/** Phần trăm đã dùng của hạn mức; `null` khi không giới hạn. */
function usagePercent(quota: UserQuota): number | null {
  if (quota.limit === null || quota.limit === 0) return null;
  return Math.round((quota.current / quota.limit) * 100);
}

/** `true` khi đã dùng hết hạn mức số người dùng — không thêm được tài khoản mới. */
function isQuotaFull(quota: UserQuota | undefined): boolean {
  return quota !== undefined && quota.limit !== null && quota.current >= quota.limit;
}

/** Số người trên hạn mức ở đầu trang, kèm dải cảnh báo khi sắp chạm hoặc đã hết. */
function QuotaSummary({ quota }: { quota: UserQuota }) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const percent = usagePercent(quota);
  const isFull = isQuotaFull(quota);
  const isNear = percent !== null && percent >= QUOTA_WARNING_PERCENT && !isFull;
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

/** Ô vai trò: tối đa hai thẻ, còn lại gộp "+N" kèm chú giải đủ tên. */
function RoleTags({ row }: { row: UserRow }) {
  const { token } = theme.useToken();
  const shown = row.roles.slice(0, VISIBLE_ROLE_TAGS);
  const hidden = row.roles.slice(VISIBLE_ROLE_TAGS);
  return (
    <Flex wrap gap={token.marginXXS}>
      {shown.map((role) => (
        <Tag key={role.id} style={{ marginInlineEnd: 0 }}>
          {role.roleName}
        </Tag>
      ))}
      {hidden.length > 0 ? (
        <Tooltip title={hidden.map((role) => role.roleName).join(', ')}>
          <Tag style={{ marginInlineEnd: 0 }}>+{hidden.length}</Tag>
        </Tooltip>
      ) : null}
    </Flex>
  );
}

/** Các popup thao tác trên một người đang mở. */
interface OpenModals {
  /** Người đang mở hộp khoá / mở khoá. */
  lock: LockTarget | null;
  /** Người đang mở hộp đặt lại mật khẩu. */
  reset: ResetPasswordTarget | null;
  /** Những người đang mở hộp gán vai trò hàng loạt. */
  assign: RoleAssignTarget[] | null;
}

/** Menu thao tác trên một dòng: khoá, mở khoá, gỡ khoá tạm, đặt lại mật khẩu — chỉ mục người dùng có quyền. */
function RowActions({ row, onOpen }: { row: UserRow; onOpen: (patch: Partial<OpenModals>) => void }) {
  const { t } = useTranslation('c_org');
  const canLock = usePermission('USER_LOCK');
  const canReset = usePermission('USER_RESET_PASSWORD');
  const unlockLogin = useUnlockLogin();
  const items: MenuProps['items'] = [];
  if (canLock && row.status === 'ACTIVE') {
    items.push({ key: 'lock', label: t('users.lock'), onClick: () => onOpen({ lock: row }) });
  }
  if (canLock && row.status === 'LOCKED') {
    items.push({ key: 'unlock', label: t('users.unlock'), onClick: () => onOpen({ lock: row }) });
  }
  if (canLock && row.lockedUntil) {
    items.push({ key: 'unlockLogin', label: t('users.unlockLogin'), onClick: () => unlockLogin.mutate(row.id) });
  }
  if (canReset) {
    items.push({ key: 'reset', label: t('users.resetPassword'), onClick: () => onOpen({ reset: row }) });
  }
  if (items.length === 0) return null;
  return (
    <Dropdown menu={{ items }} trigger={['click']}>
      <Button size="small" icon={<MoreOutlined />} aria-label={t('users.rowActions', { name: row.fullName })} loading={unlockLogin.isPending} />
    </Dropdown>
  );
}

/** Các cột của bảng nhân viên. */
function useColumns(visibleOptional: string[], showActions: boolean, onOpen: (patch: Partial<OpenModals>) => void): ColumnsType<UserRow> {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = useSessionStore((state) => state.language);
  const columns: ColumnsType<UserRow> = [
    {
      key: 'fullName',
      title: t('users.fullName'),
      sorter: true,
      render: (_value, row) => (
        <Flex align="center" gap={token.marginSM}>
          <UserAvatar fullName={row.fullName} avatarUrl={row.avatarUrl} />
          <Flex vertical>
            <TransitionLink to={screenPath('SCR-36', { userId: row.id })}>{row.fullName}</TransitionLink>
            <Typography.Text type="secondary" style={{ fontFamily: token.fontFamilyCode, fontSize: token.fontSizeSM }}>
              {row.username}
            </Typography.Text>
          </Flex>
        </Flex>
      ),
    },
  ];
  if (visibleOptional.includes(EMAIL_COLUMN)) {
    columns.push({ key: EMAIL_COLUMN, title: t('users.email'), dataIndex: 'email' });
  }
  columns.push(
    {
      key: 'department',
      title: t('users.department'),
      sorter: true,
      render: (_value, row) => {
        if (!row.department) {
          return (
            <Typography.Text type="warning">
              <WarningOutlined /> {t('users.unassigned')}
            </Typography.Text>
          );
        }
        return (
          <Space size={token.marginXXS}>
            {row.department.deptName}
            {row.department.isManager ? (
              <Tooltip title={t('users.managerHint')}>
                <CrownOutlined aria-label={t('users.managerLabel')} style={{ color: token.colorWarning }} />
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
    {
      key: 'position',
      title: t('users.position'),
      sorter: true,
      render: (_value, row) =>
        row.position ? (
          <span>
            {row.position.positionName} <Typography.Text type="secondary">{t('users.rank', { n: row.position.rankLevel })}</Typography.Text>
          </span>
        ) : (
          <Typography.Text type="secondary">{t('users.unassigned')}</Typography.Text>
        ),
    },
    { key: 'roles', title: t('users.roles'), render: (_value, row) => <RoleTags row={row} /> },
    {
      key: 'status',
      title: t('users.statusColumn'),
      sorter: true,
      render: (_value, row) => (
        <Space size={token.marginXXS}>
          <StatusTag tone={USER_STATUS_TONE[row.status]}>{t(`users.status.${row.status}`)}</StatusTag>
          {row.lockedUntil ? (
            <Tooltip title={t('users.tempLocked', { time: formatDateTime(row.lockedUntil) })}>
              <LockOutlined aria-label={t('users.tempLockedLabel')} style={{ color: token.colorWarning }} />
            </Tooltip>
          ) : null}
        </Space>
      ),
    },
  );
  if (visibleOptional.includes(LAST_LOGIN_COLUMN)) {
    columns.push({
      key: LAST_LOGIN_COLUMN,
      title: t('users.lastLogin'),
      sorter: true,
      render: (_value, row) =>
        row.lastLoginAt ? (
          <Tooltip title={formatDateTime(row.lastLoginAt)}>{formatRelativeTime(row.lastLoginAt, language)}</Tooltip>
        ) : (
          <Typography.Text type="secondary">{t('users.neverLoggedIn')}</Typography.Text>
        ),
    });
  }
  if (showActions) {
    columns.push({ key: 'actions', title: t('users.actions'), width: 72, render: (_value, row) => <RowActions row={row} onOpen={onOpen} /> });
  }
  return columns;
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
    status: toStatuses(params.filters.status),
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
    const label = toStatuses(params.filters.status).map((status) => t(`users.status.${status}`)).join(', ');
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
              <ExportButton onExport={() => userApi.exportUsers(query)} />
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
            value={toStatuses(params.filters.status)}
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
