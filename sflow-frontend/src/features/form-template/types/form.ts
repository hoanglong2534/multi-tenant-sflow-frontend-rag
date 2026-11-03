/** Kiểu dữ liệu lĩnh vực, mẫu đơn, phiên bản, trường và kiểm xuất bản — dùng chung cho các trang mẫu đơn và lớp gọi API. */
import type { PageQuery, Page } from '@/lib/api/pagination';
import type { ConditionOperator, FormArchiveReason, FormCategoryIcon, FormStatus, FormType, WorkflowStatus } from '@/types/enums';
import type { FormFieldDefinition } from '@/types/form';

/** Tham chiếu gọn tới một người. */
export interface PersonRef {
  /** Khoá người dùng. */
  id: number;
  /** Họ tên. */
  name: string;
}

/** Một lĩnh vực mẫu đơn. */
export interface FormCategory {
  /** Khoá lĩnh vực. */
  id: number;
  /** Mã lĩnh vực, chữ hoa — không sửa sau khi lưu. */
  categoryCode: string;
  /** Tên lĩnh vực. */
  categoryName: string;
  /** Biểu tượng; `null` = biểu tượng thư mục mặc định. */
  icon: FormCategoryIcon | null;
  /** Thứ tự hiển thị, từ 1. */
  orderIndex: number;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Số mẫu đơn thuộc lĩnh vực (đếm theo mã mẫu đơn, mọi trạng thái). */
  formCount: number;
}

/** Dữ liệu gửi lên khi thêm hoặc sửa lĩnh vực. */
export interface FormCategoryInput {
  /** Mã 2–30 ký tự: chữ hoa, số, `_`, `-`; bị bỏ qua khi sửa. */
  categoryCode: string;
  /** Tên 2–100 ký tự. */
  categoryName: string;
  /** Biểu tượng; `null` = mặc định. */
  icon: FormCategoryIcon | null;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
}

/** Lĩnh vực rút gọn đi kèm một mẫu đơn. */
export interface CategoryRef {
  /** Khoá lĩnh vực. */
  id: number;
  /** Tên lĩnh vực. */
  categoryName: string;
  /** Biểu tượng; `null` = mặc định. */
  icon: FormCategoryIcon | null;
}

/** Quy trình rút gọn đi kèm một mẫu đơn. */
export interface WorkflowRef {
  /** Khoá quy trình. */
  id: number;
  /** Tên quy trình. */
  workflowName: string;
}

/** Một dòng của bảng mẫu đơn — mỗi mã mẫu đơn một dòng, là phiên bản mới nhất. */
export interface FormRow {
  /** Khoá phiên bản mới nhất. */
  id: number;
  /** Mã mẫu đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Mô tả ngắn; `null` khi bỏ trống. */
  description: string | null;
  /** Lĩnh vực; `null` = chưa phân loại. */
  category: CategoryRef | null;
  /** Loại mẫu đơn. */
  formType: FormType;
  /** Quy trình áp dụng; `null` = chưa gán. */
  workflow: WorkflowRef | null;
  /** Số phiên bản mới nhất. */
  version: number;
  /** Trạng thái phiên bản mới nhất. */
  status: FormStatus;
  /** Lý do lưu trữ khi `status = ARCHIVED`; `null` khi khác. */
  archiveReason: FormArchiveReason | null;
  /** Số phiên bản đang dùng; `null` khi mã chưa có bản đang dùng. */
  publishedVersion: number | null;
  /**
   * Khoá bản đang dùng — nút Thu hồi cần khoá này khi dòng đang là bản nháp phiên bản mới; `null` khi chưa có bản đang dùng.
   * Tài liệu API chưa có trường này — giao diện tự thêm (EP-06-06).
   */
  publishedId: number | null;
  /** `true` khi mã đang có bản nháp (phiên bản mới đang soạn). */
  hasDraft: boolean;
  /** Số trường của phiên bản mới nhất. Tài liệu API chưa có trường này — giao diện tự thêm (EP-06-06). */
  fieldCount: number;
  /** Số đơn đã tạo, cộng mọi phiên bản của mã. */
  ticketCount: number;
  /**
   * Số đơn đang chạy (chờ xử lý, chờ hiệu chỉnh) của mọi phiên bản — hiện ở hộp thu hồi mẫu đơn. Tài liệu API chưa có
   * trường này — giao diện tự thêm (EP-06-06).
   */
  runningTicketCount: number;
  /** Người tạo phiên bản; `null` khi tài khoản đã bị ẩn danh. */
  createdBy: PersonRef | null;
  /** Thời điểm tạo phiên bản, chuỗi ISO 8601. */
  createdAt: string;
}

