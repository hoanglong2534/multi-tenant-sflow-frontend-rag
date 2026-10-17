/**
 * Trang Soạn đơn và sửa nháp: biểu mẫu dựng động từ đúng phiên bản mẫu đơn, khối người gửi tự điền, độ ưu tiên, tệp đính
 * kèm, khối "Đơn sẽ đi qua" xem trước các bước. Lưu nháp không kiểm đủ ràng buộc; Gửi đơn kiểm đủ (sai thì chỉ rõ từng ô
 * và giữ nguyên nháp) rồi chuyển sang trang chi tiết đơn. Hai địa chỉ: soạn mới theo mẫu đơn, hoặc sửa một đơn nháp / đơn
 * đã thu hồi; đơn ở trạng thái khác mở thẳng trang chi tiết.
 */
import { DeleteOutlined } from '@ant-design/icons';
import { Alert, App, Button, Descriptions, Flex, Form, Select, Skeleton, Space, Typography, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';

import { notifier } from '@/components/feedback/notifier';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { DynamicForm } from '@/components/form-renderer/DynamicForm';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { PRIORITIES, type Priority } from '@/types/enums';
import type { FieldValue, FormFieldDefinition } from '@/types/form';
import { formatDate } from '@/utils/format/dateTime';

import { ticketApi } from '../api/ticketApi';
import { useComposeForm, useDeleteDraft, useDeleteAttachment, useSaveDraft, useSubmitTicket, useTicket } from '../api/ticketQueries';
import { PathPreviewBox } from '../components/PathPreviewBox';
import { TicketFileField, type TicketFileItem } from '../components/TicketFileField';
import { TicketStatusTag } from '../components/TicketTags';
import type { TicketCreator, TicketDetail, TicketValue, TicketValues } from '../types/ticket';

/** Trạng thái đơn còn mở được ở trang soạn. */
const EDITABLE_HERE = ['DRAFT', 'RECALLED'];
const PRIORITY_WIDTH = 200;

/** Nội dung trang soạn — dựng khi đã có cấu trúc mẫu đơn (đơn mới) hoặc đơn nháp (đơn đã có). */
interface ComposeSource {
  /** Phiên bản mẫu đơn. */
  formId: number;
  /** Tên mẫu đơn. */
  formName: string;
  /** Số phiên bản. */
  version: number;
  /** Các trường. */
  fields: FormFieldDefinition[];
  /** Người gửi. */
  requester: TicketCreator;
  /** Đơn đã có; `null` khi soạn đơn mới. */
  ticket: TicketDetail | null;
}

/** Đọc khoá trên địa chỉ; sai dạng → `null`. */
function parseId(raw: string | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Tách giá trị biểu mẫu thành giá trị gửi máy chủ — bỏ trường tệp (tệp tải riêng), ô chưa nhập thành `null`. */
function toTicketValues(fields: FormFieldDefinition[], raw: Record<string, FieldValue | TicketFileItem[] | undefined>): TicketValues {
  const values: TicketValues = {};
  for (const field of fields) {
    if (field.fieldType === 'FILE') continue;
    const value = raw[field.fieldKey];
    values[field.fieldKey] = value === undefined ? null : (value as TicketValue);
  }
  return values;
}

/** Giá trị ban đầu của biểu mẫu từ đơn đã lưu: giá trị trường cộng các tệp đã đính kèm theo trường. */
function savedFormValues(source: ComposeSource): Record<string, FieldValue> | undefined {
  if (!source.ticket) return undefined;
  const result: Record<string, FieldValue> = { ...source.ticket.values };
  for (const field of source.fields) {
    if (field.fieldType !== 'FILE') continue;
    const items: TicketFileItem[] = source.ticket.attachments
      .filter((attachment) => attachment.fieldKey === field.fieldKey)
      .map((attachment) => ({ name: attachment.fileName, size: attachment.fileSize, attachmentId: attachment.id, file: null }));
    result[field.fieldKey] = items;
  }
  return result;
}

/** Khối người gửi tự điền: họ tên · chức danh · đơn vị, ngày tạo. */
function SenderBlock({ requester, createdAt }: { requester: TicketCreator; createdAt: string }) {
  const { t } = useTranslation('f_ticket');
  const parts = [requester.fullName, requester.positionName, requester.departmentName].filter(Boolean);
  return (
    <Descriptions size="small" column={1} title={t('compose.sender')} data-testid="sender-block">
      <Descriptions.Item label={t('compose.senderLabel')}>{parts.join(' · ')}</Descriptions.Item>
      <Descriptions.Item label={t('compose.createdOn')}>{formatDate(createdAt)}</Descriptions.Item>
    </Descriptions>
  );
}

/** Tóm tắt các ô còn lỗi ở đầu biểu mẫu, mỗi ô một liên kết nhảy tới ô đó. */
function ErrorSummary({ fields, onJump }: { fields: FormFieldDefinition[]; onJump: (fieldKey: string) => void }) {
  const { t } = useTranslation('f_ticket');
  if (fields.length === 0) return null;
  return (
    <Alert
      type="error"
      showIcon
      role="alert"
      data-testid="error-summary"
      message={t('compose.errorSummary', { n: fields.length })}
      description={
        <Space wrap>
          {fields.map((field) => (
            <Button key={field.fieldKey} type="link" size="small" style={{ paddingInline: 0 }} onClick={() => onJump(field.fieldKey)}>
              {field.fieldLabel}
            </Button>
          ))}
        </Space>
      }
    />
  );
}

/** Biểu mẫu soạn đơn cùng các nút lưu, gửi, huỷ. */
function ComposeEditor({ source }: { source: ComposeSource }) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [form] = Form.useForm();
  const applyFieldErrors = useServerFieldErrors(form);
  const saveDraft = useSaveDraft();
  const submit = useSubmitTicket();
  const deleteDraft = useDeleteDraft();
  const deleteAttachment = useDeleteAttachment();
  const { ticket } = source;
  const [priority, setPriority] = useState<Priority>(ticket?.priority ?? 'NORMAL');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [invalidFields, setInvalidFields] = useState<FormFieldDefinition[]>([]);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<unknown>(null);
  // Khoá và số phiên bản dòng của đơn đã lưu — đơn mới lưu lần đầu ở đây để lần bấm sau không tạo thêm một đơn nháp
  const [saved, setSaved] = useState<{ id: number; version: number } | null>(ticket ? { id: ticket.id, version: ticket.version } : null);
  const initialValues = useMemo(() => savedFormValues(source), [source]);
  const watched = (Form.useWatch([], form) ?? {}) as Record<string, FieldValue>;
  const previewValues = toTicketValues(source.fields, watched);
  const isWithdrawn = ticket?.form.archiveReason === 'WITHDRAWN';
  const hasNoFields = source.fields.length === 0;
  const backTarget = ticket ? `${screenPath('SCR-53')}?tab=mine` : screenPath('SCR-51');

  // Còn thay đổi chưa lưu thì trình duyệt hỏi trước khi đóng tab hoặc tải lại
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** Nhảy tới một ô và đặt con trỏ vào đó. */
  const jumpTo = (fieldKey: string) => {
    form.scrollToField(fieldKey, { block: 'center' });
    form.focusField(fieldKey);
  };

  /** Tải các tệp đang chờ lên đơn; lỗi gắn dưới đúng ô tệp. @returns `false` khi có tệp lỗi. */
  const uploadPending = async (ticketId: number): Promise<boolean> => {
    for (const field of source.fields) {
      if (field.fieldType !== 'FILE') continue;
      const items = (form.getFieldValue(field.fieldKey) as TicketFileItem[] | undefined) ?? [];
      const next: TicketFileItem[] = [];
      for (const item of items) {
        if (item.file === null) {
          next.push(item);
          continue;
        }
        try {
          const attachment = await ticketApi.uploadAttachment(ticketId, field.fieldKey, item.file);
          next.push({ name: attachment.fileName, size: attachment.fileSize, attachmentId: attachment.id, file: null });
        } catch (error) {
          form.setFieldValue(field.fieldKey, [...next, ...items.slice(next.length)]);
          if (!applyFieldErrors(error)) setGeneralError(error);
          return false;
        }
      }
      form.setFieldValue(field.fieldKey, next);
    }
    return true;
  };

  /**
   * Lưu nháp: tạo đơn lần đầu hoặc ghi lại, rồi tải các tệp đang chờ.
   * @returns đơn sau khi lưu; `null` khi lỗi (lỗi đã hiện trên trang).
   */
  const persist = async (): Promise<TicketDetail | null> => {
    setGeneralError(null);
    const raw = form.getFieldsValue(true) as Record<string, FieldValue>;
    try {
      const result = await saveDraft.mutateAsync({
        id: saved?.id ?? null,
        formId: source.formId,
        version: saved?.version ?? 0,
        priority,
        values: toTicketValues(source.fields, raw),
      });
      setSaved({ id: result.id, version: result.version });
      const uploaded = await uploadPending(result.id);
      return uploaded ? result : null;
    } catch (error) {
      if (!applyFieldErrors(error)) setGeneralError(error);
      return null;
    }
  };

  const runBusy = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const onSaveDraft = () =>
    runBusy(async () => {
      const result = await persist();
      if (!result) return;
      setDirty(false);
      notifier.show({ code: 'MSG-07' });
      if (!ticket) navigate(screenPath('SCR-52', { ticketId: result.id }), { replace: true });
    });

  const onSubmit = () =>
    runBusy(async () => {
      setGeneralError(null);
      const errors = await form
        .validateFields()
        .then(() => [])
        .catch((info: { errorFields?: { name: (string | number)[] }[] }) => info.errorFields ?? []);
      const badKeys = new Set(errors.map((error) => String(error.name[0])));
      const bad = source.fields.filter((field) => badKeys.has(field.fieldKey));
      setInvalidFields(bad);
      if (bad.length > 0) {
        jumpTo(bad[0]?.fieldKey ?? '');
        return;
      }
      const result = await persist();
      if (!result) return;
      try {
        const raw = form.getFieldsValue(true) as Record<string, FieldValue>;
        const sent = await submit.mutateAsync({ id: result.id, version: result.version, values: toTicketValues(source.fields, raw) });
        setDirty(false);
        navigate(screenPath('SCR-54', { ticketId: sent.id }), { replace: true });
      } catch (error) {
        if (applyFieldErrors(error)) {
          const keys = new Set(form.getFieldsError().filter((item) => item.errors.length > 0).map((item) => String(item.name[0])));
          setInvalidFields(source.fields.filter((field) => keys.has(field.fieldKey)));
        } else {
          setGeneralError(error);
        }
        // Máy chủ đã ghi giá trị trước khi kiểm — số phiên bản dòng đã tăng, đọc lại để lần gửi sau không bị từ chối
        const fresh = await ticketApi.getTicket(result.id).catch(() => null);
        if (fresh) setSaved({ id: fresh.id, version: fresh.version });
      }
    });

  const leaveTo = (target: string) => {
    if (dirty) setLeaveTarget(target);
    else navigate(target);
  };

  const onDelete = () => {
    if (!ticket) return;
    modal.confirm({
      title: t('compose.deleteConfirmTitle'),
      content: t('compose.deleteConfirm'),
      okText: t('compose.deleteDraft'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: async () => {
        await deleteDraft.mutateAsync(ticket.id);
        notifier.show({ code: 'MSG-03', params: { tenDoiTuong: t('compose.draftName') } });
        setDirty(false);
        navigate(`${screenPath('SCR-53')}?tab=mine`, { replace: true });
      },
    });
  };

  const removeSaved = async (attachmentId: number) => {
    if (!saved) return;
    await deleteAttachment.mutateAsync({ id: saved.id, attachmentId });
  };

  return (
    <>
      <PageHeader
        title={
          <Space>
            {source.formName}
            <TicketStatusTag status={ticket?.status ?? 'DRAFT'} />
          </Space>
        }
        description={ticket?.ticketCode ? t('compose.recalledNote', { code: ticket.ticketCode }) : t('compose.version', { version: source.version })}
      />
      <Flex vertical gap={token.margin}>
        {isWithdrawn ? <Alert type="warning" showIcon message={t('compose.withdrawn')} data-testid="withdrawn-banner" /> : null}
        <FormErrorAlert error={generalError} />
        <SectionCard>
          <SenderBlock requester={source.requester} createdAt={ticket?.createdAt ?? new Date().toISOString()} />
        </SectionCard>
        <SectionCard title={t('compose.content')}>
          <Flex vertical gap={token.margin}>
            <ErrorSummary fields={invalidFields} onJump={jumpTo} />
            {hasNoFields ? (
              <Alert type="info" showIcon message={t('compose.noFields')} />
            ) : (
              <DynamicForm
                fields={source.fields}
                form={form}
                disabled={busy}
                initialValues={initialValues}
                onFieldChange={() => setDirty(true)}
                renderFileField={(field) => <TicketFileField field={field} disabled={busy} onRemoveSaved={removeSaved} />}
              />
            )}
            <Flex vertical gap={token.marginXXS}>
              <Typography.Text>{t('compose.priority')}</Typography.Text>
              <Select<Priority>
                aria-label={t('compose.priority')}
                value={priority}
                disabled={busy}
                style={{ width: PRIORITY_WIDTH }}
                onChange={(next) => {
                  setPriority(next);
                  setDirty(true);
                }}
                options={PRIORITIES.map((value) => ({ value, label: t(`priority.${value}`) }))}
              />
            </Flex>
          </Flex>
        </SectionCard>
        {hasNoFields ? null : <PathPreviewBox formId={source.formId} values={previewValues} ticketId={null} />}
        <FormActions>
          {ticket?.status === 'DRAFT' ? (
            <Button danger icon={<DeleteOutlined />} disabled={busy} onClick={onDelete}>
              {t('compose.deleteDraft')}
            </Button>
          ) : null}
          <Button disabled={busy} onClick={() => leaveTo(backTarget)}>
            {t('common:action.cancel')}
          </Button>
          <Button disabled={busy || hasNoFields} loading={busy && !submit.isPending} onClick={() => void onSaveDraft()}>
            {t('compose.saveDraft')}
          </Button>
          <Button type="primary" disabled={busy || hasNoFields} loading={submit.isPending} onClick={() => void onSubmit()}>
            {t('compose.submit')}
          </Button>
        </FormActions>
      </Flex>
      <UnsavedChangesDialog
        open={leaveTarget !== null}
        saving={busy}
        onSaveAndLeave={() =>
          void runBusy(async () => {
            const target = leaveTarget;
            const result = await persist();
            if (result && target) {
              setDirty(false);
              setLeaveTarget(null);
              navigate(target);
            }
          })
        }
        onLeave={() => {
          const target = leaveTarget;
          setLeaveTarget(null);
          setDirty(false);
          if (target) navigate(target);
        }}
        onStay={() => setLeaveTarget(null)}
      />
    </>
  );
}

/** Soạn đơn mới theo một phiên bản mẫu đơn đang dùng. */
function NewTicket({ formId }: { formId: number }) {
  const composeForm = useComposeForm(formId);
  const data = composeForm.data;
  return (
    <QueryStateView isLoading={composeForm.isLoading} error={composeForm.error} onRetry={() => void composeForm.refetch()}>
      {data ? (
        <ComposeEditor
          key={`new-${data.id}`}
          source={{ formId: data.id, formName: data.formName, version: data.version, fields: data.fields, requester: data.requester, ticket: null }}
        />
      ) : (
        <Skeleton active />
      )}
    </QueryStateView>
  );
}

/** Sửa một đơn đã lưu; đơn không còn sửa được ở đây thì mở trang chi tiết. */
function ExistingTicket({ ticketId }: { ticketId: number }) {
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const ticketQuery = useTicket(ticketId);
  const ticket = ticketQuery.data;
  const isEditable = ticket ? EDITABLE_HERE.includes(ticket.status) : true;

  useEffect(() => {
    if (ticket && !isEditable) navigate(screenPath('SCR-54', { ticketId: ticket.id }), { replace: true });
  }, [ticket, isEditable, navigate, screenPath]);

  return (
    <QueryStateView isLoading={ticketQuery.isLoading} error={ticketQuery.error} onRetry={() => void ticketQuery.refetch()}>
      {ticket && isEditable ? (
        <ComposeEditor
          key={`edit-${ticket.id}`}
          source={{ formId: ticket.form.id, formName: ticket.form.formName, version: ticket.form.version, fields: ticket.fields, requester: ticket.creator, ticket }}
        />
      ) : (
        <Skeleton active />
      )}
    </QueryStateView>
  );
}

/** Trang soạn đơn mới (`tickets/compose/:formId`) hoặc sửa đơn nháp (`tickets/:ticketId/edit`). */
export function TicketComposePage() {
  const params = useParams<{ formId?: string; ticketId?: string }>();
  const ticketId = parseId(params.ticketId);
  const formId = parseId(params.formId);
  return (
    <PageContainer>
      {ticketId !== null ? <ExistingTicket ticketId={ticketId} /> : null}
      {ticketId === null && formId !== null ? <NewTicket formId={formId} /> : null}
    </PageContainer>
  );
}
