/**
 * Seed `tenant_audit_logs` — khoảng 120 dòng mỗi tenant demo trải 12 tháng (đúng thời hạn giữ NFR-42), dày hơn ở 7 ngày gần
 * nhất (khoảng mặc định của SCR-38). Đủ 17 loại thao tác của 06 §5.12, có dòng do hệ thống tự chạy (người thực hiện rỗng),
 * có dòng mà đối tượng đã bị xoá (nhãn rỗng — dòng nhật ký vẫn giữ, 02 SCR-38 mục e). Nội dung thay đổi dạng *trước → sau*.
 */
import type { AuditAction } from '@/types/enums';

import { recordAudit, type AuditInput } from '../audit';
import type { MockUser, TenantDb } from '../model';

import { minutesAgo, seededRandom, type SeededRandom } from './random';

const ROLE_NAMES = { TENANT_ADMIN: 'Quản trị doanh nghiệp', MANAGER: 'Quản lý', STAFF: 'Nhân viên' } as const;
const FORMS = ['NGHIPHEP', 'TAMUNG', 'CONGTAC', 'MUASAM'];
const WORKFLOWS = ['Quy trình nghỉ phép', 'Quy trình tạm ứng', 'Quy trình công tác', 'Quy trình mua sắm'];

/** Một địa chỉ IP nội bộ giả. */
function ip(random: SeededRandom): string {
  return `10.0.${random.int(1, 9)}.${random.int(10, 250)}`;
}

/** Hàm dựng dữ liệu một dòng nhật ký cho một loại thao tác; `actor` là người làm, `subject` là người bị tác động. */
type Make = (ctx: { random: SeededRandom; actor: MockUser; subject: MockUser; db: TenantDb }) => Omit<AuditInput, 'createdAt'>;

/** Cách dựng dòng nhật ký mẫu cho từng loại trong 17 loại thao tác (06 §5.12). Người thực hiện số 1 là Tenant Admin. */
const MAKERS: Record<AuditAction, Make> = {
  LOGIN: ({ actor, random }) => ({ actorUserId: actor.id, action: 'LOGIN', ipAddress: ip(random) }),
  LOGOUT: ({ actor, random }) => ({ actorUserId: actor.id, action: 'LOGOUT', ipAddress: ip(random) }),
  USER_CREATE: ({ subject }) => ({
    actorUserId: 1,
    action: 'USER_CREATE',
    target: { type: 'USER', id: String(subject.id), label: subject.fullName },
    detail: `Tạo tài khoản ${subject.username} · vai trò ${ROLE_NAMES[subject.roles[0] ?? 'STAFF']}`,
  }),
  USER_IMPORT: ({ random }) => {
    const total = random.int(12, 40);
    return {
      actorUserId: 1,
      action: 'USER_IMPORT',
      detail: `Nhập ${total} nhân viên từ tệp nhan-vien-dot-${random.int(1, 4)}.xlsx · thành công ${total - 1}, lỗi 1`,
    };
  },
  USER_LOCK: ({ subject }) => ({
    actorUserId: 1,
    action: 'USER_LOCK',
    target: { type: 'USER', id: String(subject.id), label: subject.fullName },
    detail: 'Trạng thái: Đang hoạt động → Bị khoá',
  }),
  USER_RESET_PASSWORD: ({ subject }) => ({
    actorUserId: 1,
    action: 'USER_RESET_PASSWORD',
    target: { type: 'USER', id: String(subject.id), label: subject.fullName },
    detail: 'Đặt lại mật khẩu, gửi thư đặt mật khẩu mới',
  }),
  USER_EXPORT_DATA: ({ subject }) => ({
    actorUserId: 1,
    action: 'USER_EXPORT_DATA',
    target: { type: 'USER', id: String(subject.id), label: subject.fullName },
    detail: 'Xuất dữ liệu cá nhân theo yêu cầu của chủ thể dữ liệu',
  }),
  USER_ANONYMIZE: ({ random }) => ({
    actorUserId: 1,
    action: 'USER_ANONYMIZE',
    // Hồ sơ đã ẩn danh hoá — đối tượng không còn, nhãn rỗng
    target: { type: 'USER', id: String(900 + random.int(1, 50)), label: null },
    detail: 'Ẩn danh hoá hồ sơ đã xoá: Họ tên, thư điện tử → Người dùng đã ẩn danh',
  }),
  ROLE_CHANGE: ({ subject }) => ({
    actorUserId: 1,
    action: 'ROLE_CHANGE',
    target: { type: 'USER', id: String(subject.id), label: subject.fullName },
    detail: `${subject.fullName}: Nhân viên → Nhân viên, Quản lý`,
  }),
  PERMISSION_CHANGE: () => ({
    actorUserId: 1,
    action: 'PERMISSION_CHANGE',
    target: { type: 'ROLE', id: '2', label: 'Quản lý' },
    detail: 'Quyền: 14 quyền → 15 quyền (thêm Xuất báo cáo)',
  }),
  ORG_CHANGE: ({ db, random }) => {
    const department = random.pick(db.departments);
    return {
      actorUserId: 1,
      action: 'ORG_CHANGE',
      target: { type: 'DEPARTMENT', id: String(department.id), label: department.name },
      detail: `Trưởng đơn vị: (chưa có) → ${random.pick(db.users).fullName}`,
    };
  },
  FORM_PUBLISH: ({ random }) => {
    const form = random.pick(FORMS);
    const version = random.int(1, 3);
    return {
      actorUserId: 1,
      action: 'FORM_PUBLISH',
      target: { type: 'FORM', id: form, label: `${form} phiên bản ${version}` },
      detail: `Trạng thái: Nháp → Đã xuất bản (phiên bản ${version})`,
    };
  },
  WORKFLOW_CHANGE: ({ random }) => {
    const workflow = random.pick(WORKFLOWS);
    return {
      actorUserId: 1,
      action: 'WORKFLOW_CHANGE',
      target: { type: 'WORKFLOW', id: String(random.int(1, 4)), label: workflow },
      detail: `Số bước: ${random.int(2, 3)} → ${random.int(3, 4)} · thêm bước Giám đốc phê duyệt`,
    };
  },
  BRANDING_CHANGE: () => ({
    actorUserId: 1,
    action: 'BRANDING_CHANGE',
    target: { type: 'TENANT_SETTINGS', id: 'branding', label: 'Nhận diện doanh nghiệp' },
    detail: 'Màu chủ đạo: #C8102E → #1D4ED8',
  }),
  LLM_KEY_CHANGE: () => ({
    actorUserId: 1,
    action: 'LLM_KEY_CHANGE',
    target: { type: 'TENANT_SETTINGS', id: 'llm-key', label: 'Khoá dịch vụ mô hình ngôn ngữ' },
    detail: 'Khoá: ••••a1b2 → ••••c3d4',
  }),
  LLM_KEY_INVALID: () => ({
    actorUserId: null,
    action: 'LLM_KEY_INVALID',
    target: { type: 'TENANT_SETTINGS', id: 'llm-key', label: 'Khoá dịch vụ mô hình ngôn ngữ' },
    detail: 'Nhà cung cấp từ chối khoá (mã 401) — trợ lý ảo tạm ngừng trả lời từ tài liệu',
    ipAddress: null,
  }),
  LOG_PURGE: ({ random }) => ({
    actorUserId: null,
    action: 'LOG_PURGE',
    detail: `Dọn ${random.int(150, 400)} dòng quá 12 tháng · LOGIN ${random.int(100, 300)}, LOGOUT ${random.int(40, 90)}, khác ${random.int(5, 20)}`,
    ipAddress: null,
  }),
};

