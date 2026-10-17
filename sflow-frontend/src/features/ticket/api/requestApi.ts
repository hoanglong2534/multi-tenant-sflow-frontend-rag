/**
 * Cổng đề nghị chờ một người quyết: danh sách, chấp thuận, từ chối đề nghị chuyển việc (trưởng đơn vị quyết) và đề nghị
 * huỷ đơn (người đang giữ đơn quyết). Hai loại tách điểm cuối vì người có thẩm quyền khác nhau; trang ghép hai danh sách.
 */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { ApproveTransferInput, CancelRequestRow, RequestListQuery, TransferRequestRow } from '../types/request';

import { requestHttpApi } from './requestHttpApi';

/** Các thao tác với đề nghị. */
export interface RequestApi {
  /** Đề nghị chuyển việc của người thuộc đơn vị mình làm trưởng. */
  listTransferRequests(query: RequestListQuery): Promise<Page<TransferRequestRow>>;
  /** Chấp thuận chuyển việc — giao bước cho người nhận thực tế. */
  approveTransferRequest(id: number, input: ApproveTransferInput): Promise<void>;
  /** Từ chối đề nghị chuyển việc — việc vẫn thuộc người cũ. */
  rejectTransferRequest(id: number, reason: string): Promise<void>;
  /** Đề nghị huỷ của đơn mình đang giữ bước hiện tại. */
  listCancelRequests(query: RequestListQuery): Promise<Page<CancelRequestRow>>;
  /** Chấp thuận huỷ đơn — đơn kết thúc, các bước còn lại bỏ qua. */
  approveCancelRequest(id: number, note: string | null): Promise<void>;
  /** Từ chối đề nghị huỷ — đơn chạy tiếp. */
  rejectCancelRequest(id: number, reason: string): Promise<void>;
}

/** Cổng đề nghị — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const requestApi = selectAdapter<RequestApi>(requestHttpApi, () => import('@/testing/mocks/requestMockApi').then((m) => m.requestMockApi));
