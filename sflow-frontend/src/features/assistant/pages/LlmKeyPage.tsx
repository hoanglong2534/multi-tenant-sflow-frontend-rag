/**
 * Trang Cấu hình khoá mô hình ngôn ngữ: doanh nghiệp chọn dùng khoá của nền tảng (trừ vào hạn mức lượt hỏi của gói) hay
 * khoá riêng (không trừ hạn mức, dùng cho cả trả lời và đánh chỉ mục). Khoá đã lưu chỉ hiện dạng che; kiểm thử khoá bằng
 * một yêu cầu thử, gỡ khoá riêng để quay về khoá nền tảng.
 */
import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, MinusCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Form, Input, Radio, Skeleton, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { UsageBar } from '@/components/status/UsageBar';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { currentLanguage } from '@/lib/i18n/i18n';
import type { LlmKeyMode } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';
import { usagePercent } from '@/utils/format/quota';
import { useConfirmDanger } from '@/components/modal/useConfirmDanger';

import { useAiKeyConfig, useAiUsage, useRemoveAiKey, useSaveAiKey, useTestAiKey } from '../api/knowledgeQueries';
import type { AiKeyConfig, AiKeyTestResult } from '../types/aiConfig';

/** Độ dài khoá riêng hợp lệ, ký tự. */
const KEY_MIN = 20;
const KEY_MAX = 340;
const KEY_INPUT_WIDTH = 420;

/** Giá trị biểu mẫu khoá riêng. */
interface KeyFormValues {
  /** Khoá dịch vụ mô hình ngôn ngữ người dùng dán vào. */
  apiKey: string;
}

/**
 * Chỉ báo kết quả kiểm thử khoá: chưa kiểm · hợp lệ kèm thời gian phản hồi · khoá đúng nhưng hết hạn mức của nhà cung
 * cấp (kèm giờ gọi lại nếu có) · không hợp lệ.
 */
function TestResultView({ result }: { result: AiKeyTestResult | undefined }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  if (!result) {
    return (
      <Typography.Text type="secondary" data-testid="key-test-result">
        <MinusCircleOutlined aria-hidden /> {t('llmKey.notTested')}
      </Typography.Text>
    );
  }
  if (result.quotaExhausted) {
    const text = result.retryAt ? t('llmKey.quotaExhaustedUntil', { time: formatDateTime(result.retryAt) }) : t('llmKey.quotaExhausted');
    return (
      <Typography.Text style={{ color: token.colorWarning }} data-testid="key-test-result">
        <ExclamationCircleFilled aria-hidden /> {text}
      </Typography.Text>
    );
  }
  if (result.valid) {
    return (
      <Typography.Text style={{ color: token.colorSuccess }} data-testid="key-test-result">
        <CheckCircleFilled aria-hidden /> {t('llmKey.valid', { ms: result.latencyMs ?? 0 })}
      </Typography.Text>
    );
  }
  return (
    <Typography.Text type="danger" data-testid="key-test-result">
      <CloseCircleFilled aria-hidden /> {t('llmKey.invalid')}
    </Typography.Text>
  );
}

/** Thanh lượt hỏi trong tháng, hoặc câu "không tính vào hạn mức" khi dùng khoá riêng; kèm liên kết trang mức dùng. */
function CallUsage({ mode }: { mode: LlmKeyMode }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const usage = useAiUsage('');
  const language = currentLanguage();
  const data = usage.data;
  return (
    <Flex vertical gap={token.marginXS} style={{ maxWidth: 520 }}>
      {mode === 'TENANT_KEY' ? (
        <Typography.Text>
          {t('knowledge.calls')}: <Typography.Text type="secondary">{t('llmKey.notCounted')}</Typography.Text>
        </Typography.Text>
      ) : null}
      {mode === 'PLATFORM_KEY' && data ? (
        <UsageBar
          label={t('knowledge.calls')}
          usedText={formatNumber(data.aiCallUsed, language)}
          limitText={data.aiCallLimit === null ? null : formatNumber(data.aiCallLimit, language)}
          percent={usagePercent(data.aiCallUsed, data.aiCallLimit)}
          unlimitedText={t('knowledge.unlimited')}
          overText={t('knowledge.over')}
        />
      ) : null}
      <TransitionLink to={screenPath('SCR-69')}>{t('knowledge.viewUsage')}</TransitionLink>
    </Flex>
  );
}

