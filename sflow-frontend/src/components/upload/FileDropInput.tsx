/**
 * Ô chọn MỘT tệp (kéo thả hoặc bấm chọn) — chỉ giữ tệp ở trình duyệt, không tự tải lên: trang quyết khi nào gửi.
 * Kiểm đuôi và dung lượng ngay khi chọn để báo lỗi sớm, rồi hiện tên + kích thước tệp đã chọn.
 * Dùng ở trang Sao lưu và phục hồi (tệp bản sao); sau này logo doanh nghiệp, tệp nhân viên, tài liệu tri thức.
 */
import { InboxOutlined } from '@ant-design/icons';
import { Typography, Upload, type UploadFile } from 'antd';
import type { ReactNode } from 'react';

import { currentLanguage } from '@/lib/i18n/i18n';
import { formatBytes } from '@/utils/format/number';

/** Lý do tệp bị loại ngay ở trình duyệt. */
export type FileRejectReason = 'type' | 'size';

/** Props của `FileDropInput`. */
interface FileDropInputProps {
  /** Tệp đang chọn; `undefined` khi chưa chọn. */
  value: File | undefined;
  /** Chọn tệp hợp lệ hoặc bỏ chọn (`undefined`). */
  onChange: (file: File | undefined) => void;
  /** Tệp sai đuôi hoặc quá dung lượng — trang tự báo lỗi. */
  onReject: (reason: FileRejectReason, file: File) => void;
  /** Đuôi tệp được nhận, chữ thường, kèm dấu chấm — ví dụ `['.sql', '.zip']`. */
  extensions: readonly string[];
  /** Dung lượng tối đa, byte. */
  maxBytes: number;
  /** Dòng chữ chính trong vùng thả, ví dụ "Kéo tệp vào đây hoặc bấm để chọn". */
  title: ReactNode;
  /** Dòng gợi ý phụ, ví dụ đuôi và dung lượng cho phép. */
  hint?: ReactNode;
  /** Khoá ô. */
  disabled?: boolean;
  /** `id` cho nhãn của biểu mẫu. */
  id?: string;
}

/** `true` khi tên tệp kết thúc bằng một trong các đuôi cho phép (không phân biệt hoa thường). */
function hasAllowedExtension(fileName: string, extensions: readonly string[]): boolean {
  const lower = fileName.toLowerCase();
  return extensions.some((extension) => lower.endsWith(extension));
}

/** Ô kéo thả một tệp, kiểm đuôi và dung lượng ở trình duyệt. */
export function FileDropInput(props: FileDropInputProps) {
  const { value, onChange, onReject, extensions, maxBytes, title, hint, disabled, id } = props;
  const fileList: UploadFile[] = value
    ? [{ uid: 'selected', name: `${value.name} · ${formatBytes(value.size, currentLanguage())}`, status: 'done' }]
    : [];

  return (
    <Upload.Dragger
      id={id}
      accept={extensions.join(',')}
      multiple={false}
      maxCount={1}
      disabled={disabled}
      fileList={fileList}
      showUploadList={{ showRemoveIcon: !disabled }}
      // Trả `false` để antd KHÔNG tự tải lên — trang tự gửi khi người dùng bấm nút
      beforeUpload={(file) => {
        if (!hasAllowedExtension(file.name, extensions)) {
          onReject('type', file);
        } else if (file.size > maxBytes) {
          onReject('size', file);
        } else {
          onChange(file);
        }
        return false;
      }}
      onRemove={() => {
        onChange(undefined);
        return true;
      }}
    >
      <p className="ant-upload-drag-icon">
        <InboxOutlined />
      </p>
      <Typography.Paragraph style={{ marginBottom: 0 }}>{title}</Typography.Paragraph>
      {hint ? <Typography.Text type="secondary">{hint}</Typography.Text> : null}
    </Upload.Dragger>
  );
}
