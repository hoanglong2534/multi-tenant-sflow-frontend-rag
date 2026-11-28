/**
 * Tab Thông tin của chi tiết doanh nghiệp: mã doanh nghiệp chỉ đọc — không sửa được sau khi kích hoạt; tên, mã số thuế,
 * thư quản trị, điện thoại, địa chỉ, ngôn ngữ sửa được (*Lưu thông tin*); trạng thái, các mốc ngày chỉ đọc.
 * Doanh nghiệp đã chấm dứt hiện thêm "được phép xoá dữ liệu từ ngày …" = mốc chấm dứt + 90 ngày.
 */
import { Alert, Button, Col, Descriptions, Form, Input, Row, Select, theme, Typography } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { StatusTag } from '@/components/status/StatusTag';
import { TENANT_STATUS_TONE } from '@/components/status/statusTones';
import { isMsgCode } from '@/config/messages';
import { isAppError } from '@/lib/api/envelope';
import { formatDate, formatDateTime, DAY_MS } from '@/utils/format/dateTime';

import { useUpdateTenant } from '../api/platformQueries';
import type { TenantEditableInfo, TenantInfo } from '../types/tenant';

/** Dữ liệu doanh nghiệp đã chấm dứt được giữ tối thiểu bấy nhiêu ngày. */
const RETENTION_DAYS = 90;
const TAX_CODE_PATTERN = /^[0-9]{10}(-[0-9]{3})?$/;
const PHONE_PATTERN = /^[0-9+().\s-]{9,20}$/;

/** Ngày sớm nhất được phép xoá dữ liệu của tenant đã chấm dứt, chuỗi ISO 8601. */
export function earliestDeletionDate(terminatedAt: string): string {
  return new Date(Date.parse(terminatedAt) + RETENTION_DAYS * DAY_MS).toISOString();
}

/**
 * Mốc sớm nhất được xoá dữ liệu và đã tới mốc đó chưa.
 * @param terminatedAt lúc chấm dứt; `null` khi doanh nghiệp chưa chấm dứt — khi đó không xoá được.
 */
export function deletionWindow(terminatedAt: string | null): { deletableFrom: string | null; canDeleteNow: boolean } {
  const deletableFrom = terminatedAt ? earliestDeletionDate(terminatedAt) : null;
  return { deletableFrom, canDeleteNow: deletableFrom !== null && new Date().toISOString() >= deletableFrom };
}

/** Lấy phần sửa được từ thông tin tenant. */
function toEditable(info: TenantInfo): TenantEditableInfo {
  return {
    tenantName: info.tenantName,
    taxCode: info.taxCode,
    adminEmail: info.adminEmail,
    phone: info.phone,
    address: info.address,
    defaultLanguage: info.defaultLanguage,
  };
}

/** Tab Thông tin của chi tiết doanh nghiệp. */
export function TenantInfoTab({ info }: { info: TenantInfo }) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const [form] = Form.useForm<TenantEditableInfo>();
  const applyFieldErrors = useServerFieldErrors(form);
  const update = useUpdateTenant(info.id);

  useEffect(() => {
    form.setFieldsValue(toEditable(info));
  }, [info, form]);

  const generalError = isAppError(update.error) && update.error.fields.length === 0 ? update.error : null;

  const readOnlyItems = [
    { key: 'code', label: t('detail.info.code'), children: <Typography.Text code>{info.tenantCode}</Typography.Text> },
    {
      key: 'status',
      label: t('detail.info.status'),
      children: <StatusTag tone={TENANT_STATUS_TONE[info.status]}>{t(`tenantStatus.${info.status}`)}</StatusTag>,
    },
    { key: 'created', label: t('detail.info.createdAt'), children: formatDateTime(info.createdAt) },
    { key: 'effective', label: t('detail.info.effectiveDate'), children: formatDate(info.effectiveDate) },
    { key: 'expire', label: t('detail.info.expireDate'), children: formatDate(info.expireDate) },
  ];
  if (info.terminatedAt) {
    readOnlyItems.push({
      key: 'terminated',
      label: t('detail.info.terminatedAt'),
      children: (
        <span>
          {formatDateTime(info.terminatedAt)} · {t('detail.info.deletableFrom', { ngay: formatDate(earliestDeletionDate(info.terminatedAt)) })}
        </span>
      ),
    });
  }

  return (
    <Row gutter={token.marginXL}>
      <Col xs={24} lg={10}>
        <Descriptions column={1} size="small" items={readOnlyItems} />
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {t('detail.info.codeLocked')}
        </Typography.Text>
      </Col>
      <Col xs={24} lg={14}>
        <Form<TenantEditableInfo>
          form={form}
          layout="vertical"
          disabled={update.isPending}
          onFinish={(values) => update.mutate(values, { onError: applyFieldErrors })}
        >
          {generalError?.code && isMsgCode(generalError.code) ? (
            <Alert type="error" showIcon message={<MessageText code={generalError.code} params={generalError.params} serverMessage={generalError.serverMessage} reference={generalError.reference} />} style={{ marginBottom: token.margin }} />
          ) : null}
          <Form.Item name="tenantName" label={t('provision.name')} rules={[{ required: true, whitespace: true, min: 3, max: 200, message: t('provision.nameRule') }]}>
            <Input maxLength={200} />
          </Form.Item>
          <Row gutter={token.margin}>
            <Col xs={24} md={12}>
              <Form.Item name="taxCode" label={t('provision.taxCode')} rules={[{ pattern: TAX_CODE_PATTERN, message: t('provision.taxCodePattern') }]}>
                <Input maxLength={14} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="phone" label={t('provision.phone')} rules={[{ pattern: PHONE_PATTERN, message: t('provision.phoneRule') }]}>
                <Input maxLength={20} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="adminEmail"
            label={t('provision.adminEmail')}
            rules={[
              { required: true, message: t('provision.adminEmailRequired') },
              { type: 'email', max: 100, message: t('provision.adminEmailRule') },
            ]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="address" label={t('provision.address')} rules={[{ max: 500 }]}>
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
          <Form.Item name="defaultLanguage" label={t('provision.mailLanguage')}>
            <Select
              options={[
                { value: 'vi', label: t('common:language.vi') },
                { value: 'en', label: t('common:language.en') },
              ]}
            />
          </Form.Item>
          <FormActions>
            <Button type="primary" htmlType="submit" loading={update.isPending}>
              {t('detail.info.save')}
            </Button>
          </FormActions>
        </Form>
      </Col>
    </Row>
  );
}
