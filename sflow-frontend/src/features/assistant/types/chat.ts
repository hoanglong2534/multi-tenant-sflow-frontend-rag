/**
 * Kiểu dữ liệu hỏi đáp với trợ lý ảo: phiên hỏi đáp, tin nhắn (câu hỏi, câu trả lời kèm nguồn), hạn mức lượt hỏi đầu trang
 * và tham số gọi API. Dùng chung cho trang hỏi đáp, trang lịch sử, lớp gọi API và bộ mock.
 */
import type { Page, PageQuery } from '@/lib/api/pagination';
import type { KnowledgeSource } from '@/lib/knowledge/sourceTypes';
import type { AnswerKind, AssistantFunction, LlmKeyMode, MessageRating, SenderType } from '@/types/enums';

/** Một phiên hỏi đáp của người đang đăng nhập. */
export interface ChatSessionRow {
  /** Khoá phiên. */
  id: number;
  /** Tiêu đề — sinh từ câu hỏi đầu tiên, sửa được; `null` khi phiên chưa có câu hỏi. */
  title: string | null;
  /** Lúc mở phiên, chuỗi ISO 8601. */
  createdAt: string;
  /** Lần cập nhật cuối, chuỗi ISO 8601. */
  updatedAt: string;
  /**
   * Câu hỏi đầu tiên, số câu hỏi, số câu trả lời bị đánh giá không hữu ích — cho trang lịch sử.
   * Tài liệu API chưa có ba trường này — giao diện tự thêm, đang chờ duyệt (EP-11-14).
   */
  firstQuestion: string | null;
  /** Số câu hỏi trong phiên. */
  questionCount: number;
  /** Số câu trả lời bị đánh giá không hữu ích. */
  notHelpfulCount: number;
}

/** Một mã đơn nhắc tới trong câu trả lời tra cứu đơn, kèm khoá đơn để mở trang chi tiết. */
export interface TicketRef {
  /** Mã đơn như hiện trong câu trả lời. */
  ticketCode: string;
  /** Khoá đơn. */
  ticketId: number;
}

/** Một tin nhắn trong phiên: câu hỏi của người dùng hoặc câu trả lời của trợ lý. */
export interface ChatMessage {
  /** Khoá tin nhắn. */
  id: number;
  /** Người gửi. */
  senderType: SenderType;
  /**
   * Nội dung. Câu trả lời dùng định dạng cơ bản: `**đậm**`, dòng bắt đầu bằng `- ` là danh sách, dòng `| … |` là bảng, dấu
   * `[n]` trỏ tới nguồn thứ n. Không có ảnh, không có liên kết ra ngoài.
   */
  content: string;
  /** Nguồn trích dẫn — chỉ câu trả lời dựa trên tài liệu mới có. */
  sources: KnowledgeSource[];
  /** Hàm tra cứu đơn trợ lý đã dùng; `null` khi không tra cứu đơn. */
  functionCalled: AssistantFunction | null;
  /** Đánh giá của người hỏi; `null` khi chưa đánh giá hoặc không đánh giá được. */
  rating: MessageRating | null;
  /**
   * Loại câu trả lời — quyết cách hiện; `null` với câu hỏi.
   * Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-11-17).
   */
  answerKind: AnswerKind | null;
  /**
   * Câu báo cố định thay cho nội dung (lời từ chối không có căn cứ, lời chào) để hiện đúng ngôn ngữ giao diện; `null` khi
   * hiện `content`. Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-11-17).
   */
  messageCode: 'MSG-123' | 'MSG-124' | null;
  /**
   * Các mã đơn trong câu trả lời tra cứu đơn kèm khoá đơn — để mã đơn bấm được.
   * Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-11-17).
   */
  ticketRefs: TicketRef[];
  /**
   * Câu hỏi mà câu trả lời này đáp; `null` với câu hỏi. Câu trả lời về muộn (sau khi người hỏi dừng chờ và hỏi tiếp) vẫn
   * hiện đúng dưới câu hỏi của nó. Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-11-17).
   */
  replyToMessageId: number | null;
  /** Lúc gửi, chuỗi ISO 8601. */
  createdAt: string;
}

/**
 * Hạn mức lượt hỏi và tình trạng kho tri thức hiện ở đầu trang hỏi đáp — người hỏi không có quyền xem trang Mức dùng trợ lý.
 * Tài liệu API chưa có — giao diện tự thêm vào `meta` của danh sách phiên, đang chờ duyệt (EP-11-14).
 */
export interface ChatQuota {
  /** Nguồn khoá đang dùng — khoá riêng thì không tính lượt vào hạn mức gói. */
  keyMode: LlmKeyMode;
  /** Tên gói dịch vụ. */
  packageName: string;
  /** Số lượt hỏi đã dùng trong tháng. */
  used: number;
  /** Hạn mức lượt hỏi mỗi tháng; `null` = không giới hạn. */
  limit: number | null;
  /** Ngày đặt lại bộ đếm, dạng `yyyy-MM-dd`. */
  resetDate: string;
  /** `true` khi nền tảng đã hết lượt dùng chung của hôm nay. */
  dailyLimitReached: boolean;
  /** Mốc mở lại khi hết lượt dùng chung trong ngày, chuỗi ISO 8601; `null` khi không bị chặn. */
  dailyResetAt: string | null;
  /** Số tài liệu đang chờ hoặc đang xử lý — chưa tham gia câu trả lời. */
  processingDocuments: number;
  /** Số tài liệu đã dùng được trong kho. */
  usableDocuments: number;
}

/** Một trang danh sách phiên kèm hạn mức lượt hỏi. */
export interface ChatSessionPage extends Page<ChatSessionRow> {
  /** Hạn mức lượt hỏi và tình trạng kho. Không có khi máy chủ chưa trả khối này. */
  quota?: ChatQuota;
}

/** Tham số danh sách phiên. */
export interface ChatSessionQuery extends PageQuery {
  /** Từ ngày cập nhật, `yyyy-MM-dd`. */
  from?: string;
  /** Đến ngày cập nhật, `yyyy-MM-dd`. */
  to?: string;
}

/** Thân câu hỏi gửi trợ lý. */
export interface AskInput {
  /** Câu hỏi, 3–2.000 ký tự. */
  question: string;
  /**
   * Khoá câu hỏi chưa có câu trả lời cần hỏi lại — khi bấm Gửi lại, để không ghi thêm một câu hỏi trùng.
   * Tài liệu API chưa có trường này — giao diện tự thêm, đang chờ duyệt (EP-11-18).
   */
  retryOfMessageId?: number;
}

/** Kết quả hỏi trợ lý: câu hỏi đã ghi và câu trả lời. */
export interface AskResult {
  /** Câu hỏi đã ghi vào phiên. */
  question: ChatMessage;
  /** Câu trả lời đã kiểm trích dẫn. */
  answer: ChatMessage;
}
