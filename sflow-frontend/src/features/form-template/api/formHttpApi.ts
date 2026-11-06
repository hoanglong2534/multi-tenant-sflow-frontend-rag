/** Bộ điều hợp HTTP của mẫu đơn, trường, xuất bản và phiên bản. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  FieldReference,
  FormDetail,
  FormQuota,
  FormRow,
  FormSaveResult,
  FormVersion,
  PublishCheck,
  WorkflowCheck,
} from '../types/form';

import type { FormApi } from './formApi';

/** Đường dẫn một mẫu đơn. */
const formPath = (id: number, rest = '') => apiPaths.tenant(`/forms/${id}${rest}`);

/** Bộ điều hợp HTTP của cổng mẫu đơn — gọi máy chủ thật. */
export const formHttpApi: FormApi = {
  listForms: async ({ categoryId, status, formType, workflowId, ...page }) => {
    const params = toPageParams(page, {
      categoryId: categoryId?.map(String),
      status,
      formType,
      workflowId: workflowId === undefined ? undefined : String(workflowId),
    });
    const result = await http.getPage<FormRow>('EP-06-06', apiPaths.tenant('/forms'), { params });
    const meta = result.meta as PageMeta & { quota?: FormQuota | null };
    return { ...result, quota: meta.quota ?? undefined };
  },
  getForm: (id) => http.get<FormDetail>('EP-06-07', formPath(id)),
  createForm: (input) => http.post<FormSaveResult>('EP-06-08', apiPaths.tenant('/forms'), input),
  updateForm: (id, { formName, description, categoryId, formType, workflowId }) =>
    http.put<FormSaveResult>('EP-06-09', formPath(id), { formName, description, categoryId, formType, workflowId }),
  deleteForm: (id) => http.delete<void>('EP-06-10', formPath(id)),
  checkWorkflow: (id, workflowId) => http.get<WorkflowCheck>('EP-06-11', formPath(id, '/workflow-check'), { params: { workflowId } }),
  saveFields: (id, fields) => http.put<FormSaveResult>('EP-06-12', formPath(id, '/fields'), { fields }),
  listFieldReferences: (id, fieldKey) =>
    http.getList<FieldReference>('EP-06-13', formPath(id, `/fields/${encodeURIComponent(fieldKey)}/references`)),
  checkPublish: (id) => http.getList<PublishCheck>('EP-06-14', formPath(id, '/publish-check')),
  publishForm: (id) => http.post<FormDetail>('EP-06-15', formPath(id, '/publish')),
  archiveForm: (id, reason) => http.post<FormDetail>('EP-06-16', formPath(id, '/archive'), { reason }),
  duplicateForm: (id, input) => http.post<FormDetail>('EP-06-17', formPath(id, '/duplicate'), input),
  listVersions: (id) => http.getList<FormVersion>('EP-06-18', formPath(id, '/versions')),
  restoreVersion: (id, sourceVersionId) => http.post<FormDetail>('EP-06-19', formPath(id, '/restore-version'), { sourceVersionId }),
};
