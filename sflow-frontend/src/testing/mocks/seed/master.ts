/**
 * Seed MASTER DB theo dữ liệu mẫu của tài liệu yêu cầu và tài liệu CSDL: ba doanh nghiệp demo khác gói, cộng các doanh
 * nghiệp CHỈ để thử nhánh lỗi trạng thái doanh nghiệp (tạm khoá, hết hạn, chấm dứt, mất kết nối) và vòng đời (khởi tạo lỗi,
 * chấm dứt chưa đủ / đã đủ 90 ngày).
 * Ba tài khoản System Admin. Mức sử dụng seed riêng ở `seedUsages` vì cần vùng dữ liệu tenant đã dựng.
 */
import { MOCK_PASSWORD, type MasterDb, type MockAccountState, type MockContactRequest, type MockSubscription, type MockTenant, type MockUsage, type TenantDb } from '../model';
import { indexedChunkTotal } from '../engine/knowledgeCounts';
import { vietnamDateOf } from '../mockServer';

import { seedInvoices } from './invoices';
import { seedPackages } from './packages';
import { minutesAgo } from './random';

const DAY_MS = 86_400_000;
/** Phiên bản cấu trúc hiện hành của vùng dữ liệu doanh nghiệp. */
export const LATEST_SCHEMA_VERSION = '4';
/** Phiên bản liền trước — các tenant chưa chạy lần nâng cấp V4 ở seed vận hành. */
const PREVIOUS_SCHEMA_VERSION = '3';
const DEMO_CREATED_AT = '2026-08-25T02:00:00Z';

/** Trạng thái đăng nhập mặc định của tài khoản mẫu: mật khẩu chung, chưa sai lần nào, không bị khoá. */
export function account(overrides: Partial<MockAccountState> = {}): MockAccountState {
  return { password: MOCK_PASSWORD, failedAttempts: 0, lockedUntil: null, mustChangePassword: false, ...overrides };
}

/** Thông số kết nối theo quy ước `tenant_<mã>` / `u_<mã>`. */
export function connectionOf(code: string): Pick<MockTenant, 'dbHost' | 'dbPort' | 'dbName' | 'dbUser'> {
  const safeCode = code.replace(/-/g, '_');
  return { dbHost: 'db.sflow.internal', dbPort: 5432, dbName: `tenant_${safeCode}`, dbUser: `u_${safeCode}`.slice(0, 32) };
}

/** Dòng Master của một tenant đang hoạt động, hợp đồng 01/09/2026 – 31/08/2027; `extra` ghi đè từng trường. */
function tenant(id: number, code: string, name: string, packageId: number, extra: Partial<MockTenant> = {}): MockTenant {
  return {
    id,
    code,
    name,
    taxCode: null,
    adminEmail: `quantri@${code}.vn`,
    phone: null,
    address: null,
    defaultLanguage: 'vi',
    status: 'ACTIVE',
    packageId,
    effectiveDate: '2026-09-01',
    expireDate: '2027-08-31',
    ...connectionOf(code),
    schemaVersion: LATEST_SCHEMA_VERSION,
    provisionError: null,
    provision: null,
    terminatedAt: null,
    dataDeletedAt: null,
    unreachable: false,
    createdAt: DEMO_CREATED_AT,
    ...extra,
  };
}