/** Nội dung trang khi đã biết khoá đang dùng. */
function KeyConfigView({ config }: { config: AiKeyConfig }) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const confirmDanger = useConfirmDanger();
  const [form] = Form.useForm<KeyFormValues>();
  const [mode, setMode] = useState<LlmKeyMode>(config.mode);
  const save = useSaveAiKey();
  const remove = useRemoveAiKey();
  const test = useTestAiKey();
  const applyFieldErrors = useServerFieldErrors(form);
  const hasSavedKey = config.mode === 'TENANT_KEY';

  const confirmRemove = () =>
    confirmDanger({
      title: t('llmKey.removeTitle'),
      content: t('llmKey.removeBody'),
      okText: t('llmKey.remove'),
      onOk: () => remove.mutateAsync().then(() => test.reset()),
    });

  /** Đổi nguồn khoá: về khoá nền tảng khi đang có khoá riêng thì phải gỡ khoá (có hỏi). */
  const changeMode = (next: LlmKeyMode) => {
    if (next === 'PLATFORM_KEY' && hasSavedKey) {
      confirmRemove();
      return;
    }
    setMode(next);
  };

  const submit = (values: KeyFormValues) =>
    save.mutate(values.apiKey.trim(), {
      onSuccess: () => {
        form.resetFields();
        test.reset();
      },
      onError: (error) => applyFieldErrors(error),
    });

  const testKey = () => {
    const typed = (form.getFieldValue('apiKey') as string | undefined)?.trim() ?? '';
    test.mutate(typed || null);
  };

  return (
    <Flex vertical gap={token.marginMD}>
      <SectionCard title={t('llmKey.sourceTitle')}>
        <Radio.Group value={hasSavedKey ? 'TENANT_KEY' : mode} onChange={(event) => changeMode(event.target.value as LlmKeyMode)} aria-label={t('llmKey.sourceTitle')}>
          <Flex vertical gap={token.marginXS}>
            <Radio value="PLATFORM_KEY">{t('llmKey.platform')}</Radio>
            <Radio value="TENANT_KEY">{t('llmKey.tenant')}</Radio>
          </Flex>
        </Radio.Group>
        <Typography.Paragraph type="secondary" style={{ marginTop: token.marginSM, marginBottom: 0 }}>
          {hasSavedKey || mode === 'TENANT_KEY' ? t('llmKey.tenantHint') : t('llmKey.platformHint')}
        </Typography.Paragraph>
      </SectionCard>

      {hasSavedKey || mode === 'TENANT_KEY' ? (
        <SectionCard title={t('llmKey.keyTitle')}>
          <Flex vertical gap={token.marginSM}>
            {hasSavedKey ? (
              <Flex gap={token.marginSM} align="center" wrap>
                <Typography.Text>{t('llmKey.savedKey')}</Typography.Text>
                <Typography.Text code data-testid="masked-key">
                  {config.maskedKey}
                </Typography.Text>
                {config.updatedAt ? <Typography.Text type="secondary">{t('llmKey.savedAt', { time: formatDateTime(config.updatedAt) })}</Typography.Text> : null}
                <Button danger size="small" loading={remove.isPending} onClick={confirmRemove}>
                  {t('llmKey.remove')}
                </Button>
              </Flex>
            ) : null}
            <Form<KeyFormValues> form={form} layout="vertical" onFinish={submit} requiredMark={false}>
              <FormErrorAlert error={save.error} />
              <Form.Item
                name="apiKey"
                label={hasSavedKey ? t('llmKey.newKey') : t('llmKey.key')}
                extra={t('llmKey.keyHint', { min: KEY_MIN, max: KEY_MAX })}
                rules={[{ required: true, whitespace: true, min: KEY_MIN, max: KEY_MAX, message: t('llmKey.keyRule', { min: KEY_MIN, max: KEY_MAX }) }]}
              >
                <Input.Password autoComplete="off" style={{ width: KEY_INPUT_WIDTH }} maxLength={KEY_MAX} />
              </Form.Item>
              <Flex gap={token.marginSM} align="center" wrap>
                <Button type="primary" htmlType="submit" loading={save.isPending}>
                  {t('llmKey.save')}
                </Button>
                <Button loading={test.isPending} onClick={testKey}>
                  {t('llmKey.test')}
                </Button>
                <TestResultView result={test.data} />
              </Flex>
            </Form>
            {test.data && !test.data.valid ? <Alert type="error" showIcon message={t('llmKey.invalidHint')} /> : null}
          </Flex>
        </SectionCard>
      ) : null}

      <SectionCard title={t('llmKey.usageTitle')}>
        <CallUsage mode={hasSavedKey ? 'TENANT_KEY' : 'PLATFORM_KEY'} />
      </SectionCard>
    </Flex>
  );
}

/** Trang Cấu hình khoá mô hình ngôn ngữ. */
export function LlmKeyPage() {
  const { t } = useTranslation('i_assistant');
  const config = useAiKeyConfig();
  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-63')} description={t('llmKey.description')} />
      <QueryStateView isLoading={config.isLoading} error={config.error} onRetry={() => void config.refetch()}>
        {config.data ? <KeyConfigView key={config.data.mode} config={config.data} /> : <Skeleton active />}
      </QueryStateView>
    </PageContainer>
  );
}
