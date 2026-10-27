/**
 * Trang Chi tiết tài liệu tri thức: thông tin và phạm vi được đọc, tiến trình năm giai đoạn đánh chỉ mục (đọc chữ, chia
 * đoạn, nhúng, ghi chỉ mục, kích hoạt), lần thử, lý do lỗi kèm cách gỡ, bản tệp mới đang thay, lịch sử các lần thử và danh
 * sách đoạn đã chia (tìm, lọc đoạn bị gắn cờ, mở xem toàn văn). Tự làm mới mỗi 5 giây khi tài liệu đang xử lý.
 */
import { ClockCircleOutlined, LoadingOutlined, MoreOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, App, Button, Checkbox, Descriptions, Dropdown, Flex, Skeleton, Steps, Table, Tag, theme, Tooltip, Typography, type MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { SearchInput } from '@/components/data-table/SearchInput';
import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag, type StatusTone } from '@/components/status/StatusTag';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';
import { goToStatusPage } from '@/lib/api/errorHandler';
import { currentLanguage } from '@/lib/i18n/i18n';
import { KNOWLEDGE_STAGES, type DocStatus } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatBytes, formatNumber } from '@/utils/format/number';

import { useDeleteDocument, useDownloadDocument, useKnowledgeChunks, useKnowledgeDocument, useReindexDocument } from '../api/knowledgeQueries';
import { DocumentStatus, FailureText, ScopeTag } from '../components/KnowledgeBits';
import type { KnowledgeChunk, KnowledgeDetail, KnowledgeFailure, KnowledgeProgress, KnowledgeRun, KnowledgeRunResult } from '../types/knowledge';
import { canReindex, isBusy, isBusyStatus } from '../utils/knowledgeStatus';

/** Số đoạn mỗi trang của danh sách đoạn. */
const CHUNK_PAGE_SIZE = 50;
/** Số ký tự đầu của đoạn hiện trên dòng; toàn văn hiện khi mở dòng. */
const CHUNK_PREVIEW_CHARS = 200;
/** Sắc thái nhãn kết quả của một lần thử. */
const RUN_RESULT_TONE: Record<KnowledgeRunResult, StatusTone> = { RUNNING: 'info', WAITING: 'warning', SUCCESS: 'success', RETRY: 'warning', FAILED: 'error' };

/** Trạng thái và tiến trình đang theo dõi: của bản tệp mới khi đang thay tệp, không thì của tài liệu. */
function trackedProgress(document: KnowledgeDetail): { status: DocStatus; progress: KnowledgeProgress; failure: KnowledgeFailure | null } {
  if (document.replacement) return { status: document.replacement.status, progress: document.replacement.progress, failure: document.replacement.failure };
  return { status: document.status, progress: document.progress, failure: document.failure };
}

/** Trạng thái từng bước của chuỗi năm giai đoạn. */
function stepStatus(status: DocStatus, progress: KnowledgeProgress, stageIndex: number): 'wait' | 'process' | 'finish' | 'error' {
  if (status === 'INDEXED') return 'finish';
  const currentIndex = progress.stage ? KNOWLEDGE_STAGES.indexOf(progress.stage) : -1;
  if (currentIndex < 0) return 'wait';
  if (stageIndex < currentIndex) return 'finish';
  if (stageIndex > currentIndex) return 'wait';
  return status === 'FAILED' ? 'error' : 'process';
}

/** Lần thử gần nhất đã dừng giữa chừng — lý do của nó là "lần trước dừng vì …". */
function lastStoppedRun(runs: KnowledgeRun[], forReplacement: boolean): KnowledgeRun | undefined {
  return runs.find((run) => run.forReplacement === forReplacement && (run.result === 'RETRY' || run.result === 'FAILED'));
}

