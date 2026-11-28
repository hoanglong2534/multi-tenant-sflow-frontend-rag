/**
 * Chế độ tải lên của trang Tải lên và phân quyền tài liệu: chọn hoặc kéo tối đa 10 tệp một lượt, mỗi tệp được kiểm
 * ngay khi chọn, có tên sửa được, tiến trình và kết quả riêng — tệp lỗi không chặn tệp khác; một phạm vi được đọc áp cho
 * cả lượt.
 */
import {
  CheckCircleFilled,
  CloseCircleFilled,
  CloseOutlined,
  LoadingOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Alert, Button, Flex, Form, Input, Progress, theme, Typography } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { SectionCard } from '@/components/page/SectionCard';
import { MultiFileDropInput } from '@/components/upload/MultiFileDropInput';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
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
} from '@/lib/knowledge/fileRules';
import { formatBytes } from '@/utils/format/number';
import { BYTES_PER_MB } from '@/utils/file/fileSize';

import { refreshKnowledge, useKnowledgeList, useUploadDocument } from '../api/knowledgeQueries';
import { ScopeFields, type ScopeFormValues } from './ScopeFields';
import {
  TYPE_LIST,
  type Problem,
  isValidName,
  problemOf,
  storageLeftMb,
  storageProblem,
  chunkProblem,
} from '../utils/uploadChecks';
import { ErrorLine } from './UploadErrorLine';

/** Bề rộng ô tên tài liệu trên dòng tệp. */
const NAME_INPUT_WIDTH = 340;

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
  if (row.check === 'ready' && row.phase !== 'failed')
    icon = <CheckCircleFilled style={{ color: token.colorSuccess }} aria-hidden />;
  if (hasError) icon = <CloseCircleFilled style={{ color: token.colorError }} aria-hidden />;

  return (
    <Flex
      vertical
      gap={token.marginXS}
      data-testid="upload-row"
      style={{
        padding: token.paddingSM,
        border: `1px solid ${hasError ? token.colorError : token.colorBorderSecondary}`,
        borderRadius: token.borderRadius,
      }}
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
          <Progress
            percent={row.progress}
            size="small"
            style={{ width: 160, marginBottom: 0 }}
            aria-label={t('upload.progress', { file: row.file.name })}
          />
        ) : null}
        {row.check === 'ready' && !isLocked ? (
          <Button
            size="small"
            type="link"
            onClick={() => onChange({ showDescription: !row.showDescription })}
          >
            {t('upload.descriptionToggle')}
          </Button>
        ) : null}
        {row.phase === 'failed' ? (
          <Button size="small" icon={<ReloadOutlined />} onClick={onRetry}>
            {t('upload.retry')}
          </Button>
        ) : null}
        {!isLocked ? (
          <Button
            size="small"
            type="text"
            icon={<CloseOutlined />}
            aria-label={t('upload.remove', { file: row.file.name })}
            onClick={onRemove}
          />
        ) : null}
      </Flex>
      {nameInvalid ? (
        <Typography.Text type="danger">
          {t('upload.nameRule', { min: DOC_NAME_MIN, max: DOC_NAME_MAX })}
        </Typography.Text>
      ) : null}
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
export function UploadMode() {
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

  const updateRow = (key: string, patch: Partial<UploadRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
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
      return {
        key: `file-${keySeed.current}`,
        file,
        docName: docNameFromFile(file.name),
        description: '',
        showDescription: false,
        check: 'checking',
        problem: null,
        phase: 'idle',
        progress: 0,
        error: null,
      };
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
        await upload.mutateAsync({
          file: row.file,
          meta,
          onProgress: (progress) => updateRow(row.key, { progress }),
        });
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
          {blockedProblem ? (
            <Alert
              type="error"
              showIcon
              message={<MessageText code={blockedProblem.code} params={blockedProblem.params} />}
            />
          ) : null}
          <MultiFileDropInput
            id="knowledge-files"
            onAdd={addFiles}
            extensions={KNOWLEDGE_EXTENSIONS}
            disabled={blockedProblem !== null || uploading !== null}
            title={t('upload.dropTitle')}
            hint={t('upload.dropHint', {
              types: TYPE_LIST,
              fileMb: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB,
              files: KNOWLEDGE_MAX_FILES,
              batchMb: KNOWLEDGE_MAX_BATCH_BYTES / BYTES_PER_MB,
              pages: KNOWLEDGE_MAX_PDF_PAGES,
            })}
          />
          {activeRows.length > 0 ? (
            <Typography.Text type={isBatchTooLarge ? 'danger' : 'secondary'} data-testid="upload-total">
              {t('upload.total', {
                n: activeRows.length,
                size: formatBytes(totalBytes, currentLanguage()),
                max: KNOWLEDGE_MAX_BATCH_BYTES / BYTES_PER_MB,
              })}
            </Typography.Text>
          ) : null}
          {isBatchTooLarge ? (
            <Alert
              type="error"
              showIcon
              message={
                <MessageText code="MSG-119" params={{ tong: (totalBytes / BYTES_PER_MB).toFixed(1) }} />
              }
            />
          ) : null}
          {isStorageShort && !isStorageFull && summary ? (
            <Alert
              type="error"
              showIcon
              message={
                <MessageText code={storageProblem(summary).code} params={storageProblem(summary).params} />
              }
            />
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
        <Form<ScopeFormValues>
          form={form}
          layout="vertical"
          initialValues={{ scopeType: 'ALL' }}
          requiredMark={false}
        >
          <ScopeFields label={t('upload.scopeTitle')} disabled={uploading !== null} />
        </Form>
      </SectionCard>
      <Flex justify="flex-end" gap={token.marginSM}>
        <Button onClick={cancel} disabled={uploading !== null}>
          {t('common:action.cancel')}
        </Button>
        <Button
          type="primary"
          disabled={!canSubmit}
          loading={uploading !== null}
          onClick={() => void submit()}
        >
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
