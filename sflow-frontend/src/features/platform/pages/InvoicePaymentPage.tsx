/**
 * SCR-19 · Trang thanh toán hoá đơn · FR-06 · EP-03-53, EP-03-54
 *
 * Trang công khai mở bằng liên kết có chữ ký trong MAIL-08 hoặc từ SCR-66 (02 SCR-19): đọc ĐÚNG MỘT hoá đơn, không menu,
 * không đường đi tiếp vào màn quản trị nào. Hiện số hoá đơn, doanh nghiệp, gói, kỳ, ngày lập, hạn kèm số ngày còn lại
 * (quá hạn vẫn cho trả), số tiền chưa gồm thuế GTGT; chọn ngân hàng (tuỳ chọn) rồi *Tiến hành thanh toán* để sang cổng.
 * Đã thanh toán → SCR-20 biến thể *đã thanh toán trước đó* · đã huỷ → MSG-68 · sai liên kết → MSG-32 (không nêu hoá đơn có
 * tồn tại) · gọi dồn dập → MSG-17 đếm ngược · không tạo được yêu cầu → MSG-53, giữ nguyên hoá đơn.
 */
import { LockOutlined } from '@ant-design/icons';
import { Alert, Button, Descriptions, Flex, Result, Select, Skeleton, theme, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';

import { MessageText } from '@/components/feedback/MessageText';
import { RateLimitCountdown, useRateLimitCountdown } from '@/components/feedback/RateLimitCountdown';
import { isMsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import { currentLanguage } from '@/lib/i18n/i18n';
import { daysUntil, formatDate } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import { usePublicInvoice, useStartPayment } from '../api/billingQueries';
import { InvoicePdfButton } from '../components/InvoicePdfButton';
import { PaymentShell } from '../components/PaymentShell';
import type { PublicInvoice } from '../types/invoice';

/** Ngân hàng chọn sẵn được ở trang — để trống nghĩa là chọn ở cổng (02 SCR-19 mục d). */
const BANK_CODES = ['NCB', 'VCB', 'BIDV', 'TCB', 'VIB'] as const;

/** Phần thân trang khi đã đọc được hoá đơn. */
function PaymentForm({ invoice, exp, sig }: { invoice: PublicInvoice; exp: number; sig: string }) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const [bankCode, setBankCode] = useState<string | undefined>(undefined);
  const [redirecting, setRedirecting] = useState(false);
  const startPayment = useStartPayment();
  const countdown = useRateLimitCountdown();

  const days = daysUntil(invoice.dueDate);
  const dueHint = days >= 0 ? t('payment.daysLeft', { n: days }) : t('invoices.overdueDays', { n: -days });
  const amount = `${formatNumber(invoice.amount, currentLanguage())} VND`;
  const error = isAppError(startPayment.error) ? startPayment.error : null;

  const pay = () =>
    startPayment.mutate(
      { invoiceNo: invoice.invoiceNo, exp, sig, bankCode },
      {
        onSuccess: (paymentUrl) => {
          setRedirecting(true);
          // Cổng thanh toán ở ngoài ứng dụng — chuyển trang thật, không qua bộ định tuyến
          window.location.assign(paymentUrl);
        },
        onError: (failure) => {
          if (isAppError(failure) && failure.code === 'MSG-17') countdown.start(failure.retryAfterSec ?? 1);
        },
      },
    );

  return (
    <Flex vertical gap={token.marginLG}>
      <Descriptions
        column={1}
        size="small"
        items={[
          { key: 'no', label: t('invoices.column.invoiceNo'), children: <Typography.Text strong>{invoice.invoiceNo}</Typography.Text> },
          { key: 'tenant', label: t('invoices.column.tenant'), children: invoice.tenantName },
          { key: 'package', label: t('invoicePrint.package'), children: t('payment.packageCycle', { goi: invoice.packageName, n: invoice.durationMonths }) },
          { key: 'period', label: t('invoices.column.period'), children: `${formatDate(invoice.periodStart)} – ${formatDate(invoice.periodEnd)}` },
          { key: 'issue', label: t('invoices.column.issueDate'), children: formatDate(invoice.issueDate) },
          {
            key: 'due',
            label: t('invoices.column.dueDate'),
            children: (
              <span>
                {formatDate(invoice.dueDate)}{' '}
                <Typography.Text type={days >= 0 ? 'secondary' : 'danger'}>({dueHint})</Typography.Text>
              </span>
            ),
          },
        ]}
      />
      <Flex vertical align="flex-end" style={{ borderTop: `1px solid ${token.colorBorderSecondary}`, paddingTop: token.padding }}>
        <Typography.Text type="secondary">{t('payment.amountLabel')}</Typography.Text>
        <Typography.Text strong style={{ fontSize: token.fontSizeHeading3 }}>
          {amount}
        </Typography.Text>
        <Typography.Text type="secondary">{t('invoiceDetail.vatNote')}</Typography.Text>
      </Flex>

      <Flex vertical gap={token.marginXXS}>
        <Typography.Text id="payment-bank">{t('payment.bank')}</Typography.Text>
        <Select<string>
          aria-labelledby="payment-bank"
          allowClear
          placeholder={t('payment.bankAny')}
          value={bankCode}
          onChange={setBankCode}
          options={BANK_CODES.map((code) => ({ value: code, label: code }))}
        />
      </Flex>

      <RateLimitCountdown remaining={countdown.remaining} />
      {error && error.code !== 'MSG-17' && isMsgCode(error.code) ? (
        <Alert type="error" showIcon message={<MessageText code={error.code} params={error.params} />} />
      ) : null}
      {!invoice.payable ? <Alert type="info" showIcon message={t('payment.processingHint')} /> : null}

      <Button
        type="primary"
        size="large"
        block
        loading={startPayment.isPending || redirecting}
        disabled={!invoice.payable || countdown.active}
        onClick={pay}
      >
        {t('payment.pay')}
      </Button>
      {redirecting ? <Typography.Text type="secondary">{t('payment.redirecting')}</Typography.Text> : null}
      <Flex justify="space-between" align="center" gap={token.margin} wrap>
        <Typography.Text type="secondary">
          <LockOutlined /> {t('payment.secureNote')}
        </Typography.Text>
        <InvoicePdfButton
          type="link"
          data={{
            invoiceNo: invoice.invoiceNo,
            tenantName: invoice.tenantName,
            packageName: invoice.packageName,
            periodStart: invoice.periodStart,
            periodEnd: invoice.periodEnd,
            issueDate: invoice.issueDate,
            dueDate: invoice.dueDate,
            amount: invoice.amount,
            status: invoice.status,
            paidAt: invoice.paidAt,
          }}
        />
      </Flex>
    </Flex>
  );
}

/** Màn SCR-19: trang thanh toán một hoá đơn. */
export function InvoicePaymentPage() {
  const { t } = useTranslation('a_platform');
  const navigate = useAppNavigate();
  const invoiceNo = useParams<{ invoiceNo: string }>().invoiceNo ?? '';
  const [search] = useSearchParams();
  const exp = Number(search.get('exp'));
  const sig = search.get('sig') ?? '';
  const invoice = usePublicInvoice(invoiceNo, { exp, sig });
  const isPaid = invoice.data?.status === 'PAID';

  // Hoá đơn đã thu → sang SCR-20 biến thể "đã thanh toán trước đó", giữ chữ ký để trang kết quả đọc lại hoá đơn
  useEffect(() => {
    if (isPaid) navigate(`${pathOf('SCR-20', { invoiceNo })}?exp=${exp}&sig=${encodeURIComponent(sig)}`, { replace: true });
  }, [isPaid, invoiceNo, exp, sig, navigate]);

  let body = <Skeleton active paragraph={{ rows: 6 }} />;
  const error = isAppError(invoice.error) ? invoice.error : null;
  if (error?.code === 'MSG-32' || error?.code === 'MSG-68') {
    body = <Result status="warning" title={<MessageText code={error.code} />} />;
  } else if (invoice.error) {
    body = (
      <Result
        status="error"
        title={<MessageText code="MSG-50" />}
        extra={<Button onClick={() => void invoice.refetch()}>{t('common:action.retry')}</Button>}
      />
    );
  } else if (invoice.data && !isPaid) {
    body = <PaymentForm invoice={invoice.data} exp={exp} sig={sig} />;
  }

  return <PaymentShell title={t('payment.title')}>{body}</PaymentShell>;
}
