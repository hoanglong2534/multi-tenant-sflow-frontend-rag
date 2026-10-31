/** Bộ điều hợp HTTP của khoá mô hình ngôn ngữ và mức dùng trợ lý — gọi máy chủ thật. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { AiKeyConfig, AiKeyTestResult, AiUsage } from '../types/aiConfig';

import type { AiConfigApi } from './aiConfigApi';

const CONFIG_PATH = apiPaths.tenant('/assistant/config');

/** Bộ điều hợp HTTP của cổng khoá mô hình ngôn ngữ. */
export const aiConfigHttpApi: AiConfigApi = {
  getConfig: () => http.get<AiKeyConfig>('EP-11-10', CONFIG_PATH),
  saveKey: (apiKey) => http.put<AiKeyConfig>('EP-11-11', CONFIG_PATH, { apiKey }),
  removeKey: () => http.delete<AiKeyConfig>('EP-11-12', CONFIG_PATH),
  testKey: (apiKey) =>
    http.post<AiKeyTestResult>(
      'EP-11-13',
      apiPaths.tenant('/assistant/config/test'),
      apiKey ? { apiKey } : {},
    ),
  // Mã điểm cuối giữ chỗ ở tài liệu quyết định trợ lý, chưa có trong tài liệu API — đang chờ duyệt (EP-11-21)
  getUsage: (month) =>
    http.get<AiUsage>('EP-11-21', apiPaths.tenant('/assistant/usage'), {
      params: month ? { month } : undefined,
    }),
};
