/**
 * Trang Kho tri thức: toàn bộ tài liệu nội bộ để trợ lý ảo tra cứu và trích dẫn, kèm số liệu đầu trang (tài liệu theo trạng
 * thái, số đoạn so với trần của gói, lượt hỏi trong tháng). Lọc theo trạng thái, giai đoạn, phạm vi, loại tệp; từ đây tải
 * tài liệu lên, sửa, thay tệp, xử lý lại, tải tệp gốc, xoá. Bảng tự làm mới mỗi 5 giây khi còn tài liệu đang xử lý.
 * Dữ liệu lấy qua hook ở knowledgeQueries.ts.
 */
import { MoreOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, App, Button, Checkbox, Dropdown, Flex, Select, Tag, theme, Tooltip, Typography, type MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ColumnToggle } from '@/components/data-table/ColumnToggle';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { DisabledReason } from '@/components/feedback/DisabledReason';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { UsageBar } from '@/components/status/UsageBar';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { currentLanguage } from '@/lib/i18n/i18n';
import { DOC_SCOPE_TYPES, DOC_STATUSES, KNOWLEDGE_FILE_TYPES, KNOWLEDGE_STAGES } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatBytes, formatNumber } from '@/utils/format/number';

import { useDeleteDocument, useDownloadDocument, useKnowledgeList, useReindexDocument } from '../api/knowledgeQueries';
import { DocumentStatus, FailureText, ScopeTag, UsageWarningBanners } from '../components/KnowledgeBits';
import type { KnowledgeRow, KnowledgeSummary } from '../types/knowledge';
import { canReindex, isBusy, usagePercent } from '../utils/knowledgeStatus';
import { usageWarnings } from '../utils/usageWarnings';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', status: 'list', stage: 'list', scopeType: 'list', fileType: 'list', flagged: 'text' } as const;
/** Giá trị trên địa chỉ trang khi bật "chỉ tài liệu có cảnh báo". */
const FLAGGED_ON = '1';
const VECTOR_COLUMN = 'vectorCollection';
const INDEXED_AT_COLUMN = 'indexedAt';
const FILTER_WIDTH = 180;
/** Bề rộng tối đa của tên, mô tả và dòng phụ dưới tên. */
const NAME_WIDTH = 280;

/** Giữ lại các giá trị trên địa chỉ trang có trong danh sách hợp lệ, bỏ giá trị lạ. */
function pick<T extends string>(values: string[], allowed: readonly T[]): T[] {
  return values.filter((value): value is T => (allowed as readonly string[]).includes(value));
}

/** Dải số liệu đầu trang: tài liệu theo trạng thái, số đoạn so với trần, lượt hỏi trong tháng. */
function SummaryStrip({ summary }: { summary: KnowledgeSummary }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const chunkPercent = usagePercent(summary.chunkUsed, summary.chunkLimit);
  const callPercent = usagePercent(summary.aiCallUsed, summary.aiCallLimit);
  const callLimitText = summary.aiCallLimit === null ? t('knowledge.unlimited') : formatNumber(summary.aiCallLimit, language);
  return (
    <Flex vertical gap={token.marginSM} data-testid="knowledge-summary">
      <Typography.Text strong>
        {t('knowledge.summaryCounts', { total: summary.total, indexed: summary.indexed, processing: summary.processing, failed: summary.failed })}
      </Typography.Text>
      <div style={{ maxWidth: 520 }}>
        <UsageBar
          label={t('knowledge.chunks')}
          usedText={formatNumber(summary.chunkUsed, language)}
          limitText={summary.chunkLimit === null ? null : formatNumber(summary.chunkLimit, language)}
          percent={chunkPercent}
          unlimitedText={t('knowledge.unlimited')}
          overText={t('knowledge.over')}
        />
      </div>
      <Flex gap={token.marginMD} align="center" wrap>
        <Typography.Text>
          {t('knowledge.calls')}:{' '}
          {summary.usesOwnKey ? (
            <Typography.Text type="secondary">{t('knowledge.ownKey')}</Typography.Text>
          ) : (
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatNumber(summary.aiCallUsed, language)} / {callLimitText}
              {callPercent !== null ? ` · ${callPercent}%` : null}
            </span>
          )}
        </Typography.Text>
        <TransitionLink to={screenPath('SCR-69')}>{t('knowledge.viewUsage')}</TransitionLink>
      </Flex>
    </Flex>
  );
}

