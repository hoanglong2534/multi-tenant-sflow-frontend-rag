/**
 * Kiểu dữ liệu của bảng điều khiển doanh nghiệp và hai báo cáo doanh nghiệp (đơn theo đơn vị, lĩnh vực, trạng thái · thời
 * gian xử lý), dùng chung cho trang, hook và lớp gọi API.
 */
import type { ProcessingDurationBucket, QuotaKey, TicketStatus } from '@/types/enums';

/** Mức hạn của một việc: đã quá hạn · sắp hạn · còn xa hoặc không đặt hạn. */
export type DeadlineLevel = 'OVERDUE' | 'NEAR' | null;

/** Một việc đang chờ người xem xử lý. */
export interface DashboardWorkItem {
  /** Khoá đơn. */
  ticketId: number;
  /** Mã đơn. */
  ticketCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Người gửi. */
  creatorName: string;
  /** Tên bước đang chờ. */
  stepName: string;
  /** Hạn xử lý bước, chuỗi ISO 8601; `null` khi bước không đặt hạn. */
  dueDate: string | null;
  /** Mức hạn. */
  deadline: DeadlineLevel;
}

/** Một đơn người xem đã gửi. */
export interface DashboardMyTicket {
  /** Khoá đơn. */
  ticketId: number;
  /** Mã đơn. */
  ticketCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Trạng thái đơn. */
  status: TicketStatus;
  /** Tên bước đang xử lý; `null` khi đơn không ở bước nào. */
  stepName: string | null;
  /** Lúc gửi, chuỗi ISO 8601. */
  submittedAt: string;
  /** Số lần hiệu chỉnh còn lại, 0 → 3. */
  revisionsLeft: number;
}

/** Một đơn quá hạn trong đơn vị người xem phụ trách. */
export interface DashboardOverdueTicket {
  /** Khoá đơn. */
  ticketId: number;
  /** Mã đơn. */
  ticketCode: string;
  /** Người đang giữ bước; `null` khi bước chưa giao ai. */
  assigneeName: string | null;
  /** Hạn bước đã quá, chuỗi ISO 8601. */
  dueDate: string;
}

/** Một đề nghị đang chờ người xem quyết định. */
export interface DashboardRequest {
  /** `TRANSFER` = xin chuyển việc · `CANCEL` = đề nghị huỷ đơn. */
  kind: 'TRANSFER' | 'CANCEL';
  /** Khoá đề nghị. */
  id: number;
  /** Khoá đơn. */
  ticketId: number;
  /** Mã đơn. */
  ticketCode: string;
  /** Người đề nghị. */
  requesterName: string;
  /** Lúc đề nghị, chuỗi ISO 8601. */
  createdAt: string;
}

/** Một đơn vị người xem làm trưởng. */
export interface ManagedDepartment {
  /** Khoá đơn vị. */
  id: number;
  /** Tên đơn vị. */
  name: string;
  /** Số nhân viên (cả đơn vị con). */
  memberCount: number;
}

/** Số đang dùng trên hạn mức. */
export interface UsedOfLimit {
  /** Đang dùng. */
  used: number;
  /** Hạn mức; `null` = không giới hạn. */
  limit: number | null;
}

/** Một việc thiết lập ban đầu của doanh nghiệp, kèm đã làm hay chưa. */
export interface SetupTask {
  /** Việc: khai cấp tổ chức · dựng cây đơn vị · khai chức danh · tạo mẫu đơn · tạo quy trình · thêm nhân viên. */
  key: 'levels' | 'departments' | 'positions' | 'forms' | 'workflows' | 'users';
  /** `true` khi đã làm. */
  done: boolean;
}

/**
 * Bảng điều khiển doanh nghiệp — mỗi khối chỉ có khi người xem có quyền tương ứng; khối không đủ quyền không có trong phản
 * hồi (không trả rỗng).
 */
