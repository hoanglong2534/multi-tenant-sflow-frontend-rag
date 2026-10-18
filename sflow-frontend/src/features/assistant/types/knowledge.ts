/**
 * Kiểu dữ liệu kho tri thức của doanh nghiệp: tài liệu, phạm vi được đọc, tiến trình đánh chỉ mục, lịch sử các lần thử,
 * các đoạn đã chia, cùng tham số gọi API. Dùng chung cho các trang kho tri thức, lớp gọi API và bộ mock.
 */
import type { PageQuery, Page } from '@/lib/api/pagination';
import type { MessageParams } from '@/types/common';
import type { DocScopeType, DocStatus, KnowledgeFailureReason, KnowledgeFileType, KnowledgeStage } from '@/types/enums';

/** Một đối tượng gọn: khoá và tên. */
export interface NamedRef {
  /** Khoá. */
  id: number;
  /** Tên hiển thị. */
  name: string;
}

/** Phạm vi được đọc một tài liệu. */
export interface KnowledgeScope {
  /** Loại phạm vi. */
  scopeType: DocScopeType;
  /** Đơn vị được đọc (gồm cả đơn vị con) khi phạm vi theo đơn vị; `null` với loại khác. */
  department: NamedRef | null;
  /** Vai trò được đọc khi phạm vi theo vai trò; `null` với loại khác. */
  role: NamedRef | null;
}

/** Phạm vi gửi lên khi tải hoặc sửa tài liệu. */
export interface KnowledgeScopeInput {
  /** Loại phạm vi. */
  scopeType: DocScopeType;
  /** Khoá đơn vị — bắt buộc khi phạm vi theo đơn vị. */
  scopeDeptId: number | null;
  /** Khoá vai trò — bắt buộc khi phạm vi theo vai trò. */
  scopeRoleId: number | null;
}

/** Lý do tài liệu xử lý lỗi kèm tham số điền vào câu báo tương ứng. */
export interface KnowledgeFailure {
  /** Loại lỗi — quyết câu báo và nút gỡ được hiện. */
  reason: KnowledgeFailureReason;
  /** Tham số điền vào câu báo, ví dụ tên tài liệu, số đoạn hiện có. */
  params: MessageParams;
}

/** Tiến trình đánh chỉ mục ngay lúc này. */
export interface KnowledgeProgress {
  /** Giai đoạn đang chạy, hoặc giai đoạn đã dừng khi đang chờ thử lại hay đã lỗi; `null` khi chưa bắt đầu hoặc đã xong. */
  stage: KnowledgeStage | null;
  /** Lần thử hiện tại, đếm từ 1; 0 khi chưa chạy lần nào. */
  attempt: number;
  /** Số lần thử tối đa (3). */
  maxAttempts: number;
  /** Mốc tự thử lại kế tiếp, chuỗi ISO 8601; `null` khi không đang chờ thử lại. */
  nextRetryAt: string | null;
}

/** Bản tệp mới đang được xử lý để thay bản đang dùng — bản cũ vẫn phục vụ câu trả lời tới khi bản mới dùng được. */
export interface KnowledgeReplacement {
  /** Tên tệp mới. */
  fileName: string;
  /** Loại tệp mới. */
  fileType: KnowledgeFileType;
  /** Dung lượng tệp mới, byte. */
  fileSize: number;
  /** Trạng thái xử lý của bản mới. */
  status: DocStatus;
  /** Tiến trình của bản mới. */
  progress: KnowledgeProgress;
  /** Lý do bản mới lỗi; `null` khi chưa lỗi. */
  failure: KnowledgeFailure | null;
  /** Lúc tải bản mới lên, chuỗi ISO 8601. */
  createdAt: string;
}

/** Một dòng của bảng kho tri thức. */
export interface KnowledgeRow {
  /** Khoá tài liệu. */
  id: number;
  /** Tên tài liệu — cũng là tên trợ lý ảo trích dẫn khi trả lời. */
  docName: string;
  /** Mô tả nội dung; `null` khi bỏ trống. */
  description: string | null;
  /** Tên tệp gốc. */
  fileName: string;
  /** Loại tệp. */
  fileType: KnowledgeFileType;
  /** Dung lượng tệp, byte. */
  fileSize: number;
  /** Phạm vi được đọc. */
  scope: KnowledgeScope;
  /** Trạng thái xử lý. */
  status: DocStatus;
  /** Tiến trình đánh chỉ mục. */
  progress: KnowledgeProgress;
  /** Số đoạn; `null` khi chưa đánh chỉ mục xong lần nào. */
  chunkCount: number | null;
  /** Số đoạn bị gắn cờ nghi chứa câu ra lệnh cho trợ lý. */
  flaggedChunkCount: number;
  /** Lý do lỗi; `null` khi không lỗi. */
  failure: KnowledgeFailure | null;
  /** Tên kho véc-tơ của doanh nghiệp, dạng `tenant_<mã>_docs`. */
  vectorCollection: string;
  /** Người nạp. */
  uploadedBy: NamedRef;
  /** Lúc tải lên, chuỗi ISO 8601. */
  createdAt: string;
  /** Lúc bắt đầu dùng được, chuỗi ISO 8601; `null` khi chưa dùng được. */
  indexedAt: string | null;
  /** Bản tệp mới đang xử lý để thay; `null` khi không thay tệp. */
  replacement: KnowledgeReplacement | null;
}

/** Kết quả của một lần thử đánh chỉ mục: đang chạy · chờ bắt đầu · xong · lỗi tạm sẽ thử lại · lỗi hẳn. */
export type KnowledgeRunResult = 'RUNNING' | 'WAITING' | 'SUCCESS' | 'RETRY' | 'FAILED';

