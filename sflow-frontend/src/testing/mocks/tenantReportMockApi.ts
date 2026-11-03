/**
 * Bộ điều hợp MOCK của báo cáo doanh nghiệp — cùng giao diện TenantReportApi, cùng hành vi máy chủ thật: bảng điều khiển chỉ
 * gồm khối người gọi có quyền (khối không đủ quyền không có trong phản hồi); hai báo cáo tính trong phạm vi xem đơn — xem
 * mọi đơn thì toàn doanh nghiệp, xem đơn đơn vị thì các đơn vị mình thật sự làm trưởng, đơn vị ngoài phạm vi → 403. Gói tắt
 * mô-đun báo cáo → 403 cho hai báo cáo (bảng điều khiển không bị chặn). Phạm vi và bộ lọc dùng chung hàm với danh sách đơn.
 */
import type { TenantReportApi } from '@/features/report/api/tenantReportApi';
import type {
  DashboardMyTicket,
  DashboardRequest,
  DashboardWorkItem,
  ProcessingReportQuery,
  SetupTask,
  TenantDashboard,
  TicketReport,
  TicketReportQuery,
} from '@/features/report/types/tenantReport';
import type { TicketListQuery } from '@/features/ticket/types/ticket';
import type { EndpointCode } from '@/lib/api/envelope';
import type { PermissionCode } from '@/config/permissions';
import { QUOTA_KEYS, type ProcessingDurationBucket } from '@/types/enums';

import { mayResolveMany } from './engine/candidateResolver';
import { applyTicketFilters, managedTickets, ticketsInScope } from './engine/ticketFilters';
import { currentStepOf, MAX_REVISIONS } from './engine/ticketFlow';
import { transferDeciderOf } from './engine/ticketPeople';
import { ticketQuotaOf } from './engine/ticketQuota';
import { buildProcessingReport, buildTicketReport, reportOptionsOf } from './engine/ticketReports';
import { creatorDepartmentOf, departmentWithChildren, managedDepartmentTree, overdueOf } from './engine/ticketScope';
import { requireModule, requirePermission } from './guard';
import { currentMonth, delay, fail } from './mockServer';
import type { MockTenant, MockTicket, MockUser, TenantDb } from './model';
import { usageMetricsOf, usageOf } from './platformContext';
import { isListed, isTenantAdmin, permissionsOf } from './rbac';
import { monthOfIso, requireDayRange, toSectionedXlsxFile } from './reportCommon';
import { packageOf, tenantModules, tenantSession } from './tenantContext';
import { formOf, STATUS_LABELS } from './ticketView';

/** Số dòng của mỗi danh sách trên bảng điều khiển. */
const DASHBOARD_LIST_SIZE = 5;
/** Khoảng tối đa của hai báo cáo doanh nghiệp, tháng. */
const MAX_REPORT_MONTHS = 24;
/** Quá mức này (phần trăm) là hạn mức đã vượt. */
const FULL_PERCENT = 100;
/** Nhãn tiếng Việt của bốn khoảng thời gian xử lý — tiêu đề dòng tệp xuất. */
const BUCKET_LABELS: Record<ProcessingDurationBucket, string> = {
  UNDER_1D: 'Dưới 1 ngày',
  D1_TO_3: '1–3 ngày',
  D3_TO_7: '3–7 ngày',
  OVER_7D: 'Trên 7 ngày',
};

// ─── Bảng điều khiển ───

/** Mức hạn của một đơn đang chờ — chỉ đơn đang chờ xử lý mới có hạn. */
function deadlineOf(db: TenantDb, ticket: MockTicket, now: number): DashboardWorkItem['deadline'] {
  return ticket.status === 'PENDING' ? overdueOf(db, ticket, now) : null;
}

/** Quá hạn trước, rồi hạn gần nhất trước; việc không đặt hạn xuống cuối. */
function byUrgency(a: DashboardWorkItem, b: DashboardWorkItem): number {
  const overdueA = a.deadline === 'OVERDUE' ? 0 : 1;
  const overdueB = b.deadline === 'OVERDUE' ? 0 : 1;
  if (overdueA !== overdueB) return overdueA - overdueB;
  return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
}

