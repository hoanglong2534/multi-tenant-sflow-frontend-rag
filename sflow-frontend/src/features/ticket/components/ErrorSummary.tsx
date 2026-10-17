/** Tóm tắt các ô còn lỗi ở đầu biểu mẫu đơn, mỗi ô một liên kết nhảy tới ô đó — trang soạn đơn và trang hiệu chỉnh dùng chung. */
import { Alert, Button, Space } from 'antd';
import { useTranslation } from 'react-i18next';

import type { FormFieldDefinition } from '@/types/form';

/** Props của `ErrorSummary`. */
interface ErrorSummaryProps {
  /** Các trường đang lỗi; rỗng thì không hiện gì. */
  fields: FormFieldDefinition[];
  /** Nhảy tới một ô theo mã trường. */
  onJump: (fieldKey: string) => void;
}

/** Hộp đỏ liệt kê các ô còn lỗi. */
export function ErrorSummary({ fields, onJump }: ErrorSummaryProps) {
  const { t } = useTranslation('f_ticket');
  if (fields.length === 0) return null;
  return (
    <Alert
      type="error"
      showIcon
      role="alert"
      data-testid="error-summary"
      message={t('compose.errorSummary', { n: fields.length })}
      description={
        <Space wrap>
          {fields.map((field) => (
            <Button key={field.fieldKey} type="link" size="small" style={{ paddingInline: 0 }} onClick={() => onJump(field.fieldKey)}>
              {field.fieldLabel}
            </Button>
          ))}
        </Space>
      }
    />
  );
}
