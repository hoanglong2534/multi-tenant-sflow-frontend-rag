/**
 * Seed các VÙNG DỮ LIỆU DOANH NGHIỆP theo dữ liệu mẫu của tài liệu yêu cầu và tài liệu CSDL: ba doanh nghiệp demo khác số
 * cấp tổ chức, ba vai trò mẫu đúng tổ hợp quyền, danh mục chức danh có thứ bậc; mỗi doanh nghiệp demo có cùng sáu tên đăng
 * nhập (hai doanh nghiệp được trùng tên đăng nhập vì dữ liệu tách riêng). Năm doanh nghiệp thử nhánh lỗi chỉ có một tài
 * khoản quản trị.
 */
import { PERMISSIONS, type PermissionCode } from '@/config/permissions';

import type { MockDepartment, MockPosition, MockRole, MockTenantSettings, MockUser, TenantDb } from '../model';

import { account } from './master';

const ACK = '2026-09-01T02:00:00Z';
/** Mốc tạo của dữ liệu mẫu — ngày doanh nghiệp demo lên hệ thống. */
const SEEDED_AT = '2026-09-01T02:00:00Z';

/** Mã ba vai trò mẫu seed sẵn cho mỗi doanh nghiệp. */
export type SeedRoleCode = 'TENANT_ADMIN' | 'MANAGER' | 'STAFF';

/** Tập quyền của vai trò mẫu Quản lý — phải khớp dữ liệu mẫu `V2__seed_catalog.sql` của tài liệu CSDL. */
const MANAGER_PERMISSIONS: PermissionCode[] = [
  'ORG_VIEW',
  'USER_VIEW',
  'FORM_VIEW',
  'WORKFLOW_VIEW',
  'TICKET_CREATE',
  'TICKET_VIEW_OWN',
  'TICKET_VIEW_DEPT',
  'TICKET_APPROVE',
  'TICKET_PROCESS',
  'TICKET_FORWARD',
  'TICKET_REASSIGN',
  'DELEGATION_MANAGE',
  'REPORT_VIEW',
  'REPORT_EXPORT',
  'KNOWLEDGE_QUERY',
];

/** Tập quyền của vai trò mẫu Nhân viên. */
const STAFF_PERMISSIONS: PermissionCode[] = ['ORG_VIEW', 'FORM_VIEW', 'TICKET_CREATE', 'TICKET_VIEW_OWN', 'TICKET_PROCESS', 'KNOWLEDGE_QUERY'];

/** Ba vai trò mẫu mọi doanh nghiệp có sẵn khi khởi tạo; khoá vai trò theo đúng thứ tự này (1, 2, 3). */
const SEED_ROLES: Omit<MockRole, 'id'>[] = [
  {
    code: 'TENANT_ADMIN',
    name: 'Quản trị doanh nghiệp',
    description: 'Toàn quyền trong doanh nghiệp',
    isSystem: true,
    permissionCodes: [...PERMISSIONS],
    createdAt: SEEDED_AT,
  },
  {
    code: 'MANAGER',
    name: 'Quản lý',
    description: 'Duyệt đơn và xem báo cáo của đơn vị',
    isSystem: false,
    permissionCodes: MANAGER_PERMISSIONS,
    createdAt: SEEDED_AT,
  },
  {
    code: 'STAFF',
    name: 'Nhân viên',
    description: 'Gửi đơn và xử lý việc được giao',
    isSystem: false,
    permissionCodes: STAFF_PERMISSIONS,
    createdAt: SEEDED_AT,
  },
];

/** Khoá vai trò mẫu theo mã — dùng khi seed vai trò mặc định của chức danh. */
const ROLE_ID: Record<SeedRoleCode, number> = { TENANT_ADMIN: 1, MANAGER: 2, STAFF: 3 };

/** Vùng dữ liệu tenant mới: cấp tổ chức, đơn vị gốc cấp 1 mang tên doanh nghiệp, ba vai trò mẫu; chưa có người dùng. */
export function emptyTenantDb(settings: Partial<MockTenantSettings>, levelNames: string[], rootName: string): TenantDb {
  const db: TenantDb = {
    settings: { displayName: null, primaryColor: null, logoUrl: null, defaultLanguage: 'vi', ...settings },
    orgLevels: [],
    departments: [],
    positions: [],
    roles: [],
    users: [],
    notifications: [],
    auditLogs: [],
    // Hoá đơn có từ trước khi vùng dữ liệu được dựng không sinh thông báo — chỉ hoá đơn lập sau mốc này
    invoicesPulledUntil: new Date().toISOString(),
    seq: { user: 0, notification: 0, auditLog: 0, orgLevel: 0, department: 0, position: 0, role: 0 },
  };
  levelNames.forEach((name, index) => {
    db.seq.orgLevel += 1;
    db.orgLevels.push({ id: db.seq.orgLevel, levelOrder: index + 1, name, description: null });
  });
  for (const role of SEED_ROLES) {
    db.seq.role += 1;
    db.roles.push({ ...role, id: db.seq.role, permissionCodes: [...role.permissionCodes] });
  }
  addDepartment(db, 'ROOT', rootName, 1, null);
  return db;
}

