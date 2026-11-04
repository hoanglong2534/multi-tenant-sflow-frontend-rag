/**
 * Ô "Đã có tài khoản doanh nghiệp?" trên trang giới thiệu: nhập mã doanh nghiệp rồi chuyển sang trang đăng nhập của doanh
 * nghiệp đó. Kèm liên kết nhỏ tới trang đăng nhập quản trị nền tảng.
 */
import { Button, Card, Flex, Form, Input, theme, Typography } from 'antd';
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

/** Thẻ nhập mã doanh nghiệp để vào trang đăng nhập. */
export function TenantLoginBox() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const [form] = Form.useForm<LoginJumpValues>();

  const goToLogin = ({ tenantCode }: LoginJumpValues) => {
    navigate(pathOf('SCR-02', { tenantCode: tenantCode.trim().toLowerCase() }));
  };

  return (
    <Card data-testid="landing-login">
      <Flex vertical gap={token.marginXS}>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t('landing.loginTitle')}
        </Typography.Title>
        <Typography.Text type="secondary">{t('landing.loginHint')}</Typography.Text>
        <Form<LoginJumpValues> form={form} layout="vertical" onFinish={goToLogin} requiredMark={false} style={{ marginTop: token.marginXS }}>
          <Form.Item
            name="tenantCode"
            label={t('landing.tenantCode')}
            normalize={(value: string) => value.trim().toLowerCase()}
            rules={[
              { required: true, message: t('landing.tenantCodeRequired') },
              { pattern: TENANT_CODE_PATTERN, message: t('landing.tenantCodePattern') },
            ]}
          >
            <Input placeholder={t('landing.tenantCodePlaceholder')} autoComplete="organization" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            {t('landing.goToLogin')}
          </Button>
        </Form>
        <TransitionLink to={pathOf('SCR-01')} style={{ fontSize: token.fontSizeSM, alignSelf: 'center' }}>
          {t('landing.platformLogin')}
        </TransitionLink>
      </Flex>
    </Card>
  );
}
