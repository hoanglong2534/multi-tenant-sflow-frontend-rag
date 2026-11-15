/**
 * Seed LỊCH SỬ VẬN HÀNH của Master DB (giám sát, nâng cấp, sao lưu, nhật ký nền tảng, cảnh báo): một lần nâng cấp V3 → V4
 * ba ngày trước (một doanh nghiệp lỗi), sao lưu hằng ngày của ba doanh nghiệp demo, nhật ký nền tảng mẫu. Các dòng lỗi ở đây
 * chính là nguồn cảnh báo của quản trị viên nền tảng — số cảnh báo trong 7 / 30 ngày phải khớp kiểm thử e2e thông báo (4 / 6).
 * Chạy SAU khi vùng dữ liệu tenant đã có thông báo, nhật ký — bản sao lưu chụp lại vùng dữ liệu lúc đó.
 */
import { recordPlatformAudit } from '../audit';
import type { MasterDb, MockTenant, TenantDb } from '../model';
import { advanceUpgrades, createBackup, createFailedBackup, planUpgradeRun } from '../operations';

import { minutesAgo } from './random';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** Giờ chạy sao lưu hằng ngày: 02:00 giờ Việt Nam = 19:00 UTC ngày hôm trước. */
const DAILY_BACKUP_UTC_HOUR = 19;
/** Phiên bản trước lần nâng cấp mẫu. */
const VERSION_BEFORE_SEED_RUN = '3';
/** Mã lần nâng cấp mẫu — cố định để kiểm thử, tài liệu tra được. */
const SEED_RUN_CODE = '6f1c2a9e-3b7d-4c51-9a20-5e8d4b1f0c37';

/** Tìm tenant theo mã; seed sai mã là lỗi lập trình nên ném lỗi nêu rõ mã. */
function tenantByCode(master: MasterDb, code: string): MockTenant {
  const found = master.tenants.find((tenant) => tenant.code === code);
  if (!found) throw new Error(`Seed vận hành: không có tenant mã "${code}"`);
  return found;
}

/** Mốc sao lưu hằng ngày cách hôm nay `daysAgo` ngày, mili giây. */
function dailyBackupAt(now: number, daysAgo: number): number {
  const today = new Date(now);
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - daysAgo, DAILY_BACKUP_UTC_HOUR);
}

/**
 * Lần nâng cấp V3 → V4 ba ngày trước cho ba doanh nghiệp demo và `matketnoi`. Đặt các doanh nghiệp đó về V3 rồi để chính
 * lần chạy đưa lên V4 — phiên bản hiện tại là KẾT QUẢ của lịch sử, không ghi tay hai nơi. `matketnoi` không kết nối được
 * nên lỗi, giữ V3.
 */
function seedUpgradeHistory(master: MasterDb, now: number): void {
  const tenants = ['bcphong', 'hoanglong', 'congphong', 'matketnoi'].map((code) => tenantByCode(master, code));
  for (const tenant of tenants) tenant.schemaVersion = VERSION_BEFORE_SEED_RUN;
  planUpgradeRun(master, { runCode: SEED_RUN_CODE, tenants, adminId: 1, startAt: now - 3 * DAY_MS });
  advanceUpgrades(master, now);
}

/**
 * Sao lưu hằng ngày: `bcphong` 8 ngày (bản thứ 8 bị dọn tệp) và một lần lỗi 20 ngày trước; `hoanglong` 3 ngày;
 * `congphong` lỗi đêm qua và 3 ngày trước đó thành công.
 */
function seedBackupHistory(master: MasterDb, tenantDbs: Record<string, TenantDb>, now: number): void {
  const scheduled = (code: string, daysAgo: number) => {
    const tenant = tenantByCode(master, code);
    const db = tenantDbs[code];
    if (!db) throw new Error(`Seed vận hành: tenant "${code}" chưa có vùng dữ liệu`);
    createBackup(master, tenant, db, { type: 'SCHEDULED', adminId: null, at: dailyBackupAt(now, daysAgo) });
  };

  createFailedBackup(
    master,
    tenantByCode(master, 'bcphong'),
    { type: 'SCHEDULED', adminId: null, at: now - 20 * DAY_MS },
    'pg_dump thoát với mã 1: hết dung lượng thư mục tạm',
  );
  for (let daysAgo = 8; daysAgo >= 1; daysAgo -= 1) scheduled('bcphong', daysAgo);
  for (let daysAgo = 3; daysAgo >= 1; daysAgo -= 1) scheduled('hoanglong', daysAgo);
  for (let daysAgo = 4; daysAgo >= 2; daysAgo -= 1) scheduled('congphong', daysAgo);
  createFailedBackup(
    master,
    tenantByCode(master, 'congphong'),
    { type: 'SCHEDULED', adminId: null, at: now - 26 * HOUR_MS },
    'Mất kết nối tới vùng dữ liệu giữa chừng khi xuất bảng ticket_steps',
  );
}

