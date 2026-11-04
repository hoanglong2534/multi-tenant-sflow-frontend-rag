/**
 * Trang Hiệu chỉnh và gửi lại: người gửi sửa đơn bị yêu cầu hiệu chỉnh. Đầu trang luôn hiện yêu cầu hiệu chỉnh gần nhất (ai,
 * ở bước nào, lúc nào, nội dung đầy đủ, lần thứ mấy trên ba); biểu mẫu dựng đúng phiên bản mẫu đơn của đơn, ô đã sửa có dấu
 * "Đã đổi"; khối "Đường đi sẽ thay đổi" nêu bước sẽ thêm, bỏ khi dữ liệu mới làm đổi điều kiện, cùng các bước đã xử lý giữ
 * nguyên kết quả. Gửi lại thì đơn quay về đúng bước đã yêu cầu. Đơn không còn chờ hiệu chỉnh thì về trang chi tiết đơn.
 * Trên điện thoại hàng nút Huỷ · Lưu nháp · Gửi lại neo đáy màn.
 */
import { DeleteOutlined } from '@ant-design/icons';
import { Alert, App, Button, Flex, Form, Skeleton, Space, Typography, theme } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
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
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { goToStatusPage } from '@/lib/api/errorHandler';
import { isAppError } from '@/lib/api/envelope';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { FieldValue } from '@/types/form';
import { formatDateTime } from '@/utils/format/dateTime';

import { useCancelOwnTicket, useDeleteAttachment, usePathPreview, useResubmitTicket, useSaveDraft, useTicket, useTicketTimeline } from '../api/ticketQueries';
import { ErrorSummary } from '../components/ErrorSummary';
import { ChangedMark } from '../components/TicketContent';
import { TicketFileField } from '../components/TicketFileField';
import { TicketStatusTag } from '../components/TicketTags';
import type { TicketDetail, TicketValue, TimelineEntry } from '../types/ticket';
import { hasCode } from '../utils/conflict';
import { savedFormValues, toTicketValues, uploadPendingFiles } from '../utils/ticketForm';

/** Số lần yêu cầu hiệu chỉnh tối đa. */
const MAX_REVISIONS = 3;
/** Chờ bấy nhiêu mili giây sau lần sửa cuối mới tính lại đường đi. */
const PREVIEW_DEBOUNCE_MS = 400;

