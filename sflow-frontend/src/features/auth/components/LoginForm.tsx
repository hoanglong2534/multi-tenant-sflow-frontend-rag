/**
 * Biểu mẫu đăng nhập dùng chung cho SCR-01 và SCR-02 (02 §14.1 mục d, e, f).
 * Nút vô hiệu khi một trong hai ô trống hoặc đang đếm ngược MSG-17; Enter trong ô mật khẩu = bấm Đăng nhập.
 */
import { Alert, Button, Flex, Form, Input, theme } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { RateLimitCountdown } from '@/components/feedback/RateLimitCountdown';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { messageKindOf, type MsgCode } from '@/config/messages';
import { displayCodeOf } from '@/lib/api/errorMapping';
import type { AppError } from '@/lib/api/envelope';

import type { LoginRequest } from '../types/auth';

/** 02 SCR-01, SCR-02 mục d */
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

interface LoginFormProps {
  onSubmit: (values: LoginRequest) => void;
  loading: boolean;
  error: AppError | null;
  /** Lý do quay về đây: MSG-16 phiên hết hạn, MSG-12 tài khoản bị khoá giữa phiên */
  notice: MsgCode | null;
  countdown: number;
  forgotPath: string;
}

export function LoginForm({ onSubmit, loading, error, notice, countdown, forgotPath }: LoginFormProps) {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const [form] = Form.useForm<LoginRequest>();
  const username = Form.useWatch('username', form) ?? '';
  const password = Form.useWatch('password', form) ?? '';

  // Lỗi bất kỳ: giữ tên đăng nhập, xoá mật khẩu (02 SCR-01 mục f)
  useEffect(() => {
    if (error) form.setFieldValue('password', '');
  }, [error, form]);

  const errorCode = error ? displayCodeOf(error, 'write') : null;

  return (
    <Form<LoginRequest>
      form={form}
      layout="vertical"
      requiredMark={false}
      disabled={loading}
      onFinish={(values) => onSubmit({ username: values.username.trim(), password: values.password })}
    >
      <Form.Item
        name="username"
        label={t('login.username')}
        rules={[
          { required: true, message: t('login.usernameRequired') },
          { min: 3, max: 50, message: t('login.usernameLength') },
          { pattern: USERNAME_PATTERN, message: t('login.usernamePattern') },
        ]}
      >
        <Input autoComplete="username" autoFocus size="large" />
      </Form.Item>
      <Form.Item
        name="password"
        label={t('login.password')}
        rules={[
          { required: true, message: t('login.passwordRequired') },
          { min: 8, max: 100, message: t('login.passwordLength') },
        ]}
      >
        <Input.Password autoComplete="current-password" size="large" />
      </Form.Item>

      <Flex vertical gap={token.marginSM} style={{ marginBottom: token.margin }}>
        {notice && !error ? (
          <Alert type={notice === 'MSG-16' ? 'warning' : 'error'} showIcon message={<MessageText code={notice} />} />
        ) : null}
        {error && errorCode && errorCode !== 'MSG-17' ? (
          <Alert
            type={messageKindOf(errorCode) === 'warning' ? 'warning' : 'error'}
            showIcon
            message={
              <MessageText
                code={errorCode}
                params={error.params}
                serverMessage={error.serverMessage}
                serverAction={error.serverAction}
                reference={error.reference}
              />
            }
          />
        ) : null}
        <RateLimitCountdown remaining={countdown} />
      </Flex>

      <Button
        type="primary"
        htmlType="submit"
        block
        size="large"
        loading={loading}
        disabled={!username.trim() || !password || countdown > 0}
      >
        {t('login.submit')}
      </Button>
      <Flex justify="flex-end" style={{ marginTop: token.marginSM }}>
        <TransitionLink to={forgotPath}>{t('login.forgot')}</TransitionLink>
      </Flex>
    </Form>
  );
}
