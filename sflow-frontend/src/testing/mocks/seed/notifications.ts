/**
 * Seed `notifications` cho ba tài khoản demo của mỗi doanh nghiệp — đủ 13 loại thông báo, có cái đã đọc, có cái chưa,
 * thời điểm trải từ vài phút tới vài tuần (để thấy cả dạng tương đối dưới 7 ngày lẫn ngày giờ cụ thể).
 *
 * Đường dẫn tính từ gốc cây doanh nghiệp, khớp tuyến của screens.ts: đơn → chi tiết đơn, hiệu chỉnh → trang hiệu chỉnh,
 * đề nghị → đề nghị chờ quyết định, uỷ quyền → trang uỷ quyền, tài khoản → hồ sơ cá nhân, hoá đơn → hoá đơn của doanh nghiệp.
 * Thông báo loại đơn trỏ vào đơn mẫu thật mà người nhận xem được (doanh nghiệp có đơn mẫu); doanh nghiệp chưa có đơn thì
 * trỏ một khoá đơn không tồn tại — mở ra gặp trang "không tìm thấy", như đơn đã bị xoá.
 * Trường hợp riêng để kiểm thử:
 * - `nhanvien` có một thông báo uỷ quyền trỏ trang Uỷ quyền mà vai trò Nhân viên không có quyền mở → báo "không còn truy
 *   cập được";
 * - `admin` của hoanglong có hơn 99 thông báo chưa đọc → chuông hiện `99+`.
 */
import type { NotificationType } from '@/types/enums';

import { canViewTicket } from '../engine/ticketScope';
import type { MockUser, TenantDb } from '../model';
import { vietnamDateOf } from '../mockServer';
import { pushNotification, type NotiParams, type NotiVariant } from '../notify';

import { minutesAgo, seededRandom, type SeededRandom } from './random';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
/** Thời điểm tạo tài khoản mẫu — mốc của thông báo chào mừng tài khoản mới. */
const ACCOUNT_CREATED_AT = '2026-09-01T02:00:00Z';

const FORMS = [
  { code: 'NGHIPHEP', name: 'Đơn xin nghỉ phép' },
  { code: 'TAMUNG', name: 'Đề nghị tạm ứng' },
  { code: 'CONGTAC', name: 'Đề nghị đi công tác' },
  { code: 'MUASAM', name: 'Đề nghị mua sắm thiết bị' },
];
const STEPS = ['Trưởng đơn vị duyệt', 'Kế toán kiểm tra', 'Giám đốc phê duyệt', 'Hành chính xử lý'];
const REASONS = [
  'Thiếu chứng từ kèm theo, đề nghị bổ sung hoá đơn',
  'Thời gian nghỉ trùng đợt kiểm kê cuối quý',
  'Số tiền vượt hạn mức tạm ứng của chức danh',
  'Cần ghi rõ mục đích chuyến công tác',
];

/** Một kiểu thông báo cần sinh: loại + biến thể câu. */
interface Spec extends NotiVariant {
  /** Loại thông báo. */
  type: NotificationType;
}

/** Ba tài khoản demo nhận thông báo. */
type DemoRole = 'admin' | 'quanly' | 'nhanvien';

/** Các kiểu thông báo mỗi vai trò thường nhận — sinh lần lượt xoay vòng. */
const SPECS_BY_ROLE: Record<DemoRole, Spec[]> = {
  admin: [
    { type: 'CONFIG_WARNING' },
    { type: 'CONFIG_WARNING', contentKey: 'contentStepLimit' },
    { type: 'INVOICE_CREATED' },
    { type: 'TICKET_ASSIGNED' },
    { type: 'TICKET_OVERDUE', titleKey: 'titleLate', contentKey: 'contentLate' },
    { type: 'TICKET_APPROVED', contentKey: 'contentCompleted' },
  ],
  quanly: [
    { type: 'TICKET_ASSIGNED' },
    { type: 'TICKET_OVERDUE', titleKey: 'titleSoon', contentKey: 'contentSoon' },
    { type: 'TRANSFER_REQUESTED' },
    { type: 'CANCEL_REQUESTED' },
    { type: 'DELEGATION_RECEIVED' },
    { type: 'TICKET_CANCELLED' },
  ],
  nhanvien: [
    { type: 'TICKET_APPROVED' },
    { type: 'TICKET_APPROVED', contentKey: 'contentCompleted' },
    { type: 'TICKET_REJECTED' },
    { type: 'TICKET_REVISION' },
    { type: 'REQUEST_DECIDED', contentKey: 'contentTransferApproved' },
    { type: 'REQUEST_DECIDED', contentKey: 'contentRejected' },
    { type: 'TICKET_ASSIGNED' },
  ],
};

/** Số thông báo [tổng, chưa đọc] của từng tài khoản demo theo tenant. */
const COUNTS: Record<string, Record<DemoRole, [number, number]>> = {
  bcphong: { admin: [22, 8], quanly: [18, 6], nhanvien: [15, 4] },
  hoanglong: { admin: [130, 104], quanly: [18, 5], nhanvien: [15, 4] },
  congphong: { admin: [20, 7], quanly: [16, 5], nhanvien: [14, 3] },
};

