/** Hàm thuần duyệt cây đơn vị phía giao diện: tìm nút, liệt kê khoá, tìm nhánh cha của nút khớp từ khoá, liệt kê nhánh con. */
import { matchesQuery } from '@/utils/text/search';

import type { DepartmentNode } from '../types/organization';

/** Tìm một đơn vị trong cây theo khoá; `null` khi không có. */
export function findById(tree: DepartmentNode[], id: number | null): DepartmentNode | null {
  if (id === null) return null;
  for (const node of tree) {
    if (node.id === id) return node;
    const found = findById(node.children, id);
    if (found) return found;
  }
  return null;
}

/** Mọi đơn vị trong cây, duỗi thành danh sách phẳng (cha trước con). */
export function flattenTree(tree: DepartmentNode[]): DepartmentNode[] {
  return tree.flatMap((node) => [node, ...flattenTree(node.children)]);
}

/** Khoá (dạng chuỗi, như antd Tree dùng) của mọi đơn vị có đơn vị con — để "Mở rộng tất cả". */
export function expandableKeys(tree: DepartmentNode[]): string[] {
  return flattenTree(tree)
    .filter((node) => node.children.length > 0)
    .map((node) => String(node.id));
}

/**
 * Khoá các đơn vị cần mở để thấy mọi nút khớp từ khoá: tổ tiên của từng nút khớp.
 * @returns `matchCount` = số nút khớp; `keys` = khoá cần mở.
 */
export function keysToReveal(tree: DepartmentNode[], search: string): { matchCount: number; keys: string[] } {
  const keys = new Set<string>();
  let matchCount = 0;
  /** Duyệt sâu, `ancestors` là khoá các nút cha trên đường từ gốc xuống. */
  const visit = (node: DepartmentNode, ancestors: string[]) => {
    if (matchesQuery(search, node.deptCode, node.deptName)) {
      matchCount += 1;
      ancestors.forEach((key) => keys.add(key));
    }
    node.children.forEach((child) => visit(child, [...ancestors, String(node.id)]));
  };
  tree.forEach((root) => visit(root, []));
  return { matchCount, keys: [...keys] };
}

/** Khoá của đơn vị và mọi đơn vị trong nhánh của nó — không được chọn làm đơn vị cha của chính nó. */
export function branchIds(node: DepartmentNode): number[] {
  return [node.id, ...node.children.flatMap(branchIds)];
}