/** Ô tên tài liệu: liên kết mở chi tiết, mô tả một dòng, loại tệp, số đoạn và dung lượng, cảnh báo đoạn nghi vấn, lý do lỗi. */
function NameCell({ row }: { row: KnowledgeRow }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const sizeText = formatBytes(row.fileSize, language);
  const sizeLine = row.status === 'INDEXED' && row.chunkCount !== null ? t('knowledge.chunkAndSize', { n: formatNumber(row.chunkCount, language), size: sizeText }) : sizeText;
  // Loại tệp nằm ở dòng phụ thay vì cột riêng để bảng vừa màn 1280 px
  const detailLine = `${row.fileType} · ${sizeLine}`;
  const small = { fontSize: token.fontSizeSM, maxWidth: NAME_WIDTH };
  return (
    <Flex vertical style={{ maxWidth: NAME_WIDTH }}>
      <TransitionLink to={screenPath('SCR-67', { documentId: row.id })} shared>
        {row.docName}
      </TransitionLink>
      {row.description ? (
        <Typography.Text type="secondary" ellipsis style={small}>
          {row.description}
        </Typography.Text>
      ) : null}
      <Typography.Text type="secondary" style={small}>
        {detailLine}
        {row.replacement ? (
          <Tag color="processing" style={{ marginInlineStart: token.marginXS }}>
            {t('knowledge.replacing')}
          </Tag>
        ) : null}
      </Typography.Text>
      {row.flaggedChunkCount > 0 ? (
        <Tooltip title={<MessageText code="MSG-129" params={{ n: row.flaggedChunkCount }} />}>
          <Typography.Text style={{ ...small, color: token.colorWarning }} data-testid="flagged-chunks">
            <WarningOutlined aria-hidden /> {t('knowledge.flagged', { n: row.flaggedChunkCount })}
          </Typography.Text>
        </Tooltip>
      ) : null}
      {row.failure ? (
        <Tooltip title={<FailureText failure={row.failure} />}>
          <Typography.Text type="danger" ellipsis style={small} data-testid="failure-reason">
            {t(`failureShort.${row.failure.reason}`)}
          </Typography.Text>
        </Tooltip>
      ) : null}
    </Flex>
  );
}

/** Ô tải lên: thời điểm tải lên, người nạp ở dòng dưới. */
function UploadedCell({ row }: { row: KnowledgeRow }) {
  const { token } = theme.useToken();
  return (
    <Flex vertical>
      <span style={{ whiteSpace: 'nowrap' }}>{formatDateTime(row.createdAt)}</span>
      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
        {row.uploadedBy.name}
      </Typography.Text>
    </Flex>
  );
}

/** Ô trạng thái, kèm nút Xử lý lại khi tài liệu lỗi gỡ được bằng chạy lại. */
function StatusCell({ row }: { row: KnowledgeRow }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const reindex = useReindexDocument();
  return (
    <Flex vertical gap={token.marginXXS} align="flex-start">
      <DocumentStatus status={row.status} progress={row.progress} />
      {canReindex(row) ? (
        <Button size="small" loading={reindex.isPending} onClick={() => reindex.mutate(row.id)}>
          {t('action.reindex')}
        </Button>
      ) : null}
    </Flex>
  );
}

/** Menu thao tác của một dòng: sửa, thay tệp, xử lý lại, tải tệp gốc, xoá — các mục đổi dữ liệu khoá khi đang xử lý. */
function RowActions({ row }: { row: KnowledgeRow }) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const reindex = useReindexDocument();
  const download = useDownloadDocument();
  const remove = useDeleteDocument();
  const busy = isBusy(row);
  const busyReason = <MessageText code="MSG-136" params={{ tenTaiLieu: row.docName }} />;
  /** Nhãn mục menu: khoá thì kèm chú giải vì sao. */
  const lockedLabel = (label: string) => (busy ? <DisabledReason reason={busyReason}>{label}</DisabledReason> : label);
  const editPath = screenPath('SCR-62', { documentId: row.id });

  const confirmDelete = () =>
    modal.confirm({
      title: t('knowledge.deleteTitle'),
      content: <MessageText code="MSG-130" params={{ tenTaiLieu: row.docName, soDoan: formatNumber(row.chunkCount ?? 0, currentLanguage()) }} />,
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () => remove.mutateAsync(row.id).then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('knowledge.deletedName', { name: row.docName }) } })),
    });

  const items: MenuProps['items'] = [
    { key: 'edit', label: lockedLabel(t('action.edit')), disabled: busy, onClick: () => navigate(editPath) },
    { key: 'replace', label: lockedLabel(t('action.replaceFile')), disabled: busy, onClick: () => navigate(`${editPath}?replace=1`) },
  ];
  if (canReindex(row)) items.push({ key: 'reindex', label: t('action.reindex'), onClick: () => reindex.mutate(row.id) });
  items.push({ key: 'download', label: t('action.download'), onClick: () => download.mutate({ id: row.id, fileName: row.fileName }) });
  items.push({ key: 'delete', label: lockedLabel(t('common:action.delete')), danger: !busy, disabled: busy, onClick: confirmDelete });

  return (
    <Dropdown menu={{ items }} trigger={['click']}>
      <Button size="small" icon={<MoreOutlined />} aria-label={t('knowledge.more', { name: row.docName })} loading={remove.isPending || download.isPending} />
    </Dropdown>
  );
}

