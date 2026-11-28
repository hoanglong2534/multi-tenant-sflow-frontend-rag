/**
 * Gốc giao diện: ConfigProvider của antd nhận MÀU CHỦ ĐẠO của doanh nghiệp từ phiên dưới dạng tham số
 * và locale ghép với ngôn ngữ đang chọn. Không có mã màu nào ở đây — chỉ đi qua buildTheme().
 * Người xem bật giảm chuyển động thì antd cũng tắt chuyển động; trên điện thoại nút, ô nhập cao hơn để dễ chạm. Thư viện Motion KHÔNG bọc ở đây — chỉ bọc quanh
 * từng thành phần chuyển động (components/motion/MotionScope.tsx), để nó không vào gói tải đầu.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import { useLayoutEffect, useMemo } from 'react';

import { NotifierBridge } from '@/components/feedback/notifier';
import { BootSplash } from '@/components/motion/BootSplash';
import { useViewport } from '@/hooks/useViewport';
import { antdLocaleOf } from '@/lib/i18n/antdLocale';
import { useReducedMotion } from '@/lib/motion';
import { queryClient } from '@/lib/query/queryClient';
import { useSessionStore } from '@/lib/store/sessionStore';
import { applyAccentCssVariables } from '@/lib/theme/cssVariables';
import { buildTheme } from '@/lib/theme/tenantTheme';
import { AppRouter } from '@/routes';

/** Thành phần gốc: theme, ngôn ngữ, bộ đệm truy vấn, bộ định tuyến, màn chờ khởi động. */
export function App() {
  // Màn đăng nhập của một tenant → màu của tenant đó; ngoài ra → màu của phiên; không có → mặc định nền tảng
  const primaryColor = useSessionStore((s) => (s.loginBranding ?? s.branding)?.primaryColor ?? null);
  const language = useSessionStore((s) => s.language);
  const reducedMotion = useReducedMotion();
  const { isPhone } = useViewport();
  const theme = useMemo(() => buildTheme({ primaryColor, reducedMotion, isPhone }), [primaryColor, reducedMotion, isPhone]);
  // Vi tương tác ở motion.css (lớp màu của thẻ, vòng focus) tô theo màu chủ đạo của doanh nghiệp đang hiện
  useLayoutEffect(() => applyAccentCssVariables(theme), [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={theme} locale={antdLocaleOf(language)}>
        <AntApp>
          <NotifierBridge />
          <AppRouter />
          <BootSplash />
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
