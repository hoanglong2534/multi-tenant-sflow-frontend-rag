/**
 * Popup gán vai trò: cho một người (ghi lại toàn bộ vai trò của người đó) hoặc hàng loạt nhiều người (thêm vào vai trò hiện
 * có, hoặc thay toàn bộ). Khối xem trước cập nhật ngay khi tích chọn: quyền hiệu lực là hợp các tập quyền, bỏ trùng.
 * Không tự gỡ được vai trò quản trị của chính mình, và doanh nghiệp luôn còn ít nhất một quản trị viên — máy chủ chặn, lỗi
 * hiện ngay trong popup.
 */
import { useQueries } from '@tanstack/react-query';
import { Button, Flex, Form, Modal, Radio, Select, Tag, theme, Typography } from 'antd';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { PermissionGroupList, useLocalPermissionGroups } from '@/components/rbac/PermissionGroupList';
import { PERMISSIONS, type PermissionCode } from '@/config/permissions';
import { queryKeys } from '@/lib/query/queryKeys';

import { roleApi } from '../api/roleApi';
import { useAllRoles } from '../api/roleQueries';
import { useAssignRoles, useAssignRolesBulk } from '../api/userQueries';
import type { BulkRoleMode } from '../types/user';

/** Một người được gán vai trò. */
export interface RoleAssignTarget {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
  /** Khoá các vai trò đang giữ. */
  roleIds: number[];
}

/** Giá trị biểu mẫu gán vai trò. */
interface AssignRolesValues {
  /** Các vai trò được chọn. */
  roleIds: number[];
  /** Thêm vào vai trò đang có (`ADD`) hay thay toàn bộ (`REPLACE`). */
  mode: BulkRoleMode;
}

/** Props của `AssignRolesModal`. */
interface AssignRolesModalProps {
  /** Những người được gán: một người = gán đơn, nhiều người = gán hàng loạt; `null` = popup đóng. */
  targets: RoleAssignTarget[] | null;
  /** Gọi khi popup đóng. */
  onClose: () => void;
}

/** Hợp tập quyền của các vai trò đã chọn — nạp chi tiết từng vai trò để biết tập quyền. */
function useEffectivePermissions(roleIds: number[]): PermissionCode[] {
  const results = useQueries({
    queries: roleIds.map((id) => ({
      queryKey: queryKeys.organization.role(id),
      queryFn: () => roleApi.getRole(id),
      meta: { errorMode: 'inline' },
    })),
  });
  const codes = results.flatMap((result) => result.data?.permissionCodes ?? []);
  return [...new Set(codes)];
}

/** Popup gán vai trò cho một người hoặc nhiều người. */
export function AssignRolesModal({ targets, onClose }: AssignRolesModalProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const [form] = Form.useForm<AssignRolesValues>();
  const isOpen = targets !== null;
  const isBulk = (targets?.length ?? 0) > 1;
  const roles = useAllRoles(isOpen);
  const assignOne = useAssignRoles();
  const assignMany = useAssignRolesBulk();
  const mutation = isBulk ? assignMany : assignOne;
  const selectedRoleIds: number[] = Form.useWatch('roleIds', form) ?? [];
  const mode: BulkRoleMode = Form.useWatch('mode', form) ?? 'ADD';
  const effective = useEffectivePermissions(selectedRoleIds);
  const groups = useLocalPermissionGroups();

  const roleOptions = useMemo(
    () =>
      (roles.data?.items ?? []).map((role) => ({
        value: role.id,
        label: t('userModals.roleOption', { name: role.roleName, n: role.permissionCount }),
      })),
    [roles.data, t],
  );

  // Mở popup thì điền vai trò hiện có (gán đơn) hoặc để trống (gán hàng loạt)
  const firstTarget = targets?.[0];
  useEffect(() => {
    if (!isOpen) return;
    form.setFieldsValue({ roleIds: isBulk ? [] : (firstTarget?.roleIds ?? []), mode: 'ADD' });
  }, [isOpen, isBulk, firstTarget, form]);

  const close = () => {
    assignOne.reset();
    assignMany.reset();
    onClose();
  };

  const submit = async (values: AssignRolesValues) => {
    if (!targets || targets.length === 0) return;
    try {
      if (isBulk) {
        await assignMany.mutateAsync({ userIds: targets.map((target) => target.id), roleIds: values.roleIds, mode: values.mode });
      } else {
        await assignOne.mutateAsync({ id: targets[0]?.id ?? 0, roleIds: values.roleIds });
      }
      close();
    } catch {
      // Lỗi hiện ngay trong popup qua hộp báo lỗi
    }
  };

  const previewTitle = isBulk && mode === 'ADD' ? t('userModals.previewAdded') : t('userModals.previewEffective');

  return (
    <Modal
      open={isOpen}
      title={isBulk ? t('userModals.assignBulkTitle', { n: targets?.length ?? 0 }) : t('userModals.assignTitle')}
      onCancel={close}
      width={760}
      destroyOnHidden
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={close} disabled={mutation.isPending}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" loading={mutation.isPending} onClick={() => form.submit()}>
            {t('userModals.assignConfirm')}
          </Button>
        </Flex>
      }
    >
      <Form<AssignRolesValues> form={form} layout="vertical" onFinish={(values) => void submit(values)}>
        <Form.Item label={t('userModals.assignees')}>
          <Flex wrap gap={token.marginXXS}>
            {(targets ?? []).map((target) => (
              <Tag key={target.id} style={{ marginInlineEnd: 0 }}>
                {target.fullName}
              </Tag>
            ))}
          </Flex>
        </Form.Item>
        {isBulk ? (
          <Form.Item name="mode" label={t('userModals.bulkMode')}>
            <Radio.Group>
              <Radio value="ADD">{t('userModals.bulkAdd')}</Radio>
              <Radio value="REPLACE">{t('userModals.bulkReplace')}</Radio>
            </Radio.Group>
          </Form.Item>
        ) : null}
        <Form.Item
          name="roleIds"
          label={t('userModals.roles')}
          rules={isBulk ? [{ required: true, type: 'array', min: 1, message: t('userModals.rolesRequired') }] : []}
        >
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            loading={roles.isLoading}
            options={roleOptions}
            placeholder={t('userModals.rolesPlaceholder')}
          />
        </Form.Item>
        <Typography.Text strong>
          {previewTitle} · {t('userModals.permissionTotal', { n: effective.length, total: PERMISSIONS.length })}
        </Typography.Text>
        <div style={{ marginTop: token.marginXS, maxHeight: 320, overflowY: 'auto' }}>
          {/* Khoá theo tập quyền để các nhóm có quyền tự mở lại mỗi khi tập quyền đổi */}
          <PermissionGroupList key={[...effective].sort().join(',')} groups={groups} value={effective} readOnly noMatchText="" />
        </div>
        <FormErrorAlert error={mutation.error} />
      </Form>
    </Modal>
  );
}
