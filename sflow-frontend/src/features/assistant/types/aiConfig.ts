/**
 * Kiểu dữ liệu cấu hình khoá dịch vụ mô hình ngôn ngữ của doanh nghiệp và số liệu trang Mức dùng trợ lý — dùng chung cho
 * hai trang đó, lớp gọi API và bộ mock.
 */
import type { LlmKeyMode } from '@/types/enums';

/** Trạng thái khoá đang dùng. Máy chủ chỉ trả bản che của khoá — không đường nào trả giá trị đầy đủ. */
export interface AiKeyConfig {
  /** Nguồn khoá đang dùng. */
  mode: LlmKeyMode;
  /** Khoá riêng dạng che, chỉ hiện 4 ký tự đầu và 4 ký tự cuối; `null` khi dùng khoá nền tảng. */
  maskedKey: string | null;
  /** Lúc lưu khoá riêng, chuỗi ISO 8601; `null` khi dùng khoá nền tảng. */
  updatedAt: string | null;
}

/** Kết quả gửi thử một yêu cầu tới dịch vụ bằng khoá. */
export interface AiKeyTestResult {
  /** `true` khi dịch vụ nhận khoá. */
  valid: boolean;
  /** Thời gian phản hồi, mili giây; `null` khi khoá không hợp lệ hoặc đã hết hạn mức. */
  latencyMs: number | null;
  /** `true` khi khoá đúng nhưng đã hết hạn mức của nhà cung cấp — câu hỏi lỗi tới khi hạn mức mở lại. */
  quotaExhausted: boolean;
  /** Mốc nhà cung cấp hẹn gọi lại khi khoá hết hạn mức, chuỗi ISO 8601; `null` khi không hẹn. */
  retryAt: string | null;
}

/** Số lượt hỏi trợ lý của một ngày. */
export interface DailyCalls {
  /** Ngày, dạng `yyyy-MM-dd`. */
  date: string;
  /** Số lượt hỏi. */
  calls: number;
}

/** Số liệu trang Mức dùng trợ lý của một tháng. */
export interface AiUsage {
  /** Tháng đang xem, dạng `yyyy-MM`. */
  month: string;
  /** Các tháng có số liệu, mới nhất trước — cho ô chọn kỳ. */
  months: string[];
  /** `false` khi tháng này chưa có số liệu — các số còn lại bằng 0. */
  hasData: boolean;
  /** Nguồn khoá đang dùng. */
  keyMode: LlmKeyMode;
  /** Tên gói dịch vụ. */
  packageName: string;
  /** Số lượt hỏi đã tính vào hạn mức gói trong tháng — chỉ tăng khi hỏi bằng khoá nền tảng, câu hỏi bằng khoá riêng không đếm. */
  aiCallUsed: number;
  /** Hạn mức lượt hỏi của gói; `null` = không giới hạn. */
  aiCallLimit: number | null;
  /** Ngày bộ đếm lượt hỏi đặt lại, dạng `yyyy-MM-dd` — ngày đầu tháng kế tiếp. */
  resetDate: string;
  /** Số đoạn tri thức. */
  chunkUsed: number;
  /** Trần số đoạn của gói; `null` = không giới hạn. */
  chunkLimit: number | null;
  /** Tổng số tài liệu. */
  documentTotal: number;
  /** Số tài liệu dùng được. */
  documentIndexed: number;
  /** Số tài liệu chờ hoặc đang xử lý. */
  documentProcessing: number;
  /** Số tài liệu lỗi. */
  documentFailed: number;
  /** Dung lượng tài liệu tri thức, MB. */
  knowledgeStorageMb: number;
  /** Hạn mức dung lượng của gói (dùng chung với tệp đính kèm đơn), GB; `null` = không giới hạn. */
  storageLimitGb: number | null;
  /** Tổng số token vào và ra trong tháng — chỉ để theo dõi, không chặn. */
  tokenTotal: number;
  /** Số token trung bình mỗi lượt hỏi. */
  tokenAveragePerCall: number;
  /** Số câu hỏi theo từng ngày của tháng, gồm cả câu hỏi bằng khoá riêng. */
  daily: DailyCalls[];
  /** `true` khi cả nền tảng đã hết lượt dùng chung của hôm nay. */
  platformDailyLimitReached: boolean;
  /** Giờ bộ đếm chung của nền tảng đặt lại, chuỗi ISO 8601; `null` khi chưa hết lượt chung. */
  platformResetAt: string | null;
}
