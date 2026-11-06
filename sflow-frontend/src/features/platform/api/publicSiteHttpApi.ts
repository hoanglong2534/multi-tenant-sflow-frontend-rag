/** Bộ điều hợp HTTP của trang giới thiệu công khai. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { PublicPackage } from '../types/contactRequest';

import type { PublicSiteApi } from './publicSiteApi';

/** Bộ điều hợp HTTP của trang giới thiệu — gọi máy chủ thật. */
export const publicSiteHttpApi: PublicSiteApi = {
  listPublicPackages: () => http.getList<PublicPackage>('EP-03-57', apiPaths.publicSite('/packages')),
  async submitContactRequest(input) {
    await http.post<unknown>('EP-03-58', apiPaths.publicSite('/contact-requests'), input);
  },
};
