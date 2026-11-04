/**
 * Hook dữ liệu của các trang mẫu đơn: lĩnh vực, bảng mẫu đơn, một phiên bản, phiên bản cùng mã, đối chiếu quy trình, điều
 * kiện đang dùng trường, kiểm xuất bản và các thao tác ghi. Mọi thao tác ghi mẫu đơn làm mới cả nhóm mẫu đơn và nhóm quy
 * trình (số mẫu đơn gán quy trình, trường dùng được trong điều kiện đổi theo).
 */
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { FormFieldDefinition } from '@/types/form';

import type { FormCategoryInput, FormDuplicateInput, FormGeneralInput, FormQuery } from '../types/form';

import { formApi } from './formApi';
import { formCategoryApi } from './formCategoryApi';

/** Thay đổi lĩnh vực làm mới cả bảng mẫu đơn (cột lĩnh vực, bộ lọc). */
const CATEGORY_KEYS = [queryKeys.formCategories.all, queryKeys.forms.all];
/** Thay đổi mẫu đơn làm mới cả nhóm quy trình và số mẫu đơn mỗi lĩnh vực. */
const FORM_KEYS = [queryKeys.forms.all, queryKeys.workflows.all, queryKeys.formCategories.all];

/** Mọi lĩnh vực theo thứ tự. */
export function useFormCategories(enabled = true) {
  return useQuery({
    queryKey: queryKeys.formCategories.all,
    queryFn: () => formCategoryApi.listCategories(),
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/** Thêm hoặc sửa lĩnh vực; lỗi trả về để biểu mẫu hiện dưới ô. */
export function useSaveCategory() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number | null; input: FormCategoryInput }) =>
      id === null ? formCategoryApi.createCategory(input) : formCategoryApi.updateCategory(id, input),
    successCode: 'MSG-01',
    invalidate: CATEGORY_KEYS,
    errorMode: 'inline',
  });
}

/** Đổi thứ tự lĩnh vực. */
export function useReorderCategories() {
  return useAppMutation({
    mutationFn: (orderedIds: number[]) => formCategoryApi.reorderCategories(orderedIds),
    successCode: 'MSG-01',
    invalidate: CATEGORY_KEYS,
  });
}

/** Xoá lĩnh vực; lỗi trả về để hộp xác nhận hiện câu "còn N mẫu đơn". */
export function useDeleteCategory() {
  return useAppMutation({
    mutationFn: (id: number) => formCategoryApi.deleteCategory(id),
    invalidate: CATEGORY_KEYS,
    errorMode: 'inline',
  });
}

/** Một trang bảng mẫu đơn kèm hạn mức; `enabled` = false thì không nạp. */
export function useFormList(query: FormQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.forms.list(query),
    queryFn: () => formApi.listForms(query),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Một phiên bản mẫu đơn kèm trường.
 * @param id `null` khi trang đang ở chế độ tạo mới — không nạp.
 */
export function useFormTemplate(id: number | null) {
  return useQuery({
    queryKey: queryKeys.forms.detail(id ?? 0),
    queryFn: () => formApi.getForm(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Mọi phiên bản cùng mã với phiên bản cho trước, mới nhất trước. */
export function useFormVersions(id: number | null) {
  return useQuery({
    queryKey: queryKeys.forms.versions(id ?? 0),
    queryFn: () => formApi.listVersions(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Đối chiếu điều kiện của quy trình đang chọn với trường của mẫu đơn.
 * @param workflowId `null` khi chưa chọn quy trình — không gọi.
 */
export function useWorkflowCheck(id: number | null, workflowId: number | null) {
  return useQuery({
    queryKey: queryKeys.forms.workflowCheck(id ?? 0, workflowId ?? 0),
    queryFn: () => formApi.checkWorkflow(id ?? 0, workflowId ?? 0),
    enabled: id !== null && workflowId !== null,
    // Điều kiện của quy trình có thể vừa đổi ở trang quy trình — luôn hỏi lại máy chủ
    staleTime: 0,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Điều kiện quy trình đang dùng từng trường đã lưu — một lời gọi mỗi trường.
 * @returns bảng mã trường → danh sách điều kiện, chỉ có trường đã nạp xong.
 */
export function useFieldReferences(id: number | null, fieldKeys: string[], enabled: boolean) {
  return useQueries({
    queries: fieldKeys.map((fieldKey) => ({
      queryKey: queryKeys.forms.fieldReferences(id ?? 0, fieldKey),
      queryFn: () => formApi.listFieldReferences(id ?? 0, fieldKey),
      enabled: enabled && id !== null,
      staleTime: 0,
      meta: { errorMode: 'inline' as const },
    })),
    combine: (results) => {
      const byKey = new Map<string, NonNullable<(typeof results)[number]['data']>>();
      results.forEach((result, index) => {
        const fieldKey = fieldKeys[index];
        if (fieldKey !== undefined && result.data) byKey.set(fieldKey, result.data);
      });
      return byKey;
    },
  });
}

/** Năm điều kiện xuất bản. */
export function usePublishCheck(id: number | null) {
  return useQuery({
    queryKey: queryKeys.forms.publishCheck(id ?? 0),
    queryFn: () => formApi.checkPublish(id ?? 0),
    enabled: id !== null,
    staleTime: 0,
    meta: { errorMode: 'inline' },
  });
}

/** Tạo mẫu đơn hoặc sửa thông tin chung; lỗi trả về để biểu mẫu hiện dưới ô. */
export function useSaveFormGeneral() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number | null; input: FormGeneralInput }) =>
      id === null ? formApi.createForm(input) : formApi.updateForm(id, input),
    successCode: 'MSG-01',
    invalidate: FORM_KEYS,
    errorMode: 'inline',
  });
}

/** Ghi cả bố cục; lỗi trả về để trình dựng tô đúng thẻ trường. */
export function useSaveFields() {
  return useAppMutation({
    mutationFn: ({ id, fields }: { id: number; fields: FormFieldDefinition[] }) => formApi.saveFields(id, fields),
    successCode: 'MSG-01',
    invalidate: FORM_KEYS,
    errorMode: 'inline',
  });
}

/** Xoá mẫu đơn nháp. */
export function useDeleteForm() {
  return useAppMutation({
    mutationFn: (id: number) => formApi.deleteForm(id),
    invalidate: FORM_KEYS,
  });
}

/** Xuất bản; lỗi trả về để hộp kiểm hiện lại các điều kiện chưa đạt. */
export function usePublishForm() {
  return useAppMutation({
    mutationFn: (id: number) => formApi.publishForm(id),
    successCode: 'MSG-01',
    invalidate: FORM_KEYS,
    errorMode: 'inline',
  });
}

/** Thu hồi mẫu đơn đang dùng. */
export function useArchiveForm() {
  return useAppMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string | null }) => formApi.archiveForm(id, reason),
    successCode: 'MSG-01',
    invalidate: FORM_KEYS,
    errorMode: 'inline',
  });
}

/** Nhân bản mẫu đơn; lỗi trả về để hộp nhân bản hiện dưới ô mã. */
export function useDuplicateForm() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: FormDuplicateInput }) => formApi.duplicateForm(id, input),
    successCode: 'MSG-01',
    invalidate: FORM_KEYS,
    errorMode: 'inline',
  });
}

/** Khôi phục cấu trúc một phiên bản cũ thành bản nháp mới. */
export function useRestoreVersion() {
  return useAppMutation({
    mutationFn: ({ id, sourceVersionId }: { id: number; sourceVersionId: number }) => formApi.restoreVersion(id, sourceVersionId),
    successCode: 'MSG-01',
    invalidate: FORM_KEYS,
  });
}
