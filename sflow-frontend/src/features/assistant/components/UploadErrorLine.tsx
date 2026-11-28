/**
 * Dòng lỗi đỏ dưới một tệp đang tải hoặc đang thay — dùng chung cho chế độ tải lên và chế độ sửa tài liệu tri thức.
 */
import { MessageText } from '@/components/feedback/MessageText';
import { isAppError } from '@/lib/api/envelope';

/** Câu báo của một lỗi máy chủ trên dòng tệp. */
export function ErrorLine({ error }: { error: unknown }) {
  if (isAppError(error))
    return (
      <MessageText code={error.code ?? 'MSG-59'} params={error.params} serverMessage={error.serverMessage} />
    );
  return <MessageText code="MSG-59" />;
}