export interface TenantDashboard {
  /** Việc chờ tôi xử lý — luôn có. */
  mine: {
    /** Số việc đang chờ. */
    pendingCount: number;
    /** Số việc đã quá hạn trong đó. */
    overdueCount: number;
    /** 5 việc, quá hạn trước rồi gần hạn nhất. */
    items: DashboardWorkItem[];
  };
  /** Đơn tôi gửi — khi có quyền xem đơn của mình. */
  myTickets?: {
    /** Số đơn đang chạy. */
    runningCount: number;
    /** Số đơn chờ tôi hiệu chỉnh. */
    revisionCount: number;
    /** Tổng số đơn đã gửi (không tính nháp) — 0 thì là người mới. */
    submittedTotal: number;
    /** 5 đơn gửi gần nhất. */
    items: DashboardMyTicket[];
  };
  /** Đơn vị tôi phụ trách — khi có quyền xem đơn đơn vị và đang làm trưởng ít nhất một đơn vị. */
  department?: {
    /** Các đơn vị tôi làm trưởng — nhiều hơn một thì đổi được đơn vị đang xem. */
    departments: ManagedDepartment[];
    /** Đơn vị đang xem. */
    selectedId: number;
    /** Đơn đang chạy (chờ xử lý, chờ hiệu chỉnh) của đơn vị đang xem, gồm đơn vị con. */
    runningCount: number;
    /** Đơn quá hạn. */
    overdueCount: number;
    /** Đơn kết thúc trong tháng này. */
    completedThisMonth: number;
    /** 5 đơn quá hạn lâu nhất. */
    overdueTickets: DashboardOverdueTicket[];
  };
  /**
   * Đề nghị chờ tôi quyết định — khi có quyền quyết đề nghị chuyển việc hoặc đề nghị huỷ. Tài liệu API đặt trong khối đơn
   * vị; giao diện tách riêng vì người giữ bước (không phải trưởng) cũng quyết đề nghị huỷ (EP-10-06).
   */
  requests?: {
    /** Tổng số đề nghị đang chờ. */
    total: number;
    /** 5 đề nghị cũ nhất. */
    items: DashboardRequest[];
  };
  /** Toàn doanh nghiệp — khi có quyền xem mọi đơn; mỗi thẻ thêm điều kiện quyền riêng, tài liệu API chưa nói (EP-10-06). */
  tenant?: {
    /** Nhân viên trên hạn mức — quyền xem người dùng. */
    users?: UsedOfLimit;
    /** Số đơn vị — quyền xem tổ chức. */
    departmentCount?: number;
    /** Đơn tháng này trên hạn mức — quyền xem mọi đơn. */
    ticketsThisMonth?: UsedOfLimit;
    /** Mẫu đơn đang dùng — quyền xem mẫu đơn. */
    publishedForms?: number;
  };
  /** Cảnh báo cấu hình — chỉ người giữ vai trò quản trị doanh nghiệp. */
  configWarnings?: {
    /** Đơn không giải được người xử lý, đã chuyển về quản trị. */
    unresolvedTickets: { ticketId: number; ticketCode: string; stepName: string }[];
    /** Quy trình còn bước có thể ra nhiều người mà chưa chọn luật chọn. */
    workflowsMissingRule: { workflowId: number; workflowName: string }[];
    /** Hạn mức đã vượt. */
    quotaExceeded: { key: QuotaKey; used: number; limit: number }[];
    /** Việc thiết lập ban đầu — giao diện chỉ hiện khi còn việc chưa làm. Tài liệu API chưa có (EP-10-06). */
    setup: SetupTask[];
  };
  /** `true` khi người xem mở được hai trang báo cáo doanh nghiệp. */
  reportLinks?: boolean;
}

/** Bộ lọc báo cáo đơn. */
export interface TicketReportQuery {
  /** Gửi từ ngày, `yyyy-MM-dd`. */
  from: string;
  /** Gửi tới ngày, `yyyy-MM-dd`. */
  to: string;
  /** Đơn vị của người gửi, gồm đơn vị con, chỉ trong phạm vi được xem. */
  departmentId?: number[];
  /** Lĩnh vực. */
  categoryId?: number[];
  /** Mã mẫu đơn — gom mọi phiên bản cùng mã. Tài liệu API nhận một mã; giao diện gửi lặp (EP-10-07). */
  formCode?: string[];
  /** Trạng thái đơn. */
  status?: TicketStatus[];
}

/** Một thanh của biểu đồ theo đơn vị hoặc lĩnh vực. */
export interface ReportGroupCount {
  /** Khoá đơn vị hoặc lĩnh vực; `null` = chưa xếp đơn vị / chưa phân loại. */
  id: number | null;
  /** Tên đơn vị hoặc lĩnh vực. */
  name: string;
  /** Số đơn. */
  count: number;
}

