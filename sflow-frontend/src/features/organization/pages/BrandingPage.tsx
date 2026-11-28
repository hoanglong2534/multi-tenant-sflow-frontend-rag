/**
 * Trang Nhận diện doanh nghiệp: tải logo, chọn màu chủ đạo, đặt tên hiển thị, xem trước ngay thanh điều hướng và màn đăng
 * nhập. Logo lưu ngay khi tải lên; màu và tên lưu khi bấm "Lưu". Màu khó đọc với chữ trắng chỉ được nhắc, vẫn lưu được.
 * Lưu xong khung ứng dụng của người đang dùng đổi theo ngay; người khác thấy ở lần tải trang kế tiếp.
 * Cấu hình nằm trong dữ liệu của chính doanh nghiệp. Dữ liệu lấy qua hook ở organizationQueries.ts.
 */
import { Alert, App, Button, Flex, Form, Input, Result, Skeleton, theme, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { FileDropInput } from '@/components/upload/FileDropInput';
import { PLATFORM_DEFAULT_PRIMARY } from '@/lib/theme/tokens';
import { MIN_READABLE_CONTRAST, contrastWithWhite } from '@/utils/color/contrast';
import { BYTES_PER_MB } from '@/utils/file/fileSize';
import { fileExtension, readImageSize } from '@/utils/file/imageFile';

import { useBranding, useResetBranding, useSaveBranding, useUploadLogo } from '../api/organizationQueries';
import { BrandingPreview } from '../components/BrandingPreview';
import { LOGO_EXTENSIONS, LOGO_MAX_EDGE_PX, LOGO_MAX_MB, type BrandingSettings } from '../types/branding';

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const DISPLAY_NAME_MIN = 3;
const DISPLAY_NAME_MAX = 200;
/** Đuôi logo kèm dấu chấm, như ô chọn tệp cần. */
const LOGO_ACCEPT = LOGO_EXTENSIONS.map((extension) => `.${extension}`);
/** Bề rộng cột biểu mẫu. */
const FORM_COLUMN_WIDTH = 420;
/** Bề rộng ô nhập mã màu — vừa 7 ký tự `#RRGGBB`. */
const COLOR_INPUT_WIDTH = 140;

/** Giá trị của biểu mẫu màu và tên. */
interface BrandingFormValues {
  /** Mã màu `#RRGGBB`; rỗng = màu mặc định. */
  primaryColor: string;
  /** Tên hiển thị; rỗng = tên pháp lý. */
  displayName: string;
}

/** Tham số câu báo "tệp không hợp lệ" cho một tệp. */
function invalidFileParams(file: File) {
  return {
    danhSachDuoi: LOGO_EXTENSIONS.join(', '),
    n: LOGO_MAX_MB,
    duoiThat: fileExtension(file.name) || '—',
    kichThuocThat: Math.round((file.size / BYTES_PER_MB) * 100) / 100,
  };
}

/** Câu nhắc độ tương phản dưới ô màu: khó đọc thì cảnh báo, dễ đọc thì ghi số đo. */
function ContrastNote({ color }: { color: string }) {
  const { t } = useTranslation('c_org');
  const ratio = HEX_COLOR.test(color) ? contrastWithWhite(color) : null;
  if (ratio === null) return null;
  if (ratio < MIN_READABLE_CONTRAST) {
    return <Alert type="warning" showIcon role="status" message={t('branding.lowContrast', { ratio })} />;
  }
  return <Typography.Text type="secondary">{t('branding.contrastOk', { ratio })}</Typography.Text>;
}

/** Biểu mẫu nhận diện khi đã có dữ liệu. */
function BrandingEditor({ settings }: { settings: BrandingSettings }) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const [form] = Form.useForm<BrandingFormValues>();
  const saveBranding = useSaveBranding();
  const uploadLogo = useUploadLogo();
  const resetBranding = useResetBranding();
  const [rejectedFile, setRejectedFile] = useState<File | null>(null);
  // Lần vẽ đầu biểu mẫu chưa có giá trị — dùng cấu hình đã lưu để khối xem trước không chớp màu mặc định
  const primaryColor = Form.useWatch('primaryColor', form) ?? settings.primaryColor ?? '';
  const displayName = Form.useWatch('displayName', form) ?? settings.displayName ?? '';

  useEffect(() => {
    form.setFieldsValue({ primaryColor: settings.primaryColor ?? '', displayName: settings.displayName ?? '' });
  }, [settings, form]);

  /** Kiểm kích thước ảnh ở trình duyệt rồi tải lên; ảnh quá lớn báo ngay, không gửi. */
  const handleLogo = async (file: File | undefined) => {
    setRejectedFile(null);
    uploadLogo.reset();
    if (!file) return;
    const size = await readImageSize(file);
    if (!size || Math.max(size.width, size.height) > LOGO_MAX_EDGE_PX) {
      setRejectedFile(file);
      return;
    }
    uploadLogo.mutate(file);
  };

  const save = (values: BrandingFormValues) =>
    saveBranding.mutate({ primaryColor: values.primaryColor.trim() || null, displayName: values.displayName.trim() || null });

  const confirmReset = () =>
    modal.confirm({
      title: t('branding.resetTitle'),
      content: t('branding.resetBody'),
      okText: t('branding.reset'),
      cancelText: t('common:action.cancel'),
      onOk: () => resetBranding.mutateAsync().catch(() => undefined),
    });

  const isCustomized = settings.logoUrl !== null || settings.primaryColor !== null || settings.displayName !== null;
  const colorIsValid = HEX_COLOR.test(primaryColor);
  const previewBranding = {
    logoUrl: settings.logoUrl,
    primaryColor: colorIsValid ? primaryColor : null,
    displayName: displayName.trim() || settings.tenantName,
  };

  return (
    <Flex gap={token.marginLG} wrap align="flex-start">
      <SectionCard>
        <Flex vertical gap={token.margin} style={{ width: FORM_COLUMN_WIDTH, maxWidth: '100%' }}>
          <Flex vertical gap={token.marginXS}>
            <Typography.Text strong>{t('branding.logo')}</Typography.Text>
            <FileDropInput
              id="logo"
              value={undefined}
              onChange={(file) => void handleLogo(file)}
              onReject={(_reason, file) => setRejectedFile(file)}
              extensions={LOGO_ACCEPT}
              maxBytes={LOGO_MAX_MB * BYTES_PER_MB}
              title={t('branding.logoTitle')}
              hint={t('branding.logoHint')}
              disabled={uploadLogo.isPending}
            />
            {rejectedFile ? <Alert type="error" showIcon role="alert" message={<MessageText code="MSG-84" params={invalidFileParams(rejectedFile)} />} /> : null}
            <FormErrorAlert error={uploadLogo.error} />
            {uploadLogo.isSuccess ? <Typography.Text type="success">{t('branding.logoUploaded')}</Typography.Text> : null}
            {!settings.logoUrl && !uploadLogo.isSuccess ? <Typography.Text type="secondary">{t('branding.logoDefault')}</Typography.Text> : null}
          </Flex>
          <Form<BrandingFormValues> form={form} layout="vertical" onFinish={save} disabled={saveBranding.isPending}>
            <Form.Item label={t('branding.color')} extra={primaryColor ? undefined : t('branding.colorDefault')}>
              <Flex gap={token.marginXS} align="center">
                {/* Ô chọn màu có sẵn của trình duyệt — không dùng ColorPicker của antd vì nó kéo thêm khoảng 50 kB vào gói tải đầu */}
                <input
                  type="color"
                  aria-label={t('branding.color')}
                  value={(colorIsValid ? primaryColor : PLATFORM_DEFAULT_PRIMARY).toLowerCase()}
                  onChange={(event) => form.setFieldsValue({ primaryColor: event.target.value.toUpperCase() })}
                  style={{
                    width: token.controlHeight,
                    height: token.controlHeight,
                    padding: token.paddingXXS,
                    border: `1px solid ${token.colorBorder}`,
                    borderRadius: token.borderRadius,
                    background: token.colorBgContainer,
                    cursor: 'pointer',
                  }}
                />
                <Form.Item
                  name="primaryColor"
                  noStyle
                  normalize={(value: string) => value.trim().toUpperCase()}
                  rules={[{ pattern: HEX_COLOR, message: t('branding.colorInvalid') }]}
                >
                  <Input aria-label={t('branding.colorHint')} placeholder={PLATFORM_DEFAULT_PRIMARY} maxLength={7} style={{ width: COLOR_INPUT_WIDTH }} />
                </Form.Item>
              </Flex>
            </Form.Item>
            <div style={{ marginTop: -token.marginXS, marginBottom: token.margin }}>
              <ContrastNote color={primaryColor} />
            </div>
            <Form.Item
              name="displayName"
              label={t('branding.displayName')}
              extra={t('branding.displayNameHint', { legalName: settings.tenantName })}
              rules={[{ min: DISPLAY_NAME_MIN, max: DISPLAY_NAME_MAX, message: t('branding.displayNameLength') }]}
            >
              <Input placeholder={settings.tenantName} />
            </Form.Item>
            <FormActions>
              {isCustomized ? (
                <Button onClick={confirmReset} loading={resetBranding.isPending} disabled={false}>
                  {t('branding.reset')}
                </Button>
              ) : null}
              <Button type="primary" htmlType="submit" loading={saveBranding.isPending}>
                {t('branding.save')}
              </Button>
            </FormActions>
          </Form>
        </Flex>
      </SectionCard>
      <SectionCard title={t('branding.preview')}>
        <BrandingPreview branding={previewBranding} />
      </SectionCard>
    </Flex>
  );
}

/** Trang nhận diện doanh nghiệp. */
export function BrandingPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const branding = useBranding();

  const renderBody = () => {
    if (branding.isLoading) return <Skeleton active paragraph={{ rows: 6 }} />;
    if (branding.error || !branding.data) {
      return (
        <Result
          status="warning"
          title={<MessageText code="MSG-50" />}
          extra={<Button onClick={() => void branding.refetch()}>{t('common:action.retry')}</Button>}
        />
      );
    }
    return <BrandingEditor settings={branding.data} />;
  };

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-37')} description={t('branding.description')} />
      {renderBody()}
    </PageContainer>
  );
}
