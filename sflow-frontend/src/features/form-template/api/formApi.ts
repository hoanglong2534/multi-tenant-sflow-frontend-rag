/**
 * Cổng mẫu đơn: danh sách (mỗi mã một dòng), một phiên bản kèm trường, tạo, sửa thông tin chung, xoá bản nháp, đối chiếu
 * quy trình, ghi bố cục, tra điều kiện đang dùng một trường, kiểm và xuất bản, thu hồi, nhân bản, lịch sử và khôi phục
 * phiên bản. Sửa bản đang dùng thì máy chủ tự sinh bản nháp phiên bản mới.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { FormFieldDefinition } from '@/types/form';

import type {
  FieldReference,
  FormDetail,
  FormDuplicateInput,
  FormGeneralInput,
  FormPage,
  FormQuery,
  FormSaveResult,
  FormVersion,
  PublishCheck,
  WorkflowCheck,
} from '../types/form';

import { formHttpApi } from './formHttpApi';

/** Các thao tác với mẫu đơn. */
export interface FormApi {
  /** Một trang bảng mẫu đơn kèm hạn mức số mẫu đơn xuất bản. */
  listForms(query: FormQuery): Promise<FormPage>;
  /** Một phiên bản mẫu đơn kèm các trường. */
  getForm(id: number): Promise<FormDetail>;
  /** Tạo mẫu đơn nháp phiên bản 1; trùng mã → lỗi. */
  createForm(input: FormGeneralInput): Promise<FormSaveResult>;
  /** Sửa thông tin chung, gán quy trình. */
  updateForm(id: number, input: FormGeneralInput): Promise<FormSaveResult>;
  /** Xoá mẫu đơn nháp chưa có đơn nào. */
  deleteForm(id: number): Promise<void>;
  /** Đối chiếu điều kiện của một quy trình với trường của mẫu đơn — không ghi gì. */
  checkWorkflow(id: number, workflowId: number): Promise<WorkflowCheck>;
  /** Ghi cả bố cục: toàn bộ trường theo thứ tự mới. */
  saveFields(id: number, fields: FormFieldDefinition[]): Promise<FormSaveResult>;
  /** Điều kiện quy trình đang tham chiếu một trường. */
  listFieldReferences(id: number, fieldKey: string): Promise<FieldReference[]>;
  /** Năm điều kiện xuất bản — không ghi gì. */
  checkPublish(id: number): Promise<PublishCheck[]>;
  /** Xuất bản; máy chủ kiểm lại năm điều kiện. */
  publishForm(id: number): Promise<FormDetail>;
  /** Thu hồi mẫu đơn đang dùng; đơn đang chạy vẫn chạy tiếp. */
  archiveForm(id: number, reason: string | null): Promise<FormDetail>;
  /** Nhân bản thành mẫu đơn nháp mới. */
  duplicateForm(id: number, input: FormDuplicateInput): Promise<FormDetail>;
  /** Mọi phiên bản cùng mã, mới nhất trước. */
  listVersions(id: number): Promise<FormVersion[]>;
  /** Chép cấu trúc một phiên bản cũ thành bản nháp mới. */
  restoreVersion(id: number, sourceVersionId: number): Promise<FormDetail>;
}

/** Cổng mẫu đơn — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const formApi = selectAdapter<FormApi>(formHttpApi, () => import('@/testing/mocks/formTemplateMockApi').then((m) => m.formTemplateMockApi));
