/**
 * Bộ điều hợp MOCK của khoá dịch vụ mô hình ngôn ngữ và trang Mức dùng trợ lý. Khoá riêng lưu trong vùng dữ liệu của chính
 * doanh nghiệp, chỉ trả bản che (4 ký tự đầu, 4 ký tự cuối); lưu, gỡ khoá ghi nhật ký hoạt động không kèm giá trị khoá.
 * Kiểm thử khoá: mock coi khoá đúng dạng khoá Google (`AIza` + 35 ký tự, hoặc dạng mới `AQ.` + 40–80 ký tự) là hợp lệ;
 * khoá hợp lệ tận cùng bằng `HETLUOT` giả làm khoá đúng nhưng đã hết hạn mức của nhà cung cấp. Số token và lượt hỏi theo ngày
 * sinh tất định từ tổng lượt hỏi của tháng.
 */
import type { AiConfigApi } from '@/features/assistant/api/aiConfigApi';
import type { AiKeyConfig, AiUsage, DailyCalls } from '@/features/assistant/types/aiConfig';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordAudit } from './audit';
import { getDb, saveDb } from './db';
import { indexedChunkTotal, knowledgeStorageBytes } from './engine/knowledgeCounts';
import { advanceKnowledge } from './engine/knowledgeIndexing';
import { requireModule, requirePermission } from './guard';
import type { MockTenant, TenantDb } from './model';
import { currentMonth, delay, fail, firstDayOfNextMonth, today } from './mockServer';
import { seededRandom } from './seed/random';
import { packageOf, tenantSession } from './tenantContext';

const MB = 1024 * 1024;
/** Độ dài khoá riêng hợp lệ, ký tự. */
const KEY_MIN = 20;
const KEY_MAX = 340;
/** Số ký tự đầu và cuối của khoá được hiện trong bản che. */
const MASK_VISIBLE = 4;
const MASK_DOTS = '••••••••••••';
/** Dạng khoá Google mà mock coi là hợp lệ khi kiểm thử: dạng cũ `AIza…` hoặc dạng `AQ.…` AI Studio cấp hiện nay. */
const VALID_KEY_PATTERN = /^(AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z_-]{40,80})$/;
/** Đuôi của khoá hợp lệ mà mock coi là đã hết hạn mức của nhà cung cấp. */
const QUOTA_EXHAUSTED_SUFFIX = 'HETLUOT';
/** Nhà cung cấp giả hẹn gọi lại sau chừng này khi khoá hết hạn mức, mili giây. */
const QUOTA_RETRY_AFTER_MS = 3 * 60 * 60 * 1000;
/** Thời gian phản hồi giả của dịch vụ khi kiểm thử khoá, mili giây. */
const TEST_LATENCY_MIN_MS = 400;
const TEST_LATENCY_SPREAD_MS = 500;
/** Số token trung bình mỗi lượt hỏi nằm trong khoảng này. */
const TOKENS_PER_CALL_MIN = 5_200;
const TOKENS_PER_CALL_SPREAD = 800;
/** Ngày cuối tuần ít lượt hỏi hơn — hệ số nhân. */
const WEEKEND_WEIGHT = 0.25;

/** Kiểm phiên, mô-đun trợ lý ảo và quyền quản lý kho. */
function session(endpoint: EndpointCode) {
  const context = tenantSession(endpoint);
  requireModule(endpoint, context.tenant, 'ai');
  requirePermission(endpoint, context.db, context.user, 'KNOWLEDGE_MANAGE');
  return context;
}

/** Bản che của khoá: 4 ký tự đầu, dãy chấm, 4 ký tự cuối. */
function maskKey(key: string): string {
  return `${key.slice(0, MASK_VISIBLE)}${MASK_DOTS}${key.slice(-MASK_VISIBLE)}`;
}

/** Trạng thái khoá trả cho trang. */
function toConfig(db: TenantDb): AiKeyConfig {
  const key = db.settings.llmApiKey;
  if (!key) return { mode: 'PLATFORM_KEY', maskedKey: null, updatedAt: null };
  return { mode: 'TENANT_KEY', maskedKey: maskKey(key), updatedAt: db.settings.llmKeyUpdatedAt };
}

/** Số ngày của tháng `yyyy-MM`. */
function daysInMonth(month: string): number {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/**
 * Chia tổng lượt hỏi của tháng cho từng ngày (tới hôm nay nếu là tháng hiện tại), ngày cuối tuần ít hơn; tất định theo
 * doanh nghiệp và tháng.
 */
function dailyCalls(tenant: MockTenant, month: string, total: number): DailyCalls[] {
  const lastDay = month === currentMonth() ? Number(today().slice(8, 10)) : daysInMonth(month);
  const random = seededRandom(tenant.id * 1000 + Number(month.replace('-', '')));
  const days = Array.from({ length: lastDay }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const isWeekend = weekday === 0 || weekday === 6;
    return { date, weight: (0.4 + random.next()) * (isWeekend ? WEEKEND_WEIGHT : 1) };
  });
  const weightSum = days.reduce((sum, day) => sum + day.weight, 0) || 1;
  const result = days.map((day) => ({ date: day.date, calls: Math.floor((total * day.weight) / weightSum) }));
  // Phần dư do làm tròn dồn vào ngày cuối để tổng đúng bằng số lượt của tháng
  const assigned = result.reduce((sum, day) => sum + day.calls, 0);
  const last = result[result.length - 1];
  if (last) last.calls += total - assigned;
  return result;
}

