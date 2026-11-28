/**
 * Đếm trên kho tri thức của một doanh nghiệp: tổng số đoạn đang lưu (của tài liệu dùng được), dung lượng tệp tri thức.
 * Hàm thuần, chỉ đọc vùng dữ liệu truyền vào — seed và bộ máy đánh chỉ mục cùng dùng.
 */
import type { TenantDb } from '../model';

/** Tổng số đoạn của các tài liệu dùng được — con số so với trần số đoạn của gói. */
export function indexedChunkTotal(db: TenantDb): number {
  return db.knowledgeDocuments.reduce((sum, document) => sum + (document.status === 'INDEXED' ? (document.chunkCount ?? 0) : 0), 0);
}

/** Tổng dung lượng tệp tri thức, byte — gồm cả bản tệp mới đang xử lý để thay. */
export function knowledgeStorageBytes(db: TenantDb): number {
  return db.knowledgeDocuments.reduce((sum, document) => sum + document.file.fileSize + (document.replacement?.file.fileSize ?? 0), 0);
}
