/**
 * Trang Kết quả thanh toán — nơi cổng thanh toán trả người dùng về: thành công, thất bại (cho thử lại), đang đối soát, hoặc
 * hoá đơn đã thanh toán trước đó. Kết quả KHÔNG BAO GIỜ quyết theo tham số trên địa chỉ — máy chủ chỉ đọc trạng thái đã
 * ghi khi cổng gọi ngược báo kết quả (đã kiểm chữ ký).
 */
import { Button, Descriptions, Flex, Result, Skeleton, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { DrawnCheck, RESULT_ICON_SIZE } from '@/components/motion/DrawnCheck';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDate, formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import { usePaymentReturn, usePublicInvoice } from '../api/billingQueries';
import { InvoicePdfButton } from '../components/InvoicePdfButton';
import type { InvoicePrintData } from '../components/InvoicePrintView';
import { PaymentShell } from '../components/PaymentShell';
import type { PaymentReturn, PublicInvoice } from '../types/invoice';

/** Chỉ lấy các tham số `vnp_*` do cổng gửi về — chữ ký liên kết và tham số khác không gửi lên máy chủ. */
function gatewayParamsOf(search: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams();
  search.forEach((value, key) => {
    if (key.startsWith('vnp_')) params.set(key, value);
  });
  return params;
}

/** Dữ liệu mẫu in của hoá đơn; `undefined` khi chưa đọc được hoá đơn bằng liên kết có chữ ký. */
function printDataOf(invoice: PublicInvoice | undefined): InvoicePrintData | undefined {
  if (!invoice) return undefined;
  return {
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
  };
}

/** Trang kết quả thanh toán. */
export function PaymentResultPage() {
  const { t } = useTranslation('a_platform');
  const navigate = useAppNavigate();
  const invoiceNo = useParams<{ invoiceNo: string }>().invoiceNo ?? '';
  const [search] = useSearchParams();
  const gatewayParams = gatewayParamsOf(search);
  const fromGateway = gatewayParams.has('vnp_TxnRef');
  const exp = Number(search.get('exp'));
  const sig = search.get('sig') ?? '';
  const hasSignature = sig !== '';

  const result = usePaymentReturn(gatewayParams, fromGateway);
  const invoice = usePublicInvoice(invoiceNo, { exp, sig });
  const signedInvoice = hasSignature ? invoice.data : undefined;
  const printData = printDataOf(signedInvoice);
  const retryPath = `${pathOf('SCR-19', { invoiceNo })}?exp=${exp}&sig=${encodeURIComponent(sig)}`;

  /** *Về trang quản trị*: bảng điều khiển của đúng doanh nghiệp; chưa đăng nhập thì bộ chặn tuyến tự đưa về trang đăng nhập. */
  const goHome = (tenantCode: string) => navigate(pathOf('SCR-29', { tenantCode }));

  const money = (value: number) => `${formatNumber(value, currentLanguage())} VND`;
  const details = (data: PaymentReturn) => (
    <Descriptions
      column={1}
      size="small"
      items={[
        { key: 'no', label: t('invoices.column.invoiceNo'), children: data.invoiceNo },
        { key: 'amount', label: t('invoices.column.amount'), children: money(data.amount) },
        {
          key: 'txn',
          label: t('invoiceDetail.txn.gatewayTxnNo'),
          children: data.gatewayTxnNo ? <Typography.Text code>{data.gatewayTxnNo}</Typography.Text> : '—',
        },
        { key: 'time', label: t('paymentResult.time'), children: data.payDate ? formatDateTime(data.payDate) : '—' },
      ]}
    />
  );

  let body = <Skeleton active paragraph={{ rows: 5 }} />;
  const resultError = isAppError(result.error) ? result.error : null;
  if (fromGateway && resultError) {
    body = <Result status="warning" title={<MessageText code={resultError.code === 'MSG-32' ? 'MSG-32' : 'MSG-50'} />} />;
  } else if (fromGateway && result.data) {
    const data = result.data;
    const home = <Button onClick={() => goHome(data.tenantCode)}>{t('paymentResult.home')}</Button>;
    if (data.result === 'SUCCESS') {
      body = (
        <Result
          status="success"
          icon={<DrawnCheck size={RESULT_ICON_SIZE} />}
          title={t('paymentResult.successTitle', { ngay: formatDate(data.newExpireDate ?? '') })}
          subTitle={details(data)}
          extra={
            <Flex justify="center" gap={8} wrap>
              {home}
              <InvoicePdfButton data={printData} />
            </Flex>
          }
        />
      );
    } else if (data.result === 'FAILED') {
      body = (
        <Result
          status="error"
          title={t('paymentResult.failedTitle')}
          subTitle={
            <Flex vertical>
              <span>{t('paymentResult.failedHint', { ma: data.responseCode ?? '—' })}</span>
              {details(data)}
            </Flex>
          }
          extra={
            <Flex justify="center" gap={8} wrap>
              {hasSignature ? (
                <Button type="primary" onClick={() => navigate(retryPath)}>
                  {t('paymentResult.retry')}
                </Button>
              ) : null}
              {home}
            </Flex>
          }
        />
      );
    } else {
      body = (
        <Result
          status="info"
          title={t('paymentResult.pendingTitle')}
          subTitle={details(data)}
          extra={
            <Flex justify="center" gap={8} wrap>
              <Button type="primary" loading={result.isFetching} onClick={() => void result.refetch()}>
                {t('paymentResult.reload')}
              </Button>
              {home}
            </Flex>
          }
        />
      );
    }
  } else if (!fromGateway && signedInvoice?.status === 'PAID') {
    body = (
      <Result
        status="success"
        icon={<DrawnCheck size={RESULT_ICON_SIZE} />}
        title={t('paymentResult.paidBeforeTitle')}
        subTitle={t('paymentResult.paidBeforeHint', { thoiDiem: signedInvoice.paidAt ? formatDateTime(signedInvoice.paidAt) : '—' })}
        extra={<InvoicePdfButton data={printData} />}
      />
    );
  } else if (!fromGateway && (invoice.isError || !hasSignature || invoice.data)) {
    // Không có kết quả cổng và hoá đơn chưa thu — không có gì để báo; trả lời như liên kết sai (không lộ hoá đơn)
    body = <Result status="warning" title={<MessageText code="MSG-32" />} />;
  }

  return <PaymentShell title={t('paymentResult.title')}>{body}</PaymentShell>;
}