/** Một dòng bảng chi tiết theo mẫu đơn (gom mọi phiên bản cùng mã). */
export interface TicketReportFormRow {
  /** Mã mẫu đơn. */
  formCode: string;
  /** Tên mẫu đơn (phiên bản mới nhất). */
  formName: string;
  /** Khoá phiên bản mới nhất — để mở danh sách đơn lọc đúng mẫu đơn này. */
  formId: number;
  /** Tên lĩnh vực; `null` khi chưa phân loại. */
  categoryName: string | null;
  /** Tổng số đơn. */
  total: number;
  /** Đã duyệt. */
  approved: number;
  /** Đang chạy (chờ xử lý, chờ hiệu chỉnh). */
  running: number;
  /** Bị từ chối. */
  rejected: number;
  /** Tỷ lệ từ chối = bị từ chối ÷ (đã duyệt + bị từ chối), phần trăm; `null` khi mẫu số bằng 0. */
  rejectRate: number | null;
  /** Thời gian xử lý trung bình của đơn đã kết thúc, giờ; `null` khi chưa đơn nào kết thúc. */
  avgHours: number | null;
}

/** Lựa chọn của các ô lọc lĩnh vực, mẫu đơn — trong phạm vi người xem. Tài liệu API chưa có (EP-10-07). */
export interface TicketReportOptions {
  /** Lĩnh vực. */
  categories: { id: number; name: string }[];
  /** Mẫu đơn, mỗi mã một dòng; `formId` là phiên bản mới nhất — để mở danh sách đơn lọc đúng mẫu đơn. */
  forms: { formCode: string; formName: string; formId: number; categoryId: number | null }[];
}

/** Báo cáo đơn theo đơn vị, lĩnh vực, trạng thái. */
export interface TicketReport {
  /** Phạm vi số liệu: toàn doanh nghiệp, hay các đơn vị người xem làm trưởng. */
  scope: 'ALL' | 'DEPARTMENT';
  /** Tổng số đơn (không tính nháp). */
  total: number;
  /** Số đơn theo từng trạng thái (không có nháp). */
  byStatus: Record<Exclude<TicketStatus, 'DRAFT'>, number>;
  /** Theo đơn vị của người gửi, nhiều nhất trước. */
  byDepartment: ReportGroupCount[];
  /** Theo lĩnh vực, nhiều nhất trước. */
  byCategory: ReportGroupCount[];
  /** Theo mẫu đơn, tổng nhiều nhất trước. */
  byForm: TicketReportFormRow[];
  /** Lựa chọn của ô lọc. */
  options: TicketReportOptions;
}

/** Bộ lọc báo cáo thời gian xử lý. */
export interface ProcessingReportQuery {
  /** Kết thúc từ ngày, `yyyy-MM-dd`. */
  from: string;
  /** Kết thúc tới ngày, `yyyy-MM-dd`. */
  to: string;
  /** Đơn vị của người gửi, gồm đơn vị con. Tài liệu API nhận một đơn vị; giao diện gửi lặp (EP-10-09). */
  departmentId?: number[];
  /** Mã mẫu đơn. Tài liệu API nhận một mã; giao diện gửi lặp (EP-10-09). */
  formCode?: string[];
}

/** Một dòng bảng theo người xử lý. */
export interface AssigneeRow {
  /** Khoá người xử lý. */
  userId: number;
  /** Họ tên. */
  fullName: string;
  /** Đơn vị; `null` khi chưa xếp. */
  departmentName: string | null;
  /** Số bước đã xử lý xong trong khoảng. */
  stepCount: number;
  /** Thời gian giữ bước trung bình, giờ. */
  avgHoldHours: number;
  /** Số bước xong sau hạn. */
  overdueCount: number;
  /** Tỷ lệ quá hạn, phần trăm một chữ số thập phân. */
  overdueRate: number;
  /** Tên những người được thay mặt khi xử lý theo uỷ quyền; rỗng khi không có. */
  onBehalfOf: string[];
}

/** Báo cáo thời gian xử lý. */
export interface ProcessingReport {
  /** Ba số tổng hợp. */
  summary: {
    /** Thời gian xử lý trung bình toàn đơn, giờ; `null` khi chưa đơn nào kết thúc. */
    avgTicketHours: number | null;
    /** Số đơn đã kết thúc trong khoảng. */
    completedCount: number;
    /** Tỷ lệ từ chối trên đơn đã kết thúc, phần trăm; `null` khi chưa có đơn nào. */
    rejectRate: number | null;
    /** Tỷ lệ đơn từng bị yêu cầu hiệu chỉnh, phần trăm; `null` khi chưa có đơn nào. */
    revisionRate: number | null;
  };
  /** Theo người xử lý. */
  byAssignee: AssigneeRow[];
  /** Phân bố thời gian xử lý toàn đơn, đủ bốn khoảng theo thứ tự. */
  distribution: { bucket: ProcessingDurationBucket; count: number }[];
  /** Lựa chọn ô lọc mẫu đơn. Tài liệu API chưa có (EP-10-09). */
  options: Pick<TicketReportOptions, 'forms'>;
}
