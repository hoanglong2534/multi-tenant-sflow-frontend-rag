/**
 * Trang Hồ sơ nhân viên: tạo mới hoặc xem, sửa một nhân viên — hai tab "Thông tin" và "Vai trò và quyền". Đây là nơi gán
 * hai chiều cho một người: vai trò quyết định được bấm nút nào, đơn vị quyết định đơn của họ đi về đâu. Đầu trang có các
 * thao tác đặt lại mật khẩu, khoá, xoá, xuất và ẩn danh dữ liệu cá nhân theo quyền. Dữ liệu lấy qua hook ở userQueries.ts.
 */
import { MoreOutlined } from '@ant-design/icons';
import { Alert, Button, Dropdown, Flex, Skeleton, Space, Tabs, theme } from 'antd';
import type { MenuProps } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryErrorView } from '@/components/feedback/QueryStateView';
import { useNotify } from '@/components/feedback/useNotify';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { USER_STATUS_TONE } from '@/components/status/statusTones';
import { UserAvatar } from '@/components/user/UserAvatar';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useResetUserPassword, useUser } from '../api/userQueries';
import { AnonymizeUserModal } from '../components/AnonymizeUserModal';
import { AssignRolesModal } from '../components/AssignRolesModal';
import { DeleteUserModal } from '../components/DeleteUserModal';
import { EmployeeInfoForm } from '../components/EmployeeInfoForm';
import { EmployeeRolesTab } from '../components/EmployeeRolesTab';
import { ExportPersonalDataModal } from '../components/ExportPersonalDataModal';
import { LockUserModal } from '../components/LockUserModal';
import { ManagedDepartmentsNote } from '../components/ManagedDepartmentsNote';
import { ResetPasswordModal } from '../components/ResetPasswordModal';
import type { UserCreateResult, UserProfile } from '../types/user';

/** Tham số địa chỉ báo vừa tạo tài khoản nhưng thư thông báo gửi lỗi. */
const MAIL_FAILED_PARAM = 'mailFailed';

/** Popup đang mở trên hồ sơ. */
type OpenModal = 'reset' | 'lock' | 'delete' | 'export' | 'anonymize' | 'assign' | null;

