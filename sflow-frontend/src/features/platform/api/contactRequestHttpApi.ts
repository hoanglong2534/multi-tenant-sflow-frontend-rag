/** Bộ điều hợp HTTP của yêu cầu tư vấn (khu quản trị nền tảng). */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { ContactRequestRow } from '../types/contactRequest';

import type { ContactRequestApi } from './contactRequestApi';

/** Bộ điều hợp HTTP của yêu cầu tư vấn — gọi máy chủ thật. */
export const contactRequestHttpApi: ContactRequestApi = {
  listContactRequests: ({ status, ...page }) =>
    http.getPage<ContactRequestRow>('EP-03-59', apiPaths.admin('/contact-requests'), { params: toPageParams(page, { status }) }),
  getContactRequest: (id) => http.get<ContactRequestRow>('EP-03-60', apiPaths.admin(`/contact-requests/${id}`)),
  updateContactRequest: (id, input) => http.put<ContactRequestRow>('EP-03-61', apiPaths.admin(`/contact-requests/${id}`), input),
};