/**
 * Thêm một đơn vị vào cây. Cấp truyền bằng thứ tự cấp (1 → 5) cho dễ đọc; khoá cấp tra từ bảng cấp.
 * @returns đơn vị vừa thêm.
 */
export function addDepartment(db: TenantDb, code: string, name: string, levelOrder: number, parentId: number | null): MockDepartment {
  const level = db.orgLevels.find((candidate) => candidate.levelOrder === levelOrder);
  if (!level) {
    throw new Error(`Seed hỏng: đơn vị ${code} cần cấp thứ ${levelOrder} nhưng doanh nghiệp chỉ có ${db.orgLevels.length} cấp`);
  }
  db.seq.department += 1;
  const department: MockDepartment = {
    id: db.seq.department,
    code,
    name,
    description: null,
    levelId: level.id,
    parentId,
    managerId: null,
    deputyManagerId: null,
  };
  db.departments.push(department);
  return department;
}

/**
 * Thêm một người dùng đang hoạt động vào vùng dữ liệu; vai trò truyền bằng mã vai trò mẫu cho dễ đọc, khoá vai trò tra từ
 * bảng vai trò. `extra` ghi đè từng trường. Khởi tạo tenant (provisioning.ts) dùng lại.
 */
export function addUser(
  db: TenantDb,
  tenantCode: string,
  username: string,
  fullName: string,
  roleCodes: SeedRoleCode[],
  extra: Partial<MockUser> = {},
) {
  db.seq.user += 1;
  const roleIds = db.roles.filter((role) => (roleCodes as string[]).includes(role.code)).map((role) => role.id);
  const user: MockUser = {
    ...account(),
    id: db.seq.user,
    username,
    fullName,
    email: `${username}@${tenantCode}.local`,
    status: 'ACTIVE',
    roleIds,
    departmentId: 1,
    positionId: null,
    language: 'vi',
    privacyAckAt: ACK,
    phone: null,
    gender: null,
    dob: null,
    avatarUrl: null,
    lastLoginAt: null,
    deletedAt: null,
    createdAt: SEEDED_AT,
    ...extra,
  };
  db.users.push(user);
  return user;
}

/** Danh mục chức danh mẫu theo dữ liệu mẫu của tài liệu CSDL; khoá 1 → 5 theo đúng thứ tự này. */
const SEED_POSITIONS: Omit<MockPosition, 'id'>[] = [
  { code: 'GD', name: 'Giám đốc', rankLevel: 1, departmentId: null, description: null, defaultRoleIds: [ROLE_ID.MANAGER] },
  { code: 'PGD', name: 'Phó giám đốc', rankLevel: 2, departmentId: null, description: null, defaultRoleIds: [ROLE_ID.MANAGER] },
  { code: 'TP', name: 'Trưởng phòng', rankLevel: 3, departmentId: null, description: null, defaultRoleIds: [ROLE_ID.MANAGER] },
  { code: 'KTT', name: 'Kế toán trưởng', rankLevel: 3, departmentId: null, description: null, defaultRoleIds: [ROLE_ID.MANAGER] },
  { code: 'NV', name: 'Nhân viên', rankLevel: 5, departmentId: null, description: null, defaultRoleIds: [ROLE_ID.STAFF] },
];

/** Khoá chức danh mẫu dùng khi xếp người dùng demo. */
const POSITION_ID = { TP: 3, NV: 5 };

/** Thêm danh mục chức danh mẫu vào một doanh nghiệp demo. */
function seedPositions(db: TenantDb): void {
  for (const position of SEED_POSITIONS) {
    db.seq.position += 1;
    db.positions.push({ ...position, id: db.seq.position, defaultRoleIds: [...position.defaultRoleIds] });
  }
}