/** Tỉ trọng: đăng nhập, đăng xuất chiếm đa số như nhật ký thật */
const WEIGHTED: AuditAction[] = [
  ...Array<AuditAction>(10).fill('LOGIN'),
  ...Array<AuditAction>(4).fill('LOGOUT'),
  'USER_CREATE',
  'USER_CREATE',
  'USER_IMPORT',
  'USER_LOCK',
  'USER_RESET_PASSWORD',
  'USER_EXPORT_DATA',
  'USER_ANONYMIZE',
  'ROLE_CHANGE',
  'ROLE_CHANGE',
  'PERMISSION_CHANGE',
  'ORG_CHANGE',
  'ORG_CHANGE',
  'FORM_PUBLISH',
  'FORM_PUBLISH',
  'WORKFLOW_CHANGE',
  'WORKFLOW_CHANGE',
  'BRANDING_CHANGE',
  'LLM_KEY_CHANGE',
  'LLM_KEY_INVALID',
];

const MINUTES_PER_DAY = 24 * 60;
/** Số dòng nằm trong 7 ngày gần nhất (khoảng mặc định của SCR-38) và số dòng trải phần còn lại của 12 tháng. */
const RECENT_ROWS = 30;
const OLDER_ROWS = 90;

/** Một dòng cần sinh: cách bây giờ bao nhiêu phút và loại thao tác gì. */
interface PlannedRow {
  minutesAgo: number;
  action: AuditAction;
}

/** Lên danh sách dòng cần sinh cho một tenant: dày ở 7 ngày gần nhất, thưa dần tới 12 tháng, đủ cả 17 loại. */
function planRows(random: SeededRandom): PlannedRow[] {
  const rows: PlannedRow[] = [];
  for (let i = 0; i < RECENT_ROWS; i += 1) {
    rows.push({ minutesAgo: random.int(10, 7 * MINUTES_PER_DAY - 60), action: random.pick(WEIGHTED) });
  }
  for (let i = 0; i < OLDER_ROWS; i += 1) {
    rows.push({ minutesAgo: random.int(8 * MINUTES_PER_DAY, 360 * MINUTES_PER_DAY), action: random.pick(WEIGHTED) });
  }
  // Đủ 17 loại: mỗi loại ít nhất một dòng, cách nhau 2 ngày, trong 5 tuần gần nhất
  const allActions = Object.keys(MAKERS) as AuditAction[];
  allActions.forEach((action, index) => {
    rows.push({ minutesAgo: (index + 1) * 2 * MINUTES_PER_DAY - 120, action });
  });
  // Cũ nhất trước để khoá tăng theo thời gian, giống bảng thật
  return rows.sort((a, b) => b.minutesAgo - a.minutesAgo);
}

/** Sinh khoảng 137 dòng nhật ký mẫu cho mỗi tenant demo, trải trong 12 tháng gần nhất. */
export function seedAuditLogs(dbs: Record<string, TenantDb>, now = Date.now()): void {
  ['bcphong', 'hoanglong', 'congphong'].forEach((code, tenantIndex) => {
    const db = dbs[code];
    if (!db) return;
    const random = seededRandom(7310 + tenantIndex * 13);
    const activeUsers = db.users.filter((user) => user.status === 'ACTIVE');
    const tenantAdmin = activeUsers[0] as MockUser;

    for (const { minutesAgo: age, action } of planRows(random)) {
      // Đăng nhập, đăng xuất do ai cũng được; các thao tác quản trị còn lại do Tenant Admin làm
      const isSessionAction = action === 'LOGIN' || action === 'LOGOUT';
      const actor = isSessionAction ? random.pick(activeUsers) : tenantAdmin;
      const subject = random.pick(db.users.slice(1));
      const input = MAKERS[action]({ random, actor, subject, db });
      recordAudit(db, { ...input, createdAt: minutesAgo(age, now) });
    }
  });
}
