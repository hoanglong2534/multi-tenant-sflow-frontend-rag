/**
 * Hàm thuần đọc trạng thái tài liệu tri thức cho các trang kho tri thức: tài liệu có đang xử lý không, lỗi ứng với câu báo
 * nào, có được xử lý lại không, phần trăm mức dùng.
 */
import type { MsgCode } from '@/config/messages';
import type { DocStatus, KnowledgeFailureReason } from '@/types/enums';

import type { KnowledgeFailure, KnowledgeRow } from '../types/knowledge';

/** Hai trạng thái còn đang chạy: chờ xử lý và đang xử lý. */
const BUSY_STATUSES: readonly DocStatus[] = ['UPLOADED', 'PROCESSING'];

/**
 * Câu báo ứng với từng lý do lỗi. Tệp không đọc được (hỏng, có mật khẩu, không có chữ) chưa có mã câu báo riêng trong
 * tài liệu nên không có ở đây — giao diện dùng câu riêng của trang (EP-11-03).
 */
const FAILURE_MESSAGE: Record<Exclude<KnowledgeFailureReason, 'UNREADABLE'>, MsgCode> = {
  SCANNED: 'MSG-127',
  CHUNK_LIMIT: 'MSG-121',
  RETRY_EXHAUSTED: 'MSG-128',
  TOO_LARGE: 'MSG-120',
};

/** `true` khi trạng thái là chờ xử lý hoặc đang xử lý. */
export function isBusyStatus(status: DocStatus): boolean {
  return BUSY_STATUSES.includes(status);
}

/** `true` khi tài liệu, hoặc bản tệp đang thay của nó, còn đang xử lý — lúc này không sửa, thay tệp hay xoá được. */
export function isBusy(row: Pick<KnowledgeRow, 'status' | 'replacement'>): boolean {
  if (isBusyStatus(row.status)) return true;
  return row.replacement !== null && isBusyStatus(row.replacement.status);
}

/** `true` khi trong danh sách còn ít nhất một tài liệu đang xử lý — bảng cần tự làm mới. */
export function hasBusyDocument(rows: readonly KnowledgeRow[]): boolean {
  return rows.some(isBusy);
}

/** Mã câu báo của một lỗi tài liệu; `null` khi lỗi chưa có mã câu báo riêng (tệp không đọc được). */
export function failureMessageCode(failure: KnowledgeFailure): MsgCode | null {
  if (failure.reason === 'UNREADABLE') return null;
  return FAILURE_MESSAGE[failure.reason];
}

/** `true` khi tài liệu lỗi được bấm Xử lý lại: bản quét ảnh thì thử lại cũng không đọc được chữ — chỉ thay tệp. */
export function canReindex(row: Pick<KnowledgeRow, 'status' | 'failure'>): boolean {
  return row.status === 'FAILED' && row.failure?.reason !== 'SCANNED';
}

/**
 * Phần trăm đã dùng so với hạn mức, làm tròn số nguyên.
 * @returns `null` khi không giới hạn hoặc hạn mức bằng 0.
 */
export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null || limit === 0) return null;
  return Math.round((used / limit) * 100);
}
