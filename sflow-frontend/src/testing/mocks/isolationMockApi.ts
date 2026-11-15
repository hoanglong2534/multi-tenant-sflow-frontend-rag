/**
 * Bộ điều hợp MOCK của kiểm chứng cô lập dữ liệu — cùng giao diện IsolationApi, cùng hành vi máy chủ thật:
 * mã doanh nghiệp LUÔN lấy từ mã đăng nhập qua `tenantSession`, không bao giờ từ đường dẫn; phép thử truy cập chéo chỉ
 * chạy trên vùng dữ liệu của phiên và trả "không thấy" giống hệt khi định danh không tồn tại — không phân biệt "thuộc
 * doanh nghiệp khác". Bể kết nối suy ra từ lần đăng nhập gần nhất ghi trong nhật ký từng doanh nghiệp.
 */
import type { IsolationApi } from '@/features/tenancy/api/isolationApi';
import { PROBE_TYPES, type NameCollisionRow, type ProbeResult, type TenantPool } from '@/features/tenancy/types/isolation';
import type { EndpointCode } from '@/lib/api/envelope';

import { getDb } from './db';
import { requireTenantAdmin } from './guard';
import { delay, fail } from './mockServer';
import type { MockTenant, TenantDb } from './model';
import { requireSystemAdmin } from './platformContext';
import { tenantDbOf, tenantSession } from './tenantContext';

/** Trần kết nối của một service tới một doanh nghiệp (`01` NFR-05). */
const MAX_CONNECTIONS_PER_TENANT = 2;
/** Bể nhàn rỗi quá chừng này thì bị thu hồi: 30 phút. */
const POOL_IDLE_EVICT_MS = 30 * 60_000;
/** Dùng trong chừng này coi như kết nối còn đang bận. */
const POOL_ACTIVE_WINDOW_MS = 60_000;
/** Định danh lớn nhất được thử. */
const MAX_PROBE_ID = 9_999_999_999;
const DEPT_CODE_MAX = 30;
const USERNAME_MAX = 50;

/** Lần đăng nhập gần nhất vào tenant, mili giây; `null` khi chưa ai đăng nhập — bể của tenant đó chưa được dựng. */
function lastLoginAt(db: TenantDb): number | null {
  const logins = db.auditLogs.filter((row) => row.action === 'LOGIN').map((row) => Date.parse(row.createdAt));
  return logins.length > 0 ? Math.max(...logins) : null;
}

/** Dung lượng CSDL giả: phần khung cố định cộng phần tăng theo số đơn, người dùng và nhật ký — đủ để các doanh nghiệp khác nhau. */
function databaseSizeOf(db: TenantDb): number {
  const EMPTY_DATABASE_BYTES = 8 * 1024 * 1024;
  const BYTES_PER_ROW = 4 * 1024;
  return EMPTY_DATABASE_BYTES + (db.tickets.length + db.users.length + db.auditLogs.length) * BYTES_PER_ROW;
}

/** Bể kết nối của một tenant nếu còn sống (dựng lười khi có người đăng nhập, thu hồi sau 30 phút nhàn rỗi). */
function poolOf(tenant: MockTenant, db: TenantDb, now: number): TenantPool | null {
  const lastUsed = lastLoginAt(db);
  if (lastUsed === null || now - lastUsed > POOL_IDLE_EVICT_MS) return null;
  const isBusy = now - lastUsed <= POOL_ACTIVE_WINDOW_MS;
  return {
    tenantCode: tenant.code,
    status: tenant.status,
    database: tenant.dbName,
    databaseSizeBytes: databaseSizeOf(db),
    activeConnections: isBusy ? 1 : 0,
    idleConnections: 1,
    maxConnections: MAX_CONNECTIONS_PER_TENANT,
    lastUsedAt: new Date(lastUsed).toISOString(),
    evictAfter: new Date(lastUsed + POOL_IDLE_EVICT_MS).toISOString(),
  };
}

/** Tìm định danh TRONG vùng dữ liệu của phiên; trả tên ngắn khi thấy. */
function findInOwnDb(db: TenantDb, type: ProbeResult['type'], id: number): string | null {
  if (type === 'TICKET') {
    const ticket = db.tickets.find((candidate) => candidate.id === id);
    if (!ticket) return null;
    const formName = db.formTemplates.find((form) => form.id === ticket.formId)?.formName ?? '';
    return `${ticket.ticketCode ?? 'Nháp'} — ${formName}`;
  }
  if (type === 'FORM_TEMPLATE') {
    const form = db.formTemplates.find((candidate) => candidate.id === id);
    return form ? `${form.formName} (${form.formCode} v${form.version})` : null;
  }
  if (type === 'USER') {
    const user = db.users.find((candidate) => candidate.id === id);
    return user ? `${user.fullName} (${user.username})` : null;
  }
  if (type === 'DEPARTMENT') {
    const department = db.departments.find((candidate) => candidate.id === id);
    return department ? `${department.name} (${department.code})` : null;
  }
  if (type === 'DOCUMENT') {
    const document = db.knowledgeDocuments.find((candidate) => candidate.id === id);
    return document ? `${document.docName} (${document.file.fileType})` : null;
  }
  return null;
}

