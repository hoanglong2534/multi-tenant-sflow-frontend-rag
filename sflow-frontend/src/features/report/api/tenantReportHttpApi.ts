/** Bộ điều hợp HTTP của báo cáo doanh nghiệp: bảng điều khiển, báo cáo đơn, báo cáo thời gian xử lý. */
import { http, isObject, requireShape } from '@/lib/api/http';
import { toFilterParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  ProcessingReport,
  ProcessingReportQuery,
  TenantDashboard,
  TicketReport,
  TicketReportQuery,
} from '../types/tenantReport';

import type { TenantReportApi } from './tenantReportApi';

/** Tham số của báo cáo đơn. */
function ticketReportParams({ from, to, departmentId, categoryId, formCode, status }: TicketReportQuery) {
  return toFilterParams({
    from,
    to,
    departmentId: departmentId?.map(String),
    categoryId: categoryId?.map(String),
    formCode,
    status,
  });
}

/** Tham số của báo cáo thời gian xử lý. */
function processingParams({ from, to, departmentId, formCode }: ProcessingReportQuery) {
  return toFilterParams({ from, to, departmentId: departmentId?.map(String), formCode });
}

/** Báo cáo đơn có đủ các khối trang đọc (tổng theo trạng thái, các bảng nhóm, lựa chọn bộ lọc). */
function isTicketReport(value: unknown): boolean {
  return (
    isObject(value) &&
    isObject(value.byStatus) &&
    Array.isArray(value.byDepartment) &&
    Array.isArray(value.byCategory) &&
    Array.isArray(value.byForm) &&
    isObject(value.options)
  );
}

/** Báo cáo thời gian xử lý có đủ các khối trang đọc. */
function isProcessingReport(value: unknown): boolean {
  return (
    isObject(value) &&
    isObject(value.summary) &&
    Array.isArray(value.byAssignee) &&
    Array.isArray(value.distribution) &&
    isObject(value.options)
  );
}

/** Bộ điều hợp HTTP của cổng báo cáo doanh nghiệp — gọi máy chủ thật. */
export const tenantReportHttpApi: TenantReportApi = {
  getDashboard: (departmentId) =>
    http.get<TenantDashboard>('EP-10-06', apiPaths.tenantDirect('/reports/dashboard'), {
      params: toFilterParams({ departmentId: departmentId === null ? undefined : String(departmentId) }),
    }),
  async getTicketReport(query) {
    const report = await http.get<TicketReport>('EP-10-07', apiPaths.tenantDirect('/reports/tickets'), {
      params: ticketReportParams(query),
    });
    return requireShape('EP-10-07', report, isTicketReport);
  },
  exportTicketReport: (query) =>
    http.download(
      'EP-10-08',
      apiPaths.tenantDirect('/reports/tickets/export'),
      `bao-cao-don-${query.from}-${query.to}.xlsx`,
      {
        params: ticketReportParams(query),
      },
    ),
  async getProcessingReport(query) {
    const report = await http.get<ProcessingReport>('EP-10-09', apiPaths.tenantDirect('/reports/processing-time'), {
      params: processingParams(query),
    });
    return requireShape('EP-10-09', report, isProcessingReport);
  },
  exportProcessingReport: (query) =>
    http.download(
      'EP-10-10',
      apiPaths.tenantDirect('/reports/processing-time/export'),
      `thoi-gian-xu-ly-${query.from}-${query.to}.xlsx`,
      {
        params: processingParams(query),
      },
    ),
};
