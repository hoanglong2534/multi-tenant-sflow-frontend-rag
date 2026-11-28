/** Bộ điều hợp HTTP của hồ sơ cá nhân. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { MyProfile } from '../types/profile';

import type { ProfileApi } from './profileApi';

/** Bộ điều hợp HTTP của cổng hồ sơ cá nhân — gọi máy chủ thật. */
export const profileHttpApi: ProfileApi = {
  getProfile: () => http.get<MyProfile>('EP-04-16', apiPaths.tenant('/profile')),
  updateProfile: (input) => http.put<MyProfile>('EP-04-17', apiPaths.tenant('/profile'), input),
  uploadAvatar: (file) => {
    const body = new FormData();
    body.append('file', file);
    return http.put<{ avatarUrl: string }>('EP-04-18', apiPaths.tenant('/profile/avatar'), body);
  },
  deleteAvatar: () => http.delete<void>('EP-04-19', apiPaths.tenant('/profile/avatar')),
};
