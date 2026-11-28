/**
 * Hộp "Nhân bản mẫu đơn": mã mới (gợi ý mã gốc thêm `_COPY`), tên mới (thêm "(bản sao)"), chọn có chép quy trình đã gán
 * không — toàn bộ trường và ràng buộc luôn được chép. Bản sao là mẫu đơn nháp phiên bản 1; nhân bản không tính hạn mức,
 * hạn mức chỉ kiểm khi xuất bản.
 */
import { Checkbox, Flex, Form, Input, Modal } from 'antd';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';

import { useDuplicateForm } from '../api/formQueries';
import type { FormDetail, FormRow } from '../types/form';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 3;
const NAME_MAX = 200;
/** Hậu tố thêm vào mã gốc làm mã gợi ý của bản sao. */
const CODE_SUFFIX = '_COPY';

/** Giá trị các ô của hộp nhân bản. */
interface DuplicateValues {
  /** Mã của mẫu đơn mới. */
  formCode: string;
  /** Tên của mẫu đơn mới. */
  formName: string;
  /** Gán luôn quy trình của mẫu đơn gốc cho bản sao. */
  copyWorkflow: boolean;
}

/** Props của `DuplicateFormModal`. */
interface DuplicateFormModalProps {
  /** Mẫu đơn nguồn; `null` = hộp đóng. */
  source: FormRow | null;
  /** Đóng hộp. */
  onClose: () => void;
  /** Nhân bản xong; nhận bản sao. */
  onDuplicated: (copy: FormDetail) => void;
}

/** Hộp nhân bản mẫu đơn. */
export function DuplicateFormModal({ source, onClose, onDuplicated }: DuplicateFormModalProps) {
  const { t } = useTranslation(['d_form', 'common']);
  const [form] = Form.useForm<DuplicateValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const duplicate = useDuplicateForm();

  const close = () => {
    duplicate.reset();
    onClose();
  };

  const submit = async (values: DuplicateValues) => {
    if (!source) return;
    try {
      const copy = await duplicate.mutateAsync({
        id: source.id,
        input: { formCode: values.formCode.trim(), formName: values.formName.trim(), copyWorkflow: values.copyWorkflow },
      });
      close();
      onDuplicated(copy);
    } catch (error) {
      applyFieldErrors(error);
    }
  };

  const initialValues: DuplicateValues | undefined = source
    ? {
        formCode: `${source.formCode}${CODE_SUFFIX}`.slice(0, CODE_MAX),
        formName: `${source.formName} ${t('duplicate.nameSuffix')}`.slice(0, NAME_MAX),
        copyWorkflow: source.workflow !== null,
      }
    : undefined;

  return (
    <Modal
      open={source !== null}
      title={t('duplicate.title', { name: source?.formName ?? '' })}
      okText={t('duplicate.submit')}
      cancelText={t('common:action.cancel')}
      onOk={() => form.submit()}
      onCancel={close}
      confirmLoading={duplicate.isPending}
      destroyOnHidden
    >
      <FormErrorAlert error={duplicate.error} />
      <Form<DuplicateValues> form={form} layout="vertical" initialValues={initialValues} onFinish={(values) => void submit(values)} preserve={false}>
        <Form.Item
          name="formCode"
          label={t('duplicate.code')}
          extra={t('general.codeHint')}
          rules={[
            { required: true, message: t('general.codeRequired') },
            { pattern: CODE_PATTERN, message: t('general.codePattern') },
            { min: CODE_MIN, max: CODE_MAX, message: t('general.codeLength', { min: CODE_MIN, max: CODE_MAX }) },
          ]}
        >
          <Input maxLength={CODE_MAX} style={{ textTransform: 'uppercase' }} />
        </Form.Item>
        <Form.Item
          name="formName"
          label={t('duplicate.name')}
          rules={[
            { required: true, whitespace: true, message: t('general.nameRequired') },
            { min: NAME_MIN, max: NAME_MAX, message: t('general.nameLength', { min: NAME_MIN, max: NAME_MAX }) },
          ]}
        >
          <Input maxLength={NAME_MAX} />
        </Form.Item>
        <Form.Item label={t('duplicate.copyWhat')} required>
          <Flex vertical>
            <Checkbox checked disabled>
              {t('duplicate.copyFields')}
            </Checkbox>
            <Form.Item name="copyWorkflow" valuePropName="checked" noStyle>
              <Checkbox disabled={source?.workflow === null}>{t('duplicate.copyWorkflow', { name: source?.workflow?.workflowName ?? t('duplicate.noWorkflow') })}</Checkbox>
            </Form.Item>
          </Flex>
        </Form.Item>
      </Form>
    </Modal>
  );
}
