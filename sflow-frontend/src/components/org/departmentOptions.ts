/**
 * Dựng dữ liệu cho ô chọn đơn vị dạng cây (antd TreeSelect) từ cây đơn vị — dùng ở các trang tổ chức, nhân viên, chức danh
 * trang cấu hình bước quy trình, danh sách đơn và báo cáo đơn.
 */
import type { DirectoryDepartment } from '@/types/directory';

/** Một ô của cây chọn đơn vị. */
export interface DepartmentOption {
  /** Khoá đơn vị. */
  value: number;
  /** Chữ hiện trên ô: tên kèm mã. */
  title: string;
  /** Không chọn được. */
  disabled: boolean;
  /** Các ô con. */
  children: DepartmentOption[];
}

/**
 * Dựng dữ liệu cho ô chọn đơn vị dạng cây.
 * @param blocked khoá các đơn vị không được chọn (ví dụ chính đơn vị đang sửa và nhánh con của nó).
 */
export function toDepartmentOptions(tree: DirectoryDepartment[], blocked: ReadonlySet<number> = new Set()): DepartmentOption[] {
  return tree.map((node) => ({
    value: node.id,
    title: `${node.deptName} (${node.deptCode})`,
    disabled: blocked.has(node.id),
    children: toDepartmentOptions(node.children, blocked),
  }));
}

/** Giữ lại các nhánh cây đơn vị mà người xem làm trưởng (cả nhánh con), bỏ phần còn lại. */
export function managedBranches(options: DepartmentOption[], managed: ReadonlySet<number>): DepartmentOption[] {
  const result: DepartmentOption[] = [];
  for (const option of options) {
    if (managed.has(option.value)) result.push(option);
    else result.push(...managedBranches(option.children, managed));
  }
  return result;
}
