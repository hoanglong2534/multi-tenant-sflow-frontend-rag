/**
 * Kiểu dữ liệu nguồn trích dẫn của trợ lý ảo và tài liệu liên quan tới loại đơn — dùng chung cho trang hỏi đáp, popup xem
 * nguồn và khối "Tài liệu liên quan" ở trang soạn đơn, chi tiết đơn.
 */
import type { DocScopeType, KnowledgeFileType } from '@/types/enums';

/** Một đoạn tài liệu được trích: đủ để hiện tên tài liệu, vị trí và đoạn trích mà không phải mở tài liệu. */
export interface KnowledgeExcerpt {
  /** Khoá tài liệu. */
  documentId: number;
  /** Tên tài liệu. */
  docName: string;
  /** Loại tệp — PDF mở được đúng trang. */
  fileType: KnowledgeFileType;
  /** Số thứ tự đoạn trong tài liệu, đếm từ 1. */
  chunkSeq: number;
  /**
   * Thế hệ tệp của tài liệu lúc trích — tài liệu đã thay tệp khác thì đoạn trích cũ không còn mở được bản gốc.
   * Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-11-17).
   */
  fileGeneration: number;
  /** Vị trí trong tài liệu, ví dụ "Chương II › Điều 5" hay "Trang tính 1 › Dòng 2–51"; `null` khi không xác định được. */
  position: string | null;
  /** Trang chứa đoạn — chỉ với PDF; `null` khi tài liệu không có trang. */
  page: number | null;
  /** Nội dung đoạn, tối đa 1.500 ký tự. */
  excerpt: string;
  /** Phần của đoạn được dùng để trả lời, để tô sáng; `null` khi không tô. */
  highlight: string | null;
}

/** Một nguồn của câu trả lời — đoạn trích chụp lại lúc trả lời, không đổi khi tài liệu được thay sau đó. */
export interface KnowledgeSource extends KnowledgeExcerpt {
  /** Số thứ tự nguồn, khớp dấu `[n]` trong câu trả lời, đếm từ 1. */
  index: number;
}

/**
 * Tình trạng hiện tại của tài liệu nguồn, kiểm lại mỗi lần mở popup nguồn: còn mở được không và phạm vi được đọc.
 * Tài liệu API chưa có điểm cuối này — giao diện tự đặt mã tạm, đang chờ duyệt (EP-11-23).
 */
export interface SourceAvailability {
  /** `false` khi tài liệu đã bị xoá, đã thay bản khác, chưa dùng được, hoặc người xem không còn quyền đọc. */
  available: boolean;
  /** Loại phạm vi được đọc; `null` khi không còn mở được (không để lộ gì về tài liệu). */
  scopeType: DocScopeType | null;
  /** Tên đơn vị hoặc vai trò được đọc; `null` với phạm vi toàn doanh nghiệp hoặc khi không còn mở được. */
  scopeName: string | null;
  /** Tên tệp gốc để tải về; `null` khi không còn mở được. */
  fileName: string | null;
}

/** Tham số tìm tài liệu liên quan: theo mẫu đơn đang soạn, hoặc theo đơn đang xem (thêm tên bước hiện tại). */
export type RelatedDocumentsTarget = { formId: number; ticketId?: never } | { ticketId: number; formId?: never };
