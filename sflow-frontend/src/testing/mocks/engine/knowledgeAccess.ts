/**
 * Ai được đọc tài liệu tri thức nào, và tài liệu nào đang tham gia câu trả lời. Người có quyền quản lý kho đọc mọi tài liệu;
 * người khác đọc tài liệu toàn doanh nghiệp, tài liệu của đơn vị mình hoặc đơn vị cấp trên (phạm vi đơn vị gồm mọi đơn vị
 * con), tài liệu của vai trò mình giữ. Chỉ tài liệu đã dùng được mới được tìm tới — trong lúc thay tệp, bản cũ vẫn phục vụ.
 */
import type { MockKnowledgeDocument, MockUser, TenantDb } from '../model';
import { permissionsOf } from '../rbac';

import { departmentWithChildren } from './ticketScope';

/** `true` khi người này được đọc tài liệu — kiểm theo dữ liệu mới nhất ở mỗi lần gọi. */
export function canReadDocument(db: TenantDb, user: MockUser, document: MockKnowledgeDocument): boolean {
  if (permissionsOf(db, user).includes('KNOWLEDGE_MANAGE')) return true;
  if (document.scopeType === 'ALL') return true;
  if (document.scopeType === 'ROLE') return document.scopeRoleId !== null && user.roleIds.includes(document.scopeRoleId);
  if (document.scopeDeptId === null || user.departmentId === null) return false;
  return departmentWithChildren(db, document.scopeDeptId).has(user.departmentId);
}

/** `true` khi tài liệu đang tham gia câu trả lời: đã dùng được (kể cả khi đang thay bằng bản tệp mới). */
export function isSearchable(document: MockKnowledgeDocument): boolean {
  return document.status === 'INDEXED';
}

/**
 * Các tài liệu người này được tìm trong đó — lọc phạm vi đọc TRƯỚC khi chấm điểm đoạn, để đoạn ngoài phạm vi không bao giờ
 * vào bước xếp hạng.
 */
export function searchableDocumentsFor(db: TenantDb, user: MockUser): MockKnowledgeDocument[] {
  return db.knowledgeDocuments.filter((document) => isSearchable(document) && canReadDocument(db, user, document));
}

/** Số tài liệu đang chờ hoặc đang xử lý trong kho — chưa tham gia câu trả lời. */
export function processingDocumentCount(db: TenantDb): number {
  return db.knowledgeDocuments.filter((document) => document.status === 'UPLOADED' || document.status === 'PROCESSING').length;
}
