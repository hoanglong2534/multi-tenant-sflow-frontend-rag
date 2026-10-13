/**
 * SCR-01 · Đăng nhập nền tảng · FR-12, FR-18 · EP-04-01
 * Luồng tách hẳn đăng nhập tenant (BR-13): không liên kết sang khu vực tenant, không nút đăng ký (02 SCR-01 mục c).
 */
import { Navigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { homePathOf, pathOf } from '@/config/screens';
import { useSessionStore } from '@/lib/store/sessionStore';

import { AuthHeader } from '../components/AuthHeader';
import { AuthShell } from '../components/AuthShell';
import { LoginForm } from '../components/LoginForm';
import { useLoginFlow } from '../hooks/useLoginFlow';

export function PlatformLoginPage() {
  const flow = useLoginFlow({ scope: 'PLATFORM' });
  const { status, scope } = useSessionStore(useShallow((s) => ({ status: s.status, scope: s.scope })));

  // Phiên nền tảng còn hiệu lực → vào thẳng SCR-10 (02 SCR-01 mục b.3)
  if (status === 'authenticated' && scope === 'PLATFORM' && !flow.loading) return <Navigate to={homePathOf('PLATFORM', null)} replace />;

  return (
    <AuthShell header={<AuthHeader tenantCode={null} branding={null} />}>
      <LoginForm {...flow} onSubmit={flow.submit} forgotPath={pathOf('SCR-03', {}, 'public')} />
    </AuthShell>
  );
}
