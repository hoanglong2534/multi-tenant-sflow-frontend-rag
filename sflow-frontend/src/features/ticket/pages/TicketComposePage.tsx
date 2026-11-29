/**
 * Trang Soạn đơn và sửa nháp: biểu mẫu dựng động từ đúng phiên bản mẫu đơn, khối người gửi tự điền, độ ưu tiên, tệp đính
 * kèm, khối "Đơn sẽ đi qua" xem trước các bước. Lưu nháp không kiểm đủ ràng buộc; Gửi đơn kiểm đủ (sai thì chỉ rõ từng ô
 * và giữ nguyên nháp) rồi chuyển sang trang chi tiết đơn. Hai địa chỉ: soạn mới theo mẫu đơn, hoặc sửa một đơn nháp / đơn
 * đã thu hồi; đơn ở trạng thái khác mở thẳng trang chi tiết. Trên điện thoại hàng nút Huỷ · Lưu nháp · Gửi đơn neo đáy màn.
 */
import { DeleteOutlined } from '@ant-design/icons';
import { Alert, Button, Descriptions, Flex, Form, Select, Skeleton, Space, Typography, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { notifier } from '@/components/feedback/notifier';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { WithRelatedDocuments } from '@/components/knowledge/RelatedDocumentsPanel';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { DynamicForm } from '@/components/form-renderer/DynamicForm';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { PRIORITIES, type Priority } from '@/types/enums';
import type { FieldValue, FormFieldDefinition } from '@/types/form';
import { formatDate } from '@/utils/format/dateTime';
import { parseId } from '@/utils/route/parseId';
import { useConfirmDanger } from '@/components/modal/useConfirmDanger';
import { useDraftSnapshot, useRescuedDraft } from '@/hooks/useDraftRescue';
import { useWarnBeforeUnload } from '@/hooks/useWarnBeforeUnload';

import {
  reloadTicket,
  useComposeForm,
  useDeleteDraft,
  useDeleteAttachment,
  useSaveDraft,
  useSubmitTicket,
  useTicket,
} from '../api/ticketQueries';
import { ErrorSummary } from '../components/ErrorSummary';
import { PathPreviewBox } from '../components/PathPreviewBox';
import { TicketFileField } from '../components/TicketFileField';
import { TicketStatusTag } from '../components/TicketTags';
import type { TicketCreator, TicketDetail, TicketValues } from '../types/ticket';
import { savedFormValues, toTicketValues, uploadPendingFiles } from '../utils/ticketForm';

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

/** Nội dung soạn đơn cất lại khi phiên đăng nhập hết hạn: giá trị các ô (trừ tệp) và độ ưu tiên. */
interface ComposeDraft {
  /** Giá trị các ô, dạng gửi máy chủ. */
  values: TicketValues;
  /** Độ ưu tiên đã chọn. */
  priority: Priority;
}

/** Bản cất có đúng hình dạng nội dung soạn đơn không. */
function isComposeDraft(value: unknown): value is ComposeDraft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Partial<ComposeDraft>;
  return typeof draft.values === 'object' && draft.values !== null && PRIORITIES.includes(draft.priority as Priority);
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

/** Biểu mẫu soạn đơn cùng các nút lưu, gửi, huỷ. */
function ComposeEditor({ source }: { source: ComposeSource }) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const confirmDanger = useConfirmDanger();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const { isPhone } = useViewport();
  const [form] = Form.useForm();
  const applyFieldErrors = useServerFieldErrors(form);
  const saveDraft = useSaveDraft();
  const submit = useSubmitTicket();
  const deleteDraft = useDeleteDraft();
  const deleteAttachment = useDeleteAttachment();
  const { ticket } = source;
  const draftKey = `compose:${source.formId}:${ticket?.id ?? 'new'}`;
  // Phiên hết hạn lúc đang điền rồi đăng nhập lại: điền lại nội dung đã cất, coi như còn thay đổi chưa lưu
  const rescuedValue = useRescuedDraft(draftKey);
  const rescued = isComposeDraft(rescuedValue) ? rescuedValue : null;
  const [priority, setPriority] = useState<Priority>(rescued?.priority ?? ticket?.priority ?? 'NORMAL');
  const [dirty, setDirty] = useState(rescued !== null);
  const [busy, setBusy] = useState(false);
  const [invalidFields, setInvalidFields] = useState<FormFieldDefinition[]>([]);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<unknown>(null);
  // Khoá và số phiên bản dòng của đơn đã lưu — đơn mới lưu lần đầu ở đây để lần bấm sau không tạo thêm một đơn nháp
  const [saved, setSaved] = useState<{ id: number; version: number } | null>(ticket ? { id: ticket.id, version: ticket.version } : null);
  const initialValues = useMemo(() => {
    const savedValues = source.ticket ? savedFormValues(source.fields, source.ticket) : undefined;
    // Nội dung cất lúc phiên hết hạn mới hơn bản đã lưu — đè lên, các tệp đã lưu giữ nguyên
    return rescued ? { ...savedValues, ...rescued.values } : savedValues;
  }, [source, rescued]);
  const watched = (Form.useWatch([], form) ?? {}) as Record<string, FieldValue>;
  const previewValues = toTicketValues(source.fields, watched);
  const isWithdrawn = ticket?.form.archiveReason === 'WITHDRAWN';
  const hasNoFields = source.fields.length === 0;
  const backTarget = ticket ? `${screenPath('SCR-53')}?tab=mine` : screenPath('SCR-51');

  // Còn thay đổi chưa lưu thì trình duyệt hỏi trước khi đóng tab hoặc tải lại
  useWarnBeforeUnload(dirty);
  // Phiên hết hạn khi đang điền: cất nội dung (trừ tệp chưa lưu) để đăng nhập lại thì điền lại
  useDraftSnapshot(draftKey, () => (dirty ? { values: toTicketValues(source.fields, form.getFieldsValue(true)), priority } : null));

  /** Nhảy tới một ô và đặt con trỏ vào đó. */
  const jumpTo = (fieldKey: string) => {
    form.scrollToField(fieldKey, { block: 'center' });
    form.focusField(fieldKey);
  };

  /** Tải các tệp đang chờ lên đơn; lỗi gắn dưới đúng ô tệp. @returns `false` khi có tệp lỗi. */
  const uploadPending = async (ticketId: number): Promise<boolean> => {
    const error = await uploadPendingFiles(form, source.fields, ticketId);
    if (error === null) return true;
    if (!applyFieldErrors(error)) setGeneralError(error);
    return false;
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
        const fresh = await reloadTicket(result.id).catch(() => null);
        if (fresh) setSaved({ id: fresh.id, version: fresh.version });
      }
    });

  const leaveTo = (target: string) => {
    if (dirty) setLeaveTarget(target);
    else navigate(target);
  };

  const onDelete = () => {
    if (!ticket) return;
    confirmDanger({
      title: t('compose.deleteConfirmTitle'),
      content: t('compose.deleteConfirm'),
      okText: t('compose.deleteDraft'),
      onOk: async () => {
        await deleteDraft.mutateAsync(ticket.id);
        notifier.showDeleted(t('compose.draftName'));
        setDirty(false);
        navigate(`${screenPath('SCR-53')}?tab=mine`, { replace: true });
      },
    });
  };

  // Trên điện thoại nút xoá nháp nằm trên thanh nút dính đáy, để thanh chỉ còn một hàng
  const deleteButton =
    ticket?.status === 'DRAFT' ? (
      <Button danger icon={<DeleteOutlined />} disabled={busy} onClick={onDelete} style={{ alignSelf: 'flex-start' }}>
        {t('compose.deleteDraft')}
      </Button>
    ) : null;

  const removeSaved = async (attachmentId: number) => {
    if (!saved) return;
    await deleteAttachment.mutateAsync({ id: saved.id, attachmentId });
  };

  return (
    <>
      <PageHeader
        title={
          <Space>
            <span data-shared-target="">{source.formName}</span>
            <TicketStatusTag status={ticket?.status ?? 'DRAFT'} />
          </Space>
        }
        description={ticket?.ticketCode ? t('compose.recalledNote', { code: ticket.ticketCode }) : t('compose.version', { version: source.version })}
      />
      <WithRelatedDocuments target={{ formId: source.formId }}>
        <Flex vertical gap={token.margin}>
          {isWithdrawn ? <Alert type="warning" showIcon message={t('compose.withdrawn')} data-testid="withdrawn-banner" /> : null}
          {rescued ? <Alert type="info" showIcon closable message={t('compose.restoredDraft')} data-testid="restored-draft" /> : null}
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
          {isPhone ? deleteButton : null}
          <FormActions stickyOnPhone>
            {isPhone ? null : deleteButton}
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
      </WithRelatedDocuments>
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
