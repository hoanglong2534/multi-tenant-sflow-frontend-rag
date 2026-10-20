/**
 * Ranh giới lỗi: lỗi kết xuất của MỘT màn không làm trắng cả khung. Bọc từng tuyến; đổi tuyến thì tự xoá lỗi.
 * Chỉ hiện câu "Không tải được dữ liệu" — không bao giờ hiện vết lỗi, tên thành phần.
 */
import { Button, Result } from 'antd';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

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
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Cố ý không ghi ra console (không lộ chi tiết kỹ thuật; luật no-console). Lỗi phía máy chủ đã có mã tham chiếu trong nhật ký kỹ thuật.
  }

  render() {
    if (this.state.failed) return <Fallback onRetry={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
