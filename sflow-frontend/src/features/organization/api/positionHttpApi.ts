/** Bộ điều hợp HTTP của chức danh. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { PositionRow, PositionSaveResult } from '../types/organization';

import type { PositionApi } from './positionApi';

/** Bộ điều hợp HTTP của cổng chức danh — gọi máy chủ thật. */
export const positionHttpApi: PositionApi = {
  listPositions: ({ departmentId, ...page }) =>
    http.getPage<PositionRow>('EP-05-12', apiPaths.tenant('/positions'), {
      params: toPageParams(page, { departmentId: departmentId === undefined ? undefined : String(departmentId) }),
    }),
  createPosition: (input) => http.post<PositionSaveResult>('EP-05-13', apiPaths.tenant('/positions'), input),
  updatePosition: (id, input) => http.put<PositionSaveResult>('EP-05-14', apiPaths.tenant(`/positions/${id}`), input),
  deletePosition: (id) => http.delete<void>('EP-05-15', apiPaths.tenant(`/positions/${id}`)),
};
