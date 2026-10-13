/**
 * Ghép nhóm công khai + HAI CÂY ĐIỀU HƯỚNG KHÔNG NỐI NHAU (04 §5.1, OS-04).
 * React Router 6 ở chế độ khai báo thuần (03 §3.1); tải lười theo tuyến.
 */
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { FullPageLoading } from '@/components/feedback/QueryStateView';
import { homePathOf, pathOf } from '@/config/screens';
import { registerNavigator } from '@/lib/api/navigation';
import { useSessionStore } from '@/lib/store/sessionStore';

import { adminRoutes } from './adminRoutes';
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

/** `/` — có phiên thì về trang chủ của phiên; không thì về đăng nhập nền tảng (không biết tenant nào) */
function RootRedirect() {
  const { status, scope, tenantCode } = useSessionStore(
    useShallow((s) => ({ status: s.status, scope: s.scope, tenantCode: s.tenantCode })),
  );
  if (status === 'unknown') return <FullPageLoading />;
  if (status === 'authenticated' && scope) return <Navigate to={homePathOf(scope, tenantCode)} replace />;
  return <Navigate to={pathOf('SCR-01')} replace />;
}

export function AppRouter() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <NavigatorBridge />
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        {publicRoutes()}
        {adminRoutes()}
        {tenantRoutes()}
        <Route path="*" element={<NotFoundRedirect tree="public" />} />
      </Routes>
    </BrowserRouter>
  );
}
