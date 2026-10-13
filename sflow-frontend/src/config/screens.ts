/**
 * DANH MỤC 68 MÀN HÌNH của 02 §13.2 — một nguồn cho tuyến, menu, trang giữ chỗ và mọi liên kết chéo.
 * Không viết chuỗi đường dẫn rải rác trong feature: dựng bằng `pathOf()` (kế hoạch base §2.1).
 *
 * - `routes`: một màn có thể có nhiều tuyến (tạo mới / sửa; biến thể nền tảng / tenant của SCR-03, 04).
 *   Cây `public` dùng đường dẫn tuyệt đối; cây `admin` gắn sau `/admin`, cây `tenant` gắn sau `/t/:tenantCode`.
 * - `access`: điều kiện HIỂN THỊ ở trình duyệt — chỉ để trải nghiệm, thẩm quyền ở máy chủ (NFR-14).
 *   `anyOf` theo 02 §11.3; `tenantAdmin` cho hai chỗ kiểm theo vai trò (07 §1.6); `module` theo FR-75, 07 §1.11.
 * - Đường dẫn chi tiết là quyết định của tầng giao diện: tài liệu chỉ chốt tiền tố (04 §5.1) — nợ thiết kế #2.
 */
import type { ModuleCode } from './modules';
import type { PermissionCode } from './permissions';

export type Tree = 'public' | 'admin' | 'tenant';

/** Không gian tên i18n chứa `screens.<mã>` — theo module chủ (11 §11.1) */
export type ScreenNamespace =
  | 'common'
  | 'a_platform'
  | 'b_auth'
  | 'c_org'
  | 'd_form'
  | 'e_workflow'
  | 'f_ticket'
  | 'g_notify'
  | 'h_report'
  | 'i_assistant';

export type MenuGroup =
  // Phạm vi nền tảng — 02 §12.2
  | 'packages'
  | 'tenants'
  | 'finance'
  | 'operations'
  | 'platformReports'
  | 'platformSystem'
  // Phạm vi tenant — 02 §12.3
  | 'organization'
  | 'forms'
  | 'workflows'
  | 'tickets'
  | 'reports'
  | 'assistant'
  | 'system';

export interface ScreenRoute {
  tree: Tree;
  path: string;
}

export interface ScreenAccess {
  anyOf?: readonly PermissionCode[];
  tenantAdmin?: boolean;
  module?: ModuleCode;
}

export interface ScreenDef {
  code: ScreenCode;
  ns: ScreenNamespace;
  routes: readonly ScreenRoute[];
  access?: ScreenAccess;
  /** Mục menu: nhóm + thứ tự; không có = chỉ tới được từ màn khác */
  menu?: Partial<Record<'admin' | 'tenant', { group: MenuGroup | null; order: number }>>;
}

const pub = (path: string): ScreenRoute => ({ tree: 'public', path });
const adm = (path: string): ScreenRoute => ({ tree: 'admin', path });
const ten = (path: string): ScreenRoute => ({ tree: 'tenant', path });

