/**
 * Mẫu hoá đơn để xuất PDF (02 SCR-19, 20, 66 nút *Tải hoá đơn dạng PDF*). Dựng bằng thẻ thường, màu cố định nền trắng
 * chữ đen để tệp in ra giống nhau dù người xem đang dùng giao diện sáng hay tối, màu tenant nào.
 */
import { useTranslation } from 'react-i18next';

import { currentLanguage } from '@/lib/i18n/i18n';
import type { InvoiceStatus } from '@/types/enums';
import { formatDate, formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

/** Bề rộng khối in, px — xấp xỉ khổ A4 ở 96 dpi để chụp ra đúng tỉ lệ trang. */
export const PRINT_WIDTH_PX = 794;
/** Màu cố định của bản in. */
const INK = '#0F172A';
const MUTED = '#64748B';
const RULE = '#E2E8F0';

/** Dữ liệu một hoá đơn để in. */
export interface InvoicePrintData {
  /** Số hoá đơn. */
  invoiceNo: string;
  /** Tên doanh nghiệp. */
  tenantName: string;
  /** Mã số thuế; `null` hoặc bỏ trống thì không in dòng này. */
  taxCode?: string | null;
  /** Tên gói của kỳ. */
  packageName: string;
  /** Ngày bắt đầu kỳ, `yyyy-MM-dd`. */
  periodStart: string;
  /** Ngày kết thúc kỳ, `yyyy-MM-dd`. */
  periodEnd: string;
  /** Ngày lập, `yyyy-MM-dd`. */
  issueDate: string;
  /** Hạn thanh toán, `yyyy-MM-dd`. */
  dueDate: string;
  /** Số tiền, VND, chưa gồm thuế GTGT. */
  amount: number;
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
  /** Mốc thanh toán khi đã thu; `null` khi chưa. */
  paidAt: string | null;
}

/** Props của `InvoicePrintView`. */
interface InvoicePrintViewProps {
  /** Hoá đơn cần in. */
  data: InvoicePrintData;
}

/** Một dòng nhãn — giá trị của bản in. */
function PrintRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td style={{ padding: '8px 0', color: MUTED, width: 220 }}>{label}</td>
      <td style={{ padding: '8px 0', color: INK, fontWeight: 500 }}>{value}</td>
    </tr>
  );
}

/** Khối hoá đơn in ra PDF. */
export function InvoicePrintView({ data }: InvoicePrintViewProps) {
  const { t } = useTranslation('a_platform');
  const amount = `${formatNumber(data.amount, currentLanguage())} VND`;
  return (
    <div style={{ width: PRINT_WIDTH_PX, padding: 48, background: '#FFFFFF', color: INK, fontFamily: 'Inter, sans-serif', fontSize: 14 }}>
      <div style={{ fontSize: 22, fontWeight: 700, color: INK }}>SFLOW</div>
      <div style={{ fontSize: 18, fontWeight: 600, marginTop: 24, letterSpacing: 0.5 }}>{t('invoicePrint.title')}</div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 16, borderTop: `1px solid ${RULE}` }}>
        <tbody>
          <PrintRow label={t('invoicePrint.invoiceNo')} value={data.invoiceNo} />
          <PrintRow label={t('invoicePrint.tenant')} value={data.tenantName} />
          {data.taxCode ? <PrintRow label={t('invoicePrint.taxCode')} value={data.taxCode} /> : null}
          <PrintRow label={t('invoicePrint.package')} value={data.packageName} />
          <PrintRow label={t('invoicePrint.period')} value={`${formatDate(data.periodStart)} – ${formatDate(data.periodEnd)}`} />
          <PrintRow label={t('invoicePrint.issueDate')} value={formatDate(data.issueDate)} />
          <PrintRow label={t('invoicePrint.dueDate')} value={formatDate(data.dueDate)} />
          <PrintRow label={t('invoicePrint.status')} value={t(`invoiceStatus.${data.status}`)} />
          {data.paidAt ? <PrintRow label={t('invoicePrint.paidAt')} value={formatDateTime(data.paidAt)} /> : null}
        </tbody>
      </table>
      <div style={{ marginTop: 24, paddingTop: 16, borderTop: `1px solid ${RULE}`, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 600 }}>{t('invoicePrint.amount')}</span>
        <span style={{ fontSize: 20, fontWeight: 700 }}>{amount}</span>
      </div>
      <div style={{ marginTop: 4, color: MUTED, textAlign: 'right' }}>{t('invoicePrint.vatNote')}</div>
    </div>
  );
}
