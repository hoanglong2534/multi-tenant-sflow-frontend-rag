/**
 * Ba popup quyết định của người giữ bước trên trang chi tiết đơn: Duyệt / Hoàn tất (tóm tắt đơn, ý kiến tuỳ chọn, cho biết
 * trước bước kế hoặc đơn sẽ hoàn tất), Từ chối (lý do bắt buộc, cảnh báo đơn kết thúc ngay, nút chuyển sang yêu cầu hiệu
 * chỉnh) và Yêu cầu hiệu chỉnh (số lần đã yêu cầu, lần thứ tư cảnh báo đỏ vì đơn sẽ tự bị từ chối). Người khác vừa quyết
 * trước thì popup hiện câu báo và trang nạp lại đơn.
 */
import { Alert, Button, Descriptions, Flex, Form, Input, Modal, theme } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { FieldValueView } from '@/components/form-renderer/FieldValueView';
import { ReasonModal } from '@/components/modal/ReasonModal';
import { usePhoneModalProps } from '@/components/modal/usePhoneModalProps';

import { useApproveStep, useRejectTicket, useRequestRevision } from '../api/ticketQueries';
import type { TicketDetail } from '../types/ticket';
import { refreshOnConflict } from '../utils/conflict';

/** Độ dài ý kiến, lý do, ký tự. */
const REASON_MIN = 5;
const REASON_MAX = 2000;
/** Số trường đầu của đơn đưa vào phần tóm tắt. */
const SUMMARY_FIELD_COUNT = 3;
/** Số lần yêu cầu hiệu chỉnh tối đa. */
const MAX_REVISIONS = 3;

/** Props chung của các popup quyết định. */
interface DecisionModalProps {
  /** Đơn. */
  ticket: TicketDetail;
  /** Đang mở. */
  open: boolean;
  /** Đóng popup. */
  onClose: () => void;
}

/** Bước đang giữ và bước chưa xử lý kế tiếp của đơn. */
function stepsAround(ticket: TicketDetail) {
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const next = ticket.steps.find((step) => step.status === 'WAITING' && current !== null && step.stepNo > current.stepNo) ?? null;
  return { current, next };
}

/** Popup duyệt (bước duyệt) hoặc hoàn tất (bước thực hiện) bước đang giữ. */
export function ApproveStepModal({ ticket, open, onClose }: DecisionModalProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const phoneModalProps = usePhoneModalProps();
  const [form] = Form.useForm<{ comment?: string }>();
  const approve = useApproveStep();
  const { current, next } = stepsAround(ticket);
  const isTask = current?.stepType === 'TASK';
  const summaryFields = ticket.fields.filter((field) => field.fieldType !== 'FILE').slice(0, SUMMARY_FIELD_COUNT);

  // Mở lại popup thì xoá ý kiến cũ
  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const close = () => {
    approve.reset();
    onClose();
  };
  const submit = ({ comment }: { comment?: string }) =>
    approve.mutate({ id: ticket.id, version: ticket.version, comment: comment?.trim() || null }, { onSuccess: close, onError: refreshOnConflict });

  const nextText = next
    ? t('decision.nextStep', { k: next.stepNo, n: ticket.steps.length, name: next.stepName })
    : t('decision.lastStep');

  return (
    <Modal
      {...phoneModalProps}
      open={open}
      title={t(isTask ? 'decision.completeTitle' : 'decision.approveTitle', { code: ticket.ticketCode ?? '' })}
      onCancel={close}
      destroyOnHidden
      maskClosable={!approve.isPending}
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={close} disabled={approve.isPending}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" loading={approve.isPending} onClick={() => form.submit()} data-testid="approve-confirm">
            {t(isTask ? 'decision.completeSubmit' : 'decision.approveSubmit')}
          </Button>
        </Flex>
      }
    >
      <Flex vertical gap={token.margin}>
        <Descriptions size="small" column={1} bordered data-testid="approve-summary">
          <Descriptions.Item label={t('decision.creator')}>{ticket.creator.fullName}</Descriptions.Item>
          {summaryFields.map((field) => (
            <Descriptions.Item key={field.fieldKey} label={field.fieldLabel}>
              <FieldValueView field={field} value={ticket.values[field.fieldKey]} />
            </Descriptions.Item>
          ))}
        </Descriptions>
        <Alert type="info" showIcon message={nextText} data-testid="approve-next" />
        <FormErrorAlert error={approve.error} />
        <Form form={form} layout="vertical" onFinish={submit}>
          <Form.Item name="comment" label={t('decision.comment')} rules={[{ max: REASON_MAX, message: t('decision.commentMax', { max: REASON_MAX }) }]}>
            <Input.TextArea rows={3} maxLength={REASON_MAX} showCount />
          </Form.Item>
        </Form>
      </Flex>
    </Modal>
  );
}

