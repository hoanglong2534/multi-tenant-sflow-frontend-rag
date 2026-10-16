/**
 * Bộ điều hợp MOCK của cấp tổ chức — cùng hành vi máy chủ thật: tối đa 5 cấp tính cả cấp gốc · tên cấp không trùng ·
 * đổi thứ tự bị chặn khi làm một đơn vị đứng ngang hoặc trên đơn vị cha · không xoá cấp còn đơn vị dùng.
 * Chỉ đọc, ghi vùng dữ liệu của doanh nghiệp trong phiên.
 */
import type { OrgLevelApi } from '@/features/organization/api/orgLevelApi';
import { MAX_ORG_LEVELS, type OrgLevel, type OrgLevelInput } from '@/features/organization/types/organization';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordAudit } from './audit';
import { saveDb } from './db';
import { requirePermission } from './guard';
import type { MockOrgLevel, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { normalizeText } from './query';
import { tenantSession } from './tenantContext';

const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Đổi bản ghi cấp thành dòng trả về, kèm số đơn vị đang dùng cấp. */
function toOrgLevel(db: TenantDb, level: MockOrgLevel): OrgLevel {
  return {
    id: level.id,
    levelOrder: level.levelOrder,
    levelName: level.name,
    description: level.description,
    departmentCount: db.departments.filter((department) => department.levelId === level.id).length,
  };
}

/** Mọi cấp, sắp theo thứ tự cấp. */
function sortedLevels(db: TenantDb): OrgLevel[] {
  return [...db.orgLevels].sort((a, b) => a.levelOrder - b.levelOrder).map((level) => toOrgLevel(db, level));
}

/** Kiểm độ dài tên, mô tả và tên không trùng cấp khác; sai → 400 chỉ đúng ô. */
function validateInput(endpoint: EndpointCode, db: TenantDb, input: OrgLevelInput, editingId: number | null): OrgLevelInput {
  const levelName = input.levelName?.trim() ?? '';
  const description = input.description?.trim() || null;
  if (levelName.length < NAME_MIN || levelName.length > NAME_MAX) {
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'levelName', message: '' }] });
  }
  if (description && description.length > DESCRIPTION_MAX) {
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'description', message: '' }] });
  }
  const isTaken = db.orgLevels.some((level) => level.id !== editingId && normalizeText(level.name) === normalizeText(levelName));
  if (isTaken) {
    fail(endpoint, 400, 'MSG-61', { params: { giaTri: levelName }, fields: [{ key: 'levelName', message: '' }] });
  }
  return { levelName, description };
}

/** Tìm cấp theo khoá; không có → 404. */
function findLevel(endpoint: EndpointCode, db: TenantDb, id: number): MockOrgLevel {
  const level = db.orgLevels.find((candidate) => candidate.id === id);
  if (!level) fail(endpoint, 404, 'MSG-32');
  return level;
}

/**
 * Chặn thứ tự mới nếu có đơn vị không còn đứng đúng một cấp dưới đơn vị cha → 422 nêu tên đơn vị đầu tiên bị ảnh hưởng.
 * @param newOrderOf thứ tự mới của từng cấp theo khoá cấp.
 */
function assertOrderKeepsTree(endpoint: EndpointCode, db: TenantDb, newOrderOf: Map<number, number>): void {
  for (const department of db.departments) {
    const ownOrder = newOrderOf.get(department.levelId) ?? 0;
    const parent = db.departments.find((candidate) => candidate.id === department.parentId);
    const isRootOutOfPlace = !parent && ownOrder !== 1;
    const isBelowParentWrong = parent !== undefined && ownOrder !== (newOrderOf.get(parent.levelId) ?? 0) + 1;
    if (isRootOutOfPlace || isBelowParentWrong) {
      fail(endpoint, 422, 'MSG-73', { params: { ten: parent?.name ?? department.name } });
    }
  }
}

