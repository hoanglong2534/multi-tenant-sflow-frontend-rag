/**
 * Tra phiên bản mẫu đơn của "máy chủ mock": mỗi phiên bản là một bản ghi riêng cùng mã mẫu đơn. Gom theo mã để lấy bản mới
 * nhất, bản đang dùng, bản nháp; đếm số mẫu đơn đang dùng cho hạn mức gói; lấy mẫu đơn đang gán một quy trình (mỗi mã một
 * bản, không đếm trùng phiên bản cũ).
 */
import type { MockFormField, MockFormTemplate, TenantDb } from '../model';

/** Mọi phiên bản cùng mã mẫu đơn, từ cũ tới mới. */
export function versionsOf(db: TenantDb, formCode: string): MockFormTemplate[] {
  return db.formTemplates.filter((form) => form.formCode === formCode).sort((a, b) => a.version - b.version);
}

/** Phiên bản mới nhất của một mã mẫu đơn; `undefined` khi mã chưa có. */
export function latestVersionOf(db: TenantDb, formCode: string): MockFormTemplate | undefined {
  return versionsOf(db, formCode).at(-1);
}

/** Bản đang dùng của một mã mẫu đơn; `undefined` khi chưa xuất bản hoặc đã thu hồi. */
export function publishedVersionOf(db: TenantDb, formCode: string): MockFormTemplate | undefined {
  return versionsOf(db, formCode).find((form) => form.status === 'PUBLISHED');
}

/** Bản nháp của một mã mẫu đơn — mỗi mã tối đa một bản; `undefined` khi không có. */
export function draftVersionOf(db: TenantDb, formCode: string): MockFormTemplate | undefined {
  return versionsOf(db, formCode).find((form) => form.status === 'DRAFT');
}

/** Các mã mẫu đơn khác nhau, theo thứ tự xuất hiện lần đầu. */
export function formCodes(db: TenantDb): string[] {
  return [...new Set(db.formTemplates.map((form) => form.formCode))];
}

/** Số mẫu đơn đang dùng (mỗi mã một bản) — mức dùng của hạn mức "số mẫu đơn xuất bản" của gói. */
export function publishedFormCount(db: TenantDb): number {
  return db.formTemplates.filter((form) => form.status === 'PUBLISHED').length;
}

/**
 * Mẫu đơn đang gán một quy trình: với mỗi mã, lấy bản mới nhất chưa lưu trữ (bản nháp nếu đang soạn phiên bản mới, không
 * thì bản đang dùng). Mã đã thu hồi hẳn không tính.
 */
export function liveFormsOfWorkflow(db: TenantDb, workflowId: number): MockFormTemplate[] {
  const live: MockFormTemplate[] = [];
  for (const code of formCodes(db)) {
    const current = versionsOf(db, code)
      .filter((form) => form.status !== 'ARCHIVED')
      .at(-1);
    if (current && current.workflowId === workflowId) live.push(current);
  }
  return live;
}

/** Các trường của một phiên bản mẫu đơn, theo thứ tự hiển thị. */
export function fieldsOf(db: TenantDb, formId: number): MockFormField[] {
  return db.formFields.filter((field) => field.formId === formId).sort((a, b) => a.orderIndex - b.orderIndex);
}