/** Tham số bảng mẫu đơn. */
export interface FormQuery extends PageQuery {
  /** Chỉ các lĩnh vực này; `0` = chưa phân loại. */
  categoryId?: number[];
  /** Chỉ các trạng thái này; bỏ trống thì máy chủ lấy nháp và đang dùng. */
  status?: FormStatus[];
  /** Chỉ một loại mẫu đơn. */
  formType?: FormType;
  /** Chỉ mẫu đơn gán quy trình này. */
  workflowId?: number;
}

/** Số mẫu đơn đang dùng so với hạn mức của gói. */
export interface FormQuota {
  /** Tên gói đang áp dụng. */
  packageName: string;
  /** Hạn mức số mẫu đơn xuất bản; `null` = không giới hạn. */
  limit: number | null;
  /** Số mẫu đơn đang dùng. */
  published: number;
}

/**
 * Một trang bảng mẫu đơn kèm hạn mức.
 * Tài liệu API chưa trả hạn mức ở danh sách — giao diện tự thêm `meta.quota` để hiện "N/M đã xuất bản" (EP-06-06).
 */
export interface FormPage extends Page<FormRow> {
  /** Số mẫu đơn đang dùng trên hạn mức. Không có khi máy chủ chưa trả khối này. */
  quota?: FormQuota;
}

/** Quy trình đi kèm một phiên bản mẫu đơn, đủ cho câu tóm tắt và nút xem sơ đồ. */
export interface FormWorkflow extends WorkflowRef {
  /** Số bước. */
  stepCount: number;
  /** Trạng thái quy trình — chỉ quy trình đang dùng mới cho xuất bản mẫu đơn. */
  status: WorkflowStatus;
}

/**
 * Một phiên bản mẫu đơn kèm các trường đúng như lúc phiên bản đó được lưu.
 * Tài liệu API chưa có `latestVersionId`, `versionCount`, `publishedVersion`, `ticketCountOfCode`, số bước của quy trình —
 * giao diện tự thêm để hiện dải "đang được dùng" và chuyển sang bản mới nhất mà không gọi thêm (EP-06-07).
 */
export interface FormDetail {
  /** Khoá phiên bản. */
  id: number;
  /** Mã mẫu đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Mô tả ngắn; `null` khi bỏ trống. */
  description: string | null;
  /** Lĩnh vực; `null` = chưa phân loại. */
  category: CategoryRef | null;
  /** Loại mẫu đơn. */
  formType: FormType;
  /** Quy trình áp dụng; `null` = chưa gán. */
  workflow: FormWorkflow | null;
  /** Số phiên bản. */
  version: number;
  /** Trạng thái phiên bản. */
  status: FormStatus;
  /** Lý do lưu trữ; `null` khi chưa lưu trữ. */
  archiveReason: FormArchiveReason | null;
  /** Người tạo phiên bản; `null` khi tài khoản đã bị ẩn danh. */
  createdBy: PersonRef | null;
  /** Thời điểm tạo phiên bản, chuỗi ISO 8601. */
  createdAt: string;
  /** Các trường theo thứ tự hiển thị. */
  fields: FormFieldDefinition[];
  /** Khoá phiên bản mới nhất cùng mã — khác `id` khi đang xem bản cũ. */
  latestVersionId: number;
  /** Số phiên bản của mã. */
  versionCount: number;
  /** Số phiên bản đang dùng của mã; `null` khi mã chưa có bản đang dùng. */
  publishedVersion: number | null;
  /** Số đơn neo vào đúng phiên bản này. */
  ticketCount: number;
  /** Số đơn đã tạo, cộng mọi phiên bản của mã. */
  ticketCountOfCode: number;
}

/** Dữ liệu gửi lên khi tạo mẫu đơn hoặc sửa thông tin chung. */
export interface FormGeneralInput {
  /** Mã 2–30 ký tự: chữ hoa, số, `_`, `-`; bị bỏ qua khi sửa. */
  formCode: string;
  /** Tên 3–200 ký tự. */
  formName: string;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
  /** Lĩnh vực; `null` = chưa phân loại. */
  categoryId: number | null;
  /** Loại mẫu đơn. */
  formType: FormType;
  /** Quy trình áp dụng — chỉ quy trình đang dùng; `null` = chưa gán. */
  workflowId: number | null;
}

