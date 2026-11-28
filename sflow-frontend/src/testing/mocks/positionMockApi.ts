/**
 * Bộ điều hợp MOCK của chức danh — cùng hành vi máy chủ thật: mã chức danh duy nhất, khoá sau khi lưu · thứ bậc 1 → 99,
 * nhiều chức danh được cùng bậc · vai trò mặc định ghi lại toàn bộ mỗi lần lưu · không xoá chức danh còn người giữ.
 */
import type { PositionApi } from '@/features/organization/api/positionApi';
import type { PositionInput, PositionRow, PositionSaveResult } from '@/features/organization/types/organization';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordAudit } from './audit';
import { saveDb } from './db';
import { requirePermission } from './guard';
import type { MockPosition, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { departmentById } from './orgTree';
import { matchesQuery, paginate } from './query';
import { tenantSession } from './tenantContext';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 100;
const RANK_MIN = 1;
const RANK_MAX = 99;
const DESCRIPTION_MAX = 500;

/** Báo lỗi một ô của biểu mẫu → 400. */
function failField(endpoint: EndpointCode, key: string): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
}

/** Số người đang giữ chức danh (không tính người đã xoá mềm). */
function holderCountOf(db: TenantDb, positionId: number): number {
  return db.users.filter((user) => user.positionId === positionId && user.status !== 'INACTIVE').length;
}

/** Đổi bản ghi chức danh thành dòng trả về. */
function toPositionRow(db: TenantDb, position: MockPosition): PositionRow {
  const department = db.departments.find((candidate) => candidate.id === position.departmentId);
  const defaultRoles = position.defaultRoleIds
    .map((roleId) => db.roles.find((role) => role.id === roleId))
    .filter((role) => role !== undefined)
    .map((role) => ({ id: role.id, roleName: role.name }));
  return {
    id: position.id,
    positionCode: position.code,
    positionName: position.name,
    rankLevel: position.rankLevel,
    department: department ? { id: department.id, deptName: department.name } : null,
    description: position.description,
    defaultRoles,
    holderCount: holderCountOf(db, position.id),
  };
}

/** Kiểm các ô chung của thêm và sửa; trả bản đã cắt khoảng trắng. */
function validateCommon(endpoint: EndpointCode, db: TenantDb, input: PositionInput): PositionInput {
  const positionName = input.positionName?.trim() ?? '';
  const description = input.description?.trim() || null;
  if (positionName.length < NAME_MIN || positionName.length > NAME_MAX) failField(endpoint, 'positionName');
  const isValidRank = Number.isInteger(input.rankLevel) && input.rankLevel >= RANK_MIN && input.rankLevel <= RANK_MAX;
  if (!isValidRank) failField(endpoint, 'rankLevel');
  if (description && description.length > DESCRIPTION_MAX) failField(endpoint, 'description');
  if (input.departmentId !== null) departmentById(endpoint, db, input.departmentId);
  const roleIds = [...new Set(input.defaultRoleIds ?? [])];
  if (!roleIds.every((roleId) => db.roles.some((role) => role.id === roleId))) failField(endpoint, 'defaultRoleIds');
  return { ...input, positionName, description, defaultRoleIds: roleIds };
}

/** Tìm chức danh theo khoá; không có → 404. */
function findPosition(endpoint: EndpointCode, db: TenantDb, id: number): MockPosition {
  const position = db.positions.find((candidate) => candidate.id === id);
  if (!position) fail(endpoint, 404, 'MSG-32');
  return position;
}

/**
 * Dòng trả về sau khi lưu. Câu nhắc đổi thứ bậc chỉ có khi một bước quy trình đang xác định người xử lý theo cấp bậc —
 * mock chưa có quy trình nên luôn `null`.
 */
function toSaveResult(db: TenantDb, position: MockPosition): PositionSaveResult {
  return { ...toPositionRow(db, position), rankWarning: null };
}

