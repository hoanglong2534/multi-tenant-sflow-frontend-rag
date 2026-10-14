/**
 * Ô nhập số tiền VND (giá gói SCR-12, giá chốt SCR-16, sau này số tiền hoá đơn SCR-17-M1): số nguyên — làm tròn tới đồng
 * (BR-83), hiện dấu phân cách hàng nghìn theo ngôn ngữ giao diện, hậu tố "VND". Là ô điều khiển của antd Form.
 */
import { InputNumber } from 'antd';

import { currentLanguage } from '@/lib/i18n/i18n';
import { formatNumber } from '@/utils/format/number';

/** Số tiền lớn nhất cho phép (02 SCR-12, SCR-16: ≤ 999.999.999.999). */
const MAX_AMOUNT = 999_999_999_999;

/** Props của `MoneyInput` — `value`, `onChange`, `id` do Form.Item truyền vào. */
interface MoneyInputProps {
  /** `id` do Form.Item gán. */
  id?: string;
  /** Số tiền, VND. */
  value?: number | null;
  /** Đổi số tiền. */
  onChange?: (value: number | null) => void;
  /** Khoá ô. */
  disabled?: boolean;
}

/** Hiện số trong ô với dấu phân cách hàng nghìn. */
function formatAmountText(value: string | number | undefined): string {
  if (value === undefined || value === '') return '';
  return formatNumber(Number(value), currentLanguage());
}

/** Đọc lại số từ chữ trong ô: bỏ mọi ký tự không phải chữ số. */
function parseAmountText(text: string | undefined): number {
  return Number((text ?? '').replace(/\D/g, ''));
}

/** Ô nhập số tiền VND. */
export function MoneyInput({ id, value, onChange, disabled }: MoneyInputProps) {
  return (
    <InputNumber<number>
      id={id}
      min={0}
      max={MAX_AMOUNT}
      precision={0}
      suffix="VND"
      value={value}
      onChange={onChange}
      disabled={disabled}
      formatter={formatAmountText}
      parser={parseAmountText}
      style={{ width: '100%' }}
    />
  );
}