/** Bộ điều hợp mock của cổng cấp tổ chức. */
export const orgLevelMockApi: OrgLevelApi = {
  async listOrgLevels() {
    await delay();
    const { db, user } = tenantSession('EP-05-01');
    requirePermission('EP-05-01', db, user, 'ORG_VIEW', 'ORG_LEVEL_EDIT');
    return sortedLevels(db);
  },

  async createOrgLevel(input) {
    await delay();
    const { db, user } = tenantSession('EP-05-02');
    requirePermission('EP-05-02', db, user, 'ORG_LEVEL_EDIT');
    if (db.orgLevels.length >= MAX_ORG_LEVELS) fail('EP-05-02', 422, 'MSG-72');
    const clean = validateInput('EP-05-02', db, input, null);
    db.seq.orgLevel += 1;
    const level: MockOrgLevel = {
      id: db.seq.orgLevel,
      levelOrder: db.orgLevels.length + 1,
      name: clean.levelName,
      description: clean.description,
    };
    db.orgLevels.push(level);
    recordAudit(db, {
      actorUserId: user.id,
      action: 'ORG_CHANGE',
      target: { type: 'ORG_LEVEL', id: String(level.id), label: level.name },
      detail: `Thêm cấp thứ ${level.levelOrder}: ${level.name}`,
    });
    saveDb();
    return toOrgLevel(db, level);
  },

  async updateOrgLevel(id, input) {
    await delay();
    const { db, user } = tenantSession('EP-05-03');
    requirePermission('EP-05-03', db, user, 'ORG_LEVEL_EDIT');
    const level = findLevel('EP-05-03', db, id);
    const clean = validateInput('EP-05-03', db, input, id);
    const before = level.name;
    level.name = clean.levelName;
    level.description = clean.description;
    recordAudit(db, {
      actorUserId: user.id,
      action: 'ORG_CHANGE',
      target: { type: 'ORG_LEVEL', id: String(level.id), label: level.name },
      detail: `Tên cấp: ${before} → ${level.name}`,
    });
    saveDb();
    return toOrgLevel(db, level);
  },

  async reorderOrgLevels(orderedIds) {
    await delay();
    const { db, user } = tenantSession('EP-05-04');
    requirePermission('EP-05-04', db, user, 'ORG_LEVEL_EDIT');
    // Phải đủ mọi cấp, mỗi cấp đúng một lần
    const hasEveryLevel = orderedIds.length === db.orgLevels.length && new Set(orderedIds).size === orderedIds.length;
    const allKnown = orderedIds.every((id) => db.orgLevels.some((level) => level.id === id));
    if (!hasEveryLevel || !allKnown) {
      fail('EP-05-04', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'orderedIds', message: '' }] });
    }
    const newOrderOf = new Map(orderedIds.map((id, index) => [id, index + 1]));
    assertOrderKeepsTree('EP-05-04', db, newOrderOf);
    const before = sortedLevels(db)
      .map((level) => level.levelName)
      .join(' → ');
    for (const level of db.orgLevels) {
      level.levelOrder = newOrderOf.get(level.id) ?? level.levelOrder;
    }
    const after = sortedLevels(db)
      .map((level) => level.levelName)
      .join(' → ');
    recordAudit(db, { actorUserId: user.id, action: 'ORG_CHANGE', target: null, detail: `Thứ tự cấp: ${before} ⇒ ${after}` });
    saveDb();
    return sortedLevels(db);
  },

  async deleteOrgLevel(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-05');
    requirePermission('EP-05-05', db, user, 'ORG_LEVEL_EDIT');
    const level = findLevel('EP-05-05', db, id);
    const usedBy = db.departments.filter((department) => department.levelId === id).length;
    if (usedBy > 0) fail('EP-05-05', 422, 'MSG-74', { params: { tenCap: level.name, n: usedBy } });
    db.orgLevels = db.orgLevels.filter((candidate) => candidate.id !== id);
    // Dồn thứ tự các cấp phía sau lên một bậc để dãy thứ tự luôn liền 1 → N
    for (const remaining of db.orgLevels) {
      if (remaining.levelOrder > level.levelOrder) remaining.levelOrder -= 1;
    }
    recordAudit(db, {
      actorUserId: user.id,
      action: 'ORG_CHANGE',
      target: { type: 'ORG_LEVEL', id: String(level.id), label: null },
      detail: `Xoá cấp: ${level.name}`,
    });
    saveDb();
  },
};
