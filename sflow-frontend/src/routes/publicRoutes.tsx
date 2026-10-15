/**
 * Nhóm tuyến công khai — không cần đăng nhập: hai màn đăng nhập, quên và đặt lại mật khẩu (hai biến thể), trang trạng thái
 * khi chưa đăng nhập, trang thanh toán hoá đơn và kết quả thanh toán. Hai trang thanh toán mở từ thư báo hoá đơn và không có
 * đường đi tiếp vào màn quản trị nào.
 */
import { renderScreenRoutes } from './screenRoutes';

/** Mã màn mở được khi chưa đăng nhập: hai màn đăng nhập, quên và đặt lại mật khẩu, trang trạng thái, thanh toán. */
export const PUBLIC_SCREENS = ['SCR-01', 'SCR-02', 'SCR-03', 'SCR-04', 'SCR-09', 'SCR-19', 'SCR-20'] as const;

/** Dựng các tuyến công khai — không bọc kiểm phiên. */
export function publicRoutes() {
  return renderScreenRoutes('public', PUBLIC_SCREENS);
}
