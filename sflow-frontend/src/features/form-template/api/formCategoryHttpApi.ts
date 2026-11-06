/** Bộ điều hợp HTTP của lĩnh vực mẫu đơn. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { FormCategory } from '../types/form';

import type { FormCategoryApi } from './formCategoryApi';

const CATEGORIES_PATH = '/forms/categories';

/** Bộ điều hợp HTTP của cổng lĩnh vực mẫu đơn — gọi máy chủ thật. */
export const formCategoryHttpApi: FormCategoryApi = {
  listCategories: () => http.getList<FormCategory>('EP-06-01', apiPaths.tenant(CATEGORIES_PATH)),
  createCategory: (input) => http.post<FormCategory>('EP-06-02', apiPaths.tenant(CATEGORIES_PATH), input),
  updateCategory: (id, { categoryName, icon, description }) =>
    http.put<FormCategory>('EP-06-03', apiPaths.tenant(`${CATEGORIES_PATH}/${id}`), { categoryName, icon, description }),
  reorderCategories: (orderedIds) => http.put<FormCategory[]>('EP-06-04', apiPaths.tenant(`${CATEGORIES_PATH}/order`), { orderedIds }),
  deleteCategory: (id) => http.delete<void>('EP-06-05', apiPaths.tenant(`${CATEGORIES_PATH}/${id}`)),
};
