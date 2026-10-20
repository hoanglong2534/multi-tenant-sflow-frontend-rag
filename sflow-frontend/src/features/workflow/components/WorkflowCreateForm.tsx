/**
 * Biểu mẫu tạo quy trình (mã, tên, mô tả) ở trang cấu hình quy trình khi chưa có quy trình. Chép từ quy trình khác thì
 * điền sẵn tên kèm hậu tố "(bản sao)", mã gợi ý từ tên, và tạo bản sao đủ bước, điều kiện, luật chọn. Tạo xong báo trang
 * khoá quy trình mới để chuyển sang chế độ sửa.
 */
import { Button, Col, Form, Input, Row, theme } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { SectionCard } from '@/components/page/SectionCard';
import { suggestCode } from '@/utils/text/suggest';

import { useCreateWorkflow, useDuplicateWorkflow } from '../api/workflowQueries';
import type { WorkflowDetail } from '../types/workflow';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 3;
const NAME_MAX = 200;
const DESCRIPTION_MAX = 500;

/** Giá trị các ô của biểu mẫu tạo quy trình. */
interface CreateValues {
  /** Mã quy trình. */
  workflowCode: string;
  /** Tên quy trình. */
  workflowName: string;
  /** Mô tả ngắn. */
  description: string;
}

/** Props của `WorkflowCreateForm`. */
interface WorkflowCreateFormProps {
  /** Quy trình nguồn khi nhân bản; bỏ trống = tạo mới từ đầu. */
  source?: WorkflowDetail;
  /** Tạo xong; nhận khoá quy trình mới. */
  onCreated: (workflowId: number) => void;
  /** Bấm Huỷ. */
  onCancel: () => void;
}

/** Biểu mẫu tạo hoặc nhân bản quy trình. */
export function WorkflowCreateForm({ source, onCreated, onCancel }: WorkflowCreateFormProps) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const [form] = Form.useForm<CreateValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const createWorkflow = useCreateWorkflow();
  const duplicateWorkflow = useDuplicateWorkflow();
  // Mã tự gợi ý theo tên cho tới khi người dùng tự sửa ô mã
  const [codeTouched, setCodeTouched] = useState(false);
  const saving = createWorkflow.isPending || duplicateWorkflow.isPending;
  const saveError = source ? duplicateWorkflow.error : createWorkflow.error;

  const copyName = source ? `${source.workflowName} ${t('editor.cloneSuffix')}` : '';
  const initialValues: CreateValues = {
    workflowCode: source ? suggestCode(copyName) : '',
    workflowName: copyName,
    description: source?.description ?? '',
  };

  const submit = async (values: CreateValues) => {
    const workflowCode = values.workflowCode.trim();
    const workflowName = values.workflowName.trim();
    try {
      const created = source
        ? await duplicateWorkflow.mutateAsync({ id: source.id, input: { workflowCode, workflowName } })
        : await createWorkflow.mutateAsync({ workflowCode, workflowName, description: values.description.trim() || null });
      onCreated(created.id);
    } catch (error) {
      applyFieldErrors(error);
    }
  };

  return (
    <SectionCard>
      <Form<CreateValues>
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onFinish={(values) => void submit(values)}
        onValuesChange={(changed: Partial<CreateValues>) => {
          if (changed.workflowCode !== undefined) setCodeTouched(true);
          if (changed.workflowName !== undefined && !codeTouched) form.setFieldValue('workflowCode', suggestCode(changed.workflowName));
        }}
      >
        <Row gutter={token.marginLG}>
          <Col xs={24} md={10}>
            <Form.Item
              name="workflowCode"
              label={t('editor.code')}
              extra={t('editor.codeHint')}
              normalize={(value: string) => value.toUpperCase()}
              rules={[
                { required: true, message: t('editor.codeRequired') },
                { min: CODE_MIN, max: CODE_MAX, message: t('editor.codeLength', { min: CODE_MIN, max: CODE_MAX }) },
                { pattern: CODE_PATTERN, message: t('editor.codePattern') },
              ]}
            >
              <Input maxLength={CODE_MAX} style={{ fontFamily: token.fontFamilyCode }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={14}>
            <Form.Item
              name="workflowName"
              label={t('editor.name')}
              rules={[
                { required: true, whitespace: true, message: t('editor.nameRequired') },
                { min: NAME_MIN, max: NAME_MAX, message: t('editor.nameLength', { min: NAME_MIN, max: NAME_MAX }) },
              ]}
            >
              <Input maxLength={NAME_MAX} />
            </Form.Item>
          </Col>
        </Row>
        {source ? null : (
          <Form.Item name="description" label={t('editor.description')} rules={[{ max: DESCRIPTION_MAX }]}>
            <Input.TextArea rows={2} maxLength={DESCRIPTION_MAX} showCount />
          </Form.Item>
        )}
        <FormErrorAlert error={saveError} />
        <FormActions>
          <Button onClick={onCancel}>{t('common:action.cancel')}</Button>
          <Button type="primary" htmlType="submit" loading={saving}>
            {source ? t('editor.createClone') : t('editor.create')}
          </Button>
        </FormActions>
      </Form>
    </SectionCard>
  );
}
