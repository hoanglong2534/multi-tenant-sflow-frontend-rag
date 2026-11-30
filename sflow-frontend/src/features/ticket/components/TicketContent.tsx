/**
 * Hai tab nội dung của trang chi tiết đơn: "Nội dung đơn" — các trường dựng theo đúng phiên bản mẫu đơn của đơn, chỉ đọc,
 * ô đã đổi so với vòng nộp trước có dấu "Đã đổi" (rê chuột xem giá trị cũ); và "Tệp đính kèm" — bảng tệp, nhấp tên để tải.
 */
import { Button, Descriptions, Table, Tag, Tooltip, Typography, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/feedback/EmptyState';
import { displayText, FieldValueView } from '@/components/form-renderer/FieldValueView';
import { saveFile } from '@/lib/api/download';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatBytes, formatNumber } from '@/utils/format/number';

import { useDownloadAttachment } from '../api/ticketQueries';
import type { FormFieldDefinition } from '@/types/form';

import type { TicketAttachment, TicketDetail, TicketValue, TicketValues } from '../types/ticket';
import { isValueChanged } from '../utils/ticketForm';

/** Props của `ChangedMark`. */
interface ChangedMarkProps {
  /** Trường. */
  field: FormFieldDefinition;
  /** Giá trị hiện tại. */
  current: TicketValue | undefined;
  /** Giá trị lần nộp trước; `null` khi không có lần nộp trước. */
  previous: TicketValues | null;
}

/** Dấu "Đã đổi" cạnh ô có giá trị khác lần nộp trước — rê chuột xem giá trị cũ. Không đổi, hoặc trường tệp, thì không hiện gì. */
export function ChangedMark({ field, current, previous }: ChangedMarkProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const language = useSessionStore((state) => state.language);
  if (previous === null || field.fieldType === 'FILE' || !isValueChanged(current, previous[field.fieldKey])) return null;
  const oldText =
    displayText(field, previous[field.fieldKey], { yes: t('common:yes'), no: t('common:no') }, (n) => formatNumber(n, language, 2)) ?? t('common:formRenderer.noValue');
  return (
    <Tooltip title={t('detail.previousValue', { value: oldText })}>
      <Tag color="gold" style={{ marginLeft: token.marginXS }} data-testid="changed-mark">
        {t('detail.changed')}
      </Tag>
    </Tooltip>
  );
}

/** Tab nội dung đơn: các trường chỉ đọc theo đúng phiên bản mẫu đơn. */
export function TicketFieldsView({ ticket }: { ticket: TicketDetail }) {
  // Chỉ đơn đã nộp lại (từ vòng 2) mới có vòng trước để so — máy chủ trả `{}` thay cho `null` với đơn mới nộp một vòng,
  // không chặn ở đây thì mọi ô của mọi đơn đều hiện "Đã đổi"
  const previous = ticket.submissionRound > 1 ? ticket.previousValues : null;
  return (
    <Descriptions bordered column={1} size="small" data-testid="ticket-fields">
      {ticket.fields.map((field) => {
        const fileNames = ticket.attachments.filter((attachment) => attachment.fieldKey === field.fieldKey).map((attachment) => attachment.fileName);
        return (
          <Descriptions.Item key={field.fieldKey} label={field.fieldLabel}>
            <FieldValueView field={field} value={ticket.values[field.fieldKey]} fileNames={fileNames} />
            <ChangedMark field={field} current={ticket.values[field.fieldKey]} previous={previous} />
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
        // Cột phụ ẩn trên điện thoại (hẹp hơn 768 px) — chỉ còn tên tệp và kích thước
        { key: 'field', title: t('attachments.field'), responsive: ['md'], render: (_value, attachment) => fieldLabel(attachment.fieldKey) },
        { key: 'size', title: t('attachments.size'), render: (_value, attachment) => formatBytes(attachment.fileSize, language) },
        { key: 'uploader', title: t('attachments.uploader'), responsive: ['md'], render: (_value, attachment) => attachment.uploadedBy?.fullName ?? '—' },
        { key: 'uploadedAt', title: t('attachments.uploadedAt'), responsive: ['md'], render: (_value, attachment) => <Typography.Text>{formatDateTime(attachment.uploadedAt)}</Typography.Text> },
      ]}
    />
  );
}
