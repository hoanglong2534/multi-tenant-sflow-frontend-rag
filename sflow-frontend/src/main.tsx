/**
 * Điểm vào: khởi tạo i18n, đăng ký MỘT bộ xử lý lỗi toàn cục, khôi phục phiên từ mã thông báo (nếu còn hạn),
 * rồi gắn React. Chế độ mock thêm đầu dò gỡ lỗi — bị loại khỏi bản dựng http.
 */
import '@/lib/i18n/i18n';
import '@/lib/motion/motion.css';
import '@/lib/theme/layout.css';
import '@/lib/theme/responsive.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { env } from '@/config/env';
import { handleGlobalError } from '@/lib/api/errorHandler';
import { initMotionPreferences, startFieldErrorShake } from '@/lib/motion';
import { registerGlobalErrorHandler } from '@/lib/query/queryClient';
import { bootstrapSession } from '@/lib/store/sessionActions';
import { onTokenChangedElsewhere } from '@/lib/store/token';
import { applyThemeCssVariables } from '@/lib/theme/cssVariables';

import { App } from './App';

// Biến CSS của token và cờ giảm chuyển động phải có trước khung hình đầu tiên (motion.css đọc chúng)
applyThemeCssVariables();
initMotionPreferences();
startFieldErrorShake();

registerGlobalErrorHandler(handleGlobalError);

// Tab khác đăng nhập sang tenant khác hoặc đăng xuất → nạp lại tab này, không để giao diện tenant cũ dùng mã mới
onTokenChangedElsewhere(() => window.location.reload());

if (env.apiMode === 'mock') {
  void import('@/testing/mocks/debugProbe').then((probe) => probe.installDebugProbe());
}

void bootstrapSession();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Thiếu phần tử #root trong index.html');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
