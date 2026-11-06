/**
 * Ngăn kéo chi tiết một yêu cầu tư vấn: thông tin khách để lại, đổi trạng thái (mới · đã liên hệ · không tiếp tục), ghi chú
 * nội bộ, và nút tạo doanh nghiệp từ yêu cầu (mở trang tạo doanh nghiệp đã điền sẵn). Trạng thái "đã tạo doanh nghiệp" chỉ
 * do trang tạo doanh nghiệp đặt khi khởi tạo xong, không chọn tay được.
 */
import { Alert, Button, Descriptions, Drawer, Flex, Form, Input, Select, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { StatusTag } from '@/components/status/StatusTag';
import { isMsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import { formatDateTime } from '@/utils/format/dateTime';

import { useUpdateContactRequest } from '../api/contactRequestQueries';
import type { ContactRequestRow, ContactRequestStatus } from '../types/contactRequest';

import { CONTACT_REQUEST_STATUS_TONE } from './contactRequestStatus';

const DRAWER_WIDTH = 560;
const NOTE_MAX = 1000;
/** Trạng thái chọn tay được — "đã tạo doanh nghiệp" chỉ do trang tạo doanh nghiệp đặt. */
const MANUAL_STATUSES: readonly ContactRequestStatus[] = ['NEW', 'CONTACTED', 'REJECTED'];

/** Giá trị form đổi trạng thái, ghi chú. */
interface UpdateValues {
  /** Trạng thái mới. */
  status: ContactRequestStatus;
  /** Ghi chú nội bộ. */
  note?: string;
}

/** Props của `ContactRequestDrawer`. */
interface ContactRequestDrawerProps {
  /** Yêu cầu đang xem; `null` = ngăn kéo đóng. */
  request: ContactRequestRow | null;
  /** Đóng ngăn kéo. */
  onClose: () => void;
}

/** Ngăn kéo xem và xử lý một yêu cầu tư vấn. */
export function ContactRequestDrawer({ request, onClose }: ContactRequestDrawerProps) {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const [form] = Form.useForm<UpdateValues>();
  const update = useUpdateContactRequest();

  const close = () => {
    update.reset();
    onClose();
  };

  const save = (values: UpdateValues) => {
    if (!request) return;
    update.mutate({ id: request.id, input: { status: values.status, note: values.note?.trim() || null } }, { onSuccess: close });
  };

  const createTenant = () => {
    if (!request) return;
    navigate(`${pathOf('SCR-14')}?contactRequestId=${request.id}`);
  };

  const isConverted = request?.status === 'CONVERTED';
  const error = update.error;
  const errorCode = isAppError(error) && isMsgCode(error.code) ? error.code : null;

  return (
    <Drawer
      open={request !== null}
      onClose={close}
      width={DRAWER_WIDTH}
      title={request ? t('contactRequests.detailTitle', { company: request.companyName }) : null}
      destroyOnHidden
    >
      {request ? (
        <Flex vertical gap={token.marginLG}>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('contactRequests.status')}>
              <StatusTag tone={CONTACT_REQUEST_STATUS_TONE[request.status]}>{t(`contactRequests.statusValue.${request.status}`)}</StatusTag>
            </Descriptions.Item>
            <Descriptions.Item label={t('contactRequests.contact')}>{request.contactName}</Descriptions.Item>
            <Descriptions.Item label={t('landing.email')}>
              <Typography.Text copyable>{request.email}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('landing.phone')}>
              <Typography.Text copyable>{request.phone}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('contactRequests.package')}>{request.package?.name ?? t('contactRequests.noPackage')}</Descriptions.Item>
            <Descriptions.Item label={t('contactRequests.expectedUsers')}>{request.expectedUsers ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={t('contactRequests.createdAt')}>{formatDateTime(request.createdAt)}</Descriptions.Item>
            <Descriptions.Item label={t('contactRequests.message')}>
              {request.message ? (
                <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{request.message}</Typography.Paragraph>
              ) : (
                <Typography.Text type="secondary">{t('contactRequests.noMessage')}</Typography.Text>
              )}
            </Descriptions.Item>
            {request.tenant ? (
              <Descriptions.Item label={t('contactRequests.tenant')}>
                <TransitionLink to={pathOf('SCR-15', { tenantId: request.tenant.id })}>
                  {t('contactRequests.openTenant', { code: request.tenant.code })}
                </TransitionLink>
              </Descriptions.Item>
            ) : null}
          </Descriptions>

          {isConverted ? (
            <Alert type="success" showIcon message={t('contactRequests.convertedHint')} />
          ) : (
            <Button type="primary" onClick={createTenant} data-testid="contact-create-tenant">
              {t('contactRequests.createTenant')}
            </Button>
          )}

          <Form<UpdateValues>
            form={form}
            layout="vertical"
            onFinish={save}
            disabled={update.isPending}
            initialValues={{ status: request.status, note: request.note ?? '' }}
          >
            {errorCode ? (
              <Alert type="error" showIcon style={{ marginBottom: token.margin }} message={<MessageText code={errorCode} params={isAppError(error) ? error.params : undefined} />} />
            ) : null}
            <Form.Item name="status" label={t('contactRequests.status')} extra={isConverted ? t('contactRequests.convertedLocked') : undefined}>
              <Select
                disabled={isConverted}
                options={[...MANUAL_STATUSES, ...(isConverted ? (['CONVERTED'] as const) : [])].map((status) => ({
                  value: status,
                  label: t(`contactRequests.statusValue.${status}`),
                }))}
              />
            </Form.Item>
            <Form.Item name="note" label={t('contactRequests.note')} rules={[{ max: NOTE_MAX }]}>
              <Input.TextArea rows={4} maxLength={NOTE_MAX} showCount placeholder={t('contactRequests.notePlaceholder')} />
            </Form.Item>
            <FormActions>
              <Button onClick={close}>{t('common:action.cancel')}</Button>
              <Button type="primary" htmlType="submit" loading={update.isPending}>
                {t('contactRequests.save')}
              </Button>
            </FormActions>
          </Form>
        </Flex>
      ) : null}
    </Drawer>
  );
}