/** Khối tiến trình năm giai đoạn, lần thử, lý do lần trước, giờ tự thử lại. */
function ProgressSection({ document }: { document: KnowledgeDetail }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const { status, progress } = trackedProgress(document);
  const isWaitingRetry = progress.nextRetryAt !== null;
  const isQueued = status === 'UPLOADED' && progress.stage === null;
  const previous = lastStoppedRun(document.runs, document.replacement !== null);
  const title = document.replacement ? t('document.progressNewTitle') : t('document.progressTitle');
  const extra = progress.attempt > 0 ? <Typography.Text>{t('progress.attempt', { attempt: progress.attempt, max: progress.maxAttempts })}</Typography.Text> : null;

  const items = KNOWLEDGE_STAGES.map((stage, index) => {
    const state = stepStatus(status, progress, index);
    let icon: JSX.Element | undefined;
    if (state === 'process') icon = isWaitingRetry ? <ClockCircleOutlined /> : <LoadingOutlined />;
    return { title: t(`stage.${stage}`), status: state, icon };
  });

  return (
    <div data-testid="progress-section">
      <SectionCard title={title} extra={extra}>
        <Flex vertical gap={token.marginSM}>
          <Steps size="small" items={items} />
          {isQueued ? <Typography.Text type="secondary">{t('document.queued')}</Typography.Text> : null}
          {isWaitingRetry && previous?.reason ? (
            <Typography.Text data-testid="retry-info">
              {t('document.lastStopped', { reason: t(`runReason.${previous.reason}`) })} {t('document.retryAt', { time: formatDateTime(progress.nextRetryAt ?? '') })}
            </Typography.Text>
          ) : null}
        </Flex>
      </SectionCard>
    </div>
  );
}

/** Khối lỗi theo loại lỗi, kèm cách gỡ: bản quét thì chỉ thay tệp, vượt trần thì xem mức dùng, hết lượt thử thì xử lý lại. */
function FailureSection({ document, failure, onReplace }: { document: KnowledgeDetail; failure: KnowledgeFailure; onReplace: () => void }) {
  const { t } = useTranslation('i_assistant');
  const screenPath = useTenantScreenPath();
  const reindex = useReindexDocument();
  let action: JSX.Element | null = null;
  if (failure.reason === 'SCANNED') {
    action = (
      <Button size="small" onClick={onReplace}>
        {t('action.replaceFile')}
      </Button>
    );
  } else if (failure.reason === 'CHUNK_LIMIT') {
    action = <TransitionLink to={screenPath('SCR-69')}>{t('knowledge.viewUsage')}</TransitionLink>;
  } else if (canReindex(document) && document.failure === failure) {
    action = (
      <Button size="small" type="primary" loading={reindex.isPending} onClick={() => reindex.mutate(document.id)}>
        {t('action.reindex')}
      </Button>
    );
  }
  return <Alert type="error" showIcon data-testid="failure-section" message={<FailureText failure={failure} />} action={action} />;
}

/** Khối thông tin chung của tài liệu. */
function InfoSection({ document }: { document: KnowledgeDetail }) {
  const { t } = useTranslation('i_assistant');
  const language = currentLanguage();
  const needsReindex = document.indexVersion !== null && document.indexVersion !== document.currentIndexVersion;
  const fileLine = [document.fileType, formatBytes(document.fileSize, language), document.pageCount ? t('document.pages', { n: document.pageCount }) : null].filter(Boolean).join(' · ');
  return (
    <SectionCard>
      <Descriptions column={2} size="small" styles={{ label: { width: 160 } }}>
        <Descriptions.Item label={t('document.descriptionLabel')} span={2}>
          {document.description ?? <Typography.Text type="secondary">{t('document.noDescription')}</Typography.Text>}
        </Descriptions.Item>
        <Descriptions.Item label={t('document.file')}>{fileLine}</Descriptions.Item>
        <Descriptions.Item label={t('document.scope')}>
          <ScopeTag scope={document.scope} />
        </Descriptions.Item>
        <Descriptions.Item label={t('document.uploaded')}>{t('document.uploadedBy', { name: document.uploadedBy.name, time: formatDateTime(document.createdAt) })}</Descriptions.Item>
        <Descriptions.Item label={t('document.status')}>
          <DocumentStatus status={document.status} progress={document.progress} />
        </Descriptions.Item>
        <Descriptions.Item label={t('document.chunks')}>{document.chunkCount === null ? '—' : formatNumber(document.chunkCount, language)}</Descriptions.Item>
        <Descriptions.Item label={t('document.indexedAt')}>{document.indexedAt ? formatDateTime(document.indexedAt) : '—'}</Descriptions.Item>
        <Descriptions.Item label={t('document.indexVersion')}>
          {document.indexVersion ? (
            <Flex gap={8} align="center" wrap>
              <Typography.Text code>{document.indexVersion}</Typography.Text>
              {needsReindex ? (
                <Tooltip title={t('document.needsReindexHint', { current: document.currentIndexVersion })}>
                  <Tag color="warning">{t('document.needsReindex')}</Tag>
                </Tooltip>
              ) : null}
            </Flex>
          ) : (
            '—'
          )}
        </Descriptions.Item>
        <Descriptions.Item label={t('document.vectorCollection')}>
          <Typography.Text code>{document.vectorCollection}</Typography.Text>
        </Descriptions.Item>
      </Descriptions>
    </SectionCard>
  );
}

