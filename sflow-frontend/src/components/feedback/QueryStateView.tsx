/**
 * Ba trạng thái dùng chung của mọi màn có dữ liệu (02 §13.4 mục f, §15.10): đang tải (khung xương) ·
 * lỗi MSG-50 kèm nút Thử lại và mã tham chiếu · rỗng. Màn hình không tự vẽ lại ba trạng thái này.
 */
import { Button, Flex, Result, Skeleton, Spin } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { isAppError } from '@/lib/api/envelope';

import { EmptyState } from './EmptyState';
import { MessageText } from './MessageText';

interface QueryStateViewProps {
  isLoading: boolean;
  error?: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  /** Câu trạng thái rỗng riêng của màn (02 §15.10); không có thì dùng câu chung */
  emptyText?: ReactNode;
  children: ReactNode;
}

export function QueryStateView({ isLoading, error, isEmpty, onRetry, emptyText, children }: QueryStateViewProps) {
  const { t } = useTranslation('common');
  if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;
  if (error) {
    return (
      <Result
        status="warning"
        title={<MessageText code="MSG-50" reference={isAppError(error) ? error.reference : null} />}
        extra={onRetry ? <Button onClick={onRetry}>{t('action.retry')}</Button> : null}
      />
    );
  }
  if (isEmpty) return <EmptyState description={emptyText} />;
  return <>{children}</>;
}

/** Màn chờ toàn trang khi đang kiểm phiên — không hiện menu rỗng rồi mới điền (02 SCR-08 mục f) */
export function FullPageLoading() {
  return (
    <Flex align="center" justify="center" style={{ minHeight: '100vh' }}>
      <Spin size="large" />
    </Flex>
  );
}
