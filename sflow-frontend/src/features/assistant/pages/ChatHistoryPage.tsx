/**
 * Trang Lịch sử hỏi đáp: các phiên của chính người đăng nhập (kể cả quản trị doanh nghiệp cũng chỉ thấy phiên của mình),
 * tìm trong tiêu đề, câu hỏi và câu trả lời, lọc theo khoảng ngày (mặc định 30 ngày gần nhất, tối đa 12 tháng), 20 phiên
 * mỗi trang. Mở phiên sang trang hỏi đáp để hỏi tiếp; đổi tên tại chỗ; xoá có hỏi xác nhận. Dữ liệu lấy qua chatQueries.ts.
 */
import { DeleteOutlined, DislikeOutlined, EditOutlined, MoreOutlined, RobotOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Flex, Input, Typography, theme, type TableColumnsType } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { isApiDate, isValidLogRange, LogRangePicker } from '@/components/data-table/LogRangePicker';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { notifier } from '@/components/feedback/notifier';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDate, formatRelativeTime, toApiDate } from '@/utils/format/dateTime';

import { useChatSessions, useDeleteSession, useRenameSession } from '../api/chatQueries';
import type { ChatSessionRow } from '../types/chat';

/** Bộ lọc trên địa chỉ trang: từ khoá, từ ngày, đến ngày. */
const FILTERS = { q: 'text', from: 'text', to: 'text' } as const;
/** Khoảng mặc định: 30 ngày gần nhất, tính cả hôm nay. */
const DEFAULT_RANGE_DAYS = 30;
const DAY_MS = 86_400_000;
/** Độ dài tối đa tiêu đề phiên, ký tự. */
const TITLE_MAX = 255;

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

/** Các cột của bảng phiên. */
function useColumns(editingId: number | null, onEdit: (id: number | null) => void, onDelete: (session: ChatSessionRow) => void): TableColumnsType<ChatSessionRow> {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  return [
    {
      key: 'title',
      title: t('history.column.session'),
      render: (_, session) => {
        if (session.id === editingId) return <RenameInput session={session} onDone={() => onEdit(null)} />;
        const title = session.title ?? t('chat.untitled');
        return (
          <Flex vertical style={{ minWidth: 0 }}>
            <TransitionLink to={`${screenPath('SCR-64')}?session=${session.id}`} data-testid="history-session-link">
              {title}
            </TransitionLink>
            {session.firstQuestion ? (
              <Typography.Text type="secondary" ellipsis={{ tooltip: session.firstQuestion }} style={{ maxWidth: 640 }}>
                “{session.firstQuestion}”
              </Typography.Text>
            ) : null}
          </Flex>
        );
      },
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
      render: (_, session) =>
        session.notHelpfulCount > 0 ? (
          <Typography.Text type="danger" aria-label={t('history.notHelpfulCount', { n: session.notHelpfulCount })}>
            <DislikeOutlined /> {session.notHelpfulCount}
          </Typography.Text>
        ) : null,
    },
    {
      key: 'actions',
      width: 56,
      render: (_, session) => (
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
      ),
    },
  ];
}

/** Trang Lịch sử hỏi đáp. */
export function ChatHistoryPage() {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const deleteSession = useDeleteSession();
  const [editingId, setEditingId] = useState<number | null>(null);

  // Khoảng mặc định chốt một lần khi mở trang — không trượt theo giờ trong lúc đang xem
  const defaults = useMemo(() => defaultRange(), []);
  const params = useTableParams(FILTERS, { defaults });
  const from = params.filters.from ?? defaults.from;
  const to = params.filters.to ?? defaults.to;
  const q = params.filters.q ?? '';
  const rangeValid = isValidLogRange(from, to);
  const sessions = useChatSessions({ page: params.page, size: params.size, q: q || undefined, from: rangeValid ? from : undefined, to: rangeValid ? to : undefined });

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
  const columns = useColumns(editingId, setEditingId, confirmDelete);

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

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-68')} description={t('history.description')} extra={askButton} />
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
        <ServerTable<ChatSessionRow>
          rowKey="id"
          size="middle"
          columns={columns}
          page={sessions.data}
          loading={sessions.isFetching}
          error={sessions.error}
          onRetry={() => void sessions.refetch()}
          onPageChange={params.setPage}
          emptyText={
            <Flex vertical align="center" gap={token.marginSM}>
              <Typography.Text type="secondary">{t('history.empty')}</Typography.Text>
              {askButton}
            </Flex>
          }
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
        />
      </SectionCard>
    </PageContainer>
  );
}
