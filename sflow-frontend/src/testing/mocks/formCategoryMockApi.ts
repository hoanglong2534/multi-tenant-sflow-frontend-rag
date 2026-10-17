/**
 * Bộ điều hợp MOCK của lĩnh vực mẫu đơn — cùng hành vi máy chủ thật: danh sách theo thứ tự kèm số mẫu đơn, mã duy nhất
 * không sửa sau khi lưu, thêm mới nằm cuối, đổi thứ tự phải gửi đủ mọi lĩnh vực, không xoá lĩnh vực còn mẫu đơn.
 */
import type { FormCategoryApi } from '@/features/form-template/api/formCategoryApi';
import type { FormCategory, FormCategoryInput } from '@/features/form-template/types/form';
import type { PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';
import { FORM_CATEGORY_ICONS } from '@/types/enums';

import { saveDb } from './db';
import { requirePermission } from './guard';
import type { MockFormCategory, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { tenantSession } from './tenantContext';

const CATEGORY_CODE_PATTERN = /^[A-Z0-9_-]{2,30}$/;
const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Báo lỗi các ô của biểu mẫu → 400. */
function failFields(endpoint: EndpointCode, keys: string[]): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: keys.length }, fields: keys.map((key) => ({ key, message: '' })) });
}

/** Đọc phiên của lời gọi và kiểm quyền. */
function session(endpoint: EndpointCode, ...anyOf: PermissionCode[]) {
  const context = tenantSession(endpoint);
  requirePermission(endpoint, context.db, context.user, ...anyOf);
  return context;
}

/** Tìm lĩnh vực; không có → 404. */
function findCategory(endpoint: EndpointCode, db: TenantDb, id: number): MockFormCategory {
  const category = db.formCategories.find((candidate) => candidate.id === id);
  if (!category) fail(endpoint, 404, 'MSG-32');
  return category;
}

/**
 * Số mẫu đơn thuộc một lĩnh vực, đếm theo mã mẫu đơn (nhiều phiên bản cùng mã chỉ tính một). Phiên bản cũ cũng giữ khoá
 * tới lĩnh vực nên vẫn được đếm — cùng con số dùng để chặn xoá.
 */
function formCountOf(db: TenantDb, categoryId: number): number {
  return new Set(db.formTemplates.filter((form) => form.categoryId === categoryId).map((form) => form.formCode)).size;
}

/** Đổi bản ghi lĩnh vực thành dữ liệu trả về. */
function toCategory(db: TenantDb, category: MockFormCategory): FormCategory {
  return {
    id: category.id,
    categoryCode: category.categoryCode,
    categoryName: category.categoryName,
    icon: FORM_CATEGORY_ICONS.find((icon) => icon === category.icon) ?? null,
    orderIndex: category.orderIndex,
    description: category.description,
    formCount: formCountOf(db, category.id),
  };
}

/** Mọi lĩnh vực theo thứ tự hiển thị. */
function sortedCategories(db: TenantDb): MockFormCategory[] {
  return [...db.formCategories].sort((a, b) => a.orderIndex - b.orderIndex);
}

/** Kiểm tên, biểu tượng, mô tả; trả bản đã cắt khoảng trắng. */
function cleanInput(endpoint: EndpointCode, input: FormCategoryInput) {
  const categoryName = input.categoryName?.trim() ?? '';
  const description = input.description?.trim() || null;
  const icon = input.icon ?? null;
  const errors: string[] = [];
  if (categoryName.length < NAME_MIN || categoryName.length > NAME_MAX) errors.push('categoryName');
  if (description && description.length > DESCRIPTION_MAX) errors.push('description');
  if (icon !== null && !(FORM_CATEGORY_ICONS as readonly string[]).includes(icon)) errors.push('icon');
  if (errors.length > 0) failFields(endpoint, errors);
  return { categoryName, description, icon };
}

/** Bộ điều hợp mock của cổng lĩnh vực mẫu đơn. */
export const formCategoryMockApi: FormCategoryApi = {
  async listCategories() {
    await delay();
    const { db } = session('EP-06-01', 'CATEGORY_EDIT', 'FORM_VIEW');
    return sortedCategories(db).map((category) => toCategory(db, category));
  },

  async createCategory(input) {
    await delay();
    const { db } = session('EP-06-02', 'CATEGORY_EDIT');
    const clean = cleanInput('EP-06-02', input);
    const categoryCode = input.categoryCode?.trim() ?? '';
    if (!CATEGORY_CODE_PATTERN.test(categoryCode)) failFields('EP-06-02', ['categoryCode']);
    if (db.formCategories.some((category) => category.categoryCode === categoryCode)) {
      fail('EP-06-02', 400, 'MSG-61', { params: { giaTri: categoryCode }, fields: [{ key: 'categoryCode', message: '' }] });
    }
    db.seq.formCategory += 1;
    const category: MockFormCategory = { id: db.seq.formCategory, categoryCode, orderIndex: db.formCategories.length + 1, ...clean };
    db.formCategories.push(category);
    saveDb();
    return toCategory(db, category);
  },

  async updateCategory(id, input) {
    await delay();
    const { db } = session('EP-06-03', 'CATEGORY_EDIT');
    const category = findCategory('EP-06-03', db, id);
    Object.assign(category, cleanInput('EP-06-03', input));
    saveDb();
    return toCategory(db, category);
  },

  async reorderCategories(orderedIds) {
    await delay();
    const { db } = session('EP-06-04', 'CATEGORY_EDIT');
    const ids = db.formCategories.map((category) => category.id);
    const isComplete = orderedIds.length === ids.length && new Set(orderedIds).size === ids.length && ids.every((id) => orderedIds.includes(id));
    if (!isComplete) failFields('EP-06-04', ['orderedIds']);
    orderedIds.forEach((id, index) => {
      findCategory('EP-06-04', db, id).orderIndex = index + 1;
    });
    saveDb();
    return sortedCategories(db).map((category) => toCategory(db, category));
  },

  async deleteCategory(id) {
    await delay();
    const { db } = session('EP-06-05', 'CATEGORY_EDIT');
    const category = findCategory('EP-06-05', db, id);
    const formCount = formCountOf(db, id);
    if (formCount > 0) fail('EP-06-05', 422, 'MSG-85', { params: { ten: category.categoryName, n: formCount } });
    db.formCategories = db.formCategories.filter((candidate) => candidate.id !== id);
    sortedCategories(db).forEach((item, index) => {
      item.orderIndex = index + 1;
    });
    saveDb();
  },
};