/** Các cột của bảng tài liệu. */
function buildColumns(t: TFunction, visibleOptional: string[]): ColumnsType<KnowledgeRow> {
  const columns: ColumnsType<KnowledgeRow> = [
    { key: 'docName', title: t('knowledge.column.document'), sorter: true, render: (_value, row) => <NameCell row={row} /> },
    { key: 'scope', title: t('knowledge.column.scope'), width: 150, render: (_value, row) => <ScopeTag scope={row.scope} /> },
    { key: 'status', title: t('knowledge.column.status'), sorter: true, width: 170, render: (_value, row) => <StatusCell row={row} /> },
    {
      key: 'chunkCount',
      title: t('knowledge.column.chunks'),
      sorter: true,
      align: 'right',
      render: (_value, row) => (row.chunkCount === null ? '—' : formatNumber(row.chunkCount, currentLanguage())),
    },
    { key: 'createdAt', title: t('knowledge.column.createdAt'), sorter: true, render: (_value, row) => <UploadedCell row={row} /> },
  ];
  if (visibleOptional.includes(INDEXED_AT_COLUMN)) {
    columns.push({ key: INDEXED_AT_COLUMN, title: t('knowledge.column.indexedAt'), render: (_value, row) => (row.indexedAt ? formatDateTime(row.indexedAt) : '—') });
  }
  if (visibleOptional.includes(VECTOR_COLUMN)) {
    columns.push({ key: VECTOR_COLUMN, title: t('knowledge.column.vectorCollection'), render: (_value, row) => <Typography.Text code>{row.vectorCollection}</Typography.Text> });
  }
  columns.push({ key: 'actions', title: t('knowledge.column.actions'), fixed: 'right', render: (_value, row) => <RowActions row={row} /> });
  return columns;
}

/** Nút mở trang tải tài liệu; khoá kèm lý do khi kho đã chạm trần số đoạn hoặc hết dung lượng gói. */
function UploadButton({ summary }: { summary: KnowledgeSummary | undefined }) {
  const { t } = useTranslation('i_assistant');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const button = (disabled: boolean) => (
    <Button type="primary" disabled={disabled} onClick={() => navigate(screenPath('SCR-62'))}>
      {t('knowledge.upload')}
    </Button>
  );
  if (!summary) return button(false);
  const chunkFull = summary.chunkLimit !== null && summary.chunkUsed >= summary.chunkLimit;
  if (chunkFull) {
    const params = { hienTai: formatNumber(summary.chunkUsed, language), tran: formatNumber(summary.chunkLimit ?? 0, language), tenGoi: summary.packageName, tenTaiLieu: '…', soDoan: 0 };
    return <DisabledReason reason={<MessageText code="MSG-121" params={params} />}>{button(true)}</DisabledReason>;
  }
  const storageFull = summary.storageLimitMb !== null && summary.storageUsedMb >= summary.storageLimitMb;
  if (storageFull) {
    const params = { tenGoi: summary.packageName, hanMuc: (summary.storageLimitMb ?? 0) / 1024, hienTai: (summary.storageUsedMb / 1024).toFixed(2) };
    return <DisabledReason reason={<MessageText code="MSG-41" params={params} />}>{button(true)}</DisabledReason>;
  }
  return button(false);
}

