/**
 * Seed các VÙNG DỮ LIỆU DOANH NGHIỆP theo dữ liệu mẫu của tài liệu yêu cầu và tài liệu CSDL: ba doanh nghiệp demo khác số
 * cấp tổ chức, ba vai trò mẫu đúng tổ hợp quyền; mỗi doanh nghiệp demo có cùng sáu tên đăng nhập (hai doanh nghiệp được
 * trùng tên đăng nhập vì dữ liệu tách riêng). Năm doanh nghiệp thử nhánh lỗi chỉ có một tài khoản quản trị.
 */
import type { MockDepartment, MockTenantSettings, MockUser, RoleCode, TenantDb } from '../model';

import { account } from './master';

const ACK = '2026-09-01T02:00:00Z';

/** Vùng dữ liệu tenant mới, chưa có người dùng, thông báo hay nhật ký. Khởi tạo tenant (provisioning.ts) dùng lại. */
export function emptyTenantDb(settings: Partial<MockTenantSettings>, orgLevels: string[], departments: MockDepartment[]): TenantDb {
  return {
    settings: { displayName: null, primaryColor: null, logoUrl: null, defaultLanguage: 'vi', ...settings },
    orgLevels,
    departments,
    users: [],
    notifications: [],
    auditLogs: [],
    // Hoá đơn có từ trước khi vùng dữ liệu được dựng không sinh thông báo — chỉ hoá đơn lập sau mốc này
    invoicesPulledUntil: new Date().toISOString(),
    seq: { user: 0, notification: 0, auditLog: 0 },
  };
}

/** Thêm một người dùng đang hoạt động vào vùng dữ liệu; `extra` ghi đè từng trường. Khởi tạo tenant dùng lại. */
export function addUser(db: TenantDb, tenantCode: string, username: string, fullName: string, roles: RoleCode[], extra: Partial<MockUser> = {}) {
  db.seq.user += 1;
  const user: MockUser = {
    ...account(),
    id: db.seq.user,
    username,
    fullName,
    email: `${username}@${tenantCode}.local`,
    status: 'ACTIVE',
    roles,
    departmentId: 1,
    language: 'vi',
    privacyAckAt: ACK,
    ...extra,
  };
  db.users.push(user);
  return user;
}

/** Đơn vị gốc cấp 1 mang tên doanh nghiệp — doanh nghiệp nào cũng có. */
export const root = (name: string): MockDepartment => ({ id: 1, code: 'ROOT', name, levelOrder: 1, parentId: null });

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

/** Thêm sáu tài khoản demo và bốn nhân viên phụ vào một tenant demo. */
function seedDemoUsers(db: TenantDb, code: string): void {
  const names = PEOPLE[code];
  if (!names) return;
  addUser(db, code, 'admin', names[0], ['TENANT_ADMIN']);
  addUser(db, code, 'quanly', names[1], ['MANAGER'], { departmentId: 2 });
  addUser(db, code, 'nhanvien', names[2], ['STAFF'], { departmentId: 2 });
  // Lần đăng nhập đầu: phải đổi mật khẩu, rồi xác nhận quyền riêng tư
  addUser(db, code, 'moi.vaolam', names[3], ['STAFF'], { mustChangePassword: true, privacyAckAt: null });
  addUser(db, code, 'chua.xacnhan', names[4], ['STAFF'], { privacyAckAt: null });
  addUser(db, code, 'bi.khoa', names[5], ['STAFF'], { status: 'LOCKED' });
  (EXTRA_STAFF[code] ?? []).forEach((fullName, index) => {
    addUser(db, code, `nv${String(index + 1).padStart(2, '0')}`, fullName, ['STAFF'], { departmentId: 2 });
  });
}

/** Dựng vùng dữ liệu mẫu cho các tenant đã khởi tạo xong: cấu hình, cây tổ chức, người dùng. */
export function seedTenantDbs(): Record<string, TenantDb> {
  const dbs: Record<string, TenantDb> = {
    // 3 cấp; CHƯA cấu hình màu → dùng mặc định nền tảng
    bcphong: emptyTenantDb({}, ['Công ty', 'Phòng ban', 'Nhóm'], [
      root('Công ty TNHH BC Phong'),
      { id: 2, code: 'KD', name: 'Phòng Kinh doanh', levelOrder: 2, parentId: 1 },
      { id: 3, code: 'KT', name: 'Phòng Kế toán', levelOrder: 2, parentId: 1 },
      { id: 4, code: 'NS', name: 'Phòng Nhân sự', levelOrder: 2, parentId: 1 },
      { id: 5, code: 'CNTT', name: 'Phòng Công nghệ thông tin', levelOrder: 2, parentId: 1 },
      { id: 6, code: 'HTKT', name: 'Nhóm Hỗ trợ kỹ thuật', levelOrder: 3, parentId: 5 },
    ]),
    // 5 cấp — mức tối đa cho phép
    hoanglong: emptyTenantDb({ primaryColor: '#1D4ED8' }, ['Công ty', 'Khối', 'Phòng ban', 'Bộ phận', 'Nhóm'], [
      root('Công ty Cổ phần Hoàng Long'),
      { id: 2, code: 'KSX', name: 'Khối Sản xuất', levelOrder: 2, parentId: 1 },
      { id: 3, code: 'PKT', name: 'Phòng Kỹ thuật', levelOrder: 3, parentId: 2 },
      { id: 4, code: 'BPCK', name: 'Bộ phận Cơ khí', levelOrder: 4, parentId: 3 },
      { id: 5, code: 'NHAN1', name: 'Nhóm Hàn 1', levelOrder: 5, parentId: 4 },
      // Trùng mã `KD` với bcphong — khối ④ trang Kiểm chứng cô lập minh hoạ hai doanh nghiệp cùng mã vẫn không xung đột
      { id: 6, code: 'KD', name: 'Phòng Kinh doanh', levelOrder: 2, parentId: 1 },
    ]),
    // 4 cấp, gói Doanh nghiệp đủ mô-đun
    congphong: emptyTenantDb(
      { primaryColor: '#047857', displayName: 'Công Phong Group' },
      ['Tập đoàn', 'Công ty thành viên', 'Phòng ban', 'Nhóm'],
      [
        root('Tập đoàn Công Phong'),
        { id: 2, code: 'DVL', name: 'Công ty Công Phong Logistics', levelOrder: 2, parentId: 1 },
        { id: 3, code: 'PVH', name: 'Phòng Vận hành', levelOrder: 3, parentId: 2 },
        { id: 4, code: 'NKHO', name: 'Nhóm Kho vận', levelOrder: 4, parentId: 3 },
      ],
    ),
    tamkhoa: emptyTenantDb({}, ['Công ty'], [root('Công ty TNHH Tạm Khoá')]),
    hethan: emptyTenantDb({}, ['Công ty'], [root('Công ty TNHH Hết Hạn')]),
    chamdut: emptyTenantDb({}, ['Công ty'], [root('Công ty TNHH Chấm Dứt')]),
    sapmo: emptyTenantDb({}, ['Công ty'], [root('Công ty TNHH Sắp Mở')]),
    matketnoi: emptyTenantDb({}, ['Công ty'], [root('Công ty TNHH Mất Kết Nối')]),
    dachamdut: emptyTenantDb({}, ['Công ty'], [root('Công ty TNHH Đã Chấm Dứt')]),
  };

  for (const [code, db] of Object.entries(dbs)) {
    if (PEOPLE[code]) seedDemoUsers(db, code);
    else addUser(db, code, 'admin', 'Quản trị doanh nghiệp', ['TENANT_ADMIN']);
  }
  return dbs;
}
