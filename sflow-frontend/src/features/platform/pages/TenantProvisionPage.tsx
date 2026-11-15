/**
 * Trang Khởi tạo doanh nghiệp, ba bước:
 * 1. Thông tin doanh nghiệp — mã được kiểm trùng ngay khi rời ô, trùng thì không sang bước 2.
 * 2. Gói dịch vụ, ngày hiệu lực, tài khoản quản trị đầu tiên, điều khoản xử lý dữ liệu cá nhân (phải tích mới khởi tạo được).
 * 3. Khởi tạo — sáu bước con chạy nền, trang cập nhật tiến trình mỗi giây; lỗi thì cho chạy lại.
 */
import { CheckCircleFilled } from '@ant-design/icons';
import { Alert, Button, Checkbox, Col, DatePicker, Flex, Form, Input, Result, Row, Select, Steps, theme, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { DrawnCheck, RESULT_ICON_SIZE } from '@/components/motion/DrawnCheck';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { isMsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import type { Language } from '@/types/enums';
import { formatDate } from '@/utils/format/dateTime';
import { TENANT_CODE_PATTERN } from '@/utils/text/tenantCode';

import { useContactRequest, useLinkContactRequestTenant } from '../api/contactRequestQueries';
import { useActivePackages, useCreateTenant, useEnsureTenantCodeAvailability, useProvisioning, useTenantCodeAvailability } from '../api/platformQueries';
import { PackageCardPicker } from '../components/PackageCardPicker';
import { splitProvisionError } from '../components/provisionError';
import { ProvisionRetryModal } from '../components/ProvisionRetryModal';
import { ProvisionSteps } from '../components/ProvisionSteps';
import type { ContactRequestRow } from '../types/contactRequest';
import type { TenantCreateInput } from '../types/tenant';

const TAX_CODE_PATTERN = /^[0-9]{10}(-[0-9]{3})?$/;
const PHONE_PATTERN = /^[0-9+().\s-]{9,20}$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;
/** Ngày hiệu lực xa nhất chọn được, số ngày tính từ hôm nay. */
const MAX_EFFECTIVE_DAYS_AHEAD = 90;
/** Các ô của bước 1 — kiểm trước khi sang bước 2. */
const INFO_FIELDS = ['tenantCode', 'tenantName', 'taxCode', 'adminEmail', 'phone', 'address'] as const;
/**
 * Mã thông báo của lỗi "mã doanh nghiệp đã tồn tại" khi bấm khởi tạo. Máy chủ trả câu chung "giá trị đã tồn tại" thay vì câu
 * riêng cho mã doanh nghiệp — nhận cả hai (EP-03-10).
 */
const CODE_TAKEN_CODES = ['MSG-63', 'MSG-61'];
/** Các ô của bước 2. */
const PACKAGE_FIELDS = ['packageId', 'effectiveDate', 'defaultLanguage', 'adminUsername', 'adminFullName', 'termsAccepted'] as const;

/** Giá trị biểu mẫu ba bước. */
interface ProvisionFormValues {
  /** Mã doanh nghiệp — khoá định tuyến, không sửa được sau khi kích hoạt. */
  tenantCode: string;
  /** Tên pháp lý của doanh nghiệp. */
  tenantName: string;
  /** Mã số thuế, tuỳ chọn. */
  taxCode?: string;
  /** Thư điện tử nhận thông tin tài khoản quản trị đầu tiên. */
  adminEmail: string;
  /** Điện thoại, tuỳ chọn. */
  phone?: string;
  /** Địa chỉ, tuỳ chọn. */
  address?: string;
  /** Gói đang bán được chọn ở bước 2. */
  packageId?: number;
  /** Ngày hợp đồng có hiệu lực — từ hôm nay tới 90 ngày sau. */
  effectiveDate: Dayjs;
  /** Ngôn ngữ thư nền tảng gửi doanh nghiệp. */
  defaultLanguage: Language;
  /** Tên đăng nhập của quản trị đầu tiên. */
  adminUsername: string;
  /** Họ tên của quản trị đầu tiên. */
  adminFullName: string;
  /** Đã xác nhận điều khoản xử lý dữ liệu cá nhân — bắt buộc mới khởi tạo được. */
  termsAccepted: boolean;
}

const INITIAL_VALUES: Partial<ProvisionFormValues> = {
  effectiveDate: dayjs(),
  defaultLanguage: 'vi',
  adminUsername: 'admin',
  termsAccepted: false,
};

/** Ngày hết hạn tự tính = ngày hiệu lực + số tháng của gói − 1 ngày (01/09/2026 + 12 tháng → 31/08/2027). */
function computeExpireDate(effectiveDate: Dayjs | undefined, durationMonths: number | undefined): Dayjs | null {
  if (!effectiveDate || durationMonths === undefined) return null;
  return effectiveDate.add(durationMonths, 'month').subtract(1, 'day');
}

/** Luật kiểm của ô điều khoản: phải được tích. */
function requireChecked(message: string) {
  return { validator: (_rule: unknown, value: boolean) => (value ? Promise.resolve() : Promise.reject(new Error(message))) };
}

/** Đổi giá trị biểu mẫu thành thân yêu cầu khởi tạo doanh nghiệp. */
function toCreateInput(values: ProvisionFormValues): TenantCreateInput {
  return {
    tenantCode: values.tenantCode.trim(),
    tenantName: values.tenantName.trim(),
    taxCode: values.taxCode?.trim() || null,
    adminEmail: values.adminEmail.trim().toLowerCase(),
    phone: values.phone?.trim() || null,
    address: values.address?.trim() || null,
    packageId: values.packageId ?? 0,
    effectiveDate: values.effectiveDate.format('YYYY-MM-DD'),
    defaultLanguage: values.defaultLanguage,
    adminUsername: values.adminUsername.trim(),
    adminFullName: values.adminFullName.trim(),
  };
}

/**
 * Giá trị ban đầu của biểu mẫu; mở từ yêu cầu tư vấn thì điền sẵn tên công ty, thư, điện thoại, người liên hệ (làm quản trị
 * đầu tiên) và gói quan tâm nếu gói đó còn bán.
 */
function prefillFromRequest(request: ContactRequestRow | undefined, packagesOnSale: { id: number }[]): Partial<ProvisionFormValues> {
  if (!request) return INITIAL_VALUES;
  const packageOnSale = packagesOnSale.some((item) => item.id === request.package?.id);
  return {
    ...INITIAL_VALUES,
    tenantName: request.companyName,
    adminEmail: request.email,
    phone: request.phone,
    adminFullName: request.contactName,
    packageId: packageOnSale ? request.package?.id : undefined,
  };
}

/** Đọc khoá yêu cầu tư vấn trên địa chỉ trang (`?contactRequestId=`); không có hoặc sai dạng → `null`. */
function readContactRequestId(params: URLSearchParams): number | null {
  const id = Number.parseInt(params.get('contactRequestId') ?? '', 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Trang khởi tạo một doanh nghiệp mới qua ba bước. */
export function TenantProvisionPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const [form] = Form.useForm<ProvisionFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const packages = useActivePackages();
  const createTenant = useCreateTenant();
  const [step, setStep] = useState(0);
  const [checkedCode, setCheckedCode] = useState('');
  const [tenantId, setTenantId] = useState<number | undefined>(undefined);
  const [retryOpen, setRetryOpen] = useState(false);
  const availability = useTenantCodeAvailability(checkedCode);
  const ensureCodeAvailability = useEnsureTenantCodeAvailability();
  const [goingNext, setGoingNext] = useState(false);
  const progress = useProvisioning(tenantId);
  // Mở từ màn Yêu cầu tư vấn: điền sẵn thông tin khách để lại, tạo xong thì gắn doanh nghiệp vào yêu cầu
  const [searchParams] = useSearchParams();
  const contactRequestId = readContactRequestId(searchParams);
  const contactRequest = useContactRequest(contactRequestId);
  const linkContactRequest = useLinkContactRequestTenant();

  const packageId = Form.useWatch('packageId', form);
  const effectiveDate = Form.useWatch('effectiveDate', form);
  const termsAccepted = Form.useWatch('termsAccepted', form) ?? false;
  const activePackages = packages.data?.items ?? [];
  const selectedPackage = activePackages.find((item) => item.id === packageId);
  const expireDate = computeExpireDate(effectiveDate, selectedPackage?.durationMonths);

  // Điền sẵn bằng giá trị ban đầu của biểu mẫu: trang chờ tải xong yêu cầu rồi mới dựng biểu mẫu (không gọi
  // setFieldsValue trong useEffect — antd báo nhầm vòng tham chiếu)
  const request = contactRequest.data;
  const initialValues = prefillFromRequest(request, activePackages);

  const codeTaken = availability.data?.available === false && availability.data.code === checkedCode;
  const codeFree = availability.data?.available === true && availability.data.code === checkedCode;

  /** Rời ô mã: chỉ kiểm khi đúng định dạng — sai định dạng thì luật của ô đã báo. */
  const onCodeBlur = () => {
    const code = (form.getFieldValue('tenantCode') as string | undefined)?.trim() ?? '';
    setCheckedCode(TENANT_CODE_PATTERN.test(code) ? code : '');
  };

  /** Sang bước 2 khi mã còn trống. Lượt kiểm khi rời ô chưa xong thì chờ nó, không bỏ qua cú bấm. */
  const goToPackageStep = async () => {
    await form.validateFields([...INFO_FIELDS]);
    const code = (form.getFieldValue('tenantCode') as string).trim();
    setCheckedCode(code);
    setGoingNext(true);
    try {
      const result = await ensureCodeAvailability(code);
      if (result.available) setStep(1);
    } finally {
      setGoingNext(false);
    }
  };

  const confirmProvision = async () => {
    await form.validateFields([...PACKAGE_FIELDS]);
    const values = form.getFieldsValue(true) as ProvisionFormValues;
    createTenant.mutate(toCreateInput(values), {
      onSuccess: (result) => {
        setTenantId(result.id);
        setStep(2);
        if (request && request.status !== 'CONVERTED') {
          linkContactRequest.mutate({ id: request.id, tenantId: result.id, note: request.note });
        }
      },
      onError: (error) => {
        if (isAppError(error) && CODE_TAKEN_CODES.includes(error.rawCode)) {
          // Mã vừa bị dùng mất → quay về bước 1 và kiểm lại mã để ô Mã hiện câu "đã tồn tại"
          const code = values.tenantCode.trim();
          // Xoá lỗi cũ để quay lại bước 2 không còn hộp báo đỏ của lần trước
          createTenant.reset();
          setStep(0);
          setCheckedCode(code);
          void ensureCodeAvailability(code).catch(() => undefined);
          return;
        }
        applyFieldErrors(error);
      },
    });
  };

  const disablePastAndFar = (current: Dayjs) =>
    current.isBefore(dayjs(), 'day') || current.isAfter(dayjs().add(MAX_EFFECTIVE_DAYS_AHEAD, 'day'), 'day');

  const createError = isAppError(createTenant.error) && createTenant.error.fields.length === 0 ? createTenant.error : null;
  const status = progress.data?.status;
  const failure = splitProvisionError(progress.data?.error ?? null);
  const failedStepLabel = t(`provision.step.${failure.step}`, { defaultValue: failure.step });
  const retryTenant =
    retryOpen && tenantId !== undefined
      ? { id: tenantId, tenantCode: String(form.getFieldValue('tenantCode')), tenantName: String(form.getFieldValue('tenantName')) }
      : null;

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-14')} description={t('provision.description')} breadcrumb={[{ title: t('common:screens.SCR-13') }, { title: t('common:screens.SCR-14') }]} />
      <QueryStateView isLoading={packages.isLoading || contactRequest.isLoading} error={packages.error} onRetry={() => void packages.refetch()}>
        {activePackages.length === 0 ? (
          <Result
            status="warning"
            title={<MessageText code="MSG-62" />}
            extra={
              <Button type="primary" onClick={() => navigate(pathOf('SCR-12'))}>
                {t('tenants.createPackage')}
              </Button>
            }
          />
        ) : (
          <Flex vertical gap={token.marginLG}>
            {request && step === 0 ? (
              <Alert type="info" showIcon data-testid="provision-from-request" message={t('provision.fromContactRequest', { company: request.companyName })} />
            ) : null}
            <Steps
              current={step}
              items={[{ title: t('provision.stepInfo') }, { title: t('provision.stepPackage') }, { title: t('provision.stepRun') }]}
            />
            <Form<ProvisionFormValues> form={form} layout="vertical" initialValues={initialValues} requiredMark>
              {step === 0 ? (
                <SectionCard title={t('provision.stepInfo')}>
                  <Row gutter={token.marginLG}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="tenantCode"
                        label={t('provision.code')}
                        extra={t('provision.codeHint')}
                        validateStatus={codeTaken ? 'error' : undefined}
                        help={codeTaken ? <MessageText code="MSG-63" params={{ ma: checkedCode }} /> : undefined}
                        rules={[
                          { required: true, message: t('provision.codeRequired') },
                          { pattern: TENANT_CODE_PATTERN, message: t('provision.codePattern') },
                        ]}
                      >
                        <Input
                          maxLength={30}
                          autoComplete="off"
                          onBlur={onCodeBlur}
                          // Luôn truyền hậu tố (dù rỗng) để antd không dựng lại ô nhập khi dấu tích hiện ra, làm mất con trỏ
                          suffix={codeFree ? <CheckCircleFilled style={{ color: token.colorSuccess }} aria-label={t('provision.codeFree')} /> : <span />}
                        />
                      </Form.Item>
                      {codeFree ? (
                        <Typography.Text type="success" style={{ display: 'block', marginTop: -token.marginSM, marginBottom: token.margin }}>
                          {t('provision.codeFree')}
                        </Typography.Text>
                      ) : null}
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="tenantName"
                        label={t('provision.name')}
                        rules={[{ required: true, whitespace: true, min: 3, max: 200, message: t('provision.nameRule') }]}
                      >
                        <Input maxLength={200} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="taxCode" label={t('provision.taxCode')} rules={[{ pattern: TAX_CODE_PATTERN, message: t('provision.taxCodePattern') }]}>
                        <Input maxLength={14} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="adminEmail"
                        label={t('provision.adminEmail')}
                        extra={t('provision.adminEmailHint')}
                        rules={[
                          { required: true, message: t('provision.adminEmailRequired') },
                          { type: 'email', min: 6, max: 100, message: t('provision.adminEmailRule') },
                        ]}
                      >
                        <Input maxLength={100} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="phone" label={t('provision.phone')} rules={[{ pattern: PHONE_PATTERN, message: t('provision.phoneRule') }]}>
                        <Input maxLength={20} />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="address" label={t('provision.address')} rules={[{ max: 500 }]}>
                        <Input.TextArea rows={2} maxLength={500} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <FormActions>
                    <Button onClick={() => navigate(pathOf('SCR-13'))}>{t('common:action.cancel')}</Button>
                    <Button type="primary" loading={goingNext} onClick={() => void goToPackageStep().catch(() => undefined)}>
                      {t('common:action.continue')}
                    </Button>
                  </FormActions>
                </SectionCard>
              ) : null}

              {step === 1 ? (
                <Flex vertical gap={token.marginLG}>
                  <SectionCard title={t('provision.stepPackage')}>
                    <Form.Item name="packageId" rules={[{ required: true, message: t('provision.packageRequired') }]}>
                      <PackageCardPicker packages={activePackages} />
                    </Form.Item>
                    <Row gutter={token.marginLG}>
                      <Col xs={24} md={8}>
                        <Form.Item name="effectiveDate" label={t('provision.effectiveDate')} rules={[{ required: true, message: t('provision.effectiveDateRequired') }]}>
                          <DatePicker format="DD/MM/YYYY" disabledDate={disablePastAndFar} allowClear={false} style={{ width: '100%' }} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item label={t('provision.expireDate')}>
                          <Typography.Text>{expireDate ? formatDate(expireDate.format('YYYY-MM-DD')) : '—'}</Typography.Text>
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item name="defaultLanguage" label={t('provision.mailLanguage')} rules={[{ required: true }]}>
                          <Select
                            options={[
                              { value: 'vi', label: t('common:language.vi') },
                              { value: 'en', label: t('common:language.en') },
                            ]}
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item
                          name="adminUsername"
                          label={t('provision.adminUsername')}
                          rules={[
                            { required: true, message: t('provision.adminUsernameRequired') },
                            { pattern: USERNAME_PATTERN, message: t('provision.adminUsernamePattern') },
                          ]}
                        >
                          <Input maxLength={50} autoComplete="off" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item
                          name="adminFullName"
                          label={t('provision.adminFullName')}
                          rules={[{ required: true, whitespace: true, min: 3, max: 100, message: t('provision.adminFullNameRule') }]}
                        >
                          <Input maxLength={100} />
                        </Form.Item>
                      </Col>
                    </Row>
                  </SectionCard>
                  <SectionCard title={t('provision.termsTitle')}>
                    <Alert type="info" showIcon message={t('provision.termsBody')} style={{ marginBottom: token.margin }} />
                    <Form.Item
                      name="termsAccepted"
                      valuePropName="checked"
                      rules={[requireChecked(t('provision.termsRequired'))]}
                    >
                      <Checkbox>{t('provision.termsAccept')}</Checkbox>
                    </Form.Item>
                  </SectionCard>
                  {createError?.code && isMsgCode(createError.code) ? (
                    <Alert type="error" showIcon message={<MessageText code={createError.code} params={createError.params} serverMessage={createError.serverMessage} reference={createError.reference} />} />
                  ) : null}
                  <FormActions>
                    <Button onClick={() => setStep(0)} disabled={createTenant.isPending}>
                      {t('common:action.back')}
                    </Button>
                    <Button type="primary" loading={createTenant.isPending} disabled={!termsAccepted} onClick={() => void confirmProvision().catch(() => undefined)}>
                      {t('provision.confirm')}
                    </Button>
                  </FormActions>
                </Flex>
              ) : null}
            </Form>

            {step === 2 ? (
              <SectionCard title={t('provision.stepRun')}>
                {progress.data ? (
                  <Flex vertical gap={token.margin}>
                    <ProvisionSteps progress={progress.data} />
                    {status === 'ACTIVE' ? (
                      <Result
                        status="success"
                        icon={<DrawnCheck size={RESULT_ICON_SIZE} />}
                        title={t('provision.doneTitle')}
                        subTitle={t('provision.doneHint')}
                        extra={
                          <Button type="primary" onClick={() => navigate(pathOf('SCR-15', { tenantId: tenantId ?? 0 }))}>
                            {t('provision.viewTenant')}
                          </Button>
                        }
                      />
                    ) : null}
                    {status === 'PROVISION_FAILED' ? (
                      <Alert
                        type="error"
                        showIcon
                        message={<MessageText code="MSG-64" params={{ tenBuoc: failedStepLabel, lyDoCuThe: failure.reason }} />}
                        action={
                          <Button danger onClick={() => setRetryOpen(true)}>
                            {t('tenantActions.retry')}
                          </Button>
                        }
                      />
                    ) : null}
                  </Flex>
                ) : (
                  <Typography.Text type="secondary">{t('provision.starting')}</Typography.Text>
                )}
              </SectionCard>
            ) : null}
          </Flex>
        )}
      </QueryStateView>
      <ProvisionRetryModal
        tenant={retryTenant}
        onClose={() => {
          setRetryOpen(false);
          void progress.refetch();
        }}
      />
    </PageContainer>
  );
}