/** Sáu người mỗi tenant demo, theo thứ tự: admin · quanly · nhanvien · moi.vaolam · chua.xacnhan · bi.khoa */
const PEOPLE: Record<string, [string, string, string, string, string, string]> = {
  bcphong: ['Nguyễn Thị Hương', 'Trần Thị Bình', 'Nguyễn Văn An', 'Phạm Minh Tuấn', 'Lê Thu Hà', 'Đỗ Văn Khánh'],
  hoanglong: ['Võ Thanh Tâm', 'Hồ Quốc Bảo', 'Lý Thị Ngọc', 'Châu Gia Huy', 'Mai Anh Thư', 'Tạ Văn Lực'],
  congphong: ['Trịnh Hoàng Nam', 'Lương Thị Yến', 'Đinh Công Sơn', 'Kiều Minh Châu', 'Phan Bảo Ngọc', 'Bùi Đức Long'],
};

/** Nhân viên thêm để danh sách, nhật ký có nhiều người thực hiện */
const EXTRA_STAFF: Record<string, string[]> = {
  bcphong: ['Hoàng Gia Bảo', 'Vũ Thị Mai', 'Ngô Đức Thịnh', 'Trương Mỹ Linh'],
  hoanglong: ['Đặng Quốc Việt', 'Lâm Thị Hồng', 'Cao Minh Trí', 'Quách Ngọc Lan'],
  congphong: ['Doãn Thanh Hải', 'Âu Thị Thảo', 'Hà Văn Phúc', 'La Kim Oanh'],
};

/** Khoảng khoá tạm của tài khoản demo đang bị khoá tạm vì nhập sai mật khẩu, mili giây — đủ dài cho một buổi xem thử. */
const DEMO_TEMP_LOCK_MS = 2 * 60 * 60 * 1000;

/** Lần đăng nhập gần nhất của người demo, tính từ lúc dựng dữ liệu, theo giờ. */
const LAST_LOGIN_HOURS_AGO = { admin: 1, manager: 3, staff: 26 };

/** Mốc ISO cách hiện tại `hours` giờ. */
function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

/**
 * Thêm sáu tài khoản demo và bốn nhân viên phụ vào một tenant demo, rồi gán trưởng đơn vị: quản trị làm trưởng đơn vị
 * gốc, `quanly` làm trưởng đơn vị số 2. Các đơn vị còn lại cố ý để chưa có trưởng — trang Sơ đồ tổ chức có cảnh báo để xem.
 * Nhân viên phụ cuối cùng đang bị khoá tạm vì nhập sai mật khẩu — để thử nút gỡ khoá tạm.
 */
function seedDemoUsers(db: TenantDb, code: string): void {
  const names = PEOPLE[code];
  if (!names) return;
  const staff = { positionId: POSITION_ID.NV };
  const admin = addUser(db, code, 'admin', names[0], ['TENANT_ADMIN'], {
    positionId: POSITION_ID.TP,
    phone: '0901 234 567',
    gender: 'FEMALE',
    dob: '1985-03-15',
    lastLoginAt: hoursAgo(LAST_LOGIN_HOURS_AGO.admin),
  });
  const manager = addUser(db, code, 'quanly', names[1], ['MANAGER'], {
    departmentId: 2,
    positionId: POSITION_ID.TP,
    phone: '0912 345 678',
    gender: 'FEMALE',
    dob: '1988-07-02',
    lastLoginAt: hoursAgo(LAST_LOGIN_HOURS_AGO.manager),
  });
  addUser(db, code, 'nhanvien', names[2], ['STAFF'], {
    ...staff,
    departmentId: 2,
    phone: '0987 654 321',
    gender: 'MALE',
    dob: '1996-11-20',
    lastLoginAt: hoursAgo(LAST_LOGIN_HOURS_AGO.staff),
  });
  // Lần đăng nhập đầu: phải đổi mật khẩu, rồi xác nhận quyền riêng tư
  addUser(db, code, 'moi.vaolam', names[3], ['STAFF'], { ...staff, mustChangePassword: true, privacyAckAt: null });
  addUser(db, code, 'chua.xacnhan', names[4], ['STAFF'], { ...staff, privacyAckAt: null });
  addUser(db, code, 'bi.khoa', names[5], ['STAFF'], { ...staff, status: 'LOCKED' });
  const extraStaff = EXTRA_STAFF[code] ?? [];
  extraStaff.forEach((fullName, index) => {
    const isLast = index === extraStaff.length - 1;
    const tempLock = isLast ? { failedAttempts: 5, lockedUntil: Date.now() + DEMO_TEMP_LOCK_MS } : {};
    addUser(db, code, `nv${String(index + 1).padStart(2, '0')}`, fullName, ['STAFF'], { ...staff, departmentId: 2, ...tempLock });
  });

  const rootDepartment = db.departments.find((department) => department.id === 1);
  const secondDepartment = db.departments.find((department) => department.id === 2);
  if (rootDepartment) rootDepartment.managerId = admin.id;
  if (secondDepartment) secondDepartment.managerId = manager.id;
}

