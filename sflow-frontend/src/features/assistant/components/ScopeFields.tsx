/**
 * Nhóm ô chọn phạm vi được đọc của tài liệu tri thức, đặt trong một biểu mẫu antd (`Form`): toàn doanh nghiệp, theo đơn vị
 * (gồm đơn vị con) hoặc theo vai trò, kèm câu nhắc người ngoài phạm vi chỉ nhận câu "không tìm thấy căn cứ". Dùng ở trang tải
 * tài liệu lên và trang sửa tài liệu.
 */
import { Alert, Flex, Form, Radio, Select, theme, TreeSelect, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useDirectoryDepartmentTree, useDirectoryRoles } from '@/lib/directory/orgDirectoryQueries';
import { DOC_SCOPE_TYPES, type DocScopeType } from '@/types/enums';

/** Bề rộng ô chọn đơn vị, vai trò. */
const PICKER_WIDTH = 320;

/** Giá trị các ô phạm vi trong biểu mẫu. */
export interface ScopeFormValues {
  /** Loại phạm vi. */
  scopeType: DocScopeType;
  /** Khoá đơn vị khi theo đơn vị. */
  scopeDeptId?: number | null;
  /** Khoá vai trò khi theo vai trò. */
  scopeRoleId?: number | null;
}

/** Props của `ScopeFields`. */
interface ScopeFieldsProps {
  /** Khoá mọi ô. */
  disabled?: boolean;
  /** Nhãn của nhóm ô, ví dụ "Phạm vi truy cập — áp cho mọi tệp trong lượt này". */
  label: string;
}

/** Ô chọn đơn vị hiện khi chọn phạm vi theo đơn vị; chưa khai đơn vị thì báo kèm liên kết trang Cơ cấu tổ chức. */
function DepartmentPicker({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation('i_assistant');
  const screenPath = useTenantScreenPath();
  const departments = useDirectoryDepartmentTree();
  const tree = departments.data ?? [];
  if (departments.isSuccess && tree.length === 0) {
    return (
      <Typography.Text type="secondary">
        {t('scopeField.noDepartments')} <TransitionLink to={screenPath('SCR-31')}>{t('scopeField.openOrg')}</TransitionLink>
      </Typography.Text>
    );
  }
  return (
    <Form.Item name="scopeDeptId" rules={[{ required: true, message: t('scopeField.departmentRequired') }]} style={{ marginBottom: 0 }}>
      <TreeSelect<number> {...DEPARTMENT_TREE_POPUP}
        aria-label={t('scopeField.department')}
        placeholder={t('scopeField.department')}
        showSearch
        treeNodeFilterProp="title"
        treeDefaultExpandAll
        treeData={toDepartmentOptions(tree)}
        loading={departments.isLoading}
        disabled={disabled}
        style={{ width: PICKER_WIDTH }}
      />
    </Form.Item>
  );
}

/** Ô chọn vai trò hiện khi chọn phạm vi theo vai trò; chưa khai vai trò thì báo kèm liên kết trang Vai trò. */
function RolePicker({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation('i_assistant');
  const screenPath = useTenantScreenPath();
  const roles = useDirectoryRoles();
  const options = (roles.data ?? []).map((role) => ({ value: role.id, label: role.roleName }));
  if (roles.isSuccess && options.length === 0) {
    return (
      <Typography.Text type="secondary">
        {t('scopeField.noRoles')} <TransitionLink to={screenPath('SCR-33')}>{t('scopeField.openRoles')}</TransitionLink>
      </Typography.Text>
    );
  }
  return (
    <Form.Item name="scopeRoleId" rules={[{ required: true, message: t('scopeField.roleRequired') }]} style={{ marginBottom: 0 }}>
      <Select<number>
        aria-label={t('scopeField.role')}
        placeholder={t('scopeField.role')}
        showSearch
        optionFilterProp="label"
        options={options}
        loading={roles.isLoading}
        disabled={disabled}
        style={{ width: PICKER_WIDTH }}
      />
    </Form.Item>
  );
}

/** Nhóm ô phạm vi được đọc. */
export function ScopeFields({ disabled, label }: ScopeFieldsProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const form = Form.useFormInstance<ScopeFormValues>();
  const scopeType = Form.useWatch('scopeType', form);
  return (
    <Flex vertical gap={token.marginSM}>
      <Form.Item name="scopeType" label={label} rules={[{ required: true }]} style={{ marginBottom: 0 }}>
        <Radio.Group disabled={disabled}>
          <Flex vertical gap={token.marginXS}>
            {DOC_SCOPE_TYPES.map((type) => (
              <Radio key={type} value={type}>
                {t(`scopeField.option.${type}`)}
              </Radio>
            ))}
          </Flex>
        </Radio.Group>
      </Form.Item>
      {scopeType === 'DEPARTMENT' ? <DepartmentPicker disabled={disabled} /> : null}
      {scopeType === 'ROLE' ? <RolePicker disabled={disabled} /> : null}
      <Alert type="warning" showIcon message={t('scopeField.outsideHint')} />
    </Flex>
  );
}
