/** Kiểu dữ liệu hoá đơn và thanh toán: phía quản trị nền tảng, phía doanh nghiệp và trang thanh toán công khai. */
import type { Page, PageQuery } from '@/lib/api/pagination';
import type { InvoiceStatus, PaymentStatus, SubscriptionStatus } from '@/types/enums';

/** Doanh nghiệp rút gọn trên một dòng hoá đơn. */
export interface InvoiceTenantRef {
  /** Khoá tenant. */
  id: number;
  /** Mã tenant. */
  tenantCode: string;
  /** Tên pháp lý. */
  tenantName: string;
}

/** Kỳ hợp đồng mà hoá đơn thu tiền. */
export interface InvoicePeriod {
  /** Khoá kỳ hợp đồng. */
  subscriptionId: number;
  /** Ngày bắt đầu kỳ, `yyyy-MM-dd`. */
  startDate: string;
  /** Ngày kết thúc kỳ, `yyyy-MM-dd`. */
  endDate: string;
  /** Tên gói của kỳ. */
  packageName: string;
}

/** Một hoá đơn rút gọn — dòng ở tab Hoá đơn của chi tiết doanh nghiệp và của trang Hợp đồng và hoá đơn. */
export interface InvoiceBrief {
  /** Khoá hoá đơn. */
  id: number;
  /** Số hoá đơn, dạng `HD-yyyyMM-nnnn`. */
  invoiceNo: string;
  /** Số tiền phải thu, VND, chưa gồm thuế GTGT. */
  amount: number;
  /** Ngày lập, `yyyy-MM-dd`. */
  issueDate: string;
  /** Hạn thanh toán, `yyyy-MM-dd`. */
  dueDate: string;
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
  /** Mốc thanh toán thành công, ISO 8601; `null` khi chưa thu. */
  paidAt: string | null;
  /**
   * Mốc được bắt đầu lần thanh toán mới khi hoá đơn đang chờ kết quả giao dịch (lần thử gần nhất + 15 phút), ISO 8601;
   * `null` khi hoá đơn không ở trạng thái đang xử lý. Trường bổ sung mà giao diện cần máy chủ trả thêm.
   */
  retryAt: string | null;
  /** Kỳ hợp đồng của hoá đơn. */
  period: InvoicePeriod;
}

/** Một dòng của danh sách hoá đơn phía quản trị nền tảng. */
export interface InvoiceListItem extends InvoiceBrief {
  /** Doanh nghiệp của hoá đơn. */
  tenant: InvoiceTenantRef;
}

/** Số tổng hợp cho 4 thẻ ở đầu danh sách hoá đơn — đếm trên đúng bộ lọc đang áp, VND. */
export interface InvoiceSummary {
  /** Tổng tiền đã thu trong khoảng thời gian đang lọc. */
  paidAmount: number;
  /** Tổng tiền chưa thu (chờ thanh toán, đang xử lý, thất bại). */
  unpaidAmount: number;
  /** Số hoá đơn chưa thu đã quá hạn. */
  overdueCount: number;
  /** Số hoá đơn thanh toán thất bại. */
  failedCount: number;
}

/** Bộ lọc danh sách hoá đơn. */
export interface InvoiceListQuery extends PageQuery {
  /** Trạng thái, chọn nhiều; rỗng = tất cả. */
  status?: InvoiceStatus[];
  /** Chỉ hoá đơn của một doanh nghiệp. */
  tenantId?: number;
  /** Ngày lập từ, `yyyy-MM-dd`. */
  issueFrom?: string;
  /** Ngày lập đến, `yyyy-MM-dd`. */
  issueTo?: string;
  /** Tìm theo số hoá đơn hoặc tên doanh nghiệp. */
  q?: string;
  /** Chỉ hoá đơn chưa thu đã quá hạn. */
  overdueOnly?: boolean;
}

/** Một trang hoá đơn kèm số tổng hợp cho 4 thẻ — máy chủ trả `summary` trong `meta` (phần bổ sung giao diện cần). */
export interface InvoicePage extends Page<InvoiceListItem> {
  /** Số tổng hợp theo bộ lọc. Không có khi máy chủ chưa trả khối này. */
  summary?: InvoiceSummary;
}