/** Khối việc chờ tôi xử lý — cùng tập đơn với mục "Chờ tôi xử lý" của danh sách đơn. */
function mineBlock(endpoint: EndpointCode, db: TenantDb, user: MockUser, now: number): TenantDashboard['mine'] {
  const tickets = ticketsInScope(endpoint, db, user, 'assigned', {});
  const items = tickets.map((ticket): DashboardWorkItem => {
    const step = currentStepOf(db, ticket);
    const creator = db.users.find((candidate) => candidate.id === ticket.creatorUserId);
    return {
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode ?? '',
      formName: formOf(db, ticket).formName,
      creatorName: creator?.fullName ?? '',
      stepName: step?.stepName ?? '',
      dueDate: step?.dueDate ?? null,
      deadline: deadlineOf(db, ticket, now),
    };
  });
  items.sort(byUrgency);
  return {
    pendingCount: items.length,
    overdueCount: items.filter((item) => item.deadline === 'OVERDUE').length,
    items: items.slice(0, DASHBOARD_LIST_SIZE),
  };
}

/** Khối đơn tôi gửi. */
function myTicketsBlock(db: TenantDb, user: MockUser): NonNullable<TenantDashboard['myTickets']> {
  const submitted = db.tickets.filter((ticket) => ticket.creatorUserId === user.id && ticket.status !== 'DRAFT');
  const latest = [...submitted].sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? '')).slice(0, DASHBOARD_LIST_SIZE);
  const items = latest.map(
    (ticket): DashboardMyTicket => ({
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode ?? '',
      formName: formOf(db, ticket).formName,
      status: ticket.status,
      stepName: currentStepOf(db, ticket)?.stepName ?? null,
      submittedAt: ticket.submittedAt ?? ticket.createdAt,
      revisionsLeft: Math.max(0, MAX_REVISIONS - ticket.revisionCount),
    }),
  );
  return {
    runningCount: submitted.filter((ticket) => ticket.status === 'PENDING').length,
    revisionCount: submitted.filter((ticket) => ticket.status === 'REVISION_REQUESTED').length,
    submittedTotal: submitted.length,
    items,
  };
}

/** Số nhân viên (chưa xoá) của một đơn vị, cả đơn vị con. */
function memberCountOf(db: TenantDb, departmentId: number): number {
  const scope = departmentWithChildren(db, departmentId);
  return db.users.filter((member) => isListed(member) && member.departmentId !== null && scope.has(member.departmentId)).length;
}

/**
 * Khối đơn vị tôi phụ trách; `undefined` khi người xem không làm trưởng đơn vị nào. Hỏi đơn vị mình không phụ trách → 403.
 */
