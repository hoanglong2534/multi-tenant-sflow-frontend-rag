/**
 * Hai nút gợi ý trên trang trống: "Dùng bộ gợi ý 4 lĩnh vực" (Nhân sự, Tài chính, Hành chính, Công nghệ thông tin) và "Dùng
 * 3 mẫu đơn gợi ý" (nghỉ phép, tạm ứng, cấp thiết bị — dạng nháp, đủ trường). Tạo bằng chính các lời gọi thêm lĩnh vực, tạo
 * mẫu đơn, ghi bố cục. Lĩnh vực và quy trình đang dùng dò theo tên; không thấy thì để trống. Mã đã có thì bỏ qua và báo lại.
 */
import type { TFunction } from 'i18next';

import { isAppError } from '@/lib/api/envelope';
import { workflowDirectoryApi } from '@/lib/directory/workflowDirectoryApi';
import { emptyValidation } from '@/lib/forms/fieldRules';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { FieldType, FormCategoryIcon, FormType } from '@/types/enums';
import type { FieldValidation, FormFieldDefinition } from '@/types/form';
import { normalizeText } from '@/utils/text/search';

import type { FormCategory } from '../types/form';

import { formApi } from './formApi';
import { formCategoryApi } from './formCategoryApi';

/** Bốn lĩnh vực gợi ý; tên, mô tả lấy từ bản dịch theo mã. */
const SUGGESTED_CATEGORIES: { code: string; icon: FormCategoryIcon }[] = [
  { code: 'NHANSU', icon: 'team' },
  { code: 'TAICHINH', icon: 'wallet' },
  { code: 'HANHCHINH', icon: 'file' },
  { code: 'CNTT', icon: 'laptop' },
];

/** Một trường của mẫu đơn gợi ý; nhãn (và lựa chọn) lấy từ bản dịch theo mã trường. */
interface SuggestedField {
  /** Mã trường, cũng là khoá dịch của nhãn. */
  key: string;
  /** Kiểu trường. */
  type: FieldType;
  /** Có danh sách lựa chọn (lấy từ bản dịch) — với trường chọn, hộp kiểm. */
  hasOptions?: boolean;
  /** Ràng buộc khác mặc định (bắt buộc, độ dài, khoảng giá trị…). */
  rules?: Partial<FieldValidation>;
}

/** Một mẫu đơn gợi ý; tên, mô tả lấy từ bản dịch theo mã. `categoryCode` và `workflowCode` để dò lĩnh vực, quy trình. */
interface SuggestedForm {
  /** Mã mẫu đơn. */
  code: string;
  /** Loại mẫu đơn. */
  type: FormType;
  /** Mã lĩnh vực để dò lĩnh vực có sẵn của doanh nghiệp. */
  categoryCode: string;
  /** Các trường theo thứ tự hiện trên đơn. */
  fields: SuggestedField[];
}

const SUGGESTED_FORMS: SuggestedForm[] = [
  {
    code: 'NGHIPHEP',
    type: 'APPROVAL',
    categoryCode: 'NHANSU',
    fields: [
      { key: 'loai_nghi', type: 'SELECT', hasOptions: true, rules: { isRequired: true } },
      { key: 'so_ngay', type: 'NUMBER', rules: { isRequired: true, minValue: 1, maxValue: 60 } },
      { key: 'tu_ngay', type: 'DATE', rules: { isRequired: true } },
      { key: 'den_ngay', type: 'DATE', rules: { isRequired: true } },
      { key: 'ly_do', type: 'TEXTAREA', rules: { maxLength: 1000 } },
    ],
  },
  {
    code: 'TAMUNG',
    type: 'APPROVAL',
    categoryCode: 'TAICHINH',
    fields: [
      { key: 'so_tien', type: 'NUMBER', rules: { isRequired: true, minValue: 100_000 } },
      { key: 'muc_dich', type: 'TEXTAREA', rules: { isRequired: true, maxLength: 1000 } },
      { key: 'ngay_can', type: 'DATE' },
    ],
  },
  {
    code: 'CAPTHIETBI',
    type: 'SERVICE',
    categoryCode: 'CNTT',
    fields: [
      { key: 'loai_thiet_bi', type: 'SELECT', hasOptions: true, rules: { isRequired: true } },
      { key: 'so_luong', type: 'NUMBER', rules: { isRequired: true, minValue: 1, maxValue: 20 } },
      { key: 'ly_do', type: 'TEXTAREA', rules: { maxLength: 1000 } },
    ],
  },
];

