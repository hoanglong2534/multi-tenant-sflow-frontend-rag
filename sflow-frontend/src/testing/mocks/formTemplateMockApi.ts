/**
 * Bộ điều hợp MOCK của mẫu đơn — cùng hành vi máy chủ thật: mỗi phiên bản là một bản ghi riêng cùng mã · sửa bản đang dùng
 * hay đã lưu trữ thì sinh bản nháp phiên bản mới (mỗi mã tối đa một bản nháp), đơn cũ không đổi cấu trúc · ghi bố cục một
 * lần cho cả mẫu đơn · xuất bản chạy lại năm điều kiện, thay bản đang dùng cũ, kiểm hạn mức gói · không có đường xoá cứng
 * mẫu đơn đã dùng. Phần đối chiếu quy trình, kiểm xuất bản nằm ở engine/ để trang tạo đơn dùng lại.
 */
import type { FormApi } from '@/features/form-template/api/formApi';
import type {
  CategoryRef,
  FieldReference,
  FormDetail,
  FormGeneralInput,
  FormRow,
  FormSaveResult,
  FormVersion,
  FormWorkflow,
  PublishCheck,
} from '@/features/form-template/types/form';
import type { PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';
import { checkFieldDefinition, duplicateFieldKeys } from '@/lib/forms/fieldRules';
import { FIELD_TYPES, FORM_CATEGORY_ICONS, FORM_STATUSES, FORM_TYPES, type FormStatus } from '@/types/enums';
import type { FormFieldDefinition } from '@/types/form';

import { recordAudit } from './audit';
import { getDb, saveDb } from './db';
import { toFieldDefinition } from './engine/conditionFields';
import { fieldKeysOf, formQuotaOf, missingConditions, publishChecks, referencesTo } from './engine/formChecks';
import { runningTicketCountOfCode, ticketCountOfCode, ticketCountOfVersion } from './engine/ticketCounts';
import { draftVersionOf, fieldsOf, formCodes, latestVersionOf, publishedFormCount, publishedVersionOf, versionsOf } from './engine/formVersions';
import { requirePermission } from './guard';
import type { MockFormField, MockFormTemplate, MockTenant, MockUser, TenantDb } from './model';
import { currentMonth, delay, fail } from './mockServer';
import { matchesQuery, paginate } from './query';
import { permissionsOf } from './rbac';
import { tenantSession } from './tenantContext';

const FORM_CODE_PATTERN = /^[A-Z0-9_-]{2,30}$/;
const NAME_MIN = 3;
const NAME_MAX = 200;
const DESCRIPTION_MAX = 500;
const REASON_MAX = 500;
/** Trạng thái lấy khi không truyền bộ lọc: nháp và đang dùng. */
const DEFAULT_STATUSES: FormStatus[] = ['DRAFT', 'PUBLISHED'];
/** Tên trạng thái mẫu đơn trong câu báo "đang ở trạng thái …". */
const STATUS_LABELS: Record<FormStatus, string> = { DRAFT: 'Nháp', PUBLISHED: 'Đang dùng', ARCHIVED: 'Đã thu hồi' };
/** Lọc lĩnh vực theo giá trị này nghĩa là "chưa phân loại". */
const UNCATEGORIZED = 0;
/** Thứ tự nhóm khi sắp mặc định: đang dùng → chỉ có nháp → đã thu hồi. */
const GROUP_ORDER = { PUBLISHED: 0, DRAFT: 1, ARCHIVED: 2 } as const;

/** Báo lỗi các ô của biểu mẫu → 400. */
function failFields(endpoint: EndpointCode, keys: string[]): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: keys.length }, fields: keys.map((key) => ({ key, message: '' })) });
}

/** Đọc phiên của lời gọi và kiểm quyền — mọi điểm cuối mẫu đơn mở đầu bằng hàm này. */
function session(endpoint: EndpointCode, ...anyOf: PermissionCode[]) {
  const context = tenantSession(endpoint);
  requirePermission(endpoint, context.db, context.user, ...anyOf);
  return context;
}

/** Tìm phiên bản mẫu đơn; không có → 404. */
function findForm(endpoint: EndpointCode, db: TenantDb, id: number): MockFormTemplate {
  const form = db.formTemplates.find((candidate) => candidate.id === id);
  if (!form) fail(endpoint, 404, 'MSG-32');
  return form;
}

