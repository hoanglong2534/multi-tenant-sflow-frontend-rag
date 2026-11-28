/**
 * Hộp thêm hoặc sửa một lĩnh vực mẫu đơn: mã (khoá khi sửa), tên, biểu tượng chọn trong bộ có sẵn, mô tả. Mã gợi ý theo tên
 * cho tới khi người dùng tự sửa ô mã. Lỗi của máy chủ (mã trùng) hiện ngay dưới ô.
 */
import { Form, Input, Modal, Radio, Tooltip } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CategoryIcon } from '@/components/form-category/CategoryIcon';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { FORM_CATEGORY_ICONS, type FormCategoryIcon } from '@/types/enums';
import { suggestCode } from '@/utils/text/suggest';

import { useSaveCategory } from '../api/formQueries';
import type { FormCategory } from '../types/form';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;
/** Biểu tượng chọn sẵn khi thêm lĩnh vực mới. */
const DEFAULT_ICON: FormCategoryIcon = 'folder';

/** Giá trị các ô của hộp lĩnh vực. */
interface CategoryValues {
  /** Mã lĩnh vực. */
  categoryCode: string;
  /** Tên lĩnh vực. */
  categoryName: string;
  /** Biểu tượng của lĩnh vực. */
  icon: FormCategoryIcon;
  /** Mô tả ngắn. */
  description: string;
}

/** Props của `CategoryFormModal`. */
interface CategoryFormModalProps {
  /** Đang mở. */
  open: boolean;
  /** Lĩnh vực đang sửa; `null` = thêm mới. */
  category: FormCategory | null;
  /** Đóng hộp. */
  onClose: () => void;
}

/** Hộp thêm, sửa lĩnh vực. */
export function CategoryFormModal({ open, category, onClose }: CategoryFormModalProps) {
  const { t } = useTranslation(['d_form', 'common']);
  const [form] = Form.useForm<CategoryValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const save = useSaveCategory();
  const [codeTouched, setCodeTouched] = useState(false);
  const isEdit = category !== null;

  const initialValues: CategoryValues = {
    categoryCode: category?.categoryCode ?? '',
    categoryName: category?.categoryName ?? '',
    icon: category?.icon ?? DEFAULT_ICON,
    description: category?.description ?? '',
  };

  const close = () => {
    save.reset();
    setCodeTouched(false);
    onClose();
  };

  const submit = async (values: CategoryValues) => {
    const input = {
      categoryCode: values.categoryCode.trim(),
      categoryName: values.categoryName.trim(),
      icon: values.icon,
      description: values.description.trim() || null,
    };
    try {
      await save.mutateAsync({ id: category?.id ?? null, input });
      close();
    } catch (error) {
      applyFieldErrors(error);
    }
  };

  /** Gõ tên thì gợi ý mã (chỉ khi thêm mới và người dùng chưa tự sửa mã). */
  const onNameChange = (name: string) => {
    if (!isEdit && !codeTouched) form.setFieldValue('categoryCode', suggestCode(name, CODE_MAX));
  };

  return (
    <Modal
      open={open}
      title={category ? t('categories.editTitle', { name: category.categoryName }) : t('categories.addTitle')}
      okText={t('common:action.save')}
      cancelText={t('common:action.cancel')}
      onOk={() => form.submit()}
      onCancel={close}
      confirmLoading={save.isPending}
      destroyOnHidden
    >
      <FormErrorAlert error={save.error} />
      <Form<CategoryValues> form={form} layout="vertical" initialValues={initialValues} onFinish={(values) => void submit(values)} preserve={false}>
        <Form.Item
          name="categoryName"
          label={t('categories.name')}
          rules={[
            { required: true, whitespace: true, message: t('categories.nameRequired') },
            { min: NAME_MIN, max: NAME_MAX, message: t('categories.nameLength', { min: NAME_MIN, max: NAME_MAX }) },
          ]}
        >
          <Input maxLength={NAME_MAX} onChange={(event) => onNameChange(event.target.value)} />
        </Form.Item>
        <Form.Item
          name="categoryCode"
          label={t('categories.code')}
          extra={isEdit ? t('categories.codeLocked') : t('categories.codeHint')}
          rules={[
            { required: true, message: t('categories.codeRequired') },
            { pattern: CODE_PATTERN, message: t('categories.codePattern') },
            { min: CODE_MIN, max: CODE_MAX, message: t('categories.codeLength', { min: CODE_MIN, max: CODE_MAX }) },
          ]}
        >
          <Input maxLength={CODE_MAX} disabled={isEdit} onChange={() => setCodeTouched(true)} style={{ textTransform: 'uppercase' }} />
        </Form.Item>
        <Form.Item name="icon" label={t('categories.icon')}>
          <Radio.Group optionType="button" aria-label={t('categories.icon')}>
            {FORM_CATEGORY_ICONS.map((icon) => (
              <Tooltip key={icon} title={t(`categoryIcon.${icon}`)}>
                <Radio.Button value={icon} aria-label={t(`categoryIcon.${icon}`)}>
                  <CategoryIcon icon={icon} />
                </Radio.Button>
              </Tooltip>
            ))}
          </Radio.Group>
        </Form.Item>
        <Form.Item name="description" label={t('categories.descriptionLabel')} rules={[{ max: DESCRIPTION_MAX, message: t('categories.descriptionLength', { max: DESCRIPTION_MAX }) }]}>
          <Input.TextArea maxLength={DESCRIPTION_MAX} autoSize={{ minRows: 2 }} showCount />
        </Form.Item>
      </Form>
    </Modal>
  );
}
