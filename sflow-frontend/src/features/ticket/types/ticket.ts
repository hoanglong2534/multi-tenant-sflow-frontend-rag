/**
 * Kiểu dữ liệu đơn từ — dùng chung cho trang chọn mẫu đơn, soạn đơn, danh sách đơn, chi tiết đơn và lớp gọi API.
 * Giá trị các trường của đơn là bản đồ theo mã trường do doanh nghiệp tự đặt, nên giao diện không viết cứng tên trường nào.
 */
import type { Page, PageQuery } from '@/lib/api/pagination';
import type {
  ApprovalAction,
  AssignmentRuleType,
  FormArchiveReason,
  FormCategoryIcon,
  Priority,
  ProcessingDurationBucket,
  StepCreatedFrom,
  StepType,
  TicketAction,
  TicketStatus,
  TicketStepStatus,
} from '@/types/enums';
import type { FormFieldDefinition } from '@/types/form';

/**
 * Giá trị một trường của đơn: chữ (chữ, chữ dài, chọn, ngày `yyyy-MM-dd`) · số · có/không (hộp kiểm một ô) · danh sách lựa
 * chọn (hộp kiểm nhiều ô) · `null` khi bỏ trống. Trường tệp không đi trong giá trị — tệp tải lên riêng.
 */
export type TicketValue = string | number | boolean | string[] | null;

/** Giá trị các trường của đơn theo mã trường. */
export type TicketValues = Record<string, TicketValue>;

/** Một người xuất hiện trên đơn (người gửi, người giữ bước…). */
export interface TicketPerson {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
  /** Địa chỉ ảnh đại diện; `null` khi chưa có. */
  avatarUrl: string | null;
}

/** Lĩnh vực rút gọn của mẫu đơn. */
export interface TicketCategory {
  /** Khoá lĩnh vực. */
  id: number;
  /** Tên lĩnh vực. */
  categoryName: string;
  /** Biểu tượng; `null` = biểu tượng thư mục mặc định. */
  icon: FormCategoryIcon | null;
}

/** Một mẫu đơn người dùng gửi được, ở trang chọn mẫu đơn. */
export interface CatalogForm {
  /** Khoá phiên bản đang dùng — đơn tạo ra trỏ đúng bản này. */
  id: number;
  /** Mã mẫu đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Mô tả ngắn; `null` khi bỏ trống. */
  description: string | null;
  /**
   * Số trường, thời gian điền ước tính (phút) và số đơn người này đã tạo theo mẫu — tài liệu API chưa có ba trường này,
   * giao diện cần để hiện trên thẻ và sắp "dùng nhiều nhất lên trước" (EP-08-01).
   */
  fieldCount: number;
  /** Thời gian điền ước tính, phút, từ 1. */
  estimatedMinutes: number;
  /** Số đơn người đang xem đã tạo theo mẫu đơn này. */
  myTicketCount: number;
}

/** Một nhóm lĩnh vực ở trang chọn mẫu đơn. */
export interface CatalogGroup {
  /** Lĩnh vực; `null` = mẫu đơn chưa phân loại. */
  category: TicketCategory | null;
  /** Mẫu đơn của lĩnh vực, đã sắp dùng nhiều nhất lên trước rồi theo tên. */
  forms: CatalogForm[];
}

/** Hạn mức số đơn trong tháng của gói. */
export interface TicketQuota {
  /** Tên gói dịch vụ. */
  packageName: string;
  /** Số đơn tối đa mỗi tháng; `null` = không giới hạn. */
  limit: number | null;
  /** Số đơn doanh nghiệp đã gửi trong tháng. */
  used: number;
  /** Tháng đang tính, `yyyy-MM`. */
  month: string;
}

/**
 * Danh mục mẫu đơn gửi được kèm hạn mức số đơn tháng — tài liệu API chưa trả hạn mức ở điểm cuối này, giao diện cần để
 * khoá nút Tạo đơn ngay khi mở trang (EP-08-01).
 */
export interface FormCatalog {
  /** Các nhóm lĩnh vực có ít nhất một mẫu đơn. */
  groups: CatalogGroup[];
  /** Hạn mức số đơn tháng. Không có khi máy chủ chưa trả khối này. */
  quota?: TicketQuota;
}

