/**
 * Popup Lập hoá đơn cho một kỳ hợp đồng.
 *
 * Mở từ danh sách hoá đơn (trống), trang hợp đồng (điền sẵn kỳ), tab Hoá đơn của chi tiết doanh nghiệp (điền sẵn doanh
 * nghiệp). Kỳ hợp đồng chỉ liệt kê kỳ chưa có hoá đơn khác `CANCELLED`, mặc định kỳ mới nhất. Số tiền điền sẵn theo giá kỳ,
 * sửa được để bù trừ khi đổi gói giữa kỳ. Ngày lập không muộn hơn hôm nay; hạn thanh toán sau ngày lập, mặc định + 15 ngày.
 * Thành công → báo đã lập và gửi thư; dịch vụ thư lỗi → hoá đơn vẫn lập, báo chưa gửi được thư. Kỳ đã có hoá đơn → báo
 * lỗi kèm liên kết tới hoá đơn đó.
 */
import { Alert, Button, DatePicker, Flex, Form, Modal, Select, theme, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { FormActions } from '@/components/form/FormActions';
import { MoneyInput } from '@/components/form/MoneyInput';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { isMsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { isAppError } from '@/lib/api/envelope';
import { formatDate, API_DATE_FORMAT } from '@/utils/format/dateTime';

import { useCreateInvoice } from '../api/billingQueries';
import { useSubscriptions } from '../api/platformQueries';
import type { InvoiceCreateInput } from '../types/invoice';
import type { Subscription } from '../types/tenant';

import { TenantSelect } from './TenantSelect';

/** Hạn thanh toán mặc định: ngày lập + 15 ngày. */
const DEFAULT_DUE_DAYS = 15;
const MODAL_WIDTH = 560;
const DATE_FORMAT = 'DD/MM/YYYY';

/** Giá trị biểu mẫu lập hoá đơn. */
interface InvoiceFormValues {
  /** Kỳ hợp đồng được thu. */
  subscriptionId: number;
  /** Số tiền, VND. */
  amount: number;
  /** Ngày lập. */
  issueDate: Dayjs;
  /** Hạn thanh toán. */
  dueDate: Dayjs;
}

/** Props của `CreateInvoiceModal`. */
interface CreateInvoiceModalProps {
  /** Đang mở. */
  open: boolean;
  /** Doanh nghiệp điền sẵn (mở từ chi tiết doanh nghiệp hoặc trang hợp đồng). */
  tenantId?: number;
  /** Kỳ hợp đồng điền sẵn (mở từ trang hợp đồng). */
  subscriptionId?: number;
  /** Đóng popup. */
  onClose: () => void;
}

/** Props của biểu mẫu bên trong popup — dựng lại khi đổi doanh nghiệp để giá trị mặc định đúng kỳ của doanh nghiệp đó. */
interface InvoiceFormProps {
  /** Các kỳ còn lập được hoá đơn, mới nhất trước. */
  eligible: Subscription[];
  /** Kỳ chọn sẵn. */
  defaultPeriod: Subscription;
  /** Đang chờ máy chủ lập hoá đơn. */
  pending: boolean;
  /** Lỗi của lần lập gần nhất; `null` khi chưa có. */
  error: unknown;
  /** Gửi yêu cầu lập hoá đơn; `onFieldErrors` gắn lỗi máy chủ trả về vào từng ô của biểu mẫu. */
  onSubmit: (input: InvoiceCreateInput, onFieldErrors: (error: unknown) => void) => void;
  /** Đóng popup. */
  onClose: () => void;
}

/** Biểu mẫu kỳ, số tiền, ngày lập, hạn thanh toán. */
function InvoiceForm({ eligible, defaultPeriod, pending, error: submitError, onSubmit, onClose }: InvoiceFormProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const [form] = Form.useForm<InvoiceFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);

  const initialValues: InvoiceFormValues = {
    subscriptionId: defaultPeriod.id,
    amount: defaultPeriod.price,
    issueDate: dayjs(),
    dueDate: dayjs().add(DEFAULT_DUE_DAYS, 'day'),
  };

  const submit = (values: InvoiceFormValues) => {
    const input: InvoiceCreateInput = {
      subscriptionId: values.subscriptionId,
      amount: values.amount,
      issueDate: values.issueDate.format(API_DATE_FORMAT),
      dueDate: values.dueDate.format(API_DATE_FORMAT),
    };
    onSubmit(input, applyFieldErrors);
  };

  // Chọn kỳ khác thì điền lại số tiền bằng giá của kỳ đó — trong trình xử lý sự kiện, không trong effect
  const onPeriodChange = (id: number) => {
    const period = eligible.find((row) => row.id === id);
    if (period) form.setFieldsValue({ amount: period.price });
  };

  /** Nhãn một kỳ trong danh sách chọn: "Kỳ 2 · Gói Chuyên nghiệp · 01/09/2026 – 31/08/2027". */
  const periodLabel = (row: Subscription) =>
    t('createInvoice.periodOption', { n: row.no, goi: row.package?.packageName ?? '—', tuNgay: formatDate(row.startDate), denNgay: formatDate(row.endDate) });

  const error = isAppError(submitError) && submitError.fields.length === 0 ? submitError : null;
  const existingNo = error?.code === 'MSG-67' ? String(error.params?.soHoaDon ?? '') : '';

  return (
    <Form<InvoiceFormValues> form={form} layout="vertical" initialValues={initialValues} onFinish={submit} disabled={pending}>
      <Form.Item name="subscriptionId" label={t('createInvoice.period')} rules={[{ required: true, message: t('createInvoice.periodRequired') }]}>
        <Select options={eligible.map((row) => ({ value: row.id, label: periodLabel(row) }))} onChange={onPeriodChange} />
      </Form.Item>
      <Form.Item name="amount" label={t('createInvoice.amount')} extra={t('createInvoice.amountHint')} rules={[{ required: true, message: t('createInvoice.amountRequired') }]}>
        <MoneyInput />
      </Form.Item>
      <Flex gap={token.margin}>
        <Form.Item
          name="issueDate"
          label={t('createInvoice.issueDate')}
          style={{ flex: 1 }}
          rules={[{ required: true, message: t('createInvoice.issueDateRequired') }]}
        >
          <DatePicker format={DATE_FORMAT} style={{ width: '100%' }} disabledDate={(day) => day.isAfter(dayjs(), 'day')} />
        </Form.Item>
        <Form.Item
          name="dueDate"
          label={t('createInvoice.dueDate')}
          style={{ flex: 1 }}
          dependencies={['issueDate']}
          rules={[
            { required: true, message: t('createInvoice.dueDateRequired') },
            ({ getFieldValue }) => ({
              validator: (_rule, value: Dayjs | undefined) => {
                const issue = getFieldValue('issueDate') as Dayjs | undefined;
                if (!value || !issue || value.isAfter(issue, 'day')) return Promise.resolve();
                return Promise.reject(new Error(t('createInvoice.dueAfterIssue')));
              },
            }),
          ]}
        >
          <DatePicker format={DATE_FORMAT} style={{ width: '100%' }} />
        </Form.Item>
      </Flex>

      {error?.code && isMsgCode(error.code) ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: token.margin }}
          message={<MessageText code={error.code} params={error.params} serverMessage={error.serverMessage} reference={error.reference} />}
          description={
            existingNo ? (
              <TransitionLink to={`${pathOf('SCR-17')}?q=${encodeURIComponent(existingNo)}`} onClick={onClose}>
                {t('createInvoice.viewExisting', { soHoaDon: existingNo })}
              </TransitionLink>
            ) : null
          }
        />
      ) : null}
      <FormActions>
        <Button onClick={onClose}>{t('common:action.cancel')}</Button>
        <Button type="primary" htmlType="submit" loading={pending}>
          {t('createInvoice.submit')}
        </Button>
      </FormActions>
    </Form>
  );
}

