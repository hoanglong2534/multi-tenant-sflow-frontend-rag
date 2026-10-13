/**
 * Ô mật khẩu mới kèm thanh đo độ mạnh và danh sách ĐIỀU KIỆN CÒN THIẾU (BR-15, MSG-25) — SCR-04, SCR-05.
 * Kiểm ở trình duyệt chỉ để báo sớm; máy chủ kiểm lại (07 §9.1).
 */
import { CheckCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import { Flex, Input, Progress, theme, Typography } from 'antd';
import type { InputProps } from 'antd';
import { useTranslation } from 'react-i18next';

export type PasswordRule = 'length' | 'letter' | 'digit';

const RULES: Record<PasswordRule, (value: string) => boolean> = {
  length: (value) => value.length >= 8 && value.length <= 100,
  letter: (value) => /[A-Za-z]/.test(value),
  digit: (value) => /\d/.test(value),
};

export function unmetPasswordRules(value: string): PasswordRule[] {
  return (Object.keys(RULES) as PasswordRule[]).filter((rule) => !RULES[rule](value));
}

export function PasswordInput({ value = '', ...props }: InputProps & { value?: string }) {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const unmet = unmetPasswordRules(value);
  const met = 3 - unmet.length;
  return (
    <Flex vertical gap={token.marginXXS}>
      <Input.Password value={value} autoComplete="new-password" {...props} />
      <Progress percent={(met / 3) * 100} steps={3} showInfo={false} size="small" />
      {(Object.keys(RULES) as PasswordRule[]).map((rule) => (
        <Typography.Text key={rule} type={unmet.includes(rule) ? 'secondary' : 'success'} style={{ fontSize: token.fontSizeSM }}>
          {unmet.includes(rule) ? <MinusCircleOutlined /> : <CheckCircleOutlined />} {t(`password.rule.${rule}`)}
        </Typography.Text>
      ))}
    </Flex>
  );
}
