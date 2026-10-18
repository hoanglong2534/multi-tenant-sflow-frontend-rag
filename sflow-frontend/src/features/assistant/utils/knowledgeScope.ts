/**
 * Hàm thuần về phạm vi được đọc của tài liệu tri thức: so một lần đổi phạm vi có làm hẹp lại không (để hỏi xác nhận trước
 * khi lưu), đổi phạm vi đang lưu thành giá trị ô biểu mẫu.
 */
import type { DirectoryDepartment } from '@/types/directory';

import type { KnowledgeScope, KnowledgeScopeInput } from '../types/knowledge';

/** Giá trị phạm vi của biểu mẫu ứng với phạm vi đang lưu. */
export function toScopeInput(scope: KnowledgeScope): KnowledgeScopeInput {
  return { scopeType: scope.scopeType, scopeDeptId: scope.department?.id ?? null, scopeRoleId: scope.role?.id ?? null };
}

/** `true` khi hai giá trị phạm vi giống hệt nhau. */
export function isSameScope(a: KnowledgeScopeInput, b: KnowledgeScopeInput): boolean {
  if (a.scopeType !== b.scopeType) return false;
  if (a.scopeType === 'DEPARTMENT') return a.scopeDeptId === b.scopeDeptId;
  if (a.scopeType === 'ROLE') return a.scopeRoleId === b.scopeRoleId;
  return true;
}

/** `true` khi `ancestorId` là chính `departmentId` hoặc một đơn vị cấp trên của nó trong cây. */
export function isSelfOrAncestorInTree(tree: readonly DirectoryDepartment[], ancestorId: number, departmentId: number): boolean {
  const pathTo = (nodes: readonly DirectoryDepartment[], targetId: number): number[] | null => {
    for (const node of nodes) {
      if (node.id === targetId) return [node.id];
      const below = pathTo(node.children, targetId);
      if (below) return [node.id, ...below];
    }
    return null;
  };
  return pathTo(tree, departmentId)?.includes(ancestorId) ?? false;
}

/**
 * `true` khi đổi phạm vi làm ít người đọc được hơn hoặc đổi sang nhóm người khác: mọi lần đổi trừ hai trường hợp mở rộng —
 * chuyển sang toàn doanh nghiệp, hoặc chuyển từ một đơn vị lên đơn vị cấp trên của nó.
 */
export function isNarrowing(previous: KnowledgeScopeInput, next: KnowledgeScopeInput, tree: readonly DirectoryDepartment[]): boolean {
  if (isSameScope(previous, next)) return false;
  if (next.scopeType === 'ALL') return false;
  const bothDepartments = previous.scopeType === 'DEPARTMENT' && next.scopeType === 'DEPARTMENT';
  if (bothDepartments && previous.scopeDeptId !== null && next.scopeDeptId !== null) {
    return !isSelfOrAncestorInTree(tree, next.scopeDeptId, previous.scopeDeptId);
  }
  return true;
}
