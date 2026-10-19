/**
 * Cổng báo cáo nền tảng: bảng điều khiển, báo cáo doanh thu, báo cáo tăng trưởng doanh nghiệp, xuất tệp hai báo cáo.
 * Chỉ quản trị viên nền tảng gọi được.
 */
import type { DownloadedFile } from '@/lib/api/download';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { GrowthQuery, GrowthReport, PlatformDashboard, PlatformDashboardQuery, RevenueQuery, RevenueReport } from '../types/platformReport';

import { platformReportHttpApi } from './platformReportHttpApi';

/** Các lời gọi báo cáo mà giao diện quản trị nền tảng cần. */
export interface PlatformReportApi {
  /** Số liệu của một kỳ cộng bốn danh sách cảnh báo hiện tại. */
  getDashboard(query: PlatformDashboardQuery): Promise<PlatformDashboard>;
  /** Báo cáo doanh thu — chỉ cộng hoá đơn đã thu; khoảng sai hoặc quá dài → 400. */
  getRevenue(query: RevenueQuery): Promise<RevenueReport>;
  /** Xuất báo cáo doanh thu đúng bộ lọc đang xem. */
  exportRevenue(query: RevenueQuery): Promise<DownloadedFile>;
  /** Báo cáo tăng trưởng doanh nghiệp theo tháng. */
  getGrowth(query: GrowthQuery): Promise<GrowthReport>;
  /** Xuất báo cáo tăng trưởng đúng bộ lọc đang xem. */
  exportGrowth(query: GrowthQuery): Promise<DownloadedFile>;
}

/** Cổng báo cáo nền tảng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const platformReportApi = selectAdapter<PlatformReportApi>(platformReportHttpApi, () =>
  import('@/testing/mocks/platformReportMockApi').then((m) => m.platformReportMockApi),
);
