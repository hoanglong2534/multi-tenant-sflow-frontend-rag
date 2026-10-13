/**
 * SCR-02 · Đăng nhập tenant 📱 · FR-13, FR-18, FR-03, FR-27 · EP-04-08, EP-04-09
 * NGOẠI LỆ DUY NHẤT đọc mã tenant từ địa chỉ (BR-16) — qua useTenantCode. Trạng thái doanh nghiệp chỉ được nói
 * SAU khi mật khẩu đúng (BR-11). Chạy đúng từ 360 px (NFR-30).
 */
import { Navigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { homePathOf, pathOf } from '@/config/screens';
import { useTenantCode } from '@/hooks/useTenantCode';
import { useSessionStore } from '@/lib/store/sessionStore';

import { AuthHeader } from '../components/AuthHeader';
import { AuthShell } from '../components/AuthShell';
import { LoginForm } from '../components/LoginForm';
import { useApplyLoginBranding } from '../hooks/useLoginBranding';
import { useLoginFlow } from '../hooks/useLoginFlow';

export function TenantLoginPage() {
  const tenantCode = useTenantCode();
  const brandingQuery = useApplyLoginBranding(tenantCode);
  const flow = useLoginFlow({ scope: 'TENANT', tenantCode: tenantCode ?? '' });
  const session = useSessionStore(useShallow((s) => ({ status: s.status, scope: s.scope, tenantCode: s.tenantCode })));

  // Mã sai định dạng hoặc không tồn tại → SCR-09 MSG-32; KHÔNG phân biệt "mã sai" với "đã chấm dứt" (02 SCR-02 mục b.2)
  if (brandingQuery.notFound) return <Navigate to={pathOf('SCR-09', { kind: 'not-found' }, 'public')} replace />;

  // Đã đăng nhập đúng tenant này → vào thẳng SCR-29
  if (session.status === 'authenticated' && session.scope === 'TENANT' && session.tenantCode === tenantCode && !flow.loading) {
    return <Navigate to={homePathOf('TENANT', tenantCode)} replace />;
  }

  return (
    <AuthShell
      header={<AuthHeader tenantCode={tenantCode} branding={brandingQuery.branding} loading={brandingQuery.isLoading} />}
    >
      <LoginForm {...flow} onSubmit={flow.submit} forgotPath={pathOf('SCR-03', { tenantCode: tenantCode ?? '' })} />
    </AuthShell>
  );
}
