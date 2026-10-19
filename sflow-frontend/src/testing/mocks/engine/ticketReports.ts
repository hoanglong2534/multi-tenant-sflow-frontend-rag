/**
 * Gom số liệu cho hai báo cáo đơn của doanh nghiệp ("máy chủ mock"): báo cáo đơn theo đơn vị, lĩnh vực, trạng thái, mẫu đơn
 * và báo cáo thời gian xử lý theo người xử lý, phân bố thời gian. Chỉ tính, không ghi gì. Không thống kê theo số thứ tự
 * bước — các đơn có số bước khác nhau do điều kiện áp dụng, "bước 2" của hai đơn không cùng nghĩa.
 */
import type { AssigneeRow, ProcessingReport, ReportGroupCount, TicketReport, TicketReportFormRow, TicketReportOptions } from '@/features/report/types/tenantReport';
import { PROCESSING_DURATION_BUCKETS, type TicketStatus } from '@/types/enums';

import type { MockFormTemplate, MockTicket, MockTicketStep, TenantDb } from '../model';
import { dayOfIso, isDayInRange, percentOf } from '../reportCommon';

import { durationBucketOf, ticketDurationHours } from './ticketFilters';
import { creatorDepartmentOf } from './ticketScope';

const HOUR_MS = 3_600_000;
/** Nhãn nhóm của đơn mà người gửi chưa xếp đơn vị / mẫu đơn chưa phân loại. */
const UNASSIGNED_LABEL = { department: 'Chưa xếp đơn vị', category: 'Chưa phân loại' };
/** Các trạng thái của đơn đã gửi (không có nháp), theo thứ tự hiện. */
const SUBMITTED_STATUSES: Exclude<TicketStatus, 'DRAFT'>[] = ['PENDING', 'REVISION_REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RECALLED'];

/** Mẫu đơn (phiên bản) của đơn. */
function formOf(db: TenantDb, ticket: MockTicket): MockFormTemplate | undefined {
  return db.formTemplates.find((form) => form.id === ticket.formId);
}

/** Phiên bản mới nhất của mỗi mã mẫu đơn. */
function latestVersionByCode(db: TenantDb): Map<string, MockFormTemplate> {
  const latest = new Map<string, MockFormTemplate>();
  for (const form of db.formTemplates) {
    const current = latest.get(form.formCode);
    if (!current || form.version > current.version) latest.set(form.formCode, form);
  }
  return latest;
}