/** Bộ lọc danh mục mẫu đơn. */
export interface CatalogQuery {
  /** Từ khoá trên tên và mô tả. */
  q?: string;
  /** Lĩnh vực. */
  categoryId?: number;
}

/** Cấu trúc một phiên bản mẫu đơn để soạn đơn: chỉ trường và ràng buộc. */
export interface ComposeForm {
  /** Khoá phiên bản. */
  id: number;
  /** Mã mẫu đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Số phiên bản. */
  version: number;
  /** Các trường theo thứ tự hiển thị. */
  fields: FormFieldDefinition[];
  /**
   * Người đang soạn (họ tên, đơn vị, chức danh) cho khối "Người gửi" — tài liệu API chưa có trường này ở điểm cuối cấu trúc
   * mẫu đơn, giao diện tự thêm để khỏi gọi thêm danh mục tổ chức (EP-08-02).
   */
  requester: TicketCreator;
}

/** Dữ liệu lưu nháp đơn mới. */
export interface TicketCreateInput {
  /** Phiên bản mẫu đơn. */
  formId: number;
  /** Độ ưu tiên. */
  priority: Priority;
  /** Giá trị các trường — lưu nháp không kiểm ràng buộc đầy đủ. */
  values: TicketValues;
}

/** Dữ liệu lưu lại một đơn nháp (ghi lại toàn bộ giá trị). */
export interface TicketUpdateInput {
  /** Số phiên bản dòng đọc lúc mở — lệch thì máy chủ từ chối vì người khác vừa ghi. */
  version: number;
  /** Độ ưu tiên. */
  priority: Priority;
  /** Giá trị các trường. */
  values: TicketValues;
}

/** Dữ liệu gửi đơn — gửi kèm giá trị để kiểm và lưu trong cùng một lần. */
export interface TicketSubmitInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Giá trị các trường. */
  values: TicketValues;
}

/** Dữ liệu xem trước đường đi của đơn. */
export interface PathPreviewInput {
  /** Phiên bản mẫu đơn. */
  formId: number;
  /** Giá trị đang nhập. */
  values: TicketValues;
  /** Đơn đang hiệu chỉnh; `null` khi soạn đơn mới. */
  ticketId: number | null;
}

/** Một bước của đường đi xem trước. */
export interface PathPreviewStep {
  /** Thứ tự bước trong quy trình. */
  stepOrder: number;
  /** Tên bước. */
  stepName: string;
  /** `true` khi bước áp dụng với dữ liệu đang nhập. */
  applies: boolean;
  /** Tên người sẽ nhận khi chỉ có đúng một người; `null` khi chưa biết. */
  expectedAssignee: string | null;
  /**
   * Khi xem trước lúc hiệu chỉnh: bước sẽ được thêm (`ADDED`) hoặc bị bỏ (`REMOVED`) so với đường đi hiện tại; `null` khi
   * không đổi hoặc khi soạn đơn mới. Tài liệu API chưa có trường này — giao diện cần để nêu bước thêm, bước bỏ (EP-08-06).
   */
  change: 'ADDED' | 'REMOVED' | null;
}

/** Đường đi xem trước của đơn. */
export interface PathPreview {
  /** Mọi bước của quy trình, kể cả bước không áp dụng. */
  steps: PathPreviewStep[];
  /** Số bước áp dụng. */
  stepCount: number;
  /** `true` khi đơn sẽ có nhiều hơn 7 bước. */
  exceedsLimit: boolean;
}

/** Phạm vi của một danh sách đơn: tôi gửi · chờ tôi xử lý · liên quan tới tôi · của đơn vị tôi phụ trách · toàn bộ. */
export type TicketScope = 'mine' | 'assigned' | 'related' | 'department' | 'all';

/** Mức gấp về hạn của đơn: đã quá hạn · còn dưới một phần tư thời hạn. */
export type TicketOverdue = 'OVERDUE' | 'NEAR';

