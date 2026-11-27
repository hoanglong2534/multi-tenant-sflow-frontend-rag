/**
 * Hai khối của trang hiệu chỉnh đơn: dải nêu yêu cầu hiệu chỉnh (ai yêu cầu, lý do, lần thứ mấy) và khung xem trước
 * đường đi của đơn sau khi sửa.
 */
import { Alert, Flex, Typography, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { FieldValue } from '@/types/form';
import { formatDateTime } from '@/utils/format/dateTime';

import { usePathPreview } from '../api/ticketQueries';
import type { TicketDetail, TimelineEntry } from '../types/ticket';
import { toTicketValues } from '../utils/ticketForm';

/** Số lần yêu cầu hiệu chỉnh tối đa. */
const MAX_REVISIONS = 3;

/** Chờ bấy nhiêu mili giây sau lần sửa cuối mới tính lại đường đi. */
const PREVIEW_DEBOUNCE_MS = 400;

/** Dải yêu cầu hiệu chỉnh gần nhất: lần N/3, người yêu cầu, bước, lúc, nội dung đầy đủ; lần thứ ba thì thêm cảnh báo. */
export function RevisionBanner({
  ticket,
  request,
}: {
  ticket: TicketDetail;
  request: TimelineEntry | undefined;
}) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const n = ticket.revisionCount;
  return (
    <Flex vertical gap={token.marginSM}>
      <Alert
        type="warning"
        showIcon
        data-testid="revision-banner"
        message={t('revise.bannerTitle', { n, max: MAX_REVISIONS, left: Math.max(0, MAX_REVISIONS - n) })}
        description={
          request ? (
            <Flex vertical gap={token.marginXXS}>
              <Typography.Text type="secondary">
                {t('revise.requestedBy', {
                  name: request.actor?.fullName ?? '',
                  step: request.stepName ?? '',
                  time: formatDateTime(request.actionDate),
                })}
              </Typography.Text>
              <Typography.Text strong data-testid="revision-comment">
                “{request.comment}”
              </Typography.Text>
              {/* Nói trước bấm Gửi lại thì đơn về đâu — người gửi hay lo đơn phải đi lại từ đầu */}
              <Typography.Text data-testid="revision-returns-to">
                {t('revise.returnsTo', { step: request.stepName ?? '', name: request.actor?.fullName ?? '' })}
              </Typography.Text>
            </Flex>
          ) : null
        }
      />
      {n >= MAX_REVISIONS ? (
        <Alert type="error" showIcon message={t('revise.lastChance')} data-testid="revision-last" />
      ) : null}
    </Flex>
  );
}

/** Khối "Đường đi sẽ thay đổi": bước sẽ thêm, bước sẽ bỏ theo dữ liệu đang sửa, và các bước đã xử lý giữ nguyên kết quả. */
export function RevisionPathBox({
  ticket,
  values,
}: {
  ticket: TicketDetail;
  values: Record<string, FieldValue>;
}) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const debounced = useDebouncedValue(toTicketValues(ticket.fields, values), PREVIEW_DEBOUNCE_MS);
  const preview = usePathPreview({ formId: ticket.form.id, values: debounced, ticketId: ticket.id });
  const kept = ticket.steps.filter((step) => step.status === 'DONE' || step.status === 'FORWARDED');
  const added = preview.data?.steps.filter((step) => step.change === 'ADDED') ?? [];
  const removed = preview.data?.steps.filter((step) => step.change === 'REMOVED') ?? [];
  const isChanging = added.length > 0 || removed.length > 0;
  return (
    <Flex vertical gap={token.marginSM}>
      {isChanging ? (
        <Alert
          type="warning"
          showIcon
          data-testid="path-change"
          message={t('revise.pathChanges')}
          description={
            <Flex vertical gap={2}>
              {added.map((step) => (
                <span key={`add-${step.stepOrder}`} data-testid="path-added">
                  {t('revise.pathAdded', { name: step.stepName })}
                </span>
              ))}
              {removed.map((step) => (
                <span key={`remove-${step.stepOrder}`} data-testid="path-removed">
                  {t('revise.pathRemoved', { name: step.stepName })}
                </span>
              ))}
              {preview.data?.exceedsLimit ? (
                <span>{t('compose.pathLimit', { n: preview.data.stepCount })}</span>
              ) : null}
            </Flex>
          }
        />
      ) : null}
      {kept.length > 0 ? (
        <Alert
          type="info"
          showIcon
          data-testid="kept-steps"
          message={t('revise.keptTitle')}
          description={
            <Flex vertical gap={2}>
              {kept.map((step) => (
                <span key={step.id}>
                  {t('revise.keptStep', {
                    k: step.stepNo,
                    name: step.stepName,
                    status: t(`stepStatus.${step.status}`),
                  })}
                </span>
              ))}
            </Flex>
          }
        />
      ) : null}
    </Flex>
  );
}
