/**
 * Cổng đơn từ: danh mục mẫu đơn gửi được, cấu trúc mẫu đơn để soạn, lưu nháp, xoá nháp, xem trước đường đi, gửi đơn, năm
 * danh sách đơn theo phạm vi, xuất danh sách, chi tiết và dòng thời gian, xử lý bước (duyệt, từ chối, yêu cầu hiệu chỉnh,
 * chuyển tiếp, ghi đè, xin chuyển việc), gửi lại sau hiệu chỉnh, tự huỷ, thu hồi, đề nghị huỷ, hàng đợi chung, tệp đính kèm.
 */
import type { DownloadedFile } from '@/lib/api/download';
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  ApproveInput,
  CandidatePerson,
  CatalogQuery,
  ComposeForm,
  ForwardInput,
  ForwardMode,
  FormCatalog,
  PathPreview,
  PathPreviewInput,
  QueuePage,
  QueueQuery,
  ReasonInput,
  ReassignInput,
  RecallInput,
  ResubmitInput,
  TicketAttachment,
  TicketCreateInput,
  TicketDetail,
  TicketListQuery,
  TicketRow,
  TicketScope,
  TicketSubmitInput,
  TicketUpdateInput,
  TimelineEntry,
  TransferRequestInput,
} from '../types/ticket';

import { ticketHttpApi } from './ticketHttpApi';

/** Các thao tác với đơn. */
export interface TicketApi {
  /** Mẫu đơn người dùng gửi được, gom theo lĩnh vực, kèm hạn mức số đơn tháng. */
  getCatalog(query: CatalogQuery): Promise<FormCatalog>;
  /** Trường và ràng buộc của một phiên bản mẫu đơn đang dùng, để soạn đơn mới. */
  getComposeForm(formId: number): Promise<ComposeForm>;
  /** Lưu nháp đơn mới — không kiểm ràng buộc đầy đủ, chưa có mã đơn. */
  createDraft(input: TicketCreateInput): Promise<TicketDetail>;
  /** Lưu lại một đơn nháp hoặc đơn đã thu hồi (ghi lại toàn bộ giá trị). */
  updateDraft(id: number, input: TicketUpdateInput): Promise<TicketDetail>;
  /** Xoá đơn nháp cùng tệp đính kèm. */
  deleteDraft(id: number): Promise<void>;
  /** Xem trước các bước đơn sẽ đi qua với dữ liệu đang nhập — không ghi gì. */
  previewPath(input: PathPreviewInput): Promise<PathPreview>;
  /** Gửi đơn: kiểm đủ ràng buộc, cấp mã, sinh bước, giao bước đầu. */
  submitTicket(id: number, input: TicketSubmitInput): Promise<TicketDetail>;
  /** Một trang đơn theo phạm vi và bộ lọc. */
  listTickets(scope: TicketScope, query: TicketListQuery): Promise<Page<TicketRow>>;
  /** Xuất danh sách đơn đúng phạm vi và bộ lọc ra tệp. */
  exportTickets(scope: TicketScope, query: TicketListQuery): Promise<DownloadedFile>;
  /** Chi tiết một đơn kèm bước, tệp, thao tác được phép. Ngoài phạm vi xem → "không tìm thấy". */
  getTicket(id: number): Promise<TicketDetail>;
  /** Nhật ký xử lý của đơn theo thời gian; `round` lọc một vòng nộp, bỏ trống = mọi vòng. */
  getTimeline(id: number, round?: number): Promise<TimelineEntry[]>;
  /** Thu hồi đơn chưa ai xử lý. */
  recallTicket(id: number, input: RecallInput): Promise<TicketDetail>;
  /** Gửi đề nghị huỷ đơn đã có bước được xử lý. */
  requestCancel(id: number, reason: string): Promise<void>;
  /** Duyệt hoặc hoàn tất bước đang giữ; không còn bước nào thì đơn được duyệt. */
  approveStep(id: number, input: ApproveInput): Promise<TicketDetail>;
  /** Từ chối — đơn kết thúc ngay. */
  rejectTicket(id: number, input: ReasonInput): Promise<TicketDetail>;
  /** Yêu cầu người gửi hiệu chỉnh; lần thứ tư đơn tự chuyển bị từ chối. */
  requestRevision(id: number, input: ReasonInput): Promise<TicketDetail>;
  /** Người nhận chuyển tiếp hợp lệ; `q` tìm theo họ tên. */
  getForwardCandidates(id: number, mode: ForwardMode, q: string): Promise<CandidatePerson[]>;
  /** Chuyển tiếp hoặc trình cấp trên — chèn một bước mới. */
  forwardStep(id: number, input: ForwardInput): Promise<TicketDetail>;
  /** Người nhận mới khi ghi đè hoặc giao tay, kèm số việc đang tồn. */
  getReassignCandidates(id: number, q: string): Promise<CandidatePerson[]>;
  /** Ghi đè người xử lý, hoặc giao tay bước đang chờ phân công. */
  reassignStep(id: number, input: ReassignInput): Promise<TicketDetail>;
  /** Người cùng đơn vị để đề xuất nhận việc. */
  getTransferCandidates(id: number, q: string): Promise<CandidatePerson[]>;
  /** Xin chuyển việc được giao — trưởng đơn vị quyết. */
  requestTransfer(id: number, input: TransferRequestInput): Promise<void>;
  /** Gửi lại sau hiệu chỉnh — đơn quay về đúng bước đã yêu cầu. */
  resubmitTicket(id: number, input: ResubmitInput): Promise<TicketDetail>;
  /** Người gửi tự huỷ đơn đang chờ hiệu chỉnh. */
  cancelOwnTicket(id: number, version: number): Promise<TicketDetail>;
  /** Một trang việc chưa có người nhận trong hàng đợi chung mà người xem thuộc nhóm ứng viên. */
  getQueue(query: QueueQuery): Promise<QueuePage>;
  /** Nhận việc từ hàng đợi chung. */
  claimStep(id: number, version: number): Promise<TicketDetail>;
  /** Trả việc đã nhận mà chưa xử lý về hàng đợi. */
  releaseStep(id: number, version: number): Promise<TicketDetail>;
  /** Đính kèm một tệp vào trường tệp của đơn. */
  uploadAttachment(id: number, fieldKey: string, file: File): Promise<TicketAttachment>;
  /** Tải một tệp đính kèm về; `fileName` là tên dùng khi máy chủ không gửi tên tệp. */
  downloadAttachment(id: number, attachmentId: number, fileName: string): Promise<DownloadedFile>;
  /** Gỡ một tệp đính kèm khi đơn còn sửa được. */
  deleteAttachment(id: number, attachmentId: number): Promise<void>;
}

/** Cổng đơn từ — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const ticketApi = selectAdapter<TicketApi>(ticketHttpApi, () => import('@/testing/mocks/ticketMockApi').then((m) => m.ticketMockApi));
