/**
 * Tab "Vai trò và quyền" của hồ sơ nhân viên: các vai trò đang giữ kèm nguồn gán (mặc định theo chức danh hay gán trực
 * tiếp), và quyền hiệu lực — hợp tập quyền của các vai trò — gom theo nhóm, chỉ đọc. Khi tạo mới chỉ xem trước vai trò mặc
 * định của chức danh đã chọn.
 */
import { Button, Empty, Flex, Tag, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { PermissionGroupList, useLocalPermissionGroups } from '@/components/rbac/PermissionGroupList';
import { PERMISSIONS } from '@/config/permissions';
import { usePermission } from '@/hooks/usePermission';

import { usePositionLadder } from '../api/organizationQueries';
import type { UserProfile } from '../types/user';

/** Props của `EmployeeRolesTab`. */
interface EmployeeRolesTabProps {
  /** Hồ sơ đang xem; `undefined` khi đang tạo mới. */
  profile: UserProfile | undefined;
  /** Chỉ xem — ẩn nút gán vai trò. */
  readOnly: boolean;
  /** Mở popup gán vai trò. */
  onAssign: () => void;
}

/** Tab vai trò và quyền hiệu lực của một nhân viên. */
export function EmployeeRolesTab({ profile, readOnly, onAssign }: EmployeeRolesTabProps) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const canAssign = usePermission('ROLE_EDIT') && !readOnly;
  const groups = useLocalPermissionGroups();
  // Nguồn gán (mặc định theo chức danh hay gán trực tiếp) cần danh mục chức danh — không xem được thì không ghi nguồn
  const canViewPositions = usePermission('POSITION_VIEW');
  const positions = usePositionLadder(canViewPositions).data?.items ?? [];

  if (!profile) {
    return <Typography.Paragraph type="secondary">{t('userProfile.rolesOnCreate')}</Typography.Paragraph>;
  }

  const position = positions.find((candidate) => candidate.id === profile.position?.id);
  const defaultRoleIds = position?.defaultRoles.map((role) => role.id) ?? [];
  const assignButton = canAssign ? (
    <Button type="primary" onClick={onAssign}>
      {t('userProfile.assignRoles')}
    </Button>
  ) : null;

  if (profile.roles.length === 0) {
    return <Empty description={t('userProfile.noRoles')}>{assignButton}</Empty>;
  }

  return (
    <Flex vertical gap={token.marginLG}>
      <Flex justify="space-between" align="center" gap={token.margin} wrap>
        <Flex wrap gap={token.marginXS} data-testid="assigned-roles">
          {profile.roles.map((role) => (
            <Tag key={role.id} color="processing" style={{ marginInlineEnd: 0, paddingBlock: token.paddingXXS }}>
              <Typography.Text strong>{role.roleName}</Typography.Text>
              {canViewPositions && (
                <>
                  <br />
                  <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                    {defaultRoleIds.includes(role.id) ? t('userProfile.sourceDefault') : t('userProfile.sourceDirect')}
                  </Typography.Text>
                </>
              )}
            </Tag>
          ))}
        </Flex>
        {assignButton}
      </Flex>
      <Typography.Text strong data-testid="effective-count">
        {t('userProfile.effectivePermissions', { n: profile.effectivePermissions.length, total: PERMISSIONS.length })}
      </Typography.Text>
      <PermissionGroupList
        key={profile.effectivePermissions.join(',')}
        groups={groups}
        value={profile.effectivePermissions}
        readOnly
        noMatchText=""
      />
    </Flex>
  );
}
