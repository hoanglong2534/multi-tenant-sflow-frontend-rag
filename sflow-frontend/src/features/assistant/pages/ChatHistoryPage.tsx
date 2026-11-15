/**
 * Trang Lịch sử hỏi đáp: các phiên của chính người đăng nhập (kể cả quản trị doanh nghiệp cũng chỉ thấy phiên của mình),
 * tìm trong tiêu đề, câu hỏi và câu trả lời, lọc theo khoảng ngày (mặc định 30 ngày gần nhất, tối đa 12 tháng), 20 phiên
 * mỗi trang. Mở phiên sang trang hỏi đáp để hỏi tiếp; đổi tên tại chỗ; xoá có hỏi xác nhận. Trên điện thoại bảng thành danh
 * sách thẻ phiên, cuộn tới cuối thì tự tải 20 phiên kế thay cho thanh phân trang. Dữ liệu lấy qua chatQueries.ts.
 */
import { DeleteOutlined, DislikeOutlined, EditOutlined, MoreOutlined, RobotOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Flex, Input, Spin, Table, Typography, theme, type TableColumnsType } from 'antd';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { isApiDate, isValidLogRange, LogRangePicker } from '@/components/data-table/LogRangePicker';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { notifier } from '@/components/feedback/notifier';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useLoadMoreOnScroll } from '@/hooks/useLoadMoreOnScroll';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDate, formatRelativeTime, toApiDate } from '@/utils/format/dateTime';

import { useChatSessionFeed, useChatSessions, useDeleteSession, useRenameSession } from '../api/chatQueries';
import type { ChatSessionRow } from '../types/chat';

/** Bộ lọc trên địa chỉ trang: từ khoá, từ ngày, đến ngày. */
const FILTERS = { q: 'text', from: 'text', to: 'text' } as const;
/** Khoảng mặc định: 30 ngày gần nhất, tính cả hôm nay. */
const DEFAULT_RANGE_DAYS = 30;
const DAY_MS = 86_400_000;
/** Độ dài tối đa tiêu đề phiên, ký tự. */
const TITLE_MAX = 255;
/** Số phiên mỗi lần tải thêm của danh sách trên điện thoại. */
const PHONE_BATCH_SIZE = 20;

/** Khoảng ngày mặc định `yyyy-MM-dd` — gọi một lần khi mở trang. */
function defaultRange(today = new Date()): { from: string; to: string } {
  return { from: toApiDate(new Date(today.getTime() - (DEFAULT_RANGE_DAYS - 1) * DAY_MS)), to: toApiDate(today) };
}

/** Ô đổi tên phiên tại chỗ: Enter hoặc rời ô để lưu, Esc để huỷ; rỗng thì báo lỗi ngay dưới ô. */
function RenameInput({ session, onDone }: { session: ChatSessionRow; onDone: () => void }) {
  const { t } = useTranslation('i_assistant');
  const rename = useRenameSession();
  const [value, setValue] = useState(session.title ?? '');
  const [empty, setEmpty] = useState(false);

  const save = async () => {
    const title = value.trim();
    if (title.length === 0) {
      setEmpty(true);
      return;
    }
    if (title !== session.title) await rename.mutateAsync({ id: session.id, title });
    onDone();
  };

  return (
    <Flex vertical gap={2}>
      <Input
        autoFocus
        size="small"
        value={value}
        maxLength={TITLE_MAX}
        status={empty ? 'error' : undefined}
        aria-label={t('history.titleLabel')}
        disabled={rename.isPending}
        onChange={(event) => {
          setValue(event.target.value);
          setEmpty(false);
        }}
        onPressEnter={() => void save()}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onDone();
        }}
      />
      {empty ? <Typography.Text type="danger">{t('history.titleRequired')}</Typography.Text> : null}
    </Flex>
  );
}

