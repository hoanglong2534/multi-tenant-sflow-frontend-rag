/**
 * Lỗi từng trường (`error.fields[]`) của phản hồi 400 → hiện ngay dưới đúng ô. Dùng chung cho mọi biểu mẫu.
 * Máy chủ có câu riêng cho ô (câu báo tuỳ biến của quản trị doanh nghiệp) thì dùng câu đó; không thì dùng câu của mã thông báo.
 */
import type { FormInstance } from 'antd';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { isAppError } from '@/lib/api/envelope';

/** Trả true nếu đã gắn được ít nhất một lỗi vào ô — khi đó trang không cần hiện thêm thông báo chung */
export function useServerFieldErrors<T>(form: FormInstance<T>) {
  const { t } = useTranslation('common');
  return useCallback(
    (error: unknown): boolean => {
      if (!isAppError(error) || error.fields.length === 0) return false;
      const fallback = error.code ? t(`msg.${error.code}`, { ...error.params, interpolation: { escapeValue: false } }) : '';
      // Mẫu câu có thẻ <b> — ở dưới ô chỉ cần chữ thường
      const plain = fallback.replace(/<\/?[bi]>/g, '');
      form.setFields(
        error.fields.map((field) => ({
          name: field.key as never,
          errors: [field.message || error.serverMessage || plain],
        })),
      );
      return true;
    },
    [form, t],
  );
}
