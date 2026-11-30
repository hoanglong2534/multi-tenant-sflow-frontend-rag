/**
 * Trang Đăng nhập doanh nghiệp, có logo, tên, màu của đúng doanh nghiệp trên địa chỉ.
 * NGOẠI LỆ DUY NHẤT đọc mã doanh nghiệp từ địa chỉ — qua useTenantCode. Trạng thái doanh nghiệp (tạm dừng, hết hạn…) chỉ
 * được nói SAU khi mật khẩu đúng. Dùng được từ bề rộng 360 px.
 */
import { Navigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';

import { homePathOf, pathOf } from '@/config/screens';
import { useTenantCode } from '@/hooks/useTenantCode';
import { useSessionStore } from '@/lib/store/sessionStore';

import { AuthHeader } from '../components/AuthHeader';
import { AuthShell } from '../components/AuthShell';
import { LoginForm } from '../components/LoginForm';
import { useApplyLoginBranding } from '../hooks/useLoginBranding';
import { useLoginFlow } from '../hooks/useLoginFlow';

/** Trang đăng nhập khu doanh nghiệp. */
export function TenantLoginPage() {
  const tenantCode = useTenantCode();
  const brandingQuery = useApplyLoginBranding(tenantCode);
  const flow = useLoginFlow({ scope: 'TENANT', tenantCode: tenantCode ?? '' });
  const session = useSessionStore(useShallow((s) => ({ status: s.status, scope: s.scope, tenantCode: s.tenantCode })));

  // Mã sai định dạng hoặc không tồn tại → trang "không tìm thấy"; KHÔNG phân biệt "mã sai" với "đã chấm dứt"
  if (brandingQuery.notFound) return <Navigate to={pathOf('SCR-09', { kind: 'not-found' }, 'public')} replace />;

  // Mở trang đăng nhập khi đã có phiên đúng doanh nghiệp này → vào thẳng bảng điều khiển doanh nghiệp. Vừa đăng nhập ngay
  // tại trang này thì `flow.loading` còn bật — luồng đăng nhập tự đưa về màn đang dở, lớp chặn này không chen vào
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