/** Khoá đơn bắt đầu của đơn không tồn tại ở doanh nghiệp chưa có đơn mẫu — đủ lớn để không trùng đơn thật. */
const MISSING_TICKET_ID_BASE = 9000;

/** Đơn mà một thông báo nhắc tới. */
interface TicketRef {
  /** Khoá đơn — phần cuối đường dẫn. */
  id: number;
  /** Mã đơn. */
  code: string;
  /** Tên mẫu đơn. */
  formName: string;
}

/** Ngày `dd/MM/yyyy` của một mốc mili giây. */
function dateVn(ms: number): string {
  const [year, month, day] = vietnamDateOf(ms).split('-');
  return `${day}/${month}/${year}`;
}

/** Mã đơn dạng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`. */
function ticketCode(formCode: string, atMs: number, random: SeededRandom): string {
  const month = vietnamDateOf(atMs).slice(0, 7).replace('-', '');
  const sequence = String(random.int(1, 120)).padStart(4, '0');
  return `${formCode}-${month}-${sequence}`;
}

/**
 * Hạn của bước và con số N trong thông báo hạn xử lý: "sắp quá hạn" → hạn sau thời điểm báo, N giờ còn lại;
 * "đã quá hạn" → hạn trước thời điểm báo, N ngày quá hạn. Loại khác chỉ cần một hạn bất kỳ phía sau.
 */
function dueOf(spec: Spec, atMs: number, random: SeededRandom): { dueMs: number; n: number } {
  if (spec.titleKey === 'titleLate') {
    const daysLate = random.int(1, 4);
    return { dueMs: atMs - daysLate * DAY_MS, n: daysLate };
  }
  if (spec.titleKey === 'titleSoon') {
    const hoursLeft = random.int(2, 20);
    return { dueMs: atMs + hoursLeft * HOUR_MS, n: hoursLeft };
  }
  return { dueMs: atMs + random.int(4, 72) * HOUR_MS, n: random.int(2, 4) };
}

/** Đường dẫn tới đối tượng của từng loại thông báo, tính từ gốc cây tenant; `ticketId` là khoá đơn. */
function linkOf(type: NotificationType, ticketId: number): string {
  switch (type) {
    case 'TICKET_REVISION':
      return `/tickets/${ticketId}/revise`;
    case 'DELEGATION_RECEIVED':
      return '/delegations';
    case 'ACCOUNT_CREATED':
      return '/profile';
    case 'INVOICE_CREATED':
      return '/billing';
    case 'TRANSFER_REQUESTED':
    case 'CANCEL_REQUESTED':
      return '/requests';
    default:
      return `/tickets/${ticketId}`;
  }
}

/** Chọn đơn cho một thông báo: một đơn thật người nhận xem được, không có thì một đơn giả không tồn tại. */
function pickTicket(pool: TicketRef[], random: SeededRandom, atMs: number): TicketRef {
  if (pool.length > 0) return random.pick(pool);
  const form = random.pick(FORMS);
  return { id: MISSING_TICKET_ID_BASE + random.int(1, 500), code: ticketCode(form.code, atMs, random), formName: form.name };
}

/**
 * Sinh tham số, đường dẫn, số hoá đơn cho một thông báo mẫu tạo lúc `atMs`.
 * @param pool các đơn người nhận xem được; rỗng khi doanh nghiệp chưa có đơn mẫu.
 */
function buildNotification(spec: Spec, random: SeededRandom, people: string[], tenantName: string, atMs: number, pool: TicketRef[]) {
  const picked = pickTicket(pool, random, atMs);
  const ticket = picked.code;
  const sender = random.pick(people);
  const receiver = random.pick(people);
  const { dueMs, n } = dueOf(spec, atMs, random);
  const dueText = `${String(new Date(dueMs).getHours()).padStart(2, '0')}:00 ${dateVn(dueMs)}`;
  const month = ticket.split('-')[1] ?? '';
  const invoiceNo = `HD-${month}-${String(random.int(1, 40)).padStart(4, '0')}`;
  const params: NotiParams = {
    maDon: ticket,
    tenMauDon: picked.formName,
    hoTenNguoiGui: sender,
    hoTen: sender,
    hoTenNguoiNhan: receiver,
    nguoiDeXuat: receiver,
    k: 1,
    n,
    tenBuoc: random.pick(STEPS),
    thoiDiem: dueText,
    trich100KyTuDau: random.pick(REASONS),
    soLanConLai: random.int(1, 2),
    tuNgay: dateVn(atMs),
    denNgay: dateVn(atMs + 7 * DAY_MS),
    tenDoanhNghiep: tenantName,
    soHoaDon: invoiceNo,
    ngay: dateVn(atMs + 15 * DAY_MS),
    tenGoi: 'Gói Chuyên nghiệp',
    soTien: '3.500.000',
    loaiDeNghi: spec.contentKey === 'contentCancelApproved' ? 'huỷ' : 'chuyển việc',
    ketQua: spec.contentKey === 'contentRejected' ? 'từ chối' : 'chấp thuận',
    tenQuyTrinh: `Quy trình ${picked.formName.toLowerCase()}`,
  };
  const refCode = spec.type === 'INVOICE_CREATED' ? invoiceNo : null;
  return { params, link: linkOf(spec.type, picked.id), refCode };
}

