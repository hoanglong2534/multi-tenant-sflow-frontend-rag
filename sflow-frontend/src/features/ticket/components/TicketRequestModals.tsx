/**
 * Hai popup của người gửi trên trang chi tiết đơn: Thu hồi đơn (khi chưa ai xử lý — lý do tuỳ chọn, đơn giữ mã và sửa gửi
 * lại được) và Đề nghị huỷ đơn (khi đã có bước được xử lý — lý do bắt buộc, người đang giữ đơn quyết định). Máy chủ báo đơn
 * đã đổi tình trạng thì popup hiện câu báo kèm nút chuyển sang popup kia.
 */
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';
import { usePermission } from '@/hooks/usePermission';
import { isAppError } from '@/lib/api/envelope';

import { useRecallTicket, useRequestCancel } from '../api/ticketQueries';
import type { TicketDetail } from '../types/ticket';

/** Độ dài lý do thu hồi tối đa, ký tự. */
const RECALL_REASON_MAX = 500;
/** Độ dài lý do đề nghị huỷ, ký tự. */
const CANCEL_REASON_MIN = 5;
const CANCEL_REASON_MAX = 2000;

/** Props chung của hai popup. */
interface RequestModalProps {
  /** Đơn; popup mở khi `open`. */
  ticket: TicketDetail;
  /** Đang mở. */
  open: boolean;
  /** Họ tên người đang giữ đơn — điền vào câu giải thích. */
  holderName: string;
  /** Đóng popup. */
  onClose: () => void;
  /** Chuyển sang popup kia (thu hồi ↔ đề nghị huỷ). */
  onSwitch: () => void;
}

/** `true` khi lỗi của máy chủ có đúng mã này. */
function hasCode(error: unknown, code: string): boolean {
  return isAppError(error) && error.code === code;
}

/** Popup thu hồi đơn chưa ai xử lý. */
export function RecallTicketModal({ ticket, open, holderName, onClose, onSwitch }: RequestModalProps) {
  const { t } = useTranslation('f_ticket');
  const canCancel = usePermission('TICKET_CANCEL');
  const recall = useRecallTicket();
  const close = () => {
    recall.reset();
    onClose();
  };
  const code = ticket.ticketCode ?? '';
  const canSwitch = hasCode(recall.error, 'MSG-101') && canCancel;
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
      extra={
        canSwitch ? (
          <Button
            onClick={() => {
              recall.reset();
              onSwitch();
            }}
          >
            {t('recall.openCancel')}
          </Button>
        ) : null
      }
      onConfirm={({ reason }) => recall.mutate({ id: ticket.id, version: ticket.version, reason: reason || null }, { onSuccess: close })}
      onCancel={close}
    />
  );
}

/** Props riêng của popup đề nghị huỷ. */
interface CancelRequestModalProps extends RequestModalProps {
  /** Số bước đã xử lý xong — điền vào câu giải thích. */
  processedSteps: number;
}

/** Popup gửi đề nghị huỷ đơn đã có bước được xử lý. */
export function CancelRequestModal({ ticket, open, holderName, processedSteps, onClose, onSwitch }: CancelRequestModalProps) {
  const { t } = useTranslation('f_ticket');
  const requestCancel = useRequestCancel();
  const close = () => {
    requestCancel.reset();
    onClose();
  };
  const code = ticket.ticketCode ?? '';
  const canSwitch = hasCode(requestCancel.error, 'MSG-114');
  return (
    <ReasonModal
      open={open}
      title={t('cancelRequest.title', { code })}
      description={t('cancelRequest.body', { n: processedSteps, holder: holderName })}
      reason="required"
      reasonLabel={t('cancelRequest.reason')}
      reasonMin={CANCEL_REASON_MIN}
      reasonMax={CANCEL_REASON_MAX}
      confirmLabel={t('cancelRequest.submit')}
      loading={requestCancel.isPending}
      error={requestCancel.error}
      extra={
        canSwitch ? (
          <Button
            onClick={() => {
              requestCancel.reset();
              onSwitch();
            }}
          >
            {t('cancelRequest.openRecall')}
          </Button>
        ) : null
      }
      onConfirm={({ reason }) => requestCancel.mutate({ id: ticket.id, reason }, { onSuccess: close })}
      onCancel={close}
    />
  );
}
