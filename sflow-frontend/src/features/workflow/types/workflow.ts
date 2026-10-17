/** Kiểu dữ liệu quy trình, bước, điều kiện áp dụng bước và phân công — dùng chung cho các trang quy trình và lớp gọi API. */
import type { PageQuery } from '@/lib/api/pagination';
import type {
  ApproverType,
  AssignmentRuleType,
  ConditionOperator,
  FieldType,
  FormStatus,
  LogicOperator,
  StepType,
  WorkflowStatus,
} from '@/types/enums';

/** Số bước tối đa của một quy trình. */
export const MAX_STEPS = 7;
/** Số điều kiện tối đa của một bước. */
export const MAX_CONDITIONS = 10;

/** Tham chiếu gọn tới một đối tượng có tên (người, vai trò, bộ phận). */
export interface NamedRef {
  /** Khoá đối tượng. */
  id: number;
  /** Tên hiển thị — họ tên người, tên vai trò hoặc tên đơn vị. */
  name: string;
}

/** Một dòng của bảng quy trình. */
export interface WorkflowRow {
  /** Khoá quy trình. */
  id: number;
  /** Mã quy trình. */
  workflowCode: string;
  /** Tên quy trình. */
  workflowName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Trạng thái. */
  status: WorkflowStatus;
  /** Số bước hiện có. */
  stepCount: number;
  /** Số mẫu đơn đang gán quy trình này. */
  formCount: number;
  /** Người tạo; `null` khi tài khoản đã bị ẩn danh. */
  createdBy: NamedRef | null;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Tham số bảng quy trình. */
export interface WorkflowQuery extends PageQuery {
  /** Chỉ các trạng thái này; bỏ trống thì máy chủ lấy nháp và đang dùng. */
  status?: WorkflowStatus[];
}

/** Dữ liệu gửi lên khi tạo quy trình. */
export interface WorkflowCreateInput {
  /** Mã 2–30 ký tự: chữ hoa, số, `_`, `-`. */
  workflowCode: string;
  /** Tên 3–200 ký tự. */
  workflowName: string;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
}

/** Dữ liệu gửi lên khi sửa tên, mô tả quy trình. */
export interface WorkflowUpdateInput {
  /** Tên 3–200 ký tự. */
  workflowName: string;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
}

/** Dữ liệu gửi lên khi nhân bản quy trình. */
export interface WorkflowDuplicateInput {
  /** Mã của bản sao. */
  workflowCode: string;
  /** Tên của bản sao. */
  workflowName: string;
}

/** Một vế điều kiện áp dụng bước, theo thứ tự đánh giá trong mảng. */
export interface StepCondition {
  /** Mã trường của mẫu đơn. */
  fieldKey: string;
  /** Toán tử so sánh. */
  operator: ConditionOperator;
  /** Giá trị so sánh, dạng chuỗi; "thuộc danh sách" là các giá trị cách nhau bằng dấu phẩy. */
  value: string;
  /** Cách nối với vế liền trước; `null` ở vế đầu tiên. */
  logicOperator: LogicOperator | null;
}

/** Một bước của quy trình kèm đủ cấu hình phân công và điều kiện. */
export interface WorkflowStep {
  /** Khoá bước. */
  id: number;
  /** Thứ tự, 1 → 7. */
  stepOrder: number;
  /** Mã bước, duy nhất trong quy trình. */
  stepCode: string;
  /** Tên bước. */
  stepName: string;
  /** Loại bước. */
  stepType: StepType;
  /** Cách xác định nhóm người xử lý. */
  approverType: ApproverType;
  /** Ngưỡng bậc chức danh khi xác định theo cấp bậc; `null` với cách khác. */
  approverRankLevel: number | null;
  /** Người xử lý cố định; `null` khi không xác định theo một người cụ thể. */
  approverUser: NamedRef | null;
  /** Vai trò xử lý; `null` khi không xác định theo vai trò. */
  approverRole: NamedRef | null;
  /** Bộ phận phụ trách; `null` khi không xác định theo bộ phận. */
  handlingDepartment: NamedRef | null;
  /** Luật chọn khi nhóm có nhiều người; `null` = chưa chọn. */
  assignmentRuleType: AssignmentRuleType | null;
  /** Người nhận dự phòng; `null` = về quản trị doanh nghiệp. */
  fallbackUser: NamedRef | null;
  /** Thời hạn xử lý, giờ; `null` = không đặt hạn. */
  slaHours: number | null;
  /** Các vế điều kiện; rỗng = bước luôn áp dụng. */
  conditions: StepCondition[];
}

/**
 * Một quy trình kèm các bước theo thứ tự.
 * Tài liệu API chưa có `formCount`, `runningTicketCount` và tên người, vai trò, bộ phận trong bước — giao diện tự thêm để
 * hiện dải "đang được dùng" và tóm tắt người xử lý mà không gọi thêm (EP-07-02).
 */
export interface WorkflowDetail {
  /** Khoá quy trình. */
  id: number;
  /** Mã quy trình. */
  workflowCode: string;
  /** Tên quy trình. */
  workflowName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Trạng thái. */
  status: WorkflowStatus;
  /** Số mẫu đơn đang gán quy trình này. */
  formCount: number;
  /** Số đơn đang chạy trên quy trình này. */
  runningTicketCount: number;
  /** Các bước, sắp theo thứ tự. */
  steps: WorkflowStep[];
}

/** Dữ liệu gửi lên khi thêm hoặc sửa bước — thứ tự và luật chọn đổi ở lời gọi riêng. */
export interface StepInput {
  /** Tên bước 2–150 ký tự. */
  stepName: string;
  /** Mã bước 2–30 ký tự: chữ hoa, số, `_`; bị bỏ qua khi sửa. */
  stepCode: string;
  /** Loại bước. */
  stepType: StepType;
  /** Cách xác định nhóm người xử lý. */
  approverType: ApproverType;
  /** Ngưỡng bậc 1–99, bắt buộc khi theo cấp bậc. */
  approverRankLevel: number | null;
  /** Người xử lý, bắt buộc khi theo một người cụ thể. */
  approverUserId: number | null;
  /** Vai trò, bắt buộc khi theo vai trò. */
  approverRoleId: number | null;
  /** Bộ phận, bắt buộc khi theo bộ phận. */
  handlingDepartmentId: number | null;
  /** Người nhận dự phòng; `null` khi bỏ trống. */
  fallbackUserId: number | null;
  /** Thời hạn 1–8760 giờ; `null` = không đặt hạn. */
  slaHours: number | null;
}

/** Cấu hình người xử lý đang soạn, gửi lên để xem trước nhóm ứng viên. */
export interface CandidatePreviewInput {
  /** Cách xác định nhóm người xử lý. */
  approverType: ApproverType;
  /** Ngưỡng bậc khi theo cấp bậc. */
  approverRankLevel: number | null;
  /** Người cụ thể. */
  approverUserId: number | null;
  /** Vai trò. */
  approverRoleId: number | null;
  /** Bộ phận. */
  handlingDepartmentId: number | null;
  /** Người gửi giả định — cần cho cách "trưởng đơn vị của người gửi"; `null` khi chưa chọn. */
  sampleRequesterId: number | null;
}

/** Một người trong nhóm ứng viên xem trước. */
export interface CandidatePerson {
  /** Khoá người dùng. */
  userId: number;
  /** Họ tên. */
  fullName: string;
  /** Tên đơn vị; `null` khi chưa xếp đơn vị. */
  departmentName: string | null;
  /** Tên chức danh; `null` khi chưa xếp chức danh. */
  positionName: string | null;
}

/** Kết quả xem trước nhóm ứng viên. */
export interface CandidatePreview {
  /** Những người thoả cấu hình. */
  candidates: CandidatePerson[];
  /** `true` khi nhóm có nhiều hơn một người — luật chọn sẽ được dùng. */
  multiple: boolean;
  /** Người được thay vì người gốc đang uỷ quyền đi vắng. */
  delegationsApplied: { fromUserId: number; toUserId: number }[];
}

/** Một mục kiểm trước khi xuất bản. */
export interface ValidationCheck {
  /** Số thứ tự mục kiểm, 1 → 7. */
  no: number;
  /** Quy tắc nghiệp vụ được kiểm. */
  rule: string;
  /** `true` khi đạt. */
  passed: boolean;
  /** Bước không đạt (mục 3 → 6); bỏ trống với mục cả quy trình. */
  stepId?: number;
  /** Thứ tự của bước không đạt. */
  stepOrder?: number;
}

/** Kết quả kiểm một quy trình trước khi xuất bản. */
export interface WorkflowValidation {
  /** `true` khi đạt hết các mục. */
  valid: boolean;
  /** Các mục kiểm — mục không đạt ở nhiều bước thì có nhiều dòng cùng số. */
  checks: ValidationCheck[];
  /** Số liệu tóm tắt cho câu "đơn sẽ sinh từ … tới … bước". */
  summary: {
    /** Tổng số bước. */
    steps: number;
    /** Số bước có điều kiện. */
    conditionalSteps: number;
    /** Số bước ít nhất một đơn sinh ra — số bước luôn áp dụng. */
    minStepsPerTicket: number;
    /** Số bước nhiều nhất một đơn sinh ra — tổng số bước. */
    maxStepsPerTicket: number;
  };
}

/** Một mẫu đơn đang gán quy trình. */
export interface AssignedForm {
  /** Khoá phiên bản mẫu đơn. */
  formId: number;
  /** Mã mẫu đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Trạng thái phiên bản. */
  status: FormStatus;
  /** Số phiên bản. */
  version: number;
}

/** Một trường dùng được trong điều kiện — có mặt ở mọi mẫu đơn đang gán quy trình. */
export interface ConditionField {
  /** Mã trường. */
  fieldKey: string;
  /** Nhãn trường. */
  fieldLabel: string;
  /** Kiểu trường — quyết định ô nhập giá trị. */
  fieldType: FieldType;
  /** Các lựa chọn của trường chọn; rỗng với kiểu khác. */
  options: string[];
  /** Toán tử dùng được với kiểu trường này. */
  operators: ConditionOperator[];
}

/** Dữ liệu gửi lên khi thử điều kiện với giá trị mẫu. */
export interface ConditionEvaluateInput {
  /** Các vế điều kiện đang soạn. */
  conditions: StepCondition[];
  /** Giá trị thử theo mã trường. */
  values: Record<string, string>;
}

/** Kết quả một vế khi thử điều kiện. */
export interface ConditionTrace {
  /** Thứ tự vế, từ 1. */
  orderIndex: number;
  /** Mã trường. */
  fieldKey: string;
  /** Toán tử. */
  operator: ConditionOperator;
  /** Giá trị so sánh của vế. */
  value: string;
  /** Giá trị thử của trường; `null` khi bỏ trống. */
  actual: string | null;
  /** `true` khi vế này thoả. */
  result: boolean;
}

/** Kết quả thử điều kiện. */
export interface ConditionEvaluation {
  /** `true` = bước sẽ được thực hiện, `false` = bước bị bỏ qua. */
  applies: boolean;
  /** Kết quả từng vế. */
  trace: ConditionTrace[];
}
