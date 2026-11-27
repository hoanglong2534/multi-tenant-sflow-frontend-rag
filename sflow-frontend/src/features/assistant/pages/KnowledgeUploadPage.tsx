/**
 * Trang Tải lên và phân quyền tài liệu, hai chế độ theo địa chỉ trang. Chế độ tải lên: chọn hoặc kéo tối đa 10 tệp một
 * lượt, mỗi tệp được kiểm loại thật và dung lượng ngay khi chọn, có tên sửa được, tiến trình và kết quả riêng — tệp lỗi
 * không chặn tệp khác; một phạm vi được đọc áp cho cả lượt. Chế độ sửa (có khoá tài liệu): sửa tên, mô tả, phạm vi (thu hẹp
 * phạm vi phải xác nhận) và thay tệp — bản cũ vẫn dùng được tới khi bản mới xử lý xong.
 */
import { CheckCircleFilled, CloseCircleFilled, CloseOutlined, LoadingOutlined, ReloadOutlined } from '@ant-design/icons';
import { Alert, App, Button, Flex, Form, Input, Progress, Skeleton, theme, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { FileDropInput } from '@/components/upload/FileDropInput';
import { MultiFileDropInput } from '@/components/upload/MultiFileDropInput';
import type { MsgCode } from '@/config/messages';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';
import { goToStatusPage } from '@/lib/api/errorHandler';
import { useDirectoryDepartmentTree, useDirectoryRoles } from '@/lib/directory/orgDirectoryQueries';
import { currentLanguage } from '@/lib/i18n/i18n';
import {
  DOC_DESCRIPTION_MAX,
  DOC_NAME_MAX,
  DOC_NAME_MIN,
  KNOWLEDGE_EXTENSIONS,
  KNOWLEDGE_MAX_BATCH_BYTES,
  KNOWLEDGE_MAX_FILE_BYTES,
  KNOWLEDGE_MAX_FILES,
  KNOWLEDGE_MAX_PDF_PAGES,
  docNameFromFile,
  inspectKnowledgeFile,
  type KnowledgeFileInspection,
} from '@/lib/knowledge/fileRules';
import type { MessageParams } from '@/types/common';
import type { DirectoryDepartment } from '@/types/directory';
import { formatBytes } from '@/utils/format/number';
import { BYTES_PER_MB } from '@/utils/file/fileSize';

import { refreshKnowledge, useKnowledgeDocument, useKnowledgeList, useReplaceFile, useSaveDocument, useUploadDocument } from '../api/knowledgeQueries';
import { ScopeFields, type ScopeFormValues } from '../components/ScopeFields';
import type { KnowledgeDetail, KnowledgeScopeInput, KnowledgeSummary } from '../types/knowledge';
import { isNarrowing, isSameScope, toScopeInput } from '../utils/knowledgeScope';
import { isBusy } from '../utils/knowledgeStatus';

const MB_PER_GB = 1024;
/** Bề rộng ô tên tài liệu trên dòng tệp. */
const NAME_INPUT_WIDTH = 340;
/** Danh sách loại tệp nhận, dạng chữ cho câu báo — ví dụ "PDF, DOCX, TXT, XLSX". */
const TYPE_LIST = KNOWLEDGE_EXTENSIONS.map((extension) => extension.slice(1).toUpperCase()).join(', ');

/** Một câu báo kèm tham số. */
interface Problem {
  /** Mã câu báo. */
  code: MsgCode;
  /** Tham số điền vào câu báo. */
  params: MessageParams;
}

/** Một dòng tệp của lượt tải. */
interface UploadRow {
  /** Khoá dòng. */
  key: string;
  /** Tệp đã chọn. */
  file: File;
  /** Tên tài liệu, điền sẵn từ tên tệp. */
  docName: string;
  /** Mô tả. */
  description: string;
  /** Ô mô tả đang mở. */
  showDescription: boolean;
  /** Kết quả kiểm tệp: đang kiểm · hợp lệ · bị loại. */
  check: 'checking' | 'ready' | 'invalid';
  /** Lý do bị loại khi kiểm. */
  problem: Problem | null;
  /** Giai đoạn tải: chưa tải · đang tải · đã nhận · lỗi. */
  phase: 'idle' | 'uploading' | 'done' | 'failed';
  /** Phần trăm đã tải. */
  progress: number;
  /** Lỗi máy chủ trả khi tải. */
  error: unknown;
}

/** `true` khi tên tài liệu đủ độ dài. */
function isValidName(name: string): boolean {
  const length = name.trim().length;
  return length >= DOC_NAME_MIN && length <= DOC_NAME_MAX;
}

/** Câu báo cho một tệp bị loại khi kiểm. */
function problemOf(t: TFunction, file: File, inspection: KnowledgeFileInspection): Problem | null {
  if (inspection.issue === null) return null;
  if (inspection.issue === 'PAGES') {
    return { code: 'MSG-120', params: { tenTep: file.name, soTrangHoacSoDong: t('i_assistant:upload.pageCount', { n: inspection.pageCount ?? 0 }) } };
  }
  return {
    code: 'MSG-84',
    params: { danhSachDuoi: TYPE_LIST, n: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB, duoiThat: inspection.actualExtension, kichThuocThat: (file.size / BYTES_PER_MB).toFixed(1) },
  };
}

/** Câu báo của một lỗi máy chủ trên dòng tệp. */
function ErrorLine({ error }: { error: unknown }) {
  if (isAppError(error)) return <MessageText code={error.code ?? 'MSG-59'} params={error.params} serverMessage={error.serverMessage} />;
  return <MessageText code="MSG-59" />;
}

/** Lượng dung lượng còn lại của gói, MB; `null` = không giới hạn. */
function storageLeftMb(summary: KnowledgeSummary | undefined): number | null {
  if (!summary || summary.storageLimitMb === null) return null;
  return summary.storageLimitMb - summary.storageUsedMb;
}

/** Câu báo hết dung lượng của gói. */
function storageProblem(summary: KnowledgeSummary): Problem {
  return { code: 'MSG-41', params: { tenGoi: summary.packageName, hanMuc: (summary.storageLimitMb ?? 0) / MB_PER_GB, hienTai: (summary.storageUsedMb / MB_PER_GB).toFixed(2) } };
}

/** Câu báo kho đã chạm trần số đoạn, hoặc `null` khi còn chỗ. */
function chunkProblem(summary: KnowledgeSummary | undefined): Problem | null {
  if (!summary || summary.chunkLimit === null || summary.chunkUsed < summary.chunkLimit) return null;
  return { code: 'MSG-121', params: { hienTai: summary.chunkUsed, tran: summary.chunkLimit, tenGoi: summary.packageName, tenTaiLieu: '…', soDoan: 0 } };
}

/** Props của `FileRowView`. */
interface FileRowViewProps {
  /** Dòng tệp đang hiện. */
  row: UploadRow;
  /** Đã bấm tải ít nhất một lần — từ đó mới báo tên chưa hợp lệ. */
  showNameError: boolean;
  /** Gọi khi sửa tên, mô tả hay phạm vi của dòng. */
  onChange: (patch: Partial<UploadRow>) => void;
  /** Gọi khi bỏ tệp khỏi danh sách. */
  onRemove: () => void;
  /** Gọi khi bấm tải lại tệp vừa lỗi. */
  onRetry: () => void;
}

/** Một dòng tệp: biểu tượng kết quả, ô tên, dung lượng, tiến trình hoặc lý do lỗi, nút bỏ / thử lại, ô mô tả. */
function FileRowView({ row, showNameError, onChange, onRemove, onRetry }: FileRowViewProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const isLocked = row.phase === 'uploading' || row.phase === 'done';
  const hasError = row.check === 'invalid' || row.phase === 'failed';
  const nameInvalid = showNameError && row.check === 'ready' && !isValidName(row.docName);

  let icon = <LoadingOutlined aria-label={t('upload.checking')} />;
  if (row.check === 'ready' && row.phase !== 'failed') icon = <CheckCircleFilled style={{ color: token.colorSuccess }} aria-hidden />;
  if (hasError) icon = <CloseCircleFilled style={{ color: token.colorError }} aria-hidden />;

  return (
    <Flex
      vertical
      gap={token.marginXS}
      data-testid="upload-row"
      style={{ padding: token.paddingSM, border: `1px solid ${hasError ? token.colorError : token.colorBorderSecondary}`, borderRadius: token.borderRadius }}
    >
      <Flex align="center" gap={token.marginSM} wrap>
        {icon}
        {row.check === 'invalid' ? (
          <Typography.Text style={{ width: NAME_INPUT_WIDTH }}>{row.file.name}</Typography.Text>
        ) : (
          <Input
            aria-label={t('upload.docName', { file: row.file.name })}
            value={row.docName}
            maxLength={DOC_NAME_MAX}
            status={nameInvalid ? 'error' : undefined}
            disabled={isLocked}
            onChange={(event) => onChange({ docName: event.target.value })}
            style={{ width: NAME_INPUT_WIDTH }}
          />
        )}
        <Typography.Text type="secondary" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {formatBytes(row.file.size, currentLanguage())}
        </Typography.Text>
        {row.phase === 'uploading' || row.phase === 'done' ? (
          <Progress percent={row.progress} size="small" style={{ width: 160, marginBottom: 0 }} aria-label={t('upload.progress', { file: row.file.name })} />
        ) : null}
        {row.check === 'ready' && !isLocked ? (
          <Button size="small" type="link" onClick={() => onChange({ showDescription: !row.showDescription })}>
            {t('upload.descriptionToggle')}
          </Button>
        ) : null}
        {row.phase === 'failed' ? (
          <Button size="small" icon={<ReloadOutlined />} onClick={onRetry}>
            {t('upload.retry')}
          </Button>
        ) : null}
        {!isLocked ? <Button size="small" type="text" icon={<CloseOutlined />} aria-label={t('upload.remove', { file: row.file.name })} onClick={onRemove} /> : null}
      </Flex>
      {nameInvalid ? <Typography.Text type="danger">{t('upload.nameRule', { min: DOC_NAME_MIN, max: DOC_NAME_MAX })}</Typography.Text> : null}
      {row.problem ? (
        <Typography.Text type="danger" data-testid="upload-row-problem">
          <MessageText code={row.problem.code} params={row.problem.params} />
        </Typography.Text>
      ) : null}
      {row.phase === 'failed' ? (
        <Typography.Text type="danger" data-testid="upload-row-error">
          <ErrorLine error={row.error} />
        </Typography.Text>
      ) : null}
      {row.showDescription && !isLocked ? (
        <Input.TextArea
          aria-label={t('upload.descriptionFor', { file: row.file.name })}
          value={row.description}
          maxLength={DOC_DESCRIPTION_MAX}
          showCount
          autoSize={{ minRows: 2, maxRows: 5 }}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      ) : null}
    </Flex>
  );
}

/** Chế độ tải lên nhiều tệp. */
function UploadMode() {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [form] = Form.useForm<ScopeFormValues>();
  const upload = useUploadDocument();
  const summaryQuery = useKnowledgeList({ page: 0, size: 1 });
  const summary = summaryQuery.data?.summary;
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const [uploading, setUploading] = useState<{ current: number; total: number } | null>(null);
  const [receivedCount, setReceivedCount] = useState(0);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const keySeed = useRef(0);

  const updateRow = (key: string, patch: Partial<UploadRow>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const activeRows = rows.filter((row) => row.phase !== 'done');
  const totalBytes = activeRows.reduce((sum, row) => sum + row.file.size, 0);
  const isBatchTooLarge = totalBytes > KNOWLEDGE_MAX_BATCH_BYTES;
  const leftMb = storageLeftMb(summary);
  const isStorageShort = leftMb !== null && totalBytes / BYTES_PER_MB > leftMb;
  const isStorageFull = leftMb !== null && leftMb <= 0;
  const chunkFull = chunkProblem(summary);
  const pendingRows = rows.filter((row) => row.check === 'ready' && row.phase !== 'done');
  const canSubmit = pendingRows.length > 0 && !isBatchTooLarge && !isStorageShort && !uploading;
  const hasUnsent = rows.some((row) => row.phase !== 'done');

  /** Thêm tệp vừa chọn: giữ tối đa 10 tệp, kiểm từng tệp theo nội dung thật. */
  const addFiles = (files: File[]) => {
    const room = Math.max(0, KNOWLEDGE_MAX_FILES - activeRows.length);
    if (files.length > room) notify.show({ code: 'MSG-118' });
    const accepted = files.slice(0, room);
    const added = accepted.map((file): UploadRow => {
      keySeed.current += 1;
      return { key: `file-${keySeed.current}`, file, docName: docNameFromFile(file.name), description: '', showDescription: false, check: 'checking', problem: null, phase: 'idle', progress: 0, error: null };
    });
    setRows((current) => [...current, ...added]);
    for (const row of added) {
      void inspectKnowledgeFile(row.file, row.file.name).then((inspection) => {
        const problem = problemOf(t, row.file, inspection);
        updateRow(row.key, { check: problem ? 'invalid' : 'ready', problem });
      });
    }
  };

  /** Tải lần lượt các tệp hợp lệ chưa nhận; tệp lỗi không dừng tệp khác. @returns `true` khi mọi tệp đều đã nhận. */
  const submit = async (): Promise<boolean> => {
    setTriedSubmit(true);
    const scope = await form.validateFields().catch(() => null);
    if (!scope) return false;
    const queue = rows.filter((row) => row.check === 'ready' && row.phase !== 'done');
    if (queue.some((row) => !isValidName(row.docName))) return false;
    let received = 0;
    for (const [index, row] of queue.entries()) {
      setUploading({ current: index + 1, total: queue.length });
      updateRow(row.key, { phase: 'uploading', progress: 0, error: null });
      const meta = {
        docName: row.docName.trim(),
        description: row.description.trim() || null,
        scopeType: scope.scopeType,
        scopeDeptId: scope.scopeType === 'DEPARTMENT' ? (scope.scopeDeptId ?? null) : null,
        scopeRoleId: scope.scopeType === 'ROLE' ? (scope.scopeRoleId ?? null) : null,
      };
      try {
        await upload.mutateAsync({ file: row.file, meta, onProgress: (progress) => updateRow(row.key, { progress }) });
        updateRow(row.key, { phase: 'done', progress: 100 });
        received += 1;
      } catch (error) {
        updateRow(row.key, { phase: 'failed', error });
      }
    }
    setUploading(null);
    if (received > 0) {
      setReceivedCount((current) => current + received);
      void refreshKnowledge();
    }
    return received === queue.length;
  };

  /** Tải lại một tệp vừa lỗi. */
  const retryRow = (key: string) => {
    updateRow(key, { phase: 'idle', error: null });
    void submit();
  };

  const leave = () => navigate(screenPath('SCR-61'));
  const cancel = () => (hasUnsent ? setLeaveOpen(true) : leave());

  let submitLabel = t('upload.submit', { n: pendingRows.length });
  if (uploading) submitLabel = t('upload.uploading', { k: uploading.current, n: uploading.total });
  const blockedProblem = chunkFull ?? (isStorageFull && summary ? storageProblem(summary) : null);

  return (
    <Flex vertical gap={token.marginMD}>
      {receivedCount > 0 ? (
        <Alert
          type="success"
          showIcon
          data-testid="upload-received"
          message={<MessageText code="MSG-132" params={{ n: receivedCount }} />}
          action={<TransitionLink to={screenPath('SCR-61')}>{t('upload.viewLibrary')}</TransitionLink>}
        />
      ) : null}
      <SectionCard title={t('upload.filesTitle')}>
        <Flex vertical gap={token.marginSM}>
          {blockedProblem ? <Alert type="error" showIcon message={<MessageText code={blockedProblem.code} params={blockedProblem.params} />} /> : null}
          <MultiFileDropInput
            id="knowledge-files"
            onAdd={addFiles}
            extensions={KNOWLEDGE_EXTENSIONS}
            disabled={blockedProblem !== null || uploading !== null}
            title={t('upload.dropTitle')}
            hint={t('upload.dropHint', { types: TYPE_LIST, fileMb: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB, files: KNOWLEDGE_MAX_FILES, batchMb: KNOWLEDGE_MAX_BATCH_BYTES / BYTES_PER_MB, pages: KNOWLEDGE_MAX_PDF_PAGES })}
          />
          {activeRows.length > 0 ? (
            <Typography.Text type={isBatchTooLarge ? 'danger' : 'secondary'} data-testid="upload-total">
              {t('upload.total', { n: activeRows.length, size: formatBytes(totalBytes, currentLanguage()), max: KNOWLEDGE_MAX_BATCH_BYTES / BYTES_PER_MB })}
            </Typography.Text>
          ) : null}
          {isBatchTooLarge ? <Alert type="error" showIcon message={<MessageText code="MSG-119" params={{ tong: (totalBytes / BYTES_PER_MB).toFixed(1) }} />} /> : null}
          {isStorageShort && !isStorageFull && summary ? (
            <Alert type="error" showIcon message={<MessageText code={storageProblem(summary).code} params={storageProblem(summary).params} />} />
          ) : null}
          {rows.map((row) => (
            <FileRowView
              key={row.key}
              row={row}
              showNameError={triedSubmit}
              onChange={(patch) => updateRow(row.key, patch)}
              onRemove={() => setRows((current) => current.filter((candidate) => candidate.key !== row.key))}
              onRetry={() => retryRow(row.key)}
            />
          ))}
        </Flex>
      </SectionCard>
      <SectionCard>
        <Form<ScopeFormValues> form={form} layout="vertical" initialValues={{ scopeType: 'ALL' }} requiredMark={false}>
          <ScopeFields label={t('upload.scopeTitle')} disabled={uploading !== null} />
        </Form>
      </SectionCard>
      <Flex justify="flex-end" gap={token.marginSM}>
        <Button onClick={cancel} disabled={uploading !== null}>
          {t('common:action.cancel')}
        </Button>
        <Button type="primary" disabled={!canSubmit} loading={uploading !== null} onClick={() => void submit()}>
          {submitLabel}
        </Button>
      </Flex>
      <UnsavedChangesDialog
        open={leaveOpen}
        saving={uploading !== null}
        onStay={() => setLeaveOpen(false)}
        onLeave={leave}
        onSaveAndLeave={() => {
          void submit().then((allReceived) => (allReceived ? leave() : setLeaveOpen(false)));
        }}
      />
    </Flex>
  );
}

/** Tìm tên đơn vị trong cây. */
function departmentName(tree: readonly DirectoryDepartment[], id: number | null | undefined): string {
  for (const node of tree) {
    if (node.id === id) return node.deptName;
    const below = departmentName(node.children, id);
    if (below) return below;
  }
  return '';
}

/** Giá trị biểu mẫu của chế độ sửa. */
interface EditFormValues extends ScopeFormValues {
  /** Tên tài liệu. */
  docName: string;
  /** Mô tả ngắn; bỏ trống được. */
  description?: string | null;
}

/** Khối thay tệp: chọn một tệp mới, kiểm theo nội dung thật, tải lên và xử lý lại. */
function ReplaceFileSection({ document, onReplaced }: { document: KnowledgeDetail; onReplaced: () => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const notify = useNotify();
  const [searchParams] = useSearchParams();
  const replace = useReplaceFile();
  const [file, setFile] = useState<File | undefined>();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [progress, setProgress] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);
  const busy = isBusy(document);
  const openedForReplace = searchParams.get('replace') === '1';

  useEffect(() => {
    if (openedForReplace) sectionRef.current?.scrollIntoView({ block: 'center' });
  }, [openedForReplace]);

  const choose = (chosen: File | undefined) => {
    setFile(chosen);
    setProblem(null);
    replace.reset();
    if (!chosen) return;
    void inspectKnowledgeFile(chosen, chosen.name).then((inspection) => setProblem(problemOf(t, chosen, inspection)));
  };

  const submit = () => {
    if (!file) return;
    setProgress(0);
    replace.mutate(
      { id: document.id, file, onProgress: setProgress },
      {
        onSuccess: () => {
          notify.show({ code: 'MSG-132', params: { n: 1 } });
          onReplaced();
        },
      },
    );
  };

  return (
    <div ref={sectionRef} id="replace-file">
      <SectionCard title={t('edit.replaceTitle')}>
        <Flex vertical gap={token.marginSM}>
          <Typography.Text type="secondary">{t('edit.replaceHint')}</Typography.Text>
          <FileDropInput
            id="knowledge-replace-file"
            value={file}
            onChange={choose}
            onReject={(_reason, rejected) => {
              setFile(undefined);
              setProblem({ code: 'MSG-84', params: { danhSachDuoi: TYPE_LIST, n: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB, duoiThat: rejected.name.split('.').pop() ?? '?', kichThuocThat: (rejected.size / BYTES_PER_MB).toFixed(1) } });
            }}
            extensions={KNOWLEDGE_EXTENSIONS}
            maxBytes={KNOWLEDGE_MAX_FILE_BYTES}
            disabled={busy || replace.isPending}
            title={t('upload.dropTitleOne')}
            hint={t('upload.dropHintOne', { types: TYPE_LIST, fileMb: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB, pages: KNOWLEDGE_MAX_PDF_PAGES })}
          />
          {problem ? <Alert type="error" showIcon message={<MessageText code={problem.code} params={problem.params} />} /> : null}
          {replace.error ? <Alert type="error" showIcon message={<ErrorLine error={replace.error} />} /> : null}
          {replace.isPending ? <Progress percent={progress} size="small" /> : null}
          <Flex justify="flex-end">
            <Button type="primary" disabled={!file || problem !== null || busy} loading={replace.isPending} onClick={submit}>
              {t('edit.replaceSubmit')}
            </Button>
          </Flex>
        </Flex>
      </SectionCard>
    </div>
  );
}

/** Chế độ sửa một tài liệu. */
function EditMode({ document }: { document: KnowledgeDetail }) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [form] = Form.useForm<EditFormValues>();
  const save = useSaveDocument();
  const applyFieldErrors = useServerFieldErrors(form);
  const departments = useDirectoryDepartmentTree();
  const roles = useDirectoryRoles();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const busy = isBusy(document);
  const detailPath = screenPath('SCR-67', { documentId: document.id });
  const initialScope = toScopeInput(document.scope);

  /** Tên phạm vi mới để điền vào câu hỏi xác nhận thu hẹp. */
  const scopeName = (scope: KnowledgeScopeInput) => {
    if (scope.scopeType === 'DEPARTMENT') return t('scope.departmentName', { name: departmentName(departments.data ?? [], scope.scopeDeptId) });
    if (scope.scopeType === 'ROLE') return t('scope.roleName', { name: roles.data?.find((role) => role.id === scope.scopeRoleId)?.roleName ?? '' });
    return t('scope.ALL');
  };

  /** Lưu phần đã đổi; thu hẹp phạm vi thì hỏi xác nhận trước. @returns `true` khi lưu xong hoặc không có gì để lưu. */
  const submit = async (): Promise<boolean> => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return false;
    const info = { docName: values.docName.trim(), description: values.description?.trim() || null };
    const infoChanged = info.docName !== document.docName || info.description !== document.description;
    const nextScope: KnowledgeScopeInput = {
      scopeType: values.scopeType,
      scopeDeptId: values.scopeType === 'DEPARTMENT' ? (values.scopeDeptId ?? null) : null,
      scopeRoleId: values.scopeType === 'ROLE' ? (values.scopeRoleId ?? null) : null,
    };
    const scopeChanged = !isSameScope(initialScope, nextScope);
    if (!infoChanged && !scopeChanged) {
      navigate(detailPath);
      return true;
    }
    if (scopeChanged && isNarrowing(initialScope, nextScope, departments.data ?? [])) {
      const confirmed = await modal.confirm({
        title: t('edit.narrowTitle'),
        content: <MessageText code="MSG-131" params={{ tenTaiLieu: document.docName, phamViMoi: scopeName(nextScope) }} />,
        okText: t('edit.narrowConfirm'),
        cancelText: t('common:action.cancel'),
      });
      if (!confirmed) return false;
    }
    try {
      await save.mutateAsync({ id: document.id, info: infoChanged ? info : null, scope: scopeChanged ? nextScope : null });
    } catch (error) {
      // Lỗi chung hiện ở đầu biểu mẫu qua `save.error`; lỗi từng ô hiện ngay dưới ô
      applyFieldErrors(error);
      return false;
    }
    navigate(detailPath);
    return true;
  };

  const cancel = () => (form.isFieldsTouched() ? setLeaveOpen(true) : navigate(detailPath));

  return (
    <Flex vertical gap={token.marginMD}>
      {busy ? <Alert type="info" showIcon message={<MessageText code="MSG-136" params={{ tenTaiLieu: document.docName }} />} /> : null}
      <SectionCard title={t('edit.infoTitle')}>
        <Form<EditFormValues>
          form={form}
          layout="vertical"
          disabled={busy}
          initialValues={{ docName: document.docName, description: document.description, scopeType: initialScope.scopeType, scopeDeptId: initialScope.scopeDeptId, scopeRoleId: initialScope.scopeRoleId }}
        >
          <FormErrorAlert error={save.error} />
          <Form.Item name="docName" label={t('edit.docName')} extra={t('edit.docNameHint')} rules={[{ required: true, whitespace: true, min: DOC_NAME_MIN, max: DOC_NAME_MAX, message: t('upload.nameRule', { min: DOC_NAME_MIN, max: DOC_NAME_MAX }) }]}>
            <Input maxLength={DOC_NAME_MAX} />
          </Form.Item>
          <Form.Item name="description" label={t('edit.descriptionLabel')}>
            <Input.TextArea maxLength={DOC_DESCRIPTION_MAX} showCount autoSize={{ minRows: 2, maxRows: 6 }} />
          </Form.Item>
          <ScopeFields label={t('edit.scopeTitle')} disabled={busy} />
          <Flex justify="flex-end" gap={token.marginSM} style={{ marginTop: token.marginMD }}>
            <Button onClick={cancel} disabled={false}>
              {t('common:action.cancel')}
            </Button>
            <Button type="primary" loading={save.isPending} onClick={() => void submit()}>
              {t('common:action.save')}
            </Button>
          </Flex>
        </Form>
      </SectionCard>
      <ReplaceFileSection document={document} onReplaced={() => navigate(detailPath)} />
      <UnsavedChangesDialog
        open={leaveOpen}
        saving={save.isPending}
        onStay={() => setLeaveOpen(false)}
        onLeave={() => navigate(detailPath)}
        onSaveAndLeave={() => {
          void submit().then((saved) => {
            if (!saved) setLeaveOpen(false);
          });
        }}
      />
    </Flex>
  );
}