/** Mẫu đơn không ở trạng thái cần → 409 "đang ở trạng thái …". */
function failWrongStatus(endpoint: EndpointCode, form: MockFormTemplate): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Mẫu đơn', ten: `${form.formName} v${form.version}`, trangThai: STATUS_LABELS[form.status] } });
}

/** Tham chiếu tên của một người; `null` khi không có. */
function personRef(db: TenantDb, userId: number) {
  const user = db.users.find((candidate) => candidate.id === userId);
  return user ? { id: user.id, name: user.fullName } : null;
}

/** Lĩnh vực rút gọn của một phiên bản; `null` khi chưa phân loại. */
function categoryRef(db: TenantDb, categoryId: number | null): CategoryRef | null {
  const category = db.formCategories.find((candidate) => candidate.id === categoryId);
  if (!category) return null;
  const icon = FORM_CATEGORY_ICONS.find((name) => name === category.icon) ?? null;
  return { id: category.id, categoryName: category.categoryName, icon };
}

/** Quy trình rút gọn của một phiên bản kèm số bước; `null` khi chưa gán. */
function workflowRef(db: TenantDb, workflowId: number | null): FormWorkflow | null {
  const workflow = db.workflows.find((candidate) => candidate.id === workflowId);
  if (!workflow) return null;
  const stepCount = db.workflowSteps.filter((step) => step.workflowId === workflow.id).length;
  return { id: workflow.id, workflowName: workflow.workflowName, stepCount, status: workflow.status };
}

/** Đổi bản ghi phiên bản thành dữ liệu trang sửa, xem trước. */
function toDetail(db: TenantDb, form: MockFormTemplate): FormDetail {
  const versions = versionsOf(db, form.formCode);
  const latest = versions.at(-1) ?? form;
  return {
    id: form.id,
    formCode: form.formCode,
    formName: form.formName,
    description: form.description,
    category: categoryRef(db, form.categoryId),
    formType: form.formType,
    workflow: workflowRef(db, form.workflowId),
    version: form.version,
    status: form.status,
    archiveReason: form.archiveReason,
    createdBy: personRef(db, form.createdBy),
    createdAt: form.createdAt,
    fields: fieldsOf(db, form.id).map(toFieldDefinition),
    latestVersionId: latest.id,
    versionCount: versions.length,
    publishedVersion: publishedVersionOf(db, form.formCode)?.version ?? null,
    ticketCount: ticketCountOfVersion(db, form.id),
    ticketCountOfCode: ticketCountOfCode(db, form.formCode),
  };
}

/** Một dòng bảng mẫu đơn cho một mã — dựng từ phiên bản mới nhất. */
function toRow(db: TenantDb, formCode: string): FormRow | null {
  const latest = latestVersionOf(db, formCode);
  if (!latest) return null;
  const published = publishedVersionOf(db, formCode);
  return {
    id: latest.id,
    formCode,
    formName: latest.formName,
    description: latest.description,
    category: categoryRef(db, latest.categoryId),
    formType: latest.formType,
    workflow: workflowRef(db, latest.workflowId),
    version: latest.version,
    status: latest.status,
    archiveReason: latest.archiveReason,
    publishedVersion: published?.version ?? null,
    publishedId: published?.id ?? null,
    hasDraft: draftVersionOf(db, formCode) !== undefined,
    fieldCount: fieldsOf(db, latest.id).length,
    ticketCount: ticketCountOfCode(db, formCode),
    runningTicketCount: runningTicketCountOfCode(db, formCode),
    createdBy: personRef(db, latest.createdBy),
    createdAt: latest.createdAt,
  };
}

/** Nhóm của một dòng khi lọc và sắp: có bản đang dùng → đang dùng; không có mà có nháp → nháp; còn lại → đã thu hồi. */
function rowGroup(row: FormRow): FormStatus {
  if (row.publishedVersion !== null) return 'PUBLISHED';
  if (row.hasDraft) return 'DRAFT';
  return 'ARCHIVED';
}

/** `true` khi dòng khớp bộ lọc trạng thái: mã có bản đang dùng, có bản nháp hoặc chỉ còn bản đã thu hồi. */
function matchesStatuses(row: FormRow, statuses: FormStatus[]): boolean {
  const states: FormStatus[] = [];
  if (row.publishedVersion !== null) states.push('PUBLISHED');
  if (row.hasDraft) states.push('DRAFT');
  if (states.length === 0) states.push('ARCHIVED');
  return states.some((state) => statuses.includes(state));
}

