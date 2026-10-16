/**
 * Ô mật khẩu mới kèm thanh đo độ mạnh và danh sách ĐIỀU KIỆN CÒN THIẾU (ít nhất 8 ký tự, có chữ cái, có chữ số) —
 * dùng ở trang đặt lại, đổi mật khẩu và popup đặt lại mật khẩu cho nhân viên. Kiểm ở trình duyệt chỉ để báo sớm; máy chủ kiểm lại.
 */
import { CheckCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import { Flex, Input, Progress, theme, Typography } from 'antd';
import type { InputProps } from 'antd';
import { useTranslation } from 'react-i18next';

/** Một điều kiện mật khẩu: đủ độ dài, có chữ cái, có chữ số. */
export type PasswordRule = 'length' | 'letter' | 'digit';

const RULES: Record<PasswordRule, (value: string) => boolean> = {
  length: (value) => value.length >= 8 && value.length <= 100,
  letter: (value) => /[A-Za-z]/.test(value),
  digit: (value) => /\d/.test(value),
};

/** Các điều kiện mật khẩu còn thiếu; rỗng = đạt. */
export function unmetPasswordRules(value: string): PasswordRule[] {
  return (Object.keys(RULES) as PasswordRule[]).filter((rule) => !RULES[rule](value));
}

/** Ô nhập mật khẩu mới kèm độ mạnh và điều kiện còn thiếu; dùng như ô của antd Form. */
export function PasswordInput({ value = '', ...props }: InputProps & { value?: string }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const unmet = unmetPasswordRules(value);
  const met = 3 - unmet.length;
  return (
    <Flex vertical gap={token.marginXXS}>
      <Input.Password value={value} autoComplete="new-password" {...props} />
      <Progress percent={(met / 3) * 100} steps={3} showInfo={false} size="small" />
      {(Object.keys(RULES) as PasswordRule[]).map((rule) => (
        <Typography.Text key={rule} type={unmet.includes(rule) ? 'secondary' : 'success'} style={{ fontSize: token.fontSizeSM }}>
          {unmet.includes(rule) ? <MinusCircleOutlined /> : <CheckCircleOutlined />} {t(`passwordRule.${rule}`)}
        </Typography.Text>
      ))}
    </Flex>
  );
}
