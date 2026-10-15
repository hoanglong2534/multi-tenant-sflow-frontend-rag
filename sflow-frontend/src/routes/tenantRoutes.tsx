/**
 * Cây tuyến `/t/:tenantCode/*` — khu doanh nghiệp (dữ liệu ở CSDL riêng của từng doanh nghiệp) + màn dùng chung.
 * Mã doanh nghiệp trên địa chỉ chỉ để biết hiển thị logo, màu nào; máy chủ KHÔNG BAO GIỜ tin nó sau đăng nhập.
 */
import { Route } from 'react-router-dom';

import { TenantLayout } from '@/components/layout/TenantLayout';
import { FORCED_CHANGE_PASSWORD_PATH, PRIVACY_NOTICE_PATH } from '@/config/screens';

import { RequireAuth } from './guards/RequireAuth';
import { PAGES, PrivacyNoticePage } from './pageRegistry';
import { LazyScreen, NotFoundRedirect, renderScreenRoutes } from './screenRoutes';
import { SHARED_SCREENS } from './sharedRoutes';

/**
 * Các màn của khu doanh nghiệp (`/t/<mã-doanh-nghiệp>/...`, quản trị doanh nghiệp và nhân viên). Mỗi chuỗi `SCR-xx` là mã
 * của một màn hình; tên màn, đường dẫn, quyền, menu của mã khai ở `config/screens.ts`. Màn Hợp đồng và hoá đơn của doanh
 * nghiệp (SCR-66) đọc dữ liệu Master nhưng thuộc cây này vì quản trị doanh nghiệp xem trong khu của mình. Cuối là màn dùng chung.
 */
export const TENANT_SCREENS = [
  'SCR-29',
  'SCR-30',
  'SCR-31',
  'SCR-32',
  'SCR-33',
  'SCR-34',
  'SCR-35',
  'SCR-36',
  'SCR-37',
  'SCR-38',
  'SCR-65',
  'SCR-39',
  'SCR-40',
  'SCR-41',
  'SCR-42',
  'SCR-43',
  'SCR-44',
  'SCR-45',
  'SCR-46',
  'SCR-47',
  'SCR-48',
  'SCR-49',
  'SCR-51',
  'SCR-52',
  'SCR-53',
  'SCR-54',
  'SCR-55',
  'SCR-56',
  'SCR-57',
  'SCR-58',
  'SCR-59',
  'SCR-60',
  'SCR-61',
  'SCR-62',
  'SCR-63',
  'SCR-64',
  'SCR-66',
  'SCR-67',
  'SCR-68',
  'SCR-69',
  ...SHARED_SCREENS,
] as const;

/** Dựng cây tuyến `/t/:tenantCode/*`: kiểm phiên doanh nghiệp, hai trang chặn của lần đăng nhập đầu, rồi các màn trong khung trang. */
export function tenantRoutes() {
  return (
    <Route path="/t/:tenantCode" element={<RequireAuth tree="tenant" />}>
      {/* Hai trang chặn của lần đăng nhập đầu — toàn màn, ngoài khung trang */}
      <Route path={FORCED_CHANGE_PASSWORD_PATH} element={<LazyScreen page={PAGES['SCR-05']} />} />
      <Route path={PRIVACY_NOTICE_PATH} element={<LazyScreen page={PrivacyNoticePage} />} />
      <Route element={<TenantLayout />}>
        {renderScreenRoutes('tenant', TENANT_SCREENS)}
        <Route path="*" element={<NotFoundRedirect tree="tenant" />} />
      </Route>
    </Route>
  );
}
