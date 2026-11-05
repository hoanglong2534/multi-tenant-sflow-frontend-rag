/**
 * Trang chặn THÔNG BÁO XỬ LÝ DỮ LIỆU CÁ NHÂN ở lần đăng nhập đầu: người dùng đọc và xác nhận rồi mới dùng tiếp.
 *
 * ⚠ Tài liệu đặc tả chưa có màn này nên trang chưa có mã màn; nội dung là bản NHÁP chờ người dùng duyệt.
 * Hiện SAU bước đổi mật khẩu bắt buộc, vì máy chủ chặn thao tác xác nhận khi người dùng còn phải đổi mật khẩu.
 */
import { Alert, Button, Checkbox, Flex, Tag, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';

import { TenantLogo } from '@/components/brand/TenantLogo';
import { MessageText } from '@/components/feedback/MessageText';
import { homePathOf } from '@/config/screens';
import { isAppError } from '@/lib/api/envelope';
import { displayCodeOf } from '@/lib/api/errorMapping';
import { refreshSession } from '@/lib/store/sessionActions';
import { useSessionStore } from '@/lib/store/sessionStore';

import { useAcknowledgePrivacyMutation } from '../api/authQueries';
import { AuthShell } from '../components/AuthShell';
import { usePostLoginRedirect } from '../hooks/usePostLoginRedirect';

/** Năm mục nội dung — khoá ở b_auth.json `privacy.sections.<mục>` */
const SECTIONS = ['roles', 'data', 'purpose', 'retention', 'rights'] as const;

/** Trang chặn thông báo xử lý dữ liệu cá nhân. */
export function PrivacyNoticePage() {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const redirect = usePostLoginRedirect();
  const session = useSessionStore(
    useShallow((s) => ({
      scope: s.scope,
      tenantCode: s.tenantCode,
      required: s.privacyNoticeRequired,
      branding: s.branding,
    })),
  );
  const [read, setRead] = useState(false);
  const mutation = useAcknowledgePrivacyMutation(async () => {
    await refreshSession();
    redirect(null);
  });

  if (!session.scope) return null;
  if (!session.required) return <Navigate to={homePathOf(session.scope, session.tenantCode)} replace />;

  const error = mutation.error && isAppError(mutation.error) ? mutation.error : null;

  return (
    <AuthShell wide showHomeLink={false} header={<TenantLogo branding={session.branding} layout="stacked" />}>
      <Flex vertical gap={token.margin}>
        <Flex justify="space-between" align="center" wrap gap={token.marginXS}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {t('privacy.title')}
          </Typography.Title>
          <Tag color="warning">{t('privacy.draftTag')}</Tag>
        </Flex>
        <Typography.Paragraph>{t('privacy.intro', { company: session.branding?.displayName ?? '' })}</Typography.Paragraph>
        {SECTIONS.map((section) => (
          <div key={section}>
            <Typography.Title level={5}>{t(`privacy.sections.${section}.title`)}</Typography.Title>
            <Typography.Paragraph type="secondary">{t(`privacy.sections.${section}.body`)}</Typography.Paragraph>
          </div>
        ))}
        {error ? <Alert type="error" showIcon message={<MessageText code={displayCodeOf(error, 'write')} reference={error.reference} />} /> : null}
        <Checkbox checked={read} onChange={(event) => setRead(event.target.checked)}>
          {t('privacy.acknowledge')}
        </Checkbox>
        <Button type="primary" size="large" block disabled={!read} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          {t('privacy.confirm')}
        </Button>
      </Flex>
    </AuthShell>
  );
}
