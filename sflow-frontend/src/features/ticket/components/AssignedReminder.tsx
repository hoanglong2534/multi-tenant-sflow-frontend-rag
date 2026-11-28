/**
 * Dải nhắc trên tab "Chờ tôi xử lý": việc của một người không chỉ nằm ở tab này — việc trong hàng đợi chung chờ ai đó bấm
 * Nhận việc, và đơn có bước giao tay đang chờ chính người này giao việc. Dải đếm hai loại đó và mở đúng chỗ xem; không có
 * gì thì không hiện. Số trên tab vẫn chỉ đếm việc đang giữ.
 */
import { Alert, Button, Flex } from 'antd';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useQueue, useTicketCount } from '../api/ticketQueries';

/** Props của `AssignedReminder`. */
interface AssignedReminderProps {
  /** Đang xem danh sách "đơn chờ tôi giao việc" — khi đó không nhắc lại dòng này. */
  showingAwaiting: boolean;
  /** Bấm "Xem các đơn" của dòng đơn chờ giao việc. */
  onShowAwaiting: () => void;
}

/** Dải nhắc việc nằm ngoài danh sách việc đang giữ. */
export function AssignedReminder({ showingAwaiting, onShowAwaiting }: AssignedReminderProps) {
  const { t } = useTranslation('f_ticket');
  const screenPath = useTenantScreenPath();
  const canProcess = usePermission('TICKET_PROCESS');
  const canReassign = usePermission('TICKET_REASSIGN');
  const queue = useQueue({ page: 0, size: 1 }, canProcess);
  const awaiting = useTicketCount('assigned', { awaitingMyAssignment: true }, canReassign);
  const queueCount = canProcess ? (queue.data?.meta.totalElements ?? 0) : 0;
  const awaitingCount = canReassign && !showingAwaiting ? (awaiting.data ?? 0) : 0;
  if (queueCount === 0 && awaitingCount === 0) return null;

  return (
    <Alert
      type="info"
      showIcon
      data-testid="assigned-reminder"
      style={{ marginBottom: 16 }}
      message={
        <Flex vertical gap={4}>
          {queueCount > 0 ? (
            <span data-testid="reminder-queue">
              {t('list.reminder.queue', { n: queueCount })} <TransitionLink to={screenPath('SCR-58')}>{t('list.reminder.openQueue')}</TransitionLink>
            </span>
          ) : null}
          {awaitingCount > 0 ? (
            <span data-testid="reminder-awaiting">
              {t('list.reminder.awaiting', { n: awaitingCount })}{' '}
              <Button type="link" size="small" style={{ padding: 0, height: 'auto' }} onClick={onShowAwaiting}>
                {t('list.reminder.showAwaiting')}
              </Button>
            </span>
          ) : null}
        </Flex>
      }
    />
  );
}
