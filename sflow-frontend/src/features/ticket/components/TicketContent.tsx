/**
 * Hai tab nội dung của trang chi tiết đơn: "Nội dung đơn" — các trường dựng theo đúng phiên bản mẫu đơn của đơn, chỉ đọc,
 * ô đã đổi so với vòng nộp trước có dấu "Đã đổi" (rê chuột xem giá trị cũ); và "Tệp đính kèm" — bảng tệp, nhấp tên để tải.
 */
import { Button, Descriptions, Table, Tag, Tooltip, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/feedback/EmptyState';
import { displayText, FieldValueView } from '@/components/form-renderer/FieldValueView';
import { saveFile } from '@/lib/api/download';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatBytes, formatNumber } from '@/utils/format/number';

import { useDownloadAttachment } from '../api/ticketQueries';
import type { TicketAttachment, TicketDetail, TicketValue } from '../types/ticket';

/** `true` khi hai giá trị một trường khác nhau. */
function isChanged(current: TicketValue | undefined, previous: TicketValue | undefined): boolean {
  return JSON.stringify(current ?? null) !== JSON.stringify(previous ?? null);
}

/** Tab nội dung đơn: các trường chỉ đọc theo đúng phiên bản mẫu đơn. */
export function TicketFieldsView({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const language = useSessionStore((state) => state.language);
  const previous = ticket.previousValues;
  return (
    <Descriptions bordered column={1} size="small" data-testid="ticket-fields">
      {ticket.fields.map((field) => {
        const fileNames = ticket.attachments.filter((attachment) => attachment.fieldKey === field.fieldKey).map((attachment) => attachment.fileName);
        const changed = previous !== null && field.fieldType !== 'FILE' && isChanged(ticket.values[field.fieldKey], previous[field.fieldKey]);
        const oldText = changed
          ? (displayText(field, previous?.[field.fieldKey], { yes: t('common:yes'), no: t('common:no') }, (n) => formatNumber(n, language, 2)) ?? t('common:formRenderer.noValue'))
          : '';
        return (
          <Descriptions.Item key={field.fieldKey} label={field.fieldLabel}>
            <FieldValueView field={field} value={ticket.values[field.fieldKey]} fileNames={fileNames} />
            {changed ? (
              <Tooltip title={t('detail.previousValue', { value: oldText })}>
                <Tag color="gold" style={{ marginLeft: 8 }} data-testid="changed-mark">
                  {t('detail.changed')}
                </Tag>
              </Tooltip>
            ) : null}
          </Descriptions.Item>
        );
      })}
    </Descriptions>
  );
}

/** Tab tệp đính kèm: tên (nhấp để tải), thuộc trường, kích thước, người tải, lúc tải. */
export function TicketAttachmentsView({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation('f_ticket');
  const language = useSessionStore((state) => state.language);
  const download = useDownloadAttachment();
  if (ticket.attachments.length === 0) return <EmptyState description={t('attachments.empty')} />;
  const fieldLabel = (fieldKey: string | null) => ticket.fields.find((field) => field.fieldKey === fieldKey)?.fieldLabel ?? '—';
  const fetchFile = (attachment: TicketAttachment) =>
    download.mutate({ id: ticket.id, attachmentId: attachment.id, fileName: attachment.fileName }, { onSuccess: (file) => saveFile(file) });
  return (
    <Table<TicketAttachment>
      rowKey="id"
      size="small"
      pagination={false}
      dataSource={ticket.attachments}
      columns={[
        {
          key: 'name',
          title: t('attachments.name'),
          render: (_value, attachment) => (
            <Button type="link" style={{ paddingInline: 0 }} aria-label={t('attachments.download', { name: attachment.fileName })} onClick={() => fetchFile(attachment)}>
              {attachment.fileName}
            </Button>
          ),
        },
        { key: 'field', title: t('attachments.field'), render: (_value, attachment) => fieldLabel(attachment.fieldKey) },
        { key: 'size', title: t('attachments.size'), render: (_value, attachment) => formatBytes(attachment.fileSize, language) },
        { key: 'uploader', title: t('attachments.uploader'), render: (_value, attachment) => attachment.uploadedBy?.fullName ?? '—' },
        { key: 'uploadedAt', title: t('attachments.uploadedAt'), render: (_value, attachment) => <Typography.Text>{formatDateTime(attachment.uploadedAt)}</Typography.Text> },
      ]}
    />
  );
}