/** Mẫu đơn rút gọn trên một dòng đơn. */
export interface TicketFormRef {
  /** Khoá phiên bản mẫu đơn đơn neo vào. */
  id: number;
  /** Tên mẫu đơn. */
  formName: string;
  /** Số phiên bản. */
  version: number;
}

/** Bước hiện tại rút gọn trên một dòng đơn. */
export interface TicketCurrentStep {
  /** Thứ tự bước, từ 1. */
  stepNo: number;
  /** Tổng số bước của đơn. */
  stepCount: number;
  /** Tên bước. */
  stepName: string;
  /**
   * Cách chọn người của bước — để dòng đơn chưa có người giữ nói rõ đang chờ hàng đợi chung hay chờ trưởng đơn vị giao việc;
   * `null` khi bước không qua cách chọn người. Tài liệu API chưa trả trường này — giao diện tự thêm (EP-08-08).
   */
  assignedByRule?: AssignmentRuleType | null;
}

/** Một dòng của danh sách đơn. */
export interface TicketRow {
  /** Khoá đơn. */
  id: number;
  /** Mã đơn; `null` khi còn nháp. */
  ticketCode: string | null;
  /** Mẫu đơn. */
  form: TicketFormRef;
  /** Người gửi. */
  creator: TicketPerson;
  /** Lúc gửi; `null` khi còn nháp. */
  submittedAt: string | null;
  /** Lần ghi gần nhất — mốc của đơn nháp. */
  updatedAt: string;
  /** Lúc kết thúc; `null` khi chưa kết thúc. */
  completedAt: string | null;
  /** Trạng thái. */
  status: TicketStatus;
  /** Bước đang xử lý; `null` khi chưa gửi hoặc đã kết thúc. */
  currentStep: TicketCurrentStep | null;
  /** Người đang giữ bước; `null` khi bước ở hàng đợi chung hoặc chờ giao tay. */
  assignee: TicketPerson | null;
  /** Hạn của bước đang xử lý; `null` khi không đặt hạn. */
  dueDate: string | null;
  /** Mức gấp về hạn; `null` khi còn thoải mái hoặc không có hạn. */
  overdue: TicketOverdue | null;
  /** Độ ưu tiên. */
  priority: Priority;
  /** Số lần hiệu chỉnh còn lại, 0 → 3. */
  revisionsLeft: number;
  /** Lý do của lần yêu cầu hiệu chỉnh gần nhất; `null` khi đơn không chờ hiệu chỉnh. */
  lastRevisionComment: string | null;
}

/** Bộ lọc của danh sách đơn. */
export interface TicketListQuery extends PageQuery {
  /** Trạng thái, chọn nhiều. */
  status?: TicketStatus[];
  /** Lĩnh vực, chọn nhiều. */
  categoryId?: number[];
  /** Mẫu đơn, chọn nhiều — mỗi mẫu đơn gom mọi phiên bản cùng mã. */
  formId?: number[];
  /** Gửi từ ngày, `yyyy-MM-dd`. */
  submittedFrom?: string;
  /** Gửi tới ngày, `yyyy-MM-dd`. */
  submittedTo?: string;
  /**
   * Đơn vị của người gửi, chọn nhiều, gồm đơn vị con — chỉ ở danh sách của đơn vị và toàn bộ. Tài liệu API nhận một đơn
   * vị; giao diện gửi lặp tham số để mở đúng bộ lọc của báo cáo đơn (EP-08-08).
   */
  departmentId?: number[];
  /** Chỉ đơn đã quá hạn. */
  overdueOnly?: boolean;
  /**
   * Chỉ đơn mà người này đã xử lý xong một bước — đích của tên người xử lý ở báo cáo thời gian xử lý. Đi kèm `handledFrom`,
   * `handledTo` (ngày hoàn tất bước). Tài liệu API chưa có — giao diện tự thêm, đang chờ duyệt (EP-08-08).
   */
  handledBy?: number;
  /** Bước do `handledBy` xử lý hoàn tất từ ngày, `yyyy-MM-dd`. */
  handledFrom?: string;
  /** Bước do `handledBy` xử lý hoàn tất tới ngày, `yyyy-MM-dd`. */
  handledTo?: string;
  /** Đơn kết thúc (duyệt xong, bị từ chối, bị huỷ) từ ngày, `yyyy-MM-dd` — tài liệu API chưa có (EP-08-08). */
  completedFrom?: string;
  /** Đơn kết thúc tới ngày, `yyyy-MM-dd`. */
  completedTo?: string;
  /** Chỉ đơn đã kết thúc có tổng thời gian xử lý nằm trong khoảng này — tài liệu API chưa có (EP-08-08). */
  duration?: ProcessingDurationBucket;
  /** Chỉ bước về tay mình do một uỷ quyền — đích của "số bước đã chuyển" ở trang Uỷ quyền; chỉ ở mục chờ tôi xử lý. */
  delegationId?: number;
  /**
   * Chỉ đơn có bước giao tay đang chờ chính người gọi giao việc (thay cho việc đang giữ); chỉ ở mục chờ tôi xử lý.
   * Tài liệu API chưa có tham số này — giao diện tự thêm, đang chờ duyệt (EP-08-10).
   */
  awaitingMyAssignment?: boolean;
}

