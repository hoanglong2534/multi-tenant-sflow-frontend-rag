/**
 * Ngăn kéo thêm, sửa chức danh của trang Danh mục chức danh: mã (khoá sau khi lưu), tên, thứ bậc 1–99 kèm chú thích,
 * đơn vị áp dụng (trống = dùng chung), mô tả, vai trò gán mặc định. Đổi thứ bậc mà có quy trình đang dùng thứ bậc thì
 * máy chủ trả câu nhắc, ngăn kéo hiện câu đó sau khi lưu.
 */
import { App, Button, Descriptions, Drawer, Form, Input, InputNumber, Select, theme, TreeSelect } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';

import { useCreatePosition, useRoleOptions, useUpdatePosition } from '../api/organizationQueries';
import type { DepartmentNode, PositionInput, PositionRow, PositionSaveResult } from '../types/organization';


const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 100;
const RANK_MIN = 1;
const RANK_MAX = 99;
/** Thứ bậc gợi sẵn khi thêm chức danh mới. */
const DEFAULT_RANK = 5;
const DESCRIPTION_MAX = 500;
/** Bề rộng ngăn kéo — một cột ô nhập. */
const DRAWER_WIDTH = 480;

/** Giá trị của biểu mẫu chức danh. */
interface PositionFormValues {
  /** Mã chức danh. */
  positionCode: string;
  /** Tên chức danh. */
  positionName: string;
  /** Thứ bậc. */
  rankLevel: number;
  /** Đơn vị áp dụng; `undefined` = dùng chung. */
  departmentId?: number;
  /** Mô tả. */
  description?: string;
  /** Vai trò gán mặc định. */
  defaultRoleIds: number[];
}

/** Props của `PositionDrawer`. */
interface PositionDrawerProps {
  /** Ngăn kéo đang mở. */
  open: boolean;
  /** Chức danh đang sửa; `null` = thêm mới. */
  position: PositionRow | null;
  /** Cây đơn vị — nguồn của ô chọn đơn vị áp dụng. */
  tree: DepartmentNode[];
  /** Đóng ngăn kéo. */
  onClose: () => void;
}

/** Giá trị ban đầu của biểu mẫu theo chế độ thêm hoặc sửa. */
function initialValues(position: PositionRow | null): PositionFormValues {
  if (!position) return { positionCode: '', positionName: '', rankLevel: DEFAULT_RANK, description: '', defaultRoleIds: [] };
  return {
    positionCode: position.positionCode,
    positionName: position.positionName,
    rankLevel: position.rankLevel,
    departmentId: position.department?.id,
    description: position.description ?? '',
    defaultRoleIds: position.defaultRoles.map((role) => role.id),
  };
}

/** Đổi giá trị biểu mẫu sang thân yêu cầu. */
function toInput(values: PositionFormValues): PositionInput {
  return {
    positionCode: values.positionCode.trim(),
    positionName: values.positionName.trim(),
    rankLevel: values.rankLevel,
    departmentId: values.departmentId ?? null,
    description: values.description?.trim() || null,
    defaultRoleIds: values.defaultRoleIds ?? [],
  };
}

/** Ngăn kéo biểu mẫu thêm, sửa chức danh. */
export function PositionDrawer({ open, position, tree, onClose }: PositionDrawerProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const [form] = Form.useForm<PositionFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const createPosition = useCreatePosition();
  const updatePosition = useUpdatePosition();
  const roles = useRoleOptions(open);
  const isEdit = position !== null;
  const saving = createPosition.isPending || updatePosition.isPending;
  const error = isEdit ? updatePosition.error : createPosition.error;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(initialValues(position));
  }, [open, position, form]);

  const close = () => {
    createPosition.reset();
    updatePosition.reset();
    onClose();
  };

  const onSaved = (result: PositionSaveResult) => {
    if (result.rankWarning) modal.warning({ title: t('positions.rank'), content: result.rankWarning });
    close();
  };

  const submit = (values: PositionFormValues) => {
    const input = toInput(values);
    const options = { onSuccess: onSaved, onError: applyFieldErrors };
    if (position) {
      updatePosition.mutate({ id: position.id, input }, options);
    } else {
      createPosition.mutate(input, options);
    }
  };

  const title = position ? t('positions.editTitle', { name: position.positionName }) : t('positions.addTitle');
  const roleOptions = (roles.data?.items ?? []).map((role) => ({ value: role.id, label: role.roleName }));

  return (
    <Drawer open={open} onClose={close} width={DRAWER_WIDTH} title={title} destroyOnHidden>
      <FormErrorAlert error={error} />
      <Form<PositionFormValues> form={form} layout="vertical" onFinish={submit} disabled={saving}>
        <Form.Item
          name="positionCode"
          label={t('positions.code')}
          extra={isEdit ? undefined : t('positions.codeHint')}
          normalize={(value: string) => value.toUpperCase()}
          rules={[
            { required: true, whitespace: true, message: t('positions.codeRequired') },
            { min: CODE_MIN, max: CODE_MAX, message: t('positions.codeRule') },
            { pattern: CODE_PATTERN, message: t('positions.codeRule') },
          ]}
        >
          <Input disabled={isEdit} autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="positionName"
          label={t('positions.name')}
          rules={[
            { required: true, whitespace: true, message: t('positions.nameRequired') },
            { min: NAME_MIN, max: NAME_MAX, message: t('positions.nameLength') },
          ]}
        >
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="rankLevel"
          label={t('positions.rank')}
          extra={t('positions.rankHint')}
          rules={[
            { required: true, message: t('positions.rankRequired') },
            { type: 'integer', min: RANK_MIN, max: RANK_MAX, message: t('positions.rankRange') },
          ]}
        >
          <InputNumber min={RANK_MIN} max={RANK_MAX} precision={0} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="departmentId" label={t('positions.department')}>
          <TreeSelect<number> {...DEPARTMENT_TREE_POPUP}
            allowClear
            showSearch
            treeNodeFilterProp="title"
            treeDefaultExpandAll
            placeholder={t('positions.departmentPlaceholder')}
            treeData={toDepartmentOptions(tree)}
          />
        </Form.Item>
        <Form.Item name="description" label={t('positions.descriptionField')} rules={[{ max: DESCRIPTION_MAX, message: t('positions.descriptionLength') }]}>
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="defaultRoleIds" label={t('positions.defaultRoles')} extra={t('positions.defaultRolesHint')}>
          <Select<number[]> mode="multiple" allowClear optionFilterProp="label" loading={roles.isLoading} placeholder={t('positions.defaultRolesPlaceholder')} options={roleOptions} />
        </Form.Item>
        {position ? (
          <Descriptions size="small" column={1} style={{ marginBottom: token.margin }}>
            <Descriptions.Item label={t('positions.holderCount')}>{position.holderCount}</Descriptions.Item>
          </Descriptions>
        ) : null}
        <FormActions>
          <Button onClick={close} disabled={false}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" htmlType="submit" loading={saving}>
            {t('common:action.save')}
          </Button>
        </FormActions>
      </Form>
    </Drawer>
  );
}