/** Dựng cây mẫu của BC Phong: 3 cấp, chưa cấu hình màu (dùng mặc định nền tảng). */
function seedBcPhong(): TenantDb {
  const db = emptyTenantDb({}, ['Công ty', 'Phòng ban', 'Nhóm'], 'Công ty TNHH BC Phong');
  addDepartment(db, 'KD', 'Phòng Kinh doanh', 2, 1);
  addDepartment(db, 'KT', 'Phòng Kế toán', 2, 1);
  addDepartment(db, 'NS', 'Phòng Nhân sự', 2, 1);
  addDepartment(db, 'CNTT', 'Phòng Công nghệ thông tin', 2, 1);
  addDepartment(db, 'HTKT', 'Nhóm Hỗ trợ kỹ thuật', 3, 5);
  return db;
}

/** Dựng cây mẫu của Hoàng Long: đủ 5 cấp — mức tối đa cho phép. */
function seedHoangLong(): TenantDb {
  const db = emptyTenantDb({ primaryColor: '#1D4ED8' }, ['Công ty', 'Khối', 'Phòng ban', 'Bộ phận', 'Nhóm'], 'Công ty Cổ phần Hoàng Long');
  addDepartment(db, 'KSX', 'Khối Sản xuất', 2, 1);
  addDepartment(db, 'PKT', 'Phòng Kỹ thuật', 3, 2);
  addDepartment(db, 'BPCK', 'Bộ phận Cơ khí', 4, 3);
  addDepartment(db, 'NHAN1', 'Nhóm Hàn 1', 5, 4);
  // Trùng mã `KD` với BC Phong — trang Kiểm chứng cô lập minh hoạ hai doanh nghiệp cùng mã vẫn không xung đột
  addDepartment(db, 'KD', 'Phòng Kinh doanh', 2, 1);
  return db;
}

/** Dựng cây mẫu của Công Phong: 4 cấp, gói Doanh nghiệp đủ mô-đun. */
function seedCongPhong(): TenantDb {
  const db = emptyTenantDb(
    { primaryColor: '#047857', displayName: 'Công Phong Group' },
    ['Tập đoàn', 'Công ty thành viên', 'Phòng ban', 'Nhóm'],
    'Tập đoàn Công Phong',
  );
  addDepartment(db, 'DVL', 'Công ty Công Phong Logistics', 2, 1);
  addDepartment(db, 'PVH', 'Phòng Vận hành', 3, 2);
  addDepartment(db, 'NKHO', 'Nhóm Kho vận', 4, 3);
  return db;
}

/** Dựng vùng dữ liệu mẫu cho các tenant đã khởi tạo xong: cấu hình, cây tổ chức, chức danh, người dùng. */
export function seedTenantDbs(): Record<string, TenantDb> {
  const dbs: Record<string, TenantDb> = {
    bcphong: seedBcPhong(),
    hoanglong: seedHoangLong(),
    congphong: seedCongPhong(),
    tamkhoa: emptyTenantDb({}, ['Công ty'], 'Công ty TNHH Tạm Khoá'),
    hethan: emptyTenantDb({}, ['Công ty'], 'Công ty TNHH Hết Hạn'),
    chamdut: emptyTenantDb({}, ['Công ty'], 'Công ty TNHH Chấm Dứt'),
    sapmo: emptyTenantDb({}, ['Công ty'], 'Công ty TNHH Sắp Mở'),
    matketnoi: emptyTenantDb({}, ['Công ty'], 'Công ty TNHH Mất Kết Nối'),
    dachamdut: emptyTenantDb({}, ['Công ty'], 'Công ty TNHH Đã Chấm Dứt'),
  };

  for (const [code, db] of Object.entries(dbs)) {
    if (PEOPLE[code]) {
      seedPositions(db);
      seedDemoUsers(db, code);
    } else {
      addUser(db, code, 'admin', 'Quản trị doanh nghiệp', ['TENANT_ADMIN']);
    }
  }
  return dbs;
}
