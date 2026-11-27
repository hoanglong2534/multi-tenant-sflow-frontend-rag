/**
 * Bộ điều hợp MOCK của nguồn tri thức dùng chung: kiểm lại tài liệu nguồn còn mở được không (đã xoá, đã thay tệp, chưa dùng
 * được, hết quyền đọc đều trả "không mở được" như nhau), tải tệp gốc trong phạm vi được đọc, và tìm tối đa 3 tài liệu liên
 * quan tới loại đơn từ tên mẫu đơn, lĩnh vực (và tên bước hiện tại của đơn) — không lấy nội dung người dùng nhập, không tính
 * lượt hỏi.
 */
import type { EndpointCode } from '@/lib/api/envelope';
import type { KnowledgeSourceApi } from '@/lib/knowledge/knowledgeSourceApi';
import type { KnowledgeExcerpt, SourceAvailability } from '@/lib/knowledge/sourceTypes';
import type { PermissionCode } from '@/config/permissions';

import { saveDb } from './db';
import { canReadDocument, isSearchable, searchableDocumentsFor } from './engine/knowledgeAccess';
import { advanceKnowledge } from './engine/knowledgeIndexing';
import { searchChunks, type ChunkMatch } from './engine/knowledgeSearch';
import { requireModule, requirePermission } from './guard';
import { downloadContent } from './knowledgeMockApi';
import type { MockKnowledgeDocument, MockUser, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { tenantSession } from './tenantContext';
import { findVisibleTicket, formOf } from './ticketView';
import { currentStepOf } from './engine/ticketFlow';

/** Số tài liệu liên quan tối đa. */
const MAX_RELATED = 3;
/** Điểm cộng cho tài liệu cũng khớp tên bước hiện tại của đơn. */
const STEP_NAME_BONUS = 0.2;
/** Độ dài tối đa đoạn trích. */
const EXCERPT_MAX = 1_500;

/** Kiểm phiên, mô-đun trợ lý ảo và một trong các quyền; đưa việc đánh chỉ mục chạy nền tới hiện tại. */
function session(endpoint: EndpointCode, ...anyOf: PermissionCode[]) {
  const context = tenantSession(endpoint);
  requireModule(endpoint, context.tenant, 'ai');
  requirePermission(endpoint, context.db, context.user, ...anyOf);
  if (advanceKnowledge(context.db, context.tenant)) saveDb();
  return context;
}

/** Tên phạm vi được đọc: tên đơn vị hoặc vai trò; `null` với toàn doanh nghiệp. */
function scopeNameOf(db: TenantDb, document: MockKnowledgeDocument): string | null {
  if (document.scopeType === 'DEPARTMENT') return db.departments.find((department) => department.id === document.scopeDeptId)?.name ?? null;
  if (document.scopeType === 'ROLE') return db.roles.find((role) => role.id === document.scopeRoleId)?.name ?? null;
  return null;
}

/** Đoạn liên quan nhất của từng tài liệu, giữ thứ tự điểm cao trước. */
function bestPerDocument(matches: ChunkMatch[]): Map<number, ChunkMatch> {
  const best = new Map<number, ChunkMatch>();
  for (const match of matches) {
    if (!best.has(match.document.id)) best.set(match.document.id, match);
  }
  return best;
}

/** Tài liệu liên quan tới một câu tìm, cộng điểm cho tài liệu khớp tên bước. */
function relatedFor(db: TenantDb, user: MockUser, query: string, stepName: string | null): KnowledgeExcerpt[] {
  const documents = searchableDocumentsFor(db, user);
  const best = bestPerDocument(searchChunks(db, documents, query));
  const stepHits = stepName ? new Set(searchChunks(db, documents, stepName).map((match) => match.document.id)) : new Set<number>();
  const ranked = [...best.values()]
    .map((match) => ({ match, score: match.score + (stepHits.has(match.document.id) ? STEP_NAME_BONUS : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RELATED);
  return ranked.map(({ match }) => ({
    documentId: match.document.id,
    docName: match.document.docName,
    fileType: match.document.file.fileType,
    chunkSeq: match.chunk.seq,
    fileGeneration: match.document.file.generation,
    position: match.chunk.position,
    page: match.chunk.page,
    excerpt: match.chunk.content.slice(0, EXCERPT_MAX),
    highlight: match.sentence,
  }));
}

/** Câu tìm dựng từ tên mẫu đơn và tên lĩnh vực của nó. */
function formQuery(db: TenantDb, formId: number): string {
  const form = db.formTemplates.find((candidate) => candidate.id === formId);
  if (!form) fail('EP-11-20', 404, 'MSG-32');
  const category = db.formCategories.find((candidate) => candidate.id === form.categoryId);
  return `${form.formName} ${category?.categoryName ?? ''}`;
}

/** Bộ điều hợp mock của cổng nguồn tri thức. */
export const knowledgeSourceMockApi: KnowledgeSourceApi = {
  async checkSource(documentId, fileGeneration) {
    await delay();
    const { db, user } = session('EP-11-23', 'KNOWLEDGE_QUERY');
    const document = db.knowledgeDocuments.find((candidate) => candidate.id === documentId);
    const available =
      document !== undefined && isSearchable(document) && document.file.generation === fileGeneration && canReadDocument(db, user, document);
    if (!available) {
      const unavailable: SourceAvailability = { available: false, scopeType: null, scopeName: null, fileName: null };
      return unavailable;
    }
    return { available: true, scopeType: document.scopeType, scopeName: scopeNameOf(db, document), fileName: document.file.fileName };
  },

  async downloadOriginal(documentId) {
    await delay();
    const { db, user } = session('EP-11-08', 'KNOWLEDGE_MANAGE', 'KNOWLEDGE_QUERY');
    const document = db.knowledgeDocuments.find((candidate) => candidate.id === documentId);
    if (!document) fail('EP-11-08', 404, 'MSG-32');
    // Người chỉ có quyền hỏi tải được tài liệu trong phạm vi đọc của mình; ngoài phạm vi → 403 như máy chủ thật
    if (!canReadDocument(db, user, document)) fail('EP-11-08', 403, 'MSG-30');
    return downloadContent(db, document);
  },

  async relatedDocuments(target) {
    await delay();
    const { db, user } = session('EP-11-20', 'KNOWLEDGE_QUERY');
    if (target.ticketId !== undefined) {
      const ticket = findVisibleTicket('EP-11-20', db, user, target.ticketId);
      const stepName = ticket.status === 'PENDING' ? (currentStepOf(db, ticket)?.stepName ?? null) : null;
      return relatedFor(db, user, formQuery(db, formOf(db, ticket).id), stepName);
    }
    return relatedFor(db, user, formQuery(db, target.formId), null);
  },
};
