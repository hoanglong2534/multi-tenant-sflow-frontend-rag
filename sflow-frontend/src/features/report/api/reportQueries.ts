/**
 * Hook dữ liệu của bảng điều khiển và báo cáo (nền tảng, doanh nghiệp). Số liệu báo cáo đổi theo mọi thao tác ở trang khác
 * nên luôn tải lại khi mở trang; đổi bộ lọc vẫn giữ số cũ trên màn trong lúc tải.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { REFRESH_ON_RETURN } from '@/lib/query/queryClient';
import { queryKeys } from '@/lib/query/queryKeys';

import type { PlatformDashboardQuery, RevenueQuery } from '../types/platformReport';
import type { TicketReportQuery } from '../types/tenantReport';

import { platformReportApi, type PlatformReportApi } from './platformReportApi';
import { tenantReportApi, type TenantReportApi } from './tenantReportApi';

/** Số liệu báo cáo coi là cũ ngay — mở lại trang là tải lại. */
const ALWAYS_STALE = 0;

/** Bảng điều khiển nền tảng của một kỳ. */
export function usePlatformDashboard(query: PlatformDashboardQuery) {
  return useQuery({
    queryKey: queryKeys.reports.platformDashboard(query),
    queryFn: () => platformReportApi.getDashboard(query),
    placeholderData: keepPreviousData,
    staleTime: ALWAYS_STALE,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Báo cáo doanh thu.
 * @param enabled `false` khi bộ lọc đang sai — không gọi máy chủ.
 */
export function useRevenueReport(query: RevenueQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.revenue(query),
    queryFn: () => platformReportApi.getRevenue(query),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: ALWAYS_STALE,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Bảng điều khiển doanh nghiệp.
 * @param departmentId đơn vị đang xem; `null` = đơn vị đầu tiên người xem phụ trách.
 */
export function useTenantDashboard(departmentId: number | null) {
  return useQuery({
    queryKey: queryKeys.reports.tenantDashboard(departmentId),
    queryFn: () => tenantReportApi.getDashboard(departmentId),
    ...REFRESH_ON_RETURN,
    placeholderData: keepPreviousData,
    staleTime: ALWAYS_STALE,
    meta: { errorMode: 'inline' },
  });
}

/** Báo cáo đơn; `enabled = false` khi khoảng ngày đang sai. */
export function useTicketReport(query: TicketReportQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.tickets(query),
    queryFn: () => tenantReportApi.getTicketReport(query),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: ALWAYS_STALE,
    meta: { errorMode: 'inline' },
  });
}

/** Xuất ra tệp theo đúng bộ lọc đang xem — nút Xuất của trang gọi hàm này. */
export const exportRevenue: PlatformReportApi['exportRevenue'] = (...args) =>
  platformReportApi.exportRevenue(...args);

/** Xuất ra tệp theo đúng bộ lọc đang xem — nút Xuất của trang gọi hàm này. */
export const exportTicketReport: TenantReportApi['exportTicketReport'] = (...args) =>
  tenantReportApi.exportTicketReport(...args);
