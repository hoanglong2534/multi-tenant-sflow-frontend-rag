/**
 * Thực thể Axios duy nhất của ứng dụng, đã gắn sẵn bộ chặn yêu cầu và bộ chặn phản hồi.
 * Trang và API chung một địa chỉ gốc (qua Traefik ở cụm, qua proxy Vite khi dev) nên không cần CORS, không gửi cookie.
 */
import axios from 'axios';

import { attachRequestInterceptor } from './requestInterceptor';
import { attachResponseInterceptor } from './responseInterceptor';

/** Thực thể Axios dùng chung. Mã khác không gọi thẳng — đi qua `http.ts`. */
export const apiClient = axios.create({
  baseURL: '',
  timeout: 30_000,
  // Mã thông báo đi bằng header thủ công — trình duyệt không tự đính kèm vào yêu cầu do trang khác khởi tạo
  withCredentials: false,
  headers: { Accept: 'application/json' },
});

attachRequestInterceptor(apiClient);
attachResponseInterceptor(apiClient);
