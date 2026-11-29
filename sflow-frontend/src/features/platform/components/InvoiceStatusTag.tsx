/** Nhãn trạng thái hoá đơn dùng chung cho các bảng hoá đơn và trang chi tiết hoá đơn. */
import { useTranslation } from 'react-i18next';

import { StatusTag } from '@/components/status/StatusTag';
import { INVOICE_STATUS_TONE } from '@/components/status/statusTones';

import type { InvoiceBrief } from '../types/invoice';
import { isPaymentRetryable } from '../utils/invoiceRetry';

/** Props của `InvoiceStatusTag`. */
interface InvoiceStatusTagProps {
  /** Hoá đơn cần hiện trạng thái. */
  invoice: Pick<InvoiceBrief, 'status' | 'retryAt'>;
}

/**
 * Nhãn trạng thái hoá đơn. Hoá đơn đang xử lý mà đã qua mốc được thanh toán lại (khách bỏ dở ở cổng, giao dịch cũ hết
 * hạn) hiện là "Chờ thanh toán lại" thay cho "Đang xử lý", để không trông như bị treo.
 */
export function InvoiceStatusTag({ invoice }: InvoiceStatusTagProps) {
  const { t } = useTranslation('a_platform');
  if (isPaymentRetryable(invoice)) {
    return <StatusTag tone={INVOICE_STATUS_TONE.PENDING}>{t('invoiceStatus.RETRY')}</StatusTag>;
  }
  return <StatusTag tone={INVOICE_STATUS_TONE[invoice.status]}>{t(`invoiceStatus.${invoice.status}`)}</StatusTag>;
}