/** Thông tin người gửi trên chi tiết đơn. */
export interface TicketCreator extends TicketPerson {
  /** Tên đơn vị; `null` khi chưa xếp. */
  departmentName: string | null;
  /** Tên chức danh; `null` khi chưa xếp. */
  positionName: string | null;
}

/** Mẫu đơn đúng phiên bản đơn neo vào, trên chi tiết đơn. */
export interface TicketDetailForm extends TicketFormRef {
  /** Mã mẫu đơn. */
  formCode: string;
  /**
   * Lý do phiên bản đã lưu trữ — `WITHDRAWN` thì đơn nháp không gửi được nữa; `null` khi phiên bản vẫn đang dùng. Tài liệu
   * API chưa trả trường này ở chi tiết đơn, giao diện cần để báo "loại đơn đã ngừng sử dụng" (EP-08-14).
   */
  archiveReason: FormArchiveReason | null;
}

/** Một bước của đơn trên chi tiết đơn. */
export interface TicketStepView {
  /** Khoá bước. */
  id: number;
  /** Thứ tự, từ 1. */
  stepNo: number;
  /** Tên bước — chép lúc gửi. */
  stepName: string;
  /** Loại bước. */
  stepType: StepType;
  /** Trạng thái. */
  status: TicketStepStatus;
  /** Người giữ bước; `null` khi chưa phân công hoặc ở hàng đợi chung. */
  assignee: TicketPerson | null;
  /** Người được thay mặt khi xử lý theo uỷ quyền — luôn hiện cả hai tên. */
  delegatedFrom: TicketPerson | null;
  /** Luật chọn đã dùng; `null` khi nhóm chỉ có một người. */
  assignedByRule: AssignmentRuleType | null;
  /** Nguồn sinh bước. */
  createdFrom: StepCreatedFrom;
  /** Lúc nhận; `null` khi chưa tới lượt. */
  startedAt: string | null;
  /** Lúc xong; `null` khi chưa xong. */
  completedAt: string | null;
  /** Hạn xử lý; `null` khi không đặt hạn. */
  dueDate: string | null;
}

/** Một tệp đính kèm của đơn. */
export interface TicketAttachment {
  /** Khoá tệp. */
  id: number;
  /** Tên tệp gốc. */
  fileName: string;
  /** Kích thước, byte. */
  fileSize: number;
  /** Mã trường tệp mà tệp thuộc về; `null` khi không gắn trường. */
  fieldKey: string | null;
  /** Người tải lên. */
  uploadedBy: TicketPerson | null;
  /** Lúc tải lên. */
  uploadedAt: string;
}

/** Đề nghị đang chờ của đơn. */
export interface TicketPendingRequests {
  /** Đề nghị huỷ đang chờ; `null` khi không có. */
  cancelRequest: { requesterName: string; createdAt: string } | null;
  /** `true` khi bước hiện tại có đề nghị chuyển việc đang chờ. */
  transferRequest: boolean;
}

