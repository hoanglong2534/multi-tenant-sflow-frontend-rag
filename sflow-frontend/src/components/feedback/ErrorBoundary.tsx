/**
 * Lỗi kết xuất của MỘT màn không làm trắng cả khung (11 §7.1). Bọc từng tuyến; đổi tuyến thì tự xoá lỗi (khoá theo đường dẫn).
 * Chỉ hiện MSG-50 — không bao giờ hiện vết lỗi, tên thành phần (NFR-27).
 */
import { Button, Result } from 'antd';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from './MessageText';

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

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Cố ý không ghi ra console (NFR-27, luật no-console). Lỗi phía máy chủ đã có mã tham chiếu trong nhật ký kỹ thuật.
  }

  render() {
    if (this.state.failed) return <Fallback onRetry={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
