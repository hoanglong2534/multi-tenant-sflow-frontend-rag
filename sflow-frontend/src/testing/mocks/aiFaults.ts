/**
 * Sự cố giả lập của dịch vụ mô hình ngôn ngữ — chỉ để kiểm thử các trạng thái lỗi của trang hỏi đáp: dịch vụ không phản
 * hồi, trả lời chậm, nền tảng hết lượt dùng chung trong ngày. Đặt qua đầu dò gỡ lỗi `__sflowDebug.aiFault(…)`; chỉ sống
 * trong phiên trang, tải lại trang là hết.
 */

/** Một sự cố: dịch vụ không phản hồi · trả lời chậm · hết lượt dùng chung trong ngày. */
export type AiFault = 'DOWN' | 'SLOW' | 'DAILY_CAP';

let activeFault: AiFault | null = null;

/** Đặt sự cố đang giả lập; `null` để trở lại bình thường. */
export function setAiFault(fault: AiFault | null): void {
  activeFault = fault;
}

/** Sự cố đang giả lập; `null` khi bình thường. */
export function currentAiFault(): AiFault | null {
  return activeFault;
}