/** Khối "đang thay tệp": bản đang dùng và bản mới đang xử lý. */
function ReplacementSection({ document }: { document: KnowledgeDetail }) {
  const { t } = useTranslation('i_assistant');
  const replacement = document.replacement;
  if (!replacement) return null;
  const language = currentLanguage();
  const rows = [
    { key: 'current', label: t('document.currentVersion'), fileName: document.fileName, size: document.fileSize, status: document.status, progress: document.progress },
    { key: 'next', label: t('document.newVersion'), fileName: replacement.fileName, size: replacement.fileSize, status: replacement.status, progress: replacement.progress },
  ];
  return (
    <SectionCard title={t('document.replacingTitle')}>
      <Flex vertical gap={8} data-testid="replacement-section">
        <Typography.Text type="secondary">{t('document.replacingHint')}</Typography.Text>
        <Table
          size="small"
          pagination={false}
          rowKey="key"
          dataSource={rows}
          columns={[
            { key: 'label', title: t('document.version'), dataIndex: 'label' },
            { key: 'fileName', title: t('document.file'), dataIndex: 'fileName' },
            { key: 'size', title: t('document.size'), render: (_value, row) => formatBytes(row.size, language) },
            { key: 'status', title: t('document.status'), render: (_value, row) => <DocumentStatus status={row.status} progress={row.progress} /> },
          ]}
        />
        {replacement.failure ? <FailureText failure={replacement.failure} /> : null}
      </Flex>
    </SectionCard>
  );
}

/** Các cột của bảng lịch sử xử lý. */
function historyColumns(t: TFunction): ColumnsType<KnowledgeRun> {
  return [
    {
      key: 'attempt',
      title: t('document.history.attempt'),
      render: (_value, run) => (
        <Flex gap={4} align="center">
          {t('document.history.attemptN', { n: run.attempt })}
          {run.forReplacement ? <Tag>{t('document.newVersion')}</Tag> : null}
        </Flex>
      ),
    },
    { key: 'startedAt', title: t('document.history.startedAt'), render: (_value, run) => formatDateTime(run.startedAt) },
    { key: 'endedAt', title: t('document.history.endedAt'), render: (_value, run) => (run.endedAt ? formatDateTime(run.endedAt) : '…') },
    { key: 'stoppedStage', title: t('document.history.stoppedStage'), render: (_value, run) => (run.stoppedStage ? t(`stage.${run.stoppedStage}`) : '—') },
    { key: 'result', title: t('document.history.result'), render: (_value, run) => <StatusTag tone={RUN_RESULT_TONE[run.result]}>{t(`runResult.${run.result}`)}</StatusTag> },
    { key: 'reason', title: t('document.history.reason'), render: (_value, run) => (run.reason ? t(`runReason.${run.reason}`) : '—') },
  ];
}

