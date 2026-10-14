/**
 * Seed MASTER DB — `01` Phụ lục F, `06` §9.3: ba tenant demo khác gói, cộng năm tenant CHỈ để thử nhánh lỗi trạng thái
 * doanh nghiệp (MSG-13/14/15/18, 503 MSG-51). Ba tài khoản System Admin.
 */
import { MOCK_PASSWORD, PACKAGE_MODULES, type MasterDb, type MockAccountState, type MockTenant, type PackageCode } from '../model';

import { minutesAgo } from './random';

/** Trạng thái đăng nhập mặc định của tài khoản mẫu: mật khẩu chung, chưa sai lần nào, không bị khoá. */
export function account(overrides: Partial<MockAccountState> = {}): MockAccountState {
  return { password: MOCK_PASSWORD, failedAttempts: 0, lockedUntil: null, mustChangePassword: false, ...overrides };
}

/** Dòng Master của một tenant đang hoạt động, hợp đồng 01/09/2026 – 31/08/2027; `extra` ghi đè từng trường. */
function tenant(code: string, name: string, packageCode: PackageCode, extra: Partial<MockTenant> = {}): MockTenant {
  return {
    code,
    name,
    status: 'ACTIVE',
    effectiveDate: '2026-09-01',
    expireDate: '2027-08-31',
    packageCode,
    modules: PACKAGE_MODULES[packageCode],
    unreachable: false,
    ...extra,
  };
}

/** Dựng Master DB mẫu: 8 tenant, 3 System Admin, các sự kiện vận hành cho cảnh báo nền tảng. */
export function seedMaster(): MasterDb {
  const tenants: MockTenant[] = [
    // Gói Cơ bản không bật trợ lý ảo (NT-23)
    tenant('bcphong', 'Công ty TNHH BC Phong', 'BASIC'),
    tenant('hoanglong', 'Công ty Cổ phần Hoàng Long', 'ADVANCED'),
    tenant('congphong', 'Tập đoàn Công Phong', 'ENTERPRISE'),
    // Chỉ để thử nhánh lỗi — trạng thái chỉ được nói SAU khi mật khẩu đúng (BR-11)
    tenant('tamkhoa', 'Công ty TNHH Tạm Khoá', 'BASIC', { status: 'SUSPENDED' }),
    // Còn ACTIVE nhưng đã quá hạn → tự chuyển EXPIRED khi có người đăng nhập đúng (BR-85)
    tenant('hethan', 'Công ty TNHH Hết Hạn', 'BASIC', { expireDate: '2026-09-30' }),
    tenant('chamdut', 'Công ty TNHH Chấm Dứt', 'BASIC', { status: 'TERMINATED' }),
    tenant('sapmo', 'Công ty TNHH Sắp Mở', 'BASIC', { effectiveDate: '2027-01-01', expireDate: '2027-12-31' }),
    tenant('matketnoi', 'Công ty TNHH Mất Kết Nối', 'BASIC', { unreachable: true }),
  ];

  const systemAdmins = [
    { ...account(), id: 1, username: 'sysadmin', fullName: 'Quản trị nền tảng', email: 'sysadmin@sflow.local', status: 'ACTIVE' as const },
    {
      ...account({ mustChangePassword: true }),
      id: 2,
      username: 'sa.doimatkhau',
      fullName: 'Quản trị viên mới',
      email: 'sa.new@sflow.local',
      status: 'ACTIVE' as const,
    },
    { ...account(), id: 3, username: 'sa.ngung', fullName: 'Quản trị đã ngừng', email: 'sa.old@sflow.local', status: 'INACTIVE' as const },
  ];

  // Nguồn của EP-03-49 — đường dẫn tính từ gốc cây admin, trỏ SCR-15, 18, 22, 23 (07 §7)
  const platformEvents: MasterDb['platformEvents'] = [
    { type: 'SECURITY_ALERT', subject: 'hoanglong', occurredAt: minutesAgo(35), link: '/tenants/2' },
    { type: 'PAYMENT_SUSPICIOUS', subject: 'HD-202610-0003', occurredAt: minutesAgo(60 * 5), link: '/invoices/3' },
    { type: 'BACKUP_FAILED', subject: 'congphong', occurredAt: minutesAgo(60 * 26), link: '/backups' },
    { type: 'SCHEMA_UPGRADE_FAILED', subject: 'V7__ticket_index', occurredAt: minutesAgo(60 * 24 * 3), link: '/schema-upgrades' },
    { type: 'TENANT_PROVISION_FAILED', subject: 'Công ty TNHH Minh Khang', occurredAt: minutesAgo(60 * 24 * 12), link: '/tenants/9' },
    { type: 'BACKUP_FAILED', subject: 'bcphong', occurredAt: minutesAgo(60 * 24 * 20), link: '/backups' },
  ];

  return { systemAdmins, tenants, platformEvents };
}
