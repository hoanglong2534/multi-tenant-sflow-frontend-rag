/**
 * Form "Đăng ký tư vấn" trên trang giới thiệu: khách để lại tên công ty, người liên hệ, thư, điện thoại, gói quan tâm, lời
 * nhắn. Gửi xong thay form bằng lời cảm ơn. Có một ô bẫy ẩn — người thật không thấy, máy gửi tự động thường điền vào.
 */
import { Alert, Button, Col, Form, Input, InputNumber, Result, Row, Select, theme } from 'antd';
import type { FormInstance } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { isMsgCode } from '@/config/messages';
import { isAppError } from '@/lib/api/envelope';

import { usePublicPackages, useSubmitContactRequest } from '../../api/contactRequestQueries';
import type { ContactRequestInput } from '../../types/contactRequest';

const PHONE_PATTERN = /^[0-9+().\s-]{9,20}$/;
const COMPANY_MIN = 2;
const COMPANY_MAX = 255;
const NAME_MIN = 2;
const NAME_MAX = 100;
const EMAIL_MAX = 100;
const MESSAGE_MAX = 1000;
const EXPECTED_USERS_MAX = 100_000;

/** Giá trị các ô của form. */
export interface ContactFormValues {
  /** Tên công ty. */
  companyName: string;
  /** Người liên hệ. */
  contactName: string;
  /** Thư điện tử. */
  email: string;
  /** Số điện thoại. */
  phone: string;
  /** Gói quan tâm; bỏ trống = cần tư vấn. */
  packageId?: number;
  /** Số người dùng dự kiến. */
  expectedUsers?: number | null;
  /** Lời nhắn. */
  message?: string;
  /** Ô bẫy chống máy gửi tự động. */
  website?: string;
}

/** Thông tin hiện trong lời cảm ơn sau khi gửi. */
interface SentInfo {
  /** Tên công ty đã gửi. */
  company: string;
  /** Thư điện tử đã gửi. */
  email: string;
}

/** Đổi giá trị form thành thân yêu cầu gửi máy chủ. */
function toInput(values: ContactFormValues): ContactRequestInput {
  return {
    companyName: values.companyName.trim(),
    contactName: values.contactName.trim(),
    email: values.email.trim().toLowerCase(),
    phone: values.phone.trim(),
    packageId: values.packageId ?? null,
    expectedUsers: values.expectedUsers ?? null,
    message: values.message?.trim() || null,
    website: values.website ?? '',
  };
}

/** Props của `ContactRequestForm`. */
interface ContactRequestFormProps {
  /** Đối tượng form do trang giữ — để nút "Chọn gói này" ở bảng giá điền gói vào form. */
  form: FormInstance<ContactFormValues>;
}

/** Form đăng ký tư vấn và lời cảm ơn sau khi gửi. */
export function ContactRequestForm({ form }: ContactRequestFormProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const packages = usePublicPackages();
  const submit = useSubmitContactRequest();
  const applyFieldErrors = useServerFieldErrors(form);
  const [sent, setSent] = useState<SentInfo | null>(null);

  const required = (field: string) => ({ required: true, whitespace: true, message: t('landing.requiredField', { field: field.toLowerCase() }) });
  const length = (field: string, min: number, max: number) => ({ min, max, message: t('landing.lengthField', { field, min, max }) });

  const onFinish = (values: ContactFormValues) => {
    const input = toInput(values);
    submit.mutate(input, {
      onSuccess: () => {
        setSent({ company: input.companyName, email: input.email });
        form.resetFields();
      },
      onError: (error) => applyFieldErrors(error),
    });
  };

  if (sent) {
    // `Result` của antd không chuyển thuộc tính `data-*` xuống phần tử — bọc thẻ ngoài để kiểm thử tìm được
    return (
      <div data-testid="contact-sent">
        <Result
          status="success"
          title={t('landing.sentTitle', { company: sent.company })}
          subTitle={t('landing.sentBody', { email: sent.email })}
          extra={
            <Button
              onClick={() => {
                submit.reset();
                setSent(null);
              }}
            >
              {t('landing.sendAnother')}
            </Button>
          }
        />
      </div>
    );
  }

  // Lỗi không gắn được vào ô nào (gửi dồn dập, máy chủ lỗi) thì báo trên đầu form
  const error = submit.error;
  const generalError = isAppError(error) && error.fields.length === 0 && isMsgCode(error.code) ? error : null;
  const packageOptions = (packages.data ?? []).map((pkg) => ({ value: pkg.id, label: pkg.packageName }));

  return (
    <Form<ContactFormValues> form={form} layout="vertical" onFinish={onFinish} requiredMark data-testid="contact-form">
      {generalError && isMsgCode(generalError.code) ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: token.margin }}
          message={<MessageText code={generalError.code} params={generalError.params} serverMessage={generalError.serverMessage} reference={generalError.reference} />}
        />
      ) : null}
      <Row gutter={token.margin}>
        <Col xs={24} md={12}>
          <Form.Item name="companyName" label={t('landing.companyName')} rules={[required(t('landing.companyName')), length(t('landing.companyName'), COMPANY_MIN, COMPANY_MAX)]}>
            <Input autoComplete="organization" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="contactName" label={t('landing.contactName')} rules={[required(t('landing.contactName')), length(t('landing.contactName'), NAME_MIN, NAME_MAX)]}>
            <Input autoComplete="name" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="email"
            label={t('landing.email')}
            rules={[required(t('landing.email')), { type: 'email', message: t('landing.emailInvalid') }, { max: EMAIL_MAX, message: t('landing.emailInvalid') }]}
          >
            <Input type="email" autoComplete="email" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="phone" label={t('landing.phone')} rules={[required(t('landing.phone')), { pattern: PHONE_PATTERN, message: t('landing.phoneInvalid') }]}>
            <Input type="tel" autoComplete="tel" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="packageId" label={t('landing.packageId')}>
            <Select allowClear placeholder={t('landing.packagePlaceholder')} options={packageOptions} loading={packages.isLoading} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="expectedUsers" label={t('landing.expectedUsers')}>
            <InputNumber min={1} max={EXPECTED_USERS_MAX} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24}>
          <Form.Item name="message" label={t('landing.message')} rules={[{ max: MESSAGE_MAX }]}>
            <Input.TextArea rows={3} maxLength={MESSAGE_MAX} showCount placeholder={t('landing.messagePlaceholder')} />
          </Form.Item>
        </Col>
      </Row>
      {/* Ô bẫy: đẩy ra ngoài màn, không nhận Tab, trình đọc màn hình bỏ qua — người thật không bao giờ điền */}
      <div aria-hidden style={{ position: 'absolute', left: -10_000, width: 1, height: 1, overflow: 'hidden' }}>
        <Form.Item name="website" label={t('landing.website')}>
          <Input tabIndex={-1} autoComplete="off" />
        </Form.Item>
      </div>
      <Button type="primary" htmlType="submit" loading={submit.isPending} size="large">
        {t('landing.submit')}
      </Button>
    </Form>
  );
}
