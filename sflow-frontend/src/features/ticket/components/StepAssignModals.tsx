/**
 * Ba popup đổi người xử lý trên trang chi tiết đơn: Chuyển tiếp hoặc trình cấp trên (người giữ bước chọn người nhận thoả
 * ràng buộc — danh sách gợi ý do máy chủ lọc sẵn, kèm lý do và hạn cho bước mới), Ghi đè người xử lý / Giao việc (trưởng
 * đơn vị chọn người trong đơn vị mình phụ trách, kèm số việc đang tồn) và Xin chuyển việc (người giữ bước đề xuất người
 * cùng đơn vị, trưởng đơn vị quyết). Lỗi của máy chủ hiện trong popup.
 */
import { Alert, Button, Flex, Form, Input, InputNumber, Modal, Radio, Typography, theme } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { usePhoneModalProps } from '@/components/modal/usePhoneModalProps';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import { useCandidates, useForwardStep, useReassignStep, useRequestTransfer, type CandidateKind } from '../api/ticketQueries';
import type { ForwardMode, TicketDetail } from '../types/ticket';
import { refreshOnConflict } from '../utils/conflict';

import { PersonSelect } from './PersonSelect';

/** Độ dài lý do, ký tự. */
const REASON_MIN = 5;
const REASON_MAX = 2000;
/** Giới hạn hạn xử lý của bước mới, giờ. */
const SLA_MIN_HOURS = 1;
const SLA_MAX_HOURS = 8760;
/** Chờ bấy nhiêu mili giây sau lần gõ cuối mới tìm người. */
const SEARCH_DEBOUNCE_MS = 300;
const SLA_INPUT_WIDTH = 160;

/** Props chung của ba popup. */
interface AssignModalProps {
  /** Đơn. */
  ticket: TicketDetail;
  /** Đang mở. */
  open: boolean;
  /** Đóng popup. */
  onClose: () => void;
}

/** Props của `CandidateField`. */
interface CandidateFieldProps {
  /** Loại danh sách gợi ý: chuyển tiếp · ghi đè · đề xuất nhận. */
  kind: CandidateKind;
  /** Đơn. */
  ticketId: number;
  /** Kiểu chuyển — chỉ với chuyển tiếp. */
  mode?: ForwardMode;
  /** Popup đang mở — đóng thì không tải. */
  open: boolean;
  /** Hiện số việc đang tồn. */
  showLoad?: boolean;
  /** Cho xoá lựa chọn. */
  allowClear?: boolean;
  /** Chữ gợi ý khi chưa chọn. */
  placeholder?: string;
  /** Khoá người đang chọn — `Form.Item` truyền vào. */
  value?: number | null;
  /** Đổi người chọn — `Form.Item` truyền vào. */
  onChange?: (value: number | null) => void;
  /** Mã ô để nhãn trỏ vào — `Form.Item` truyền vào. */
  id?: string;
}

/** Ô chọn người nhận gắn với danh sách gợi ý của một thao tác; tự tìm lại khi người dùng gõ. */
function CandidateField(props: CandidateFieldProps) {
  const { kind, ticketId, mode = 'ANY', open, ...rest } = props;
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, SEARCH_DEBOUNCE_MS);
  const candidates = useCandidates(kind, ticketId, mode, debouncedQ, open);
  return <PersonSelect people={candidates.data ?? []} loading={candidates.isFetching} onSearch={setQ} {...rest} />;
}

/** Props của `AssignShell`. */
interface AssignShellProps {
  /** Đang mở. */
  open: boolean;
  /** Tiêu đề popup. */
  title: ReactNode;
  /** Chữ trên nút xác nhận. */
  confirmLabel: string;
  /** Đang gửi yêu cầu. */
  loading: boolean;
  /** Lỗi của lần gửi gần nhất — lỗi chung hiện ở đầu popup. */
  error: unknown;
  /** Đóng popup. */
  onCancel: () => void;
  /** Bấm xác nhận. */
  onConfirm: () => void;
  /** Biểu mẫu bên trong. */
  children: ReactNode;
}