/** Chi tiết một đơn. */
export interface TicketDetail {
  /** Khoá đơn. */
  id: number;
  /** Mã đơn; `null` khi còn nháp. */
  ticketCode: string | null;
  /** Trạng thái. */
  status: TicketStatus;
  /** Độ ưu tiên. */
  priority: Priority;
  /** Số phiên bản dòng — gửi kèm mọi thao tác để chặn ghi đè. */
  version: number;
  /** Số lần đã bị yêu cầu hiệu chỉnh. */
  revisionCount: number;
  /** Vòng nộp, từ 1. */
  submissionRound: number;
  /** Mẫu đơn đúng phiên bản đơn neo vào. */
  form: TicketDetailForm;
  /** Người gửi. */
  creator: TicketCreator;
  /** Lúc tạo. */
  createdAt: string;
  /** Lúc gửi; `null` khi còn nháp. */
  submittedAt: string | null;
  /** Lúc kết thúc; `null` khi chưa kết thúc. */
  completedAt: string | null;
  /** Các trường của đúng phiên bản mẫu đơn. */
  fields: FormFieldDefinition[];
  /** Giá trị các trường. */
  values: TicketValues;
  /**
   * Giá trị của vòng nộp trước, để đánh dấu ô đã đổi; `null` khi mới nộp một vòng. Tài liệu API chưa có trường này —
   * giao diện cần để rê chuột xem giá trị cũ (EP-08-14).
   */
  previousValues: TicketValues | null;
  /** Mọi bước, kể cả bước bỏ qua và đã chuyển tiếp. */
  steps: TicketStepView[];
  /** Khoá bước đang xử lý; `null` khi chưa gửi hoặc đã kết thúc. */
  currentStepId: number | null;
  /** Tệp đính kèm. */
  attachments: TicketAttachment[];
  /** Đề nghị đang chờ. */
  pendingRequests: TicketPendingRequests;
  /** Thao tác người xem làm được ngay lúc này. */
  allowedActions: TicketAction[];
}

/** Một dòng nhật ký xử lý trên dòng thời gian. */
export interface TimelineEntry {
  /** Khoá dòng. */
  id: number;
  /** Hành động. */
  action: ApprovalAction;
  /** Người thực hiện. */
  actor: TicketPerson | null;
  /** Người được thay mặt; `null` khi tự xử lý. */
  onBehalfOf: TicketPerson | null;
  /**
   * Người nhận việc của hành động chuyển tiếp, ghi đè, nhận việc, xin chuyển việc; `null` với hành động khác. Tài liệu
   * API chưa có trường này — giao diện cần để ghi "giao lại cho …" trên dòng thời gian (EP-08-15).
   */
  target: TicketPerson | null;
  /** Ý kiến, lý do; `null` khi bỏ trống. */
  comment: string | null;
  /** Thời điểm. */
  actionDate: string;
  /** Bước liên quan; `null` với hành động trên cả đơn. */
  ticketStepId: number | null;
  /** Tên bước liên quan; `null` với hành động trên cả đơn. */
  stepName: string | null;
  /** Vòng nộp. */
  submissionRound: number;
}

/** Dữ liệu thu hồi đơn. */
export interface RecallInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Lý do, tuỳ chọn, tối đa 500 ký tự. */
  reason: string | null;
}

/** Dữ liệu duyệt hoặc hoàn tất bước. */
export interface ApproveInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Ý kiến, tuỳ chọn, tối đa 2000 ký tự. */
  comment: string | null;
}

/** Dữ liệu của thao tác cần lý do bắt buộc: từ chối, yêu cầu hiệu chỉnh. */
export interface ReasonInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Lý do, 5–2000 ký tự. */
  reason: string;
}

/** Kiểu chuyển tiếp: trình cấp trên trong cây tổ chức · chuyển cho người khác đủ thẩm quyền. */
export type ForwardMode = 'ESCALATE' | 'ANY';

/** Dữ liệu chuyển tiếp hoặc trình cấp trên. */
export interface ForwardInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Kiểu chuyển. */
  mode: ForwardMode;
  /** Người nhận. */
  toUserId: number;
  /** Lý do, 5–2000 ký tự. */
  reason: string;
  /** Hạn của bước mới, giờ (1 → 8760); `null` = không đặt hạn. */
  slaHours: number | null;
}