/** Một vế điều kiện quy trình, đủ để hiện dạng `so_ngay > 3`. */
export interface ConditionRef {
  /** Mã trường được so sánh. */
  fieldKey: string;
  /** Toán tử. */
  operator: ConditionOperator;
  /** Giá trị so sánh. */
  value: string;
}

/** Một điều kiện của quy trình không giải được vì mẫu đơn thiếu trường. */
export interface MissingCondition {
  /** Thứ tự bước chứa điều kiện. */
  stepOrder: number;
  /** Tên bước. */
  stepName: string;
  /** Mã trường mẫu đơn còn thiếu. */
  fieldKey: string;
  /** Điều kiện đầy đủ. Tài liệu API chỉ trả `fieldKey` — giao diện tự thêm để hiện cả vế điều kiện (EP-06-11). */
  condition: ConditionRef;
}

/** Kết quả đối chiếu điều kiện của một quy trình với trường của mẫu đơn. */
export interface WorkflowCheck {
  /** `true` khi mọi điều kiện đều tìm được trường. */
  resolvable: boolean;
  /** Các điều kiện không giải được. */
  missing: MissingCondition[];
}

/**
 * Kết quả lưu thông tin chung hoặc bố cục. Sửa bản đang dùng hay đã lưu trữ thì máy chủ sinh bản nháp phiên bản mới —
 * `redirectedFromId` cho biết bản vừa sửa, trang chuyển địa chỉ sang `id` mới.
 */
export interface FormSaveResult extends FormDetail {
  /** Khoá bản gốc khi máy chủ vừa sinh bản nháp mới; không có khi sửa thẳng bản nháp. */
  redirectedFromId?: number;
  /** Điều kiện không giải được khi gán quy trình — vẫn lưu, chỉ chặn ở bước xuất bản. */
  workflowWarnings?: MissingCondition[];
  /** Điều kiện quy trình trỏ tới trường vừa bị xoá — sẽ bị đánh dấu lỗi ở trang điều kiện. */
  brokenConditions?: FieldReference[];
}

/** Một điều kiện quy trình đang tham chiếu một trường mẫu đơn. */
export interface FieldReference {
  /** Khoá quy trình. */
  workflowId: number;
  /** Tên quy trình. */
  workflowName: string;
  /** Khoá bước chứa điều kiện. Tài liệu API chưa có — giao diện cần để mở đúng trang điều kiện của bước (EP-06-13). */
  stepId: number;
  /** Thứ tự bước. */
  stepOrder: number;
  /** Tên bước. */
  stepName: string;
  /** Vế điều kiện. */
  condition: ConditionRef;
}

/** Số thứ tự năm điều kiện xuất bản: có trường · đã gán quy trình · quy trình đang dùng · điều kiện giải được · còn hạn mức. */
export type PublishCheckNo = 1 | 2 | 3 | 4 | 5;

/** Một điều kiện xuất bản. */
export interface PublishCheck {
  /** Số thứ tự điều kiện. */
  no: PublishCheckNo;
  /** `true` khi đạt. */
  passed: boolean;
  /** Câu mô tả của máy chủ (tiếng Việt) — giao diện dựng câu theo ngôn ngữ từ `no` và các trường dưới. */
  message: string;
  /** Điều kiện không giải được — chỉ ở điều kiện 4. */
  missing?: MissingCondition[];
  /** Hạn mức — chỉ ở điều kiện 5. */
  quota?: FormQuota;
}

/** Dữ liệu gửi lên khi nhân bản mẫu đơn. */
export interface FormDuplicateInput {
  /** Mã của bản sao. */
  formCode: string;
  /** Tên của bản sao. */
  formName: string;
  /** Chép luôn quy trình đã gán. */
  copyWorkflow: boolean;
}

/** Một phiên bản trong lịch sử phiên bản. */
export interface FormVersion {
  /** Khoá phiên bản. */
  id: number;
  /** Số phiên bản. */
  version: number;
  /** Trạng thái. */
  status: FormStatus;
  /** Lý do lưu trữ; `null` khi chưa lưu trữ. */
  archiveReason: FormArchiveReason | null;
  /** Tên quy trình áp dụng; `null` khi chưa gán. */
  workflowName: string | null;
  /** Thời điểm tạo phiên bản, chuỗi ISO 8601. */
  createdAt: string;
  /** Người tạo. Tài liệu API chưa có — giao diện tự thêm (EP-06-18). */
  createdBy: PersonRef | null;
  /** Số trường. Tài liệu API chưa có — giao diện tự thêm (EP-06-18). */
  fieldCount: number;
  /** Số đơn neo vào phiên bản; không có khi người xem không được xem mọi đơn. */
  ticketCount?: number;
}
