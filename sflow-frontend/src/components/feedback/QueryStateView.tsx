/**
 * Ba trạng thái dùng chung của mọi màn có dữ liệu: đang tải (khung xương) · lỗi "Không tải được dữ liệu" kèm nút
 * Thử lại và mã tham chiếu · rỗng. Màn hình không tự vẽ lại ba trạng thái này.
 */
import { Button, Flex, Result, Skeleton } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { isAppError } from '@/lib/api/envelope';

import { EmptyState } from './EmptyState';
import { MessageText } from './MessageText';

/** Tham số của khối hiện trạng thái tải dữ liệu. */
interface QueryStateViewProps {
  /** Đang tải lần đầu — hiện khung xương. */
  isLoading: boolean;
  /** Lỗi của lần tải; có thì hiện câu lỗi kèm nút thử lại. */
  error?: unknown;
  /** Tải xong nhưng không có dữ liệu — hiện trạng thái rỗng. */
  isEmpty?: boolean;
  /** Gọi khi bấm *Thử lại*; không truyền thì không có nút. */
  onRetry?: () => void;
  /** Câu trạng thái rỗng riêng của màn; không có thì dùng câu chung. */
  emptyText?: ReactNode;
  /** Nội dung hiện khi đã có dữ liệu. */
  children: ReactNode;
}

/** Vẽ trạng thái đang tải, lỗi hoặc rỗng; dữ liệu có rồi thì vẽ `children`. */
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

/**
 * Chỗ trống toàn trang khi đang kiểm phiên — không hiện menu rỗng rồi mới điền.
 * Không vẽ vòng quay: khởi động lâu hơn 300 ms thì màn chờ khởi động (BootSplash) phủ lên;
 * nhanh hơn thì người dùng chỉ thấy một khoảng trống rất ngắn thay vì một vòng quay nháy lên rồi tắt.
 */
export function FullPageLoading() {
  return <Flex aria-busy="true" style={{ minHeight: '100vh' }} />;
}
