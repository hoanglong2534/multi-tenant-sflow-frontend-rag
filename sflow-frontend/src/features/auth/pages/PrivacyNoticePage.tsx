/**
 * Trang chặn THÔNG BÁO XỬ LÝ DỮ LIỆU CÁ NHÂN ở lần đăng nhập đầu — NFR-47, NFR-44, TD-39 · EP-04-21
 *
 * ⚠ CHƯA CÓ MÃ SCR: 02 chưa đặc tả màn này (việc 11 của danh mục giao diện). Người dùng chọn dựng trang chặn
 * không mã, nội dung NHÁP chờ duyệt (13/10/2026). Không tự cấp SCR-70.
 * Hiện SAU bước đổi mật khẩu bắt buộc vì máy chủ chặn EP-04-21 khi must_change_password = true (07 EP-04-14).
 */
import { Alert, Button, Checkbox, Flex, Tag, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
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
    <AuthShell wide header={<TenantLogo branding={session.branding} layout="stacked" />}>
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
