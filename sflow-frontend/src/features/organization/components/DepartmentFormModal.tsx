/**
 * Hộp "Thêm và sửa đơn vị" của trang Sơ đồ tổ chức: mã, tên, mô tả, đơn vị cha, cấp (tự gợi ý cấp liền sau cấp của đơn vị
 * cha), trưởng và phó đơn vị. "Lưu và thêm tiếp" giữ hộp mở và giữ đơn vị cha đã chọn. Huỷ khi có thay đổi chưa lưu thì
 * hỏi lại trước khi bỏ. Lỗi sai bậc cấp, vòng lặp, vượt hạn mức hiện trong hộp; lỗi từng ô hiện dưới ô.
 */
import { Button, Descriptions, Form, Input, Modal, Select, theme, TreeSelect } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { UserPicker } from '@/components/form/UserPicker';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';

import { useCreateDepartment, useUpdateDepartment } from '../api/organizationQueries';
import type { DepartmentInput, DepartmentNode, DepartmentRow, OrgLevel } from '../types/organization';

import { branchIds, findById } from './departmentTree';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 150;
const DESCRIPTION_MAX = 500;
/** Bề rộng hộp — đủ cho hai ô chọn người và cây chọn đơn vị. */
const MODAL_WIDTH = 640;

/** Giá trị của biểu mẫu đơn vị. */
interface DepartmentFormValues {
  /** Mã đơn vị. */
  deptCode: string;
  /** Tên đơn vị. */
  deptName: string;
  /** Mô tả chức năng. */
  description?: string;
  /** Đơn vị cha; `undefined` = đơn vị gốc. */
  parentId?: number;
  /** Cấp tổ chức. */
  levelId?: number;
  /** Trưởng đơn vị. */
  managerId?: number;
  /** Phó đơn vị. */
  deputyManagerId?: number;
}

/** Props của `DepartmentFormModal`. */
interface DepartmentFormModalProps {
  /** Hộp đang mở. */
  open: boolean;
  /** Đơn vị đang sửa; `null` = thêm mới. */
  department: DepartmentNode | null;
  /** Đơn vị cha gợi sẵn khi thêm mới (đơn vị đang chọn trên cây); `null` = để trống. */
  defaultParentId: number | null;
  /** Cả cây đơn vị — nguồn của ô chọn đơn vị cha. */
  tree: DepartmentNode[];
  /** Danh mục cấp tổ chức. */
  levels: OrgLevel[];
  /** Đóng hộp. */
  onClose: () => void;
  /** Vừa thêm hoặc sửa xong một đơn vị — trang mở nhánh cha để đơn vị hiện ngay trên cây. */
  onSaved: (department: DepartmentRow) => void;
}

/** Cấp liền sau cấp của đơn vị cha; không có cha thì là cấp 1. `undefined` khi không còn cấp nào phía sau. */
function suggestLevelId(tree: DepartmentNode[], levels: OrgLevel[], parentId: number | undefined): number | undefined {
  const parent = findById(tree, parentId ?? null);
  const wantedOrder = parent ? parent.level.levelOrder + 1 : 1;
  return levels.find((level) => level.levelOrder === wantedOrder)?.id;
}

/** Giá trị ban đầu của biểu mẫu theo chế độ thêm hoặc sửa. */
function initialValues(department: DepartmentNode | null, defaultParentId: number | null, tree: DepartmentNode[], levels: OrgLevel[]): DepartmentFormValues {
  if (department) {
    return {
      deptCode: department.deptCode,
      deptName: department.deptName,
      description: department.description ?? '',
      parentId: department.parent?.id,
      levelId: department.level.id,
      managerId: department.manager?.id,
      deputyManagerId: department.deputyManager?.id,
    };
  }
  const parentId = defaultParentId ?? undefined;
  return { deptCode: '', deptName: '', description: '', parentId, levelId: suggestLevelId(tree, levels, parentId) };
}

/** Đổi giá trị biểu mẫu sang thân yêu cầu. */
function toInput(values: DepartmentFormValues): DepartmentInput {
  return {
    deptCode: values.deptCode.trim(),
    deptName: values.deptName.trim(),
    description: values.description?.trim() || null,
    levelId: values.levelId ?? 0,
    parentId: values.parentId ?? null,
    managerId: values.managerId ?? null,
    deputyManagerId: values.deputyManagerId ?? null,
  };
}