/** Ô tiêu đề phiên: liên kết mở phiên kèm câu hỏi đầu, hoặc ô đổi tên khi đang sửa. */
function SessionTitleCell({ session, editing, onEdit }: { session: ChatSessionRow; editing: boolean; onEdit: (id: number | null) => void }) {
  const { t } = useTranslation('i_assistant');
  const screenPath = useTenantScreenPath();
  const { isPhone } = useViewport();
  if (editing) return <RenameInput session={session} onDone={() => onEdit(null)} />;
  const title = session.title ?? t('chat.untitled');
  return (
    <Flex vertical style={{ minWidth: 0 }}>
      <TransitionLink to={`${screenPath('SCR-64')}?session=${session.id}`} data-testid="history-session-link">
        {title}
      </TransitionLink>
      {session.firstQuestion ? (
        <Typography.Text type="secondary" ellipsis={{ tooltip: session.firstQuestion }} style={{ maxWidth: isPhone ? '100%' : 640 }}>
          “{session.firstQuestion}”
        </Typography.Text>
      ) : null}
    </Flex>
  );
}

/** Số câu trả lời bị đánh giá không hữu ích của phiên, màu đỏ; không có thì không vẽ gì. */
function NotHelpfulCount({ session }: { session: ChatSessionRow }) {
  const { t } = useTranslation('i_assistant');
  if (session.notHelpfulCount === 0) return null;
  return (
    <Typography.Text type="danger" aria-label={t('history.notHelpfulCount', { n: session.notHelpfulCount })}>
      <DislikeOutlined /> {session.notHelpfulCount}
    </Typography.Text>
  );
}

/** Nút ⋯ mở menu Đổi tên · Xoá của một phiên. */
function SessionMenu({ session, onEdit, onDelete }: { session: ChatSessionRow; onEdit: (id: number | null) => void; onDelete: (session: ChatSessionRow) => void }) {
  const { t } = useTranslation('i_assistant');
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: [
          { key: 'rename', icon: <EditOutlined />, label: t('history.rename'), onClick: () => onEdit(session.id) },
          { key: 'delete', icon: <DeleteOutlined />, danger: true, label: t('chat.deleteSession'), onClick: () => onDelete(session) },
        ],
      }}
    >
      <Button type="text" icon={<MoreOutlined />} aria-label={t('history.moreFor', { name: session.title ?? t('chat.untitled') })} />
    </Dropdown>
  );
}

