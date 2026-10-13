/**
 * Bộ chặn yêu cầu (04 §5.4): gắn `Authorization: Bearer <mã>` và `Accept-Language` vào MỌI yêu cầu.
 * Trừ nhóm PUBLIC — không gửi mã thông báo sang điểm cuối không cần nó (07 §1.1, §9.3).
 */
import type { AxiosInstance } from 'axios';

import { currentLanguage } from '@/lib/i18n/i18n';
import { readToken } from '@/lib/store/token';

import { isPublicEndpoint } from './paths';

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