/** Hộp biểu mẫu thêm, sửa đơn vị. */
export function DepartmentFormModal({ open, department, defaultParentId, tree, levels, onClose, onSaved }: DepartmentFormModalProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const [form] = Form.useForm<DepartmentFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const createDepartment = useCreateDepartment();
  const updateDepartment = useUpdateDepartment();
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  // Bấm "Lưu và thêm tiếp" hay "Lưu" — đọc lúc lưu xong để quyết định đóng hộp hay giữ mở
  const addAnotherRef = useRef(false);
  const isEdit = department !== null;
  const saving = createDepartment.isPending || updateDepartment.isPending;
  const error = isEdit ? updateDepartment.error : createDepartment.error;

  const parentOptions = useMemo(() => {
    const blocked = new Set(department ? branchIds(department) : []);
    return toDepartmentOptions(tree, blocked);
  }, [tree, department]);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(initialValues(department, defaultParentId, tree, levels));
    // Chỉ nạp lại giá trị khi mở hộp — cây được làm mới sau mỗi lần lưu không được ghi đè thứ người dùng đang gõ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, department, defaultParentId]);

  const closeNow = () => {
    setConfirmingLeave(false);
    createDepartment.reset();
    updateDepartment.reset();
    onClose();
  };

  const requestClose = () => {
    if (form.isFieldsTouched()) {
      setConfirmingLeave(true);
      return;
    }
    closeNow();
  };

  const handleSaved = (saved: DepartmentRow) => {
    onSaved(saved);
    if (!addAnotherRef.current) {
      closeNow();
      return;
    }
    // Giữ đơn vị cha và cấp đã chọn để thêm liền nhiều đơn vị con cùng chỗ
    const { parentId, levelId } = form.getFieldsValue(['parentId', 'levelId']);
    form.resetFields();
    form.setFieldsValue({ parentId, levelId });
    createDepartment.reset();
  };

  const submit = (values: DepartmentFormValues) => {
    const input = toInput(values);
    const options = { onSuccess: handleSaved, onError: applyFieldErrors };
    if (department) {
      updateDepartment.mutate({ id: department.id, input }, options);
    } else {
      createDepartment.mutate(input, options);
    }
  };

  const saveWithMode = (addAnother: boolean) => {
    addAnotherRef.current = addAnother;
    form.submit();
  };

  /** Đổi đơn vị cha thì tự chọn lại cấp liền sau — người dùng vẫn đổi được nếu muốn. */
  const handleValuesChange = (changed: Partial<DepartmentFormValues>) => {
    if (!('parentId' in changed)) return;
    form.setFieldsValue({ levelId: suggestLevelId(tree, levels, changed.parentId) });
  };

  const title = department ? t('deptForm.editTitle', { name: department.deptName }) : t('deptForm.addTitle');

  return (
    <Modal open={open} title={title} onCancel={requestClose} footer={null} width={MODAL_WIDTH} destroyOnHidden maskClosable={false}>
      <FormErrorAlert error={error} />
      <Form<DepartmentFormValues> form={form} layout="vertical" onFinish={submit} onValuesChange={handleValuesChange} disabled={saving}>
        <Form.Item
          name="deptCode"
          label={t('deptForm.code')}
          extra={isEdit ? undefined : t('deptForm.codeHint')}
          normalize={(value: string) => value.toUpperCase()}
          rules={[
            { required: true, whitespace: true, message: t('deptForm.codeRequired') },
            { min: CODE_MIN, max: CODE_MAX, message: t('deptForm.codeRule') },
            { pattern: CODE_PATTERN, message: t('deptForm.codeRule') },
          ]}
        >
          <Input disabled={isEdit} autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="deptName"
          label={t('deptForm.name')}
          rules={[
            { required: true, whitespace: true, message: t('deptForm.nameRequired') },
            { min: NAME_MIN, max: NAME_MAX, message: t('deptForm.nameLength') },
          ]}
        >
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="description" label={t('deptForm.description')} rules={[{ max: DESCRIPTION_MAX, message: t('deptForm.descriptionLength') }]}>
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="parentId" label={t('deptForm.parent')}>
          <TreeSelect<number> {...DEPARTMENT_TREE_POPUP}
            allowClear
            showSearch
            treeNodeFilterProp="title"
            treeDefaultExpandAll
            placeholder={t('deptForm.parentPlaceholder')}
            treeData={parentOptions}
          />
        </Form.Item>
        <Form.Item name="levelId" label={t('deptForm.level')} extra={t('deptForm.levelHint')} rules={[{ required: true, message: t('deptForm.levelRequired') }]}>
          <Select<number> options={levels.map((level) => ({ value: level.id, label: `${level.levelOrder}. ${level.levelName}` }))} />
        </Form.Item>
        <Form.Item name="managerId" label={t('deptForm.manager')} extra={isEdit ? t('deptForm.managerChangeNote') : undefined}>
          <UserPicker
            id="managerId"
            // Form.Item tự gắn giá trị và hàm đổi giá trị vào ô — ô chỉ cần hàm rỗng cho đúng kiểu
            onChange={() => undefined}
            placeholder={t('deptForm.personPlaceholder')}
            selectedLabel={department?.manager?.fullName}
          />
        </Form.Item>
        <Form.Item
          name="deputyManagerId"
          label={t('deptForm.deputy')}
          dependencies={['managerId']}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_rule, value: number | undefined) => {
                const isSame = value !== undefined && value === getFieldValue('managerId');
                return isSame ? Promise.reject(new Error(t('deptForm.deputySameAsManager'))) : Promise.resolve();
              },
            }),
          ]}
        >
          <UserPicker
            id="deputyManagerId"
            onChange={() => undefined}
            placeholder={t('deptForm.personPlaceholder')}
            selectedLabel={department?.deputyManager?.fullName}
          />
        </Form.Item>
        {department ? (
          <Descriptions size="small" column={2} style={{ marginBottom: token.margin }}>
            <Descriptions.Item label={t('deptForm.memberCount')}>{department.memberCount}</Descriptions.Item>
            <Descriptions.Item label={t('deptForm.childCount')}>{department.childCount}</Descriptions.Item>
          </Descriptions>
        ) : null}
        <FormActions>
          <Button onClick={requestClose} disabled={false}>
            {t('common:action.cancel')}
          </Button>
          {isEdit ? null : (
            <Button loading={saving && addAnotherRef.current} onClick={() => saveWithMode(true)}>
              {t('deptForm.saveAndAdd')}
            </Button>
          )}
          <Button type="primary" loading={saving && !addAnotherRef.current} onClick={() => saveWithMode(false)}>
            {t('deptForm.save')}
          </Button>
        </FormActions>
      </Form>
      <UnsavedChangesDialog
        open={confirmingLeave}
        saving={saving}
        onStay={() => setConfirmingLeave(false)}
        onLeave={closeNow}
        onSaveAndLeave={() => {
          setConfirmingLeave(false);
          saveWithMode(false);
        }}
      />
    </Modal>
  );
}
