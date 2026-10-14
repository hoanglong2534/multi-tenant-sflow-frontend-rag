/**
 * Cây `/admin/*` — PHẠM VI NỀN TẢNG, Master DB (04 §5.1): SCR-10 → 27 (trừ 19, 20) + màn dùng chung.
 * KHÔNG có tuyến nào dẫn từ đây sang cây tenant — OS-04 loại đăng nhập hỗ trợ (11 §7.1).
 */
import { Route } from 'react-router-dom';

import { AdminLayout } from '@/components/layout/AdminLayout';
import { FORCED_CHANGE_PASSWORD_PATH } from '@/config/screens';

import { RequireAuth } from './guards/RequireAuth';
import { PAGES } from './pageRegistry';
import { LazyScreen, NotFoundRedirect, renderScreenRoutes } from './screenRoutes';
import { SHARED_SCREENS } from './sharedRoutes';

/**
 * Các màn của KHU QUẢN TRỊ NỀN TẢNG (`/admin/...`, System Admin). Mỗi chuỗi `SCR-xx` là mã màn hình trong bảng 68 màn
 * của `02` §13.2 — đặc tả từng màn ở `02` §14 cùng mã; đường dẫn, quyền, menu của mã đó khai ở `config/screens.ts`.
 * Vắng SCR-19, SCR-20 (trang thanh toán và kết quả): đó là màn của doanh nghiệp, mở từ thư MAIL-08 nên thuộc cây công
 * khai (publicRoutes.tsx). Cuối danh sách là các màn dùng chung hai phạm vi (sharedRoutes.tsx).
 */
export const ADMIN_SCREENS = [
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
  ...SHARED_SCREENS,
] as const;

/** Dựng cây tuyến `/admin/*`: kiểm phiên nền tảng, trang ép đổi mật khẩu toàn màn, rồi các màn trong khung SCR-08. */
export function adminRoutes() {
  return (
    <Route path="/admin" element={<RequireAuth tree="admin" />}>
      {/* SCR-05 biến thể bắt buộc — toàn màn, ngoài khung SCR-08 (02 SCR-05) */}
      <Route path={FORCED_CHANGE_PASSWORD_PATH} element={<LazyScreen page={PAGES['SCR-05']} />} />
      <Route element={<AdminLayout />}>
        {renderScreenRoutes('admin', ADMIN_SCREENS)}
        <Route path="*" element={<NotFoundRedirect tree="admin" />} />
      </Route>
    </Route>
  );
}
