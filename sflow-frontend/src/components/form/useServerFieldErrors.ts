/**
 * Lỗi từng trường (`error.fields[]`) của phản hồi 400 → hiện ngay dưới đúng ô. Dùng chung cho mọi biểu mẫu.
 * Máy chủ có câu riêng cho ô (câu báo tuỳ biến của quản trị doanh nghiệp) thì dùng câu đó; không thì dùng câu của mã thông báo.
 * Trang có thể khai thêm "mã lỗi → ô" cho lỗi máy chủ không kèm danh sách ô (ví dụ "mã đã tồn tại" chỉ trả mã thông báo).
 */
import type { FormInstance } from 'antd';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { isAppError } from '@/lib/api/envelope';

/** Mã thông báo → tên ô nhận lỗi, dùng khi máy chủ không trả danh sách ô. */
export type CodeFieldMap = Readonly<Record<string, string>>;

const NO_CODE_FIELDS: CodeFieldMap = {};

/**
 * Trả hàm gắn lỗi máy chủ vào ô; hàm trả `true` nếu đã gắn được ít nhất một lỗi — khi đó trang không cần hiện thêm thông báo chung.
 * @param codeFields mã thông báo → ô, cho lỗi không kèm danh sách ô; khai ở mức mô-đun để không tạo lại mỗi lần vẽ.
 */
export function useServerFieldErrors<T>(form: FormInstance<T>, codeFields: CodeFieldMap = NO_CODE_FIELDS) {
  const { t } = useTranslation('common');
  return useCallback(
    (error: unknown): boolean => {
      if (!isAppError(error)) return false;
      const fallback = error.code ? t(`msg.${error.code}`, { ...error.params, interpolation: { escapeValue: false } }) : '';
      // Mẫu câu có thẻ <b> — ở dưới ô chỉ cần chữ thường
      const plain = fallback.replace(/<\/?[bi]>/g, '');
      if (error.fields.length > 0) {
        form.setFields(
          error.fields.map((field) => ({
            name: field.key as never,
            errors: [field.message || error.serverMessage || plain],
          })),
        );
        return true;
      }
      const mappedField = codeFields[error.rawCode];
      if (!mappedField) return false;
      form.setFields([{ name: mappedField as never, errors: [error.serverMessage || plain] }]);
      return true;
    },
    [form, t, codeFields],
  );
}

/** Lỗi này có được gắn vào một ô theo bảng "mã → ô" không — để trang không hiện lặp trong hộp báo chung. */
export function isMappedToField(error: unknown, codeFields: CodeFieldMap): boolean {
  return isAppError(error) && error.fields.length === 0 && codeFields[error.rawCode] !== undefined;
}