function departmentBlock(endpoint: EndpointCode, db: TenantDb, user: MockUser, departmentId: number | null, now: number): TenantDashboard['department'] {
  const managed = db.departments.filter((department) => department.managerId === user.id);
  if (managed.length === 0) return undefined;
  if (departmentId !== null && !managedDepartmentTree(db, user.id).has(departmentId)) fail(endpoint, 403, 'MSG-30');
  const selectedId = departmentId ?? (managed[0]?.id as number);
  const scope = departmentWithChildren(db, selectedId);
  const tickets = db.tickets.filter((ticket) => {
    const department = creatorDepartmentOf(db, ticket);
    return ticket.status !== 'DRAFT' && department !== null && scope.has(department);
  });
  const overdue = tickets.filter((ticket) => deadlineOf(db, ticket, now) === 'OVERDUE');
  const overdueTickets = overdue
    .map((ticket) => {
      const step = currentStepOf(db, ticket);
      const assignee = db.users.find((candidate) => candidate.id === step?.assigneeUserId);
      return { ticketId: ticket.id, ticketCode: ticket.ticketCode ?? '', assigneeName: assignee?.fullName ?? null, dueDate: step?.dueDate ?? '' };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, DASHBOARD_LIST_SIZE);
  const thisMonth = currentMonth();
  return {
    departments: managed.map((department) => ({ id: department.id, name: department.name, memberCount: memberCountOf(db, department.id) })),
    selectedId,
    runningCount: tickets.filter((ticket) => ticket.status === 'PENDING' || ticket.status === 'REVISION_REQUESTED').length,
    overdueCount: overdue.length,
    completedThisMonth: tickets.filter((ticket) => ticket.completedAt !== null && monthOfIso(ticket.completedAt) === thisMonth).length,
    overdueTickets,
  };
}

/** Khối đề nghị chờ tôi quyết: xin chuyển việc (tôi là trưởng đơn vị gần nhất của người xin), đề nghị huỷ (tôi giữ bước). */
function requestsBlock(db: TenantDb, user: MockUser, canDecideTransfer: boolean, canDecideCancel: boolean): NonNullable<TenantDashboard['requests']> {
  const rows: DashboardRequest[] = [];
  const nameOf = (userId: number) => db.users.find((candidate) => candidate.id === userId)?.fullName ?? '';
  if (canDecideTransfer) {
    for (const request of db.ticketTransferRequests) {
      if (request.status !== 'PENDING') continue;
      const requester = db.users.find((candidate) => candidate.id === request.requesterUserId);
      const step = db.ticketSteps.find((candidate) => candidate.id === request.ticketStepId);
      const ticket = db.tickets.find((candidate) => candidate.id === step?.ticketId);
      if (!requester || !ticket || transferDeciderOf(db, requester)?.id !== user.id) continue;
      rows.push({ kind: 'TRANSFER', id: request.id, ticketId: ticket.id, ticketCode: ticket.ticketCode ?? '', requesterName: requester.fullName, createdAt: request.createdAt });
    }
  }
  if (canDecideCancel) {
    for (const request of db.ticketCancelRequests) {
      const ticket = db.tickets.find((candidate) => candidate.id === request.ticketId);
      const holdsStep = ticket?.status === 'PENDING' && currentStepOf(db, ticket)?.assigneeUserId === user.id;
      if (request.status !== 'PENDING' || !ticket || !holdsStep) continue;
      rows.push({ kind: 'CANCEL', id: request.id, ticketId: ticket.id, ticketCode: ticket.ticketCode ?? '', requesterName: nameOf(request.requesterUserId), createdAt: request.createdAt });
    }
  }
  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { total: rows.length, items: rows.slice(0, DASHBOARD_LIST_SIZE) };
}

/** Khối toàn doanh nghiệp — mỗi thẻ theo quyền tương ứng. */
function tenantBlock(db: TenantDb, tenant: MockTenant, has: (code: PermissionCode) => boolean): NonNullable<TenantDashboard['tenant']> {
  const block: NonNullable<TenantDashboard['tenant']> = {};
  if (has('USER_VIEW')) block.users = { used: db.users.filter(isListed).length, limit: packageOf(tenant).maxUsers };
  if (has('ORG_VIEW')) block.departmentCount = db.departments.length;
  const quota = ticketQuotaOf(tenant);
  block.ticketsThisMonth = { used: quota.used, limit: quota.limit };
  if (has('FORM_VIEW')) block.publishedForms = db.formTemplates.filter((form) => form.status === 'PUBLISHED').length;
  return block;
}

/** Sáu việc thiết lập ban đầu và đã làm chưa. */
function setupTasksOf(db: TenantDb): SetupTask[] {
  return [
    { key: 'levels', done: db.orgLevels.length > 1 },
    { key: 'departments', done: db.departments.length > 1 },
    { key: 'positions', done: db.positions.length > 0 },
    { key: 'forms', done: db.formTemplates.some((form) => form.status === 'PUBLISHED') },
    { key: 'workflows', done: db.workflows.some((workflow) => workflow.status === 'PUBLISHED') },
    { key: 'users', done: db.users.filter(isListed).length > 1 },
  ];
}

/** Khối cảnh báo cấu hình của quản trị doanh nghiệp. */
function configWarningsBlock(db: TenantDb, tenant: MockTenant, user: MockUser): NonNullable<TenantDashboard['configWarnings']> {
  // Đơn rơi về quản trị: bước hiện tại đã được chuyển về quản trị và vẫn đang ở tay tôi (chưa giao lại cho ai khác)
  const unresolvedTickets = db.tickets.flatMap((ticket) => {
    const step = currentStepOf(db, ticket);
    const isHeldByMe = ticket.status === 'PENDING' && step?.heldForAdmin === true && step.assigneeUserId === user.id;
    if (!isHeldByMe) return [];
    return [{ ticketId: ticket.id, ticketCode: ticket.ticketCode ?? '', stepName: step.stepName }];
  });
  const workflowsMissingRule = db.workflows
    .filter((workflow) => workflow.status !== 'ARCHIVED')
    .filter((workflow) =>
      db.workflowSteps.some((step) => step.workflowId === workflow.id && mayResolveMany(step.approverType) && step.assignmentRuleType === null),
    )
    .map((workflow) => ({ workflowId: workflow.id, workflowName: workflow.workflowName }));
  const usage = usageOf(tenant);
  const metrics = usage ? usageMetricsOf(packageOf(tenant), usage) : null;
  const quotaExceeded = metrics
    ? QUOTA_KEYS.flatMap((key) => {
        const metric = metrics[key];
        return metric.limit !== null && (metric.percent ?? 0) > FULL_PERCENT ? [{ key, used: metric.used, limit: metric.limit }] : [];
      })
    : [];
  return { unresolvedTickets, workflowsMissingRule, quotaExceeded, setup: setupTasksOf(db) };
}

// ─── Báo cáo ───

/**
 * Phạm vi báo cáo của người gọi. Xem mọi đơn → toàn doanh nghiệp; xem đơn đơn vị và đang làm trưởng → các đơn vị đó; không
 * thì 403 — tài liệu API cho người chỉ xem đơn của mình thấy đơn của mình, màn hình chặn hẳn (SCR-59).
 */
function reportScope(endpoint: EndpointCode, db: TenantDb, user: MockUser, departmentIds: number[] | undefined): { tickets: MockTicket[]; scope: TicketReport['scope'] } {
  const granted = permissionsOf(db, user);
  if (granted.includes('TICKET_VIEW_ALL')) return { tickets: ticketsInScope(endpoint, db, user, 'all', {}), scope: 'ALL' };
  const managed = managedDepartmentTree(db, user.id);
  if (!granted.includes('TICKET_VIEW_DEPT') || managed.size === 0) fail(endpoint, 403, 'MSG-30');
  if (departmentIds?.some((id) => !managed.has(id))) fail(endpoint, 403, 'MSG-30');
  return { tickets: managedTickets(db, user.id), scope: 'DEPARTMENT' };
}

/** Khoá mọi phiên bản của các mã mẫu đơn — bộ lọc danh sách đơn nhận khoá phiên bản và tự gom theo mã. */
function formIdsOfCodes(db: TenantDb, formCodes: string[] | undefined): number[] | undefined {
  if (!formCodes?.length) return undefined;
  return db.formTemplates.filter((form) => formCodes.includes(form.formCode)).map((form) => form.id);
}

/** Phiên, quyền, mô-đun, khoảng ngày của một lời gọi báo cáo. */
function reportSession(endpoint: EndpointCode, from: string, to: string, permission: PermissionCode) {
  const context = tenantSession(endpoint);
  requireModule(endpoint, context.tenant, 'report');
  requirePermission(endpoint, context.db, context.user, permission);
  requireDayRange(endpoint, from, to, MAX_REPORT_MONTHS);
  return context;
}

/** Đơn của báo cáo đơn: đúng phạm vi rồi đúng bộ lọc, gửi trong khoảng. */
function ticketReportTickets(endpoint: EndpointCode, db: TenantDb, user: MockUser, query: TicketReportQuery) {
  const { tickets, scope } = reportScope(endpoint, db, user, query.departmentId);
  const filter: TicketListQuery = {
    submittedFrom: query.from,
    submittedTo: query.to,
    departmentId: query.departmentId,
    categoryId: query.categoryId,
    formId: formIdsOfCodes(db, query.formCode),
    status: query.status,
  };
  return { tickets: applyTicketFilters(db, tickets, filter, Date.now()), scope };
}

/** Đơn của báo cáo thời gian xử lý: đúng phạm vi, đúng đơn vị, mẫu đơn (khoảng ngày lọc khi gom số). */
function processingTickets(endpoint: EndpointCode, db: TenantDb, user: MockUser, query: ProcessingReportQuery): MockTicket[] {
  const { tickets } = reportScope(endpoint, db, user, query.departmentId);
  return applyTicketFilters(db, tickets, { departmentId: query.departmentId, formId: formIdsOfCodes(db, query.formCode) }, Date.now());
}

/** Hiện số giờ ra chữ cho tệp xuất, một chữ số thập phân; `null` → ô trống. */
function hoursCell(hours: number | null): number | null {
  return hours === null ? null : Math.round(hours * 10) / 10;
}

/** Bộ điều hợp mock của cổng báo cáo doanh nghiệp. */
export const tenantReportMockApi: TenantReportApi = {
  async getDashboard(departmentId) {
    await delay();
    const endpoint = 'EP-10-06';
    const { db, user, tenant } = tenantSession(endpoint);
    const granted = new Set(permissionsOf(db, user));
    const has = (code: PermissionCode) => granted.has(code);
    const now = Date.now();
    const dashboard: TenantDashboard = { mine: mineBlock(endpoint, db, user, now) };
    if (has('TICKET_VIEW_OWN')) dashboard.myTickets = myTicketsBlock(db, user);
    if (has('TICKET_VIEW_DEPT')) {
      const block = departmentBlock(endpoint, db, user, departmentId, now);
      if (block) dashboard.department = block;
    }
    if (has('TICKET_REASSIGN') || has('TICKET_CANCEL')) dashboard.requests = requestsBlock(db, user, has('TICKET_REASSIGN'), has('TICKET_CANCEL'));
    if (has('TICKET_VIEW_ALL')) dashboard.tenant = tenantBlock(db, tenant, has);
    if (isTenantAdmin(db, user)) dashboard.configWarnings = configWarningsBlock(db, tenant, user);
    // Gói tắt mô-đun báo cáo thì không đưa đường vào hai trang báo cáo; bảng điều khiển vẫn trả bình thường
    if (has('REPORT_VIEW') && tenantModules(tenant).report) dashboard.reportLinks = true;
    return dashboard;
  },

  async getTicketReport(query) {
    await delay();
    const { db, user } = reportSession('EP-10-07', query.from, query.to, 'REPORT_VIEW');
    const { tickets, scope } = ticketReportTickets('EP-10-07', db, user, query);
    return buildTicketReport(db, tickets, scope);
  },

  async exportTicketReport(query) {
    await delay();
    const { db, user } = reportSession('EP-10-08', query.from, query.to, 'REPORT_EXPORT');
    const { tickets, scope } = ticketReportTickets('EP-10-08', db, user, query);
    const report = buildTicketReport(db, tickets, scope);
    const statusHeader = Object.keys(report.byStatus).map((status) => STATUS_LABELS[status as keyof typeof STATUS_LABELS]);
    return toSectionedXlsxFile(
      [
        { title: 'Tổng hợp', header: ['Từ ngày', 'Tới ngày', 'Tổng số đơn', ...statusHeader], rows: [[query.from, query.to, report.total, ...Object.values(report.byStatus)]] },
        { title: 'Theo đơn vị', header: ['Đơn vị', 'Số đơn'], rows: report.byDepartment.map((row) => [row.name, row.count]) },
        { title: 'Theo lĩnh vực', header: ['Lĩnh vực', 'Số đơn'], rows: report.byCategory.map((row) => [row.name, row.count]) },
        {
          title: 'Chi tiết theo mẫu đơn',
          header: ['Mã mẫu đơn', 'Mẫu đơn', 'Lĩnh vực', 'Tổng', 'Đã duyệt', 'Đang chạy', 'Bị từ chối', 'Tỷ lệ từ chối (%)', 'Thời gian TB (giờ)'],
          rows: report.byForm.map((row) => [row.formCode, row.formName, row.categoryName, row.total, row.approved, row.running, row.rejected, row.rejectRate, hoursCell(row.avgHours)]),
        },
      ],
      `bao-cao-don-${query.from}-${query.to}.xlsx`,
    );
  },

  async getProcessingReport(query) {
    await delay();
    const { db, user } = reportSession('EP-10-09', query.from, query.to, 'REPORT_VIEW');
    const tickets = processingTickets('EP-10-09', db, user, query);
    return { ...buildProcessingReport(db, tickets, query.from, query.to), options: { forms: reportOptionsOf(db).forms } };
  },

  async exportProcessingReport(query) {
    await delay();
    const { db, user } = reportSession('EP-10-10', query.from, query.to, 'REPORT_EXPORT');
    const report = buildProcessingReport(db, processingTickets('EP-10-10', db, user, query), query.from, query.to);
    const { summary } = report;
    return toSectionedXlsxFile(
      [
        {
          title: 'Tổng hợp',
          header: ['Từ ngày', 'Tới ngày', 'Số đơn đã kết thúc', 'Thời gian TB toàn đơn (giờ)', 'Tỷ lệ từ chối (%)', 'Tỷ lệ yêu cầu hiệu chỉnh (%)'],
          rows: [[query.from, query.to, summary.completedCount, hoursCell(summary.avgTicketHours), summary.rejectRate, summary.revisionRate]],
        },
        {
          title: 'Theo người xử lý',
          header: ['Người xử lý', 'Đơn vị', 'Số bước', 'TB giữ bước (giờ)', 'Số bước quá hạn', 'Tỷ lệ quá hạn (%)', 'Thay mặt'],
          rows: report.byAssignee.map((row) => [row.fullName, row.departmentName, row.stepCount, hoursCell(row.avgHoldHours), row.overdueCount, row.overdueRate, row.onBehalfOf.join('; ')]),
        },
        { title: 'Phân bố', header: ['Khoảng thời gian', 'Số đơn'], rows: report.distribution.map((row) => [BUCKET_LABELS[row.bucket], row.count]) },
      ],
      `thoi-gian-xu-ly-${query.from}-${query.to}.xlsx`,
    );
  },
};
