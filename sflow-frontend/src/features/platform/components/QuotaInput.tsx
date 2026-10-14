/**
 * Ô nhập một hạn mức kèm hộp kiểm *Không giới hạn* (02 SCR-12 mục d). Giá trị `null` = không giới hạn (BR-84).
 * Là ô điều khiển của antd Form (nhận `value`, `onChange` do Form.Item truyền vào).
 */
import { Checkbox, Flex, InputNumber, theme } from 'antd';
import { useTranslation } from 'react-i18next';

/** Bề rộng ô số, đủ cho 7 chữ số kèm hậu tố đơn vị. */
const NUMBER_INPUT_WIDTH = 200;

/** Props của `QuotaInput` — `value`, `onChange` do Form.Item truyền vào. */
interface QuotaInputProps {
  /** `id` do Form.Item gán — để nhãn trỏ tới ô số. */
  id?: string;
  /** Giá trị: số, `null` = không giới hạn, `undefined` = chưa nhập. */
  value?: number | null;
  /** Đổi giá trị. */
  onChange?: (value: number | null | undefined) => void;
  /** Giá trị nhỏ nhất. */
  min: number;
  /** Giá trị lớn nhất. */
  max: number;
  /** Hậu tố đơn vị, ví dụ "GB". */
  suffix?: string;
  /** Giá trị điền lại khi bỏ tích *Không giới hạn*. */
  fallback: number;
  /** Khoá ô khi đang lưu. */
  disabled?: boolean;
}

/** Ô số hạn mức + hộp kiểm không giới hạn. */
export function QuotaInput({ id, value, onChange, min, max, suffix, fallback, disabled }: QuotaInputProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const unlimited = value === null;
  return (
    <Flex align="center" gap={token.marginSM} wrap>
      <InputNumber<number>
        id={id}
        min={min}
        max={max}
        precision={0}
        value={unlimited ? undefined : value}
        disabled={disabled || unlimited}
        suffix={suffix}
        onChange={(next) => onChange?.(next ?? undefined)}
        style={{ width: NUMBER_INPUT_WIDTH }}
      />
      <Checkbox checked={unlimited} disabled={disabled} onChange={(event) => onChange?.(event.target.checked ? null : fallback)}>
        {t('quota.unlimited')}
      </Checkbox>
    </Flex>
  );
}