/** Khung chung: popup có biểu mẫu, câu báo lỗi chung ở đầu, nút huỷ và nút xác nhận. */
function AssignShell(props: AssignShellProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const phoneModalProps = usePhoneModalProps();
  return (
    <Modal
      {...phoneModalProps}
      open={props.open}
      title={props.title}
      onCancel={props.onCancel}
      destroyOnHidden
      maskClosable={!props.loading}
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={props.onCancel} disabled={props.loading}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" loading={props.loading} onClick={props.onConfirm}>
            {props.confirmLabel}
          </Button>
        </Flex>
      }
    >
      <FormErrorAlert error={props.error} />
      {props.children}
    </Modal>
  );
}

/** Props của `ReasonField`. */
interface ReasonFieldProps {
  /** Nhãn ô. */
  label: string;
  /** Bắt buộc nhập (5–2000 ký tự); mặc định có. */
  required?: boolean;
  /** Chữ gợi ý trong ô. */
  placeholder?: string;
}

/** Ô lý do 5–2000 ký tự, bắt buộc hoặc tuỳ chọn. */
function ReasonField({ label, required = true, placeholder }: ReasonFieldProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  return (
    <Form.Item
      name="reason"
      label={label}
      rules={[
        { required, whitespace: true, message: t('common:reasonModal.reasonRequired') },
        { min: required ? REASON_MIN : 0, max: REASON_MAX, message: t('common:reasonModal.reasonLength', { min: REASON_MIN, max: REASON_MAX }) },
      ]}
    >
      <Input.TextArea rows={3} maxLength={REASON_MAX} showCount placeholder={placeholder} />
    </Form.Item>
  );
}

/** Giá trị biểu mẫu chuyển tiếp. */
interface ForwardValues {
  /** Trình cấp trên (`ESCALATE`) hay chuyển cho người bất kỳ đủ điều kiện (`ANY`). */
  mode: ForwardMode;
  /** Người nhận bước mới. */
  toUserId?: number | null;
  /** Lý do chuyển tiếp. */
  reason?: string;
  /** Thời hạn của bước mới, giờ; trống = không đặt hạn. */
  slaHours?: number | null;
}

/** Popup chuyển tiếp hoặc trình cấp trên. */
export function ForwardStepModal({ ticket, open, onClose }: AssignModalProps) {
  const { t } = useTranslation('f_ticket');
  const [form] = Form.useForm<ForwardValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const forward = useForwardStep();
  const mode = Form.useWatch('mode', form) ?? 'ESCALATE';

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const close = () => {
    forward.reset();
    onClose();
  };
  const submit = (values: ForwardValues) =>
    forward.mutate(
      { id: ticket.id, version: ticket.version, mode: values.mode, toUserId: values.toUserId ?? 0, reason: values.reason?.trim() ?? '', slaHours: values.slaHours ?? null },
      {
        onSuccess: close,
        onError: (error) => {
          applyFieldErrors(error);
          refreshOnConflict(error);
        },
      },
    );

  return (
    <AssignShell
      open={open}
      title={t('assign.forwardTitle', { code: ticket.ticketCode ?? '' })}
      confirmLabel={t('assign.forwardSubmit')}
      loading={forward.isPending}
      error={forward.error}
      onCancel={close}
      onConfirm={() => form.submit()}
    >
      <Typography.Paragraph type="secondary">{t('assign.forwardIntro')}</Typography.Paragraph>
      <Form form={form} layout="vertical" initialValues={{ mode: 'ESCALATE' }} onFinish={submit} requiredMark>
        <Form.Item name="mode" label={t('assign.mode')} required>
          <Radio.Group
            onChange={() => form.setFieldValue('toUserId', null)}
            options={[
              { value: 'ESCALATE', label: t('assign.modeEscalate') },
              { value: 'ANY', label: t('assign.modeAny') },
            ]}
          />
        </Form.Item>
        <Form.Item name="toUserId" label={t('assign.receiver')} rules={[{ required: true, message: t('assign.receiverRequired') }]} extra={t('assign.forwardRule')}>
          <CandidateField key={mode} kind="forward" ticketId={ticket.id} mode={mode} open={open} />
        </Form.Item>
        <ReasonField label={t('assign.forwardReason')} />
        <Form.Item name="slaHours" label={t('assign.slaHours')}>
          <InputNumber min={SLA_MIN_HOURS} max={SLA_MAX_HOURS} precision={0} addonAfter={t('assign.hours')} style={{ width: SLA_INPUT_WIDTH }} />
        </Form.Item>
      </Form>
    </AssignShell>
  );
}

