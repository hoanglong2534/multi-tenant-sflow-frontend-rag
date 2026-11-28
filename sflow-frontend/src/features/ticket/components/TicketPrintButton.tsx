/**
 * Nút "In đơn" của trang chi tiết đơn: dựng bản in (thông tin đơn, nội dung các trường, các bước và nhật ký xử lý) nằm sau
 * trang, chụp thành PDF khổ A4 dọc nhiều trang ở trình duyệt rồi gỡ bản in. Lỗi khi sinh tệp hiện một dòng chữ cạnh nút.
 */
import { PrinterOutlined } from '@ant-design/icons';
import { Button, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { displayText } from '@/components/form-renderer/FieldValueView';
import { exportElementToPdfPages } from '@/lib/export/pdf';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import type { TicketDetail, TimelineEntry } from '../types/ticket';

/** Bề rộng bản in, điểm ảnh — vừa khổ A4 dọc ở tỷ lệ đọc được. */
const PRINT_WIDTH_PX = 760;
const PRINT_PADDING_PX = 32;
const CELL_PADDING = '4px 8px';
const BORDER = '1px solid #E2E8F0';

/** Bản in của đơn: chữ đen trên nền trắng, bảng trường và danh sách bước. */
function TicketPrintView({ ticket, entries }: { ticket: TicketDetail; entries: TimelineEntry[] }) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const language = useSessionStore((state) => state.language);
  const valueText = (fieldKey: string) => {
    const field = ticket.fields.find((candidate) => candidate.fieldKey === fieldKey);
    if (!field) return '';
    if (field.fieldType === 'FILE') {
      return ticket.attachments
        .filter((attachment) => attachment.fieldKey === fieldKey)
        .map((attachment) => attachment.fileName)
        .join(', ');
    }
    return displayText(field, ticket.values[fieldKey], { yes: t('common:yes'), no: t('common:no') }, (n) => formatNumber(n, language, 2)) ?? '';
  };
  return (
    <div style={{ width: PRINT_WIDTH_PX, padding: PRINT_PADDING_PX, background: '#FFFFFF', color: '#0F172A', fontFamily: 'Inter, sans-serif', fontSize: 13 }}>
      <h2 style={{ margin: 0 }}>{ticket.ticketCode ?? ''}</h2>
      <p style={{ margin: '4px 0 16px' }}>
        {ticket.form.formName} v{ticket.form.version} · {ticket.creator.fullName}
        {ticket.submittedAt ? ` · ${formatDateTime(ticket.submittedAt)}` : ''} · {t(`status.${ticket.status}`)}
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
        <tbody>
          {ticket.fields.map((field) => (
            <tr key={field.fieldKey}>
              <td style={{ border: BORDER, padding: CELL_PADDING, width: '35%', fontWeight: 600 }}>{field.fieldLabel}</td>
              <td style={{ border: BORDER, padding: CELL_PADDING, whiteSpace: 'pre-wrap' }}>{valueText(field.fieldKey)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 style={{ margin: '0 0 8px' }}>{t('detail.tabs.timeline')}</h3>
      {ticket.steps.map((step) => (
        <div key={step.id} style={{ marginBottom: 8 }}>
          <strong>{t('timeline.stepTitle', { k: step.stepNo, n: ticket.steps.length, name: step.stepName })}</strong> — {t(`stepStatus.${step.status}`)}
          {step.assignee ? ` · ${step.assignee.fullName}` : ''}
          {entries
            .filter((entry) => entry.ticketStepId === step.id && entry.action !== 'AUTO_ASSIGN')
            .map((entry) => (
              <div key={entry.id} style={{ paddingLeft: 16 }}>
                {t(`action.${entry.action}`)} · {entry.actor?.fullName ?? ''} · {formatDateTime(entry.actionDate)}
                {entry.comment ? ` · “${entry.comment}”` : ''}
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}

/** Nút in đơn ra PDF. */
export function TicketPrintButton({ ticket, entries }: { ticket: TicketDetail; entries: TimelineEntry[] }) {
  const { t } = useTranslation('f_ticket');
  const [printing, setPrinting] = useState(false);
  const [failed, setFailed] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // Bản in chỉ có trong trang sau lần dựng kế tiếp — chụp trong effect, khi phần tử đã gắn
  useEffect(() => {
    const element = printRef.current;
    if (!printing || !element) return;
    exportElementToPdfPages(element, `${ticket.ticketCode ?? 'don'}.pdf`, 'portrait')
      .catch(() => setFailed(true))
      .finally(() => setPrinting(false));
  }, [printing, ticket.ticketCode]);

  return (
    <>
      <Button
        icon={<PrinterOutlined />}
        loading={printing}
        onClick={() => {
          setFailed(false);
          setPrinting(true);
        }}
      >
        {t('detail.print')}
      </Button>
      {failed ? <Typography.Text type="danger">{t('detail.printFailed')}</Typography.Text> : null}
      {printing
        ? createPortal(
            // Đặt sau nội dung trang (lớp âm) — chụp khối nằm ngoài khung nhìn ra ảnh trắng
            <div ref={printRef} aria-hidden style={{ position: 'fixed', top: 0, left: 0, zIndex: -1 }}>
              <TicketPrintView ticket={ticket} entries={entries} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