/** Kiểm thông tin chung; trả bản đã cắt khoảng trắng. Quy trình chỉ nhận quy trình đang dùng. */
function cleanGeneral(endpoint: EndpointCode, db: TenantDb, input: FormGeneralInput) {
  const formName = input.formName?.trim() ?? '';
  const description = input.description?.trim() || null;
  const errors: string[] = [];
  if (formName.length < NAME_MIN || formName.length > NAME_MAX) errors.push('formName');
  if (description && description.length > DESCRIPTION_MAX) errors.push('description');
  const categoryId = input.categoryId ?? null;
  if (categoryId !== null && !db.formCategories.some((category) => category.id === categoryId)) errors.push('categoryId');
  if (!FORM_TYPES.includes(input.formType)) errors.push('formType');
  const workflowId = input.workflowId ?? null;
  const workflow = db.workflows.find((candidate) => candidate.id === workflowId);
  if (workflowId !== null && workflow?.status !== 'PUBLISHED') errors.push('workflowId');
  if (errors.length > 0) failFields(endpoint, errors);
  return { formName, description, categoryId, formType: input.formType, workflowId };
}

/** Kiểm mã mẫu đơn mới: đúng dạng và chưa phiên bản nào dùng (kể cả bản đã thu hồi). */
function assertNewFormCode(endpoint: EndpointCode, db: TenantDb, code: string | undefined): string {
  const formCode = code?.trim() ?? '';
  if (!FORM_CODE_PATTERN.test(formCode)) failFields(endpoint, ['formCode']);
  if (db.formTemplates.some((form) => form.formCode === formCode)) {
    fail(endpoint, 400, 'MSG-86', { params: { ma: formCode }, fields: [{ key: 'formCode', message: '' }] });
  }
  return formCode;
}

/** Chép mọi trường của một phiên bản sang phiên bản khác (khoá trường mới). */
function copyFields(db: TenantDb, fromId: number, toId: number): void {
  for (const field of fieldsOf(db, fromId)) {
    db.seq.formField += 1;
    db.formFields.push({ ...field, id: db.seq.formField, formId: toId, rules: { ...field.rules } });
  }
}

/** Thêm một phiên bản nháp mới, chép thông tin chung từ `base`. */
function insertDraft(db: TenantDb, user: MockUser, base: Omit<MockFormTemplate, 'id' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt' | 'archivedAt' | 'archiveReason'>) {
  const now = new Date().toISOString();
  db.seq.formTemplate += 1;
  const draft: MockFormTemplate = {
    ...base,
    id: db.seq.formTemplate,
    status: 'DRAFT',
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    archiveReason: null,
  };
  db.formTemplates.push(draft);
  return draft;
}

/**
 * Phiên bản sẽ nhận thay đổi — sao chép khi sửa: bản nháp thì sửa tại chỗ; bản đang dùng hay đã lưu trữ thì sửa bản nháp
 * sẵn có của mã, chưa có thì sinh bản nháp `version + 1` chép đủ trường.
 * @returns phiên bản nhận thay đổi và khoá bản gốc khi đã chuyển sang bản nháp khác.
 */
function editableVersion(db: TenantDb, user: MockUser, form: MockFormTemplate): { target: MockFormTemplate; redirectedFromId?: number } {
  if (form.status === 'DRAFT') return { target: form };
  const existingDraft = draftVersionOf(db, form.formCode);
  if (existingDraft) return { target: existingDraft, redirectedFromId: form.id };
  const latestVersion = latestVersionOf(db, form.formCode)?.version ?? form.version;
  const { formCode, formName, description, categoryId, formType, workflowId } = form;
  const draft = insertDraft(db, user, { formCode, formName, description, categoryId, formType, workflowId, version: latestVersion + 1 });
  copyFields(db, form.id, draft.id);
  return { target: draft, redirectedFromId: form.id };
}

/** Ghi lại số mẫu đơn đang dùng vào bộ đếm mức dùng tháng này — bộ đếm do hệ thống tự cập nhật trong phiên doanh nghiệp. */
function syncUsageCounter(tenant: MockTenant, db: TenantDb): void {
  const usage = getDb().master.usages.find((row) => row.tenantId === tenant.id && row.periodMonth === currentMonth());
  if (usage) usage.formTemplateCount = publishedFormCount(db);
}

