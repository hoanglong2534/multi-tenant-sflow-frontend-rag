/**
 * Gốc giao diện: ConfigProvider của antd nhận MÀU CHỦ ĐẠO của tenant từ phiên dưới dạng tham số (FR-27, ADR-06)
 * và locale ghép với ngôn ngữ đang chọn (NFR-25). Không có mã màu nào ở đây — chỉ đi qua buildTheme().
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import { useMemo } from 'react';

import { NotifierBridge } from '@/components/feedback/notifier';
import { antdLocaleOf } from '@/lib/i18n/antdLocale';
import { queryClient } from '@/lib/query/queryClient';
import { useSessionStore } from '@/lib/store/sessionStore';
import { buildTheme } from '@/lib/theme/tenantTheme';
import { AppRouter } from '@/routes';

export function App() {
  // Màn đăng nhập của một tenant → màu của tenant đó; ngoài ra → màu của phiên; không có → mặc định nền tảng
  const primaryColor = useSessionStore((s) => (s.loginBranding ?? s.branding)?.primaryColor ?? null);
  const language = useSessionStore((s) => s.language);
  const theme = useMemo(() => buildTheme({ primaryColor }), [primaryColor]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={theme} locale={antdLocaleOf(language)}>
        <AntApp>
          <NotifierBridge />
          <AppRouter />
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