/** Thẻ một phiên trên điện thoại: tiêu đề, câu hỏi đầu, thời điểm cập nhật · số câu hỏi · số câu bị chê, nút ⋯. */
function PhoneSessionCard({ session, editing, onEdit, onDelete }: { session: ChatSessionRow; editing: boolean; onEdit: (id: number | null) => void; onDelete: (session: ChatSessionRow) => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const language = currentLanguage();
  return (
    <Flex justify="space-between" align="start" gap={token.marginXS} data-testid="history-session-card">
      <Flex vertical gap={token.marginXXS} style={{ flex: 1, minWidth: 0 }}>
        <SessionTitleCell session={session} editing={editing} onEdit={onEdit} />
        <Flex wrap gap={`0 ${token.marginSM}px`} style={{ fontSize: token.fontSizeSM }}>
          <Typography.Text type="secondary">{formatRelativeTime(session.updatedAt, language)}</Typography.Text>
          <Typography.Text type="secondary">{t('history.questionCount', { n: session.questionCount })}</Typography.Text>
          <NotHelpfulCount session={session} />
        </Flex>
      </Flex>
      <SessionMenu session={session} onEdit={onEdit} onDelete={onDelete} />
    </Flex>
  );
}

/** Các cột của bảng phiên; trên điện thoại chỉ một cột thẻ phiên. */
function useColumns(
  isPhone: boolean,
  editingId: number | null,
  onEdit: (id: number | null) => void,
  onDelete: (session: ChatSessionRow) => void,
): TableColumnsType<ChatSessionRow> {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const language = currentLanguage();
  if (isPhone) {
    return [
      {
        key: 'card',
        title: t('history.column.session'),
        render: (_, session) => <PhoneSessionCard session={session} editing={session.id === editingId} onEdit={onEdit} onDelete={onDelete} />,
      },
    ];
  }
  return [
    {
      key: 'title',
      title: t('history.column.session'),
      render: (_, session) => <SessionTitleCell session={session} editing={session.id === editingId} onEdit={onEdit} />,
    },
    {
      key: 'updatedAt',
      title: t('history.column.updatedAt'),
      width: 220,
      render: (_, session) => (
        <Flex vertical>
          <Typography.Text>{formatRelativeTime(session.updatedAt, language)}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            {t('history.questionCount', { n: session.questionCount })}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      key: 'notHelpful',
      title: t('history.column.notHelpful'),
      width: 150,
      render: (_, session) => <NotHelpfulCount session={session} />,
    },
    {
      key: 'actions',
      width: 56,
      render: (_, session) => <SessionMenu session={session} onEdit={onEdit} onDelete={onDelete} />,
    },
  ];
}

/** Props của `PhoneSessionFeed`. */
interface PhoneSessionFeedProps {
  /** Bộ lọc đang áp (từ khoá, khoảng ngày). */
  query: { q?: string; from?: string; to?: string };
  /** Cột thẻ phiên. */
  columns: TableColumnsType<ChatSessionRow>;
  /** Câu rỗng khi chưa có phiên nào. */
  emptyText: ReactNode;
  /** Đang có bộ lọc khác mặc định — chọn câu "rỗng do bộ lọc". */
  isFiltered: boolean;
  /** Xoá bộ lọc. */
  onClearFilters: () => void;
}

/** Danh sách thẻ phiên trên điện thoại: tải từng lô 20 phiên, cuộn tới cuối thì tự tải lô kế. */
function PhoneSessionFeed({ query, columns, emptyText, isFiltered, onClearFilters }: PhoneSessionFeedProps) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const feed = useChatSessionFeed({ ...query, size: PHONE_BATCH_SIZE });
  const sessions = (feed.data?.pages ?? []).flatMap((page) => page.items);
  const total = feed.data?.pages[0]?.meta.totalElements ?? 0;
  const sentinelRef = useLoadMoreOnScroll<HTMLDivElement>({
    canLoadMore: feed.hasNextPage && !feed.isFetchingNextPage && !feed.isError,
    onLoadMore: () => void feed.fetchNextPage(),
  });

  const filteredEmpty = <EmptyState description={t('common:table.emptyFiltered')} action={<Button onClick={onClearFilters}>{t('common:action.clearFilters')}</Button>} />;
  return (
    <QueryStateView isLoading={feed.isLoading} error={feed.data ? null : feed.error} onRetry={() => void feed.refetch()}>
      <Table<ChatSessionRow>
        rowKey="id"
        size="small"
        showHeader={false}
        // Bảng cố định bề rộng: câu hỏi đầu cắt "…" trong khổ màn thay vì đẩy ô bảng rộng ra quá màn
        tableLayout="fixed"
        columns={columns}
        dataSource={sessions}
        pagination={false}
        locale={{ emptyText: isFiltered ? filteredEmpty : <EmptyState description={emptyText} /> }}
        data-testid="history-feed"
      />
      <div ref={sentinelRef} aria-hidden style={{ height: 1 }} />
      <Flex justify="center" style={{ paddingTop: token.paddingSM }}>
        {feed.isFetchingNextPage ? <Spin size="small" /> : null}
        {/* Lần tải lô kế lỗi thì không tự thử lại liên tục — người dùng bấm để thử lại */}
        {feed.isError && feed.data ? <Button onClick={() => void feed.fetchNextPage()}>{t('common:action.retry')}</Button> : null}
        {!feed.hasNextPage && sessions.length > 0 ? (
          <Typography.Text type="secondary" data-testid="history-feed-end">
            {t('history.allLoaded', { n: total })}
          </Typography.Text>
        ) : null}
      </Flex>
    </QueryStateView>
  );
}

/** Trang Lịch sử hỏi đáp. */
export function ChatHistoryPage() {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const deleteSession = useDeleteSession();
  const { isPhone } = useViewport();
  const [editingId, setEditingId] = useState<number | null>(null);

  // Khoảng mặc định chốt một lần khi mở trang — không trượt theo giờ trong lúc đang xem
  const defaults = useMemo(() => defaultRange(), []);
  const params = useTableParams(FILTERS, { defaults });
  const from = params.filters.from ?? defaults.from;
  const to = params.filters.to ?? defaults.to;
  const q = params.filters.q ?? '';
  const rangeValid = isValidLogRange(from, to);
  const filterQuery = { q: q || undefined, from: rangeValid ? from : undefined, to: rangeValid ? to : undefined };
  // Điện thoại dùng danh sách cuộn để tải thêm, máy tính dùng bảng phân trang — chỉ nạp một trong hai
  const sessions = useChatSessions({ page: params.page, size: params.size, ...filterQuery }, !isPhone);

  const confirmDelete = (session: ChatSessionRow) => {
    const name = session.title ?? t('chat.untitled');
    modal.confirm({
      title: t('chat.deleteTitle'),
      content: t('chat.deleteConfirm', { name }),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: async () => {
        await deleteSession.mutateAsync(session.id);
        notifier.show({ code: 'MSG-03', params: { tenDoiTuong: t('chat.sessionObject', { name }) } });
      },
    });
  };
  const columns = useColumns(isPhone, editingId, setEditingId, confirmDelete);

  const chips: FilterChip[] = [];
  if (q) chips.push({ key: 'q', label: `${t('history.search')}: ${q}`, onRemove: () => params.setFilters({ q: undefined }) });
  if (params.isSet('from') || params.isSet('to')) {
    const range = { from: isApiDate(from) ? formatDate(from) : from, to: isApiDate(to) ? formatDate(to) : to };
    chips.push({ key: 'range', label: t('history.rangeChip', range), onRemove: () => params.setFilters({ from: undefined, to: undefined }) });
  }

  const askButton = (
    <Button type="primary" icon={<RobotOutlined />} onClick={() => navigate(screenPath('SCR-64'))}>
      {t('history.ask')}
    </Button>
  );

  const emptyText = (
    <Flex vertical align="center" gap={token.marginSM}>
      <Typography.Text type="secondary">{t('history.empty')}</Typography.Text>
      {askButton}
    </Flex>
  );

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-68')} description={t('history.description')} extra={askButton} />
      <SectionCard>
        <FilterBar chips={chips} onClearAll={params.clearFilters}>
          <Flex vertical gap={token.marginXXS}>
            <span>{t('history.search')}</span>
            <SearchInput
              value={q}
              onSearch={(value) => params.setFilters({ q: value || undefined })}
              placeholder={t('history.searchPlaceholder')}
              ariaLabel={t('history.search')}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <span id="history-range-filter">{t('history.range')}</span>
            <LogRangePicker ariaLabelledBy="history-range-filter" from={from} to={to} onChange={(nextFrom, nextTo) => params.setFilters({ from: nextFrom, to: nextTo })} />
          </Flex>
        </FilterBar>
        {isPhone ? (
          <PhoneSessionFeed query={filterQuery} columns={columns} emptyText={emptyText} isFiltered={params.isFiltered} onClearFilters={params.clearFilters} />
        ) : (
          <ServerTable<ChatSessionRow>
            rowKey="id"
            size="middle"
            // Cố định bề rộng: cột phiên nhận phần còn lại, câu hỏi đầu cắt "…" thay vì đẩy bảng rộng quá khung ở màn 768 px
            tableLayout="fixed"
            columns={columns}
            page={sessions.data}
            loading={sessions.isFetching}
            error={sessions.error}
            onRetry={() => void sessions.refetch()}
            onPageChange={params.setPage}
            emptyText={emptyText}
            isFiltered={params.isFiltered}
            onClearFilters={params.clearFilters}
          />
        )}
      </SectionCard>
    </PageContainer>
  );
}
