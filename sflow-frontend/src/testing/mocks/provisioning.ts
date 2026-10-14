/**
 * Giả lập KHỞI TẠO TENANT — như `ProvisioningService` của máy chủ thật (07 EP-03-10, UC-A02): sáu bước con chạy nối tiếp,
 * lưu tiến trình từng bước để hỏng giữa chừng thì chạy tiếp được từ bước lỗi (máy trạng thái chạy tiếp được, không phải
 * một giao dịch). Mock không có tiến trình nền: trạng thái được TÍNH LẠI mỗi lần ai đó hỏi tiến trình (EP-03-13, EP-03-11),
 * dựa vào thời điểm bắt đầu — mỗi bước giả định mất `STEP_MS`.
 *
 * Đi hết sáu bước thì vùng dữ liệu của tenant được tạo THẬT trong mock: đơn vị gốc mang tên doanh nghiệp, tài khoản quản trị
 * đầu tiên (mật khẩu tạm = mật khẩu mock, bắt đổi ở lần đăng nhập đầu), rồi tenant chuyển `ACTIVE` và "gửi" MAIL-01.
 *
 * Đầu dò thử nhánh lỗi (chỉ chế độ mock): mã tenant bắt đầu bằng `loi-` hỏng ở bước SEED_CATALOG trong lần chạy đầu.
 */
import type { MasterDb, MockProvisionRun, MockProvisionStep, MockTenant, ProvisionStepName, TenantDb } from './model';
import { LATEST_SCHEMA_VERSION } from './seed/master';
import { addUser, emptyTenantDb, root } from './seed/tenants';

/** Sáu bước con theo đúng thứ tự (07 EP-03-10). */
export const PROVISION_STEPS: readonly ProvisionStepName[] = [
  'CREATE_DATABASE',
  'CREATE_DB_USER',
  'MIGRATE',
  'SEED_CATALOG',
  'CREATE_ADMIN',
  'ACTIVATE',
];

/** Thời gian giả định của mỗi bước con, mili giây — đủ để màn SCR-14 thấy từng bước chạy. */
const STEP_MS = 700;
/** Mã tenant bắt đầu bằng tiền tố này thì lần chạy đầu hỏng ở bước nạp dữ liệu nền. */
export const FAILURE_PROBE_PREFIX = 'loi-';
/** Bước hỏng của đầu dò lỗi. */
const PROBE_FAIL_STEP: ProvisionStepName = 'SEED_CATALOG';
/** Số bước đầu (tạo CSDL, tạo tài khoản CSDL, dựng cấu trúc): hỏng ở đây thì vùng dữ liệu dở dang bị xoá (UC-A02 E2). */
const STEPS_THAT_DROP_PARTIAL_DB = 3;

/** Lý do lỗi giả định của từng bước — câu dễ hiểu, không lộ lỗi thô của hệ quản trị dữ liệu (NFR-27). */
const FAILURE_REASONS: Record<ProvisionStepName, string> = {
  CREATE_DATABASE: 'máy chủ dữ liệu từ chối tạo vùng dữ liệu mới',
  CREATE_DB_USER: 'không cấp được tài khoản truy cập vùng dữ liệu',
  MIGRATE: 'dựng cấu trúc dừng giữa chừng',
  SEED_CATALOG: 'hết thời gian chờ khi nạp danh mục quyền',
  CREATE_ADMIN: 'không tạo được tài khoản quản trị đầu tiên',
  ACTIVATE: 'không ghi được trạng thái kích hoạt',
};

/** Tham số bắt đầu một lần chạy khởi tạo. */
export interface StartProvisionOptions {
  /** Chạy từ bước thứ mấy, đếm từ 0. 0 = chạy từ đầu; chạy lại từ bước lỗi thì truyền chỉ số bước lỗi. */
  fromIndex: number;
  /** Tên đăng nhập của quản trị đầu tiên. */
  adminUsername: string;
  /** Họ tên quản trị đầu tiên. */
  adminFullName: string;
  /** `true` khi là lần chạy đầu — chỉ lần đầu đầu dò lỗi mới gây lỗi, để "chạy lại" thử được nhánh thành công. */
  firstRun: boolean;
}

/** Danh sách sáu bước ở trạng thái chưa chạy. */
function freshSteps(): MockProvisionStep[] {
  return PROVISION_STEPS.map((name) => ({ name, state: 'PENDING', durationMs: null }));
}