/** Đọc một trường gửi lên thành bản đã cắt khoảng trắng; ô chữ rỗng thành `null`. */
function normalizeField(field: FormFieldDefinition): FormFieldDefinition {
  const blankToNull = (text: string | null | undefined) => (text?.trim() ? text.trim() : null);
  const options = field.options?.map((option) => option.trim()) ?? null;
  const extensions = field.validation.allowedExtensions?.map((item) => item.trim().toLowerCase()) ?? null;
  return {
    ...field,
    fieldKey: field.fieldKey?.trim() ?? '',
    fieldLabel: field.fieldLabel?.trim() ?? '',
    placeholder: blankToNull(field.placeholder),
    helpText: blankToNull(field.helpText),
    defaultValue: blankToNull(field.defaultValue),
    options: options && options.length > 0 ? options : null,
    validation: {
      ...field.validation,
      isRequired: field.validation.isRequired === true,
      customPattern: blankToNull(field.validation.customPattern),
      errorMessage: blankToNull(field.validation.errorMessage),
      allowedExtensions: extensions && extensions.length > 0 ? extensions : null,
    },
  };
}

/**
 * Kiểm cả bố cục gửi lên: kiểu trường hợp lệ, từng trường đúng luật, mã không trùng. Trùng mã → 400 riêng chỉ đúng ô mã
 * của trường trùng; lỗi khác gom một lần, khoá dạng `fields[2].maxValue`.
 */
function validateLayout(endpoint: EndpointCode, fields: FormFieldDefinition[]): void {
  const duplicates = duplicateFieldKeys(fields);
  const duplicateIndex = fields.findIndex((field, index) => duplicates.has(field.fieldKey) && fields.findIndex((other) => other.fieldKey === field.fieldKey) !== index);
  if (duplicateIndex >= 0) {
    const fieldKey = fields[duplicateIndex]?.fieldKey ?? '';
    fail(endpoint, 400, 'MSG-88', { params: { ma: fieldKey }, fields: [{ key: `fields[${duplicateIndex}].fieldKey`, message: '' }] });
  }
  const errors: string[] = [];
  fields.forEach((field, index) => {
    if (!FIELD_TYPES.includes(field.fieldType)) {
      errors.push(`fields[${index}].fieldType`);
      return;
    }
    checkFieldDefinition(field).forEach((error) => errors.push(`fields[${index}].${error.property}`));
  });
  if (errors.length > 0) failFields(endpoint, errors);
}

/**
 * Chặn đổi mã của trường đang bị điều kiện quy trình tham chiếu — so trường gửi lên với trường cũ cùng khoá ở phiên bản
 * đang sửa. Đổi mã phải sửa điều kiện trước.
 */
function assertReferencedKeysKept(endpoint: EndpointCode, db: TenantDb, source: MockFormTemplate, fields: FormFieldDefinition[]): void {
  const oldFields = fieldsOf(db, source.id);
  fields.forEach((field, index) => {
    const old = oldFields.find((candidate) => candidate.id === field.id);
    if (!old || old.fieldKey === field.fieldKey) return;
    if (referencesTo(db, source.workflowId, old.fieldKey).length > 0) {
      fail(endpoint, 400, 'MSG-88', { params: { ma: old.fieldKey }, fields: [{ key: `fields[${index}].fieldKey`, message: '' }] });
    }
  });
}

/** Điều kiện quy trình trỏ tới trường bị bỏ khỏi bố cục mới — vẫn xoá, chỉ báo lại để trang điều kiện đánh dấu lỗi. */
function brokenConditionsAfter(db: TenantDb, source: MockFormTemplate, fields: FormFieldDefinition[]): FieldReference[] {
  const keptKeys = new Set(fields.map((field) => field.fieldKey));
  return fieldsOf(db, source.id)
    .filter((old) => !keptKeys.has(old.fieldKey))
    .flatMap((old) => referencesTo(db, source.workflowId, old.fieldKey));
}