export const SCREENS = {
  // ─── Nhóm 0 — Chung và xác thực ───
  'SCR-01': { ns: 'b_auth', routes: [pub('/login')] },
  'SCR-02': { ns: 'b_auth', routes: [pub('/t/:tenantCode/login')] },
  'SCR-03': { ns: 'b_auth', routes: [pub('/forgot-password'), pub('/t/:tenantCode/forgot-password')] },
  'SCR-04': { ns: 'b_auth', routes: [pub('/reset-password/:token'), pub('/t/:tenantCode/reset-password/:token')] },
  'SCR-05': {
    ns: 'b_auth',
    // Biến thể chủ động ở trong khung; biến thể bắt buộc toàn màn ở /first-login (02 SCR-05)
    routes: [adm('change-password'), ten('change-password'), adm('first-login/change-password'), ten('first-login/change-password')],
    menu: { admin: { group: 'platformSystem', order: 3 } },
  },
  'SCR-06': { ns: 'b_auth', routes: [ten('profile')] },
  'SCR-07': { ns: 'g_notify', routes: [adm('notifications'), ten('notifications')] },
  // SCR-08 là KHUNG (components/layout), không phải một tuyến
  'SCR-08': { ns: 'common', routes: [] },
  'SCR-09': { ns: 'common', routes: [pub('/status/:kind'), adm('status/:kind'), ten('status/:kind')] },

  // ─── Nhóm A — Quản trị nền tảng ───
  'SCR-10': { ns: 'h_report', routes: [adm('')], menu: { admin: { group: null, order: 0 } } },
  'SCR-11': { ns: 'a_platform', routes: [adm('packages')], menu: { admin: { group: 'packages', order: 1 } } },
  'SCR-12': { ns: 'a_platform', routes: [adm('packages/new'), adm('packages/:packageId/edit')] },
  'SCR-13': { ns: 'a_platform', routes: [adm('tenants')], menu: { admin: { group: 'tenants', order: 1 } } },
  'SCR-14': { ns: 'a_platform', routes: [adm('tenants/new')] },
  'SCR-15': { ns: 'a_platform', routes: [adm('tenants/:tenantId')] },
  'SCR-16': { ns: 'a_platform', routes: [adm('tenants/:tenantId/subscriptions')] },
  'SCR-17': { ns: 'a_platform', routes: [adm('invoices')], menu: { admin: { group: 'finance', order: 1 } } },
  'SCR-18': { ns: 'a_platform', routes: [adm('invoices/:invoiceId')] },
  // Ngoại lệ duy nhất bắc cầu hai phạm vi — mở từ MAIL-08, không có đường đi tiếp (04 §5.1)
  'SCR-19': { ns: 'a_platform', routes: [pub('/pay/:invoiceNo')] },
  'SCR-20': { ns: 'a_platform', routes: [pub('/pay/:invoiceNo/result')] },
  'SCR-21': { ns: 'a_platform', routes: [adm('monitoring')], menu: { admin: { group: 'operations', order: 1 } } },
  'SCR-22': { ns: 'a_platform', routes: [adm('schema-upgrades')], menu: { admin: { group: 'operations', order: 2 } } },
  'SCR-23': { ns: 'a_platform', routes: [adm('backups')], menu: { admin: { group: 'operations', order: 3 } } },
  'SCR-24': { ns: 'a_platform', routes: [adm('audit-logs')], menu: { admin: { group: 'platformSystem', order: 1 } } },
  'SCR-25': { ns: 'a_platform', routes: [adm('accounts')], menu: { admin: { group: 'platformSystem', order: 2 } } },
  'SCR-26': { ns: 'h_report', routes: [adm('reports/revenue')], menu: { admin: { group: 'platformReports', order: 1 } } },
  'SCR-27': { ns: 'h_report', routes: [adm('reports/tenant-growth')], menu: { admin: { group: 'platformReports', order: 2 } } },
  'SCR-28': {
    ns: 'common',
    routes: [adm('isolation-check'), ten('isolation-check')],
    access: { tenantAdmin: true },
    menu: { admin: { group: 'operations', order: 4 }, tenant: { group: 'system', order: 3 } },
  },
  'SCR-66': {
    ns: 'a_platform',
    routes: [ten('billing')],
    access: { tenantAdmin: true },
    menu: { tenant: { group: 'system', order: 4 } },
  },

  // ─── Nhóm C — Tổ chức, phân quyền, hệ thống tenant ───
  'SCR-29': { ns: 'h_report', routes: [ten('')], menu: { tenant: { group: null, order: 0 } } },
  'SCR-30': {
    ns: 'c_org',
    routes: [ten('org/levels')],
    access: { anyOf: ['ORG_VIEW', 'ORG_LEVEL_EDIT'] },
    menu: { tenant: { group: 'organization', order: 1 } },
  },
  'SCR-31': { ns: 'c_org', routes: [ten('org/chart')], access: { anyOf: ['ORG_VIEW'] }, menu: { tenant: { group: 'organization', order: 2 } } },
  'SCR-32': {
    ns: 'c_org',
    routes: [ten('org/positions')],
    access: { anyOf: ['POSITION_VIEW', 'POSITION_EDIT'] },
    menu: { tenant: { group: 'organization', order: 3 } },
  },
  'SCR-33': {
    ns: 'c_org',
    routes: [ten('roles')],
    access: { anyOf: ['ROLE_VIEW', 'ROLE_EDIT'] },
    menu: { tenant: { group: 'organization', order: 4 } },
  },
  'SCR-34': { ns: 'c_org', routes: [ten('roles/new'), ten('roles/:roleId')], access: { anyOf: ['ROLE_VIEW', 'ROLE_EDIT'] } },
  'SCR-35': { ns: 'c_org', routes: [ten('users')], access: { anyOf: ['USER_VIEW'] }, menu: { tenant: { group: 'organization', order: 5 } } },
  'SCR-36': {
    ns: 'c_org',
    routes: [ten('users/new'), ten('users/:userId')],
    access: { anyOf: ['USER_VIEW', 'USER_CREATE', 'USER_EDIT'] },
  },
  'SCR-37': {
    ns: 'c_org',
    routes: [ten('settings/branding')],
    access: { anyOf: ['BRANDING_EDIT'] },
    menu: { tenant: { group: 'system', order: 1 } },
  },
  'SCR-38': { ns: 'common', routes: [ten('audit-logs')], access: { anyOf: ['AUDIT_VIEW'] }, menu: { tenant: { group: 'system', order: 2 } } },
  'SCR-65': { ns: 'c_org', routes: [ten('users/import')], access: { anyOf: ['USER_CREATE'] } },

  // ─── Nhóm D — Mẫu đơn động ───
  'SCR-39': {
    ns: 'd_form',
    routes: [ten('form-categories')],
    access: { anyOf: ['CATEGORY_EDIT'] },
    menu: { tenant: { group: 'forms', order: 2 } },
  },
  'SCR-40': { ns: 'd_form', routes: [ten('forms')], access: { anyOf: ['FORM_VIEW'] }, menu: { tenant: { group: 'forms', order: 1 } } },
  'SCR-41': {
    ns: 'd_form',
    routes: [ten('forms/new'), ten('forms/:formId')],
    access: { anyOf: ['FORM_VIEW', 'FORM_CREATE', 'FORM_EDIT'] },
  },
  'SCR-42': { ns: 'd_form', routes: [ten('forms/:formId/builder')], access: { anyOf: ['FORM_EDIT'] } },
  'SCR-43': { ns: 'd_form', routes: [ten('forms/:formId/preview')], access: { anyOf: ['FORM_VIEW'] } },
  'SCR-44': { ns: 'd_form', routes: [ten('forms/:formId/versions')], access: { anyOf: ['FORM_VIEW'] } },

  // ─── Nhóm E — Quy trình và phân công ───
  'SCR-45': {
    ns: 'e_workflow',
    routes: [ten('workflows')],
    access: { anyOf: ['WORKFLOW_VIEW'] },
    menu: { tenant: { group: 'workflows', order: 1 } },
  },
  'SCR-46': {
    ns: 'e_workflow',
    routes: [ten('workflows/new'), ten('workflows/:workflowId')],
    access: { anyOf: ['WORKFLOW_VIEW', 'WORKFLOW_EDIT'] },
  },
  'SCR-47': {
    ns: 'e_workflow',
    routes: [ten('workflows/:workflowId/steps/:stepId')],
    access: { anyOf: ['WORKFLOW_EDIT', 'ASSIGNMENT_RULE_EDIT'] },
  },
  'SCR-48': {
    ns: 'e_workflow',
    routes: [ten('workflows/:workflowId/steps/:stepId/conditions')],
    access: { anyOf: ['WORKFLOW_EDIT'] },
  },
  'SCR-49': { ns: 'e_workflow', routes: [ten('workflows/:workflowId/diagram')], access: { anyOf: ['WORKFLOW_VIEW'] } },

  // ─── Nhóm F — Đơn từ và xử lý ───
  'SCR-51': {
    ns: 'f_ticket',
    routes: [ten('tickets/new')],
    access: { anyOf: ['TICKET_CREATE'] },
    menu: { tenant: { group: 'tickets', order: 1 } },
  },
  'SCR-52': {
    ns: 'f_ticket',
    routes: [ten('tickets/compose/:formId'), ten('tickets/:ticketId/edit')],
    access: { anyOf: ['TICKET_CREATE'] },
  },
  'SCR-53': {
    ns: 'f_ticket',
    routes: [ten('tickets')],
    access: { anyOf: ['TICKET_VIEW_OWN', 'TICKET_VIEW_DEPT', 'TICKET_VIEW_ALL'] },
    menu: { tenant: { group: 'tickets', order: 2 } },
  },
  'SCR-54': {
    ns: 'f_ticket',
    routes: [ten('tickets/:ticketId')],
    access: { anyOf: ['TICKET_VIEW_OWN', 'TICKET_VIEW_DEPT', 'TICKET_VIEW_ALL'] },
  },
  'SCR-55': { ns: 'f_ticket', routes: [ten('tickets/:ticketId/revise')], access: { anyOf: ['TICKET_CREATE'] } },
  'SCR-56': {
    ns: 'f_ticket',
    routes: [ten('requests')],
    access: { anyOf: ['TICKET_REASSIGN', 'TICKET_CANCEL'] },
    menu: { tenant: { group: 'tickets', order: 3 } },
  },
  'SCR-57': {
    ns: 'f_ticket',
    routes: [ten('delegations')],
    access: { anyOf: ['DELEGATION_MANAGE'] },
    menu: { tenant: { group: 'tickets', order: 4 } },
  },
  'SCR-58': {
    ns: 'f_ticket',
    routes: [ten('queue')],
    access: { anyOf: ['TICKET_PROCESS'] },
    menu: { tenant: { group: 'tickets', order: 5 } },
  },

  // ─── Nhóm H — Báo cáo tenant ───
  'SCR-59': {
    ns: 'h_report',
    routes: [ten('reports/tickets')],
    access: { anyOf: ['REPORT_VIEW'], module: 'report' },
    menu: { tenant: { group: 'reports', order: 1 } },
  },
  'SCR-60': {
    ns: 'h_report',
    routes: [ten('reports/processing-time')],
    access: { anyOf: ['REPORT_VIEW'], module: 'report' },
    menu: { tenant: { group: 'reports', order: 2 } },
  },

  // ─── Nhóm I — Tri thức và trợ lý ảo ───
  'SCR-61': {
    ns: 'i_assistant',
    routes: [ten('knowledge')],
    access: { anyOf: ['KNOWLEDGE_MANAGE'], module: 'ai' },
    menu: { tenant: { group: 'assistant', order: 3 } },
  },
  'SCR-62': {
    ns: 'i_assistant',
    routes: [ten('knowledge/upload'), ten('knowledge/:documentId/edit')],
    access: { anyOf: ['KNOWLEDGE_MANAGE'], module: 'ai' },
  },
  'SCR-63': {
    ns: 'i_assistant',
    routes: [ten('settings/llm-key')],
    access: { anyOf: ['KNOWLEDGE_MANAGE'], module: 'ai' },
    menu: { tenant: { group: 'assistant', order: 4 } },
  },
  'SCR-64': {
    ns: 'i_assistant',
    routes: [ten('assistant')],
    access: { anyOf: ['KNOWLEDGE_QUERY'], module: 'ai' },
    menu: { tenant: { group: 'assistant', order: 1 } },
  },
  'SCR-67': {
    ns: 'i_assistant',
    routes: [ten('knowledge/:documentId')],
    access: { anyOf: ['KNOWLEDGE_MANAGE'], module: 'ai' },
  },
  'SCR-68': {
    ns: 'i_assistant',
    routes: [ten('assistant/history')],
    access: { anyOf: ['KNOWLEDGE_QUERY'], module: 'ai' },
    menu: { tenant: { group: 'assistant', order: 2 } },
  },
  'SCR-69': {
    ns: 'i_assistant',
    routes: [ten('assistant/usage')],
    access: { anyOf: ['KNOWLEDGE_MANAGE'], module: 'ai' },
    menu: { tenant: { group: 'assistant', order: 5 } },
  },
} as const satisfies Record<string, Omit<ScreenDef, 'code'>>;

