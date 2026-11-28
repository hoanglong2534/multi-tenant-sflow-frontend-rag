/**
 * Popup đặt lại mật khẩu cho nhân viên: sinh mật khẩu ngẫu nhiên và gửi thư, hoặc đặt một mật khẩu cụ thể. Đặt cụ thể thì
 * sau khi xong hiện mật khẩu đúng một lần kèm nút sao chép. Thư lỗi thì mật khẩu mới vẫn có hiệu lực, chỉ báo nhắc.
 */
import { Alert, Button, Checkbox, Flex, Form, Modal, Radio, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNotify } from '@/components/feedback/useNotify';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { PasswordInput, unmetPasswordRules } from '@/components/form/PasswordInput';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';

import { useResetUserPassword } from '../api/userQueries';
import type { ResetPasswordMode } from '../types/user';

/** Người được đặt lại mật khẩu. */
export interface ResetPasswordTarget {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
  /** Thư điện tử — nêu trong câu báo đã gửi thư. */
  email: string;
}

/** Giá trị biểu mẫu đặt lại mật khẩu. */
interface ResetPasswordValues {
  /** Hệ thống tự sinh mật khẩu (`GENERATE`) hay người quản trị tự đặt (`SPECIFIC`). */
  mode: ResetPasswordMode;
  /** Mật khẩu tự đặt — chỉ khi chọn tự đặt. */
  newPassword?: string;
  /** Bắt đổi mật khẩu ở lần đăng nhập kế tiếp. */
  mustChangePassword: boolean;
}

/** Props của `ResetPasswordModal`. */
interface ResetPasswordModalProps {
  /** Người được đặt lại mật khẩu; `null` = popup đóng. */
  target: ResetPasswordTarget | null;
  /** Gọi khi popup đóng. */
  onClose: () => void;
}

/** Popup đặt lại mật khẩu cho nhân viên. */
export function ResetPasswordModal({ target, onClose }: ResetPasswordModalProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const notify = useNotify();
  const [form] = Form.useForm<ResetPasswordValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const resetPassword = useResetUserPassword();
  const mode = Form.useWatch('mode', form) ?? 'GENERATE';
  const typedPassword = Form.useWatch('newPassword', form) ?? '';
  // Mật khẩu vừa đặt cụ thể — hiện đúng một lần sau khi lưu, đóng popup là mất
  const [shownPassword, setShownPassword] = useState<string | null>(null);

  const close = () => {
    setShownPassword(null);
    resetPassword.reset();
    form.resetFields();
    onClose();
  };

  const submit = async (values: ResetPasswordValues) => {
    if (!target) return;
    const isSpecific = values.mode === 'SPECIFIC';
    try {
      const result = await resetPassword.mutateAsync({
        id: target.id,
        input: { mode: values.mode, newPassword: isSpecific ? (values.newPassword ?? '') : null, mustChangePassword: values.mustChangePassword },
      });
      if (result.mailSent) {
        notify.show({ code: 'MSG-02', params: { hoTen: target.fullName, diaChiThu: target.email } });
      } else {
        notify.show({ code: 'MSG-52' });
      }
      if (isSpecific) {
        setShownPassword(values.newPassword ?? '');
      } else {
        close();
      }
    } catch (error) {
      applyFieldErrors(error);
    }
  };

  const resultView = (
    <Flex vertical gap={token.margin}>
      <Alert type="warning" showIcon message={t('userModals.passwordShownOnce')} />
      <Typography.Text code copyable style={{ fontSize: token.fontSizeLG }} data-testid="shown-password">
        {shownPassword}
      </Typography.Text>
    </Flex>
  );

  const formView = (
    <Form<ResetPasswordValues>
      form={form}
      layout="vertical"
      initialValues={{ mode: 'GENERATE', mustChangePassword: true }}
      onFinish={(values) => void submit(values)}
    >
      <Form.Item name="mode" label={t('userModals.resetMode')}>
        <Radio.Group>
          <Flex vertical gap={token.marginXS}>
            <Radio value="GENERATE">{t('userModals.resetGenerate')}</Radio>
            <Radio value="SPECIFIC">{t('userModals.resetSpecific')}</Radio>
          </Flex>
        </Radio.Group>
      </Form.Item>
      {mode === 'SPECIFIC' ? (
        <Form.Item label={t('userModals.newPassword')} required>
          <Flex gap={token.marginXS} align="flex-start">
            <Form.Item
              name="newPassword"
              noStyle
              rules={[
                {
                  validator: (_rule, value: string | undefined) =>
                    unmetPasswordRules(value ?? '').length === 0 ? Promise.resolve() : Promise.reject(new Error(t('userModals.passwordWeak'))),
                },
              ]}
            >
              <PasswordInput aria-label={t('userModals.newPassword')} />
            </Form.Item>
            <Typography.Text copyable={{ text: typedPassword, tooltips: [t('userModals.copy'), t('userModals.copied')] }} />
          </Flex>
        </Form.Item>
      ) : null}
      <Form.Item name="mustChangePassword" valuePropName="checked">
        <Checkbox>{t('userModals.mustChangeNext')}</Checkbox>
      </Form.Item>
      <FormErrorAlert error={resetPassword.error} />
    </Form>
  );

  const footer = shownPassword ? (
    <Button type="primary" onClick={close}>
      {t('common:action.close')}
    </Button>
  ) : (
    <Flex justify="flex-end" gap={token.marginSM}>
      <Button onClick={close} disabled={resetPassword.isPending}>
        {t('common:action.cancel')}
      </Button>
      <Button type="primary" loading={resetPassword.isPending} onClick={() => form.submit()}>
        {t('userModals.resetConfirm')}
      </Button>
    </Flex>
  );

  return (
    <Modal
      open={target !== null}
      title={t('userModals.resetTitle', { name: target?.fullName ?? '' })}
      onCancel={close}
      footer={footer}
      destroyOnHidden
      maskClosable={false}
    >
      {shownPassword ? resultView : formView}
      {shownPassword ? null : (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          {t('userModals.resetMailHint', { email: target?.email ?? '' })}
        </Typography.Paragraph>
      )}
    </Modal>
  );
}
