/**
 * Trang Trung tâm thông báo.
 *
 * Khu doanh nghiệp: danh sách thông báo của CHÍNH người dùng, lọc theo loại (chọn nhiều) và trạng thái đọc (nhóm nút),
 * 20 dòng mỗi trang, thứ tự cố định mới nhất trên cùng, không ô tìm kiếm. Nhấp dòng → đánh dấu đã đọc + mở đối tượng;
 * đối tượng không còn truy cập được → báo "Nội dung của thông báo này không còn truy cập được". "Đánh dấu tất cả đã đọc"
 * khi còn chưa đọc.
 * Khu quản trị nền tảng: cảnh báo nền tảng tính tại chỗ trong `days` ngày gần nhất (1–30), không có trạng thái đọc.
 * Bộ lọc và trang nằm trên địa chỉ — quay lại từ màn đích vẫn giữ.
 */
import { Button, Flex, Pagination, Radio, Select, theme } from 'antd';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { NotificationRow } from '@/components/notification/NotificationRow';
import { ALERT_VISUAL, NOTIFICATION_VISUAL } from '@/components/notification/notificationVisual';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useTenantCode } from '@/hooks/useTenantCode';
import { useViewport } from '@/hooks/useViewport';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { currentLanguage } from '@/lib/i18n/i18n';
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationList,
  usePlatformAlerts,
  useUnreadCount,
} from '@/lib/notification/notificationQueries';
import { useOpenNotification } from '@/lib/notification/useOpenNotification';
import { useSessionStore } from '@/lib/store/sessionStore';
import { layoutSize } from '@/lib/theme/tokens';
import { NOTIFICATION_TYPES, type NotificationType } from '@/types/enums';
import { formatRelativeTime } from '@/utils/format/dateTime';

/** Giá trị của bộ lọc trạng thái đọc trên địa chỉ; không có = tất cả. */
type ReadFilter = 'unread' | 'read';

/** Khai báo bộ lọc của cây tenant — tên trên địa chỉ trang. */
const TENANT_FILTERS = { type: 'list', read: 'text' } as const;
/** Khai báo bộ lọc của cây admin. */
const ADMIN_FILTERS = { days: 'text' } as const;
/** Các khoảng ngày quản trị viên nền tảng chọn được — máy chủ nhận 1–30 ngày. */
const ALERT_DAY_OPTIONS = [1, 7, 14, 30] as const;
/** Khoảng ngày mặc định của danh sách cảnh báo nền tảng. */
const DEFAULT_ALERT_DAYS = 7;

function isNotificationType(value: string): value is NotificationType {
  return (NOTIFICATION_TYPES as readonly string[]).includes(value);
}

/** Đọc bộ lọc trạng thái đọc từ địa chỉ; giá trị lạ coi như không lọc. */
function toReadFilter(value: string | undefined): ReadFilter | undefined {
  return value === 'unread' || value === 'read' ? value : undefined;
}

/** Đổi bộ lọc trạng thái đọc thành tham số `read` gửi máy chủ: `true` đã đọc, `false` chưa đọc, `undefined` cả hai. */
function toReadParam(filter: ReadFilter | undefined): boolean | undefined {
  if (filter === undefined) {
    return undefined;
  }
  return filter === 'read';
}

