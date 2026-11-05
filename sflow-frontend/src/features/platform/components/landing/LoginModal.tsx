/**
 * Hộp "Đăng nhập" mở từ nút trên đầu trang giới thiệu: nhập mã doanh nghiệp rồi chuyển sang trang đăng nhập của doanh nghiệp
 * đó; kèm liên kết tới trang đăng nhập quản trị nền tảng. Hộp chỉ dẫn đường — đăng nhập thật làm ở trang đăng nhập.
 */
import { Button, Divider, Form, Input, Modal, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { TENANT_CODE_PATTERN } from '@/utils/text/tenantCode';

/** Giá trị của ô nhập mã. */
interface LoginJumpValues {
  /** Mã doanh nghiệp người dùng gõ. */
  tenantCode: string;
}

/** Props của `LoginModal`. */
interface LoginModalProps {
  /** `true` = hộp đang mở. */
  open: boolean;
  /** Đóng hộp. */
  onClose: () => void;
}

/** Hộp nhập mã doanh nghiệp để vào trang đăng nhập. */
export function LoginModal({ open, onClose }: LoginModalProps) {
  const { t } = useTranslation('a_platform');
  const navigate = useAppNavigate();
  const [form] = Form.useForm<LoginJumpValues>();

  const goToLogin = ({ tenantCode }: LoginJumpValues) => {
    navigate(pathOf('SCR-02', { tenantCode: tenantCode.trim().toLowerCase() }));
  };

  return (
    <Modal open={open} onCancel={onClose} footer={null} title={t('landing.loginTitle')} destroyOnHidden width={440}>
      <div data-testid="landing-login">
        <Typography.Paragraph type="secondary">{t('landing.loginHint')}</Typography.Paragraph>
        <Form<LoginJumpValues> form={form} layout="vertical" onFinish={goToLogin} requiredMark={false}>
          <Form.Item
            name="tenantCode"
            label={t('landing.tenantCode')}
            normalize={(value: string) => value.trim().toLowerCase()}
            rules={[
              { required: true, message: t('landing.tenantCodeRequired') },
              { pattern: TENANT_CODE_PATTERN, message: t('landing.tenantCodePattern') },
            ]}
          >
            <Input placeholder={t('landing.tenantCodePlaceholder')} autoComplete="organization" autoFocus />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            {t('landing.goToLogin')}
          </Button>
        </Form>
        <Divider plain>{t('landing.loginOr')}</Divider>
        <TransitionLink to={pathOf('SCR-01')} style={{ display: 'block', textAlign: 'center' }}>
          {t('landing.platformLogin')}
        </TransitionLink>
      </div>
    </Modal>
  );
}
