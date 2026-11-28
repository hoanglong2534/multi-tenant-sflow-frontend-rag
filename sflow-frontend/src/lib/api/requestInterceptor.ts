/**
 * Bộ chặn yêu cầu: gắn `Authorization: Bearer <mã>` và `Accept-Language` vào mọi yêu cầu.
 * Trừ nhóm điểm cuối công khai — không gửi mã đăng nhập sang điểm cuối không cần nó.
 */
import type { AxiosInstance } from 'axios';

import { currentLanguage } from '@/lib/i18n/i18n';
import { readToken } from '@/lib/store/token';

import { isPublicEndpoint } from './paths';

/** Gắn bộ chặn yêu cầu vào thực thể Axios. */
export function attachRequestInterceptor(client: AxiosInstance): void {
  client.interceptors.request.use((config) => {
    config.headers.set('Accept-Language', currentLanguage());
    const token = readToken();
    if (token && !isPublicEndpoint(config.url ?? '')) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }
    return config;
  });
}
