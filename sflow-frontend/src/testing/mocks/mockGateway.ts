/**
 * Hành vi của CỔNG THANH TOÁN GIẢ — thay VNPay sandbox khi chạy mock. Trang `/dev/mock-gateway` gọi `simulateGateway` với
 * kết quả người thử chọn: hàm sinh lời gọi ngược (IPN) tương ứng rồi trả địa chỉ quay về trang kết quả thanh toán kèm
 * tham số `vnp_*` đã ký — đúng thứ tự thật: cổng gọi ngược máy chủ trước, trình duyệt quay về sau.
 */
import { applyIpn, gatewaySignature } from './billing';
import { getDb, saveDb } from './db';

/** Thời gian cổng giả hoãn lời gọi ngược ở ca "gọi ngược chậm". */
export const SLOW_IPN_MS = 5_000;
/** Mã kết quả VNPay khi khách huỷ giao dịch ở cổng. */
const CUSTOMER_CANCELLED_CODE = '24';
/** Số tiền cộng thêm ở ca "số tiền lệch", VND. */
const AMOUNT_MISMATCH_VND = 1_000;

/** Năm kết quả người thử chọn được ở trang cổng giả. */
export type GatewayOutcome = 'SUCCESS' | 'FAILED' | 'SLOW_SUCCESS' | 'BAD_SIGNATURE' | 'AMOUNT_MISMATCH';

/** Tham số cổng gửi về cho một kết quả — mã giao dịch của cổng, mã kết quả, ngân hàng, thời điểm. */
function gatewayParams(request: URLSearchParams, responseCode: string): Record<string, string> {
  const txnRef = request.get('vnp_TxnRef') ?? '';
  return {
    vnp_TxnRef: txnRef,
    vnp_Amount: request.get('vnp_Amount') ?? '0',
    vnp_BankCode: request.get('vnp_BankCode') ?? 'NCB',
    vnp_ResponseCode: responseCode,
    vnp_TransactionNo: String(Math.floor(Math.random() * 90_000_000) + 10_000_000),
    vnp_PayDate: new Date().toISOString(),
  };
}

/** Ký bộ tham số bằng chữ ký giả lập của cổng. */
function signed(params: Record<string, string>): Record<string, string> {
  return { ...params, vnp_SecureHash: gatewaySignature(params) };
}

/**
 * Giả lập cổng xử lý xong một giao dịch theo `outcome`.
 * @param request chuỗi tham số trên địa chỉ trang cổng giả (`vnp_TxnRef`, `vnp_Amount`, `vnp_ReturnUrl`…).
 * @returns địa chỉ trang kết quả thanh toán mà trình duyệt phải chuyển tới.
 */
export function simulateGateway(request: URLSearchParams, outcome: GatewayOutcome): string {
  const master = getDb().master;
  const responseCode = outcome === 'FAILED' ? CUSTOMER_CANCELLED_CODE : '00';
  const params = gatewayParams(request, responseCode);
  const returnParams = signed(params);

  if (outcome === 'SLOW_SUCCESS') {
    master.gatewayQueue.push({ params: returnParams, dueAt: new Date(Date.now() + SLOW_IPN_MS).toISOString() });
  } else if (outcome === 'BAD_SIGNATURE') {
    applyIpn(master, { ...returnParams, vnp_SecureHash: 'chu-ky-gia-mao' });
  } else if (outcome === 'AMOUNT_MISMATCH') {
    const tampered = { ...params, vnp_Amount: String(Number(params.vnp_Amount) + AMOUNT_MISMATCH_VND * 100) };
    applyIpn(master, signed(tampered));
  } else {
    applyIpn(master, returnParams);
  }
  saveDb();

  const returnUrl = new URL(request.get('vnp_ReturnUrl') ?? '/', window.location.origin);
  Object.entries(returnParams).forEach(([key, value]) => returnUrl.searchParams.set(key, value));
  return `${returnUrl.pathname}${returnUrl.search}`;
}