/** Các cột của danh sách đoạn; `warningColor` tô dấu cảnh báo của đoạn bị gắn cờ. */
function chunkColumns(t: TFunction, warningColor: string): ColumnsType<KnowledgeChunk> {
  return [
    {
      key: 'seq',
      title: '#',
      width: 72,
      render: (_value, chunk) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {chunk.flagged ? <WarningOutlined style={{ color: warningColor }} aria-label={t('document.chunkFlagged')} /> : null} {chunk.seq}
        </span>
      ),
    },
    { key: 'position', title: t('document.chunkPosition'), width: 220, render: (_value, chunk) => chunk.position ?? '—' },
    { key: 'page', title: t('document.chunkPage'), width: 72, render: (_value, chunk) => chunk.page ?? '—' },
    {
      key: 'content',
      title: t('document.chunkContent'),
      render: (_value, chunk) => (chunk.content.length > CHUNK_PREVIEW_CHARS ? `${chunk.content.slice(0, CHUNK_PREVIEW_CHARS)}…` : chunk.content),
    },
  ];
}

/** Khối danh sách đoạn: tìm trong đoạn, lọc đoạn bị gắn cờ, mở một dòng để xem toàn văn. */
function ChunkSection({ document, flaggedOnly, onFlaggedChange }: { document: KnowledgeDetail; flaggedOnly: boolean; onFlaggedChange: (value: boolean) => void }) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const isIndexed = document.status === 'INDEXED';
  const revision = isIndexed ? (document.indexedAt ?? document.createdAt) : null;
  const chunks = useKnowledgeChunks(document.id, { page, size: CHUNK_PAGE_SIZE, q: q || undefined, flaggedOnly }, revision);
  const total = document.chunkCount ?? 0;

  const extra = isIndexed ? (
    <Flex gap={token.marginSM} align="center" wrap>
      <SearchInput
        value={q}
        onSearch={(value) => {
          setQ(value);
          setPage(0);
        }}
        placeholder={t('document.chunkSearch')}
        ariaLabel={t('document.chunkSearch')}
      />
      <Checkbox
        checked={flaggedOnly}
        onChange={(event) => {
          onFlaggedChange(event.target.checked);
          setPage(0);
        }}
      >
        {t('document.flaggedOnly')}
      </Checkbox>
    </Flex>
  ) : null;

  return (
    <SectionCard title={t('document.chunksTitle', { n: formatNumber(total, currentLanguage()) })} extra={extra}>
      {!isIndexed ? (
        <Typography.Text type="secondary">{t('document.chunksPending')}</Typography.Text>
      ) : (
        <QueryStateView isLoading={chunks.isLoading} error={chunks.error} onRetry={() => void chunks.refetch()}>
          <Table<KnowledgeChunk>
            size="small"
            rowKey="seq"
            data-testid="chunk-table"
            columns={chunkColumns(t, token.colorWarning)}
            dataSource={chunks.data?.items ?? []}
            loading={chunks.isFetching}
            locale={{ emptyText: t('document.chunksEmpty') }}
            expandable={{ expandRowByClick: true, expandedRowRender: (chunk) => <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{chunk.content}</Typography.Paragraph> }}
            pagination={
              chunks.data && chunks.data.meta.totalElements > CHUNK_PAGE_SIZE
                ? { current: page + 1, pageSize: CHUNK_PAGE_SIZE, total: chunks.data.meta.totalElements, showSizeChanger: false, onChange: (next) => setPage(next - 1) }
                : false
            }
          />
        </QueryStateView>
      )}
    </SectionCard>
  );
}

