/** Cổng lĩnh vực mẫu đơn: danh sách theo thứ tự, thêm, sửa, đổi thứ tự, xoá lĩnh vực không còn mẫu đơn. */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { FormCategory, FormCategoryInput } from '../types/form';

import { formCategoryHttpApi } from './formCategoryHttpApi';

/** Các thao tác với lĩnh vực mẫu đơn. */
export interface FormCategoryApi {
  /** Mọi lĩnh vực theo thứ tự hiển thị, kèm số mẫu đơn — danh mục nhỏ nên không phân trang. */
  listCategories(): Promise<FormCategory[]>;
  /** Thêm lĩnh vực vào cuối danh sách; trùng mã → lỗi. */
  createCategory(input: FormCategoryInput): Promise<FormCategory>;
  /** Sửa tên, biểu tượng, mô tả — mã không đổi. */
  updateCategory(id: number, input: FormCategoryInput): Promise<FormCategory>;
  /** Đổi thứ tự; nhận đủ mọi lĩnh vực đúng một lần theo thứ tự mới. */
  reorderCategories(orderedIds: number[]): Promise<FormCategory[]>;
  /** Xoá lĩnh vực không còn mẫu đơn nào. */
  deleteCategory(id: number): Promise<void>;
}

/** Cổng lĩnh vực mẫu đơn — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const formCategoryApi = selectAdapter<FormCategoryApi>(formCategoryHttpApi, () =>
  import('@/testing/mocks/formCategoryMockApi').then((m) => m.formCategoryMockApi),
);
