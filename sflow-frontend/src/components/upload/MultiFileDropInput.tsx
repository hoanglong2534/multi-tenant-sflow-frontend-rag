/**
 * Vùng kéo thả nhận NHIỀU tệp một lần (kéo thả hoặc bấm chọn) — chỉ trao tệp cho trang, không tự tải lên và không tự vẽ
 * danh sách tệp: trang tự kiểm từng tệp, hiện dòng tệp và quyết khi nào gửi. Dùng ở trang tải tài liệu tri thức.
 */
import { InboxOutlined } from '@ant-design/icons';
import { Typography, Upload } from 'antd';
import type { RcFile } from 'antd/es/upload';
import type { ReactNode } from 'react';

/** Props của `MultiFileDropInput`. */
interface MultiFileDropInputProps {
  /** Nhận các tệp vừa chọn hoặc vừa thả, theo đúng thứ tự người dùng chọn. */
  onAdd: (files: File[]) => void;
  /** Đuôi tệp gợi ý cho hộp chọn tệp, chữ thường, kèm dấu chấm — ví dụ `['.pdf', '.txt']`. Trang vẫn tự kiểm loại thật. */
  extensions: readonly string[];
  /** Dòng chữ chính trong vùng thả. */
  title: ReactNode;
  /** Dòng gợi ý phụ, ví dụ loại tệp và giới hạn dung lượng. */
  hint?: ReactNode;
  /** Khoá vùng thả. */
  disabled?: boolean;
  /** `id` cho nhãn của biểu mẫu. */
  id?: string;
}

/** Vùng kéo thả nhiều tệp. */
export function MultiFileDropInput({ onAdd, extensions, title, hint, disabled, id }: MultiFileDropInputProps) {
  /** antd gọi hàm này cho TỪNG tệp, kèm cả danh sách của lượt — chỉ trao danh sách một lần, ở tệp đầu tiên. */
  const handleBeforeUpload = (file: RcFile, batch: RcFile[]) => {
    if (file === batch[0]) onAdd(batch);
    // Trả `false` để antd KHÔNG tự tải lên
    return false;
  };

  return (
    <Upload.Dragger
      id={id}
      accept={extensions.join(',')}
      multiple
      disabled={disabled}
      showUploadList={false}
      fileList={[]}
      beforeUpload={handleBeforeUpload}
    >
      <p className="ant-upload-drag-icon">
        <InboxOutlined />
      </p>
      <Typography.Paragraph style={{ marginBottom: 4 }}>{title}</Typography.Paragraph>
      {hint ? <Typography.Text type="secondary">{hint}</Typography.Text> : null}
    </Upload.Dragger>
  );
}
