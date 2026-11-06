/**
 * Ngăn kéo "Tạo tài khoản" của trang Tài khoản quản trị nền tảng: tên đăng nhập, họ tên, thư, mật khẩu ban đầu kèm
 * nút sinh ngẫu nhiên 12 ký tự. Thành công → "Đã lưu thay đổi", thư lỗi → báo thêm "chưa gửi được thư" (mật khẩu vẫn có
 * hiệu lực). Trùng tên đăng nhập hoặc thư → báo "giá trị đã tồn tại" dưới đúng ô.
 */
import { Button, Drawer, Flex, Form, Input, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { isMappedToField, useServerFieldErrors, type CodeFieldMap } from '@/components/form/useServerFieldErrors';
import { useNotify } from '@/components/feedback/useNotify';

import { useCreateSystemAdmin } from '../api/operationsQueries';
import type { SystemAdminCreateInput } from '../types/operations';

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const USERNAME_MIN = 3;
const USERNAME_MAX = 50;
const NAME_MIN = 3;
const NAME_MAX = 100;
const EMAIL_MIN = 6;
const EMAIL_MAX = 100;
const PASSWORD_MIN = 8;
/** Lỗi máy chủ không kèm danh sách ô nhưng biết ô nào: mật khẩu chưa đủ mạnh → ô mật khẩu ban đầu. */
const CODE_FIELDS: CodeFieldMap = { 'MSG-25': 'initialPassword' };
/** Độ dài mật khẩu sinh ngẫu nhiên. */
const GENERATED_PASSWORD_LENGTH = 12;
/** Bộ ký tự sinh mật khẩu — bỏ các ký tự dễ nhầm như `l`, `1`, `O`, `0`. */
const PASSWORD_LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const PASSWORD_DIGITS = '23456789';
/** Bề rộng ngăn kéo — đủ cho bốn ô nhập một cột. */
const DRAWER_WIDTH = 480;

/** Sinh mật khẩu ngẫu nhiên 12 ký tự có cả chữ và số bằng bộ sinh số an toàn của trình duyệt. */
function generatePassword(): string {
  const all = PASSWORD_LETTERS + PASSWORD_DIGITS;
  const random = new Uint32Array(GENERATED_PASSWORD_LENGTH);
  crypto.getRandomValues(random);
  const chars = [...random].map((value) => all[value % all.length] ?? 'a');
  // Bảo đảm có ít nhất một chữ và một số
  chars[0] = PASSWORD_LETTERS[(random[0] ?? 0) % PASSWORD_LETTERS.length] ?? 'a';
  chars[1] = PASSWORD_DIGITS[(random[1] ?? 0) % PASSWORD_DIGITS.length] ?? '2';
  return chars.join('');
}

/** Props của `CreateSystemAdminDrawer`. */
interface CreateSystemAdminDrawerProps {
  /** Ngăn kéo đang mở. */
  open: boolean;
  /** Đóng ngăn kéo (huỷ hoặc tạo xong). */
  onClose: () => void;
}

/** Ngăn kéo biểu mẫu tạo tài khoản quản trị nền tảng. */
export function CreateSystemAdminDrawer({ open, onClose }: CreateSystemAdminDrawerProps) {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const notify = useNotify();
  const [form] = Form.useForm<SystemAdminCreateInput>();
  const applyFieldErrors = useServerFieldErrors(form, CODE_FIELDS);
  const createAdmin = useCreateSystemAdmin();
  // Lỗi không gắn được vào ô nào (trùng tên, lỗi hệ thống…) hiện ở hộp báo đầu biểu mẫu
  const formLevelError = isMappedToField(createAdmin.error, CODE_FIELDS) ? null : createAdmin.error;

  const close = () => {
    form.resetFields();
    createAdmin.reset();
    onClose();
  };

  const submit = (values: SystemAdminCreateInput) => {
    createAdmin.mutate(values, {
      onSuccess: (result) => {
        notify.show({ code: 'MSG-01' });
        if (!result.mailSent) notify.show({ code: 'MSG-52' });
        close();
      },
      onError: applyFieldErrors,
    });
  };

  return (
    <Drawer open={open} onClose={close} width={DRAWER_WIDTH} title={t('accounts.createTitle')} destroyOnHidden>
      <Form<SystemAdminCreateInput>
        form={form}
        layout="vertical"
        onFinish={submit}
        disabled={createAdmin.isPending}
        initialValues={{ initialPassword: generatePassword() }}
      >
        <FormErrorAlert error={formLevelError} />
        <Form.Item
          name="username"
          label={t('accounts.username')}
          extra={t('accounts.usernameHint')}
          rules={[
            { required: true, message: t('accounts.usernameRequired') },
            { min: USERNAME_MIN, max: USERNAME_MAX, message: t('accounts.usernameLength') },
            { pattern: USERNAME_PATTERN, message: t('accounts.usernamePattern') },
          ]}
        >
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="fullName"
          label={t('accounts.fullName')}
          rules={[
            { required: true, whitespace: true, message: t('accounts.fullNameRequired') },
            { min: NAME_MIN, max: NAME_MAX, message: t('accounts.fullNameLength') },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="email"
          label={t('accounts.email')}
          rules={[
            { required: true, message: t('accounts.emailRequired') },
            { type: 'email', message: t('accounts.emailInvalid') },
            { min: EMAIL_MIN, max: EMAIL_MAX, message: t('accounts.emailLength') },
          ]}
        >
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item label={t('accounts.initialPassword')} extra={t('accounts.initialPasswordHint')} required>
          <Flex gap={token.marginXS}>
            <Form.Item
              name="initialPassword"
              noStyle
              rules={[
                { required: true, message: t('accounts.passwordRequired') },
                { min: PASSWORD_MIN, message: t('accounts.passwordRule') },
                { pattern: /[A-Za-z]/, message: t('accounts.passwordRule') },
                { pattern: /\d/, message: t('accounts.passwordRule') },
              ]}
            >
              <Input.Password aria-label={t('accounts.initialPassword')} autoComplete="new-password" />
            </Form.Item>
            <Button onClick={() => form.setFieldsValue({ initialPassword: generatePassword() })}>{t('accounts.generate')}</Button>
          </Flex>
        </Form.Item>
        <FormActions>
          {/* Huỷ luôn bấm được, kể cả khi biểu mẫu đang khoá */}
          <Button onClick={close} disabled={false}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" htmlType="submit" loading={createAdmin.isPending}>
            {t('accounts.create')}
          </Button>
        </FormActions>
      </Form>
    </Drawer>
  );
}
