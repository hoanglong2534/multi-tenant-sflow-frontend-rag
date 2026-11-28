/** Bộ điều hợp HTTP của cổng phiên: gọi các điểm cuối danh tính, đăng xuất, ngôn ngữ, quyền riêng tư. */
import type { PlatformMeResponse, TenantMeResponse, UpdateLanguageRequest } from '@/types/session';

import { http } from './http';
import { apiPaths } from './paths';
import type { SessionApi } from './sessionApi';

/** Cổng phiên gọi API thật. */
export const sessionHttpApi: SessionApi = {
  getPlatformMe: () => http.get<PlatformMeResponse>('EP-04-07', apiPaths.admin('/me')),
  getTenantMe: () => http.get<TenantMeResponse>('EP-04-15', apiPaths.tenant('/me')),
  async logout(scope) {
    if (scope === 'PLATFORM') await http.post<null>('EP-04-02', apiPaths.admin('/auth/logout'));
    else await http.post<null>('EP-04-10', apiPaths.tenant('/auth/logout'));
  },
  async updateLanguage(language) {
    const body: UpdateLanguageRequest = { language };
    await http.put<unknown>('EP-04-20', apiPaths.tenant('/profile/language'), body);
  },
  async acknowledgePrivacyNotice() {
    await http.post<unknown>('EP-04-21', apiPaths.tenant('/profile/privacy-notice-ack'));
  },
};
