/**
 * Cổng báo cáo doanh nghiệp: bảng điều khiển cộng dồn theo quyền, báo cáo đơn và xuất tệp báo cáo đơn. Phạm vi số liệu do máy chủ quyết theo quyền xem đơn của người gọi.
 */
import type { DownloadedFile } from '@/lib/api/download';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { TenantDashboard, TicketReport, TicketReportQuery } from '../types/tenantReport';

import { tenantReportHttpApi } from './tenantReportHttpApi';

/** Các lời gọi báo cáo mà giao diện doanh nghiệp cần. */
export interface TenantReportApi {
  /**
   * Bảng điều khiển — chỉ gồm các khối người gọi có quyền.
   * @param departmentId đơn vị đang xem khi phụ trách nhiều đơn vị; `null` = đơn vị đầu tiên.
   */
  getDashboard(departmentId: number | null): Promise<TenantDashboard>;
  /** Báo cáo đơn; gói tắt mô-đun báo cáo → 403, đơn vị ngoài phạm vi → 403. */
  getTicketReport(query: TicketReportQuery): Promise<TicketReport>;
  /** Xuất báo cáo đơn đúng bộ lọc đang xem — cần quyền xuất báo cáo. */
  exportTicketReport(query: TicketReportQuery): Promise<DownloadedFile>;
}

/** Cổng báo cáo doanh nghiệp — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const tenantReportApi = selectAdapter<TenantReportApi>(tenantReportHttpApi, () =>
  import('@/testing/mocks/tenantReportMockApi').then((m) => m.tenantReportMockApi),
);
