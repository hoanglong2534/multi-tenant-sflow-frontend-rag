/**
 * Kiểu dữ liệu của hai loại đề nghị chờ một người quyết: xin chuyển việc (trưởng đơn vị quyết) và đề nghị huỷ đơn (người
 * đang giữ đơn quyết), cùng uỷ quyền phê duyệt — dùng cho trang Đề nghị chờ tôi quyết định, trang Uỷ quyền và lớp gọi API.
 */
import type { PageQuery } from '@/lib/api/pagination';
import type { RequestStatus } from '@/types/enums';

import type { CandidatePerson, TicketPerson } from './ticket';

/** Tab của trang đề nghị: đang chờ quyết · đã quyết. */
export type RequestTab = 'PENDING' | 'DECIDED';

/** Bộ lọc danh sách đề nghị. */
export interface RequestListQuery extends PageQuery {
  /** Tab đang xem. */
  status: RequestTab;
}

/** Đơn liên quan tới một đề nghị. */
export interface RequestTicketRef {
  /** Khoá đơn. */
  id: number;
  /** Mã đơn. */
  ticketCode: string;
  /** Tên mẫu đơn. */
  formName: string;
}

/** Phần chung của hai loại đề nghị. */
interface RequestRowBase {
  /** Khoá đề nghị. */
  id: number;
  /** Đơn liên quan. */
  ticket: RequestTicketRef;
  /** Người gửi đề nghị. */
  requester: TicketPerson;
  /** Lý do đề nghị — luôn hiện đầy đủ. */
  reason: string;
  /** Lúc gửi đề nghị. */
  createdAt: string;
  /** Trạng thái đề nghị. */
  status: RequestStatus;
  /** Người đã quyết; `null` khi chưa quyết. */
  decidedBy: TicketPerson | null;
  /** Ghi chú hoặc lý do khi quyết; `null` khi bỏ trống. */
  decisionNote: string | null;
  /** Lúc quyết; `null` khi chưa quyết. */
  decidedAt: string | null;
}

/** Một đề nghị chuyển việc. */
export interface TransferRequestRow extends RequestRowBase {
  /** Bước của đơn cần chuyển. */
  step: { id: number; stepNo: number; stepName: string };
  /** Người được đề xuất nhận, kèm số việc đang tồn; `null` = để người quyết tự chọn. */
  proposedUser: CandidatePerson | null;
  /** Người nhận thực tế sau khi chấp thuận; `null` khi chưa chấp thuận. */
  assignedUser: TicketPerson | null;
}

/** Một đề nghị huỷ đơn. */
export interface CancelRequestRow extends RequestRowBase {
  /** Số bước đã xử lý xong của đơn. */
  processedSteps: number;
  /** Số bước còn lại sẽ không được kích hoạt nếu chấp thuận. */
  remainingSteps: number;
  /** Thứ tự bước người quyết đang giữ; `null` khi đơn không còn ở bước nào. */
  holderStepNo: number | null;
}

/** Dữ liệu chấp thuận đề nghị chuyển việc. */
export interface ApproveTransferInput {
  /** Người nhận thực tế — điền sẵn người được đề xuất, đổi được. */
  toUserId: number;
  /** Ghi chú, tuỳ chọn, tối đa 500 ký tự. */
  note: string | null;
}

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
