/**
 * Trang Đăng nhập nền tảng (quản trị viên nền tảng).
 * Tách hẳn đăng nhập doanh nghiệp: không liên kết sang khu doanh nghiệp, không nút đăng ký.
 */
import { Navigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { homePathOf, pathOf } from '@/config/screens';
import { useSessionStore } from '@/lib/store/sessionStore';

import { AuthHeader } from '../components/AuthHeader';
import { AuthShell } from '../components/AuthShell';
import { LoginForm } from '../components/LoginForm';
import { useLoginFlow } from '../hooks/useLoginFlow';

/** Trang đăng nhập khu quản trị nền tảng. */
export function PlatformLoginPage() {
  const flow = useLoginFlow({ scope: 'PLATFORM' });
  const { status, scope } = useSessionStore(useShallow((s) => ({ status: s.status, scope: s.scope })));

  // Phiên nền tảng còn hiệu lực → vào thẳng bảng điều khiển nền tảng
  if (status === 'authenticated' && scope === 'PLATFORM' && !flow.loading) return <Navigate to={homePathOf('PLATFORM', null)} replace />;

  return (
    <AuthShell header={<AuthHeader tenantCode={null} branding={null} />}>
      <LoginForm {...flow} onSubmit={flow.submit} forgotPath={pathOf('SCR-03', {}, 'public')} />
    </AuthShell>
  );
}
