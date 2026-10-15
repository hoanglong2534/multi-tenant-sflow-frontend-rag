/**
 * Lớp ngoài cùng của chặn tuyến: có phiên chưa · đúng PHẠM VI chưa · đúng DOANH NGHIỆP chưa ·
 * còn phải đổi mật khẩu lần đầu / xác nhận quyền riêng tư không.
 *
 * ⚠ CHỈ ĐỂ TRẢI NGHIỆM — không phải cơ chế bảo mật. Máy chủ kiểm mã đăng nhập, phạm vi và quyền ở MỌI yêu cầu.
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { FullPageLoading } from '@/components/feedback/QueryStateView';
import { firstLoginPathOf, FORCED_CHANGE_PASSWORD_PATH, pathOf, PRIVACY_NOTICE_PATH } from '@/config/screens';
import { useTenantCode } from '@/hooks/useTenantCode';
import { useSessionStore } from '@/lib/store/sessionStore';

/** Chặn tuyến theo phiên cho một cây (`admin` hoặc `tenant`); qua được thì vẽ các tuyến con. */
export function RequireAuth({ tree }: { tree: 'admin' | 'tenant' }) {
  const session = useSessionStore(
    useShallow((s) => ({
      status: s.status,
      scope: s.scope,
      tenantCode: s.tenantCode,
      mustChangePassword: s.mustChangePassword,
      privacyNoticeRequired: s.privacyNoticeRequired,
    })),
  );
  const urlTenant = useTenantCode();
  const location = useLocation();

  if (session.status === 'unknown') return <FullPageLoading />;

  // Mã doanh nghiệp trên địa chỉ sai định dạng → không tìm thấy, không gọi API nào
  if (tree === 'tenant' && !urlTenant) {
    return <Navigate to={pathOf('SCR-09', { kind: 'not-found' }, 'public')} replace />;
  }

  // Chưa đăng nhập, sai phạm vi, hoặc phiên thuộc doanh nghiệp khác với địa chỉ → về đăng nhập đúng nơi
  const scopeOk =
    session.status === 'authenticated' &&
    (tree === 'admin' ? session.scope === 'PLATFORM' : session.scope === 'TENANT' && session.tenantCode === urlTenant);
  if (!scopeOk) {
    const login = tree === 'admin' ? pathOf('SCR-01') : pathOf('SCR-02', { tenantCode: urlTenant ?? '' });
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`${login}?${new URLSearchParams({ returnTo }).toString()}`} replace />;
  }

  const scope = tree === 'admin' ? 'PLATFORM' : 'TENANT';
  const path = location.pathname;
  // Lần đăng nhập đầu: đổi mật khẩu TRƯỚC (máy chủ chặn mọi điểm cuối khác tới khi đổi xong), rồi xác nhận quyền riêng tư
  if (session.mustChangePassword && !path.endsWith(`/${FORCED_CHANGE_PASSWORD_PATH}`)) {
    return <Navigate to={firstLoginPathOf('change-password', scope, session.tenantCode)} replace />;
  }
  if (!session.mustChangePassword && session.privacyNoticeRequired && !path.endsWith(`/${PRIVACY_NOTICE_PATH}`)) {
    return <Navigate to={firstLoginPathOf('privacy-notice', scope, session.tenantCode)} replace />;
  }
  return <Outlet />;
}
