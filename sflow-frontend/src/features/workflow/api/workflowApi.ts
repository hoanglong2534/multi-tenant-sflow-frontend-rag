/**
 * Cổng quy trình: danh sách, tạo, sửa, nhân bản, lưu trữ, xoá, kiểm và xuất bản quy trình; thêm, sửa, xoá, đổi thứ tự bước;
 * luật chọn; xem trước nhóm ứng viên; trường, lưu và thử điều kiện áp dụng bước.
 */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { AssignmentRuleType } from '@/types/enums';

import type {
  AssignedForm,
  CandidatePreview,
  CandidatePreviewInput,
  ConditionEvaluateInput,
  ConditionEvaluation,
  ConditionField,
  StepCondition,
  StepInput,
  WorkflowCreateInput,
  WorkflowDetail,
  WorkflowDuplicateInput,
  WorkflowQuery,
  WorkflowRow,
  WorkflowStep,
  WorkflowUpdateInput,
  WorkflowValidation,
} from '../types/workflow';

import { workflowHttpApi } from './workflowHttpApi';

/** Các thao tác với quy trình. */
export interface WorkflowApi {
  /** Một trang bảng quy trình. */
  listWorkflows(query: WorkflowQuery): Promise<Page<WorkflowRow>>;
  /** Một quy trình kèm các bước và điều kiện. */
  getWorkflow(id: number): Promise<WorkflowDetail>;
  /** Tạo quy trình nháp; trùng mã → lỗi. */
  createWorkflow(input: WorkflowCreateInput): Promise<WorkflowDetail>;
  /** Sửa tên, mô tả — được cả khi đã xuất bản. */
  updateWorkflow(id: number, input: WorkflowUpdateInput): Promise<WorkflowDetail>;
  /** Xoá quy trình nháp chưa mẫu đơn nào gán. */
  deleteWorkflow(id: number): Promise<void>;
  /** Nhân bản quy trình kèm bước, điều kiện, luật chọn thành bản nháp mới. */
  duplicateWorkflow(id: number, input: WorkflowDuplicateInput): Promise<WorkflowDetail>;
  /** Lưu trữ quy trình đang dùng. */
  archiveWorkflow(id: number): Promise<WorkflowDetail>;
  /** Các mẫu đơn đang gán quy trình. */
  listAssignedForms(id: number): Promise<AssignedForm[]>;
  /** Chạy bảy mục kiểm trước khi xuất bản — không ghi gì. */
  validateWorkflow(id: number): Promise<WorkflowValidation>;
  /** Xuất bản quy trình nháp; máy chủ kiểm lại bảy mục. */
  publishWorkflow(id: number): Promise<WorkflowDetail>;
  /** Thêm bước vào cuối quy trình. */
  createStep(workflowId: number, input: StepInput): Promise<WorkflowStep>;
  /** Sửa bước. */
  updateStep(workflowId: number, stepId: number, input: StepInput): Promise<WorkflowStep>;
  /** Xoá bước và điều kiện của nó; các bước sau tự đánh lại thứ tự. */
  deleteStep(workflowId: number, stepId: number): Promise<void>;
  /** Đổi thứ tự bước; nhận đủ mọi bước đúng một lần theo thứ tự mới. */
  reorderSteps(workflowId: number, orderedStepIds: number[]): Promise<WorkflowStep[]>;
  /** Đặt hoặc bỏ luật chọn của bước. */
  setAssignmentRule(workflowId: number, stepId: number, rule: AssignmentRuleType | null): Promise<WorkflowStep>;
  /** Xem trước nhóm ứng viên cho cấu hình đang soạn, chưa lưu. */
  previewCandidates(workflowId: number, input: CandidatePreviewInput): Promise<CandidatePreview>;
  /** Trường dùng được trong điều kiện — có mặt ở mọi mẫu đơn đang gán; rỗng khi chưa mẫu đơn nào gán. */
  listConditionFields(workflowId: number): Promise<ConditionField[]>;
  /** Ghi lại toàn bộ điều kiện của bước; mảng rỗng = bước luôn áp dụng. */
  saveConditions(workflowId: number, stepId: number, conditions: StepCondition[]): Promise<WorkflowStep>;
  /** Thử điều kiện đang soạn với giá trị mẫu. */
  evaluateConditions(workflowId: number, stepId: number, input: ConditionEvaluateInput): Promise<ConditionEvaluation>;
}

/** Cổng quy trình — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const workflowApi = selectAdapter<WorkflowApi>(workflowHttpApi, () =>
  import('@/testing/mocks/workflowMockApi').then((m) => m.workflowMockApi),
);