/** Danh sách tenant mẫu. Khoá cố định vì cảnh báo nền tảng và kiểm thử trỏ theo khoá. */
function seedTenants(now: number): MockTenant[] {
  return [
    // Gói Tiêu chuẩn không bật trợ lý ảo — để thử mô-đun ngoài gói
    tenant(1, 'bcphong', 'Công ty TNHH BC Phong', 1, {
      taxCode: '0312345678',
      phone: '028 3812 3456',
      address: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    }),
    tenant(2, 'hoanglong', 'Công ty Cổ phần Hoàng Long', 2, { taxCode: '0109876543', address: '88 Láng Hạ, Đống Đa, Hà Nội' }),
    tenant(3, 'congphong', 'Tập đoàn Công Phong', 3, { taxCode: '0401234567-001', address: '25 Bạch Đằng, Hải Châu, Đà Nẵng' }),
    // Chỉ để thử nhánh lỗi — trạng thái chỉ được nói SAU khi mật khẩu đúng
    tenant(4, 'tamkhoa', 'Công ty TNHH Tạm Khoá', 1, { status: 'SUSPENDED', schemaVersion: PREVIOUS_SCHEMA_VERSION }),
    // Còn ACTIVE nhưng đã quá hạn → tự chuyển EXPIRED khi có người đăng nhập đúng
    tenant(5, 'hethan', 'Công ty TNHH Hết Hạn', 1, {
      effectiveDate: '2025-10-01',
      expireDate: '2026-09-30',
      schemaVersion: PREVIOUS_SCHEMA_VERSION,
    }),
    // Chấm dứt 10 ngày trước — chưa đủ 90 ngày để xoá dữ liệu
    tenant(6, 'chamdut', 'Công ty TNHH Chấm Dứt', 1, { status: 'TERMINATED', terminatedAt: minutesAgo(10 * 24 * 60, now) }),
    // Cũ hai bản — trang nâng cấp sắp doanh nghiệp cũ nhất lên đầu
    tenant(7, 'sapmo', 'Công ty TNHH Sắp Mở', 1, { effectiveDate: '2027-01-01', expireDate: '2027-12-31', schemaVersion: '2' }),
    // Không kết nối được → nâng cấp V4 luôn lỗi, sao lưu báo không kết nối được (lỗi không lan sang doanh nghiệp khác)
    tenant(8, 'matketnoi', 'Công ty TNHH Mất Kết Nối', 1, { unreachable: true, schemaVersion: PREVIOUS_SCHEMA_VERSION }),
    // Khởi tạo hỏng ở bước nạp dữ liệu nền — vùng dữ liệu còn đó, chạy lại được
    tenant(9, 'minhkhang', 'Công ty TNHH Minh Khang', 2, {
      status: 'PROVISION_FAILED',
      schemaVersion: null,
      provisionError: 'SEED_CATALOG: hết thời gian chờ khi nạp danh mục quyền',
      createdAt: minutesAgo(12 * 24 * 60, now),
    }),
    // Chấm dứt 100 ngày trước — đã được phép xoá dữ liệu
    tenant(10, 'dachamdut', 'Công ty TNHH Đã Chấm Dứt', 1, {
      status: 'TERMINATED',
      effectiveDate: '2025-06-01',
      expireDate: '2026-05-31',
      terminatedAt: new Date(now - 100 * DAY_MS).toISOString(),
    }),
  ];
}

/** Kỳ hợp đồng mẫu: mỗi tenant một kỳ "Kỳ đầu"; `bcphong` có thêm một kỳ cũ đã hết hạn để lịch sử có hai dòng. */
function seedSubscriptions(tenants: MockTenant[], prices: Map<number, number>): MockSubscription[] {
  const rows: MockSubscription[] = [];
  const add = (row: Omit<MockSubscription, 'id'>) => rows.push({ ...row, id: rows.length + 1 });
  add({
    tenantId: 1,
    packageId: 1,
    startDate: '2025-09-01',
    endDate: '2026-08-31',
    price: 1_200_000,
    status: 'EXPIRED',
    note: 'Kỳ thử nghiệm',
    createdAt: '2025-08-25T02:00:00Z',
  });
  for (const item of tenants) {
    const status = item.status === 'PROVISION_FAILED' || item.effectiveDate > '2026-10-01' ? 'PENDING' : 'ACTIVE';
    const finished = item.expireDate < '2026-10-01' ? 'EXPIRED' : status;
    add({
      tenantId: item.id,
      packageId: item.packageId,
      startDate: item.effectiveDate,
      endDate: item.expireDate,
      price: prices.get(item.packageId) ?? 0,
      status: finished,
      note: 'Kỳ đầu',
      createdAt: item.createdAt,
    });
  }
  return rows;
}

