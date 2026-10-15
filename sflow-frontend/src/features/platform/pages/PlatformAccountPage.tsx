/**
 * SCR-25 · Tài khoản quản trị nền tảng (Rút gọn) · FR-11 · EP-03-44 → 48
 *
 * Theo 02 SCR-25 + Khuôn CRUD chuẩn §13.4. Ràng buộc quan trọng nhất: không bao giờ để nền tảng mất hết quyền quản trị —
 * khoá tài khoản hoạt động cuối cùng → MSG-71 (BR-12). Ngoại lệ so với khuôn: không có nút Xoá (chỉ khoá, để giữ tham
 * chiếu từ nhật ký); nút Khoá trên dòng của chính mình bị vô hiệu kèm chú giải. Tạo tài khoản ở ngăn kéo bên phải.
 * Thao tác: Tạo (MSG-01 / MSG-61 / MSG-52) · Khoá, Mở khoá (MSG-01) · Gỡ khoá tạm · Đặt lại mật khẩu (MSG-02 / MSG-52).
 */
import { App, Button, Flex, Select, Space, theme, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { useNotify } from '@/components/feedback/useNotify';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { SYSTEM_ADMIN_STATUS_TONE } from '@/components/status/statusTones';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { SystemAdminStatus } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';

import {
  useResetSystemAdminPassword,
  useSetSystemAdminStatus,
  useSystemAdmins,
  useUnlockSystemAdminLogin,
} from '../api/operationsQueries';
import { CreateSystemAdminDrawer } from '../components/CreateSystemAdminDrawer';
import type { SystemAdminRow } from '../types/operations';

/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', status: 'text' } as const;
const SYSTEM_ADMIN_STATUSES: readonly SystemAdminStatus[] = ['ACTIVE', 'INACTIVE'];
/** Bề rộng ô lọc trạng thái — chỉ hai giá trị ngắn. */
const STATUS_FILTER_WIDTH = 180;

/** `true` khi chuỗi là một trạng thái tài khoản quản trị. */
function isSystemAdminStatus(value: string | undefined): value is SystemAdminStatus {
  return value !== undefined && (SYSTEM_ADMIN_STATUSES as readonly string[]).includes(value);
}

/** Ô ngày giờ, rỗng thì hiện chữ thay thế. */
function DateTimeCell({ value, emptyText }: { value: string | null; emptyText: string }) {
  if (!value) {
    return <Typography.Text type="secondary">{emptyText}</Typography.Text>;
  }
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(value)}</span>;
}