/** Thay toàn bộ trường của một phiên bản bằng bố cục mới; thứ tự trong mảng thành thứ tự hiển thị 1 → n. */
function replaceFields(db: TenantDb, target: MockFormTemplate, fields: FormFieldDefinition[]): void {
  const ownIds = new Set(fieldsOf(db, target.id).map((field) => field.id));
  db.formFields = db.formFields.filter((field) => field.formId !== target.id);
  fields.forEach((field, index) => {
    // Giữ khoá cũ khi trường thuộc chính phiên bản này; trường mới hoặc trường chép từ bản gốc nhận khoá mới
    let id = field.id ?? 0;
    if (!ownIds.has(id)) {
      db.seq.formField += 1;
      id = db.seq.formField;
    }
    const record: MockFormField = {
      id,
      formId: target.id,
      fieldKey: field.fieldKey,
      fieldLabel: field.fieldLabel,
      fieldType: field.fieldType,
      orderIndex: index + 1,
      placeholder: field.placeholder,
      helpText: field.helpText,
      defaultValue: field.defaultValue,
      options: field.options,
      rules: { ...field.validation },
    };
    db.formFields.push(record);
  });
}

/** Ghi một dòng nhật ký về mẫu đơn. */
function auditForm(db: TenantDb, user: MockUser, form: MockFormTemplate, detail: string): void {
  recordAudit(db, { actorUserId: user.id, action: 'FORM_PUBLISH', target: { type: 'FORM', id: String(form.id), label: form.formName }, detail });
}

/** Từ chối xuất bản theo điều kiện chưa đạt: chỉ thiếu hạn mức → 429; chỉ điều kiện giải không được → câu riêng; còn lại → danh sách. */
function failPublish(checks: PublishCheck[], form: MockFormTemplate, db: TenantDb): never {
  const failed = checks.filter((check) => !check.passed);
  const quota = checks.find((check) => check.no === 5)?.quota;
  if (failed.length === 1 && failed[0]?.no === 5 && quota) {
    fail('EP-06-15', 429, 'MSG-43', { params: { tenGoi: quota.packageName, hanMuc: quota.limit ?? 0, hienTai: quota.published } });
  }
  if (failed.length === 1 && failed[0]?.no === 4) {
    const workflowName = workflowRef(db, form.workflowId)?.workflowName ?? '';
    fail('EP-06-15', 422, 'MSG-87', { params: { ten: workflowName } });
  }
  fail('EP-06-15', 422, 'MSG-113', {
    params: { doiTuong: 'Mẫu đơn', thaoTac: 'xuất bản', n: failed.length },
    fields: failed.map((check) => ({ key: `check-${check.no}`, message: check.message })),
  });
}

