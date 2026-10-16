/**
 * Hộp thêm hoặc sửa một cấp tổ chức của trang Cấu hình cấp tổ chức: tên cấp và mô tả. Thứ tự cấp mới do máy chủ gán
 * (cuối danh sách). Trùng tên báo dưới ô; đã đủ 5 cấp báo trong hộp.
 */
import { Button, Form, Input, Modal } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';

import { useCreateOrgLevel, useUpdateOrgLevel } from '../api/organizationQueries';
import type { OrgLevel, OrgLevelInput } from '../types/organization';

const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Props của `OrgLevelFormModal`. */
interface OrgLevelFormModalProps {
  /** Hộp đang mở. */
  open: boolean;
  /** Cấp đang sửa; `null` = thêm cấp mới. */
  level: OrgLevel | null;
  /** Đóng hộp (huỷ hoặc lưu xong). */
  onClose: () => void;
}

/** Giá trị của biểu mẫu cấp tổ chức. */
interface LevelFormValues {
  /** Tên cấp. */
  levelName: string;
  /** Mô tả; có thể bỏ trống. */
  description?: string;
}

/** Hộp biểu mẫu thêm, sửa cấp tổ chức. */
export function OrgLevelFormModal({ open, level, onClose }: OrgLevelFormModalProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const [form] = Form.useForm<LevelFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const createLevel = useCreateOrgLevel();
  const updateLevel = useUpdateOrgLevel();
  const saving = createLevel.isPending || updateLevel.isPending;
  const error = level ? updateLevel.error : createLevel.error;

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({ levelName: level?.levelName ?? '', description: level?.description ?? '' });
  }, [open, level, form]);

  const close = () => {
    form.resetFields();
    createLevel.reset();
    updateLevel.reset();
    onClose();
  };

  const submit = (values: LevelFormValues) => {
    const input: OrgLevelInput = { levelName: values.levelName.trim(), description: values.description?.trim() || null };
    const options = { onSuccess: close, onError: applyFieldErrors };
    if (level) {
      updateLevel.mutate({ id: level.id, input }, options);
    } else {
      createLevel.mutate(input, options);
    }
  };

  const title = level ? t('levels.editTitle', { name: level.levelName }) : t('levels.addTitle');

  return (
    <Modal open={open} title={title} onCancel={close} footer={null} destroyOnHidden>
      <FormErrorAlert error={error} />
      <Form<LevelFormValues> form={form} layout="vertical" onFinish={submit} disabled={saving}>
        <Form.Item
          name="levelName"
          label={t('levels.name')}
          rules={[
            { required: true, whitespace: true, message: t('levels.nameRequired') },
            { min: NAME_MIN, max: NAME_MAX, message: t('levels.nameLength') },
          ]}
        >
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="description" label={t('levels.descriptionField')} rules={[{ max: DESCRIPTION_MAX, message: t('levels.descriptionLength') }]}>
          <Input.TextArea rows={3} />
        </Form.Item>
        <FormActions>
          <Button onClick={close} disabled={false}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" htmlType="submit" loading={saving}>
            {t('common:action.save')}
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}
