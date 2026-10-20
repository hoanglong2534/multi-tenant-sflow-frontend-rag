/**
 * Trang Cấu hình vai trò và quyền: đặt mã, tên, mô tả và chọn tổ hợp quyền cho một vai trò từ danh mục quyền cố định.
 * Ba chế độ: tạo mới (có thể chép từ vai trò khác qua `?copyFrom=`), sửa, và chỉ xem — vai trò hệ thống hoặc người không
 * có quyền sửa vai trò. Dữ liệu lấy qua hook ở roleQueries.ts.
 */
import { Alert, App, Button, Col, Flex, Form, Input, Row, Skeleton, Space, theme, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { PermissionGroupList, type PermissionGroupEntry } from '@/components/rbac/PermissionGroupList';
import { PERMISSIONS, type PermissionCode } from '@/config/permissions';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { suggestCode } from '@/utils/text/suggest';

import { useCreateRole, usePermissionCatalog, useRole, useUpdateRole } from '../api/roleQueries';
import type { RoleDetail, RoleInput } from '../types/rbac';

/** Giá trị các ô thông tin vai trò. */
interface RoleFormValues {
  /** Mã vai trò. */
  roleCode: string;
  /** Tên vai trò. */
  roleName: string;
  /** Mô tả ngắn. */
  description: string;
}

const CODE_PATTERN = /^[A-Z0-9_]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;
const SEARCH_MAX = 100;

/** Đọc số nguyên dương từ chuỗi; `null` khi không có hoặc sai. */
function parseId(value: string | null | undefined): number | null {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Giá trị ban đầu của biểu mẫu: rỗng khi tạo mới, chép từ vai trò nguồn khi nhân bản, như cũ khi sửa. */
function initialValuesOf(role: RoleDetail | undefined, isCopy: boolean, copySuffix: string): RoleFormValues {
  if (!role) return { roleCode: '', roleName: '', description: '' };
  if (!isCopy) return { roleCode: role.roleCode, roleName: role.roleName, description: role.description ?? '' };
  const roleName = `${role.roleName} ${copySuffix}`;
  return { roleCode: suggestCode(roleName), roleName, description: role.description ?? '' };
}

/** Nhóm quyền lấy từ danh mục của máy chủ, đổi sang dạng của danh sách quyền. */
function toGroupEntries(catalog: ReturnType<typeof usePermissionCatalog>['data']): PermissionGroupEntry[] {
  return (catalog ?? []).map((group) => ({ key: group.group, permissions: group.permissions.map(({ code, name }) => ({ code, name })) }));
}

/** Biểu mẫu vai trò sau khi đã nạp xong dữ liệu cần thiết. */
function RoleEditor({ role, isCopy, groups }: { role: RoleDetail | undefined; isCopy: boolean; groups: PermissionGroupEntry[] }) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('ROLE_EDIT');
  const [form] = Form.useForm<RoleFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();

  const isEditing = role !== undefined && !isCopy;
  const isSystem = isEditing && role.isSystem;
  const readOnly = isSystem || !canEdit;
  const initialValues = useMemo(() => initialValuesOf(role, isCopy, t('roles.copySuffix')), [role, isCopy, t]);
  const initialCodes = useMemo(() => role?.permissionCodes ?? [], [role]);
  const [codes, setCodes] = useState<PermissionCode[]>(initialCodes);
  const [search, setSearch] = useState('');
  // Mã chỉ tự gợi ý theo tên cho tới khi người dùng tự sửa ô mã
  const [codeTouched, setCodeTouched] = useState(isEditing);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const saving = createRole.isPending || updateRole.isPending;
  const saveError = isEditing ? updateRole.error : createRole.error;

  const isDirty = () => {
    const values = form.getFieldsValue();
    const sameValues =
      values.roleCode === initialValues.roleCode &&
      values.roleName === initialValues.roleName &&
      values.description === initialValues.description;
    const sameCodes = codes.length === initialCodes.length && codes.every((code) => initialCodes.includes(code));
    return !(sameValues && sameCodes);
  };

  const backToList = () => navigate(screenPath('SCR-33'));

  const persist = async (values: RoleFormValues): Promise<boolean> => {
    const input: RoleInput = {
      roleCode: values.roleCode.trim(),
      roleName: values.roleName.trim(),
      description: values.description.trim() || null,
      permissionCodes: codes,
    };
    try {
      if (isEditing) {
        await updateRole.mutateAsync({ id: role.id, input });
      } else {
        await createRole.mutateAsync(input);
      }
      return true;
    } catch (error) {
      applyFieldErrors(error);
      return false;
    }
  };

  /** Lưu rồi về danh sách; vai trò không có quyền nào thì hỏi lại trước. */
  const submit = async (values: RoleFormValues) => {
    const saveAndLeave = async () => {
      if (await persist(values)) backToList();
    };
    if (codes.length > 0) {
      await saveAndLeave();
      return;
    }
    modal.confirm({
      title: t('roles.emptyPermissionsTitle'),
      content: <MessageText code="MSG-80" />,
      okText: t('roles.saveAnyway'),
      cancelText: t('common:action.cancel'),
      onOk: saveAndLeave,
    });
  };

  const cancel = () => {
    if (!readOnly && isDirty()) {
      setLeaveDialogOpen(true);
      return;
    }
    backToList();
  };

  const saveFromDialog = async () => {
    try {
      const values = await form.validateFields();
      if (await persist(values)) backToList();
    } catch {
      // Ô còn lỗi — đóng hộp hỏi để người dùng sửa ngay trên biểu mẫu
      setLeaveDialogOpen(false);
    }
  };

  return (
    <Form<RoleFormValues>
      form={form}
      layout="vertical"
      initialValues={initialValues}
      disabled={readOnly}
      onFinish={submit}
      onValuesChange={(changed: Partial<RoleFormValues>) => {
        if (changed.roleCode !== undefined) setCodeTouched(true);
        if (changed.roleName !== undefined && !codeTouched && !isEditing) {
          form.setFieldValue('roleCode', suggestCode(changed.roleName));
        }
      }}
    >
      <Flex vertical gap={token.marginLG}>
        {isSystem ? <Alert type="info" showIcon message={t('roles.systemBanner')} /> : null}
        <SectionCard title={t('roles.infoSection')}>
          <Row gutter={token.marginLG}>
            <Col xs={24} md={10}>
              <Form.Item
                name="roleCode"
                label={t('roles.code')}
                extra={isEditing ? t('roles.codeLocked') : t('roles.codeHint')}
                normalize={(value: string) => value.toUpperCase()}
                rules={[
                  { required: true, message: t('roles.codeRequired') },
                  { min: CODE_MIN, max: CODE_MAX, message: t('roles.codeLength', { min: CODE_MIN, max: CODE_MAX }) },
                  { pattern: CODE_PATTERN, message: t('roles.codePattern') },
                ]}
              >
                <Input disabled={readOnly || isEditing} maxLength={CODE_MAX} style={{ fontFamily: token.fontFamilyCode }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={14}>
              <Form.Item
                name="roleName"
                label={t('roles.name')}
                rules={[
                  { required: true, whitespace: true, message: t('roles.nameRequired') },
                  { min: NAME_MIN, max: NAME_MAX, message: t('roles.nameLength', { min: NAME_MIN, max: NAME_MAX }) },
                ]}
              >
                <Input maxLength={NAME_MAX} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label={t('roles.descriptionField')} rules={[{ max: DESCRIPTION_MAX }]}>
            <Input.TextArea rows={2} maxLength={DESCRIPTION_MAX} showCount />
          </Form.Item>
        </SectionCard>

        <SectionCard
          title={t('roles.permissionsSection')}
          extra={
            <Space>
              <Typography.Text data-testid="permission-counter" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {t('roles.selectedCount', { n: codes.length, total: PERMISSIONS.length })}
              </Typography.Text>
              {!readOnly && codes.length > 0 ? (
                <Button size="small" onClick={() => setCodes([])}>
                  {t('roles.clearSelection')}
                </Button>
              ) : null}
            </Space>
          }
        >
          <Flex vertical gap={token.margin}>
            {/* Ô tìm vẫn dùng được ở chế độ chỉ xem */}
            <Input.Search
              allowClear
              disabled={false}
              maxLength={SEARCH_MAX}
              placeholder={t('roles.searchPermission')}
              aria-label={t('roles.searchPermission')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              style={{ maxWidth: 360 }}
            />
            <PermissionGroupList groups={groups} value={codes} onChange={setCodes} readOnly={readOnly} search={search} noMatchText={t('roles.noPermissionMatch')} />
            <Alert type="info" showIcon message={t('roles.catalogNote')} />
          </Flex>
        </SectionCard>

        <FormErrorAlert error={saveError} />
        <FormActions>
          <Button disabled={false} onClick={cancel}>
            {readOnly ? t('roles.backToList') : t('common:action.cancel')}
          </Button>
          {readOnly ? null : (
            <Button type="primary" htmlType="submit" loading={saving}>
              {t('roles.save')}
            </Button>
          )}
        </FormActions>
      </Flex>
      <UnsavedChangesDialog
        open={leaveDialogOpen}
        saving={saving}
        onSaveAndLeave={() => void saveFromDialog()}
        onLeave={backToList}
        onStay={() => setLeaveDialogOpen(false)}
      />
    </Form>
  );
}

/** Trang cấu hình vai trò và quyền. */
export function RoleFormPage() {
  const { t } = useTranslation('c_org');
  const { roleId } = useParams<{ roleId: string }>();
  const [searchParams] = useSearchParams();
  const editingId = parseId(roleId);
  const copyFromId = editingId === null ? parseId(searchParams.get('copyFrom')) : null;
  const sourceId = editingId ?? copyFromId;
  const roleQuery = useRole(sourceId);
  const catalog = usePermissionCatalog();
  const isLoading = (sourceId !== null && roleQuery.isLoading) || catalog.isLoading;
  const role = roleQuery.data;

  let title = t('roles.createTitle');
  if (editingId !== null && role) title = role.roleName;

  let content;
  if (isLoading) {
    content = <Skeleton active paragraph={{ rows: 10 }} />;
  } else if (catalog.error || roleQuery.error) {
    // Không nạp được danh mục quyền thì không cho lưu — tránh ghi đè tập quyền bằng danh sách rỗng
    content = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else {
    content = <RoleEditor key={`${sourceId ?? 'new'}`} role={role} isCopy={copyFromId !== null} groups={toGroupEntries(catalog.data)} />;
  }

  return (
    <PageContainer>
      <PageHeader title={title} description={t('roles.formDescription')} />
      {content}
    </PageContainer>
  );
}