/** Trang thông báo của người dùng tenant: bộ lọc, danh sách 20 dòng mỗi trang, đánh dấu đã đọc. */
function TenantNotificationCenter() {
  const { t } = useTranslation('g_notify');
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  const tenantCode = useTenantCode();
  const params = useTableParams(TENANT_FILTERS);
  const types = params.filters.type.filter(isNotificationType);
  const readFilter = toReadFilter(params.filters.read);

  const list = useNotificationList({ page: params.page, size: DEFAULT_PAGE_SIZE, type: types, read: toReadParam(readFilter) });
  const unread = useUnreadCount(true).data?.unread ?? 0;
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const openNotification = useOpenNotification('tenant', tenantCode);
  const language = currentLanguage();
  const items = list.data?.items ?? [];
  const totalElements = list.data?.meta.totalElements ?? 0;

  const chips: FilterChip[] = types.map((type) => ({
    key: `type-${type}`,
    label: t(`type.${type}`),
    onRemove: () => params.setFilters({ type: types.filter((value) => value !== type) }),
  }));
  if (readFilter) {
    chips.push({
      key: 'read',
      label: readFilter === 'read' ? t('center.readRead') : t('center.readUnread'),
      onRemove: () => params.setFilters({ read: undefined }),
    });
  }

  const markAllButton =
    unread > 0 ? (
      <Button type="primary" loading={markAll.isPending} onClick={() => markAll.mutate()}>
        {t('center.markAllRead')}
      </Button>
    ) : null;

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-07')} description={t('center.description')} extra={markAllButton} />
      <SectionCard>
        <FilterBar chips={chips} onClearAll={params.clearFilters}>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="notification-type-filter">{t('center.filterType')}</label>
            <Select<NotificationType[]>
              id="notification-type-filter"
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              placeholder={t('center.filterTypePlaceholder')}
              value={types}
              onChange={(value) => params.setFilters({ type: value })}
              options={NOTIFICATION_TYPES.map((type) => ({ value: type, label: t(`type.${type}`) }))}
              style={{ minWidth: layoutSize.filterSelectWidth }}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <span id="notification-read-filter">{t('center.filterRead')}</span>
            <Radio.Group
              aria-labelledby="notification-read-filter"
              optionType="button"
              value={readFilter ?? 'all'}
              onChange={(event) => {
                const value = String(event.target.value);
                params.setFilters({ read: value === 'all' ? undefined : value });
              }}
              options={[
                { value: 'all', label: t('center.readAll') },
                { value: 'unread', label: t('center.readUnread') },
                { value: 'read', label: t('center.readRead') },
              ]}
            />
          </Flex>
        </FilterBar>

        <QueryStateView
          isLoading={list.isLoading}
          error={list.error}
          onRetry={() => void list.refetch()}
          isEmpty={items.length === 0 && !params.isFiltered}
          emptyText={t('center.empty')}
        >
          {items.length === 0 ? (
            // Chỉ tới được đây khi đang lọc — câu "rỗng do bộ lọc" kèm nút xoá bộ lọc
            <EmptyState
              description={t('center.emptyFiltered')}
              action={<Button onClick={params.clearFilters}>{t('common:action.clearFilters')}</Button>}
            />
          ) : (
            // Đánh dấu đã đọc, có thông báo mới, đổi bộ lọc: các dòng trượt về chỗ mới thay vì nhảy
            <AnimatedList
              items={items}
              getKey={(item) => item.id}
              roles={{ list: 'list', item: 'none' }}
              ariaLabel={t('common:screens.SCR-07')}
              style={{ display: 'flex', flexDirection: 'column', gap: token.marginXXS }}
              renderItem={(item) => (
                <NotificationRow
                  icon={NOTIFICATION_VISUAL[item.type].icon}
                  tone={NOTIFICATION_VISUAL[item.type].tone}
                  title={item.title}
                  content={item.content}
                  time={formatRelativeTime(item.createdAt, language)}
                  unread={!item.isRead}
                  unreadLabel={t('center.unread')}
                  markReadLabel={t('center.markRead')}
                  onMarkRead={() => markRead.mutate(item.id)}
                  onOpen={item.link ? () => openNotification(item) : undefined}
                />
              )}
            />
          )}
          {totalElements > DEFAULT_PAGE_SIZE ? (
            <Flex justify="flex-end" style={{ marginTop: token.margin }}>
              <Pagination
                current={params.page + 1}
                pageSize={DEFAULT_PAGE_SIZE}
                total={totalElements}
                showSizeChanger={false}
                simple={isPhone}
                // Trên điện thoại bỏ câu tổng để thanh phân trang vừa một hàng
                showTotal={isPhone ? undefined : (total) => t('center.total', { n: total })}
                onChange={(page) => params.setPage(page - 1)}
              />
            </Flex>
          ) : null}
        </QueryStateView>
      </SectionCard>
    </PageContainer>
  );
}

/** Trang cảnh báo nền tảng của System Admin: chọn khoảng ngày, danh sách cảnh báo không phân trang. */
function PlatformAlertCenter() {
  const { t } = useTranslation('g_notify');
  const { token } = theme.useToken();
  const defaults = useMemo(() => ({ days: String(DEFAULT_ALERT_DAYS) }), []);
  const params = useTableParams(ADMIN_FILTERS, { defaults });
  const days = ALERT_DAY_OPTIONS.find((value) => String(value) === params.filters.days) ?? DEFAULT_ALERT_DAYS;
  const alerts = usePlatformAlerts(days);
  const openNotification = useOpenNotification('admin', null);
  const language = currentLanguage();
  const items = alerts.data ?? [];

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-07')} description={t('center.platformDescription')} />
      <SectionCard>
        <FilterBar chips={[]} onClearAll={params.clearFilters}>
          <Flex vertical gap={token.marginXXS}>
            <span id="alert-days-filter">{t('center.filterDays')}</span>
            <Radio.Group
              aria-labelledby="alert-days-filter"
              optionType="button"
              value={days}
              onChange={(event) => params.setFilters({ days: String(event.target.value) })}
              options={ALERT_DAY_OPTIONS.map((value) => ({ value, label: t('center.lastDays', { n: value }) }))}
            />
          </Flex>
        </FilterBar>
        <QueryStateView
          isLoading={alerts.isLoading}
          error={alerts.error}
          onRetry={() => void alerts.refetch()}
          isEmpty={items.length === 0}
          emptyText={t('center.alertEmpty')}
        >
          <Flex vertical gap={token.marginXXS} role="list" aria-label={t('bell.alertsTitle')}>
            {items.map((alert, index) => (
              <NotificationRow
                key={`${alert.type}-${alert.occurredAt}-${index}`}
                icon={ALERT_VISUAL[alert.type].icon}
                tone={ALERT_VISUAL[alert.type].tone}
                title={alert.title}
                content={t(`alertType.${alert.type}`)}
                time={formatRelativeTime(alert.occurredAt, language)}
                onOpen={alert.link ? () => openNotification(alert) : undefined}
              />
            ))}
          </Flex>
        </QueryStateView>
      </SectionCard>
    </PageContainer>
  );
}

/** Trang Trung tâm thông báo: thông báo của người dùng doanh nghiệp, hoặc cảnh báo nền tảng khi đăng nhập khu quản trị nền tảng. */
export function NotificationCenterPage() {
  const scope = useSessionStore((s) => s.scope);
  return scope === 'PLATFORM' ? <PlatformAlertCenter /> : <TenantNotificationCenter />;
}
