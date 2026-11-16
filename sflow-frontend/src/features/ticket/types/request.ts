/** Kiểu dữ liệu của uỷ quyền phê duyệt — dùng cho trang Uỷ quyền và lớp gọi API. */
import type { TicketPerson } from './ticket';

/** Trạng thái hiệu lực của uỷ quyền: đang hiệu lực · sắp tới · đã kết thúc · đã huỷ sớm. */
export type DelegationState = 'ACTIVE' | 'UPCOMING' | 'ENDED' | 'CANCELLED';

/** Một uỷ quyền phê duyệt. */
export interface DelegationRow {
  /** Khoá uỷ quyền. */
  id: number;
  /** Người uỷ quyền (đi vắng). */
  fromUser: TicketPerson;
  /** Người được uỷ quyền (xử lý thay). */
  toUser: TicketPerson;
  /** `true` khi người được uỷ quyền đang bị khoá tài khoản — bước sẽ giao lại cho người uỷ quyền. */
  toUserLocked: boolean;
  /** Ngày bắt đầu, `yyyy-MM-dd`. */
  fromDate: string;
  /** Ngày kết thúc, `yyyy-MM-dd`, tính cả ngày đó. */
  toDate: string;
  /** Lý do vắng mặt; `null` khi bỏ trống. */
  reason: string | null;
  /** Trạng thái hiệu lực hôm nay. */
  state: DelegationState;
  /** Số bước đã giao cho người được uỷ quyền theo uỷ quyền này. */
  delegatedStepCount: number;
  /** Lúc khai. */
  createdAt: string;
}

/**
 * Uỷ quyền của người đang đăng nhập: do mình khai và người khác giao cho mình. Tài liệu API chỉ trả uỷ quyền do chính mình
 * khai — giao diện cần thêm khối "người khác uỷ quyền cho tôi" (EP-08-37).
 */
export interface DelegationOverview {
  /** Uỷ quyền mình đã khai. */
  given: DelegationRow[];
  /** Uỷ quyền người khác giao cho mình, chỉ còn hiệu lực hoặc sắp tới. */
  received: DelegationRow[];
}

/** Dữ liệu khai hoặc sửa uỷ quyền. */
export interface DelegationInput {
  /** Người được uỷ quyền. */
  toUserId: number;
  /** Ngày bắt đầu, `yyyy-MM-dd`. */
  fromDate: string;
  /** Ngày kết thúc, `yyyy-MM-dd`. */
  toDate: string;
  /** Lý do vắng mặt, tuỳ chọn, tối đa 500 ký tự. */
  reason: string | null;
}
