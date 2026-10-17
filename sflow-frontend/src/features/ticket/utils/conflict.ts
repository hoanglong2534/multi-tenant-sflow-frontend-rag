/**
 * Xử lý chung khi thao tác trên đơn bị từ chối vì người khác vừa quyết trước hoặc vừa nhận việc: nạp lại dữ liệu đơn để
 * trang hiện đúng tình trạng mới, popup vẫn giữ câu báo "bước này vừa được … xử lý" cho người dùng đọc.
 */
import { isAppError } from '@/lib/api/envelope';
import { queryClient } from '@/lib/query/queryClient';
import { queryKeys } from '@/lib/query/queryKeys';

/** Mã câu báo của các lỗi "đơn vừa đổi tình trạng". */
const CONFLICT_CODES = ['MSG-96', 'MSG-97', 'MSG-104', 'MSG-105', 'MSG-34'];

/** `true` khi lỗi của máy chủ có đúng mã này. */
export function hasCode(error: unknown, code: string): boolean {
  return isAppError(error) && error.code === code;
}

/** Lỗi là "đơn vừa đổi tình trạng" thì nạp lại cả nhóm dữ liệu đơn. */
export function refreshOnConflict(error: unknown): void {
  if (isAppError(error) && error.code !== null && CONFLICT_CODES.includes(error.code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.tickets.all });
  }
}