/** Nhật ký nền tảng mẫu, rải trong 40 ngày — đủ các nhóm thao tác để trang nhật ký nền tảng lọc được. */
function seedPlatformAuditLogs(master: MasterDb, now: number): void {
  const tenantId = (code: string) => tenantByCode(master, code).id;
  const at = (minutes: number) => minutesAgo(minutes, now);
  const rows: Parameters<typeof recordPlatformAudit>[1][] = [
    {
      actorAdminId: 1,
      tenantId: null,
      action: 'ADMIN_LOCK',
      targetType: 'SYSTEM_ADMIN',
      targetId: 'sa.ngung',
      detail: 'ACTIVE → INACTIVE',
      createdAt: '2026-09-05T03:10:00Z',
    },
    {
      actorAdminId: 1,
      tenantId: tenantId('minhkhang'),
      action: 'TENANT_CREATE',
      targetType: 'TENANT',
      targetId: 'minhkhang',
      detail: 'Tạo doanh nghiệp, gói PROFESSIONAL',
      createdAt: at(12 * 24 * 60 + 5),
    },
    {
      actorAdminId: 1,
      tenantId: tenantId('chamdut'),
      action: 'TENANT_TERMINATE',
      targetType: 'TENANT',
      targetId: 'chamdut',
      detail: 'ACTIVE → TERMINATED · Lý do: Khách hàng không gia hạn',
      createdAt: at(10 * 24 * 60),
    },
    {
      actorAdminId: 1,
      tenantId: null,
      action: 'PACKAGE_UPDATE',
      targetType: 'PACKAGE',
      targetId: 'PROFESSIONAL',
      detail: 'Số lượt trợ lý mỗi tháng: 400 → 500',
      createdAt: at(6 * 24 * 60),
    },
    {
      actorAdminId: 1,
      tenantId: tenantId('tamkhoa'),
      action: 'TENANT_SUSPEND',
      targetType: 'TENANT',
      targetId: 'tamkhoa',
      detail: 'ACTIVE → SUSPENDED · Lý do: Chậm thanh toán hai kỳ liên tiếp',
      createdAt: at(5 * 24 * 60),
    },
    {
      actorAdminId: 1,
      tenantId: null,
      action: 'ADMIN_CREATE',
      targetType: 'SYSTEM_ADMIN',
      targetId: 'sa.doimatkhau',
      detail: 'Tạo tài khoản, buộc đổi mật khẩu ở lần đăng nhập đầu',
      createdAt: at(2 * 24 * 60),
    },
    { actorAdminId: 1, tenantId: null, action: 'LOGIN', targetType: 'SYSTEM_ADMIN', targetId: 'sysadmin', createdAt: at(20 * 60) },
    {
      actorAdminId: 1,
      tenantId: tenantId('bcphong'),
      action: 'INVOICE_CREATE',
      targetType: 'INVOICE',
      targetId: 'HD-202610-0001',
      detail: 'Kỳ 01/09/2026 – 31/08/2027 · 1.500.000 ₫',
      // Khớp ngày lập của hoá đơn seed (08:00 giờ Việt Nam ngày 01/10/2026)
      createdAt: '2026-10-01T01:00:00Z',
    },
    { actorAdminId: 1, tenantId: null, action: 'LOGOUT', targetType: 'SYSTEM_ADMIN', targetId: 'sysadmin', createdAt: at(19 * 60) },
    {
      // Dò mật khẩu ở tenant — nguồn cảnh báo SECURITY_ALERT của chuông System Admin
      actorAdminId: null,
      tenantId: tenantId('hoanglong'),
      action: 'SECURITY_ALERT',
      targetType: 'TENANT',
      targetId: 'hoanglong',
      detail: 'Đăng nhập sai 5 lần liên tiếp vào tài khoản admin từ 203.0.113.7 — khoá tạm 15 phút',
      ipAddress: '203.0.113.7',
      createdAt: at(35),
    },
  ];
  for (const row of rows) recordPlatformAudit(master, row);
}

/** Seed lịch sử vận hành của Master: nâng cấp, sao lưu, nhật ký nền tảng. */
export function seedOperations(master: MasterDb, tenantDbs: Record<string, TenantDb>, now = Date.now()): void {
  seedPlatformAuditLogs(master, now);
  seedUpgradeHistory(master, now);
  seedBackupHistory(master, tenantDbs, now);
}
