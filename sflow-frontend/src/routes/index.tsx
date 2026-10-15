/**
 * Bộ định tuyến gốc: ghép nhóm công khai + hai cây điều hướng không nối nhau (khu quản trị nền tảng, khu doanh nghiệp).
 * React Router 6 ở chế độ khai báo; tải lười theo tuyến.
 */
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { FullPageLoading } from '@/components/feedback/QueryStateView';
import { homePathOf, pathOf, screenOfPathname } from '@/config/screens';
import { registerNavigator } from '@/lib/api/navigation';
import { registerRoutePreloader } from '@/lib/motion';
import { useSessionStore } from '@/lib/store/sessionStore';

import { adminRoutes } from './adminRoutes';
import { devRoutes } from './devRoutes';
import { PAGES } from './pageRegistry';
import { publicRoutes } from './publicRoutes';
import { NotFoundRedirect } from './screenRoutes';
import { tenantRoutes } from './tenantRoutes';

/** Cấp hàm điều hướng cho mã ngoài cây React (bộ xử lý lỗi, vòng đời phiên) */
function NavigatorBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    registerNavigator((to, options) => navigate(to, options));
    return () => registerNavigator(null);
  }, [navigate]);
  return null;
}

/** Hiệu ứng chuyển màn nạp trước mã của màn đích theo đường dẫn — lib/motion không được biết sổ trang nên đăng ký ở đây. */
registerRoutePreloader((pathname) => {
  const code = screenOfPathname(pathname);
  return code && code !== 'SCR-08' ? PAGES[code].preload() : undefined;
});

/** `/` — có phiên thì về trang chủ của phiên; không thì về đăng nhập nền tảng (không biết tenant nào) */
function RootRedirect() {
  const { status, scope, tenantCode } = useSessionStore(
    useShallow((s) => ({ status: s.status, scope: s.scope, tenantCode: s.tenantCode })),
  );
  if (status === 'unknown') return <FullPageLoading />;
  if (status === 'authenticated' && scope) return <Navigate to={homePathOf(scope, tenantCode)} replace />;
  return <Navigate to={pathOf('SCR-01')} replace />;
}

/** Bộ định tuyến của cả ứng dụng. */
export function AppRouter() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <NavigatorBridge />
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        {publicRoutes()}
        {adminRoutes()}
        {tenantRoutes()}
        {import.meta.env.DEV ? devRoutes() : null}
        <Route path="*" element={<NotFoundRedirect tree="public" />} />
      </Routes>
    </BrowserRouter>
  );
}