/** Bộ điều hợp mock của cổng mẫu đơn. */
export const formTemplateMockApi: FormApi = {
  async listForms({ categoryId, status, formType, workflowId, q, ...page }) {
    await delay();
    const { tenant, db } = session('EP-06-06', 'FORM_VIEW');
    const statuses = status?.length ? status : DEFAULT_STATUSES;
    if (!statuses.every((value) => FORM_STATUSES.includes(value))) failFields('EP-06-06', ['status']);
    const rows = formCodes(db)
      .map((code) => toRow(db, code))
      .filter((row): row is FormRow => row !== null)
      .filter((row) => matchesStatuses(row, statuses))
      .filter((row) => !categoryId?.length || categoryId.includes(row.category?.id ?? UNCATEGORIZED))
      .filter((row) => !formType || row.formType === formType)
      .filter((row) => workflowId === undefined || row.workflow?.id === workflowId)
      .filter((row) => matchesQuery(q, row.formCode, row.formName))
      // Mặc định: đang dùng lên trước, rồi nhiều đơn hơn, rồi theo tên
      .sort((a, b) => {
        const byGroup = GROUP_ORDER[rowGroup(a)] - GROUP_ORDER[rowGroup(b)];
        if (byGroup !== 0) return byGroup;
        if (a.ticketCount !== b.ticketCount) return b.ticketCount - a.ticketCount;
        return a.formName.localeCompare(b.formName, 'vi');
      });
    const getters = { formCode: (row: FormRow) => row.formCode, formName: (row: FormRow) => row.formName, createdAt: (row: FormRow) => row.createdAt };
    return { ...paginate('EP-06-06', rows, page, getters, null), quota: formQuotaOf(tenant, db) };
  },

  async getForm(id) {
    await delay();
    const { db } = session('EP-06-07', 'FORM_VIEW');
    return toDetail(db, findForm('EP-06-07', db, id));
  },

  async createForm(input) {
    await delay();
    const { db, user } = session('EP-06-08', 'FORM_CREATE');
    const clean = cleanGeneral('EP-06-08', db, input);
    const formCode = assertNewFormCode('EP-06-08', db, input.formCode);
    const form = insertDraft(db, user, { ...clean, formCode, version: 1 });
    saveDb();
    return toDetail(db, form);
  },

  async updateForm(id, input) {
    await delay();
    const { db, user } = session('EP-06-09', 'FORM_EDIT');
    const source = findForm('EP-06-09', db, id);
    const clean = cleanGeneral('EP-06-09', db, input);
    const { target, redirectedFromId } = editableVersion(db, user, source);
    Object.assign(target, clean, { updatedAt: new Date().toISOString() });
    saveDb();
    const workflowWarnings = target.workflowId === null ? [] : missingConditions(db, target.workflowId, fieldKeysOf(db, target.id));
    const result: FormSaveResult = { ...toDetail(db, target), workflowWarnings };
    if (redirectedFromId !== undefined) result.redirectedFromId = redirectedFromId;
    return result;
  },

  async deleteForm(id) {
    await delay();
    const { db } = session('EP-06-10', 'FORM_EDIT');
    const form = findForm('EP-06-10', db, id);
    // Đơn chỉ tạo được từ bản đang dùng nên bản nháp không có đơn tham chiếu; bản đang dùng, đã thu hồi không có đường xoá cứng
    if (form.status !== 'DRAFT') failWrongStatus('EP-06-10', form);
    db.formFields = db.formFields.filter((field) => field.formId !== form.id);
    db.formTemplates = db.formTemplates.filter((candidate) => candidate.id !== form.id);
    saveDb();
  },

  async checkWorkflow(id, workflowId) {
    await delay();
    const { db } = session('EP-06-11', 'FORM_EDIT');
    const form = findForm('EP-06-11', db, id);
    if (!db.workflows.some((workflow) => workflow.id === workflowId)) failFields('EP-06-11', ['workflowId']);
    const missing = missingConditions(db, workflowId, fieldKeysOf(db, form.id));
    return { resolvable: missing.length === 0, missing };
  },

  async saveFields(id, fields) {
    await delay();
    const { db, user } = session('EP-06-12', 'FORM_EDIT');
    const source = findForm('EP-06-12', db, id);
    const cleaned = (fields ?? []).map(normalizeField);
    validateLayout('EP-06-12', cleaned);
    assertReferencedKeysKept('EP-06-12', db, source, cleaned);
    const brokenConditions = brokenConditionsAfter(db, source, cleaned);
    const { target, redirectedFromId } = editableVersion(db, user, source);
    replaceFields(db, target, cleaned);
    target.updatedAt = new Date().toISOString();
    saveDb();
    const result: FormSaveResult = { ...toDetail(db, target), brokenConditions };
    if (redirectedFromId !== undefined) result.redirectedFromId = redirectedFromId;
    return result;
  },

  async listFieldReferences(id, fieldKey) {
    await delay();
    const { db } = session('EP-06-13', 'FORM_EDIT', 'FORM_VIEW');
    const form = findForm('EP-06-13', db, id);
    return referencesTo(db, form.workflowId, fieldKey);
  },

  async checkPublish(id) {
    await delay();
    const { tenant, db } = session('EP-06-14', 'FORM_PUBLISH');
    return publishChecks(tenant, db, findForm('EP-06-14', db, id));
  },

  async publishForm(id) {
    await delay();
    const { tenant, db, user } = session('EP-06-15', 'FORM_PUBLISH');
    const form = findForm('EP-06-15', db, id);
    // Xuất bản lại bản đã thu hồi chỉ được khi nó vẫn là phiên bản mới nhất; bản cũ hơn phải khôi phục thành bản nháp mới
    const isLatest = latestVersionOf(db, form.formCode)?.id === form.id;
    const canPublish = form.status === 'DRAFT' || (form.status === 'ARCHIVED' && isLatest);
    if (!canPublish) failWrongStatus('EP-06-15', form);
    const checks = publishChecks(tenant, db, form);
    if (checks.some((check) => !check.passed)) failPublish(checks, form, db);

    const now = new Date().toISOString();
    const previous = publishedVersionOf(db, form.formCode);
    if (previous && previous.id !== form.id) {
      Object.assign(previous, { status: 'ARCHIVED', archiveReason: 'SUPERSEDED', archivedAt: now, updatedAt: now });
    }
    Object.assign(form, { status: 'PUBLISHED', archiveReason: null, archivedAt: null, updatedAt: now });
    auditForm(db, user, form, `Xuất bản mẫu đơn ${form.formCode} phiên bản v${form.version}`);
    syncUsageCounter(tenant, db);
    saveDb();
    return toDetail(db, form);
  },

  async archiveForm(id, reason) {
    await delay();
    const { tenant, db, user } = session('EP-06-16', 'FORM_ARCHIVE');
    const form = findForm('EP-06-16', db, id);
    if (form.status !== 'PUBLISHED') failWrongStatus('EP-06-16', form);
    const cleanReason = reason?.trim() || null;
    if (cleanReason && cleanReason.length > REASON_MAX) failFields('EP-06-16', ['reason']);
    const now = new Date().toISOString();
    Object.assign(form, { status: 'ARCHIVED', archiveReason: 'WITHDRAWN', archivedAt: now, updatedAt: now });
    // Loại thao tác của nhật ký chưa có "thu hồi mẫu đơn" — ghi chung loại xuất bản, nội dung nói rõ là thu hồi
    auditForm(db, user, form, `Thu hồi mẫu đơn ${form.formCode} v${form.version}${cleanReason ? ` — lý do: ${cleanReason}` : ''}`);
    syncUsageCounter(tenant, db);
    saveDb();
    return toDetail(db, form);
  },

  async duplicateForm(id, input) {
    await delay();
    const { db, user } = session('EP-06-17', 'FORM_CREATE');
    const source = findForm('EP-06-17', db, id);
    const formName = input.formName?.trim() ?? '';
    if (formName.length < NAME_MIN || formName.length > NAME_MAX) failFields('EP-06-17', ['formName']);
    const formCode = assertNewFormCode('EP-06-17', db, input.formCode);
    const workflow = db.workflows.find((candidate) => candidate.id === source.workflowId);
    // Chỉ chép quy trình còn đang dùng — quy trình đã lưu trữ không gán được cho mẫu đơn mới
    const workflowId = input.copyWorkflow && workflow?.status === 'PUBLISHED' ? workflow.id : null;
    const copy = insertDraft(db, user, {
      formCode,
      formName,
      description: source.description,
      categoryId: source.categoryId,
      formType: source.formType,
      workflowId,
      version: 1,
    });
    copyFields(db, source.id, copy.id);
    saveDb();
    return toDetail(db, copy);
  },

  async listVersions(id) {
    await delay();
    const { db, user } = session('EP-06-18', 'FORM_VIEW');
    const form = findForm('EP-06-18', db, id);
    const canSeeTickets = permissionsOf(db, user).includes('TICKET_VIEW_ALL');
    return versionsOf(db, form.formCode)
      .reverse()
      .map((version): FormVersion => {
        const row: FormVersion = {
          id: version.id,
          version: version.version,
          status: version.status,
          archiveReason: version.archiveReason,
          workflowName: workflowRef(db, version.workflowId)?.workflowName ?? null,
          createdAt: version.createdAt,
          createdBy: personRef(db, version.createdBy),
          fieldCount: fieldsOf(db, version.id).length,
        };
        if (canSeeTickets) row.ticketCount = ticketCountOfVersion(db, version.id);
        return row;
      });
  },

  async restoreVersion(id, sourceVersionId) {
    await delay();
    const { db, user } = session('EP-06-19', 'FORM_EDIT');
    const form = findForm('EP-06-19', db, id);
    const source = findForm('EP-06-19', db, sourceVersionId);
    if (source.formCode !== form.formCode || source.status !== 'ARCHIVED') failFields('EP-06-19', ['sourceVersionId']);
    const existingDraft = draftVersionOf(db, form.formCode);
    if (existingDraft) failWrongStatus('EP-06-19', existingDraft);
    // Thông tin chung lấy theo phiên bản mới nhất (tên, lĩnh vực, quy trình hiện hành); chỉ cấu trúc trường lấy từ bản cũ
    const latest = latestVersionOf(db, form.formCode) ?? form;
    const { formCode, formName, description, categoryId, formType, workflowId } = latest;
    const draft = insertDraft(db, user, { formCode, formName, description, categoryId, formType, workflowId, version: latest.version + 1 });
    copyFields(db, source.id, draft.id);
    saveDb();
    return toDetail(db, draft);
  },
};