/** Dữ liệu ghi đè người xử lý (hoặc giao tay bước chờ phân công). */
export interface ReassignInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Người nhận mới. */
  toUserId: number;
  /** Lý do, 5–2000 ký tự. */
  reason: string;
}

/** Dữ liệu xin chuyển việc được giao. */
export interface TransferRequestInput {
  /** Người đề xuất nhận; `null` = để trưởng đơn vị tự chọn. */
  proposedUserId: number | null;
  /** Lý do, 5–2000 ký tự. */
  reason: string;
}

/** Một người trong ô chọn người nhận việc, kèm đơn vị, chức danh và số việc đang tồn. */
export interface CandidatePerson extends TicketPerson {
  /** Tên đơn vị; `null` khi chưa xếp. */
  departmentName: string | null;
  /** Tên chức danh; `null` khi chưa xếp. */
  positionName: string | null;
  /** Số bước đang giữ mà chưa xong. */
  openStepCount: number;
}

/** Bộ lọc của hàng đợi việc chung. */
export interface QueueQuery extends PageQuery {
  /** Bộ phận phụ trách, chọn nhiều. */
  departmentId?: number[];
  /** Mẫu đơn, chọn nhiều. */
  formId?: number[];
  /** Chỉ việc sắp quá hạn (còn dưới một phần tư thời hạn) hoặc đã quá hạn. */
  nearDueOnly?: boolean;
}

/** Một việc chưa có người nhận trong hàng đợi chung. */
export interface QueueRow {
  /** Khoá đơn. */
  ticketId: number;
  /** Mã đơn. */
  ticketCode: string;
  /** Số phiên bản dòng của đơn — gửi kèm khi nhận việc. */
  version: number;
  /** Tên mẫu đơn. */
  formName: string;
  /** Người gửi. */
  creator: TicketPerson;
  /** Lúc gửi đơn. */
  submittedAt: string | null;
  /** Lúc bước vào hàng đợi. */
  enteredAt: string;
  /** Tên bước. */
  stepName: string;
  /** Bộ phận phụ trách bước; `null` khi bước không gắn bộ phận. */
  department: { id: number; name: string } | null;
  /** Một dòng tóm tắt nội dung — trường chữ đầu tiên của đơn; `null` khi không có. */
  summary: string | null;
  /** Hạn của bước; `null` khi không đặt hạn. */
  dueDate: string | null;
  /** Mức gấp về hạn. */
  overdue: TicketOverdue | null;
  /** Độ ưu tiên. */
  priority: Priority;
  /** Số người trong nhóm ứng viên — tính lại mỗi lần đọc. */
  candidateCount: number;
}

/** Lựa chọn của bộ lọc hàng đợi và cờ thuộc nhóm — đi trong `meta` của danh sách hàng đợi. */
export interface QueueFilters {
  /** Bộ phận mà người xem thuộc nhóm ứng viên. */
  departments: { id: number; name: string }[];
  /** Mẫu đơn đang có việc trong hàng đợi của người xem. */
  forms: { id: number; formName: string }[];
  /** `false` khi người xem không thuộc nhóm xử lý nào có dùng hàng đợi chung. */
  isQueueMember: boolean;
}

/**
 * Một trang hàng đợi kèm lựa chọn bộ lọc. Tài liệu API chưa trả lựa chọn bộ lọc và cờ thuộc nhóm — giao diện cần để chỉ
 * hiện bộ phận mình thuộc nhóm và phân biệt "hàng đợi trống" với "không thuộc nhóm nào" (EP-08-28).
 */
export interface QueuePage extends Page<QueueRow> {
  /** Lựa chọn bộ lọc và cờ thuộc nhóm. Không có khi máy chủ chưa trả khối này. */
  filters?: QueueFilters;
}

/** Dữ liệu gửi lại sau hiệu chỉnh. */
export interface ResubmitInput {
  /** Số phiên bản dòng. */
  version: number;
  /** Giá trị mới của các trường. */
  values: TicketValues;
}