/** Trang Kho tri thức. */
export function KnowledgeBasePage() {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const params = useTableParams(FILTERS);
  const [sort, setSort] = useState<string | undefined>();
  const [visibleOptional, setVisibleOptional] = useState<string[]>([]);
  const statuses = pick(params.filters.status, DOC_STATUSES);
  const stages = pick(params.filters.stage, KNOWLEDGE_STAGES);
  const scopeTypes = pick(params.filters.scopeType, DOC_SCOPE_TYPES);
  const fileTypes = pick(params.filters.fileType, KNOWLEDGE_FILE_TYPES);
  const flaggedOnly = params.filters.flagged === FLAGGED_ON;
  const list = useKnowledgeList({
    page: params.page,
    size: params.size,
    q: params.filters.q,
    status: statuses,
    stage: stages,
    scopeType: scopeTypes,
    fileType: fileTypes,
    flaggedOnly,
    sort: sort ? [sort] : undefined,
  });
  const summary = list.data?.summary;
  const isEmptyLibrary = !params.isFiltered && summary?.total === 0;
  const warnings = summary ? usageWarnings(summary) : [];

  const chips: FilterChip[] = [];
  if (params.filters.q) chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  if (statuses.length > 0) chips.push({ key: 'status', label: statuses.map((value) => t(`status.${value}`)).join(', '), onRemove: () => params.setFilters({ status: undefined }) });
  if (stages.length > 0) chips.push({ key: 'stage', label: stages.map((value) => t(`stage.${value}`)).join(', '), onRemove: () => params.setFilters({ stage: undefined }) });
  if (scopeTypes.length > 0) chips.push({ key: 'scopeType', label: scopeTypes.map((value) => t(`scope.${value}`)).join(', '), onRemove: () => params.setFilters({ scopeType: undefined }) });
  if (fileTypes.length > 0) chips.push({ key: 'fileType', label: fileTypes.join(', '), onRemove: () => params.setFilters({ fileType: undefined }) });
  if (flaggedOnly) chips.push({ key: 'flagged', label: t('knowledge.flaggedOnly'), onRemove: () => params.setFilters({ flagged: undefined }) });

  /** Ô chọn nhiều của thanh lọc. */
  const multiSelect = <T extends string>(key: keyof typeof FILTERS, label: string, value: T[], options: { value: T; label: string }[]) => (
    <Select<T[]>
      mode="multiple"
      optionFilterProp="label"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(values) => params.setFilters({ [key]: values })}
      options={options}
      style={{ minWidth: FILTER_WIDTH }}
      maxTagCount="responsive"
    />
  );

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-61')} description={t('knowledge.description')} extra={<UploadButton summary={summary} />} />
      <Flex vertical gap={token.marginMD}>
        {summary ? (
          <SectionCard>
            <SummaryStrip summary={summary} />
          </SectionCard>
        ) : null}
        {summary ? <UsageWarningBanners warnings={warnings} packageName={summary.packageName} link={{ to: screenPath('SCR-69'), label: t('knowledge.viewUsage') }} /> : null}
        {summary && summary.failed > 0 ? (
          <Alert
            type="error"
            showIcon
            data-testid="failed-banner"
            message={t('knowledge.failedBanner', { n: summary.failed })}
            action={
              <Button size="small" onClick={() => params.setFilters({ status: ['FAILED'] })}>
                {t('knowledge.showFailed')}
              </Button>
            }
          />
        ) : null}
        <SectionCard>
          {isEmptyLibrary ? (
            <EmptyState
              description={t('knowledge.emptyIntro')}
              action={
                <Button type="primary" onClick={() => navigate(screenPath('SCR-62'))}>
                  {t('knowledge.upload')}
                </Button>
              }
            />
          ) : (
            <>
              <FilterBar chips={chips} onClearAll={params.clearFilters}>
                <SearchInput
                  value={params.filters.q ?? ''}
                  onSearch={(q) => params.setFilters({ q: q || undefined })}
                  placeholder={t('knowledge.searchPlaceholder')}
                  ariaLabel={t('knowledge.searchPlaceholder')}
                />
                {multiSelect('status', t('knowledge.filter.status'), statuses, DOC_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })))}
                {multiSelect('stage', t('knowledge.filter.stage'), stages, KNOWLEDGE_STAGES.map((value) => ({ value, label: t(`stage.${value}`) })))}
                {multiSelect('scopeType', t('knowledge.filter.scope'), scopeTypes, DOC_SCOPE_TYPES.map((value) => ({ value, label: t(`scope.${value}`) })))}
                {multiSelect('fileType', t('knowledge.filter.fileType'), fileTypes, KNOWLEDGE_FILE_TYPES.map((value) => ({ value, label: value })))}
                <Checkbox checked={flaggedOnly} onChange={(event) => params.setFilters({ flagged: event.target.checked ? FLAGGED_ON : undefined })}>
                  {t('knowledge.flaggedOnly')}
                </Checkbox>
                <ColumnToggle
                  columns={[
                    { key: INDEXED_AT_COLUMN, label: t('knowledge.column.indexedAt') },
                    { key: VECTOR_COLUMN, label: t('knowledge.column.vectorCollection') },
                  ]}
                  visible={visibleOptional}
                  onChange={setVisibleOptional}
                />
              </FilterBar>
              <ServerTable<KnowledgeRow>
                staggerRows
                rowKey="id"
                size="middle"
                columns={buildColumns(t, visibleOptional)}
                page={list.data}
                // Tự làm mới mỗi 5 giây không bật vòng quay — chỉ khi đổi bộ lọc, đổi trang
                loading={list.isFetching && (list.isPlaceholderData || list.isLoading)}
                error={list.error}
                onRetry={() => void list.refetch()}
                onPageChange={params.setPage}
                onSortChange={setSort}
                emptyText={t('knowledge.empty')}
                isFiltered={params.isFiltered}
                onClearFilters={params.clearFilters}
                scroll={{ x: 'max-content' }}
              />
            </>
          )}
        </SectionCard>
      </Flex>
    </PageContainer>
  );
}
