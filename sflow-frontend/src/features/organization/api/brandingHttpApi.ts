/** Bộ điều hợp HTTP của nhận diện doanh nghiệp. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { BrandingSaveResult, BrandingSettings } from '../types/branding';

import type { BrandingApi } from './brandingApi';

/** Bộ điều hợp HTTP của cổng nhận diện doanh nghiệp — gọi máy chủ thật. */
export const brandingHttpApi: BrandingApi = {
  getBranding: () => http.get<BrandingSettings>('EP-05-38', apiPaths.tenantDirect('/orgs/branding')),
  saveBranding: (input) => http.put<BrandingSaveResult>('EP-05-39', apiPaths.tenantDirect('/orgs/branding'), input),
  uploadLogo: (file) => {
    const body = new FormData();
    body.append('file', file);
    return http.put<{ logoUrl: string }>('EP-05-40', apiPaths.tenantDirect('/orgs/branding/logo'), body);
  },
  resetBranding: async () => {
    await http.delete<void>('EP-05-41', apiPaths.tenantDirect('/orgs/branding'));
    // Xoá trả `data: null` — đọc lại cấu hình để trang hiện đúng trạng thái mặc định
    return http.get<BrandingSettings>('EP-05-38', apiPaths.tenantDirect('/orgs/branding'));
  },
};
