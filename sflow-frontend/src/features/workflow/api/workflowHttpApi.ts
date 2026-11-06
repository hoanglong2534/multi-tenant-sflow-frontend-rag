/** Bộ điều hợp HTTP của quy trình, bước và điều kiện áp dụng bước. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  AssignedForm,
  CandidatePreview,
  ConditionEvaluation,
  ConditionField,
  WorkflowDetail,
  WorkflowRow,
  WorkflowStep,
  WorkflowValidation,
} from '../types/workflow';

import type { WorkflowApi } from './workflowApi';

/** Đường dẫn một quy trình. */
const workflowPath = (id: number, rest = '') => apiPaths.tenant(`/workflows/${id}${rest}`);

/** Bộ điều hợp HTTP của cổng quy trình — gọi máy chủ thật. */
export const workflowHttpApi: WorkflowApi = {
  listWorkflows: ({ status, ...page }) =>
    http.getPage<WorkflowRow>('EP-07-01', apiPaths.tenant('/workflows'), { params: toPageParams(page, { status }) }),
  getWorkflow: (id) => http.get<WorkflowDetail>('EP-07-02', workflowPath(id)),
  createWorkflow: (input) => http.post<WorkflowDetail>('EP-07-03', apiPaths.tenant('/workflows'), input),
  updateWorkflow: (id, input) => http.put<WorkflowDetail>('EP-07-04', workflowPath(id), input),
  deleteWorkflow: (id) => http.delete<void>('EP-07-05', workflowPath(id)),
  duplicateWorkflow: (id, input) => http.post<WorkflowDetail>('EP-07-06', workflowPath(id, '/duplicate'), input),
  archiveWorkflow: (id) => http.post<WorkflowDetail>('EP-07-07', workflowPath(id, '/archive')),
  listAssignedForms: (id) => http.getList<AssignedForm>('EP-07-08', workflowPath(id, '/forms')),
  validateWorkflow: (id) => http.get<WorkflowValidation>('EP-07-09', workflowPath(id, '/validation')),
  publishWorkflow: (id) => http.post<WorkflowDetail>('EP-07-10', workflowPath(id, '/publish')),
  createStep: (workflowId, input) => http.post<WorkflowStep>('EP-07-12', workflowPath(workflowId, '/steps'), input),
  updateStep: (workflowId, stepId, input) => http.put<WorkflowStep>('EP-07-13', workflowPath(workflowId, `/steps/${stepId}`), input),
  deleteStep: (workflowId, stepId) => http.delete<void>('EP-07-14', workflowPath(workflowId, `/steps/${stepId}`)),
  reorderSteps: (workflowId, orderedStepIds) =>
    http.put<WorkflowStep[]>('EP-07-15', workflowPath(workflowId, '/steps/order'), { orderedStepIds }),
  setAssignmentRule: (workflowId, stepId, rule) =>
    http.put<WorkflowStep>('EP-07-16', workflowPath(workflowId, `/steps/${stepId}/assignment-rule`), { assignmentRuleType: rule }),
  previewCandidates: (workflowId, input) =>
    http.post<CandidatePreview>('EP-07-17', workflowPath(workflowId, '/steps/candidates-preview'), input),
  listConditionFields: (workflowId) => http.getList<ConditionField>('EP-07-18', workflowPath(workflowId, '/condition-fields')),
  saveConditions: (workflowId, stepId, conditions) =>
    http.put<WorkflowStep>('EP-07-19', workflowPath(workflowId, `/steps/${stepId}/conditions`), { conditions }),
  evaluateConditions: (workflowId, stepId, input) =>
    http.post<ConditionEvaluation>('EP-07-20', workflowPath(workflowId, `/steps/${stepId}/conditions/evaluate`), input),
};
