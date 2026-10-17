/**
 * Nhãn nhỏ dùng khắp các trang đơn từ: trạng thái đơn, trạng thái bước, độ ưu tiên (chỉ hiện khi khác bình thường), hạn xử
 * lý tô màu theo mức gấp.
 */
import { useTranslation } from 'react-i18next';

import { StatusTag } from '@/components/status/StatusTag';
import { PRIORITY_TONE, TICKET_STATUS_TONE, TICKET_STEP_STATUS_TONE } from '@/components/status/statusTones';
import type { Priority, TicketStatus, TicketStepStatus } from '@/types/enums';

import { deadlineText } from '../utils/ticketTime';

/** Nhãn trạng thái đơn. */
export function TicketStatusTag({ status }: { status: TicketStatus }) {
  const { t } = useTranslation('f_ticket');
  return <StatusTag tone={TICKET_STATUS_TONE[status]}>{t(`status.${status}`)}</StatusTag>;
}

/** Nhãn trạng thái một bước của đơn. */
export function StepStatusTag({ status }: { status: TicketStepStatus }) {
  const { t } = useTranslation('f_ticket');
  return <StatusTag tone={TICKET_STEP_STATUS_TONE[status]}>{t(`stepStatus.${status}`)}</StatusTag>;
}

/** Nhãn độ ưu tiên — không hiện gì khi ưu tiên bình thường. */
export function PriorityTag({ priority }: { priority: Priority }) {
  const { t } = useTranslation('f_ticket');
  if (priority === 'NORMAL') return null;
  return <StatusTag tone={PRIORITY_TONE[priority]}>{t(`priority.${priority}`)}</StatusTag>;
}

/** Props của `DeadlineTag`. */
interface DeadlineTagProps {
  /** Hạn, chuỗi ISO 8601. */
  dueDate: string;
  /** `true` khi đơn còn dưới một phần tư thời hạn. */
  isNear: boolean;
  /** Mốc so sánh, mili giây. */
  now: number;
}

/** Nhãn hạn xử lý: "Quá hạn 2 ngày" đỏ, "Còn 5 giờ" vàng khi sắp hạn. */
export function DeadlineTag({ dueDate, isNear, now }: DeadlineTagProps) {
  const { t } = useTranslation('f_ticket');
  const deadline = deadlineText(dueDate, now, isNear);
  return <StatusTag tone={deadline.tone}>{t(deadline.key, { n: deadline.n })}</StatusTag>;
}
