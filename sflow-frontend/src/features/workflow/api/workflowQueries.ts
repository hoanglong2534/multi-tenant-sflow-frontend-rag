/**
 * Hook dữ liệu của các trang quy trình: bảng quy trình, một quy trình, kiểm trước khi xuất bản, mẫu đơn đang gán, trường
 * điều kiện, xem trước ứng viên và các thao tác ghi. Mọi thao tác ghi làm mới cả nhóm quy trình.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { AssignmentRuleType } from '@/types/enums';

import type {
  CandidatePreviewInput,
  ConditionEvaluateInput,
  StepCondition,
  StepInput,
  WorkflowCreateInput,
  WorkflowDuplicateInput,
  WorkflowQuery,
  WorkflowUpdateInput,
} from '../types/workflow';

import { workflowApi } from './workflowApi';

/** Mọi thay đổi làm mới cả nhóm: số bước, số mẫu đơn, kết quả kiểm hợp lệ liên quan nhau. */
const WORKFLOW_KEYS = [queryKeys.workflows.all, queryKeys.directory.publishedWorkflows];

/** Một trang bảng quy trình; `enabled` = false thì không nạp. */
export function useWorkflowList(query: WorkflowQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.workflows.list(query),
    queryFn: () => workflowApi.listWorkflows(query),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Một quy trình kèm các bước.
 * @param id `null` khi trang đang ở chế độ tạo mới — không nạp.
 */
export function useWorkflow(id: number | null) {
  return useQuery({
    queryKey: queryKeys.workflows.detail(id ?? 0),
    queryFn: () => workflowApi.getWorkflow(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Bảy mục kiểm trước khi xuất bản.
 * @param enabled `false` khi người xem không có quyền sửa hoặc xuất bản — máy chủ sẽ từ chối.
 */
export function useWorkflowValidation(id: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.workflows.validation(id ?? 0),
    queryFn: () => workflowApi.validateWorkflow(id ?? 0),
    enabled: enabled && id !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Mẫu đơn đang gán quy trình — để cảnh báo trước khi lưu trữ. */
export function useAssignedForms(id: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.workflows.forms(id),
    queryFn: () => workflowApi.listAssignedForms(id),
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/** Trường dùng được trong điều kiện áp dụng bước. */
export function useConditionFields(workflowId: number) {
  return useQuery({
    queryKey: queryKeys.workflows.conditionFields(workflowId),
    queryFn: () => workflowApi.listConditionFields(workflowId),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Xem trước nhóm ứng viên của cấu hình đang soạn.
 * @param input `null` khi cấu hình chưa đủ để xem trước — không gọi.
 */
export function useCandidatePreview(workflowId: number, input: CandidatePreviewInput | null) {
  return useQuery({
    queryKey: queryKeys.workflows.candidates(workflowId, input ?? {}),
    queryFn: () => (input ? workflowApi.previewCandidates(workflowId, input) : Promise.reject(new Error('Chưa đủ cấu hình để xem trước'))),
    enabled: input !== null,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Tạo quy trình nháp; lỗi trả về để biểu mẫu hiện dưới ô. */
export function useCreateWorkflow() {
  return useAppMutation({
    mutationFn: (input: WorkflowCreateInput) => workflowApi.createWorkflow(input),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Nhân bản quy trình thành bản nháp mới. */
export function useDuplicateWorkflow() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: WorkflowDuplicateInput }) => workflowApi.duplicateWorkflow(id, input),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Sửa tên, mô tả quy trình. */
export function useUpdateWorkflow() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: WorkflowUpdateInput }) => workflowApi.updateWorkflow(id, input),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
  });
}

/** Xoá quy trình nháp; lỗi trả về để hộp xác nhận hiện danh sách mẫu đơn còn tham chiếu. */
export function useDeleteWorkflow() {
  return useAppMutation({
    mutationFn: (id: number) => workflowApi.deleteWorkflow(id),
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Lưu trữ quy trình đang dùng. */
export function useArchiveWorkflow() {
  return useAppMutation({
    mutationFn: (id: number) => workflowApi.archiveWorkflow(id),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
  });
}

/** Xuất bản quy trình; lỗi trả về để hộp kiểm hiện lại các mục chưa đạt. */
export function usePublishWorkflow() {
  return useAppMutation({
    mutationFn: (id: number) => workflowApi.publishWorkflow(id),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Dữ liệu lưu một bước: thân bước và luật chọn. */
interface SaveStepVariables {
  /** Quy trình chứa bước. */
  workflowId: number;
  /** Bước đang sửa; `null` = thêm bước mới. */
  stepId: number | null;
  /** Thân bước. */
  input: StepInput;
  /** Luật chọn muốn đặt; `undefined` = không đụng tới luật (người không có quyền đổi luật chọn). */
  rule: AssignmentRuleType | null | undefined;
}

/** Lưu thân bước rồi lưu luật chọn (hai lời gọi riêng vì luật chọn cần quyền riêng); trả bước sau khi lưu. */
export function useSaveStep() {
  return useAppMutation({
    mutationFn: async ({ workflowId, stepId, input, rule }: SaveStepVariables) => {
      const isNew = stepId === null;
      const saved = isNew ? await workflowApi.createStep(workflowId, input) : await workflowApi.updateStep(workflowId, stepId, input);
      if (rule === undefined) return saved;
      return workflowApi.setAssignmentRule(workflowId, saved.id, rule);
    },
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Chỉ đặt luật chọn của một bước — cho người có quyền đổi luật chọn nhưng không có quyền sửa bước. */
export function useSetAssignmentRule() {
  return useAppMutation({
    mutationFn: ({ workflowId, stepId, rule }: { workflowId: number; stepId: number; rule: AssignmentRuleType | null }) =>
      workflowApi.setAssignmentRule(workflowId, stepId, rule),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Xoá bước; lỗi trả về để trang hiện câu "phải còn một bước luôn áp dụng". */
export function useDeleteStep() {
  return useAppMutation({
    mutationFn: ({ workflowId, stepId }: { workflowId: number; stepId: number }) => workflowApi.deleteStep(workflowId, stepId),
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Đổi thứ tự bước. */
export function useReorderSteps() {
  return useAppMutation({
    mutationFn: ({ workflowId, orderedStepIds }: { workflowId: number; orderedStepIds: number[] }) =>
      workflowApi.reorderSteps(workflowId, orderedStepIds),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
  });
}

/** Ghi lại toàn bộ điều kiện của bước; lỗi trả về để trang tô đúng dòng sai. */
export function useSaveConditions() {
  return useAppMutation({
    mutationFn: ({ workflowId, stepId, conditions }: { workflowId: number; stepId: number; conditions: StepCondition[] }) =>
      workflowApi.saveConditions(workflowId, stepId, conditions),
    successCode: 'MSG-01',
    invalidate: WORKFLOW_KEYS,
    errorMode: 'inline',
  });
}

/** Thử điều kiện với giá trị mẫu — không ghi gì, không báo thành công. */
export function useEvaluateConditions() {
  return useAppMutation({
    mutationFn: ({ workflowId, stepId, input }: { workflowId: number; stepId: number; input: ConditionEvaluateInput }) =>
      workflowApi.evaluateConditions(workflowId, stepId, input),
    errorMode: 'inline',
  });
}
