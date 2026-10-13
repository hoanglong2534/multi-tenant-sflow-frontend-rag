/**
 * Gốc giao diện: ConfigProvider của antd nhận MÀU CHỦ ĐẠO của tenant từ phiên dưới dạng tham số (FR-27, ADR-06)
 * và locale ghép với ngôn ngữ đang chọn (NFR-25). Không có mã màu nào ở đây — chỉ đi qua buildTheme().
 * Người xem bật giảm chuyển động thì antd cũng tắt chuyển động. Thư viện Motion KHÔNG bọc ở đây — chỉ bọc quanh
 * từng thành phần chuyển động (components/motion/MotionScope.tsx), để nó không vào gói tải đầu.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import { useMemo } from 'react';

import { NotifierBridge } from '@/components/feedback/notifier';
import { BootSplash } from '@/components/motion/BootSplash';
import { antdLocaleOf } from '@/lib/i18n/antdLocale';
import { useReducedMotion } from '@/lib/motion';
import { queryClient } from '@/lib/query/queryClient';
import { useSessionStore } from '@/lib/store/sessionStore';
import { buildTheme } from '@/lib/theme/tenantTheme';
import { AppRouter } from '@/routes';

export function App() {
  // Màn đăng nhập của một tenant → màu của tenant đó; ngoài ra → màu của phiên; không có → mặc định nền tảng
  const primaryColor = useSessionStore((s) => (s.loginBranding ?? s.branding)?.primaryColor ?? null);
  const language = useSessionStore((s) => s.language);
  const reducedMotion = useReducedMotion();
  const theme = useMemo(() => buildTheme({ primaryColor, reducedMotion }), [primaryColor, reducedMotion]);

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
