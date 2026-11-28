/**
 * Hộp báo lỗi ở đầu hoặc cuối biểu mẫu cho lỗi KHÔNG gắn được vào ô nào (ví dụ "đã đạt giới hạn", "sẽ tạo vòng lặp").
 * Lỗi có danh sách ô thì đã hiện dưới từng ô qua `useServerFieldErrors`, hộp này không hiện lặp lại.
 */
import { Alert, theme } from 'antd';

import { MessageText } from '@/components/feedback/MessageText';
import { isAppError } from '@/lib/api/envelope';

/** Props của `FormErrorAlert`. */
interface FormErrorAlertProps {
  /** Lỗi gần nhất của thao tác ghi; `null` hoặc `undefined` = không hiện gì. */
  error: unknown;
}

/** Hiện câu báo lỗi của máy chủ trong một hộp đỏ, kèm mã tham chiếu nếu có. */
export function FormErrorAlert({ error }: FormErrorAlertProps) {
  const { token } = theme.useToken();
  const isFieldError = isAppError(error) && error.fields.length > 0;
  if (!isAppError(error) || isFieldError) return null;
  const code = error.code ?? 'MSG-59';
  return (
    <Alert
      type="error"
      showIcon
      role="alert"
      style={{ marginBottom: token.margin }}
      message={<MessageText code={code} params={error.params} serverMessage={error.serverMessage} reference={error.reference} />}
    />
  );
}
