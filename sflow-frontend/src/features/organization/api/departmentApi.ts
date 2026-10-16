/** Cổng đơn vị tổ chức: cây đơn vị, bảng đơn vị, thêm, sửa, kéo thả đổi đơn vị cha, xoá. */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { DepartmentInput, DepartmentMoveInput, DepartmentNode, DepartmentQuery, DepartmentRow } from '../types/organization';

import { departmentHttpApi } from './departmentHttpApi';

/** Các thao tác với đơn vị tổ chức. */
export interface DepartmentApi {
  /** Cả cây đơn vị lồng nhau, mỗi nút kèm trưởng, phó, số nhân viên, số đơn vị con. */
  getDepartmentTree(): Promise<DepartmentNode[]>;
  /** Một trang bảng đơn vị. */
  listDepartments(query: DepartmentQuery): Promise<Page<DepartmentRow>>;
  /** Thêm đơn vị; vượt hạn mức gói, sai bậc cấp, vòng lặp hoặc trùng mã → lỗi. */
  createDepartment(input: DepartmentInput): Promise<DepartmentRow>;
  /** Sửa đơn vị, đổi trưởng và phó; mã gửi lên bị bỏ qua. */
  updateDepartment(id: number, input: DepartmentInput): Promise<DepartmentRow>;
  /** Chuyển cả nhánh sang đơn vị cha khác; nhánh tự đánh lại cấp. */
  moveDepartment(id: number, input: DepartmentMoveInput): Promise<DepartmentRow>;
  /** Xoá đơn vị không còn nhân viên và đơn vị con. */
  deleteDepartment(id: number): Promise<void>;
}

/** Cổng đơn vị tổ chức — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const departmentApi = selectAdapter<DepartmentApi>(departmentHttpApi, () =>
  import('@/testing/mocks/departmentMockApi').then((m) => m.departmentMockApi),
);