/**
 * Dựng Master DB mẫu: gói, tenant, kỳ hợp đồng, hoá đơn và giao dịch, 3 System Admin. Lịch sử vận hành (nâng cấp, sao
 * lưu, nhật ký nền tảng) seed riêng ở `seedOperations` vì sao lưu cần vùng dữ liệu tenant đã dựng.
 */
export function seedMaster(now = Date.now()): MasterDb {
  const packages = seedPackages();
  const tenants = seedTenants(now);
  const prices = new Map(packages.map((item) => [item.id, item.price]));
  const subscriptions = seedSubscriptions(tenants, prices);
  const { invoices, paymentTransactions } = seedInvoices(now);

  const systemAdmins = [
    {
      ...account(),
      id: 1,
      username: 'sysadmin',
      fullName: 'Quản trị nền tảng',
      email: 'sysadmin@sflow.local',
      status: 'ACTIVE' as const,
      lastLoginAt: minutesAgo(60 * 20, now),
      createdAt: DEMO_CREATED_AT,
    },
    {
      ...account({ mustChangePassword: true }),
      id: 2,
      username: 'sa.doimatkhau',
      fullName: 'Quản trị viên mới',
      email: 'sa.new@sflow.local',
      status: 'ACTIVE' as const,
      lastLoginAt: null,
      createdAt: minutesAgo(60 * 24 * 2, now),
    },
    {
      ...account(),
      id: 3,
      username: 'sa.ngung',
      fullName: 'Quản trị đã ngừng',
      email: 'sa.old@sflow.local',
      status: 'INACTIVE' as const,
      lastLoginAt: '2026-08-30T03:00:00Z',
      createdAt: DEMO_CREATED_AT,
    },
  ];

  return {
    systemAdmins,
    packages,
    tenants,
    subscriptions,
    usages: [],
    mailOutbox: [],
    platformAuditLogs: [],
    invoices,
    paymentTransactions,
    gatewayQueue: [],
    schemaUpgrades: [],
    backups: [],
    restoreUploads: [],
    contactRequests: seedContactRequests(now),
    seq: {
      package: packages.length,
      tenant: tenants.length,
      subscription: subscriptions.length,
      platformAuditLog: 0,
      invoice: invoices.length,
      paymentTransaction: paymentTransactions.length,
      systemAdmin: systemAdmins.length,
      schemaUpgrade: 0,
      backup: 0,
      contactRequest: CONTACT_REQUEST_SEED_COUNT,
    },
  };
}

/** Số yêu cầu tư vấn mẫu — khoá 1 → 4. */
const CONTACT_REQUEST_SEED_COUNT = 4;

/**
 * Yêu cầu tư vấn mẫu, đủ bốn trạng thái: một yêu cầu mới (Gói Chuyên nghiệp), một đã liên hệ, một đã tạo thành doanh nghiệp
 * Công Phong, một không tiếp tục. Tên công ty, người liên hệ đều hư cấu.
 */
