/**
 * Hai popup của trang Đề nghị chờ tôi quyết định: Chấp thuận (xin chuyển việc — chọn người nhận thực tế trong đơn vị mình
 * phụ trách, điền sẵn người được đề xuất; huỷ đơn — cảnh báo đơn kết thúc ngay, các bước còn lại không chạy) và Từ chối
 * (lý do bắt buộc). Đề nghị vừa được người khác quyết thì popup hiện câu báo và danh sách nạp lại.
 */
import { Alert, Button, Flex, Form, Input, Modal, theme } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { ReasonModal } from '@/components/modal/ReasonModal';
import { usePhoneModalProps } from '@/components/modal/usePhoneModalProps';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import { useApproveCancel, useApproveTransfer, useRejectCancel, useRejectTransfer } from '../api/requestQueries';
import { useCandidates } from '../api/ticketQueries';
import type { CancelRequestRow, TransferRequestRow } from '../types/request';
import { refreshOnConflict } from '../utils/conflict';

import { PersonSelect } from './PersonSelect';

/** Độ dài lý do từ chối, ký tự. */
const REASON_MIN = 5;
const REASON_MAX = 2000;
/** Độ dài tối đa ghi chú khi chấp thuận, ký tự. */
const NOTE_MAX = 500;
const SEARCH_DEBOUNCE_MS = 300;

/** Đề nghị đang được quyết: loại và dòng. */
export type RequestTarget = { kind: 'transfer'; row: TransferRequestRow } | { kind: 'cancel'; row: CancelRequestRow };

/** Props chung của hai popup. */
interface RequestModalProps {
  /** Đề nghị đang quyết; `null` = popup đóng. */
  target: RequestTarget | null;
  /** Đóng popup. */
  onClose: () => void;
}

/** Props của `ReceiverField`. */
interface ReceiverFieldProps {
  /** Đơn của đề nghị. */
  ticketId: number;
  /** Người được đề xuất — điền sẵn; `null` khi người đề nghị để người quyết tự chọn. */
  initial: TransferRequestRow['proposedUser'];
  /** Khoá người đang chọn — `Form.Item` truyền vào. */
  value?: number | null;
  /** Đổi người chọn — `Form.Item` truyền vào. */
  onChange?: (value: number | null) => void;
  /** Mã ô — `Form.Item` truyền vào. */
  id?: string;
}

/** Ô chọn người nhận thực tế khi chấp thuận chuyển việc — người trong đơn vị mình phụ trách. */
function ReceiverField({ ticketId, initial, value, onChange, id }: ReceiverFieldProps) {
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, SEARCH_DEBOUNCE_MS);
  const candidates = useCandidates('reassign', ticketId, 'ANY', debouncedQ, true);
  return <PersonSelect id={id} value={value} onChange={onChange} people={candidates.data ?? []} loading={candidates.isFetching} onSearch={setQ} showLoad initialPerson={initial} />;
}

/** Popup chấp thuận đề nghị (chuyển việc hoặc huỷ đơn). */
export function ApproveRequestModal({ target, onClose }: RequestModalProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const phoneModalProps = usePhoneModalProps();
  const [form] = Form.useForm<{ toUserId?: number | null; note?: string }>();
  const applyFieldErrors = useServerFieldErrors(form);
  const approveTransfer = useApproveTransfer();
  const approveCancel = useApproveCancel();
  const mutation = target?.kind === 'cancel' ? approveCancel : approveTransfer;

  useEffect(() => {
    if (target) form.setFieldsValue({ toUserId: target.kind === 'transfer' ? (target.row.proposedUser?.id ?? null) : null, note: '' });
  }, [target, form]);

  const close = () => {
    approveTransfer.reset();
    approveCancel.reset();
    onClose();
  };
  const onError = (error: unknown) => {
    applyFieldErrors(error);
    refreshOnConflict(error);
  };
  const submit = ({ toUserId, note }: { toUserId?: number | null; note?: string }) => {
    if (!target) return;
    const cleanNote = note?.trim() || null;
    if (target.kind === 'cancel') approveCancel.mutate({ id: target.row.id, note: cleanNote }, { onSuccess: close, onError });
    else approveTransfer.mutate({ id: target.row.id, toUserId: toUserId ?? 0, note: cleanNote }, { onSuccess: close, onError });
  };

  const code = target?.row.ticket.ticketCode ?? '';
  return (
    <Modal
      {...phoneModalProps}
      open={target !== null}
      title={t(target?.kind === 'cancel' ? 'requests.approveCancelTitle' : 'requests.approveTransferTitle', { code })}
      onCancel={close}
      destroyOnHidden
      maskClosable={!mutation.isPending}
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={close} disabled={mutation.isPending}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" danger={target?.kind === 'cancel'} loading={mutation.isPending} onClick={() => form.submit()} data-testid="request-approve-confirm">
            {t('requests.approve')}
          </Button>
        </Flex>
      }
    >
      <Flex vertical gap={token.margin}>
        {target?.kind === 'cancel' ? <Alert type="error" showIcon message={t('requests.approveCancelWarning', { code, n: target.row.remainingSteps })} /> : null}
        <FormErrorAlert error={mutation.error} />
        <Form form={form} layout="vertical" onFinish={submit} requiredMark>
          {target?.kind === 'transfer' ? (
            <Form.Item name="toUserId" label={t('requests.receiver')} rules={[{ required: true, message: t('assign.receiverRequired') }]} extra={t('assign.reassignRule')}>
              <ReceiverField ticketId={target.row.ticket.id} initial={target.row.proposedUser} />
            </Form.Item>
          ) : null}
          <Form.Item name="note" label={t('requests.note')} rules={[{ max: NOTE_MAX, message: t('decision.commentMax', { max: NOTE_MAX }) }]}>
            <Input.TextArea rows={2} maxLength={NOTE_MAX} showCount />
          </Form.Item>
        </Form>
      </Flex>
    </Modal>
  );
}

/** Popup từ chối đề nghị kèm lý do — việc vẫn thuộc người cũ, hoặc đơn chạy tiếp. */
export function RejectRequestModal({ target, onClose }: RequestModalProps) {
  const { t } = useTranslation('f_ticket');
  const rejectTransfer = useRejectTransfer();
  const rejectCancel = useRejectCancel();
  const mutation = target?.kind === 'cancel' ? rejectCancel : rejectTransfer;
  const close = () => {
    rejectTransfer.reset();
    rejectCancel.reset();
    onClose();
  };
  return (
    <ReasonModal
      open={target !== null}
      title={t('requests.rejectTitle', { code: target?.row.ticket.ticketCode ?? '' })}
      description={t(target?.kind === 'cancel' ? 'requests.rejectCancelNote' : 'requests.rejectTransferNote')}
      reason="required"
      reasonMin={REASON_MIN}
      reasonMax={REASON_MAX}
      confirmLabel={t('requests.reject')}
      loading={mutation.isPending}
      error={mutation.error}
      onConfirm={({ reason }) => {
        if (!target) return;
        const options = { onSuccess: close, onError: refreshOnConflict };
        if (target.kind === 'cancel') rejectCancel.mutate({ id: target.row.id, reason }, options);
        else rejectTransfer.mutate({ id: target.row.id, reason }, options);
      }}
      onCancel={close}
    />
  );
}
