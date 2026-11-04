/**
 * Cây tuyến `/admin/*` — khu quản trị nền tảng (dữ liệu ở Master DB): các màn của quản trị viên nền tảng + màn dùng chung.
 * KHÔNG có tuyến nào dẫn từ đây sang khu doanh nghiệp — hệ thống không có chức năng "đăng nhập thay" doanh nghiệp.
 */
import { Route } from 'react-router';

import { AdminLayout } from '@/components/layout/AdminLayout';
import { FORCED_CHANGE_PASSWORD_PATH } from '@/config/screens';

import { RequireAuth } from './guards/RequireAuth';
import { PAGES } from './pageRegistry';
import { LazyScreen, NotFoundRedirect, renderScreenRoutes } from './screenRoutes';
import { SHARED_SCREENS } from './sharedRoutes';

/**
 * Các màn của khu quản trị nền tảng (`/admin/...`, quản trị viên nền tảng). Mỗi chuỗi `SCR-xx` là mã của một màn hình;
 * tên màn, đường dẫn, quyền, menu của mã đó khai ở `config/screens.ts`.
 * Vắng trang thanh toán hoá đơn và trang kết quả thanh toán (SCR-19, SCR-20): doanh nghiệp mở chúng từ thư báo hoá đơn,
 * không cần đăng nhập, nên thuộc nhóm công khai (publicRoutes.tsx). Cuối danh sách là các màn dùng chung hai khu.
 */
const ADMIN_SCREENS = [
  'SCR-10',
  'SCR-11',
  'SCR-12',
  'SCR-13',
  'SCR-14',
  'SCR-15',
  'SCR-16',
  'SCR-17',
  'SCR-18',
  'SCR-21',
  'SCR-22',
  'SCR-23',
  'SCR-24',
  'SCR-25',
  'SCR-26',
  'SCR-27',
  'SCR-71',
  ...SHARED_SCREENS,
] as const;

/** Dựng cây tuyến `/admin/*`: kiểm phiên nền tảng, trang ép đổi mật khẩu toàn màn, rồi các màn trong khung trang. */
export function adminRoutes() {
  return (
    <Route path="/admin" element={<RequireAuth tree="admin" />}>
      {/* Đổi mật khẩu bắt buộc ở lần đăng nhập đầu — toàn màn, ngoài khung trang */}
      <Route path={FORCED_CHANGE_PASSWORD_PATH} element={<LazyScreen page={PAGES['SCR-05']} />} />
      <Route element={<AdminLayout />}>
        {renderScreenRoutes('admin', ADMIN_SCREENS)}
        <Route path="*" element={<NotFoundRedirect tree="admin" />} />
      </Route>
    </Route>
  );
}
