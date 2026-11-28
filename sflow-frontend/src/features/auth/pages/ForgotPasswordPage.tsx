/**
 * Trang Quên mật khẩu của hai khu: nhập địa chỉ thư để nhận liên kết đặt lại.
 * Luôn báo "nếu địa chỉ có trong hệ thống thì đã gửi" dù địa chỉ có tồn tại hay không, để không lộ tài khoản.
 * Khoá nút 5 giây sau khi gửi; gửi quá nhanh thì đếm ngược.
 */
import { Alert, Button, Flex, Form, Input, theme } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { RateLimitCountdown, useRateLimitCountdown } from '@/components/feedback/RateLimitCountdown';
import { DrawnCheck } from '@/components/motion/DrawnCheck';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { pathOf } from '@/config/screens';
import { useTenantCode } from '@/hooks/useTenantCode';
import { isAppError } from '@/lib/api/envelope';

import { useForgotPasswordMutation } from '../api/authQueries';
import { AuthHeader } from '../components/AuthHeader';
import { AuthShell } from '../components/AuthShell';
import { useApplyLoginBranding } from '../hooks/useLoginBranding';
import type { AuthTarget, ForgotPasswordRequest } from '../types/auth';

const RESEND_LOCK_SECONDS = 5;

/** Trang quên mật khẩu. */
export function ForgotPasswordPage() {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const tenantCode = useTenantCode();
  const isTenant = tenantCode !== null;
  const brandingQuery = useApplyLoginBranding(tenantCode);
  const target: AuthTarget = isTenant ? { scope: 'TENANT', tenantCode } : { scope: 'PLATFORM' };
  const mutation = useForgotPasswordMutation(target);
  const countdown = useRateLimitCountdown();
  const [sent, setSent] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!locked) return undefined;
    const timer = setTimeout(() => setLocked(false), RESEND_LOCK_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [locked]);

  if (isTenant && brandingQuery.notFound) return <Navigate to={pathOf('SCR-09', { kind: 'not-found' }, 'public')} replace />;

  const onFinish = ({ email }: ForgotPasswordRequest) => {
    setLocked(true);
    mutation.mutate(
      { email: email.trim().toLowerCase() },
      {
        onSuccess: () => setSent(true),
        onError: (error) => {
          if (isAppError(error) && error.code === 'MSG-17') countdown.start(error.retryAfterSec ?? 60);
          // Dịch vụ thư lỗi vẫn hiện câu "đã gửi" — máy chủ đã trả thành công; lỗi khác hiện câu "thao tác chưa thực hiện được"
        },
      },
    );
  };

  const loginPath = isTenant ? pathOf('SCR-02', { tenantCode }) : pathOf('SCR-01');

  return (
    <AuthShell
      header={
        <AuthHeader tenantCode={tenantCode} branding={brandingQuery.branding} loading={brandingQuery.isLoading} title={t('forgot.title')} />
      }
    >
      <Form<ForgotPasswordRequest> layout="vertical" requiredMark={false} onFinish={onFinish}>
        <Form.Item
          name="email"
          label={t('forgot.email')}
          rules={[
            { required: true, message: t('forgot.emailRequired') },
            { type: 'email', message: t('forgot.emailInvalid') },
            { min: 6, max: 100, message: t('forgot.emailLength') },
          ]}
        >
          <Input autoComplete="email" size="large" />
        </Form.Item>
        <Flex vertical gap={token.marginSM} style={{ marginBottom: token.margin }}>
          {sent ? <Alert type="success" showIcon icon={<DrawnCheck />} message={<MessageText code="MSG-20" />} /> : null}
          {mutation.isError && !countdown.active ? <Alert type="error" showIcon message={<MessageText code="MSG-59" />} /> : null}
          <RateLimitCountdown remaining={countdown.remaining} />
        </Flex>
        <Button type="primary" htmlType="submit" block size="large" loading={mutation.isPending} disabled={locked || countdown.active}>
          {t('forgot.submit')}
        </Button>
      </Form>
      <TransitionLink to={loginPath} underline>
        {t('common.backToLogin')}
      </TransitionLink>
    </AuthShell>
  );
}
