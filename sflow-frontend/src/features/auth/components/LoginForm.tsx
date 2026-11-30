/**
 * Biểu mẫu đăng nhập dùng chung cho đăng nhập nền tảng và đăng nhập doanh nghiệp.
 * Nút vô hiệu khi một trong hai ô trống hoặc đang đếm ngược "thao tác quá nhanh"; Enter trong ô mật khẩu = bấm Đăng nhập.
 */
import { ArrowRightOutlined } from '@ant-design/icons';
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

/** Tên đăng nhập chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang. */
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

/** Tham số của biểu mẫu đăng nhập. */
interface LoginFormProps {
  /** Gọi khi bấm *Đăng nhập* với tên đăng nhập và mật khẩu đã nhập. */
  onSubmit: (values: LoginRequest) => void;
  /** Đang đăng nhập, hoặc đã đăng nhập xong và đang chuyển trang — khoá biểu mẫu, nút đăng nhập hiện vòng quay. */
  loading: boolean;
  /** Lỗi của lần đăng nhập vừa rồi; `null` khi chưa có. */
  error: AppError | null;
  /** Lý do quay về đây: phiên hết hạn, hoặc tài khoản bị khoá giữa phiên; `null` khi không có. */
  notice: MsgCode | null;
  /** Số giây còn phải chờ khi đăng nhập sai quá nhiều lần; 0 = được thử lại. */
  countdown: number;
  /** Đường dẫn trang quên mật khẩu của đúng cửa đăng nhập này. */
  forgotPath: string;
}

/** Biểu mẫu tên đăng nhập + mật khẩu, kèm vùng báo lỗi và liên kết quên mật khẩu. */
export function LoginForm({ onSubmit, loading, error, notice, countdown, forgotPath }: LoginFormProps) {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const [form] = Form.useForm<LoginRequest>();
  const username = Form.useWatch('username', form) ?? '';
  const password = Form.useWatch('password', form) ?? '';

  // Lỗi bất kỳ: giữ tên đăng nhập, xoá mật khẩu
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
        icon={<ArrowRightOutlined className="sflow-btn-arrow" aria-hidden />}
        iconPosition="end"
      >
        {t('login.submit')}
      </Button>
      <Flex justify="flex-end" style={{ marginTop: token.marginSM }}>
        <TransitionLink to={forgotPath} underline>
          {t('login.forgot')}
        </TransitionLink>
      </Flex>
    </Form>
  );
}
