/**
 * Bộ điều hợp MOCK của nhập nhân viên hàng loạt — cùng hành vi máy chủ thật: kiểm cấu trúc cột trước, sai thì không xử lý
 * dòng nào · tối đa 500 dòng, 2 MB · kiểm từng dòng (thiếu ô, trùng tên đăng nhập trong doanh nghiệp hoặc trong tệp, thư sai
 * hoặc trùng, đơn vị, chức danh, vai trò không tồn tại) · xem trước không ghi gì · xác nhận đọc lại tệp, kiểm hạn mức cho cả
 * lô trước khi tạo bất kỳ ai.
 * Đọc được cả tệp Excel `.xlsx` (trang tính đầu tiên) lẫn CSV; dòng trống và dòng ghi chú bắt đầu bằng `#` được bỏ qua.
 */
import type { UserImportApi } from '@/features/organization/api/userImportApi';
import type { ImportPreview, ImportRow, ImportRowError, UserInput } from '@/features/organization/types/user';
import type { EndpointCode } from '@/lib/api/envelope';
import { isLanguage, type Language } from '@/types/enums';

import { recordAudit } from './audit';
import { toXlsxFile } from './xlsx';
import { saveDb } from './db';
import { requirePermission } from './guard';
import type { MockTenant, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { tenantSession } from './tenantContext';
import { createAccount, emailTaken, invalidUserFields, normalizeEmail, remainingSeats, userQuotaOf, usernameTaken } from './userRules';

/** Tám cột của tệp nhập, theo đúng thứ tự trong tệp mẫu. */
const COLUMNS = [
  { key: 'username', label: 'Tên đăng nhập' },
  { key: 'fullName', label: 'Họ và tên' },
  { key: 'email', label: 'Thư điện tử' },
  { key: 'phone', label: 'Điện thoại' },
  { key: 'departmentCode', label: 'Mã đơn vị' },
  { key: 'positionCode', label: 'Mã chức danh' },
  { key: 'roleCodes', label: 'Mã vai trò' },
  { key: 'language', label: 'Ngôn ngữ' },
] as const;

/** Khoá một cột của tệp nhập. */
type ColumnKey = (typeof COLUMNS)[number]['key'];

/** Một dòng dữ liệu đọc từ tệp: khoá cột → giá trị đã cắt khoảng trắng. */
type RawRow = Record<ColumnKey, string>;

const MAX_ROWS = 500;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
/** Dòng bắt đầu bằng ký tự này là dòng ghi chú của tệp mẫu — bỏ qua khi đọc. */
const COMMENT_PREFIX = '#';
/** Cột bắt buộc phải có giá trị. */
const REQUIRED_COLUMNS: ColumnKey[] = ['username', 'fullName', 'email', 'departmentCode', 'positionCode'];

/** Một dòng đã kiểm, kèm dữ liệu để tạo tài khoản khi hợp lệ. */
interface CheckedRow extends ImportRow {
  /** Dữ liệu hồ sơ khi dòng hợp lệ; `null` khi lỗi. */
  input: UserInput | null;
  /** Vai trò ghi trong tệp; rỗng = lấy vai trò mặc định của chức danh. */
  roleIds: number[];
}

/** Tách một dòng CSV thành các ô; hiểu ô bọc ngoặc kép và ngoặc kép nhân đôi bên trong. */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (inQuotes && char === '"' && line[index + 1] === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

/** Các dòng có nội dung của tệp CSV kèm số dòng gốc; bỏ dấu BOM, dòng trống, dòng ghi chú. */
function readCsvLines(text: string): { lineNo: number; cells: string[] }[] {
  const withoutBom = text.replace(/^\uFEFF/, '');
  return withoutBom
    .split(/\r?\n/)
    .map((line, index) => ({ lineNo: index + 1, line }))
    .filter(({ line }) => line.trim() !== '' && !line.trim().startsWith(COMMENT_PREFIX))
    .map(({ lineNo, line }) => ({ lineNo, cells: splitCsvLine(line) }));
}

/** So dòng tiêu đề với tám cột của mẫu; thiếu hoặc thừa cột → 400 nêu rõ cột nào. */
function assertHeader(endpoint: EndpointCode, header: string[]): void {
  const expected = COLUMNS.map((column) => column.label);
  const present = header.filter((label) => label !== '');
  const missing = expected.filter((label) => !present.includes(label));
  const extra = present.filter((label) => !expected.includes(label as (typeof expected)[number]));
  if (missing.length === 0 && extra.length === 0) return;
  const none = 'không có';
  fail(endpoint, 400, 'MSG-110', {
    params: { danhSachThieu: missing.join(', ') || none, danhSachThua: extra.join(', ') || none },
  });
}

/** Đổi các ô của một dòng thành bản ghi theo khoá cột, dựa vào vị trí cột trong dòng tiêu đề. */
function toRawRow(header: string[], cells: string[]): RawRow {
  const row = {} as RawRow;
  for (const column of COLUMNS) {
    const position = header.indexOf(column.label);
    row[column.key] = position >= 0 ? (cells[position] ?? '') : '';
  }
  return row;
}

/** Chữ của một ô bảng tính: ngày đổi thành `yyyy-MM-dd`, số và đúng/sai thành chữ, ô trống thành chuỗi rỗng. */
function spreadsheetCellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

/** Các dòng có nội dung của trang tính đầu tiên kèm số dòng trong Excel; bỏ dòng trống, dòng ghi chú. */
async function readSpreadsheetLines(file: File): Promise<{ lineNo: number; cells: string[] }[]> {
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(file);
  return rows
    .map((row, index) => ({ lineNo: index + 1, cells: row.map(spreadsheetCellText) }))
    .filter(({ cells }) => cells.some((cell) => cell !== '') && !(cells[0] ?? '').startsWith(COMMENT_PREFIX));
}

/** Đọc tệp thành các dòng dữ liệu kèm số dòng gốc; kiểm dung lượng, cấu trúc cột, số dòng. */
async function readRows(endpoint: EndpointCode, file: File): Promise<{ lineNo: number; raw: RawRow }[]> {
  if (file.size > MAX_FILE_BYTES) fail(endpoint, 400, 'MSG-111');
  const isSpreadsheet = file.name.toLowerCase().endsWith('.xlsx');
  const lines = isSpreadsheet ? await readSpreadsheetLines(file) : readCsvLines(await file.text());
  const [headerLine, ...dataLines] = lines;
  if (!headerLine) fail(endpoint, 400, 'MSG-110', { params: { danhSachThieu: COLUMNS.map((c) => c.label).join(', '), danhSachThua: 'không có' } });
  assertHeader(endpoint, headerLine.cells);
  if (dataLines.length > MAX_ROWS) fail(endpoint, 400, 'MSG-111');
  return dataLines.map(({ lineNo, cells }) => ({ lineNo, raw: toRawRow(headerLine.cells, cells) }));
}

/** Câu lỗi của một ô sai định dạng, theo tên ô của hồ sơ nhân viên. */
const FIELD_MESSAGES: Partial<Record<keyof UserInput, ImportRowError>> = {
  username: { column: 'username', message: 'Tên đăng nhập 3–50 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang.' },
  fullName: { column: 'fullName', message: 'Họ và tên phải từ 3 đến 100 ký tự.' },
  email: { column: 'email', message: 'Thư điện tử sai định dạng.' },
  phone: { column: 'phone', message: 'Số điện thoại 9–20 ký tự, chỉ gồm số và các dấu + ( ) . -' },
  language: { column: 'language', message: 'Ngôn ngữ chỉ nhận vi hoặc en.' },
};

/** Kiểm một dòng dữ liệu; dùng tập tên đăng nhập, thư đã gặp ở các dòng trước để bắt trùng ngay trong tệp. */
function checkRow(db: TenantDb, lineNo: number, raw: RawRow, seen: { usernames: Set<string>; emails: Set<string> }): CheckedRow {
  const errors: ImportRowError[] = [];
  for (const key of REQUIRED_COLUMNS) {
    if (raw[key] === '') {
      const label = COLUMNS.find((column) => column.key === key)?.label ?? key;
      errors.push({ column: key, message: `Thiếu ô bắt buộc: ${label}.` });
    }
  }
  const department = db.departments.find((candidate) => candidate.code === raw.departmentCode);
  if (raw.departmentCode && !department) errors.push({ column: 'departmentCode', message: `Đơn vị ${raw.departmentCode} không có trong cây tổ chức.` });
  const position = db.positions.find((candidate) => candidate.code === raw.positionCode);
  if (raw.positionCode && !position) errors.push({ column: 'positionCode', message: `Chức danh ${raw.positionCode} không có trong danh mục.` });
  const roleCodes = raw.roleCodes.split(',').map((code) => code.trim()).filter((code) => code !== '');
  const unknownRoles = roleCodes.filter((code) => !db.roles.some((role) => role.code === code));
  if (unknownRoles.length > 0) errors.push({ column: 'roleCodes', message: `Vai trò không tồn tại: ${unknownRoles.join(', ')}.` });
  const language: Language = isLanguage(raw.language) ? raw.language : 'vi';
  if (raw.language && !isLanguage(raw.language)) errors.push(FIELD_MESSAGES.language as ImportRowError);

  const input: UserInput = {
    username: raw.username,
    fullName: raw.fullName,
    email: raw.email,
    phone: raw.phone || null,
    gender: null,
    dob: null,
    departmentId: department?.id ?? 0,
    positionId: position?.id ?? 0,
    language,
    mustChangePassword: true,
  };
  // Lỗi định dạng từng ô; đơn vị, chức danh đã báo ở trên bằng câu cụ thể hơn
  for (const field of invalidUserFields(db, input, true)) {
    const message = FIELD_MESSAGES[field];
    const alreadyReported = errors.some((error) => error.column === field);
    if (message && !alreadyReported && raw[field as ColumnKey] !== '') errors.push(message);
  }
  if (position && department && position.departmentId !== null && position.departmentId !== department.id) {
    errors.push({ column: 'positionCode', message: `Chức danh ${raw.positionCode} chỉ dùng cho đơn vị khác.` });
  }
  const usernameKey = raw.username.toLowerCase();
  if (raw.username && usernameTaken(db, raw.username)) errors.push({ column: 'username', message: 'Tên đăng nhập đã tồn tại.' });
  else if (raw.username && seen.usernames.has(usernameKey)) errors.push({ column: 'username', message: 'Tên đăng nhập trùng một dòng khác trong tệp.' });
  const emailKey = normalizeEmail(raw.email);
  if (raw.email && (emailTaken(db, raw.email) || seen.emails.has(emailKey))) errors.push({ column: 'email', message: 'Thư điện tử đã được dùng.' });
  seen.usernames.add(usernameKey);
  seen.emails.add(emailKey);

  const valid = errors.length === 0;
  const roleIds = db.roles.filter((role) => roleCodes.includes(role.code)).map((role) => role.id);
  return { row: lineNo, valid, username: raw.username, fullName: raw.fullName, errors, input: valid ? input : null, roleIds };
}

/** Đọc và kiểm toàn bộ tệp. */
async function checkFile(endpoint: EndpointCode, db: TenantDb, file: File): Promise<CheckedRow[]> {
  const rows = await readRows(endpoint, file);
  const seen = { usernames: new Set<string>(), emails: new Set<string>() };
  return rows.map(({ lineNo, raw }) => checkRow(db, lineNo, raw, seen));
}

/** Kết quả xem trước trả cho giao diện — bỏ dữ liệu nội bộ của từng dòng. */
function toPreview(tenant: MockTenant, db: TenantDb, fileName: string, checked: CheckedRow[]): ImportPreview {
  const quota = userQuotaOf(tenant, db);
  const validCount = checked.filter((row) => row.valid).length;
  return {
    fileName,
    validCount,
    errorCount: checked.length - validCount,
    quota: { limit: quota.limit, current: quota.current, remaining: remainingSeats(tenant, db) },
    rows: checked.map(({ row, valid, username, fullName, errors }) => ({ row, valid, username, fullName, errors })),
  };
}

/** Dòng ví dụ và ghi chú danh mục của tệp mẫu — mã đơn vị, chức danh, vai trò đang có của chính doanh nghiệp. */
function templateNotes(db: TenantDb): string[][] {
  const departments = db.departments.map((department) => `${department.code} (${department.name})`).join('; ');
  const positions = db.positions.map((position) => `${position.code} (${position.name})`).join('; ');
  const roles = db.roles.filter((role) => !role.isSystem).map((role) => `${role.code} (${role.name})`).join('; ');
  return [
    [`${COMMENT_PREFIX} Mã đơn vị hợp lệ: ${departments}`],
    [`${COMMENT_PREFIX} Mã chức danh hợp lệ: ${positions}`],
    [`${COMMENT_PREFIX} Mã vai trò hợp lệ (cách nhau dấu phẩy, bỏ trống = vai trò mặc định của chức danh): ${roles}`],
    [`${COMMENT_PREFIX} Ngôn ngữ: vi hoặc en. Dòng bắt đầu bằng ${COMMENT_PREFIX} được bỏ qua khi nhập.`],
  ];
}

/** Bộ điều hợp mock của cổng nhập nhân viên. */
export const userImportMockApi: UserImportApi = {
  async downloadTemplate() {
    await delay();
    const { db, user } = tenantSession('EP-05-35');
    requirePermission('EP-05-35', db, user, 'USER_CREATE');
    const firstDepartment = db.departments.find((department) => department.parentId !== null) ?? db.departments[0];
    const firstPosition = db.positions[db.positions.length - 1];
    const example = ['nguyenvana', 'Nguyễn Văn A', 'nguyenvana@vidu.vn', '0901234567', firstDepartment?.code ?? '', firstPosition?.code ?? '', '', 'vi'];
    const header = COLUMNS.map((column) => column.label);
    return toXlsxFile([{ name: 'Nhân viên', header, rows: [example, ...templateNotes(db)] }], 'mau-nhap-nhan-vien.xlsx');
  },

  async previewImport(file) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-36');
    requirePermission('EP-05-36', db, user, 'USER_CREATE');
    const checked = await checkFile('EP-05-36', db, file);
    return toPreview(tenant, db, file.name, checked);
  },

  async confirmImport(file, sendMail) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-37');
    requirePermission('EP-05-37', db, user, 'USER_CREATE');
    // Máy chủ không giữ trạng thái giữa hai bước — đọc và kiểm lại từ đầu
    const checked = await checkFile('EP-05-37', db, file);
    const validRows = checked.filter((row) => row.input !== null);
    const remaining = remainingSeats(tenant, db);
    if (remaining !== null && validRows.length > remaining) {
      const quota = userQuotaOf(tenant, db);
      fail('EP-05-37', 429, 'MSG-112', { params: { x: validRows.length, k: remaining, n: quota.current, m: quota.limit ?? 0 } });
    }
    let mailFailed = 0;
    for (const row of validRows) {
      if (!row.input) continue;
      const roleIds = row.roleIds.length > 0 ? row.roleIds : undefined;
      const { mailSent } = createAccount(tenant, db, row.input, { roleIds, sendAccountMail: sendMail });
      if (!mailSent) mailFailed += 1;
    }
    const skipped = checked.length - validRows.length;
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_IMPORT',
      detail: `Nhập ${checked.length} dòng từ tệp ${file.name} · tạo ${validRows.length}, bỏ qua ${skipped}`,
    });
    saveDb();
    return { created: validRows.length, skipped, mailFailed };
  },
};
