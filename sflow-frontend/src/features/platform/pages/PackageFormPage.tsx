/**
 * Trang Tạo và sửa gói dịch vụ: thông tin chung, 7 hạn mức, thông số CPU/RAM ghi trên hợp đồng, mô-đun, giá và chu kỳ.
 * Sửa gói mà giảm hạn mức làm doanh nghiệp đang dùng bị vượt thì phải xem danh sách và tích xác nhận mới lưu được.
 */
import { Alert, Button, Checkbox, Col, Flex, Form, Input, InputNumber, Row, Table, theme, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { MoneyInput } from '@/components/form/MoneyInput';
import { isMappedToField, useServerFieldErrors, type CodeFieldMap } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { isMsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatQuotaValue } from '@/utils/format/quota';

import { useCreatePackage, usePackageForEdit, usePreviewLimitImpact, useSetPackageActive, useUpdatePackage } from '../api/platformQueries';
import { AI_QUOTA_KEYS, QUOTA_DEFAULTS, QUOTA_RANGES } from '../components/quotaFormat';
import { QuotaInput } from '../components/QuotaInput';
import { StopSellingPackageModal } from '../components/StopSellingPackageModal';
import { QUOTA_KEYS, type LimitImpactRow, type PackageInput, type ServicePackage } from '../types/package';

const CODE_PATTERN = /^[A-Z0-9_]{2,30}$/;
/** Lỗi "mã gói đã tồn tại" máy chủ chỉ trả mã thông báo, không kèm ô — gắn vào ô Mã gói. */
const CODE_FIELDS: CodeFieldMap = { 'MSG-61': 'packageCode' };
const DURATION_RANGE = { min: 1, max: 60 };
const CPU_RANGE = { min: 250, max: 64_000 };
const RAM_RANGE = { min: 256, max: 262_144 };
const DEFAULT_DURATION_MONTHS = 12;

/** Giá trị biểu mẫu — trùng thân yêu cầu tạo gói, trừ `acknowledgeOverLimit` do màn tự thêm. */
type PackageFormValues = Omit<PackageInput, 'acknowledgeOverLimit'>;

/** Giá trị mặc định khi tạo gói mới. */
const CREATE_DEFAULTS: PackageFormValues = {
  packageCode: '',
  packageName: '',
  description: null,
  ...QUOTA_DEFAULTS,
  features: { tickets: true, report: true, ai: false },
  cpuLimitCores: null,
  cpuLimitMillicores: null,
  ramLimitMb: null,
  price: 0,
  durationMonths: DEFAULT_DURATION_MONTHS,
  isActive: true,
};

/** Lấy giá trị biểu mẫu từ gói đang sửa. */
function toFormValues(pkg: ServicePackage): PackageFormValues {
  const { id: _id, activeSubscriptionCount: _contracts, tenantCount: _tenants, createdAt: _createdAt, ...values } = pkg;
  return values;
}

/** `true` khi có ít nhất một hạn mức mới chặt hơn hạn mức cũ — chỉ khi đó mới cần xem trước tenant sẽ vượt. */
function hasStricterQuota(before: PackageFormValues, after: PackageFormValues): boolean {
  return QUOTA_KEYS.some((key) => {
    const oldLimit = before[key];
    const newLimit = after[key];
    if (newLimit === null) return false;
    return oldLimit === null || newLimit < oldLimit;
  });
}

/** Trang tạo hoặc sửa một gói dịch vụ. */
export function PackageFormPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const params = useParams<{ packageId?: string }>();
  const packageId = params.packageId ? Number(params.packageId) : undefined;
  const isEdit = packageId !== undefined;

  const [form] = Form.useForm<PackageFormValues>();
  const applyFieldErrors = useServerFieldErrors(form, CODE_FIELDS);
  const existing = usePackageForEdit(packageId);
  const createPackage = useCreatePackage();
  const updatePackage = useUpdatePackage(packageId ?? 0);
  const previewImpact = usePreviewLimitImpact(packageId ?? 0);
  const setActive = useSetPackageActive();

  const [impactRows, setImpactRows] = useState<LimitImpactRow[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [confirmStopSelling, setConfirmStopSelling] = useState(false);
  const aiEnabled = Form.useWatch(['features', 'ai'], form) ?? false;
  const isActiveValue = Form.useWatch('isActive', form) ?? true;

  useEffect(() => {
    if (existing.data) form.setFieldsValue(toFormValues(existing.data));
  }, [existing.data, form]);

  const saving = createPackage.isPending || updatePackage.isPending || previewImpact.isPending;
  const saveError = createPackage.error ?? updatePackage.error;
  const isFormLevelError = isAppError(saveError) && saveError.fields.length === 0 && !isMappedToField(saveError, CODE_FIELDS);
  const generalError = isFormLevelError && isMsgCode(saveError.code) ? saveError : null;
  const backToList = () => navigate(pathOf('SCR-11'));

  // Lưu xong luôn về danh sách gói — nên nút "Lưu và rời đi" của hộp hỏi thay đổi chưa lưu chỉ cần gửi biểu mẫu
  const onSaved = backToList;

  const submit = async (values: PackageFormValues) => {
    // Form không còn ô số nhân CPU cũ: gửi lại nguyên giá trị của gói để máy chủ không ghi đè thành rỗng
    const input: PackageInput = {
      ...values,
      packageCode: values.packageCode.trim().toUpperCase(),
      description: values.description?.trim() || null,
      cpuLimitCores: existing.data?.cpuLimitCores ?? null,
    };
    if (!isEdit) {
      createPackage.mutate(input, { onSuccess: onSaved, onError: applyFieldErrors });
      return;
    }
    // Sửa gói đang dùng mà siết hạn mức: xem trước doanh nghiệp sẽ vượt, bắt xác nhận có chủ đích
    const original = existing.data ? toFormValues(existing.data) : values;
    if (hasStricterQuota(original, values) && !acknowledged) {
      const rows = await previewImpact.mutateAsync(values);
      if (rows.length > 0) {
        setImpactRows(rows);
        return;
      }
    }
    updatePackage.mutate({ ...input, acknowledgeOverLimit: acknowledged }, { onSuccess: onSaved, onError: applyFieldErrors });
  };

  const onCancel = () => {
    if (form.isFieldsTouched()) {
      setAskLeave(true);
      return;
    }
    backToList();
  };

  /** Bỏ chọn *Đang bán* khi sửa gói đang bán thì phải qua popup xác nhận ngừng bán; còn lại đổi ngay trên biểu mẫu. */
  const onActiveChange = (checked: boolean) => {
    const wasOnSale = existing.data?.isActive === true;
    if (isEdit && wasOnSale && !checked) {
      setConfirmStopSelling(true);
      return;
    }
    form.setFieldValue('isActive', checked);
  };

  /** Ô hạn mức phải có số hoặc tích *Không giới hạn* — để trống là chưa nhập. */
  const requireQuotaValue = (_rule: unknown, value: number | null | undefined) => {
    if (value === undefined) return Promise.reject(new Error(t('packageForm.quotaRequired')));
    return Promise.resolve();
  };

  /** Bật trợ lý ảo thì số lượt gọi và trần số đoạn tri thức không được bằng 0. */
  const aiQuotaRule = ({ getFieldValue }: { getFieldValue: (name: string[]) => unknown }) => ({
    validator: (_rule: unknown, value: number | null | undefined) => {
      const aiOn = getFieldValue(['features', 'ai']) === true;
      if (aiOn && value === 0) return Promise.reject(new Error(t('packageForm.aiNeedsQuota')));
      return Promise.resolve();
    },
  });

  const quotaField = (key: (typeof QUOTA_KEYS)[number]) => {
    const range = QUOTA_RANGES[key];
    const isAiQuota = AI_QUOTA_KEYS.includes(key);
    const rules = isAiQuota ? [{ validator: requireQuotaValue }, aiQuotaRule] : [{ validator: requireQuotaValue }];
    return (
      <Col xs={24} md={12} key={key}>
        <Form.Item
          name={key}
          label={t(`quota.label.${key}`)}
          extra={isAiQuota ? t('packageForm.aiQuotaHint') : undefined}
          dependencies={isAiQuota ? [['features', 'ai']] : undefined}
          rules={rules}
        >
          <QuotaInput
            min={range.min}
            max={range.max}
            fallback={QUOTA_DEFAULTS[key] || range.min}
            suffix={key === 'storageLimitGb' ? 'GB' : undefined}
            disabled={saving}
          />
        </Form.Item>
      </Col>
    );
  };

  const title = isEdit ? t('packageForm.editTitle', { ten: existing.data?.packageName ?? '' }) : t('packageForm.createTitle');

  return (
    <PageContainer>
      <PageHeader title={title} breadcrumb={[{ title: t('common:screens.SCR-11') }, { title }]} />
      <QueryStateView isLoading={isEdit && existing.isLoading} error={existing.error} onRetry={() => void existing.refetch()}>
        <Form<PackageFormValues> form={form} layout="vertical" initialValues={CREATE_DEFAULTS} onFinish={(values) => void submit(values)} disabled={saving}>
          <Flex vertical gap={token.marginLG}>
            {generalError?.code && isMsgCode(generalError.code) ? (
              <Alert type="error" showIcon message={<MessageText code={generalError.code} params={generalError.params} serverMessage={generalError.serverMessage} reference={generalError.reference} />} />
            ) : null}

            <SectionCard title={t('packageForm.section.general')}>
              <Row gutter={token.marginLG}>
                <Col xs={24} md={8}>
                  <Form.Item
                    name="packageCode"
                    label={t('packageForm.code')}
                    extra={isEdit ? t('packageForm.codeLocked') : t('packageForm.codeHint')}
                    normalize={(value: string) => value.toUpperCase()}
                    rules={[
                      { required: true, message: t('packageForm.codeRequired') },
                      { pattern: CODE_PATTERN, message: t('packageForm.codePattern') },
                    ]}
                  >
                    <Input maxLength={30} disabled={isEdit} autoComplete="off" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={16}>
                  <Form.Item
                    name="packageName"
                    label={t('packageForm.name')}
                    rules={[{ required: true, whitespace: true, min: 3, max: 100, message: t('packageForm.nameRule') }]}
                  >
                    <Input maxLength={100} />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item name="description" label={t('packageForm.description')} rules={[{ max: 500 }]}>
                    <Input.TextArea rows={2} maxLength={500} showCount />
                  </Form.Item>
                </Col>
              </Row>
            </SectionCard>

            <SectionCard title={t('packageForm.section.quotas')}>
              <Row gutter={token.marginLG}>{QUOTA_KEYS.map(quotaField)}</Row>
            </SectionCard>

            <SectionCard title={t('packageForm.section.resources')}>
              <Alert type="info" showIcon message={t('packageForm.resourceLimitNote')} style={{ marginBottom: token.margin }} />
              <Row gutter={token.marginLG}>
                <Col xs={24} md={12}>
                  <Form.Item name="cpuLimitMillicores" label={t('packageForm.cpuMillicores')}>
                    <InputNumber<number> min={CPU_RANGE.min} max={CPU_RANGE.max} step={50} precision={0} suffix="m" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name="ramLimitMb" label={t('packageForm.ram')}>
                    <InputNumber<number> min={RAM_RANGE.min} max={RAM_RANGE.max} precision={0} suffix="MB" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
            </SectionCard>

            <SectionCard title={t('packageForm.section.modules')}>
              <Flex gap={token.marginLG} wrap>
                <Form.Item name={['features', 'tickets']} valuePropName="checked" noStyle>
                  <Checkbox disabled>{t('common:module.tickets')}</Checkbox>
                </Form.Item>
                <Form.Item name={['features', 'report']} valuePropName="checked" noStyle>
                  <Checkbox>{t('common:module.report')}</Checkbox>
                </Form.Item>
                <Form.Item name={['features', 'ai']} valuePropName="checked" noStyle>
                  <Checkbox>{t('common:module.ai')}</Checkbox>
                </Form.Item>
              </Flex>
              {aiEnabled ? (
                <Typography.Text type="secondary" style={{ display: 'block', marginTop: token.marginSM }}>
                  {t('packageForm.aiOnHint')}
                </Typography.Text>
              ) : null}
            </SectionCard>

            <SectionCard title={t('packageForm.section.price')}>
              <Row gutter={token.marginLG} align="bottom">
                <Col xs={24} md={10}>
                  <Form.Item name="price" label={t('packageForm.price')} rules={[{ required: true, message: t('packageForm.priceRequired') }]}>
                    <MoneyInput />
                  </Form.Item>
                </Col>
                <Col xs={24} md={6}>
                  <Form.Item name="durationMonths" label={t('packageForm.duration')} rules={[{ required: true, message: t('packageForm.durationRequired') }]}>
                    <InputNumber<number> min={DURATION_RANGE.min} max={DURATION_RANGE.max} precision={0} suffix={t('packageForm.monthUnit')} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  {/* Giá trị giữ ở ô ẩn; ô nhìn thấy tự điều khiển để bỏ chọn khi sửa phải qua popup ngừng bán trước */}
                  <Form.Item name="isActive" valuePropName="checked" hidden>
                    <Checkbox />
                  </Form.Item>
                  <Form.Item label=" " colon={false}>
                    <Checkbox checked={isActiveValue} onChange={(event) => onActiveChange(event.target.checked)}>
                      {t('packageForm.onSale')}
                    </Checkbox>
                  </Form.Item>
                </Col>
              </Row>
            </SectionCard>

            {impactRows.length > 0 ? (
              <Alert
                type="warning"
                showIcon
                message={t('packageForm.impactTitle', { n: new Set(impactRows.map((row) => row.tenantCode)).size })}
                description={
                  <Flex vertical gap={token.marginSM}>
                    <Table<LimitImpactRow>
                      size="small"
                      pagination={false}
                      rowKey={(row) => `${row.tenantCode}-${row.limit}`}
                      dataSource={impactRows}
                      columns={[
                        { key: 'tenant', title: t('packageForm.impactTenant'), render: (_value, row) => `${row.tenantName} (${row.tenantCode})` },
                        { key: 'limit', title: t('packageForm.impactQuota'), render: (_value, row) => t(`quota.label.${row.limit}`) },
                        { key: 'current', title: t('packageForm.impactCurrent'), render: (_value, row) => formatQuotaValue(row.limit, row.current, language, '') },
                        { key: 'new', title: t('packageForm.impactNew'), render: (_value, row) => formatQuotaValue(row.limit, row.newLimit, language, '') },
                      ]}
                    />
                    <Checkbox checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)}>
                      {t('packageForm.impactAcknowledge')}
                    </Checkbox>
                  </Flex>
                }
              />
            ) : null}

            <FormActions>
              {/* Huỷ luôn bấm được, kể cả khi biểu mẫu đang khoá */}
              <Button onClick={onCancel} disabled={false}>
                {t('common:action.cancel')}
              </Button>
              <Button type="primary" htmlType="submit" loading={saving} disabled={impactRows.length > 0 && !acknowledged}>
                {t('packageForm.save')}
              </Button>
            </FormActions>
          </Flex>
        </Form>
      </QueryStateView>

      <UnsavedChangesDialog
        open={askLeave}
        saving={saving}
        onStay={() => setAskLeave(false)}
        onLeave={backToList}
        onSaveAndLeave={() => {
          setAskLeave(false);
          form.submit();
        }}
      />
      <StopSellingPackageModal
        open={confirmStopSelling}
        packageName={existing.data?.packageName ?? ''}
        tenantCount={existing.data?.tenantCount ?? 0}
        loading={setActive.isPending}
        onCancel={() => setConfirmStopSelling(false)}
        onConfirm={() =>
          setActive.mutate(
            { id: packageId ?? 0, isActive: false },
            {
              onSuccess: () => {
                setConfirmStopSelling(false);
                form.setFieldValue('isActive', false);
              },
            },
          )
        }
      />
    </PageContainer>
  );
}