export type ScreenCode = keyof typeof SCREENS;

export const SCREEN_CODES = Object.keys(SCREENS) as ScreenCode[];

export function screenOf(code: ScreenCode): ScreenDef {
  return { code, ...(SCREENS[code] as Omit<ScreenDef, 'code'>) };
}

/** Đường dẫn tuyệt đối của một tuyến (gắn tiền tố cây, giữ nguyên tham số `:x`) */
export function absolutePattern(route: ScreenRoute): string {
  if (route.tree === 'public') return route.path;
  const prefix = route.tree === 'admin' ? '/admin' : '/t/:tenantCode';
  return route.path ? `${prefix}/${route.path}` : prefix;
}

type Params = Record<string, string | number>;

/** Biến mẫu `/t/:tenantCode/tickets/:ticketId` thành biểu thức khớp nguyên đường dẫn (mỗi tham số là một đoạn) */
function patternRegex(pattern: string): RegExp {
  const escaped = pattern
    .split('/')
    .map((segment) => (segment.startsWith(':') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(`^${escaped}/?$`);
}

/**
 * Màn ứng với một đường dẫn — khớp mẫu ÍT tham số nhất trước, để `/t/x/tickets/new` ra SCR-51 chứ không phải
 * SCR-54 `/t/x/tickets/:ticketId`. `tree` để giới hạn trong một cây; bỏ trống = tìm cả ba cây.
 */
export function screenOfPathname(pathname: string, tree?: Tree): ScreenCode | null {
  let best: { code: ScreenCode; params: number } | null = null;
  for (const code of SCREEN_CODES) {
    for (const route of screenOf(code).routes) {
      if (tree && route.tree !== tree) continue;
      const pattern = absolutePattern(route);
      if (!patternRegex(pattern).test(pathname)) continue;
      const params = paramNames(pattern).length;
      if (!best || params < best.params) best = { code, params };
    }
  }
  return best?.code ?? null;
}

function paramNames(pattern: string): string[] {
  return [...pattern.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1] ?? '');
}

/**
 * Dựng URL của một màn từ mã SCR. Chọn tuyến khớp `tree` (nếu có) mà ĐỦ tham số, ưu tiên tuyến dùng nhiều tham số nhất —
 * ví dụ `pathOf('SCR-03', { tenantCode: 'bcphong' })` ra biến thể tenant, thiếu `tenantCode` ra biến thể nền tảng.
 */
export function pathOf(code: ScreenCode, params: Params = {}, tree?: Tree): string {
  const candidates = screenOf(code)
    .routes.filter((route) => !tree || route.tree === tree)
    .map(absolutePattern)
    .filter((pattern) => paramNames(pattern).every((name) => params[name] !== undefined))
    .sort((a, b) => paramNames(b).length - paramNames(a).length);
  const pattern = candidates[0];
  if (!pattern) throw new Error(`Không dựng được đường dẫn cho ${code} — thiếu tham số`);
  return pattern.replace(/:([A-Za-z]+)/g, (_match, name: string) => encodeURIComponent(String(params[name])));
}

/** Đường dẫn ngoài 68 màn: trang chặn thông báo xử lý dữ liệu cá nhân — CHƯA có mã SCR (nợ thiết kế #1, NFR-47) */
export const PRIVACY_NOTICE_PATH = 'first-login/privacy-notice';
/** Biến thể BẮT BUỘC của SCR-05 — toàn màn, không khung SCR-08 (02 SCR-05) */
export const FORCED_CHANGE_PASSWORD_PATH = 'first-login/change-password';

/** Trang chủ của phiên: SCR-10 (nền tảng) hoặc SCR-29 (tenant) */
export function homePathOf(scope: 'PLATFORM' | 'TENANT', tenantCode: string | null): string {
  return scope === 'PLATFORM' ? pathOf('SCR-10') : pathOf('SCR-29', { tenantCode: tenantCode ?? '' });
}

/** Hai trang chặn của lần đăng nhập đầu */
export function firstLoginPathOf(
  step: 'change-password' | 'privacy-notice',
  scope: 'PLATFORM' | 'TENANT',
  tenantCode: string | null,
): string {
  const relative = step === 'change-password' ? FORCED_CHANGE_PASSWORD_PATH : PRIVACY_NOTICE_PATH;
  return scope === 'PLATFORM' ? `/admin/${relative}` : `/t/${encodeURIComponent(tenantCode ?? '')}/${relative}`;
}