/** Bắt đầu (hoặc chạy lại) khởi tạo: tenant chuyển `PROVISIONING`, các bước từ `fromIndex` trở đi về chưa chạy. */
export function startProvision(tenant: MockTenant, options: StartProvisionOptions): void {
  const previousSteps = tenant.provision?.steps ?? freshSteps();
  const steps = previousSteps.map((step, index) =>
    index < options.fromIndex ? step : { ...step, state: 'PENDING' as const, durationMs: null },
  );
  const usesProbe = options.firstRun && tenant.code.startsWith(FAILURE_PROBE_PREFIX);
  const run: MockProvisionRun = {
    startedAt: Date.now(),
    startIndex: options.fromIndex,
    steps,
    failAt: usesProbe ? PROBE_FAIL_STEP : null,
    adminUsername: options.adminUsername,
    adminFullName: options.adminFullName,
  };
  tenant.provision = run;
  tenant.status = 'PROVISIONING';
  tenant.provisionError = null;
}

/** Tạo vùng dữ liệu và tài khoản quản trị đầu tiên, rồi kích hoạt tenant — bước cuối của khởi tạo. */
function activateTenant(master: MasterDb, tenantDbs: Record<string, TenantDb>, tenant: MockTenant, run: MockProvisionRun): void {
  const db = tenantDbs[tenant.code] ?? emptyTenantDb({ defaultLanguage: 'vi' }, ['Công ty'], [root(tenant.name)]);
  tenantDbs[tenant.code] = db;
  const adminExists = db.users.some((user) => user.username === run.adminUsername);
  if (!adminExists) {
    addUser(db, tenant.code, run.adminUsername, run.adminFullName, ['TENANT_ADMIN'], {
      email: tenant.adminEmail,
      mustChangePassword: true,
      privacyAckAt: null,
    });
  }

  tenant.status = 'ACTIVE';
  tenant.schemaVersion = LATEST_SCHEMA_VERSION;
  tenant.provisionError = null;

  const today = new Date().toISOString().slice(0, 10);
  for (const subscription of master.subscriptions) {
    const isFirstPeriod = subscription.tenantId === tenant.id && subscription.status === 'PENDING';
    if (isFirstPeriod && subscription.startDate <= today) {
      subscription.status = 'ACTIVE';
    }
  }

  const thisMonth = today.slice(0, 7);
  master.usages.push({
    tenantId: tenant.id,
    periodMonth: thisMonth,
    userCount: db.users.length,
    departmentCount: db.departments.length,
    storageUsedMb: 0,
    formTemplateCount: 0,
    ticketCount: 0,
    aiCallCount: 0,
    knowledgeChunkCount: 0,
    updatedAt: new Date().toISOString(),
  });

  // Gửi thư hỏng không làm hỏng khởi tạo (BR-70) — mock luôn gửi được
  master.mailOutbox.push({
    template: 'MAIL-01',
    to: tenant.adminEmail,
    subject: `[SFLOW] Doanh nghiệp ${tenant.name} đã được khởi tạo`,
    sentAt: new Date().toISOString(),
  });
}

/**
 * Tính lại tiến trình khởi tạo của một tenant theo thời gian đã trôi. Bước tới hạn thì xong (hoặc hỏng nếu là bước của
 * đầu dò lỗi); xong bước cuối thì kích hoạt tenant. Gọi nhiều lần không sao — bước đã xong không làm lại.
 */
export function advanceProvision(master: MasterDb, tenantDbs: Record<string, TenantDb>, tenant: MockTenant, now = Date.now()): void {
  const run = tenant.provision;
  if (!run || tenant.status !== 'PROVISIONING') {
    return;
  }
  const elapsed = now - run.startedAt;

  for (let index = run.startIndex; index < run.steps.length; index += 1) {
    const step = run.steps[index] as MockProvisionStep;
    if (step.state === 'DONE') continue;

    const stepStart = (index - run.startIndex) * STEP_MS;
    if (elapsed < stepStart) {
      return;
    }
    if (elapsed < stepStart + STEP_MS) {
      step.state = 'RUNNING';
      return;
    }

    // Bước đã tới hạn — xong hoặc hỏng
    step.durationMs = STEP_MS + index * 37;
    if (run.failAt === step.name) {
      step.state = 'FAILED';
      tenant.status = 'PROVISION_FAILED';
      tenant.provisionError = `${step.name}: ${FAILURE_REASONS[step.name]}`;
      run.failAt = null;
      if (index < STEPS_THAT_DROP_PARTIAL_DB) {
        delete tenantDbs[tenant.code];
      }
      return;
    }
    step.state = 'DONE';
    if (step.name === 'ACTIVATE') {
      activateTenant(master, tenantDbs, tenant, run);
    }
  }
}
