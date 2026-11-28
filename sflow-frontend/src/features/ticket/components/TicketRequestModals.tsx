/**
 * Popup Thu hồi đơn của người gửi trên trang chi tiết đơn: chỉ khi chưa ai xử lý — lý do tuỳ chọn, đơn giữ mã và sửa gửi lại
 * được. Đã có bước được xử lý thì máy chủ từ chối và popup hiện câu báo.
 */
import { useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';

import { useRecallTicket } from '../api/ticketQueries';
import type { TicketDetail } from '../types/ticket';

/** Độ dài lý do thu hồi tối đa, ký tự. */
const RECALL_REASON_MAX = 500;

/** Props của popup thu hồi. */
interface RecallTicketModalProps {
  /** Đơn; popup mở khi `open`. */
  ticket: TicketDetail;
  /** Đang mở. */
  open: boolean;
  /** Họ tên người đang giữ đơn — điền vào câu giải thích. */
  holderName: string;
  /** Đóng popup. */
  onClose: () => void;
}

/** Popup thu hồi đơn chưa ai xử lý. */
export function RecallTicketModal({ ticket, open, holderName, onClose }: RecallTicketModalProps) {
  const { t } = useTranslation('f_ticket');
  const recall = useRecallTicket();
  const close = () => {
    recall.reset();
    onClose();
  };
  const code = ticket.ticketCode ?? '';
  return (
    <ReasonModal
      open={open}
      title={t('recall.title', { code })}
      description={t('recall.body', { code, holder: holderName })}
      reason="optional"
      reasonMin={0}
      reasonMax={RECALL_REASON_MAX}
      confirmLabel={t('recall.submit')}
      loading={recall.isPending}
      error={recall.error}
      onConfirm={({ reason }) => recall.mutate({ id: ticket.id, version: ticket.version, reason: reason || null }, { onSuccess: close })}
      onCancel={close}
    />
  );
}
