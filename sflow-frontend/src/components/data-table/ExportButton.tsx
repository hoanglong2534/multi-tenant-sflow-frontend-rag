/**
 * Nút "Xuất tệp" dùng chung: gọi điểm cuối xuất đúng bộ lọc đang áp, trình duyệt lưu tệp về.
 * Lỗi (vượt trần số dòng, mất quyền…) đi qua bộ xử lý chung như mọi thao tác ghi — không tự viết try/catch.
 */
import { DownloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';

import { saveFile, type DownloadedFile } from '@/lib/api/download';
import { useAppMutation } from '@/lib/query/useAppMutation';

/** Props của `ExportButton`. */
interface ExportButtonProps {
  /** Gọi điểm cuối xuất tệp và trả tệp đã tải về. */
  onExport: () => Promise<DownloadedFile>;
  /** Khoá nút, ví dụ khi bộ lọc đang sai. */
  disabled?: boolean;
  /** Chữ trên nút; không truyền thì "Xuất tệp". */
  label?: string;
}

/** Nút xuất tệp: bấm thì tải tệp đúng bộ lọc rồi lưu xuống máy; đang tải thì hiện vòng quay. */
export function ExportButton({ onExport, disabled, label }: ExportButtonProps) {
  const { t } = useTranslation('common');
  const exportFile = useAppMutation({
    mutationFn: onExport,
    onSuccess: (file) => saveFile(file),
  });
  return (
    <Button icon={<DownloadOutlined />} loading={exportFile.isPending} disabled={disabled} onClick={() => exportFile.mutate()}>
      {label ?? t('action.export')}
    </Button>
  );
}
