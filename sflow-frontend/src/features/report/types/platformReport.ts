/**
 * Kiểu dữ liệu của bảng điều khiển nền tảng và hai báo cáo nền tảng (doanh thu, tăng trưởng doanh nghiệp), dùng chung cho
 * trang, hook và lớp gọi API.
 */
import type { InvoiceStatus, QuotaKey, TenantStatus } from '@/types/enums';

/** Kỳ của bảng điều khiển nền tảng: một tháng, gửi dạng hai ngày đầu và cuối. */
export interface PlatformDashboardQuery {
  /** Ngày đầu kỳ, `yyyy-MM-dd`. */
  from: string;
  /** Ngày cuối kỳ, `yyyy-MM-dd`. */
  to: string;
}

/** Mã, tên của một doanh nghiệp trong danh sách cảnh báo. */
export interface TenantRef {
  /** Khoá doanh nghiệp. */
  tenantId: number;
  /** Mã doanh nghiệp. */
  tenantCode: string;
  /** Tên doanh nghiệp. */
  tenantName: string;
}

/** Doanh nghiệp khởi tạo lỗi. */
export interface ProvisionFailedAlert extends TenantRef {
  /** Lỗi khởi tạo; `null` khi máy chủ không ghi. */
  error: string | null;
}

/** Một hạn mức đã chạm ngưỡng cảnh báo hoặc đã vượt. */
export interface QuotaAlertItem {
  /** Hạn mức. */
  key: QuotaKey;
  /** Mức đang dùng. */
  used: number;
  /** Hạn mức của gói. */
  limit: number;
}

/** Doanh nghiệp đã vượt hoặc sắp chạm hạn mức (từ 90 %). */
export interface OverQuotaAlert extends TenantRef {
  /** `EXCEEDED` = vượt ít nhất một hạn mức · `NEAR` = có hạn mức từ 90 % tới 100 %. */
  level: 'EXCEEDED' | 'NEAR';
  /** Các hạn mức đã chạm ngưỡng, nặng nhất trước. */
  items: QuotaAlertItem[];
}

/** Doanh nghiệp còn ở phiên bản cấu trúc dữ liệu cũ. */
export interface OutdatedSchemaAlert extends TenantRef {
  /** Phiên bản hiện tại; `null` khi chưa khởi tạo xong. */
  schemaVersion: string | null;
}

/** Doanh nghiệp sắp hết hạn hợp đồng. */
export interface ExpiringAlert extends TenantRef {
  /** Ngày hết hạn, `yyyy-MM-dd`. */
  expireDate: string;
  /** Số ngày còn lại, 0 = hết hạn hôm nay. */
  daysLeft: number;
}

/** Số doanh nghiệp đang dùng một gói. */
export interface PackageTenantCount {
  /** Khoá gói. */
  packageId: number;
  /** Tên gói. */
  packageName: string;
  /** Số doanh nghiệp. */
  count: number;
}

/** Một lựa chọn của ô lọc theo gói. */
export interface PackageOption {
  /** Khoá gói. */
  id: number;
  /** Tên gói. */
  name: string;
}

/** Bảng điều khiển nền tảng của một kỳ. */
export interface PlatformDashboard {
  /** Tháng sớm nhất chọn được (tháng tạo doanh nghiệp đầu tiên), `yyyy-MM`; `null` khi chưa có doanh nghiệp nào. */
  firstMonth: string | null;
  /** Tổng số doanh nghiệp. */
  tenantTotal: number;
  /** Số doanh nghiệp tạo trong kỳ. */
  newInPeriod: number;
  /** Số doanh nghiệp theo từng trạng thái. */
  byStatus: Record<TenantStatus, number>;
  /** Doanh thu kỳ — chỉ cộng hoá đơn đã thu, theo ngày thu. */
  revenue: number;
  /** Doanh thu kỳ liền trước cùng độ dài, để tính mức tăng giảm. Tài liệu API chưa có (EP-10-01). */
  previousRevenue: number;
  /** Hoá đơn chưa thu (chờ thanh toán, đang xử lý, thất bại): số hoá đơn và tổng tiền. */
  outstanding: { count: number; amount: number };
  /** Số doanh nghiệp theo gói đang dùng — biểu đồ tròn. Tài liệu API chưa có (EP-10-01). */
  tenantsByPackage: PackageTenantCount[];
  /** Bốn danh sách cảnh báo — luôn phản ánh hiện tại, không đổi theo kỳ. */
  alerts: {
    /** Khởi tạo lỗi. */
    provisionFailed: ProvisionFailedAlert[];
    /** Vượt hoặc sắp chạm hạn mức, vượt trước. */
    overQuota: OverQuotaAlert[];
    /** Phiên bản cấu trúc cũ. */
    outdatedSchema: OutdatedSchemaAlert[];
    /** Hết hạn trong 30 ngày tới, gần hạn trước. */
    expiringSoon: ExpiringAlert[];
  };
}

