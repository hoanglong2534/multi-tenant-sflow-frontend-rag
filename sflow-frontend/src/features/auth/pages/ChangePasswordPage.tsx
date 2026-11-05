/**
 * Trang Đổi mật khẩu, hai biến thể:
 *   - BẮT BUỘC ở lần đăng nhập đầu (`/first-login/change-password`): toàn màn, không khung trang, không nút Huỷ, mọi tuyến
 *     khác bị đưa về đây (RequireAuth) — máy chủ cũng chặn mọi điểm cuối khác bằng 403.
 *   - CHỦ ĐỘNG: trong khung trang, có nút Huỷ, đổi xong ở lại kèm câu báo "Đã đổi mật khẩu".
 */
import { Alert, Button, Form, Input, theme } from 'antd';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router';
import { useShallow } from 'zustand/react/shallow';

import { TenantLogo } from '@/components/brand/TenantLogo';
import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { FORCED_CHANGE_PASSWORD_PATH, homePathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { isAppError } from '@/lib/api/envelope';
import { displayCodeOf } from '@/lib/api/errorMapping';
import { refreshSession } from '@/lib/store/sessionActions';
import { useSessionStore } from '@/lib/store/sessionStore';
import { PasswordInput, unmetPasswordRules } from '@/components/form/PasswordInput';

import { useChangePasswordMutation } from '../api/authQueries';
import { AuthShell } from '../components/AuthShell';
import { usePostLoginRedirect } from '../hooks/usePostLoginRedirect';
import type { ChangePasswordRequest } from '../types/auth';

/** Trang đổi mật khẩu (bắt buộc hoặc chủ động, tuỳ đường dẫn). */
export function ChangePasswordPage() {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const { pathname } = useLocation();
  const redirect = usePostLoginRedirect();
  const session = useSessionStore(
    useShallow((s) => ({ scope: s.scope, tenantCode: s.tenantCode, mustChangePassword: s.mustChangePassword, branding: s.branding })),
  );
  const forced = pathname.endsWith(`/${FORCED_CHANGE_PASSWORD_PATH}`);
  const [form] = Form.useForm<ChangePasswordRequest>();
  const applyFieldErrors = useServerFieldErrors(form);

  const mutation = useChangePasswordMutation(session.scope ?? 'TENANT', async () => {
    // Máy chủ đã đặt must_change_password = false → nạp lại phiên, rồi đi tiếp tới bước quyền riêng tư hoặc trang chủ
    await refreshSession();
    if (forced) redirect(null);
    else form.resetFields();
  });

  if (!session.scope) return null;
  // Đã đổi xong mà còn đứng ở địa chỉ bắt buộc → về trang chủ
  if (forced && !session.mustChangePassword) return <Navigate to={homePathOf(session.scope, session.tenantCode)} replace />;

  const onFinish = (values: ChangePasswordRequest) => mutation.mutate(values, { onError: applyFieldErrors });
  const serverError = mutation.error && isAppError(mutation.error) && mutation.error.fields.length === 0 ? mutation.error : null;

  const formBody = (
    <Form<ChangePasswordRequest> form={form} layout="vertical" requiredMark={false} onFinish={onFinish} disabled={mutation.isPending}>
      <Form.Item name="currentPassword" label={t('password.current')} rules={[{ required: true, message: t('login.passwordRequired') }]}>
        <Input.Password autoComplete="current-password" size="large" />
      </Form.Item>
      <Form.Item
        name="newPassword"
        label={t('password.new')}
        dependencies={['currentPassword']}
        rules={[
          ({ getFieldValue }) => ({
            validator: (_rule, value: string = '') =>
              unmetPasswordRules(value).length === 0 && value !== getFieldValue('currentPassword')
                ? Promise.resolve()
                : Promise.reject(new Error('MSG-25')),
            message: <MessageText code="MSG-25" />,
          }),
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
      {serverError ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: token.margin }}
          message={<MessageText code={displayCodeOf(serverError, 'write')} reference={serverError.reference} />}
        />
      ) : null}
      <FormActions align={forced ? 'stretch' : 'end'}>
        {!forced ? <Button onClick={() => navigate(-1)}>{t('common.cancel')}</Button> : null}
        <Button type="primary" htmlType="submit" size={forced ? 'large' : 'middle'} loading={mutation.isPending}>
          {t('change.submit')}
        </Button>
      </FormActions>
    </Form>
  );

  if (forced) {
    return (
      <AuthShell
        wide={false}
        showHomeLink={false}
        header={
          <>
            <TenantLogo branding={session.branding} layout="stacked" />
            <Alert type="info" showIcon message={t('change.forcedNotice')} />
          </>
        }
      >
        {formBody}
      </AuthShell>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t('change.title')} />
      <SectionCard>{formBody}</SectionCard>
    </PageContainer>
  );
}