/** Popup lập hoá đơn cho một kỳ hợp đồng. */
export function CreateInvoiceModal({ open, tenantId: presetTenantId, subscriptionId: presetSubscriptionId, onClose }: CreateInvoiceModalProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const notify = useNotify();
  const [tenantId, setTenantId] = useState(presetTenantId);
  // Thao tác lập đặt ở popup, không ở biểu mẫu: máy chủ trả kết quả SAU khi danh sách kỳ đã nạp lại, lúc đó kỳ vừa lập
  // không còn "chưa có hoá đơn" nên biểu mẫu bị gỡ — việc báo và đóng popup gắn vào biểu mẫu sẽ không bao giờ chạy
  const createInvoice = useCreateInvoice();
  const { reset: resetCreateInvoice } = createInvoice;
  /** Danh sách kỳ lúc bấm Lập hoá đơn — giữ biểu mẫu đứng yên tới khi popup đóng, không nháy sang câu "không còn kỳ". */
  const [frozenEligible, setFrozenEligible] = useState<Subscription[] | null>(null);

  // Mỗi lần mở lại popup thì về đúng doanh nghiệp điền sẵn của nơi mở
  useEffect(() => {
    if (open) setTenantId(presetTenantId);
  }, [open, presetTenantId]);

  /** Popup đã đóng hẳn (hết hiệu ứng): bỏ danh sách giữ và lỗi của lần lập vừa rồi để lần mở sau bắt đầu sạch. */
  const clearAfterClose = () => {
    setFrozenEligible(null);
    resetCreateInvoice();
  };

  const subscriptions = useSubscriptions(open ? tenantId : undefined);
  const liveEligible = (subscriptions.data ?? []).filter((row) => row.invoice === null && row.status !== 'CANCELLED');
  const eligible = frozenEligible ?? liveEligible;
  const defaultPeriod = eligible.find((row) => row.id === presetSubscriptionId) ?? eligible[0];

  const changeTenant = (value: number | undefined) => {
    setTenantId(value);
    resetCreateInvoice();
  };

  const submit = (input: InvoiceCreateInput, onFieldErrors: (error: unknown) => void) => {
    setFrozenEligible(eligible);
    createInvoice.mutate(input, {
      onSuccess: (result) => {
        if (result.mailSent) notify.show({ code: 'MSG-05', params: { soHoaDon: result.invoiceNo, diaChiThu: result.mailTo } });
        else notify.show({ code: 'MSG-52' });
        onClose();
      },
      onError: (error) => {
        setFrozenEligible(null);
        onFieldErrors(error);
      },
    });
  };

  return (
    <Modal
      open={open}
      title={t('createInvoice.title')}
      footer={null}
      width={MODAL_WIDTH}
      destroyOnHidden
      onCancel={onClose}
      afterClose={clearAfterClose}
    >
      <Flex vertical gap={token.margin}>
        <Flex vertical gap={token.marginXXS}>
          <Typography.Text id="create-invoice-tenant">{t('createInvoice.tenant')}</Typography.Text>
          <TenantSelect
            value={tenantId}
            onChange={(value) => changeTenant(value)}
            placeholder={t('createInvoice.tenantPlaceholder')}
            ariaLabel={t('createInvoice.tenant')}
          />
        </Flex>
        {tenantId !== undefined && subscriptions.isSuccess && !defaultPeriod ? (
          <Alert type="info" showIcon message={t('createInvoice.noEligible')} />
        ) : null}
        {defaultPeriod ? (
          <InvoiceForm
            key={`${tenantId}-${defaultPeriod.id}`}
            eligible={eligible}
            defaultPeriod={defaultPeriod}
            pending={createInvoice.isPending}
            error={createInvoice.error}
            onSubmit={submit}
            onClose={onClose}
          />
        ) : null}
      </Flex>
    </Modal>
  );
}