/** Kiểm loại đối tượng và định danh của phép thử; sai → 400. */
function requireProbeInput(endpoint: EndpointCode, type: string, id: number): void {
  const isValidType = (PROBE_TYPES as readonly string[]).includes(type);
  const isValidId = Number.isInteger(id) && id >= 1 && id <= MAX_PROBE_ID;
  if (!isValidType || !isValidId) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'id', message: '' }] });
}

/** Bộ điều hợp mock của cổng kiểm chứng cô lập. */
export const isolationMockApi: IsolationApi = {
  async getIsolationStatus() {
    await delay();
    const { tenant, db, user } = tenantSession('EP-01-01');
    requireTenantAdmin('EP-01-01', db, user);
    // Vùng dữ liệu "đang kết nối" là chính vùng mà tenantSession vừa mở theo mã trong mã thông báo
    const connected = tenantDbOf(tenant.code) === db ? tenant.dbName : 'unknown';
    const pool = poolOf(tenant, db, Date.now());
    return {
      tenantCodeInToken: tenant.code,
      connectedDatabase: connected,
      expectedDatabase: tenant.dbName,
      sessionUsername: user.username,
      openConnections: Math.max(1, (pool?.activeConnections ?? 0) + (pool?.idleConnections ?? 0)),
      maxConnections: MAX_CONNECTIONS_PER_TENANT,
      match: connected === tenant.dbName,
      checkedAt: new Date().toISOString(),
    };
  },

  async probe(type, id) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-01-02');
    requireTenantAdmin('EP-01-02', db, user);
    requireProbeInput('EP-01-02', type, id);
    const label = findInOwnDb(db, type, id);
    // Luôn 200: "không thấy" chính là kết quả cần chứng minh, không phải lỗi
    return { type, id, found: label !== null, label, queriedDatabase: tenant.dbName, otherDatabasesTouched: 0 };
  },

  async callWithPathTenant(fakeTenantCode) {
    await delay();
    // Mã trên đường dẫn KHÔNG được dùng để chọn tenant — chỉ trả lại để giao diện đặt cạnh mã trong mã thông báo
    const { tenant, db, user } = tenantSession('EP-01-03');
    requireTenantAdmin('EP-01-03', db, user);
    return {
      tenantCodeInPath: fakeTenantCode,
      tenantCodeInToken: tenant.code,
      servedTenant: tenant.code,
      connectedDatabase: tenant.dbName,
      pathIgnored: true,
    };
  },

  async listTenantPools() {
    await delay();
    requireSystemAdmin('EP-01-04');
    const now = Date.now();
    const mockDb = getDb();
    return mockDb.master.tenants
      .map((tenant) => {
        const db = mockDb.tenantDbs[tenant.code];
        return db ? poolOf(tenant, db, now) : null;
      })
      .filter((pool): pool is TenantPool => pool !== null);
  },

  async checkNameCollision({ deptCode, username }) {
    await delay();
    requireSystemAdmin('EP-01-05');
    const dept = deptCode?.trim() ?? '';
    const name = username?.trim() ?? '';
    const isValid = (dept !== '' || name !== '') && dept.length <= DEPT_CODE_MAX && name.length <= USERNAME_MAX;
    if (!isValid) fail('EP-01-05', 400, 'MSG-58', { params: { n: 1 } });
    const mockDb = getDb();
    const rows: NameCollisionRow[] = [];
    // Mỗi doanh nghiệp ACTIVE mở vùng dữ liệu riêng, chỉ đếm — không đọc nội dung, không ghi gì
    for (const tenant of mockDb.master.tenants.filter((candidate) => candidate.status === 'ACTIVE')) {
      const db = mockDb.tenantDbs[tenant.code];
      if (!db || tenant.unreachable) continue;
      rows.push({
        tenantCode: tenant.code,
        deptCodeExists: dept ? db.departments.some((department) => department.code === dept) : null,
        usernameExists: name ? db.users.some((user) => user.username === name) : null,
      });
    }
    return rows;
  },
};