/** Trung bình của một dãy số; dãy rỗng → `null`. */
function averageOf(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Đếm theo nhóm, nhiều nhất trước. `keyOf` trả khoá nhóm (`null` = chưa xếp), `nameOf` tên nhóm. */
function countGroups(tickets: MockTicket[], keyOf: (ticket: MockTicket) => number | null, nameOf: (id: number | null) => string): ReportGroupCount[] {
  const counts = new Map<number | null, number>();
  for (const ticket of tickets) {
    const key = keyOf(ticket);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([id, count]) => ({ id, name: nameOf(id), count })).sort((a, b) => b.count - a.count);
}

/** Lựa chọn ô lọc: mọi lĩnh vực, mỗi mã mẫu đơn đã từng xuất bản một dòng (tên bản mới nhất). */
export function reportOptionsOf(db: TenantDb): TicketReportOptions {
  const forms = [...latestVersionByCode(db).values()]
    .filter((latest) => db.formTemplates.some((form) => form.formCode === latest.formCode && form.status !== 'DRAFT'))
    .map((form) => ({ formCode: form.formCode, formName: form.formName, formId: form.id, categoryId: form.categoryId }))
    .sort((a, b) => a.formName.localeCompare(b.formName, 'vi'));
  const categories = db.formCategories.map((category) => ({ id: category.id, name: category.categoryName }));
  return { categories, forms };
}

/** Một dòng bảng theo mẫu đơn. */
function formRowOf(db: TenantDb, latest: MockFormTemplate, tickets: MockTicket[]): TicketReportFormRow {
  const count = (status: TicketStatus) => tickets.filter((ticket) => ticket.status === status).length;
  const approved = count('APPROVED');
  const rejected = count('REJECTED');
  const durations = tickets.map(ticketDurationHours).filter((hours): hours is number => hours !== null);
  const category = db.formCategories.find((candidate) => candidate.id === latest.categoryId);
  return {
    formCode: latest.formCode,
    formName: latest.formName,
    formId: latest.id,
    categoryName: category?.categoryName ?? null,
    total: tickets.length,
    approved,
    running: count('PENDING') + count('REVISION_REQUESTED'),
    rejected,
    rejectRate: percentOf(rejected, approved + rejected),
    avgHours: averageOf(durations),
  };
}

/**
 * Báo cáo đơn từ các đơn đã lọc (đúng phạm vi, đúng bộ lọc — cùng hàm với danh sách đơn).
 * @param scope phạm vi số liệu để giao diện chọn câu trạng thái rỗng.
 */
export function buildTicketReport(db: TenantDb, tickets: MockTicket[], scope: TicketReport['scope']): TicketReport {
  const byStatus = Object.fromEntries(SUBMITTED_STATUSES.map((status) => [status, 0])) as TicketReport['byStatus'];
  for (const ticket of tickets) {
    if (ticket.status !== 'DRAFT') byStatus[ticket.status] += 1;
  }
  const departmentName = (id: number | null) => db.departments.find((department) => department.id === id)?.name ?? UNASSIGNED_LABEL.department;
  const categoryName = (id: number | null) => db.formCategories.find((category) => category.id === id)?.categoryName ?? UNASSIGNED_LABEL.category;
  const latest = latestVersionByCode(db);
  const ticketsByCode = new Map<string, MockTicket[]>();
  for (const ticket of tickets) {
    const code = formOf(db, ticket)?.formCode;
    if (!code) continue;
    ticketsByCode.set(code, [...(ticketsByCode.get(code) ?? []), ticket]);
  }
  const byForm = [...ticketsByCode.entries()]
    .flatMap(([code, list]) => {
      const form = latest.get(code);
      return form ? [formRowOf(db, form, list)] : [];
    })
    .sort((a, b) => b.total - a.total || a.formName.localeCompare(b.formName, 'vi'));
  return {
    scope,
    total: tickets.length,
    byStatus,
    byDepartment: countGroups(tickets, (ticket) => creatorDepartmentOf(db, ticket), departmentName),
    byCategory: countGroups(tickets, (ticket) => formOf(db, ticket)?.categoryId ?? null, categoryName),
    byForm,
    options: reportOptionsOf(db),
  };
}

/** Số giờ một bước được giữ, từ lúc bắt đầu tới lúc xong. */
function holdHours(step: MockTicketStep): number {
  return (Date.parse(step.completedAt ?? '') - Date.parse(step.startedAt ?? '')) / HOUR_MS;
}

/** `true` khi bước xong sau hạn. */
function isLate(step: MockTicketStep): boolean {
  return step.dueDate !== null && step.completedAt !== null && step.completedAt > step.dueDate;
}

/** Một dòng theo người xử lý từ các bước người đó đã xử lý xong. */
function assigneeRowOf(db: TenantDb, userId: number, steps: MockTicketStep[]): AssigneeRow {
  const user = db.users.find((candidate) => candidate.id === userId);
  const department = db.departments.find((candidate) => candidate.id === user?.departmentId);
  const overdueCount = steps.filter(isLate).length;
  const onBehalfIds = new Set(steps.map((step) => step.delegatedFromUserId).filter((id): id is number => id !== null));
  const onBehalfOf = [...onBehalfIds].map((id) => db.users.find((candidate) => candidate.id === id)?.fullName ?? `#${id}`);
  return {
    userId,
    fullName: user?.fullName ?? `#${userId}`,
    departmentName: department?.name ?? null,
    stepCount: steps.length,
    avgHoldHours: averageOf(steps.map(holdHours)) ?? 0,
    overdueCount,
    overdueRate: percentOf(overdueCount, steps.length) ?? 0,
    onBehalfOf,
  };
}

/**
 * Báo cáo thời gian xử lý.
 * @param tickets đơn trong phạm vi, đã lọc đơn vị và mẫu đơn (chưa lọc ngày).
 * @param from ngày đầu `yyyy-MM-dd`: số tổng hợp, phân bố tính trên đơn kết thúc trong khoảng; bảng người xử lý tính trên
 *   bước hoàn tất trong khoảng.
 */
export function buildProcessingReport(db: TenantDb, tickets: MockTicket[], from: string, to: string): Omit<ProcessingReport, 'options'> {
  const finished = tickets.filter((ticket) => isDayInRange(dayOfIso(ticket.completedAt), from, to));
  const durations = finished.map(ticketDurationHours).filter((hours): hours is number => hours !== null);
  const ticketIds = new Set(tickets.map((ticket) => ticket.id));
  const stepsByUser = new Map<number, MockTicketStep[]>();
  for (const step of db.ticketSteps) {
    const isCounted = step.status === 'DONE' && step.assigneeUserId !== null && step.startedAt !== null && ticketIds.has(step.ticketId);
    if (!isCounted || !isDayInRange(dayOfIso(step.completedAt), from, to)) continue;
    const userId = step.assigneeUserId as number;
    stepsByUser.set(userId, [...(stepsByUser.get(userId) ?? []), step]);
  }
  const byAssignee = [...stepsByUser.entries()]
    .map(([userId, steps]) => assigneeRowOf(db, userId, steps))
    .sort((a, b) => b.overdueRate - a.overdueRate || b.stepCount - a.stepCount);
  return {
    summary: {
      avgTicketHours: averageOf(durations),
      completedCount: finished.length,
      rejectRate: percentOf(finished.filter((ticket) => ticket.status === 'REJECTED').length, finished.length),
      revisionRate: percentOf(finished.filter((ticket) => ticket.revisionCount > 0).length, finished.length),
    },
    byAssignee,
    distribution: PROCESSING_DURATION_BUCKETS.map((bucket) => ({ bucket, count: finished.filter((ticket) => durationBucketOf(ticket) === bucket).length })),
  };
}