/** Đọc khoá đơn trên địa chỉ; sai dạng → `null`. */
function parseId(raw: string | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Dải yêu cầu hiệu chỉnh gần nhất: lần N/3, người yêu cầu, bước, lúc, nội dung đầy đủ; lần thứ ba thì thêm cảnh báo. */
function RevisionBanner({ ticket, request }: { ticket: TicketDetail; request: TimelineEntry | undefined }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const n = ticket.revisionCount;
  return (
    <Flex vertical gap={token.marginSM}>
      <Alert
        type="warning"
        showIcon
        data-testid="revision-banner"
        message={t('revise.bannerTitle', { n, max: MAX_REVISIONS, left: Math.max(0, MAX_REVISIONS - n) })}
        description={
          request ? (
            <Flex vertical gap={token.marginXXS}>
              <Typography.Text type="secondary">
                {t('revise.requestedBy', { name: request.actor?.fullName ?? '', step: request.stepName ?? '', time: formatDateTime(request.actionDate) })}
              </Typography.Text>
              <Typography.Text strong data-testid="revision-comment">
                “{request.comment}”
              </Typography.Text>
              {/* Nói trước bấm Gửi lại thì đơn về đâu — người gửi hay lo đơn phải đi lại từ đầu */}
              <Typography.Text data-testid="revision-returns-to">
                {t('revise.returnsTo', { step: request.stepName ?? '', name: request.actor?.fullName ?? '' })}
              </Typography.Text>
            </Flex>
          ) : null
        }
      />
      {n >= MAX_REVISIONS ? <Alert type="error" showIcon message={t('revise.lastChance')} data-testid="revision-last" /> : null}
    </Flex>
  );
}

/** Khối "Đường đi sẽ thay đổi": bước sẽ thêm, bước sẽ bỏ theo dữ liệu đang sửa, và các bước đã xử lý giữ nguyên kết quả. */
function RevisionPathBox({ ticket, values }: { ticket: TicketDetail; values: Record<string, FieldValue> }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const debounced = useDebouncedValue(toTicketValues(ticket.fields, values), PREVIEW_DEBOUNCE_MS);
  const preview = usePathPreview({ formId: ticket.form.id, values: debounced, ticketId: ticket.id });
  const kept = ticket.steps.filter((step) => step.status === 'DONE' || step.status === 'FORWARDED');
  const added = preview.data?.steps.filter((step) => step.change === 'ADDED') ?? [];
  const removed = preview.data?.steps.filter((step) => step.change === 'REMOVED') ?? [];
  const isChanging = added.length > 0 || removed.length > 0;
  return (
    <Flex vertical gap={token.marginSM}>
      {isChanging ? (
        <Alert
          type="warning"
          showIcon
          data-testid="path-change"
          message={t('revise.pathChanges')}
          description={
            <Flex vertical gap={2}>
              {added.map((step) => (
                <span key={`add-${step.stepOrder}`} data-testid="path-added">
                  {t('revise.pathAdded', { name: step.stepName })}
                </span>
              ))}
              {removed.map((step) => (
                <span key={`remove-${step.stepOrder}`} data-testid="path-removed">
                  {t('revise.pathRemoved', { name: step.stepName })}
                </span>
              ))}
              {preview.data?.exceedsLimit ? <span>{t('compose.pathLimit', { n: preview.data.stepCount })}</span> : null}
            </Flex>
          }
        />
      ) : null}
      {kept.length > 0 ? (
        <Alert
          type="info"
          showIcon
          data-testid="kept-steps"
          message={t('revise.keptTitle')}
          description={
            <Flex vertical gap={2}>
              {kept.map((step) => (
                <span key={step.id}>{t('revise.keptStep', { k: step.stepNo, name: step.stepName, status: t(`stepStatus.${step.status}`) })}</span>
              ))}
            </Flex>
          }
        />
      ) : null}
    </Flex>
  );
}

/** Props của `ReviseEditor`. */
interface ReviseEditorProps {
  /** Đơn đang chờ hiệu chỉnh. */
  ticket: TicketDetail;
  /** Yêu cầu hiệu chỉnh gần nhất; `undefined` khi nhật ký chưa có. */
  request: TimelineEntry | undefined;
  /**
   * Báo trang cha sắp tự rời trang sau khi gửi lại hoặc huỷ đơn (`true`), hoặc thao tác lỗi nên ở lại (`false`) — để trang
   * cha không tự chuyển kèm câu "đơn không còn chờ hiệu chỉnh" khi dữ liệu đơn nạp lại.
   */
  onLeaving: (isLeaving: boolean) => void;
}

/** Biểu mẫu hiệu chỉnh cùng các nút huỷ đơn, huỷ, lưu nháp, gửi lại. */
function ReviseEditor({ ticket, request, onLeaving }: ReviseEditorProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const { isPhone } = useViewport();
  const [form] = Form.useForm();
  const applyFieldErrors = useServerFieldErrors(form);
  const saveDraft = useSaveDraft();
  const resubmit = useResubmitTicket();
  const cancelOwn = useCancelOwnTicket();
  const deleteAttachment = useDeleteAttachment();
  const [version, setVersion] = useState(ticket.version);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [invalidKeys, setInvalidKeys] = useState<string[]>([]);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<unknown>(null);
  const initialValues = useMemo(() => savedFormValues(ticket.fields, ticket), [ticket]);
  const watched = (Form.useWatch([], form) ?? initialValues) as Record<string, FieldValue>;
  const detailPath = screenPath('SCR-54', { ticketId: ticket.id });
  const invalidFields = ticket.fields.filter((field) => invalidKeys.includes(field.fieldKey));

  // Còn thay đổi chưa lưu thì trình duyệt hỏi trước khi đóng tab hoặc tải lại
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const jumpTo = (fieldKey: string) => {
    form.scrollToField(fieldKey, { block: 'center' });
    form.focusField(fieldKey);
  };

  /** Đơn không còn chờ hiệu chỉnh (người duyệt đổi ý, đơn đã huỷ) → về trang chi tiết kèm câu báo. */
  const leaveIfNotRevisable = (error: unknown): boolean => {
    if (!hasCode(error, 'MSG-104') || !isAppError(error)) return false;
    notifier.show({ code: 'MSG-104', params: error.params });
    setDirty(false);
    navigate(detailPath, { replace: true });
    return true;
  };

  const runBusy = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  /** Tải các tệp đang chờ; lỗi gắn dưới ô tệp hoặc hiện ở đầu. @returns `false` khi có tệp lỗi. */
  const uploadPending = async (): Promise<boolean> => {
    const error = await uploadPendingFiles(form, ticket.fields, ticket.id);
    if (error === null) return true;
    if (!applyFieldErrors(error)) setGeneralError(error);
    return false;
  };

  /** Lưu giá trị đang sửa, đơn vẫn chờ hiệu chỉnh; tải các tệp đang chờ. @returns `true` khi lưu xong. */
  const persist = async (): Promise<boolean> => {
    setGeneralError(null);
    const raw = form.getFieldsValue(true) as Record<string, FieldValue>;
    try {
      const saved = await saveDraft.mutateAsync({ id: ticket.id, formId: ticket.form.id, version, priority: ticket.priority, values: toTicketValues(ticket.fields, raw) });
      setVersion(saved.version);
      if (!(await uploadPending())) return false;
      setDirty(false);
      return true;
    } catch (error) {
      if (!leaveIfNotRevisable(error) && !applyFieldErrors(error)) setGeneralError(error);
      return false;
    }
  };

  const onSaveDraft = () =>
    runBusy(async () => {
      if (await persist()) notifier.show({ code: 'MSG-07' });
    });

  const onResubmit = () =>
    runBusy(async () => {
      setGeneralError(null);
      const errors = await form
        .validateFields()
        .then(() => [])
        .catch((info: { errorFields?: { name: (string | number)[] }[] }) => info.errorFields ?? []);
      const badKeys = errors.map((error) => String(error.name[0]));
      setInvalidKeys(badKeys);
      if (badKeys.length > 0) {
        jumpTo(badKeys[0] ?? '');
        return;
      }
      if (!(await uploadPending())) return;
      const raw = form.getFieldsValue(true) as Record<string, FieldValue>;
      onLeaving(true);
      try {
        await resubmit.mutateAsync({ id: ticket.id, version, values: toTicketValues(ticket.fields, raw) });
        setDirty(false);
        notifier.show({ code: 'MSG-01' });
        navigate(detailPath, { replace: true });
      } catch (error) {
        onLeaving(false);
        if (leaveIfNotRevisable(error)) return;
        if (applyFieldErrors(error)) {
          const keys = form.getFieldsError().filter((item) => item.errors.length > 0).map((item) => String(item.name[0]));
          setInvalidKeys(keys);
        } else {
          setGeneralError(error);
        }
      }
    });

  const onCancelTicket = () =>
    modal.confirm({
      title: t('revise.cancelTicket'),
      content: <MessageText code="MSG-117" params={{ maDon: ticket.ticketCode ?? '', hoTen: request?.actor?.fullName ?? '' }} />,
      okText: t('revise.cancelTicket'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: async () => {
        onLeaving(true);
        try {
          await cancelOwn.mutateAsync({ id: ticket.id, version });
          setDirty(false);
          navigate(detailPath, { replace: true });
        } catch (error) {
          onLeaving(false);
          if (!leaveIfNotRevisable(error)) setGeneralError(error);
        }
      },
    });

  const leaveTo = (target: string) => {
    if (dirty) setLeaveTarget(target);
    else navigate(target);
  };

  // Trên điện thoại nút huỷ đơn nằm trên thanh nút dính đáy, để thanh chỉ còn một hàng
  const cancelButton = (
    <Button danger icon={<DeleteOutlined />} disabled={busy} onClick={onCancelTicket} style={{ alignSelf: 'flex-start' }}>
      {t('revise.cancelTicket')}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={
          <Space wrap>
            <span style={{ fontFamily: token.fontFamilyCode }}>{ticket.ticketCode}</span>
            <span>· {t('screens.SCR-55')}</span>
            <TicketStatusTag status={ticket.status} />
          </Space>
        }
        description={t('detail.formVersion', { name: ticket.form.formName, version: ticket.form.version })}
      />
      <Flex vertical gap={token.margin}>
        <RevisionBanner ticket={ticket} request={request} />
        <FormErrorAlert error={generalError} />
        <SectionCard title={t('compose.content')}>
          <Flex vertical gap={token.margin}>
            <ErrorSummary fields={invalidFields} onJump={jumpTo} />
            <DynamicForm
              fields={ticket.fields}
              form={form}
              disabled={busy}
              initialValues={initialValues}
              onFieldChange={() => setDirty(true)}
              labelExtra={(field) => <ChangedMark field={field} current={watched[field.fieldKey] as TicketValue | undefined} previous={ticket.values} />}
              renderFileField={(field) => (
                <TicketFileField field={field} disabled={busy} onRemoveSaved={(attachmentId) => deleteAttachment.mutateAsync({ id: ticket.id, attachmentId })} />
              )}
            />
          </Flex>
        </SectionCard>
        <RevisionPathBox ticket={ticket} values={watched} />
        {isPhone ? cancelButton : null}
        <FormActions stickyOnPhone>
          {isPhone ? null : cancelButton}
          {/* "Thoát" thay "Huỷ" — nằm cạnh nút Huỷ đơn nên dễ hiểu nhầm là huỷ cả đơn */}
          <Button disabled={busy} onClick={() => leaveTo(detailPath)}>
            {t('revise.exit')}
          </Button>
          <Button disabled={busy} loading={busy && saveDraft.isPending} onClick={() => void onSaveDraft()}>
            {t('compose.saveDraft')}
          </Button>
          <Button type="primary" disabled={busy} loading={resubmit.isPending} onClick={() => void onResubmit()}>
            {t('revise.resubmit')}
          </Button>
        </FormActions>
      </Flex>
      <UnsavedChangesDialog
        open={leaveTarget !== null}
        saving={busy}
        onSaveAndLeave={() =>
          void runBusy(async () => {
            const target = leaveTarget;
            const isSaved = await persist();
            if (isSaved && target) {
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

/** Trang hiệu chỉnh và gửi lại một đơn (`tickets/:ticketId/revise`). */
export function TicketRevisePage() {
  const { t } = useTranslation('f_ticket');
  const params = useParams<{ ticketId: string }>();
  const ticketId = parseId(params.ticketId);
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const userId = useSessionStore((state) => state.user?.id);
  const ticketQuery = useTicket(ticketId);
  const timeline = useTicketTimeline(ticketId, null);
  const ticket = ticketQuery.data;
  const isCreator = ticket !== undefined && ticket.creator.id === userId;
  const isRevisable = ticket?.status === 'REVISION_REQUESTED';
  const request = [...(timeline.data ?? [])].reverse().find((entry) => entry.action === 'REQUEST_REVISION');
  // Đang tự rời trang sau khi gửi lại / huỷ đơn — dữ liệu đơn nạp lại với trạng thái mới không được coi là "đã bị đổi"
  const leavingRef = useRef(false);

  // Không phải người gửi → không đủ quyền; đơn không còn chờ hiệu chỉnh → về trang chi tiết kèm câu báo
  useEffect(() => {
    if (ticketId === null) goToStatusPage('not-found');
    else if (ticket && !isCreator) goToStatusPage('forbidden');
    else if (ticket && !isRevisable && !leavingRef.current) {
      notifier.show({ code: 'MSG-104', params: { trangThai: t(`status.${ticket.status}`) } });
      navigate(screenPath('SCR-54', { ticketId: ticket.id }), { replace: true });
    }
  }, [ticketId, ticket, isCreator, isRevisable, navigate, screenPath, t]);

  // Đang rời trang thì giữ biểu mẫu tới khi chuyển xong, kể cả khi đơn đã đổi trạng thái
  const isReady = ticket !== undefined && isCreator && (isRevisable || leavingRef.current) && timeline.data !== undefined;
  return (
    <PageContainer>
      <QueryStateView isLoading={false} error={ticketQuery.error ?? timeline.error} onRetry={() => void ticketQuery.refetch()}>
        {isReady ? <ReviseEditor
            key={ticket.id}
            ticket={ticket}
            request={request}
            onLeaving={(isLeaving) => {
              leavingRef.current = isLeaving;
            }}
          /> : <Skeleton active />}
      </QueryStateView>
    </PageContainer>
  );
}