/** Bộ điều hợp mock của cổng chức danh. */
export const positionMockApi: PositionApi = {
  async listPositions({ departmentId, q, ...page }) {
    await delay();
    const { db, user } = tenantSession('EP-05-12');
    requirePermission('EP-05-12', db, user, 'POSITION_VIEW', 'POSITION_EDIT');
    const rows = db.positions
      .filter((position) => departmentId === undefined || position.departmentId === departmentId)
      .filter((position) => matchesQuery(q, position.code, position.name))
      .map((position) => toPositionRow(db, position));
    const getters = {
      rankLevel: (row: PositionRow) => row.rankLevel,
      positionCode: (row: PositionRow) => row.positionCode,
      positionName: (row: PositionRow) => row.positionName,
    };
    return paginate('EP-05-12', rows, page, getters, 'rankLevel,asc');
  },

  async createPosition(input) {
    await delay();
    const { db, user } = tenantSession('EP-05-13');
    requirePermission('EP-05-13', db, user, 'POSITION_EDIT');
    const positionCode = input.positionCode?.trim() ?? '';
    const isValidCode = positionCode.length >= CODE_MIN && positionCode.length <= CODE_MAX && CODE_PATTERN.test(positionCode);
    if (!isValidCode) failField('EP-05-13', 'positionCode');
    const clean = validateCommon('EP-05-13', db, input);
    if (db.positions.some((position) => position.code === positionCode)) {
      fail('EP-05-13', 400, 'MSG-61', { params: { giaTri: positionCode }, fields: [{ key: 'positionCode', message: '' }] });
    }
    db.seq.position += 1;
    const position: MockPosition = {
      id: db.seq.position,
      code: positionCode,
      name: clean.positionName,
      rankLevel: clean.rankLevel,
      departmentId: clean.departmentId,
      description: clean.description,
      defaultRoleIds: clean.defaultRoleIds,
    };
    db.positions.push(position);
    recordAudit(db, {
      actorUserId: user.id,
      action: 'ORG_CHANGE',
      target: { type: 'POSITION', id: String(position.id), label: position.name },
      detail: `Thêm chức danh ${position.code}, bậc ${position.rankLevel}`,
    });
    saveDb();
    return toSaveResult(db, position);
  },

  async updatePosition(id, input) {
    await delay();
    const { db, user } = tenantSession('EP-05-14');
    requirePermission('EP-05-14', db, user, 'POSITION_EDIT');
    const position = findPosition('EP-05-14', db, id);
    const clean = validateCommon('EP-05-14', db, input);
    const rankBefore = position.rankLevel;
    position.name = clean.positionName;
    position.rankLevel = clean.rankLevel;
    position.departmentId = clean.departmentId;
    position.description = clean.description;
    position.defaultRoleIds = clean.defaultRoleIds;
    const rankNote = rankBefore === position.rankLevel ? '' : ` · bậc ${rankBefore} → ${position.rankLevel}`;
    recordAudit(db, {
      actorUserId: user.id,
      action: 'ORG_CHANGE',
      target: { type: 'POSITION', id: String(position.id), label: position.name },
      detail: `Sửa chức danh ${position.code}${rankNote}`,
    });
    saveDb();
    return toSaveResult(db, position);
  },

  async deletePosition(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-15');
    requirePermission('EP-05-15', db, user, 'POSITION_EDIT');
    const position = findPosition('EP-05-15', db, id);
    const holders = holderCountOf(db, id);
    if (holders > 0) fail('EP-05-15', 422, 'MSG-78', { params: { ten: position.name, n: holders } });
    db.positions = db.positions.filter((candidate) => candidate.id !== id);
    recordAudit(db, {
      actorUserId: user.id,
      action: 'ORG_CHANGE',
      target: { type: 'POSITION', id: String(position.id), label: null },
      detail: `Xoá chức danh ${position.code} — ${position.name}`,
    });
    saveDb();
  },
};
