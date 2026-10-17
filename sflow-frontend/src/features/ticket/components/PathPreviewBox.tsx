/**
 * Khối "Đơn sẽ đi qua" ở cuối trang soạn đơn: hỏi máy chủ các bước đơn sẽ đi qua với dữ liệu đang nhập (không ghi gì) và
 * hiện từng bước kèm người nhận dự kiến; bước không áp dụng hiện mờ. Cập nhật sau khi người dùng ngừng gõ.
 */
import { BranchesOutlined } from '@ant-design/icons';
import { Alert, Flex, Skeleton, Typography, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import { usePathPreview } from '../api/ticketQueries';
import type { TicketValues } from '../types/ticket';

/** Chờ bấy nhiêu mili giây sau lần sửa cuối mới tính lại đường đi. */
const PREVIEW_DEBOUNCE_MS = 400;

/** Props của `PathPreviewBox`. */
interface PathPreviewBoxProps {
  /** Phiên bản mẫu đơn. */
  formId: number;
  /** Giá trị đang nhập. */
  values: TicketValues;
  /** Đơn đang sửa; `null` khi soạn đơn mới. */
  ticketId: number | null;
}

/** Khối xem trước đường đi của đơn. */
export function PathPreviewBox({ formId, values, ticketId }: PathPreviewBoxProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const debouncedValues = useDebouncedValue(values, PREVIEW_DEBOUNCE_MS);
  const preview = usePathPreview({ formId, values: debouncedValues, ticketId });
  // Dịch vụ xem trước lỗi thì ẩn khối — việc soạn và gửi đơn vẫn chạy bình thường
  if (preview.isError) return null;

  const applied = preview.data?.steps.filter((step) => step.applies) ?? [];
  const skipped = preview.data?.steps.filter((step) => !step.applies) ?? [];
  return (
    <section aria-label={t('compose.pathTitle')} data-testid="path-preview" style={{ background: token.colorFillQuaternary, borderRadius: token.borderRadius, padding: token.padding }}>
      <Flex align="center" gap={token.marginXS} style={{ marginBottom: token.marginXS }}>
        <BranchesOutlined />
        <Typography.Text strong>{t('compose.pathTitle')}</Typography.Text>
      </Flex>
      {preview.isLoading ? (
        <Skeleton active paragraph={{ rows: 1 }} title={false} />
      ) : (
        <Flex vertical gap={token.marginXXS}>
          {applied.map((step, index) => (
            <Typography.Text key={step.stepOrder} data-testid="path-step">
              {t('compose.pathStep', { n: index + 1, name: step.stepName })}
              {step.expectedAssignee ? <Typography.Text type="secondary"> — {step.expectedAssignee}</Typography.Text> : null}
            </Typography.Text>
          ))}
          {skipped.map((step) => (
            <Typography.Text key={step.stepOrder} type="secondary" delete data-testid="path-step-skipped">
              {t('compose.pathSkipped', { name: step.stepName })}
            </Typography.Text>
          ))}
          {preview.data?.exceedsLimit ? <Alert type="warning" showIcon message={t('compose.pathLimit', { n: preview.data.stepCount })} /> : null}
        </Flex>
      )}
    </section>
  );
}
