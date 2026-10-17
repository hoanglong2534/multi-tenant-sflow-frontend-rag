/**
 * Trang Xem trước mẫu đơn: dựng biểu mẫu đúng như nhân viên sẽ thấy khi gửi đơn, cho nhập thử để kiểm ràng buộc và câu lỗi
 * tuỳ biến, nhưng không tạo bản ghi nào — hai nút Lưu nháp, Gửi đơn luôn khoá. Chọn được phiên bản khác cùng mã (xem lại cấu
 * trúc cũ) và khung hẹp như điện thoại. Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { EyeOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Form, Segmented, Select, Space, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { EmptyState } from '@/components/feedback/EmptyState';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { DynamicForm } from '@/components/form-renderer/DynamicForm';
import { PageContainer } from '@/components/page/PageContainer';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useFormTemplate, useFormVersions } from '../api/formQueries';
import { FormEditorHeader, type FormEditorStep } from '../components/FormEditorHeader';
import { PublishFormModal } from '../components/PublishFormModal';
import type { FormDetail } from '../types/form';
import { statusKeyOf } from '../utils/formStatus';

/** Bề rộng khung xem trên máy tính. */
const DESKTOP_WIDTH = 720;
/** Bề rộng khung giả lập điện thoại. */
const PHONE_WIDTH = 360;

/** Khung hiển thị đang chọn. */
type Viewport = 'desktop' | 'phone';

/** Đọc khoá mẫu đơn trên địa chỉ trang; `null` khi khoá sai. */
function parseId(raw: string | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) ? id : null;
}

/** Nội dung xem trước của một phiên bản. */
function Preview({ detail }: { detail: FormDetail }) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('FORM_EDIT');
  const canPublish = usePermission('FORM_PUBLISH');
  const versions = useFormVersions(detail.id);
  const [form] = Form.useForm();
  const [viewport, setViewport] = useState<Viewport>('desktop');
  const [lastFieldKey, setLastFieldKey] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const isLatest = detail.id === detail.latestVersionId;
  const statusKey = statusKeyOf(detail.status, detail.archiveReason);

  const backToBuilder = () => {
    const query = lastFieldKey ? `?field=${encodeURIComponent(lastFieldKey)}` : '';
    navigate(`${screenPath('SCR-42', { formId: detail.id })}${query}`);
  };

  const goToStep = (step: FormEditorStep) => {
    if (step === 'general') navigate(screenPath('SCR-41', { formId: detail.id }));
    if (step === 'builder') backToBuilder();
    if (step === 'publish') setPublishOpen(true);
  };

  const tryValidate = async () => {
    const result = await form.validateFields().catch(() => null);
    setChecked(result !== null);
  };

  const versionOptions = (versions.data ?? []).map((version) => ({
    value: version.id,
    label: t('preview.versionOption', { version: version.version, status: t(`status.${statusKeyOf(version.status, version.archiveReason)}`) }),
  }));
  const blockedReason = t('preview.blocked');

  return (
    <>
      <FormEditorHeader form={detail} current="preview" onStepClick={goToStep} canPublish={canPublish} showVersionBanner={false} />
      <Alert
        type="info"
        showIcon
        icon={<EyeOutlined />}
        data-testid="preview-banner"
        message={t('preview.banner')}
        description={t('preview.viewing', { name: detail.formName, version: detail.version, status: t(`status.${statusKey}`) })}
        action={
          <Space>
            {canEdit && isLatest ? <Button onClick={backToBuilder}>{t('preview.backToEdit')}</Button> : null}
            {canPublish && detail.status === 'DRAFT' ? (
              <Button type="primary" onClick={() => setPublishOpen(true)}>
                {t('builder.publish')}
              </Button>
            ) : null}
          </Space>
        }
        style={{ marginBottom: token.margin }}
      />
      <Flex gap={token.margin} align="center" wrap style={{ marginBottom: token.margin }}>
        {versionOptions.length > 1 ? (
          <Select<number>
            aria-label={t('preview.version')}
            value={detail.id}
            options={versionOptions}
            style={{ minWidth: 220 }}
            onChange={(id) => navigate(screenPath('SCR-43', { formId: id }), { replace: true })}
          />
        ) : null}
        <Segmented<Viewport>
          aria-label={t('preview.viewport')}
          value={viewport}
          onChange={setViewport}
          options={[
            { value: 'desktop', label: t('preview.desktop') },
            { value: 'phone', label: t('preview.phone') },
          ]}
        />
      </Flex>
      {detail.fields.length === 0 ? (
        <Card>
          <EmptyState
            description={t('preview.empty')}
            action={
              canEdit && isLatest ? (
                <Button type="primary" onClick={backToBuilder}>
                  {t('preview.toBuilder')}
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <Card style={{ width: viewport === 'phone' ? PHONE_WIDTH : '100%', maxWidth: DESKTOP_WIDTH, marginInline: 'auto' }} data-testid="preview-frame" data-viewport={viewport}>
          <Typography.Title level={5} style={{ marginTop: 0 }}>
            {detail.formName}
          </Typography.Title>
          {detail.description ? <Typography.Paragraph type="secondary">{detail.description}</Typography.Paragraph> : null}
          <DynamicForm
            key={detail.id}
            fields={detail.fields}
            form={form}
            onFieldChange={(fieldKey) => {
              setLastFieldKey(fieldKey);
              setChecked(false);
            }}
          />
          {checked ? <Alert type="success" showIcon message={t('preview.valid')} style={{ marginBottom: token.margin }} /> : null}
          <Flex justify="flex-end" gap={token.marginXS} wrap>
            <Button onClick={() => void tryValidate()}>{t('preview.check')}</Button>
            <DisabledReason reason={blockedReason}>
              <Button disabled>{t('preview.saveDraft')}</Button>
            </DisabledReason>
            <DisabledReason reason={blockedReason}>
              <Button type="primary" disabled>
                {t('preview.submit')}
              </Button>
            </DisabledReason>
          </Flex>
        </Card>
      )}
      <PublishFormModal formId={publishOpen ? detail.id : null} onClose={() => setPublishOpen(false)} />
    </>
  );
}

/** Trang xem trước một phiên bản mẫu đơn. */
export function FormPreviewPage() {
  const { formId } = useParams<{ formId: string }>();
  const form = useFormTemplate(parseId(formId));
  return (
    <PageContainer>
      <QueryStateView isLoading={form.isLoading} error={form.error} onRetry={() => void form.refetch()}>
        {form.data ? <Preview key={form.data.id} detail={form.data} /> : null}
      </QueryStateView>
    </PageContainer>
  );
}
