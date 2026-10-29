/**
 * Chuông thông báo trên thanh trên cùng của khung trang.
 *
 * Khu doanh nghiệp: số chưa đọc 0–99, vượt 99 hiện `99+`, hỏi lại mỗi 60 giây; bấm chuông mở bảng thả xuống 10 thông báo
 * mới nhất — nhấp dòng thì đánh dấu đã đọc và mở đối tượng, nút "Đánh dấu tất cả đã đọc" khi còn chưa đọc, chân bảng
 * "Xem tất cả thông báo" → trang Trung tâm thông báo. Lỗi tải: chuông giữ giá trị cũ.
 * Khu quản trị nền tảng: cảnh báo nền tảng tính tại chỗ, KHÔNG có trạng thái đọc nên không có số.
 * Chuông luôn nhìn thấy, kể cả trên điện thoại; trên điện thoại bảng mở thành ngăn kéo toàn bề rộng thay cho bảng thả xuống.
 */
import { BellOutlined, RightOutlined } from '@ant-design/icons';
import { Badge, Button, Divider, Drawer, Flex, Popover, Result, Skeleton, theme, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { LazyAnimatedList } from '@/components/motion/LazyAnimatedList';
import { NotificationRow } from '@/components/notification/NotificationRow';
import { ALERT_VISUAL, NOTIFICATION_VISUAL } from '@/components/notification/notificationVisual';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useViewport } from '@/hooks/useViewport';
import { currentLanguage } from '@/lib/i18n/i18n';
import {
  BELL_ALERT_DAYS,
  BELL_PAGE_SIZE,
  useMarkAllRead,
  useMarkRead,
  useNotificationList,
  usePlatformAlerts,
  useUnreadCount,
} from '@/lib/notification/notificationQueries';
import { useOpenNotification } from '@/lib/notification/useOpenNotification';
import { layoutSize } from '@/lib/theme/tokens';
import { formatRelativeTime } from '@/utils/format/dateTime';

/** Số lớn nhất hiện trên chuông; vượt thì hiện `99+`. */
const MAX_BADGE_COUNT = 99;
/** Dịch huy hiệu vào sát biểu tượng chuông tròn, đơn vị px [ngang, dọc]. */
const BADGE_OFFSET: [number, number] = [-4, 4];

/** Khu đang mở: quản trị nền tảng hay doanh nghiệp. */
type Tree = 'admin' | 'tenant';

/** Props của `NotificationBell`. */
interface NotificationBellProps {
  /** Cây đang hiện: tenant có số chưa đọc, admin chỉ có cảnh báo nền tảng. */
  tree: Tree;
  /** Mã tenant trên địa chỉ; `null` ở cây admin. */
  tenantCode: string | null;
}

/** Trạng thái đang tải, lỗi hoặc rỗng của bảng thả xuống; trả `null` khi có dữ liệu để hiện. */
function PanelState({ loading, error, empty, emptyText }: { loading: boolean; error: unknown; empty: boolean; emptyText: string }) {
  const { token } = theme.useToken();
  if (loading) {
    return <Skeleton active paragraph={{ rows: 3 }} style={{ padding: token.padding }} />;
  }
  if (error) {
    return <Result status="warning" title={<MessageText code="MSG-50" />} style={{ padding: token.padding }} />;
  }
  if (empty) {
    return (
      <Typography.Text type="secondary" style={{ display: 'block', padding: token.paddingLG, textAlign: 'center' }}>
        {emptyText}
      </Typography.Text>
    );
  }
  return null;
}

/** Đầu bảng thả xuống: tiêu đề ở trái, một nút tuỳ chọn ở phải. */
function PanelHeader({ title, action }: { title: string; action: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <Flex align="center" justify="space-between" style={{ padding: `${token.paddingSM}px ${token.padding}px` }}>
      <Typography.Text strong style={{ fontSize: token.fontSizeLG }}>
        {title}
      </Typography.Text>
      {action}
    </Flex>
  );
}

/** Chân bảng thả xuống: nút "Xem tất cả thông báo" mở trang Trung tâm thông báo. */
function PanelFooter({ tree, tenantCode, onClose }: { tree: Tree; tenantCode: string | null; onClose: () => void }) {
  const { t } = useTranslation('g_notify');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const openCenter = () => {
    onClose();
    navigate(pathOf('SCR-07', { tenantCode: tenantCode ?? '' }, tree));
  };
  return (
    <>
      <Divider style={{ margin: 0 }} />
      <Button type="link" block style={{ height: token.controlHeightLG }} onClick={openCenter}>
        {t('bell.viewAll')} <RightOutlined />
      </Button>
    </>
  );
}