/** Một lần thử thanh toán của hoá đơn. */
export interface PaymentTransaction {
  /** Mã giao dịch hệ thống, duy nhất. */
  txnRef: string;
  /** Mã giao dịch của cổng; `null` khi cổng chưa phản hồi. */
  gatewayTxnNo: string | null;
  /** Số tiền giao dịch, VND. */
  amount: number;
  /** Mã ngân hàng; `null` khi chọn ở cổng. */
  bankCode: string | null;
  /** Mã kết quả của cổng; `null` khi chưa có. */
  responseCode: string | null;
  /** Trạng thái giao dịch. */
  status: PaymentStatus;
  /** Thời điểm thanh toán theo cổng, ISO 8601; `null` khi chưa có. */
  payDate: string | null;
  /** Thời điểm khởi tạo giao dịch, ISO 8601. */
  createdAt: string;
  /** Nguyên văn phản hồi của cổng — chỉ System Admin nhận được; `null` khi chưa có. */
  rawResponse: string | null;
}

/** Chi tiết hoá đơn kèm mọi lần thử thanh toán. */
export interface InvoiceDetail extends InvoiceListItem {
  /** Mã số thuế của doanh nghiệp; `null` khi chưa khai. */
  taxCode: string | null;
  /** Các lần thử thanh toán, mới nhất trước. */
  transactions: PaymentTransaction[];
}

/** Thân yêu cầu lập hoá đơn — bỏ trống trường tuỳ chọn thì máy chủ điền mặc định. */
export interface InvoiceCreateInput {
  /** Kỳ hợp đồng được thu. */
  subscriptionId: number;
  /** Số tiền, VND; mặc định giá kỳ hợp đồng. */
  amount?: number;
  /** Ngày lập, `yyyy-MM-dd`; mặc định hôm nay. */
  issueDate?: string;
  /** Hạn thanh toán, `yyyy-MM-dd`; mặc định ngày lập + 15 ngày. */
  dueDate?: string;
}

/** Kết quả lập hoá đơn. */
export interface InvoiceCreateResult {
  /** Khoá hoá đơn mới. */
  id: number;
  /** Số hoá đơn mới. */
  invoiceNo: string;
  /** Trạng thái — luôn `PENDING`. */
  status: InvoiceStatus;
  /** `false` khi dịch vụ thư lỗi: hoá đơn vẫn được lập, giao diện báo "chưa gửi được thư" và cho gửi lại. */
  mailSent: boolean;
  /**
   * Địa chỉ thư đã nhận hoá đơn, hiện trong câu báo "Đã lập hoá đơn … Thư … đã gửi tới …".
   * Trường bổ sung mà giao diện cần máy chủ trả thêm.
   */
  mailTo: string;
}

/** Kết quả gửi lại thư thanh toán. */
export interface InvoiceMailResult {
  /**
   * Địa chỉ thư đã nhận, hiện trong câu báo "Đã gửi lại thư thanh toán tới …".
   * Trường bổ sung mà giao diện cần máy chủ trả thêm.
   */
  mailTo: string;
}

/** Thân yêu cầu đánh dấu đã thu thủ công. */
export interface MarkPaidInput {
  /** Ghi chú đối soát, bắt buộc 5–500 ký tự. */
  note: string;
  /** Mã giao dịch cần hỏi lại cổng; bỏ trống khi không có. */
  txnRef?: string;
}

/** Kết quả hỏi lại cổng khi đánh dấu đã thu. */
export type GatewayCheck = 'CONFIRMED' | 'NOT_CONFIRMED' | 'UNAVAILABLE' | 'SKIPPED';

/** Kết quả đánh dấu đã thu. */
export interface MarkPaidResult {
  /** Mốc ghi nhận đã thu, ISO 8601. */
  paidAt: string;
  /** Hạn sử dụng mới của doanh nghiệp, `yyyy-MM-dd`. */
  newExpireDate: string;
  /** Câu trả lời của cổng khi hỏi lại giao dịch. */
  gatewayCheck: GatewayCheck;
}

/** Liên kết thanh toán có chữ ký. */
export interface PaymentLink {
  /** Địa chỉ đầy đủ của trang thanh toán hoá đơn. */
  url: string;
}

// ─── Phía quản trị doanh nghiệp (Hợp đồng và hoá đơn) ────────────────────────────────────────────────────────────────────────

/** Bộ lọc tab Hoá đơn của trang Hợp đồng và hoá đơn. */
export interface TenantInvoiceQuery extends PageQuery {
  /** Trạng thái, chọn nhiều; rỗng = tất cả. */
  status?: InvoiceStatus[];
}

