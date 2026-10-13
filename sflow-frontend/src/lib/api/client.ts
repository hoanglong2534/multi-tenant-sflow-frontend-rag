/**
 * MỘT thực thể Axios cho cả ứng dụng (04 §5.4). Cùng origin với API qua Caddy (production) hoặc proxy Vite (dev),
 * nên không cấu hình CORS và không gửi cookie (ADR-05, ADR-15).
 */
import axios from 'axios';

import { attachRequestInterceptor } from './requestInterceptor';
import { attachResponseInterceptor } from './responseInterceptor';

export const apiClient = axios.create({
  baseURL: '',
  timeout: 30_000,
  // Mã thông báo đi bằng header thủ công — trình duyệt không tự đính kèm vào yêu cầu do trang khác khởi tạo
  withCredentials: false,
  headers: { Accept: 'application/json' },
});

attachRequestInterceptor(apiClient);
attachResponseInterceptor(apiClient);
