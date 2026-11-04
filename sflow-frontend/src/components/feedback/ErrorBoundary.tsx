/**
 * Ranh giới lỗi: lỗi kết xuất của MỘT màn không làm trắng cả khung. Bọc từng tuyến; đổi tuyến thì tự xoá lỗi.
 * Chỉ hiện câu "Không tải được dữ liệu" — không bao giờ hiện vết lỗi, tên thành phần.
 */
import { Button, Result } from 'antd';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { isChunkLoadError } from '@/utils/route/chunkLoadError';

import { MessageText } from './MessageText';

/** Màn báo lỗi hiện thay vùng bị hỏng, có nút thử lại. */
function Fallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('common');
  return (
    <Result
      status="error"
      title={<MessageText code="MSG-50" />}
      extra={<Button onClick={onRetry}>{t('action.retry')}</Button>}
    />
  );
}

/** Bắt lỗi kết xuất của các thành phần con và hiện câu báo chung thay vì trang trắng. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; chunkError: boolean }> {
  state = { failed: false, chunkError: false };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, chunkError: isChunkLoadError(error) };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Cố ý không ghi ra console (không lộ chi tiết kỹ thuật; luật no-console). Lỗi phía máy chủ đã có mã tham chiếu trong nhật ký kỹ thuật.
  }

  render() {
    // Lỗi tải mã của trang: React giữ mãi lỗi đó nên vẽ lại không ăn thua — Thử lại thì tải lại cả trang
    const retry = this.state.chunkError ? () => window.location.reload() : () => this.setState({ failed: false, chunkError: false });
    if (this.state.failed) return <Fallback onRetry={retry} />;
    return this.props.children;
  }
}