/** Đọc khoá người dùng trên địa chỉ; `null` khi đang tạo mới. */
function parseUserId(value: string | undefined): number | null {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Dải báo thư thông báo tài khoản gửi lỗi, kèm nút gửi lại (sinh mật khẩu mới và gửi thư). */
function MailFailedBanner({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const { t } = useTranslation('c_org');
  const notify = useNotify();
  const resend = useResetUserPassword();
  const run = async () => {
    try {
      const result = await resend.mutateAsync({ id: profile.id, input: { mode: 'GENERATE', newPassword: null, mustChangePassword: true } });
      if (result.mailSent) {
        notify.show({ code: 'MSG-02', params: { hoTen: profile.fullName, diaChiThu: profile.email } });
        onDone();
      } else {
        notify.show({ code: 'MSG-52' });
      }
    } catch {
      // Lỗi đã hiện trong dải qua `resend.error`
    }
  };
  return (
    <Alert
      type="warning"
      showIcon
      message={<MessageText code="MSG-52" />}
      action={
        <Button size="small" loading={resend.isPending} onClick={() => void run()}>
          {t('userProfile.resendMail')}
        </Button>
      }
    />
  );
}

/** Các nút thao tác ở đầu hồ sơ, theo quyền và trạng thái tài khoản. */
function HeaderActions({ profile, onOpen }: { profile: UserProfile; onOpen: (modal: OpenModal) => void }) {
  const { t } = useTranslation('c_org');
  const canReset = usePermission('USER_RESET_PASSWORD');
  const canLock = usePermission('USER_LOCK');
  const canEdit = usePermission('USER_EDIT');
  const moreItems: MenuProps['items'] = canEdit
    ? [
        { key: 'export', label: t('userProfile.exportData'), onClick: () => onOpen('export') },
        { key: 'delete', label: t('userProfile.delete'), danger: true, onClick: () => onOpen('delete') },
        { key: 'anonymize', label: t('userProfile.anonymize'), danger: true, onClick: () => onOpen('anonymize') },
      ]
    : [];
  return (
    <Space>
      {canReset ? <Button onClick={() => onOpen('reset')}>{t('users.resetPassword')}</Button> : null}
      {canLock && profile.status !== 'INACTIVE' ? (
        <Button onClick={() => onOpen('lock')}>{profile.status === 'LOCKED' ? t('users.unlock') : t('users.lock')}</Button>
      ) : null}
      {moreItems.length > 0 ? (
        <Dropdown menu={{ items: moreItems }} trigger={['click']}>
          <Button icon={<MoreOutlined />} aria-label={t('userProfile.moreActions')} />
        </Dropdown>
      ) : null}
    </Space>
  );
}

/** Trang hồ sơ nhân viên. */
export function EmployeeProfilePage() {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const notify = useNotify();
  const { userId } = useParams<{ userId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const id = parseUserId(userId);
  const userQuery = useUser(id);
  const canEdit = usePermission('USER_EDIT');
  const canCreate = usePermission('USER_CREATE');
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const profile = userQuery.data;
  const isCreating = id === null;
  const isInactive = profile?.status === 'INACTIVE';
  const readOnly = isCreating ? !canCreate : !canEdit || isInactive;
  const backToList = () => navigate(screenPath('SCR-35'));

  const handleCreated = (result: UserCreateResult) => {
    if (result.mailSent) {
      notify.show({ code: 'MSG-01' });
    } else {
      notify.show({ code: 'MSG-52' });
    }
    const target = screenPath('SCR-36', { userId: result.id });
    navigate(result.mailSent ? target : `${target}?${MAIL_FAILED_PARAM}=1`);
  };

  if (!isCreating && userQuery.isLoading) {
    return (
      <PageContainer>
        <Skeleton active paragraph={{ rows: 12 }} />
      </PageContainer>
    );
  }
  if (!isCreating && (userQuery.error || !profile)) {
    return (
      <PageContainer>
        <QueryErrorView error={userQuery.error} onRetry={() => void userQuery.refetch()} />
      </PageContainer>
    );
  }

  const title = profile ? (
    <Flex align="center" gap={token.marginSM}>
      <UserAvatar fullName={profile.fullName} avatarUrl={profile.avatarUrl} size={40} />
      <span>{profile.fullName}</span>
      <StatusTag tone={USER_STATUS_TONE[profile.status]}>{t(`users.status.${profile.status}`)}</StatusTag>
    </Flex>
  ) : (
    t('userProfile.createTitle')
  );

  const tabs = [
    {
      key: 'info',
      label: t('userProfile.infoTab'),
      children: (
        <Flex vertical gap={token.margin}>
          {profile ? <ManagedDepartmentsNote departments={profile.managedDepartments} /> : null}
          <EmployeeInfoForm key={profile?.id ?? 'new'} profile={profile} readOnly={readOnly} onCreated={handleCreated} onLeave={backToList} />
        </Flex>
      ),
    },
    {
      key: 'roles',
      label: t('userProfile.rolesTab'),
      children: <EmployeeRolesTab profile={profile} readOnly={readOnly} onAssign={() => setOpenModal('assign')} />,
    },
  ];

  const showMailFailed = profile !== undefined && searchParams.get(MAIL_FAILED_PARAM) === '1';
  const dropMailFailed = () => setSearchParams({}, { replace: true });
  const closeModal = () => setOpenModal(null);

  return (
    <PageContainer>
      <PageHeader title={title} description={profile?.username} extra={profile && !isInactive ? <HeaderActions profile={profile} onOpen={setOpenModal} /> : null} />
      <Flex vertical gap={token.margin}>
        {showMailFailed && profile ? <MailFailedBanner profile={profile} onDone={dropMailFailed} /> : null}
        {isInactive ? <Alert type="info" showIcon message={t('userProfile.inactiveBanner')} /> : null}
        <SectionCard>
          <Tabs items={tabs} />
        </SectionCard>
      </Flex>
      {profile ? (
        <>
          <ResetPasswordModal target={openModal === 'reset' ? profile : null} onClose={closeModal} />
          <LockUserModal target={openModal === 'lock' ? { ...profile, pendingCount: profile.ticketStats.pending } : null} onClose={closeModal} />
          <DeleteUserModal target={openModal === 'delete' ? profile : null} onClose={closeModal} onDeleted={backToList} />
          <ExportPersonalDataModal target={openModal === 'export' ? profile : null} onClose={closeModal} />
          <AnonymizeUserModal target={openModal === 'anonymize' ? profile : null} onClose={closeModal} />
          <AssignRolesModal
            targets={openModal === 'assign' ? [{ id: profile.id, fullName: profile.fullName, roleIds: profile.roles.map((role) => role.id) }] : null}
            onClose={closeModal}
          />
        </>
      ) : null}
    </PageContainer>
  );
}