/** Một kỳ hợp đồng nhìn từ phía quản trị doanh nghiệp — không có ghi chú nội bộ. */
export interface TenantSubscription {
  /** Khoá kỳ. */
  id: number;
  /** Số thứ tự kỳ, đếm theo thời điểm tạo. */
  no: number;
  /** Tên gói của kỳ. */
  packageName: string;
  /** Ngày bắt đầu, `yyyy-MM-dd`. */
  startDate: string;
  /** Ngày kết thúc, `yyyy-MM-dd`. */
  endDate: string;
  /** Giá chốt, VND. */
  price: number;
  /** Trạng thái kỳ. */
  status: SubscriptionStatus;
}

/** Phần đầu trang Hợp đồng và hoá đơn: gói đang áp dụng và hạn sử dụng. */
export interface TenantBillingOverview {
  /** Tên gói hiện tại. */
  packageName: string;
  /** Hạn sử dụng hiện tại, `yyyy-MM-dd`. */
  expireDate: string;
  /** Số hoá đơn chưa thanh toán — hiện trên nhãn tab. */
  unpaidCount: number;
}

/** Chi tiết một hoá đơn phía quản trị doanh nghiệp — không có nguyên văn phản hồi của cổng thanh toán. */
export interface TenantInvoiceDetail extends InvoiceBrief {
  /** Liên kết thanh toán có chữ ký khi còn trả được; `null` khi không. */
  paymentUrl: string | null;
}

// ─── Trang thanh toán công khai và kết quả thanh toán ─────────────────────────────────────────────────────────

/** Chữ ký của liên kết thanh toán, lấy từ địa chỉ trang thanh toán. */
export interface PaymentLinkSignature {
  /** Hạn dùng của liên kết, giây kể từ 1970. */
  exp: number;
  /** Chữ ký do máy chủ cấp. */
  sig: string;
}

/** Một hoá đơn trên trang thanh toán công khai — đúng một hoá đơn, không gì khác. */
export interface PublicInvoice {
  /** Số hoá đơn. */
  invoiceNo: string;
  /** Tên doanh nghiệp. */
  tenantName: string;
  /** Tên gói. */
  packageName: string;
  /** Số tháng của một chu kỳ gói. */
  durationMonths: number;
  /** Kỳ hợp đồng: ngày bắt đầu, `yyyy-MM-dd`. */
  periodStart: string;
  /** Kỳ hợp đồng: ngày kết thúc, `yyyy-MM-dd`. */
  periodEnd: string;
  /** Ngày lập, `yyyy-MM-dd`. */
  issueDate: string;
  /** Hạn thanh toán, `yyyy-MM-dd`. */
  dueDate: string;
  /** Số tiền phải thanh toán, VND, chưa gồm thuế GTGT. */
  amount: number;
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
  /** `true` khi bấm *Tiến hành thanh toán* được ngay (kể cả `PROCESSING` đã quá thời hạn giao dịch). */
  payable: boolean;
  /**
   * Mốc được thanh toán lại khi đang có giao dịch chờ kết quả, ISO 8601; `null` khi không. Trường bổ sung mà giao diện cần
   * máy chủ trả thêm.
   */
  retryAt: string | null;
  /** Mốc thanh toán thành công khi đã thu; `null` khi chưa. */
  paidAt: string | null;
}

/** Thân yêu cầu sinh địa chỉ sang cổng thanh toán. */
export interface PaymentStartInput extends PaymentLinkSignature {
  /** Mã ngân hàng; bỏ trống = chọn ở cổng. */
  bankCode?: string;
}

/** Ba biến thể của trang kết quả thanh toán: thành công, thất bại, đang chờ. */
export type PaymentResultKind = 'SUCCESS' | 'FAILED' | 'PENDING';

/** Kết quả hiển thị khi người dùng quay về từ cổng — chỉ đọc trạng thái đã có, không ghi sổ. */
export interface PaymentReturn {
  /** Biến thể kết quả. */
  result: PaymentResultKind;
  /** Số hoá đơn. */
  invoiceNo: string;
  /** Mã kết quả của cổng; `null` khi chưa có. */
  responseCode: string | null;
  /** Hạn sử dụng mới — chỉ có ở biến thể thành công. */
  newExpireDate: string | null;
  /** Số tiền giao dịch, VND. */
  amount: number;
  /** Mã giao dịch của cổng; `null` khi chưa có. */
  gatewayTxnNo: string | null;
  /** Thời điểm theo cổng, ISO 8601; `null` khi chưa có. */
  payDate: string | null;
  /** Mã tenant để nút *Về trang quản trị* dẫn về đúng khu tenant. */
  tenantCode: string;
}
