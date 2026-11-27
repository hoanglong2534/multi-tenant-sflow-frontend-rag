/**
 * Ô tệp đính kèm của trang soạn đơn. Chọn tệp thì kiểm đuôi và dung lượng ngay (sai → câu "Tệp không hợp lệ" dưới ô, tệp
 * không được nhận); tệp hợp lệ giữ trong trình duyệt và được tải lên khi người dùng lưu nháp hoặc gửi đơn. Tệp đã lưu có nút
 * gỡ. Giá trị của ô là danh sách tệp (đã lưu và đang chờ) — có `name`, `size` để luật kiểm của biểu mẫu chạy được.
 */
import { DeleteOutlined, PaperClipOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Flex, Typography, Upload, theme } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { extensionOf } from '@/lib/forms/fieldRules';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { FormFieldDefinition } from '@/types/form';
import { formatBytes, formatNumber } from '@/utils/format/number';
import { BYTES_PER_MB } from '@/utils/file/fileSize';


/** Một tệp trong ô: tệp đã lưu ở máy chủ hoặc tệp vừa chọn đang chờ tải lên. */
export interface TicketFileItem {
  /** Tên tệp. */
  name: string;
  /** Kích thước, byte. */
  size: number;
  /** Khoá tệp đã lưu; `null` khi tệp còn chờ tải lên. */
  attachmentId: number | null;
  /** Tệp vừa chọn; `null` với tệp đã lưu. */
  file: File | null;
}

/** Props của `TicketFileField` — `value`, `onChange`, `id` do `Form.Item` truyền vào. */
interface TicketFileFieldProps {
  /** Trường tệp của mẫu đơn. */
  field: FormFieldDefinition;
  /** Các tệp hiện có; `null` hoặc bỏ trống = chưa có tệp. */
  value?: TicketFileItem[] | null;
  /** Báo danh sách tệp mới. */
  onChange?: (value: TicketFileItem[]) => void;
  /** Mã phần tử của ô. */
  id?: string;
  /** Khoá ô (đang gửi, mẫu đơn đã ngừng dùng). */
  disabled?: boolean;
  /** Gỡ một tệp đã lưu ở máy chủ. */
  onRemoveSaved: (attachmentId: number) => Promise<void>;
}

/** Tham số câu "Tệp không hợp lệ" của một tệp sai. */
interface RejectedFile {
  /** Các đuôi tệp được nhận, nối bằng dấu phẩy. */
  danhSachDuoi: string;
  /** Dung lượng tối đa, MB. */
  n: number | string;
  /** Đuôi của tệp vừa chọn. */
  duoiThat: string;
  /** Dung lượng của tệp vừa chọn, đã định dạng. */
  kichThuocThat: string;
}

/** Ô tệp đính kèm có kiểm đuôi, dung lượng trước khi nhận. */
export function TicketFileField({ field, value, onChange, id, disabled, onRemoveSaved }: TicketFileFieldProps) {
  const items = value ?? [];
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const language = useSessionStore((state) => state.language);
  const [rejected, setRejected] = useState<RejectedFile | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const extensions = field.validation.allowedExtensions ?? [];
  const maxMb = field.validation.maxSizeMb;

  /** Nhận một tệp vừa chọn nếu đúng đuôi và dung lượng; sai thì hiện câu báo, không thêm. */
  const accept = (file: File) => {
    const extension = extensionOf(file.name);
    const sizeMb = file.size / BYTES_PER_MB;
    const badExtension = extensions.length > 0 && !extensions.includes(extension);
    const tooLarge = maxMb !== null && sizeMb > maxMb;
    if (badExtension || tooLarge) {
      setRejected({ danhSachDuoi: extensions.join(', '), n: maxMb ?? '', duoiThat: extension || '?', kichThuocThat: formatNumber(sizeMb, language, 1) });
      return;
    }
    setRejected(null);
    onChange?.([...items, { name: file.name, size: file.size, attachmentId: null, file }]);
  };

  const remove = async (item: TicketFileItem) => {
    if (item.attachmentId !== null) {
      setRemovingId(item.attachmentId);
      try {
        await onRemoveSaved(item.attachmentId);
      } finally {
        setRemovingId(null);
      }
    }
    onChange?.(items.filter((candidate) => candidate !== item));
  };

  return (
    <Flex vertical gap={token.marginXS}>
      <Flex align="center" gap={token.marginSM} wrap>
        <Upload
          id={id}
          multiple
          showUploadList={false}
          accept={extensions.map((extension) => `.${extension}`).join(',') || undefined}
          disabled={disabled}
          beforeUpload={(file) => {
            accept(file);
            return false;
          }}
        >
          <Button icon={<UploadOutlined />} disabled={disabled}>
            {t('common:formRenderer.pickFile')}
          </Button>
        </Upload>
        <Typography.Text type="secondary">{t('common:formRenderer.fileHint', { extensions: extensions.join(', '), max: maxMb ?? 0 })}</Typography.Text>
      </Flex>
      {rejected ? (
        <Typography.Text type="danger" role="alert">
          <MessageText code="MSG-84" params={{ ...rejected }} />
        </Typography.Text>
      ) : null}
      {items.map((item) => (
        <Flex key={`${item.attachmentId ?? 'new'}-${item.name}`} align="center" gap={token.marginXS} data-testid="ticket-file">
          <PaperClipOutlined />
          <Typography.Text>{item.name}</Typography.Text>
          <Typography.Text type="secondary">
            ({formatBytes(item.size, language)}){item.attachmentId === null ? ` · ${t('compose.filePending')}` : ''}
          </Typography.Text>
          {disabled ? null : (
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={removingId !== null && removingId === item.attachmentId}
              aria-label={t('compose.fileRemove', { name: item.name })}
              onClick={() => void remove(item)}
            />
          )}
        </Flex>
      ))}
    </Flex>
  );
}