/** Lý do một lần thử dừng giữa chừng. */
export type KnowledgeRunReason = 'SERVICE_BUSY' | KnowledgeFailureReason;

/** Một dòng lịch sử xử lý — một lần thử. */
export interface KnowledgeRun {
  /** Lần thử, đếm từ 1 (đặt lại về 1 khi bấm xử lý lại). */
  attempt: number;
  /** `true` khi lần thử này xử lý bản tệp mới đang thay. */
  forReplacement: boolean;
  /** Lúc bắt đầu, chuỗi ISO 8601 — nằm ở tương lai khi đang chờ thử lại. */
  startedAt: string;
  /** Lúc kết thúc, chuỗi ISO 8601; `null` khi chưa xong. */
  endedAt: string | null;
  /** Giai đoạn dừng lại; `null` khi chạy hết hoặc chưa bắt đầu. */
  stoppedStage: KnowledgeStage | null;
  /** Kết quả. */
  result: KnowledgeRunResult;
  /** Lý do dừng; `null` khi chưa dừng hoặc thành công. */
  reason: KnowledgeRunReason | null;
}

/** Chi tiết một tài liệu. */
export interface KnowledgeDetail extends KnowledgeRow {
  /** Số trang — chỉ với tệp PDF. */
  pageCount: number | null;
  /** Phiên bản chỉ mục đã dùng để đánh chỉ mục tài liệu; `null` khi chưa đánh chỉ mục xong. */
  indexVersion: string | null;
  /** Phiên bản chỉ mục hiện hành của hệ thống — khác `indexVersion` thì tài liệu cần đánh chỉ mục lại. */
  currentIndexVersion: string;
  /** Các lần thử, mới nhất trước. */
  runs: KnowledgeRun[];
}

/** Một đoạn của tài liệu sau khi chia. */
export interface KnowledgeChunk {
  /** Số thứ tự đoạn trong tài liệu, đếm từ 1. */
  seq: number;
  /** Vị trí trong tài liệu, ví dụ `Chương I › Điều 2`; `null` khi tài liệu không có đề mục. */
  position: string | null;
  /** Trang; `null` với loại tệp không có trang. */
  page: number | null;
  /** Toàn văn đoạn. */
  content: string;
  /** `true` khi đoạn bị gắn cờ nghi chứa câu ra lệnh cho trợ lý. */
  flagged: boolean;
}

/** Số liệu đầu trang kho tri thức. */
export interface KnowledgeSummary {
  /** Tổng số tài liệu. */
  total: number;
  /** Số tài liệu dùng được. */
  indexed: number;
  /** Số tài liệu chờ hoặc đang xử lý. */
  processing: number;
  /** Số tài liệu lỗi. */
  failed: number;
  /** Tên gói dịch vụ. */
  packageName: string;
  /** Số đoạn tri thức đang lưu. */
  chunkUsed: number;
  /** Trần số đoạn của gói; `null` = không giới hạn. */
  chunkLimit: number | null;
  /** Số lượt hỏi trợ lý trong tháng. */
  aiCallUsed: number;
  /** Hạn mức lượt hỏi trong tháng của gói; `null` = không giới hạn. */
  aiCallLimit: number | null;
  /** `true` khi doanh nghiệp dùng khoá riêng — lượt hỏi không tính vào hạn mức gói. */
  usesOwnKey: boolean;
  /** Dung lượng đã dùng của cả doanh nghiệp (tài liệu tri thức và tệp đính kèm đơn), MB. */
  storageUsedMb: number;
  /** Hạn mức dung lượng của gói, MB; `null` = không giới hạn. */
  storageLimitMb: number | null;
}

/** Một trang bảng kho tri thức kèm số liệu đầu trang. */
export interface KnowledgePage extends Page<KnowledgeRow> {
  /** Số liệu đầu trang — không theo bộ lọc. */
  summary: KnowledgeSummary;
}

/** Tham số tra bảng kho tri thức. */
export interface KnowledgeQuery extends PageQuery {
  /** Lọc trạng thái, chọn nhiều. */
  status?: DocStatus[];
  /** Lọc giai đoạn đang chạy, chọn nhiều. */
  stage?: KnowledgeStage[];
  /** Lọc phạm vi, chọn nhiều. */
  scopeType?: DocScopeType[];
  /** Lọc loại tệp, chọn nhiều. */
  fileType?: KnowledgeFileType[];
  /** Chỉ tài liệu có đoạn bị gắn cờ. */
  flaggedOnly?: boolean;
}

/** Tham số tra danh sách đoạn của một tài liệu. */
export interface KnowledgeChunkQuery extends PageQuery {
  /** Chỉ đoạn bị gắn cờ. */
  flaggedOnly?: boolean;
}

/** Thông tin gửi lên khi tải một tệp. */
export interface KnowledgeUploadMeta extends KnowledgeScopeInput {
  /** Tên tài liệu, 3–255 ký tự. */
  docName: string;
  /** Mô tả, tối đa 1000 ký tự; `null` khi bỏ trống. */
  description: string | null;
}

/** Thông tin sửa của một tài liệu. */
export interface KnowledgeInfoInput {
  /** Tên tài liệu, 3–255 ký tự. */
  docName: string;
  /** Mô tả, tối đa 1000 ký tự; `null` khi bỏ trống. */
  description: string | null;
}

/** Báo tiến trình tải một tệp lên, phần trăm 0–100. */
export type UploadProgressHandler = (percent: number) => void;