/** Số liệu trang Mức dùng trợ lý của một tháng. */
function buildUsage(db: TenantDb, tenant: MockTenant, month: string): AiUsage {
  const pkg = packageOf(tenant);
  const rows = getDb().master.usages.filter((usage) => usage.tenantId === tenant.id);
  const months = [...new Set(rows.map((usage) => usage.periodMonth))].sort((a, b) => b.localeCompare(a));
  const row = rows.find((usage) => usage.periodMonth === month);
  const isCurrent = month === currentMonth();
  const count = (statuses: readonly string[]) => db.knowledgeDocuments.filter((document) => statuses.includes(document.status)).length;
  const calls = row?.aiCallCount ?? 0;
  const random = seededRandom(tenant.id * 31 + Number(month.replace('-', '')));
  const tokensPerCall = TOKENS_PER_CALL_MIN + random.int(0, TOKENS_PER_CALL_SPREAD);
  let chunkUsed = row?.knowledgeChunkCount ?? 0;
  if (isCurrent) chunkUsed = indexedChunkTotal(db);
  const usesOwnKey = Boolean(db.settings.llmApiKey);
  return {
    month,
    months,
    hasData: row !== undefined,
    keyMode: usesOwnKey ? 'TENANT_KEY' : 'PLATFORM_KEY',
    packageName: pkg.packageName,
    // Như máy chủ thật: hỏi bằng khoá riêng thì bộ đếm hạn mức của gói không tăng — mock coi cả tháng đều dùng khoá riêng,
    // còn số câu đã hỏi vẫn có ở biểu đồ theo ngày và số token
    aiCallUsed: usesOwnKey ? 0 : calls,
    aiCallLimit: pkg.maxAiCallsPerMonth,
    resetDate: firstDayOfNextMonth(month),
    chunkUsed,
    chunkLimit: pkg.maxKnowledgeChunks,
    documentTotal: db.knowledgeDocuments.length,
    documentIndexed: count(['INDEXED']),
    documentProcessing: count(['UPLOADED', 'PROCESSING']),
    documentFailed: count(['FAILED']),
    knowledgeStorageMb: Math.round((knowledgeStorageBytes(db) / MB) * 10) / 10,
    storageLimitGb: pkg.storageLimitGb,
    tokenTotal: calls * tokensPerCall,
    tokenAveragePerCall: calls > 0 ? tokensPerCall : 0,
    daily: row ? dailyCalls(tenant, month, calls) : [],
    // Mock không giả lập trần ngày chung của nền tảng
    platformDailyLimitReached: false,
    platformResetAt: null,
  };
}

/** Bộ điều hợp mock của cổng khoá mô hình ngôn ngữ và mức dùng. */
export const aiConfigMockApi: AiConfigApi = {
  async getConfig() {
    await delay();
    const { db } = session('EP-11-10');
    return toConfig(db);
  },

  async saveKey(apiKey) {
    await delay();
    const { db, user } = session('EP-11-11');
    const key = apiKey.trim();
    const isValidLength = key.length >= KEY_MIN && key.length <= KEY_MAX;
    if (!isValidLength || /\s/.test(key)) fail('EP-11-11', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'apiKey', message: '' }] });
    const hadKey = db.settings.llmApiKey !== null;
    db.settings.llmApiKey = key;
    db.settings.llmKeyUpdatedAt = new Date().toISOString();
    recordAudit(db, { actorUserId: user.id, action: 'LLM_KEY_CHANGE', detail: hadKey ? 'Đổi khoá riêng của dịch vụ mô hình ngôn ngữ' : 'Đặt khoá riêng của dịch vụ mô hình ngôn ngữ' });
    saveDb();
    return toConfig(db);
  },

  async removeKey() {
    await delay();
    const { db, user } = session('EP-11-12');
    db.settings.llmApiKey = null;
    db.settings.llmKeyUpdatedAt = null;
    recordAudit(db, { actorUserId: user.id, action: 'LLM_KEY_CHANGE', detail: 'Gỡ khoá riêng — quay về khoá của nền tảng' });
    saveDb();
    return toConfig(db);
  },

  async testKey(apiKey) {
    await delay();
    const { db, user } = session('EP-11-13');
    const typed = apiKey?.trim() ?? '';
    const key = typed || db.settings.llmApiKey;
    if (!key) fail('EP-11-13', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'apiKey', message: '' }] });
    const valid = VALID_KEY_PATTERN.test(key);
    if (!valid && !typed) {
      // Khoá đang lưu bị dịch vụ từ chối — ghi nhật ký để quản trị doanh nghiệp thấy ở trang Nhật ký hoạt động
      recordAudit(db, { actorUserId: user.id, action: 'LLM_KEY_INVALID', detail: 'Khoá riêng đang lưu bị dịch vụ mô hình ngôn ngữ từ chối khi kiểm thử' });
      saveDb();
    }
    if (valid && key.endsWith(QUOTA_EXHAUSTED_SUFFIX)) {
      return { valid, latencyMs: null, quotaExhausted: true, retryAt: new Date(Date.now() + QUOTA_RETRY_AFTER_MS).toISOString() };
    }
    const latencyMs = valid ? TEST_LATENCY_MIN_MS + Math.round(Math.random() * TEST_LATENCY_SPREAD_MS) : null;
    return { valid, latencyMs, quotaExhausted: false, retryAt: null };
  },

  async getUsage(month) {
    await delay();
    const { db, tenant } = session('EP-11-21');
    const period = month ?? currentMonth();
    if (!/^\d{4}-\d{2}$/.test(period) || period > currentMonth()) fail('EP-11-21', 400, 'MSG-58', { params: { n: 1 } });
    if (advanceKnowledge(db, tenant)) saveDb();
    return buildUsage(db, tenant, period);
  },
};