function seedContactRequests(now: number): MockContactRequest[] {
  const at = (daysAgo: number) => new Date(now - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: 1,
      companyName: 'Công ty TNHH Sao Mai Logistics',
      contactName: 'Nguyễn Thanh Tùng',
      email: 'tung.nguyen@saomai.vn',
      phone: '0903 456 789',
      packageId: 2,
      expectedUsers: 60,
      message: 'Muốn số hoá đơn nghỉ phép, tạm ứng cho 3 kho. Cần trợ lý tra quy chế.',
      status: 'NEW',
      note: null,
      tenantId: null,
      createdAt: at(1),
      updatedAt: at(1),
    },
    {
      id: 2,
      companyName: 'Công ty Cổ phần Thực phẩm Hoa Sen',
      contactName: 'Trần Mỹ Duyên',
      email: 'duyen.tran@hoasenfood.vn',
      phone: '0287 300 1122',
      packageId: 1,
      expectedUsers: 15,
      message: null,
      status: 'CONTACTED',
      note: 'Đã gọi 28/10, hẹn demo tuần sau.',
      tenantId: null,
      createdAt: at(9),
      updatedAt: at(7),
    },
    {
      id: 3,
      companyName: 'Tập đoàn Công Phong',
      contactName: 'Trịnh Hoàng Nam',
      email: 'quantri@congphong.vn',
      phone: '0236 382 1234',
      packageId: 3,
      expectedUsers: 300,
      message: 'Cần gói đủ mô-đun cho tập đoàn.',
      status: 'CONVERTED',
      note: 'Ký hợp đồng 12 tháng.',
      tenantId: 3,
      createdAt: at(200),
      updatedAt: at(190),
    },
    {
      id: 4,
      companyName: 'Hộ kinh doanh Minh Châu',
      contactName: 'Lê Minh Châu',
      email: 'minhchau.hkd@gmail.com',
      phone: '0978 112 233',
      packageId: null,
      expectedUsers: 3,
      message: 'Có bản miễn phí không?',
      status: 'REJECTED',
      note: 'Quy mô quá nhỏ, không có gói phù hợp.',
      tenantId: null,
      createdAt: at(30),
      updatedAt: at(29),
    },
  ];
}

/** Số mẫu cho các mức không đếm được từ vùng dữ liệu: [MB lưu trữ, mẫu đơn, đơn/tháng, lượt trợ lý]. */
const SAMPLE_USAGE: Record<string, [number, number, number, number]> = {
  bcphong: [620, 5, 140, 0],
  // 460/500 lượt trợ lý = 92 % — để thử bộ lọc "Sắp chạm" của trang giám sát
  hoanglong: [2_350, 18, 820, 460],
  // Đơn/tháng vượt hạn mức Gói Tiêu chuẩn (200) — để thử popup cảnh báo khi hạ gói
  congphong: [9_800, 42, 640, 900],
  // 230/200 đơn trong tháng — để thử bộ lọc "Đã vượt" và đề xuất nâng lên Gói Chuyên nghiệp
  hethan: [40, 1, 230, 0],
};

/** Tháng liền trước của một tháng `yyyy-MM`, ví dụ `2026-01` → `2025-12`. */
function previousMonth(month: string): string {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number);
  const previous = new Date(Date.UTC(year, monthNumber - 2, 1));
  return previous.toISOString().slice(0, 7);
}

/**
 * Seed `tenant_usages` cho tháng hiện tại và tháng trước. Số người dùng, số đơn vị đếm thẳng từ vùng dữ liệu của tenant;
 * các mức còn lại lấy số mẫu.
 */
export function seedUsages(master: MasterDb, tenantDbs: Record<string, TenantDb>, now = Date.now()): void {
  const thisMonth = vietnamDateOf(now).slice(0, 7);
  const lastMonth = previousMonth(thisMonth);

  for (const item of master.tenants) {
    const db = tenantDbs[item.code];
    if (!db || item.status === 'TERMINATED') continue;
    const [storageMb, forms, tickets, aiCalls] = SAMPLE_USAGE[item.code] ?? [40, 1, 5, 0];
    const base: Omit<MockUsage, 'periodMonth' | 'updatedAt'> = {
      tenantId: item.id,
      userCount: db.users.length,
      departmentCount: db.departments.length,
      storageUsedMb: storageMb,
      formTemplateCount: forms,
      ticketCount: tickets,
      aiCallCount: aiCalls,
      // Số đoạn đếm thẳng từ kho tri thức của doanh nghiệp, không lấy số mẫu
      knowledgeChunkCount: indexedChunkTotal(db),
    };
    master.usages.push({ ...base, periodMonth: thisMonth, updatedAt: new Date(now - 3_600_000).toISOString() });
    // Tháng trước ít hơn một chút — để chọn tháng ở tab Mức sử dụng thấy số khác
    master.usages.push({
      ...base,
      periodMonth: lastMonth,
      ticketCount: Math.round(tickets * 0.8),
      aiCallCount: Math.round(aiCalls * 0.7),
      updatedAt: `${lastMonth}-28T17:00:00Z`,
    });
  }
}
