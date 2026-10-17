/**
 * Hiện giá trị đã nhập của một trường mẫu đơn ở chế độ chỉ đọc, theo kiểu trường: ngày `dd/MM/yyyy`, số theo ngôn ngữ, hộp
 * kiểm Có/Không hoặc danh sách lựa chọn, chữ dài giữ xuống dòng, tệp là danh sách tên tệp. Dùng ở trang chi tiết đơn và
 * trang hiệu chỉnh đơn.
 */
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { useSessionStore } from '@/lib/store/sessionStore';
import type { FormFieldDefinition } from '@/types/form';
import { formatDate } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

/** Giá trị trường có thể hiện — giá trị của đơn, không gồm tệp. */
export type DisplayValue = string | number | boolean | string[] | null | undefined;

/** Props của `FieldValueView`. */
interface FieldValueViewProps {
  /** Trường cần hiện. */
  field: FormFieldDefinition;
  /** Giá trị của trường. */
  value: DisplayValue;
  /** Tên các tệp đã đính kèm — chỉ dùng với trường tệp. */
  fileNames?: string[];
}

/** Chuỗi hiện cho một giá trị theo kiểu trường; `null` khi bỏ trống. */
export function displayText(field: FormFieldDefinition, value: DisplayValue, yesNo: { yes: string; no: string }, format: (n: number) => string): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : null;
  if (typeof value === 'boolean') return value ? yesNo.yes : yesNo.no;
  if (typeof value === 'number') return format(value);
  if (field.fieldType === 'DATE') return formatDate(value);
  return value;
}

/** Giá trị chỉ đọc của một trường. */
export function FieldValueView({ field, value, fileNames }: FieldValueViewProps) {
  const { t } = useTranslation('common');
  const language = useSessionStore((state) => state.language);
  if (field.fieldType === 'FILE') {
    if (!fileNames || fileNames.length === 0) return <Typography.Text type="secondary">{t('formRenderer.noValue')}</Typography.Text>;
    return <Typography.Text>{fileNames.join(', ')}</Typography.Text>;
  }
  const text = displayText(field, value, { yes: t('yes'), no: t('no') }, (n) => formatNumber(n, language, 2));
  if (text === null) return <Typography.Text type="secondary">{t('formRenderer.noValue')}</Typography.Text>;
  return <Typography.Text style={{ whiteSpace: 'pre-wrap' }}>{text}</Typography.Text>;
}
