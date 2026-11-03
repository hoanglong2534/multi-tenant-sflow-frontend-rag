/** Bộ điều hợp HTTP của báo cáo nền tảng: bảng điều khiển, doanh thu, tăng trưởng doanh nghiệp. */
import { http } from '@/lib/api/http';
import { toFilterParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  GrowthQuery,
  GrowthReport,
  PlatformDashboard,
  RevenueQuery,
  RevenueReport,
} from '../types/platformReport';

import type { PlatformReportApi } from './platformReportApi';

/** Tham số của báo cáo doanh thu. */
function revenueParams({ from, to, packageId, month }: RevenueQuery) {
  return toFilterParams({ from, to, packageId: packageId?.map(String), month });
}

/** Tham số của báo cáo tăng trưởng. */
function growthParams({ from, to, packageId }: GrowthQuery) {
  return toFilterParams({ from, to, packageId: packageId?.map(String) });
}

/** Bộ điều hợp HTTP của cổng báo cáo nền tảng — gọi máy chủ thật. */
export const platformReportHttpApi: PlatformReportApi = {
  getDashboard: ({ from, to }) =>
    http.get<PlatformDashboard>('EP-10-01', apiPaths.platformReports('/dashboard'), {
      params: toFilterParams({ period: 'MONTH', from, to }),
    }),
  getRevenue: (query) =>
    http.get<RevenueReport>('EP-10-02', apiPaths.platformReports('/revenue'), {
      params: revenueParams(query),
    }),
  exportRevenue: (query) =>
    http.download(
      'EP-10-03',
      apiPaths.platformReports('/revenue/export'),
      `doanh-thu-${query.from}-${query.to}.xlsx`,
      { params: revenueParams(query) },
    ),
  getGrowth: (query) =>
    http.get<GrowthReport>('EP-10-04', apiPaths.platformReports('/growth'), {
      params: growthParams(query),
    }),
  exportGrowth: (query) =>
    http.download(
      'EP-10-05',
      apiPaths.platformReports('/growth/export'),
      `tang-truong-${query.from}-${query.to}.xlsx`,
      { params: growthParams(query) },
    ),
};
