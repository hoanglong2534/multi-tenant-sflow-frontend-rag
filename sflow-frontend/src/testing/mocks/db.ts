/**
 * DỮ LIỆU MOCK DÙNG CHUNG — chỉ chạy ở chế độ mock, bị loại khỏi bản dựng http (vite.config.ts).
 *
 * Bám `01` Phụ lục F và `06` §9.2–§9.3: ba tenant demo khác số cấp tổ chức, ba vai trò mẫu đúng tổ hợp quyền.
 * Thêm năm tenant CHỈ để thử nhánh lỗi trạng thái doanh nghiệp (MSG-13/14/15/18, 503 MSG-51).
 * Trạng thái thay đổi (mật khẩu, bộ đếm sai, xác nhận quyền riêng tư, ngôn ngữ) lưu ở localStorage để tải lại không mất.
 *
 * MẬT KHẨU MOCK chỉ đúng ở chế độ mock; ở chế độ http máy chủ thật không biết nó.
 */
import { PERMISSIONS, type PermissionCode } from '@/config/permissions';
import type { ModuleFlags } from '@/config/modules';
import type { Language, TenantStatus, UserStatus } from '@/types/enums';

export const MOCK_PASSWORD = 'Sflow@2026';

export type RoleCode = 'TENANT_ADMIN' | 'MANAGER' | 'STAFF';
export type PackageCode = 'BASIC' | 'ADVANCED' | 'ENTERPRISE';

/** Tổ hợp quyền của ba vai trò mẫu — đúng 06 §9.2 `V2__seed_catalog.sql` */
export const ROLE_PERMISSIONS: Record<RoleCode, readonly PermissionCode[]> = {
  TENANT_ADMIN: PERMISSIONS,
  MANAGER: [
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
  ],
  STAFF: ['ORG_VIEW', 'FORM_VIEW', 'TICKET_CREATE', 'TICKET_VIEW_OWN', 'TICKET_PROCESS', 'KNOWLEDGE_QUERY'],
};

/** Mô-đun theo gói — 06 §9.3 `features_json` */
const PACKAGE_MODULES: Record<PackageCode, ModuleFlags> = {
  BASIC: { tickets: true, report: true, ai: false },
  ADVANCED: { tickets: true, report: true, ai: true },
  ENTERPRISE: { tickets: true, report: true, ai: true },
};

export interface MockDepartment {
  id: number;
  code: string;
  name: string;
  levelOrder: number;
  parentId: number | null;
}

export interface MockTenant {
  code: string;
  name: string;
  displayName: string | null;
  status: TenantStatus;
  /** yyyy-MM-dd */
  effectiveDate: string;
  expireDate: string;
  packageCode: PackageCode;
  modules: ModuleFlags;
  primaryColor: string | null;
  logoUrl: string | null;
  defaultLanguage: Language;
  orgLevels: string[];
  departments: MockDepartment[];
  /** Mô phỏng vùng dữ liệu không kết nối được → 503 MSG-51 */
  unreachable: boolean;
}

export interface MockAccountState {
  password: string;
  failedAttempts: number;
  /** Mốc mili giây; null = không khoá tạm */
  lockedUntil: number | null;
  mustChangePassword: boolean;
}

export interface MockUser extends MockAccountState {
  id: number;
  tenantCode: string;
  username: string;
  fullName: string;
  email: string;
  status: UserStatus;
  roles: RoleCode[];
  departmentId: number | null;
  language: Language;
  /** ISO — null = chưa xác nhận thông báo xử lý dữ liệu cá nhân (NFR-47) */
  privacyAckAt: string | null;
}

