/**
 * Trang Hợp đồng, gia hạn và đổi gói của một doanh nghiệp: lịch sử kỳ hợp đồng và khối tạo kỳ mới (gia hạn gói hiện tại,
 * hoặc chuyển sang gói khác). Mỗi lần gia hạn hay đổi gói tạo một kỳ MỚI, không ghi đè kỳ cũ. Đổi sang gói có hạn mức thấp
 * hơn mức đang dùng thì phải xác nhận qua popup cảnh báo.
 */
import { Alert, Button, Col, Flex, Form, Input, Radio, Result, Row, Select, theme, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { MoneyInput } from '@/components/form/MoneyInput';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { isMsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import type { TenantStatus } from '@/types/enums';
import { formatDate } from '@/utils/format/dateTime';
import { parseId } from '@/utils/route/parseId';

import { useActivePackages, useCreateSubscription, usePackage, usePackageFit, useSubscriptions, useTenant } from '../api/platformQueries';
import { PackageOverLimitModal } from '../components/PackageOverLimitModal';
import { computeTerms } from '../components/subscriptionTerms';
import { SubscriptionTable } from '../components/SubscriptionTable';
import type { SubscriptionKind } from '../types/tenant';

/** Trạng thái doanh nghiệp cho phép tạo kỳ hợp đồng mới. */
const ALLOWED_STATUSES: readonly TenantStatus[] = ['ACTIVE', 'SUSPENDED', 'EXPIRED'];
const CYCLE_OPTIONS = [1, 2, 3, 4, 5] as const;
const NOTE_MAX = 500;
/** Bề rộng ô chọn gói mới. */
const PACKAGE_SELECT_WIDTH = 280;

/** Giá trị khối tạo kỳ mới. */
interface SubscriptionFormValues {
  /** Gia hạn gói hiện tại hay chuyển sang gói khác. */
  kind: SubscriptionKind;
  /** Gói mới — chỉ khi đổi gói. */
  packageId?: number;
  /** Số chu kỳ gia hạn, 1–5 — chỉ khi gia hạn. */
  cycles: number;
  /** Ghi chú của kỳ, tối đa 500 ký tự. */
  note?: string;
}

const INITIAL_VALUES: SubscriptionFormValues = { kind: 'RENEW', cycles: 1 };

/**
 * Giá trị ban đầu của khối tạo kỳ mới. Nút *Đề xuất nâng gói* ở trang giám sát mở trang này kèm `?packageId=` → vào sẵn kiểu
 * *Chuyển sang gói khác* với gói đã chọn. Đặt qua `initialValues`, không đặt bằng mã trong effect (đặt bằng effect làm antd
 * Form báo lỗi giả "circular references" ở chế độ dev).
 */
function initialValuesOf(suggestedPackageParam: string | null): SubscriptionFormValues {
  const suggestedId = Number(suggestedPackageParam);
  if (!suggestedPackageParam || !Number.isInteger(suggestedId)) return INITIAL_VALUES;
  return { kind: 'CHANGE_PACKAGE', packageId: suggestedId, cycles: 1 };
}
/** `id` của ô giá chốt, để nhãn trỏ đúng ô. */
const PRICE_INPUT_ID = 'subscription-price';

/** Giá người dùng tự sửa, gắn với bộ điều khoản lúc sửa — điều khoản đổi thì giá quay về giá đề xuất. */
interface PriceOverride {
  /** Bộ điều khoản lúc người dùng sửa giá. */
  terms: ReturnType<typeof computeTerms> | null;
  /** Giá đã sửa; `null` khi người dùng xoá trắng ô. */
  value: number | null;
}

/** Trang lịch sử và tạo kỳ hợp đồng mới cho một doanh nghiệp. */
export function SubscriptionPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const parsedId = parseId(useParams<{ tenantId: string }>().tenantId);
  // Biểu mẫu chỉ dựng khi đã tải được doanh nghiệp, lúc đó khoá chắc chắn hợp lệ
  const tenantId = parsedId ?? 0;
  const [searchParams] = useSearchParams();
  const initialValues = initialValuesOf(searchParams.get('packageId'));
  const tenant = useTenant(parsedId);
  const subscriptions = useSubscriptions(parsedId ?? undefined);
  const activePackages = useActivePackages();
  const currentPackage = usePackage(tenant.data?.info.package?.id);
  const createSubscription = useCreateSubscription(tenantId);

  const [form] = Form.useForm<SubscriptionFormValues>();
  const kind = Form.useWatch('kind', form) ?? 'RENEW';
  const packageId = Form.useWatch('packageId', form);
  const cycles = Form.useWatch('cycles', form) ?? 1;
  const [acknowledged, setAcknowledged] = useState(false);
  const [overLimitOpen, setOverLimitOpen] = useState(false);
  const [priceOverride, setPriceOverride] = useState<PriceOverride | null>(null);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const fit = usePackageFit(tenantId, kind === 'CHANGE_PACKAGE' ? packageId : undefined);

  const info = tenant.data?.info;
  const current = currentPackage.data;
  const otherPackages = (activePackages.data?.items ?? []).filter((item) => item.id !== current?.id);
  const target = kind === 'RENEW' ? current : otherPackages.find((item) => item.id === packageId);
  const terms = useMemo(
    () => (current && target ? computeTerms(kind, current, target, subscriptions.data ?? [], cycles) : null),
    [current, target, kind, subscriptions.data, cycles],
  );

  // Giá giữ ngoài antd Form và tính ra từ điều khoản: đặt giá vào Form bằng mã trong effect làm rc-field-form báo nhầm
  // "circular references" ở chế độ dev. Đổi kiểu, gói, số chu kỳ thì giá tự quay về giá đề xuất; người dùng vẫn sửa được.
  const price = priceOverride && priceOverride.terms === terms ? priceOverride.value : (terms?.price ?? null);
  const showPriceError = triedSubmit && price === null;

  // Gói mới làm vượt hạn mức đang dùng → mở popup cảnh báo vượt hạn mức
  useEffect(() => {
    setAcknowledged(false);
    if (fit.data && !fit.data.fits) setOverLimitOpen(true);
  }, [fit.data]);

  const saveError = isAppError(createSubscription.error) ? createSubscription.error : null;
  const resetBlock = () => {
    form.resetFields();
    setAcknowledged(false);
    setPriceOverride(null);
    setTriedSubmit(false);
  };

  const submit = (values: SubscriptionFormValues) => {
    setTriedSubmit(true);
    if (price === null) return;
    createSubscription.mutate(
      {
        kind: values.kind,
        packageId: values.kind === 'CHANGE_PACKAGE' ? values.packageId : undefined,
        cycles: values.kind === 'RENEW' ? values.cycles : undefined,
        price,
        note: values.note?.trim() || undefined,
        acknowledgeOverLimit: acknowledged || undefined,
      },
      { onSuccess: resetBlock },
    );
  };

  const cycleOptions = CYCLE_OPTIONS.map((value) => ({
    value,
    label: t('subscriptions.cycleOption', { n: value, months: value * (current?.durationMonths ?? 0) }),
  }));
  const fitBlocked = kind === 'CHANGE_PACKAGE' && fit.data !== undefined && !fit.data.fits && !acknowledged;
  const allowed = info ? ALLOWED_STATUSES.includes(info.status) : true;

  return (
    <PageContainer>
      <PageHeader
        title={info ? t('subscriptions.title', { ten: info.tenantName }) : t('common:screens.SCR-16')}
        description={t('subscriptions.description')}
        breadcrumb={[{ title: t('common:screens.SCR-13') }, { title: info?.tenantName ?? t('common:screens.SCR-15') }, { title: t('common:screens.SCR-16') }]}
        extra={<Button onClick={() => navigate(pathOf('SCR-15', { tenantId }))}>{t('subscriptions.backToTenant')}</Button>}
      />
      <QueryStateView
        isLoading={tenant.isLoading || subscriptions.isLoading}
        error={tenant.error ?? subscriptions.error}
        notFound={parsedId === null}
        onRetry={() => void tenant.refetch()}
      >
        <Flex vertical gap={token.marginLG}>
          <SectionCard title={t('subscriptions.history')}>
            <SubscriptionTable tenantId={tenantId} subscriptions={subscriptions.data ?? []} loading={subscriptions.isFetching} />
          </SectionCard>

          {!allowed && info ? (
            <Result status="warning" title={t('subscriptions.notAllowed', { trangThai: t(`tenantStatus.${info.status}`) })} />
          ) : (
            <SectionCard title={t('subscriptions.createTitle')}>
              <Form<SubscriptionFormValues>
                form={form}
                layout="vertical"
                initialValues={initialValues}
                onFinish={submit}
                onFinishFailed={() => setTriedSubmit(true)}
                disabled={createSubscription.isPending}
              >
                <Form.Item name="kind" label={t('subscriptions.kind')}>
                  <Radio.Group
                    options={[
                      { value: 'RENEW', label: t('subscriptions.kindRenew', { ten: current?.packageName ?? '' }) },
                      { value: 'CHANGE_PACKAGE', label: t('subscriptions.kindChange'), disabled: otherPackages.length === 0 },
                    ]}
                    onChange={() => form.setFieldValue('packageId', undefined)}
                  />
                </Form.Item>
                {otherPackages.length === 0 ? <Alert type="info" showIcon message={t('subscriptions.noOtherPackage')} style={{ marginBottom: token.margin }} /> : null}

                <Row gutter={token.marginLG}>
                  {kind === 'CHANGE_PACKAGE' ? (
                    <Col xs={24} md={8}>
                      <Form.Item name="packageId" label={t('subscriptions.newPackage')} rules={[{ required: true, message: t('subscriptions.newPackageRequired') }]}>
                        <Select
                          placeholder={t('subscriptions.newPackagePlaceholder')}
                          options={otherPackages.map((item) => ({ value: item.id, label: item.packageName }))}
                          style={{ minWidth: PACKAGE_SELECT_WIDTH }}
                        />
                      </Form.Item>
                    </Col>
                  ) : (
                    <Col xs={24} md={8}>
                      <Form.Item name="cycles" label={t('subscriptions.cycles')}>
                        <Select options={cycleOptions} />
                      </Form.Item>
                    </Col>
                  )}
                  <Col xs={24} md={16}>
                    {/* Ngày kỳ mới đặt ở dòng nhãn, câu giải thích nâng gói ở dòng ô nhập — thẳng hàng với ô chọn gói bên trái */}
                    <Form.Item
                      label={
                        <Flex gap={token.marginXL} wrap>
                          <span>
                            <Typography.Text type="secondary">{t('subscriptions.column.start')}: </Typography.Text>
                            {terms ? formatDate(terms.startDate) : '—'}
                          </span>
                          <span>
                            <Typography.Text type="secondary">{t('subscriptions.column.end')}: </Typography.Text>
                            {terms ? formatDate(terms.endDate) : '—'}
                          </span>
                        </Flex>
                      }
                    >
                      {terms?.isUpgrade ? (
                        <Alert
                          type="info"
                          showIcon
                          message={t('subscriptions.upgradeHint')}
                          style={{ minHeight: token.controlHeight, paddingBlock: token.paddingXXS }}
                        />
                      ) : null}
                    </Form.Item>
                  </Col>
                </Row>

                {kind === 'CHANGE_PACKAGE' && fit.data?.fits ? (
                  <Alert type="success" showIcon message={t('subscriptions.fitOk', { ten: target?.packageName ?? '' })} style={{ marginBottom: token.margin }} />
                ) : null}
                {kind === 'CHANGE_PACKAGE' && fit.data && !fit.data.fits && acknowledged ? (
                  <Alert type="warning" showIcon message={t('subscriptions.fitAcknowledged')} style={{ marginBottom: token.margin }} />
                ) : null}

                <Row gutter={token.marginLG}>
                  <Col xs={24} md={8}>
                    <Form.Item
                      label={t('subscriptions.price')}
                      htmlFor={PRICE_INPUT_ID}
                      required
                      extra={t('subscriptions.priceHint')}
                      validateStatus={showPriceError ? 'error' : undefined}
                      help={showPriceError ? t('subscriptions.priceRequired') : undefined}
                    >
                      <MoneyInput id={PRICE_INPUT_ID} value={price} onChange={(value) => setPriceOverride({ terms, value })} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={16}>
                    <Form.Item name="note" label={t('subscriptions.note')} rules={[{ max: NOTE_MAX }]}>
                      <Input maxLength={NOTE_MAX} />
                    </Form.Item>
                  </Col>
                </Row>

                {saveError?.code && isMsgCode(saveError.code) ? (
                  <Alert type="error" showIcon message={<MessageText code={saveError.code} params={saveError.params} serverMessage={saveError.serverMessage} reference={saveError.reference} />} style={{ marginBottom: token.margin }} />
                ) : null}
                <FormActions>
                  <Button onClick={resetBlock}>{t('common:action.cancel')}</Button>
                  <Button type="primary" htmlType="submit" loading={createSubscription.isPending} disabled={fitBlocked || !terms}>
                    {t('subscriptions.create')}
                  </Button>
                </FormActions>
              </Form>
            </SectionCard>
          )}
        </Flex>
      </QueryStateView>

      <PackageOverLimitModal
        open={overLimitOpen}
        packageName={target?.packageName ?? ''}
        exceeded={fit.data?.exceeded ?? []}
        onConfirm={() => {
          setAcknowledged(true);
          setOverLimitOpen(false);
        }}
        onChooseAnother={() => {
          setOverLimitOpen(false);
          form.setFieldValue('packageId', undefined);
        }}
      />
    </PageContainer>
  );
}
