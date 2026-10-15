/**
 * Seed hoá đơn và giao dịch thanh toán của Master DB — đủ 5 trạng thái hoá đơn, 4 trạng thái giao dịch để thử danh sách,
 * chi tiết hoá đơn và trang hoá đơn của doanh nghiệp. Khoá kỳ hợp đồng theo thứ tự `seedSubscriptions` ở master.ts: 1 kỳ
 * cũ của bcphong, 2 → 11 là "Kỳ đầu" của doanh nghiệp 1 → 10. Hoá đơn khoá 3 khớp sự kiện `PAYMENT_SUSPICIOUS` đã seed
 * (link `/invoices/3`).
 */
import type { MockInvoice, MockPaymentTransaction } from '../model';

import { minutesAgo } from './random';

/** Một hoá đơn mẫu, chưa có `createdAt` — dựng từ ngày lập. */
type InvoiceSeed = Omit<MockInvoice, 'createdAt'>;

const INVOICES: InvoiceSeed[] = [
  // Chưa thu, còn hạn — quản trị doanh nghiệp bcphong trả thử từ trang hoá đơn của doanh nghiệp → trang thanh toán
  { id: 1, invoiceNo: 'HD-202610-0001', tenantId: 1, subscriptionId: 2, amount: 1_500_000, issueDate: '2026-10-01', dueDate: '2026-10-16', status: 'PENDING', paidAt: null },
  // Đã huỷ — kỳ của tamkhoa lập lại được hoá đơn mới
  { id: 2, invoiceNo: 'HD-202610-0002', tenantId: 4, subscriptionId: 5, amount: 1_500_000, issueDate: '2026-10-02', dueDate: '2026-10-17', status: 'CANCELLED', paidAt: null },
  // Đang xử lý, có một lần gọi ngược sai chữ ký — chi tiết hoá đơn hiện khối cảnh báo
  { id: 3, invoiceNo: 'HD-202610-0003', tenantId: 8, subscriptionId: 9, amount: 1_500_000, issueDate: '2026-10-03', dueDate: '2026-10-18', status: 'PROCESSING', paidAt: null },
  { id: 4, invoiceNo: 'HD-202508-0001', tenantId: 1, subscriptionId: 1, amount: 1_200_000, issueDate: '2025-08-25', dueDate: '2025-09-09', status: 'PAID', paidAt: '2025-08-28T03:12:00Z' },
  { id: 5, invoiceNo: 'HD-202608-0001', tenantId: 2, subscriptionId: 3, amount: 6_000_000, issueDate: '2026-08-25', dueDate: '2026-09-09', status: 'PAID', paidAt: '2026-08-30T08:40:00Z' },
  // Thanh toán thất bại và đã quá hạn
  { id: 6, invoiceNo: 'HD-202609-0001', tenantId: 3, subscriptionId: 4, amount: 24_000_000, issueDate: '2026-09-01', dueDate: '2026-09-16', status: 'FAILED', paidAt: null },
  { id: 7, invoiceNo: 'HD-202509-0001', tenantId: 5, subscriptionId: 6, amount: 1_500_000, issueDate: '2025-09-20', dueDate: '2025-10-05', status: 'PAID', paidAt: '2025-09-30T02:05:00Z' },
  // Chưa thu và đã quá hạn — kỳ tương lai của sapmo
  { id: 8, invoiceNo: 'HD-202609-0002', tenantId: 7, subscriptionId: 8, amount: 1_500_000, issueDate: '2026-09-20', dueDate: '2026-10-05', status: 'PENDING', paidAt: null },
];

/** Nguyên văn phản hồi giả của cổng, dạng chuỗi truy vấn như VNPay trả về. */
function rawOf(txnRef: string, amount: number, responseCode: string, extra = ''): string {
  return `vnp_Amount=${amount * 100}&vnp_BankCode=NCB&vnp_ResponseCode=${responseCode}&vnp_TxnRef=${txnRef}${extra}`;
}

/** Giao dịch mẫu. `now` để giao dịch của hoá đơn đang xử lý luôn "đã quá 15 phút" so với lúc seed. */
function seedTransactions(now: number): MockPaymentTransaction[] {
  const stalledAt = minutesAgo(60 * 5, now);
  const suspiciousAt = minutesAgo(60 * 5 - 3, now);
  return [
    {
      id: 1,
      invoiceId: 4,
      txnRef: 'SF2025082810100001',
      gatewayTxnNo: '14100231',
      amount: 1_200_000,
      bankCode: 'NCB',
      responseCode: '00',
      status: 'SUCCESS',
      rawResponse: rawOf('SF2025082810100001', 1_200_000, '00'),
      payDate: '2025-08-28T03:12:00Z',
      createdAt: '2025-08-28T03:10:00Z',
    },
    {
      id: 2,
      invoiceId: 5,
      txnRef: 'SF2026083015380002',
      gatewayTxnNo: '14532877',
      amount: 6_000_000,
      bankCode: 'VCB',
      responseCode: '00',
      status: 'SUCCESS',
      rawResponse: rawOf('SF2026083015380002', 6_000_000, '00'),
      payDate: '2026-08-30T08:40:00Z',
      createdAt: '2026-08-30T08:38:00Z',
    },
    {
      id: 3,
      invoiceId: 6,
      txnRef: 'SF2026090509150003',
      gatewayTxnNo: '14601120',
      amount: 24_000_000,
      bankCode: 'NCB',
      // 24 = khách hàng huỷ giao dịch (bảng mã VNPay)
      responseCode: '24',
      status: 'FAILED',
      rawResponse: rawOf('SF2026090509150003', 24_000_000, '24'),
      payDate: '2026-09-05T02:16:00Z',
      createdAt: '2026-09-05T02:15:00Z',
    },
    {
      // Lần gọi ngược sai chữ ký đổi giao dịch thành SUSPICIOUS, hoá đơn giữ PROCESSING
      id: 4,
      invoiceId: 3,
      txnRef: 'SF2026101409000004',
      gatewayTxnNo: '14822901',
      amount: 1_500_000,
      bankCode: 'NCB',
      responseCode: '00',
      status: 'SUSPICIOUS',
      rawResponse: rawOf('SF2026101409000004', 1_500_000, '00', '&vnp_SecureHash=0000deadbeef (sai chữ ký)'),
      payDate: suspiciousAt,
      createdAt: stalledAt,
    },
    {
      id: 5,
      invoiceId: 7,
      txnRef: 'SF2025093009050006',
      gatewayTxnNo: '13988410',
      amount: 1_500_000,
      bankCode: 'TCB',
      responseCode: '00',
      status: 'SUCCESS',
      rawResponse: rawOf('SF2025093009050006', 1_500_000, '00'),
      payDate: '2025-09-30T02:05:00Z',
      createdAt: '2025-09-30T02:03:00Z',
    },
  ];
}

/** Dựng hoá đơn và giao dịch mẫu. Mốc tạo của hoá đơn là 08:00 giờ Việt Nam của ngày lập. */
export function seedInvoices(now = Date.now()): { invoices: MockInvoice[]; paymentTransactions: MockPaymentTransaction[] } {
  const invoices = INVOICES.map((row) => ({ ...row, createdAt: `${row.issueDate}T01:00:00Z` }));
  return { invoices, paymentTransactions: seedTransactions(now) };
}