export interface MockSystemAdmin extends MockAccountState {
  id: number;
  username: string;
  fullName: string;
  email: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface MockDb {
  version: number;
  systemAdmins: MockSystemAdmin[];
  tenants: MockTenant[];
  users: MockUser[];
}

const DB_VERSION = 2;
const STORAGE_KEY = 'sflow.mock.db';
const ACK = '2026-09-01T02:00:00Z';

function account(overrides: Partial<MockAccountState> = {}): MockAccountState {
  return { password: MOCK_PASSWORD, failedAttempts: 0, lockedUntil: null, mustChangePassword: false, ...overrides };
}

function tenant(
  code: string,
  name: string,
  packageCode: PackageCode,
  orgLevels: string[],
  extra: Partial<MockTenant> = {},
): MockTenant {
  return {
    code,
    name,
    displayName: null,
    status: 'ACTIVE',
    effectiveDate: '2026-09-01',
    expireDate: '2027-08-31',
    packageCode,
    modules: PACKAGE_MODULES[packageCode],
    primaryColor: null,
    logoUrl: null,
    defaultLanguage: 'vi',
    orgLevels,
    departments: [{ id: 1, code: 'ROOT', name, levelOrder: 1, parentId: null }],
    unreachable: false,
    ...extra,
  };
}

function seed(): MockDb {
  const tenants: MockTenant[] = [
    // 3 cấp, gói Cơ bản không bật trợ lý ảo (NT-23); CHƯA cấu hình màu → dùng mặc định nền tảng
    tenant('bcphong', 'Công ty TNHH BC Phong', 'BASIC', ['Công ty', 'Phòng ban', 'Nhóm'], {
      departments: [
        { id: 1, code: 'ROOT', name: 'Công ty TNHH BC Phong', levelOrder: 1, parentId: null },
        { id: 2, code: 'KD', name: 'Phòng Kinh doanh', levelOrder: 2, parentId: 1 },
        { id: 3, code: 'KT', name: 'Phòng Kế toán', levelOrder: 2, parentId: 1 },
        { id: 4, code: 'NS', name: 'Phòng Nhân sự', levelOrder: 2, parentId: 1 },
        { id: 5, code: 'CNTT', name: 'Phòng Công nghệ thông tin', levelOrder: 2, parentId: 1 },
        { id: 6, code: 'HTKT', name: 'Nhóm Hỗ trợ kỹ thuật', levelOrder: 3, parentId: 5 },
      ],
    }),
    // 5 cấp — giới hạn BR-20
    tenant('hoanglong', 'Công ty Cổ phần Hoàng Long', 'ADVANCED', ['Công ty', 'Khối', 'Phòng ban', 'Bộ phận', 'Nhóm'], {
      primaryColor: '#1D4ED8',
      departments: [
        { id: 1, code: 'ROOT', name: 'Công ty Cổ phần Hoàng Long', levelOrder: 1, parentId: null },
        { id: 2, code: 'KSX', name: 'Khối Sản xuất', levelOrder: 2, parentId: 1 },
        { id: 3, code: 'PKT', name: 'Phòng Kỹ thuật', levelOrder: 3, parentId: 2 },
        { id: 4, code: 'BPCK', name: 'Bộ phận Cơ khí', levelOrder: 4, parentId: 3 },
        { id: 5, code: 'NHAN1', name: 'Nhóm Hàn 1', levelOrder: 5, parentId: 4 },
      ],
    }),
    // 4 cấp, gói Doanh nghiệp đủ mô-đun
    tenant('congphong', 'Tập đoàn Công Phong', 'ENTERPRISE', ['Tập đoàn', 'Công ty thành viên', 'Phòng ban', 'Nhóm'], {
      primaryColor: '#047857',
      displayName: 'Công Phong Group',
      departments: [
        { id: 1, code: 'ROOT', name: 'Tập đoàn Công Phong', levelOrder: 1, parentId: null },
        { id: 2, code: 'DVL', name: 'Công ty Công Phong Logistics', levelOrder: 2, parentId: 1 },
        { id: 3, code: 'PVH', name: 'Phòng Vận hành', levelOrder: 3, parentId: 2 },
        { id: 4, code: 'NKHO', name: 'Nhóm Kho vận', levelOrder: 4, parentId: 3 },
      ],
    }),
    // Chỉ để thử nhánh lỗi — trạng thái chỉ được nói SAU khi mật khẩu đúng (BR-11)
    tenant('tamkhoa', 'Công ty TNHH Tạm Khoá', 'BASIC', ['Công ty'], { status: 'SUSPENDED' }),
    // Còn ACTIVE nhưng đã quá hạn → tự chuyển EXPIRED khi có người đăng nhập đúng (BR-85)
    tenant('hethan', 'Công ty TNHH Hết Hạn', 'BASIC', ['Công ty'], { expireDate: '2026-09-30' }),
    tenant('chamdut', 'Công ty TNHH Chấm Dứt', 'BASIC', ['Công ty'], { status: 'TERMINATED' }),
    tenant('sapmo', 'Công ty TNHH Sắp Mở', 'BASIC', ['Công ty'], { effectiveDate: '2027-01-01', expireDate: '2027-12-31' }),
    tenant('matketnoi', 'Công ty TNHH Mất Kết Nối', 'BASIC', ['Công ty'], { unreachable: true }),
  ];

  let nextId = 100;
  const users: MockUser[] = [];
  const addUser = (
    tenantCode: string,
    username: string,
    fullName: string,
    roles: RoleCode[],
    extra: Partial<MockUser> = {},
  ) => {
    users.push({
      ...account(),
      id: nextId++,
      tenantCode,
      username,
      fullName,
      email: `${username}@${tenantCode}.local`,
      status: 'ACTIVE',
      roles,
      departmentId: 1,
      language: 'vi',
      privacyAckAt: ACK,
      ...extra,
    });
  };

  // Cùng tên đăng nhập ở ba tenant — hai tenant được trùng tên đăng nhập (BR-14)
  const people: Record<string, [string, string, string, string, string, string]> = {
    bcphong: ['Nguyễn Thị Hương', 'Trần Thị Bình', 'Nguyễn Văn An', 'Phạm Minh Tuấn', 'Lê Thu Hà', 'Đỗ Văn Khánh'],
    hoanglong: ['Võ Thanh Tâm', 'Hồ Quốc Bảo', 'Lý Thị Ngọc', 'Châu Gia Huy', 'Mai Anh Thư', 'Tạ Văn Lực'],
    congphong: ['Trịnh Hoàng Nam', 'Lương Thị Yến', 'Đinh Công Sơn', 'Kiều Minh Châu', 'Phan Bảo Ngọc', 'Bùi Đức Long'],
  };
  for (const [code, names] of Object.entries(people)) {
    addUser(code, 'admin', names[0], ['TENANT_ADMIN']);
    addUser(code, 'quanly', names[1], ['MANAGER'], { departmentId: 2 });
    addUser(code, 'nhanvien', names[2], ['STAFF'], { departmentId: 2 });
    // Lần đăng nhập đầu: phải đổi mật khẩu, rồi xác nhận quyền riêng tư (UC-B02 E6, NFR-47)
    addUser(code, 'moi.vaolam', names[3], ['STAFF'], { mustChangePassword: true, privacyAckAt: null });
    addUser(code, 'chua.xacnhan', names[4], ['STAFF'], { privacyAckAt: null });
    addUser(code, 'bi.khoa', names[5], ['STAFF'], { status: 'LOCKED' });
  }
  for (const code of ['tamkhoa', 'hethan', 'chamdut', 'sapmo', 'matketnoi']) {
    addUser(code, 'admin', 'Quản trị doanh nghiệp', ['TENANT_ADMIN']);
  }

  const systemAdmins: MockSystemAdmin[] = [
    { ...account(), id: 1, username: 'sysadmin', fullName: 'Quản trị nền tảng', email: 'sysadmin@sflow.local', status: 'ACTIVE' },
    {
      ...account({ mustChangePassword: true }),
      id: 2,
      username: 'sa.doimatkhau',
      fullName: 'Quản trị viên mới',
      email: 'sa.new@sflow.local',
      status: 'ACTIVE',
    },
    { ...account(), id: 3, username: 'sa.ngung', fullName: 'Quản trị đã ngừng', email: 'sa.old@sflow.local', status: 'INACTIVE' },
  ];

  return { version: DB_VERSION, systemAdmins, tenants, users };
}

let cache: MockDb | null = null;

export function getDb(): MockDb {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as MockDb) : null;
    cache = parsed && parsed.version === DB_VERSION ? parsed : seed();
  } catch {
    cache = seed();
  }
  return cache;
}

export function saveDb(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(getDb()));
  } catch {
    // Trình duyệt chặn lưu trữ — dữ liệu mock chỉ sống trong phiên này
  }
}

export function resetMockDb(): void {
  cache = seed();
  saveDb();
}

export function permissionsOf(user: MockUser): PermissionCode[] {
  return [...new Set(user.roles.flatMap((role) => ROLE_PERMISSIONS[role]))];
}