/** Bộ lọc báo cáo doanh thu. */
export interface RevenueQuery {
  /** Ngày đầu, `yyyy-MM-dd`. */
  from: string;
  /** Ngày cuối, `yyyy-MM-dd`. */
  to: string;
  /** Chỉ các gói này; rỗng = mọi gói. */
  packageId?: number[];
  /** Thu bảng hoá đơn chưa thu về một tháng `yyyy-MM` (nhấp một cột); bỏ trống = cả khoảng. */
  month?: string;
}

/** Doanh thu của một tháng. */
export interface RevenueMonth {
  /** Tháng, `yyyy-MM`. */
  month: string;
  /** Tổng tiền đã thu trong tháng. */
  amount: number;
  /** Số hoá đơn đã thu trong tháng. */
  count: number;
}

/** Doanh thu của một gói. */
export interface RevenuePackage {
  /** Khoá gói. */
  packageId: number;
  /** Tên gói. */
  packageName: string;
  /** Tổng tiền đã thu. */
  amount: number;
  /** Số hoá đơn đã thu. */
  count: number;
}

/** Một hoá đơn chưa thu. */
export interface UnpaidInvoiceRow {
  /** Khoá hoá đơn. */
  invoiceId: number;
  /** Số hoá đơn. */
  invoiceNo: string;
  /** Doanh nghiệp. */
  tenantName: string;
  /** Số tiền. */
  amount: number;
  /** Hạn thanh toán, `yyyy-MM-dd`. */
  dueDate: string;
  /** Số ngày đã quá hạn; 0 khi còn hạn. */
  overdueDays: number;
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
}

/** Báo cáo doanh thu. */
export interface RevenueReport {
  /** Bốn số tổng hợp. Tài liệu API có `collected`, `outstanding`, `invoiceCount`; thêm `paidCount`, `overdueCount` (EP-10-02). */
  summary: {
    /** Tổng doanh thu — chỉ hoá đơn đã thu. */
    collected: number;
    /** Số hoá đơn đã thu. */
    paidCount: number;
    /** Tổng tiền chưa thu. */
    outstanding: number;
    /** Số hoá đơn chưa thu đã quá hạn. */
    overdueCount: number;
    /** Tổng số hoá đơn (đã thu và chưa thu) trong khoảng. */
    invoiceCount: number;
  };
  /** Doanh thu từng tháng của khoảng, đủ mọi tháng (tháng không thu được gì = 0). */
  byMonth: RevenueMonth[];
  /** Doanh thu theo gói, nhiều nhất trước. */
  byPackage: RevenuePackage[];
  /** Hoá đơn chưa thu, quá hạn lâu nhất trước. */
  unpaidInvoices: UnpaidInvoiceRow[];
  /** Mọi gói (cả gói ngừng bán) cho ô lọc theo gói. Tài liệu API chưa có (EP-10-02). */
  packages: PackageOption[];
}

/** Bộ lọc báo cáo tăng trưởng doanh nghiệp. */
export interface GrowthQuery {
  /** Tháng đầu, `yyyy-MM`. */
  from: string;
  /** Tháng cuối, `yyyy-MM`. */
  to: string;
  /** Chỉ doanh nghiệp đang dùng các gói này; rỗng = mọi gói. */
  packageId?: number[];
}

/** Số liệu tăng trưởng của một tháng. */
export interface GrowthMonth {
  /** Tháng, `yyyy-MM`. */
  month: string;
  /** Doanh nghiệp mới tạo. */
  newCount: number;
  /** Doanh nghiệp hết hạn. */
  expiredCount: number;
  /** Doanh nghiệp chấm dứt. */
  terminatedCount: number;
  /** Kỳ hợp đồng gia hạn (không phải kỳ đầu của doanh nghiệp). */
  renewedCount: number;
  /** Doanh nghiệp đang hoạt động cuối tháng. */
  activeAtEnd: number;
}

/** Báo cáo tăng trưởng doanh nghiệp. */
export interface GrowthReport {
  /** Tổng của cả khoảng. */
  summary: {
    /** Doanh nghiệp mới. */
    newCount: number;
    /** Doanh nghiệp hết hạn. */
    expiredCount: number;
    /** Doanh nghiệp chấm dứt. */
    terminatedCount: number;
    /** Kỳ gia hạn. */
    renewedCount: number;
    /** Kỳ hợp đồng tới hạn trong khoảng — mẫu số của tỷ lệ giữ chân. */
    dueCount: number;
    /** Tỷ lệ giữ chân, phần trăm một chữ số thập phân; `null` khi không có kỳ nào tới hạn. */
    retentionRate: number | null;
  };
  /** Từng tháng của khoảng. */
  byMonth: GrowthMonth[];
  /** Số tháng trong khoảng có doanh nghiệp hoạt động — dưới 2 thì chưa đủ dữ liệu để dựng biểu đồ. */
  activeMonths: number;
  /** Mọi gói cho ô lọc theo gói. Tài liệu API chưa có (EP-10-04). */
  packages: PackageOption[];
}