/** Popup ghi đè người xử lý, hoặc giao việc cho bước đang chờ trưởng đơn vị phân công. */
export function ReassignStepModal({ ticket, open, onClose }: AssignModalProps) {
  const { t } = useTranslation('f_ticket');
  const [form] = Form.useForm<{ toUserId?: number | null; reason?: string }>();
  const applyFieldErrors = useServerFieldErrors(form);
  const { token } = theme.useToken();
  const reassign = useReassignStep();
  const current = ticket.steps.find((step) => step.id === ticket.currentStepId) ?? null;
  const isManual = current !== null && current.assignee === null;

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const close = () => {
    reassign.reset();
    onClose();
  };
  const submit = (values: { toUserId?: number | null; reason?: string }) =>
    reassign.mutate(
      { id: ticket.id, version: ticket.version, toUserId: values.toUserId ?? 0, reason: values.reason?.trim() ?? '' },
      {
        onSuccess: close,
        onError: (error) => {
          applyFieldErrors(error);
          refreshOnConflict(error);
        },
      },
    );

  return (
    <AssignShell
      open={open}
      title={t(isManual ? 'assign.manualTitle' : 'assign.reassignTitle', { code: ticket.ticketCode ?? '' })}
      confirmLabel={t(isManual ? 'assign.manualSubmit' : 'assign.reassignSubmit')}
      loading={reassign.isPending}
      error={reassign.error}
      onCancel={close}
      onConfirm={() => form.submit()}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: token.margin }}
        message={isManual ? t('assign.manualIntro', { step: current?.stepName ?? '' }) : t('assign.currentHolder', { name: current?.assignee?.fullName ?? '' })}
      />
      <Form form={form} layout="vertical" onFinish={submit} requiredMark>
        <Form.Item name="toUserId" label={t('assign.newReceiver')} rules={[{ required: true, message: t('assign.receiverRequired') }]} extra={isManual ? null : t('assign.reassignRule')}>
          <CandidateField kind="reassign" ticketId={ticket.id} open={open} showLoad />
        </Form.Item>
        <ReasonField label={t('assign.reassignReason')} required={!isManual} />
      </Form>
    </AssignShell>
  );
}

/** Popup xin chuyển việc được giao — trưởng đơn vị quyết, trong lúc chờ việc vẫn thuộc người xin. */
export function TransferRequestModal({ ticket, open, onClose }: AssignModalProps) {
  const { t } = useTranslation('f_ticket');
  const [form] = Form.useForm<{ proposedUserId?: number | null; reason?: string }>();
  const applyFieldErrors = useServerFieldErrors(form);
  const { token } = theme.useToken();
  const transfer = useRequestTransfer();

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const close = () => {
    transfer.reset();
    onClose();
  };
  const submit = (values: { proposedUserId?: number | null; reason?: string }) =>
    transfer.mutate(
      { id: ticket.id, proposedUserId: values.proposedUserId ?? null, reason: values.reason?.trim() ?? '' },
      {
        onSuccess: close,
        onError: (error) => {
          applyFieldErrors(error);
          refreshOnConflict(error);
        },
      },
    );

  return (
    <AssignShell
      open={open}
      title={t('assign.transferTitle', { code: ticket.ticketCode ?? '' })}
      confirmLabel={t('assign.transferSubmit')}
      loading={transfer.isPending}
      error={transfer.error}
      onCancel={close}
      onConfirm={() => form.submit()}
    >
      <Alert type="info" showIcon style={{ marginBottom: token.margin }} message={t('assign.transferIntro')} />
      <Form form={form} layout="vertical" onFinish={submit} requiredMark>
        <Form.Item name="proposedUserId" label={t('assign.proposed')}>
          <CandidateField kind="transfer" ticketId={ticket.id} open={open} showLoad allowClear placeholder={t('assign.proposedPlaceholder')} />
        </Form.Item>
        <ReasonField label={t('assign.transferReason')} />
      </Form>
    </AssignShell>
  );
}