/** Nội dung bảng thả xuống ở cây tenant: 10 thông báo mới nhất và nút đánh dấu tất cả đã đọc. */
function TenantPanel({ tenantCode, unread, onClose }: { tenantCode: string | null; unread: number; onClose: () => void }) {
  const { t } = useTranslation('g_notify');
  const list = useNotificationList({ page: 0, size: BELL_PAGE_SIZE });
  const openNotification = useOpenNotification('tenant', tenantCode);
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const language = currentLanguage();
  const items = list.data?.items ?? [];
  const hasItems = !list.isLoading && !list.error && items.length > 0;

  const markAllButton =
    unread > 0 ? (
      <Button type="link" size="small" loading={markAll.isPending} onClick={() => markAll.mutate()}>
        {t('center.markAllRead')}
      </Button>
    ) : null;

  return (
    <>
      <PanelHeader title={t('bell.title')} action={markAllButton} />
      {hasItems ? (
        // Thông báo mới về khi bảng đang mở, đánh dấu đã đọc: các dòng trượt về chỗ mới
        <LazyAnimatedList
          items={items}
          getKey={(item) => item.id}
          roles={{ list: 'list', item: 'none' }}
          ariaLabel={t('bell.title')}
          renderItem={(item) => (
            <NotificationRow
              compact
              icon={NOTIFICATION_VISUAL[item.type].icon}
              tone={NOTIFICATION_VISUAL[item.type].tone}
              title={item.title}
              content={item.content}
              time={formatRelativeTime(item.createdAt, language)}
              unread={!item.isRead}
              unreadLabel={t('center.unread')}
              markReadLabel={t('center.markRead')}
              onMarkRead={() => markRead.mutate(item.id)}
              onOpen={
                item.link
                  ? () => {
                      onClose();
                      openNotification(item);
                    }
                  : undefined
              }
            />
          )}
        />
      ) : (
        <PanelState loading={list.isLoading} error={list.error} empty={items.length === 0} emptyText={t('bell.empty')} />
      )}
      <PanelFooter tree="tenant" tenantCode={tenantCode} onClose={onClose} />
    </>
  );
}

/** Nội dung bảng thả xuống ở cây admin: cảnh báo nền tảng 7 ngày gần nhất, không có trạng thái đọc. */
function AdminPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('g_notify');
  const alerts = usePlatformAlerts(BELL_ALERT_DAYS);
  const openNotification = useOpenNotification('admin', null);
  const language = currentLanguage();
  const items = (alerts.data ?? []).slice(0, BELL_PAGE_SIZE);
  const hasItems = !alerts.isLoading && !alerts.error && items.length > 0;

  return (
    <>
      <PanelHeader title={t('bell.alertsTitle')} action={null} />
      {hasItems ? (
        <div role="list" aria-label={t('bell.alertsTitle')}>
          {items.map((alert, index) => (
            <NotificationRow
              key={`${alert.type}-${alert.occurredAt}-${index}`}
              compact
              icon={ALERT_VISUAL[alert.type].icon}
              tone={ALERT_VISUAL[alert.type].tone}
              title={alert.title}
              content={t(`alertType.${alert.type}`)}
              time={formatRelativeTime(alert.occurredAt, language)}
              onOpen={
                alert.link
                  ? () => {
                      onClose();
                      openNotification(alert);
                    }
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <PanelState loading={alerts.isLoading} error={alerts.error} empty={items.length === 0} emptyText={t('bell.alertEmpty')} />
      )}
      <PanelFooter tree="admin" tenantCode={null} onClose={onClose} />
    </>
  );
}

/** Chuông thông báo: huy hiệu số chưa đọc (cây tenant) và bảng thả xuống khi bấm. */
export function NotificationBell({ tree, tenantCode }: NotificationBellProps) {
  const { t } = useTranslation(['common', 'g_notify']);
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  const [open, setOpen] = useState(false);
  const unreadQuery = useUnreadCount(tree === 'tenant');
  const unread = unreadQuery.data?.unread ?? 0;
  const close = () => setOpen(false);

  // Tên của nút cho trình đọc màn hình — có số chưa đọc thì đọc kèm số (vượt 99 đọc "99+")
  let label = t('common:layout.notifications');
  if (unread > 0) {
    const shownCount = unread > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : unread;
    label = t('g_notify:bell.ariaUnread', { n: shownCount });
  }

  const panel =
    tree === 'tenant' ? <TenantPanel tenantCode={tenantCode} unread={unread} onClose={close} /> : <AdminPanel onClose={close} />;

  const bellButton = (
    <Badge count={unread} overflowCount={MAX_BADGE_COUNT} size="small" offset={BADGE_OFFSET}>
      <Button
        type="text"
        shape="circle"
        className="sflow-press"
        icon={<BellOutlined />}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={isPhone ? () => setOpen(true) : undefined}
      />
    </Badge>
  );

  if (isPhone) {
    return (
      <>
        {bellButton}
        <Drawer placement="right" width="100%" open={open} onClose={close} destroyOnHidden styles={{ body: { padding: token.paddingXXS } }}>
          {panel}
        </Drawer>
      </>
    );
  }
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      arrow={false}
      open={open}
      onOpenChange={setOpen}
      destroyOnHidden
      styles={{ body: { padding: 0, width: layoutSize.bellPanelWidth } }}
      content={<div style={{ maxHeight: layoutSize.bellPanelMaxHeight, overflowY: 'auto', padding: token.paddingXXS }}>{panel}</div>}
    >
      {bellButton}
    </Popover>
  );
}
