/**
 * Các ô phụ của biểu mẫu bước quy trình theo cách xác định người xử lý: chọn người, vai trò, bộ phận, cấp bậc.
 */
import { Form, Input, InputNumber, Select, TreeSelect } from 'antd';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { UserPicker } from '@/components/form/UserPicker';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import {
  useDirectoryDepartmentTree,
  useDirectoryPositions,
  useDirectoryRoles,
} from '@/lib/directory/orgDirectoryQueries';
import { type ApproverType } from '@/types/enums';

import type { WorkflowStep } from '../types/workflow';

const RANK_MIN = 1;

const RANK_MAX = 99;

const SUB_FIELD_WIDTH = 320;

/** Câu báo của một mã thông báo dạng chữ thường (bỏ thẻ in đậm) — để hiện dưới ô. */
export function plainMessage(t: TFunction, code: string, params: Record<string, unknown> = {}): string {
  const text = t(`common:msg.${code}`, { ...params, interpolation: { escapeValue: false } });
  return text.replace(/<\/?[bi]>/g, '');
}

/** Ô phụ của cách xác định người xử lý đang chọn: bậc, người, vai trò hoặc bộ phận. */
export function ApproverSubField({
  approverType,
  step,
  readOnly,
}: {
  approverType: ApproverType;
  step?: WorkflowStep;
  readOnly: boolean;
}) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const screenPath = useTenantScreenPath();
  const roles = useDirectoryRoles();
  const departments = useDirectoryDepartmentTree();
  const positions = useDirectoryPositions();

  if (approverType === 'RANK_THRESHOLD') {
    const noPositions = positions.data?.length === 0;
    return (
      <Form.Item
        name="approverRankLevel"
        label={t('step.rankLevel')}
        extra={
          noPositions ? (
            <span>
              {t('step.noPositions')}{' '}
              <TransitionLink to={screenPath('SCR-32')}>{t('step.positionsLink')}</TransitionLink>
            </span>
          ) : (
            t('step.rankHint')
          )
        }
        rules={[
          { required: true, type: 'integer', min: RANK_MIN, max: RANK_MAX, message: t('step.rankRequired') },
        ]}
      >
        <InputNumber min={RANK_MIN} max={RANK_MAX} precision={0} disabled={readOnly} style={{ width: 120 }} />
      </Form.Item>
    );
  }
  if (approverType === 'SPECIFIC_USER') {
    return (
      <Form.Item
        name="approverUserId"
        label={t('step.user')}
        rules={[{ required: true, message: plainMessage(t, 'MSG-94') }]}
        getValueFromEvent={(userId: number | undefined) => userId ?? null}
      >
        <UserPickerField
          selectedLabel={step?.approverUser?.name}
          placeholder={t('step.userPlaceholder')}
          disabled={readOnly}
        />
      </Form.Item>
    );
  }
  if (approverType === 'SPECIFIC_ROLE') {
    const options = (roles.data ?? []).map((role) => ({ value: role.id, label: role.roleName }));
    if (step?.approverRole && !options.some((option) => option.value === step.approverRole?.id)) {
      options.unshift({ value: step.approverRole.id, label: step.approverRole.name });
    }
    return (
      <Form.Item
        name="approverRoleId"
        label={t('step.role')}
        rules={[{ required: true, message: t('step.roleRequired') }]}
      >
        <Select<number>
          showSearch
          optionFilterProp="label"
          options={options}
          loading={roles.isLoading}
          disabled={readOnly}
          style={{ width: SUB_FIELD_WIDTH }}
        />
      </Form.Item>
    );
  }
  if (approverType === 'DEPARTMENT_POOL') {
    const tree = departments.data ?? [];
    const noDepartments = departments.isSuccess && tree.length === 0;
    return (
      <Form.Item
        name="handlingDepartmentId"
        label={t('step.department')}
        rules={[{ required: true, message: t('step.departmentRequired') }]}
        extra={
          noDepartments ? (
            <span>
              {t('step.noDepartments')}{' '}
              <TransitionLink to={screenPath('SCR-31')}>{t('step.departmentsLink')}</TransitionLink>
            </span>
          ) : undefined
        }
      >
        <TreeSelect<number>
          {...DEPARTMENT_TREE_POPUP}
          showSearch
          treeNodeFilterProp="title"
          treeDefaultExpandAll
          treeData={toDepartmentOptions(tree)}
          loading={departments.isLoading}
          disabled={readOnly}
          style={{ width: SUB_FIELD_WIDTH }}
        />
      </Form.Item>
    );
  }
  return null;
}

/** `UserPicker` trong Form.Item: antd truyền `value`, `onChange`, `id` vào; `null` đổi thành rỗng cho ô chọn. */
export function UserPickerField({
  id,
  value,
  onChange,
  selectedLabel,
  placeholder,
  disabled,
}: {
  id?: string;
  value?: number | null;
  onChange?: (userId: number | undefined) => void;
  selectedLabel?: string;
  placeholder: string;
  disabled: boolean;
}) {
  if (disabled) {
    return <Input value={selectedLabel ?? ''} disabled style={{ width: SUB_FIELD_WIDTH }} />;
  }
  return (
    <UserPicker
      id={id}
      value={value ?? undefined}
      onChange={(userId) => onChange?.(userId)}
      selectedLabel={selectedLabel}
      placeholder={placeholder}
      width={SUB_FIELD_WIDTH}
    />
  );
}
