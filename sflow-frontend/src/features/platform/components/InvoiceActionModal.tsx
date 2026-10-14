/**
 * Hai thao tác hệ trọng trên một hoá đơn, dùng chung cho SCR-17 và SCR-18 (02 SCR-17 mục e, SCR-18 mục e):
 * - *Huỷ hoá đơn* — lý do bắt buộc; kỳ hợp đồng lập lại được hoá đơn mới (EP-03-29, BR-09).
 * - *Đánh dấu đã thu thủ công* — ghi chú đối soát bắt buộc; đẩy hạn sử dụng của doanh nghiệp (EP-03-30, UC-A05 E4).
 * Trạng thái hoá đơn vừa đổi ở phiên khác → MSG-34 hiện trong popup.
 */
import { Trans, useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatNumber } from '@/utils/format/number';

import { useCancelInvoice, useMarkInvoicePaid } from '../api/billingQueries';

/** Thao tác của popup. */
export type InvoiceAction = 'CANCEL' | 'MARK_PAID';

/** Hoá đơn được thao tác. */
export interface InvoiceActionTarget {
  /** Khoá hoá đơn. */
  id: number;
  /** Số hoá đơn. */
  invoiceNo: string;
  /** Số tiền, VND. */
  amount: number;
  /** Mã giao dịch đang chờ hoặc nghi vấn để máy chủ hỏi lại cổng khi đánh dấu đã thu; `null` khi không có. */
  txnRef?: string | null;
}

/** Props của `InvoiceActionModal`. */
interface InvoiceActionModalProps {
  /** Hoá đơn được thao tác; `null` = đóng popup. */
  target: InvoiceActionTarget | null;
  /** Thao tác cần làm. */
  action: InvoiceAction;
  /** Đóng popup — sau khi xong hoặc khi người dùng huỷ. */
  onClose: () => void;
}

/** Popup huỷ hoá đơn hoặc đánh dấu đã thu. */
export function InvoiceActionModal({ target, action, onClose }: InvoiceActionModalProps) {
  const { t } = useTranslation('a_platform');
  const cancelInvoice = useCancelInvoice();
  const markPaid = useMarkInvoicePaid();
  const mutation = action === 'CANCEL' ? cancelInvoice : markPaid;
  const key = action === 'CANCEL' ? 'cancel' : 'markPaid';

  const close = () => {
    cancelInvoice.reset();
    markPaid.reset();
    onClose();
  };

  const confirm = (text: string) => {
    if (!target) return;
    if (action === 'CANCEL') {
      cancelInvoice.mutate({ id: target.id, reason: text }, { onSuccess: close });
      return;
    }
    const input = { note: text, txnRef: target.txnRef ?? undefined };
    markPaid.mutate({ id: target.id, input }, { onSuccess: close });
  };

  const amount = target ? formatNumber(target.amount, currentLanguage()) : '';
  return (
    <ReasonModal
      open={target !== null}
      title={t(`invoiceAction.${key}.title`)}
      description={
        <Trans
          ns="a_platform"
          i18nKey={`invoiceAction.${key}.body`}
          values={{ soHoaDon: target?.invoiceNo ?? '', soTien: amount }}
          components={{ b: <strong /> }}
        />
      }
      danger={action === 'CANCEL'}
      reason="required"
      reasonLabel={action === 'MARK_PAID' ? t('invoiceAction.markPaid.noteLabel') : undefined}
      confirmLabel={t(`invoiceAction.${key}.confirm`)}
      loading={mutation.isPending}
      error={mutation.error}
      onCancel={close}
      onConfirm={({ reason }) => confirm(reason)}
    />
  );
}
