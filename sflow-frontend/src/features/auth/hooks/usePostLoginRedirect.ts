/**
 * Đăng nhập xong thì đi đâu (kế hoạch base §4): phải đổi mật khẩu → SCR-05 bắt buộc · chưa xác nhận quyền riêng tư →
 * trang chặn NFR-47 · không thì màn đang dở (returnTo đã kiểm, chống chuyển hướng mở) hoặc trang chủ SCR-10 / SCR-29.
 */
import { useCallback } from 'react';

import { firstLoginPathOf, homePathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useSessionStore } from '@/lib/store/sessionStore';
import { safeReturnTo } from '@/utils/url';

export function usePostLoginRedirect() {
  const navigate = useAppNavigate();
  return useCallback(
    (returnTo: string | null) => {
      const { scope, tenantCode, mustChangePassword, privacyNoticeRequired } = useSessionStore.getState();
      if (!scope) return;
      let target: string;
      if (mustChangePassword) target = firstLoginPathOf('change-password', scope, tenantCode);
      else if (privacyNoticeRequired) target = firstLoginPathOf('privacy-notice', scope, tenantCode);
      else target = safeReturnTo(returnTo, scope, tenantCode) ?? homePathOf(scope, tenantCode);
      // replace: nút Quay lại không đưa người dùng về lại màn đăng nhập
      navigate(target, { replace: true });
    },
    [navigate],
  );
}
