/**
 * Trang Đặt lại mật khẩu của hai khu, mở từ liên kết trong thư.
 * Kiểm liên kết TRƯỚC khi người dùng gõ mật khẩu: không hợp lệ · quá 30 phút · đã dùng → báo lý do kèm nút yêu cầu liên kết mới.
 * Thành công → báo "Đã đổi mật khẩu" rồi về màn đăng nhập sau 3 giây.
 */
import { Alert, Button, Flex, Form, Input, Result, Skeleton, theme } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { RateLimitCountdown, useRateLimitCountdown } from '@/components/feedback/RateLimitCountdown';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { DrawnCheck } from '@/components/motion/DrawnCheck';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantCode } from '@/hooks/useTenantCode';
import { isAppError } from '@/lib/api/envelope';
import { displayCodeOf } from '@/lib/api/errorMapping';
import { PasswordInput, unmetPasswordRules } from '@/components/form/PasswordInput';

import { useResetPasswordMutation, useVerifyResetToken } from '../api/authQueries';
import { AuthHeader } from '../components/AuthHeader';
import { AuthShell } from '../components/AuthShell';
import { useApplyLoginBranding } from '../hooks/useLoginBranding';
import type { AuthTarget, ResetPasswordRequest } from '../types/auth';

const REDIRECT_SECONDS = 3;

/** Giá trị biểu mẫu đặt mật khẩu mới (mã đặt lại lấy từ đường dẫn thư). */
type FormValues = Omit<ResetPasswordRequest, 'token'>;

/** Trang đặt lại mật khẩu. */
export function ResetPasswordPage() {
  const { t } = useTranslation('b_auth');
  const { token: designToken } = theme.useToken();
  const navigate = useAppNavigate();
  const { token = '' } = useParams<{ token: string }>();
  const tenantCode = useTenantCode();
  const isTenant = tenantCode !== null;
  const brandingQuery = useApplyLoginBranding(tenantCode);
  const target: AuthTarget = isTenant ? { scope: 'TENANT', tenantCode } : { scope: 'PLATFORM' };
  const verify = useVerifyResetToken(target, token);
  const mutation = useResetPasswordMutation(target);
  const countdown = useRateLimitCountdown();
  const [form] = Form.useForm<FormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const [done, setDone] = useState(false);

  const loginPath = isTenant ? pathOf('SCR-02', { tenantCode }) : pathOf('SCR-01');
  const forgotPath = isTenant ? pathOf('SCR-03', { tenantCode }) : pathOf('SCR-03', {}, 'public');

  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => navigate(loginPath, { replace: true }), REDIRECT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [done, loginPath, navigate]);

  if (isTenant && brandingQuery.notFound) return <Navigate to={pathOf('SCR-09', { kind: 'not-found' }, 'public')} replace />;

  const header = (
    <AuthHeader tenantCode={tenantCode} branding={brandingQuery.branding} loading={brandingQuery.isLoading} title={t('reset.title')} />
  );

  if (verify.isLoading) {
    return (
      <AuthShell header={header}>
        <Skeleton active />
      </AuthShell>
    );
  }

  // Mã sai, hết hạn, đã dùng → không cho gõ mật khẩu, mời yêu cầu liên kết mới
  if (verify.isError) {
    const code = isAppError(verify.error) ? displayCodeOf(verify.error, 'read') : 'MSG-50';
    if (isAppError(verify.error) && verify.error.code === 'MSG-17') {
      return (
        <AuthShell header={header}>
          <MessageText code="MSG-17" params={{ n: verify.error.retryAfterSec ?? 60 }} />
        </AuthShell>
      );
    }
    return (
      <AuthShell header={header}>
        <Result
          status="warning"
          title={<MessageText code={code} />}
          extra={
            <TransitionLink to={forgotPath}>
              <Button type="primary">{t('reset.requestNewLink')}</Button>
            </TransitionLink>
          }
        />
      </AuthShell>
    );
  }

  const onFinish = (values: FormValues) => {
    mutation.mutate(
      { token, ...values },
      {
        onSuccess: () => setDone(true),
        onError: (error) => {
          if (isAppError(error) && error.code === 'MSG-17') countdown.start(error.retryAfterSec ?? 60);
          else applyFieldErrors(error);
        },
      },
    );
  };

  const serverError = mutation.error && isAppError(mutation.error) && mutation.error.fields.length === 0 ? mutation.error : null;

  return (
    <AuthShell header={header}>
      {done ? (
        <Alert type="success" showIcon icon={<DrawnCheck />} message={<MessageText code="MSG-24" />} />
      ) : (
        <Form<FormValues> form={form} layout="vertical" requiredMark={false} onFinish={onFinish} disabled={mutation.isPending}>
          <Form.Item
            name="newPassword"
            label={t('password.new')}
            rules={[
              {
                validator: (_rule, value: string = '') =>
                  unmetPasswordRules(value).length === 0 ? Promise.resolve() : Promise.reject(new Error('MSG-25')),
                message: <MessageText code="MSG-25" />,
              },
            ]}
          >
            <PasswordInput size="large" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label={t('password.confirm')}
            dependencies={['newPassword']}
            rules={[
              ({ getFieldValue }) => ({
                validator: (_rule, value: string = '') =>
                  value && value === getFieldValue('newPassword') ? Promise.resolve() : Promise.reject(new Error('MSG-26')),
                message: <MessageText code="MSG-26" />,
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" size="large" />
          </Form.Item>
          <Flex vertical gap={designToken.marginSM} style={{ marginBottom: designToken.margin }}>
            {serverError && serverError.code !== 'MSG-17' ? (
              <Alert type="error" showIcon message={<MessageText code={displayCodeOf(serverError, 'write')} />} />
            ) : null}
            <RateLimitCountdown remaining={countdown.remaining} />
          </Flex>
          <Button type="primary" htmlType="submit" block size="large" loading={mutation.isPending} disabled={countdown.active}>
            {t('reset.submit')}
          </Button>
        </Form>
      )}
      <TransitionLink to={loginPath} underline>
        {t('common.backToLogin')}
      </TransitionLink>
    </AuthShell>
  );
}