/** Số phút về trước của thông báo thứ `index` (0 = mới nhất): vài phút → vài giờ → vài tuần. */
function minutesAgoOf(index: number, random: SeededRandom): number {
  if (index < 3) return 4 + index * 40 + random.int(0, 20);
  if (index < 8) return 60 * index * 3 + random.int(0, 50);
  return 60 * 24 * (index - 5) + random.int(0, 600);
}

/** Sinh `total` thông báo cho một người, trong đó `unread` thông báo mới nhất là chưa đọc. */
function seedForUser(
  db: TenantDb,
  userId: number,
  role: DemoRole,
  [total, unread]: [number, number],
  random: SeededRandom,
  tenantName: string,
  now: number,
) {
  const people = db.users.filter((user) => user.id !== userId).map((user) => user.fullName);
  const pool = viewableTickets(db, userId);
  const specs = SPECS_BY_ROLE[role];
  // Tạo từ cũ tới mới để khoá tăng theo thời gian, giống bảng thật
  for (let index = total - 1; index >= 0; index -= 1) {
    const spec = specs[index % specs.length] as Spec;
    const atMs = now - minutesAgoOf(index, random) * 60_000;
    const built = buildNotification(spec, random, people, tenantName, atMs, pool);
    pushNotification(db, {
      ...built,
      ...spec,
      userId,
      isRead: index >= unread,
      createdAt: new Date(atMs).toISOString(),
    });
  }
}

/** Các đơn đã gửi mà một người xem được — thông báo loại đơn của người đó trỏ vào các đơn này. */
function viewableTickets(db: TenantDb, userId: number): TicketRef[] {
  const user: MockUser | undefined = db.users.find((candidate) => candidate.id === userId);
  if (!user) return [];
  return db.tickets
    .filter((ticket) => ticket.ticketCode !== null && canViewTicket(db, user, ticket))
    .map((ticket) => ({
      id: ticket.id,
      code: ticket.ticketCode ?? '',
      formName: db.formTemplates.find((form) => form.id === ticket.formId)?.formName ?? '',
    }));
}

/**
 * Hai thông báo mới nhất của `nhanvien`: một đơn của mình đã được duyệt (mở được) và một uỷ quyền trỏ trang mà vai trò
 * Nhân viên không có quyền mở.
 */
function seedStaffTestCases(db: TenantDb, staffId: number, random: SeededRandom, tenantName: string, now: number) {
  const people = db.users.filter((user) => user.id !== staffId).map((user) => user.fullName);
  const pool = viewableTickets(db, staffId);
  const approved = buildNotification({ type: 'TICKET_APPROVED' }, random, people, tenantName, now - 2 * 60_000, pool);
  pushNotification(db, { ...approved, userId: staffId, type: 'TICKET_APPROVED', createdAt: minutesAgo(2, now) });
  const delegation = buildNotification({ type: 'DELEGATION_RECEIVED' }, random, people, tenantName, now - 60_000, pool);
  pushNotification(db, { ...delegation, userId: staffId, type: 'DELEGATION_RECEIVED', createdAt: minutesAgo(1, now) });
}

/**
 * Sinh thông báo mẫu cho ba tenant demo, cộng thông báo chào mừng (đã đọc) cho mọi tài khoản.
 * @param tenantNames tên hiển thị của từng tenant, điền vào câu chào mừng.
 */
export function seedNotifications(dbs: Record<string, TenantDb>, tenantNames: Record<string, string>, now = Date.now()): void {
  Object.entries(COUNTS).forEach(([code, counts], tenantIndex) => {
    const db = dbs[code];
    if (!db) return;
    const random = seededRandom(2026 + tenantIndex * 97);
    const tenantName = tenantNames[code] ?? code;
    const idOf = (username: string) => db.users.find((user) => user.username === username)?.id ?? 0;

    seedForUser(db, idOf('admin'), 'admin', counts.admin, random, tenantName, now);
    seedForUser(db, idOf('quanly'), 'quanly', counts.quanly, random, tenantName, now);
    seedForUser(db, idOf('nhanvien'), 'nhanvien', counts.nhanvien, random, tenantName, now);
    seedStaffTestCases(db, idOf('nhanvien'), random, tenantName, now);

    for (const user of db.users) {
      pushNotification(db, {
        userId: user.id,
        type: 'ACCOUNT_CREATED',
        params: { tenDoanhNghiep: tenantName },
        link: '/profile',
        isRead: true,
        createdAt: ACCOUNT_CREATED_AT,
      });
    }
  });
}