/** Dấu phân cách các lựa chọn trong một chuỗi dịch. */
const OPTION_SEPARATOR = '|';

/** Kết quả tạo dữ liệu gợi ý. */
export interface SuggestionResult {
  /** Số mục đã tạo. */
  created: number;
  /** Tên các mục bỏ qua vì mã đã có. */
  skipped: string[];
}

/** Tìm thứ có tên chứa từ khoá (không phân biệt hoa thường, dấu). */
function findByName<T>(items: T[], nameOf: (item: T) => string, keyword: string): T | undefined {
  const wanted = normalizeText(keyword);
  return items.find((item) => normalizeText(nameOf(item)).includes(wanted));
}

/** `true` khi lỗi là "mã đã tồn tại" của lĩnh vực hoặc mẫu đơn. */
function isDuplicateCode(error: unknown): boolean {
  return isAppError(error) && (error.code === 'MSG-61' || error.code === 'MSG-86');
}

/** Dựng một trường của mẫu đơn gợi ý. */
function buildField(formCode: string, field: SuggestedField, t: TFunction): FormFieldDefinition {
  const prefix = `d_form:suggestions.forms.${formCode}.fields.${field.key}`;
  const options = field.hasOptions ? t(`${prefix}Options`).split(OPTION_SEPARATOR) : null;
  return {
    id: null,
    fieldKey: field.key,
    fieldLabel: t(prefix),
    fieldType: field.type,
    placeholder: null,
    helpText: null,
    defaultValue: null,
    options,
    validation: { ...emptyValidation(field.type), ...field.rules },
  };
}

/** Thêm bốn lĩnh vực gợi ý; lĩnh vực có mã trùng thì bỏ qua. */
export function useCreateSuggestedCategories(t: TFunction) {
  return useAppMutation({
    mutationFn: async (): Promise<SuggestionResult> => {
      const result: SuggestionResult = { created: 0, skipped: [] };
      for (const suggestion of SUGGESTED_CATEGORIES) {
        const categoryName = t(`d_form:suggestions.categories.${suggestion.code}.name`);
        try {
          await formCategoryApi.createCategory({
            categoryCode: suggestion.code,
            categoryName,
            icon: suggestion.icon,
            description: t(`d_form:suggestions.categories.${suggestion.code}.description`),
          });
          result.created += 1;
        } catch (error) {
          // Mã đã có — bỏ qua lĩnh vực này; lỗi khác thì dừng hẳn
          if (!isDuplicateCode(error)) throw error;
          result.skipped.push(categoryName);
        }
      }
      return result;
    },
    invalidate: [queryKeys.formCategories.all, queryKeys.forms.all],
  });
}

/** Tạo ba mẫu đơn gợi ý dạng nháp kèm trường; lĩnh vực, quy trình đang dùng dò theo tên. */
export function useCreateSuggestedForms(t: TFunction) {
  return useAppMutation({
    mutationFn: async (): Promise<SuggestionResult> => {
      const [categories, workflows] = await Promise.all([formCategoryApi.listCategories(), workflowDirectoryApi.listPublishedWorkflows()]);
      const result: SuggestionResult = { created: 0, skipped: [] };
      for (const suggestion of SUGGESTED_FORMS) {
        const formName = t(`d_form:suggestions.forms.${suggestion.code}.name`);
        const categoryName = t(`d_form:suggestions.categories.${suggestion.categoryCode}.name`);
        const category: FormCategory | undefined = findByName(categories, (item) => item.categoryName, categoryName);
        const workflowKeyword = t(`d_form:suggestions.forms.${suggestion.code}.workflowKeyword`);
        const workflow = findByName(workflows, (item) => item.workflowName, workflowKeyword);
        let formId: number;
        try {
          const created = await formApi.createForm({
            formCode: suggestion.code,
            formName,
            description: t(`d_form:suggestions.forms.${suggestion.code}.description`),
            categoryId: category?.id ?? null,
            formType: suggestion.type,
            workflowId: workflow?.id ?? null,
          });
          formId = created.id;
        } catch (error) {
          if (!isDuplicateCode(error)) throw error;
          result.skipped.push(formName);
          continue;
        }
        await formApi.saveFields(
          formId,
          suggestion.fields.map((field) => buildField(suggestion.code, field, t)),
        );
        result.created += 1;
      }
      return result;
    },
    invalidate: [queryKeys.forms.all, queryKeys.formCategories.all, queryKeys.workflows.all],
  });
}