/** Nút Sửa, Thay tệp và menu thao tác khác ở đầu trang. */
function HeaderActions({ document, onReplace }: { document: KnowledgeDetail; onReplace: () => void }) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const reindex = useReindexDocument();
  const download = useDownloadDocument();
  const remove = useDeleteDocument();
  const busy = isBusy(document);
  const busyReason = <MessageText code="MSG-136" params={{ tenTaiLieu: document.docName }} />;
  /** Nút có thể bị khoá khi tài liệu đang xử lý — khoá thì kèm chú giải vì sao. */
  const lockable = (button: JSX.Element) => (busy ? <DisabledReason reason={busyReason}>{button}</DisabledReason> : button);

  const confirmDelete = () =>
    modal.confirm({
      title: t('knowledge.deleteTitle'),
      content: <MessageText code="MSG-130" params={{ tenTaiLieu: document.docName, soDoan: formatNumber(document.chunkCount ?? 0, currentLanguage()) }} />,
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        remove.mutateAsync(document.id).then(() => {
          notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('knowledge.deletedName', { name: document.docName }) } });
          navigate(screenPath('SCR-61'));
        }),
    });

  const items: MenuProps['items'] = [];
  if (canReindex(document)) items.push({ key: 'reindex', label: t('action.reindex'), onClick: () => reindex.mutate(document.id) });
  items.push({ key: 'download', label: t('action.download'), onClick: () => download.mutate({ id: document.id, fileName: document.fileName }) });
  items.push({ key: 'delete', label: busy ? <DisabledReason reason={busyReason}>{t('common:action.delete')}</DisabledReason> : t('common:action.delete'), danger: !busy, disabled: busy, onClick: confirmDelete });

  return (
    <Flex gap={8}>
      {lockable(
        <Button disabled={busy} onClick={() => navigate(screenPath('SCR-62', { documentId: document.id }))}>
          {t('action.edit')}
        </Button>,
      )}
      {lockable(
        <Button disabled={busy} onClick={onReplace}>
          {t('action.replaceFile')}
        </Button>,
      )}
      <Dropdown menu={{ items }} trigger={['click']}>
        <Button icon={<MoreOutlined />} aria-label={t('document.more')} loading={remove.isPending || download.isPending || reindex.isPending} />
      </Dropdown>
    </Flex>
  );
}

/** Nội dung trang khi đã có dữ liệu tài liệu. */
function DocumentView({ document }: { document: KnowledgeDetail }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const { failure } = trackedProgress(document);
  const showProgress = isBusyStatus(trackedProgress(document).status) || failure !== null || document.replacement !== null;
  const goReplace = () => navigate(`${screenPath('SCR-62', { documentId: document.id })}?replace=1`);

  return (
    <>
      <PageHeader title={<span data-shared-target="">{document.docName}</span>} extra={<HeaderActions document={document} onReplace={goReplace} />} />
      <Flex vertical gap={token.marginMD}>
        {failure ? <FailureSection document={document} failure={failure} onReplace={goReplace} /> : null}
        {document.status === 'INDEXED' && document.flaggedChunkCount > 0 ? (
          <Alert
            type="warning"
            showIcon
            data-testid="flagged-banner"
            message={<MessageText code="MSG-129" params={{ n: document.flaggedChunkCount }} />}
            action={
              <Button size="small" onClick={() => setFlaggedOnly(true)}>
                {t('document.flaggedOnly')}
              </Button>
            }
          />
        ) : null}
        <InfoSection document={document} />
        {showProgress ? <ProgressSection document={document} /> : null}
        <ReplacementSection document={document} />
        <SectionCard title={t('document.historyTitle')}>
          <Table<KnowledgeRun>
            size="small"
            rowKey={(run) => `${run.forReplacement ? 'r' : 'm'}-${run.attempt}-${run.startedAt}`}
            columns={historyColumns(t)}
            dataSource={document.runs}
            pagination={false}
            locale={{ emptyText: t('document.historyEmpty') }}
            data-testid="history-table"
          />
        </SectionCard>
        <ChunkSection document={document} flaggedOnly={flaggedOnly} onFlaggedChange={setFlaggedOnly} />
      </Flex>
    </>
  );
}

/** Trang Chi tiết tài liệu tri thức. */
export function KnowledgeDocumentPage() {
  const { documentId: rawId } = useParams<{ documentId: string }>();
  const parsedId = Number.parseInt(rawId ?? '', 10);
  const documentId = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  const documentQuery = useKnowledgeDocument(documentId);
  const loadError = documentQuery.error;

  // Khoá sai dạng, tài liệu đã xoá hoặc của doanh nghiệp khác — cùng một trang "không tìm thấy"
  useEffect(() => {
    if (documentId === null) goToStatusPage('not-found');
    else if (isAppError(loadError) && loadError.status === 404) goToStatusPage('not-found', loadError);
  }, [documentId, loadError]);

  return (
    <PageContainer>
      <QueryStateView isLoading={false} error={documentQuery.data ? null : loadError} onRetry={() => void documentQuery.refetch()}>
        {documentQuery.data ? <DocumentView document={documentQuery.data} /> : <Skeleton active />}
      </QueryStateView>
    </PageContainer>
  );
}