/** Props của popup từ chối. */
interface RejectModalProps extends DecisionModalProps {
  /** Chuyển sang popup yêu cầu hiệu chỉnh; `null` khi không được yêu cầu hiệu chỉnh. */
  onSwitchToRevision: (() => void) | null;
}

/** Popup từ chối đơn — đơn kết thúc ngay. */
export function RejectTicketModal({ ticket, open, onClose, onSwitchToRevision }: RejectModalProps) {
  const { t } = useTranslation('f_ticket');
  const reject = useRejectTicket();
  const close = () => {
    reject.reset();
    onClose();
  };
  return (
    <ReasonModal
      open={open}
      danger
      title={t('decision.rejectTitle', { code: ticket.ticketCode ?? '' })}
      description={t('decision.rejectWarning')}
      reason="required"
      reasonLabel={t('decision.rejectReason')}
      reasonMin={REASON_MIN}
      reasonMax={REASON_MAX}
      confirmLabel={t('decision.rejectSubmit')}
      loading={reject.isPending}
      error={reject.error}
      extra={
        onSwitchToRevision ? (
          <Button
            onClick={() => {
              reject.reset();
              onSwitchToRevision();
            }}
          >
            {t('decision.switchToRevision')}
          </Button>
        ) : null
      }
      onConfirm={({ reason }) => reject.mutate({ id: ticket.id, version: ticket.version, reason }, { onSuccess: close, onError: refreshOnConflict })}
      onCancel={close}
    />
  );
}

/** Popup yêu cầu người gửi hiệu chỉnh; lần thứ tư đơn tự chuyển bị từ chối. */
export function RevisionRequestModal({ ticket, open, onClose }: DecisionModalProps) {
  const { t } = useTranslation('f_ticket');
  const revise = useRequestRevision();
  const isOverLimit = ticket.revisionCount >= MAX_REVISIONS;
  const close = () => {
    revise.reset();
    onClose();
  };
  const description = isOverLimit ? (
    <span data-testid="revision-over-limit">{t('decision.revisionOverLimit')}</span>
  ) : (
    <Flex vertical gap={4}>
      <span data-testid="revision-count">{t('decision.revisionCount', { n: ticket.revisionCount, max: MAX_REVISIONS })}</span>
      <span>{t('decision.revisionHint')}</span>
    </Flex>
  );
  return (
    <ReasonModal
      open={open}
      danger={isOverLimit}
      title={t('decision.revisionTitle', { code: ticket.ticketCode ?? '' })}
      description={description}
      reason="required"
      reasonLabel={t('decision.revisionReason')}
      reasonMin={REASON_MIN}
      reasonMax={REASON_MAX}
      confirmLabel={t(isOverLimit ? 'decision.revisionSubmitReject' : 'decision.revisionSubmit')}
      loading={revise.isPending}
      error={revise.error}
      onConfirm={({ reason }) => revise.mutate({ id: ticket.id, version: ticket.version, reason }, { onSuccess: close, onError: refreshOnConflict })}
      onCancel={close}
    />
  );
}
