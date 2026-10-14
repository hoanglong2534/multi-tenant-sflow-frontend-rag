/**
 * Nhóm CÔNG KHAI — không cần mã thông báo (04 §5.1): SCR-01 · SCR-02 · SCR-03, 04 (hai biến thể) · SCR-09 khi chưa đăng nhập ·
 * SCR-19, 20 — ngoại lệ duy nhất bắc cầu hai phạm vi, mở từ MAIL-08, không có đường đi tiếp vào màn quản trị nào.
 */
import { renderScreenRoutes } from './screenRoutes';

/** Mã màn (`02` §13.2) mở được khi chưa đăng nhập: hai màn đăng nhập, quên và đặt lại mật khẩu, trang trạng thái, thanh toán. */
export const PUBLIC_SCREENS = ['SCR-01', 'SCR-02', 'SCR-03', 'SCR-04', 'SCR-09', 'SCR-19', 'SCR-20'] as const;

/** Dựng các tuyến công khai — không bọc kiểm phiên. */
export function publicRoutes() {
  return renderScreenRoutes('public', PUBLIC_SCREENS);
}