/** Các nút thao tác trên một dòng — hiện theo trạng thái của tài khoản (02 SCR-25 mục e). */
function RowActions({ row, isSelf }: { row: SystemAdminRow; isSelf: boolean }) {
  const { t } = useTranslation(['a_platform', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const setStatus = useSetSystemAdminStatus();
  const unlockLogin = useUnlockSystemAdminLogin();
  const resetPassword = useResetSystemAdminPassword();

  const confirmLock = () =>
    modal.confirm({
      title: t('accounts.lockConfirmTitle', { username: row.username }),
      content: t('accounts.lockConfirmBody'),
      okText: t('accounts.lock'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () => setStatus.mutateAsync({ id: row.id, targetStatus: 'INACTIVE' }).catch(() => undefined),
    });

  const confirmReset = () =>
    modal.confirm({
      title: t('accounts.resetConfirmTitle', { username: row.username }),
      content: t('accounts.resetConfirmBody'),
      okText: t('accounts.resetPassword'),
      cancelText: t('common:action.cancel'),
      onOk: () =>
        resetPassword
          .mutateAsync(row.id)
          .then((result) => {
            if (result.mailSent) notify.show({ code: 'MSG-02', params: { hoTen: row.fullName, diaChiThu: row.email } });
            else notify.show({ code: 'MSG-52' });
          })
          // Lỗi đã được bộ xử lý chung báo — chỉ nuốt để hộp xác nhận đóng lại
          .catch(() => undefined),
    });

  const lockButton = (
    <Button size="small" danger disabled={isSelf} onClick={confirmLock}>
      {t('accounts.lock')}
    </Button>
  );

  return (
    <Space size="small" wrap>
      {row.status === 'ACTIVE' && isSelf ? <Tooltip title={t('accounts.cannotLockSelf')}>{lockButton}</Tooltip> : null}
      {row.status === 'ACTIVE' && !isSelf ? lockButton : null}
      {row.status === 'INACTIVE' ? (
        <Button size="small" loading={setStatus.isPending} onClick={() => setStatus.mutate({ id: row.id, targetStatus: 'ACTIVE' })}>
          {t('accounts.unlock')}
        </Button>
      ) : null}
      {row.lockedUntil ? (
        <Button size="small" loading={unlockLogin.isPending} onClick={() => unlockLogin.mutate(row.id)}>
          {t('accounts.unlockLogin')}
        </Button>
      ) : null}
      <Button size="small" onClick={confirmReset}>
        {t('accounts.resetPassword')}
      </Button>
    </Space>
  );
}

/** Các cột của bảng tài khoản quản trị. */
function useColumns(currentAdminId: number | undefined): ColumnsType<SystemAdminRow> {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  return [
    {
      key: 'username',
      title: t('accounts.username'),
      dataIndex: 'username',
      render: (value: string, row) => (
        <Flex vertical>
          <span style={{ fontFamily: token.fontFamilyCode }}>{value}</span>
          {row.id === currentAdminId ? (
            <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
              {t('accounts.you')}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    { key: 'fullName', title: t('accounts.fullName'), dataIndex: 'fullName' },
    { key: 'email', title: t('accounts.email'), dataIndex: 'email' },
    {
      key: 'status',
      title: t('accounts.status'),
      render: (_value, row) => (
        <Flex vertical gap={token.marginXXS} align="flex-start">
          <StatusTag tone={SYSTEM_ADMIN_STATUS_TONE[row.status]}>{t(`accounts.statusValue.${row.status}`)}</StatusTag>
          {row.lockedUntil ? (
            <Typography.Text type="warning" style={{ fontSize: token.fontSizeSM }}>
              {t('accounts.lockedUntil', { at: formatDateTime(row.lockedUntil) })}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    {
      key: 'lastLoginAt',
      title: t('accounts.lastLoginAt'),
      render: (_value, row) => <DateTimeCell value={row.lastLoginAt} emptyText={t('accounts.neverLoggedIn')} />,
    },
    {
      key: 'createdAt',
      title: t('accounts.createdAt'),
      render: (_value, row) => <DateTimeCell value={row.createdAt} emptyText="—" />,
    },
    {
      key: 'actions',
      title: t('accounts.actions'),
      render: (_value, row) => <RowActions row={row} isSelf={row.id === currentAdminId} />,
    },
  ];
}

/** Màn SCR-25: danh sách tài khoản System Admin và các thao tác khoá, mở khoá, đặt lại mật khẩu. */
export function PlatformAccountPage() {
  const { t } = useTranslation(['a_platform', 'common']);
  const [creating, setCreating] = useState(false);
  const currentAdminId = useSessionStore((state) => state.user?.id);
  const params = useTableParams(FILTERS);
  const status = isSystemAdminStatus(params.filters.status) ? params.filters.status : undefined;
  const admins = useSystemAdmins({ page: params.page, size: params.size, q: params.filters.q, status });
  const columns = useColumns(currentAdminId);

  const chips: FilterChip[] = [];
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }
  if (status) {
    chips.push({ key: 'status', label: t(`accounts.statusValue.${status}`), onRemove: () => params.setFilters({ status: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('screens.SCR-25')}
        description={t('accounts.description')}
        extra={
          <Button type="primary" onClick={() => setCreating(true)}>
            {t('accounts.createTitle')}
          </Button>
        }
      />
      <SectionCard>
        <FilterBar chips={chips} onClearAll={params.clearFilters}>
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('accounts.searchPlaceholder')}
            ariaLabel={t('accounts.searchPlaceholder')}
          />
          <Select<SystemAdminStatus>
            allowClear
            aria-label={t('accounts.status')}
            placeholder={t('accounts.status')}
            value={status}
            onChange={(value) => params.setFilters({ status: value })}
            options={SYSTEM_ADMIN_STATUSES.map((value) => ({ value, label: t(`accounts.statusValue.${value}`) }))}
            style={{ minWidth: STATUS_FILTER_WIDTH }}
          />
        </FilterBar>
        <ServerTable<SystemAdminRow>
          rowKey="id"
          size="middle"
          columns={columns}
          page={admins.data}
          loading={admins.isFetching}
          error={admins.error}
          onRetry={() => void admins.refetch()}
          onPageChange={params.setPage}
          emptyText={t('accounts.empty')}
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
        />
      </SectionCard>
      <CreateSystemAdminDrawer open={creating} onClose={() => setCreating(false)} />
    </PageContainer>
  );
}
