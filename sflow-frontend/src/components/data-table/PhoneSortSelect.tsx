/**
 * Ô chọn cách sắp xếp cho màn danh sách trên điện thoại — bảng ở khổ đó ẩn tiêu đề cột nên không bấm tiêu đề để sắp được.
 * Đặt trong ngăn kéo bộ lọc (components/data-table/FilterBar.tsx); giá trị cùng dạng `truong,asc|desc` mà bảng gửi khi bấm
 * tiêu đề cột, nên đọc / ghi chung tham số `sort` trên địa chỉ trang.
 */
import { Flex, Select, Typography, theme } from 'antd';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

/** Một cách sắp. */
export interface PhoneSortOption {
  /** Giá trị gửi máy chủ, dạng `truong,asc|desc`. */
  value: string;
  /** Chữ hiện trong ô, ví dụ "Gửi mới nhất trước". */
  label: string;
}

/** Props của `PhoneSortSelect`. */
interface PhoneSortSelectProps {
  /** Các cách sắp màn cho phép. */
  options: PhoneSortOption[];
  /** Cách sắp đang áp; `undefined` = thứ tự mặc định của máy chủ. */
  value: string | undefined;
  /** Chọn cách sắp khác; `undefined` = về thứ tự mặc định. */
  onChange: (sort: string | undefined) => void;
}

/** Giá trị của mục "Mặc định" trong ô (ô chọn của antd không nhận `undefined` làm một mục). */
const DEFAULT_VALUE = '';

/** Ô chọn cách sắp xếp kèm nhãn "Sắp xếp". */
export function PhoneSortSelect({ options, value, onChange }: PhoneSortSelectProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const labelId = useId();
  const allOptions = [{ value: DEFAULT_VALUE, label: t('table.sortDefault') }, ...options];
  return (
    <Flex vertical gap={token.marginXXS}>
      <Typography.Text id={labelId}>{t('table.sort')}</Typography.Text>
      <Select<string>
        aria-labelledby={labelId}
        value={value ?? DEFAULT_VALUE}
        options={allOptions}
        onChange={(next) => onChange(next === DEFAULT_VALUE ? undefined : next)}
      />
    </Flex>
  );
}