/** Đọc khoá tài liệu trên địa chỉ trang; `null` khi đang ở chế độ tải lên. `undefined` khi khoá sai dạng. */
function readDocumentId(raw: string | undefined): number | null | undefined {
  if (raw === undefined) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

/** Trang Tải lên và phân quyền tài liệu. */
export function KnowledgeUploadPage() {
  const { t } = useTranslation('i_assistant');
  const { documentId: rawId } = useParams<{ documentId: string }>();
  const documentId = readDocumentId(rawId);
  const documentQuery = useKnowledgeDocument(documentId ?? null);
  const loadError = documentQuery.error;

  useEffect(() => {
    if (documentId === undefined) goToStatusPage('not-found');
    else if (isAppError(loadError) && loadError.status === 404) goToStatusPage('not-found', loadError);
  }, [documentId, loadError]);

  if (documentId === null) {
    return (
      <PageContainer>
        <PageHeader title={t('upload.title')} description={t('upload.description')} />
        <UploadMode />
      </PageContainer>
    );
  }
  const document = documentQuery.data;
  return (
    <PageContainer>
      <PageHeader title={document ? t('edit.title', { name: document.docName }) : t('common:screens.SCR-62')} description={t('edit.description')} />
      {document ? <EditMode key={document.id} document={document} /> : <Skeleton active />}
    </PageContainer>
  );
}
