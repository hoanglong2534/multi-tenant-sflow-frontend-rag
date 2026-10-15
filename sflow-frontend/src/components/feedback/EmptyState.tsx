/** Mẫu trạng thái rỗng dùng chung: hình minh hoạ, câu mô tả, nút hành động (nếu có). */
import { Empty } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Khối "chưa có dữ liệu" kèm câu mô tả và nút hành động tuỳ chọn. */
export function EmptyState({ description, action }: { description?: ReactNode; action?: ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description ?? t('feedback.empty')}>
      {action}
    </Empty>
  );
}
