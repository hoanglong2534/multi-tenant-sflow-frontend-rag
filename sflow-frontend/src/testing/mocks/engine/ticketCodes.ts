/**
 * Cấp mã đơn của "máy chủ mock": `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`, đếm riêng từng mẫu đơn từng tháng. Máy chủ thật khoá dòng
 * bộ đếm khi tăng để hai đơn gửi cùng lúc không trùng số; mock chạy tuần tự nên chỉ cần tăng.
 */
import type { TenantDb } from '../model';

/** Số thứ tự lớn nhất mỗi mẫu đơn mỗi tháng — mã đơn chỉ có 4 chữ số. */
export const MAX_TICKET_SEQUENCE = 9999;

/**
 * Cấp mã đơn kế tiếp.
 * @param monthKey tháng dạng `yyyyMM` theo giờ Việt Nam.
 * @returns mã đơn mới; `null` khi mẫu đơn đã dùng hết số thứ tự của tháng.
 */
export function nextTicketCode(db: TenantDb, formCode: string, monthKey: string): string | null {
  const key = `${formCode}-${monthKey}`;
  const last = db.seq.ticketCodes[key] ?? 0;
  if (last >= MAX_TICKET_SEQUENCE) return null;
  const next = last + 1;
  db.seq.ticketCodes[key] = next;
  return `${key}-${String(next).padStart(4, '0')}`;
}
