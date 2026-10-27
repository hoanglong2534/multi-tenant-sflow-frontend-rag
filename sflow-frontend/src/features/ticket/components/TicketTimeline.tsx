/**
 * Dòng thời gian xử lý của đơn: mục "Gửi đơn" rồi từng bước theo thứ tự — trạng thái bước, người giữ (cả hai tên khi xử lý
 * thay theo uỷ quyền), luật chọn đã dùng, lúc nhận, lúc xong, thời gian giữ, hạn, và nhật ký kèm ý kiến dưới mỗi bước.
 * Đơn qua nhiều vòng nộp thì có ô lọc theo vòng. Khi dòng thời gian hiện, đường dọc nối các mục tự vẽ từ trên xuống, chấm của
 * từng mục bật nhẹ lần lượt (lớp `sflow-timeline-draw` ở lib/motion/motion.css); chữ luôn hiện ngay.
 */
import { Flex, Select, Space, Tag, Timeline, Typography, theme, type GlobalToken } from 'antd';
import { useTranslation } from 'react-i18next';

import { UserAvatar } from '@/components/user/UserAvatar';
import { drawIndexStyle } from '@/lib/motion';
import { formatDateTime } from '@/utils/format/dateTime';

import type { TicketDetail, TicketPerson, TicketStepView, TimelineEntry } from '../types/ticket';
import { durationBetween } from '../utils/ticketTime';

import { DeadlineTag, StepStatusTag } from './TicketTags';

/** Hành động không hiện thành dòng nhật ký riêng — việc giao đã hiện ở dòng người giữ bước. */
const HIDDEN_ACTIONS = ['AUTO_ASSIGN'];
/** Hành động có người nhận việc cần ghi rõ "→ người nhận". */
const TARGET_ACTIONS = ['FORWARD', 'REASSIGN', 'TRANSFER_REQUEST'];
const AVATAR_SIZE = 20;
const ROUND_SELECT_WIDTH = 180;
/** Thứ tự vẽ lớn nhất — đơn nhiều bước vẫn vẽ xong dòng thời gian trong khoảng một giây. */
const MAX_DRAW_INDEX = 6;

/** Props của `TicketTimeline`. */
interface TicketTimelineProps {
  /** Đơn. */
  ticket: TicketDetail;
  /** Nhật ký xử lý (đã lọc theo vòng nếu có). */
  entries: TimelineEntry[];
  /** Vòng nộp đang lọc; `null` = mọi vòng. */
  round: number | null;
  /** Đổi vòng nộp đang lọc. */
  onRoundChange: (round: number | null) => void;
  /** Mốc so sánh để tính thời gian giữ, mili giây. */
  now: number;
}

/** Tên một người kèm ảnh nhỏ. */
function PersonName({ person }: { person: TicketPerson }) {
  return (
    <Space size={4}>
      <UserAvatar fullName={person.fullName} avatarUrl={person.avatarUrl} size={AVATAR_SIZE} />
      <Typography.Text>{person.fullName}</Typography.Text>
    </Space>
  );
}

/** Một dòng nhật ký: hành động, người làm (thay mặt ai), lúc nào, ý kiến. */
function LogLine({ entry }: { entry: TimelineEntry }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const actor = entry.actor?.fullName ?? '';
  const who = entry.onBehalfOf ? t('timeline.onBehalf', { actor, owner: entry.onBehalfOf.fullName }) : actor;
  return (
    <Flex vertical gap={2} style={{ fontSize: token.fontSizeSM }} data-testid="timeline-log">
      <Typography.Text style={{ fontSize: token.fontSizeSM }}>
        <Tag bordered={false}>{t(`action.${entry.action}`)}</Tag>
        {who}
        {entry.target && TARGET_ACTIONS.includes(entry.action) ? ` → ${entry.target.fullName}` : ''} · {formatDateTime(entry.actionDate)}
      </Typography.Text>
      {entry.comment ? <Typography.Text italic style={{ fontSize: token.fontSizeSM }}>💬 “{entry.comment}”</Typography.Text> : null}
    </Flex>
  );
}

/** Nội dung một bước trên dòng thời gian. */
function StepItem({ step, stepCount, logs, now }: { step: TicketStepView; stepCount: number; logs: TimelineEntry[]; now: number }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const isActive = step.status === 'IN_PROGRESS' || step.status === 'WAITING';
  let assigneeLine = null;
  if (step.assignee) {
    assigneeLine = (
      <Space size={4} wrap>
        <PersonName person={step.assignee} />
        {step.delegatedFrom ? <Typography.Text type="secondary">{t('timeline.onBehalfOf', { owner: step.delegatedFrom.fullName })}</Typography.Text> : null}
      </Space>
    );
  } else {
    const isUnclaimed = step.assignedByRule === 'QUEUE' || step.assignedByRule === 'MANUAL';
    assigneeLine = <Typography.Text type="secondary">{isUnclaimed ? t('timeline.noAssignee') : t('timeline.notAssigned')}</Typography.Text>;
  }
  const held = step.startedAt ? durationBetween(step.startedAt, step.completedAt, now) : null;
  return (
    <Flex vertical gap={token.marginXXS} data-testid="timeline-step">
      <Space size={token.marginXS} wrap>
        <Typography.Text strong>{t('timeline.stepTitle', { k: step.stepNo, n: stepCount, name: step.stepName })}</Typography.Text>
        <StepStatusTag status={step.status} />
        <Tag bordered={false}>{t(`stepType.${step.stepType}`)}</Tag>
        {step.createdFrom !== 'RULE' ? <Tag bordered={false}>{t(`createdFrom.${step.createdFrom}`)}</Tag> : null}
      </Space>
      {assigneeLine}
      {step.startedAt ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {t('timeline.received', { time: formatDateTime(step.startedAt) })}
          {step.completedAt ? ` · ${t('timeline.completed', { time: formatDateTime(step.completedAt) })}` : ''}
          {held ? ` · ${t(step.completedAt ? 'timeline.held' : 'timeline.heldSoFar', { duration: t(held.key, { d: held.d, h: held.h, m: held.m }) })}` : ''}
        </Typography.Text>
      ) : null}
      {isActive && step.dueDate ? (
        <Space size={4}>
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            {t('timeline.due', { time: formatDateTime(step.dueDate) })}
          </Typography.Text>
          {step.status === 'IN_PROGRESS' ? <DeadlineTag dueDate={step.dueDate} isNear={false} now={now} /> : null}
        </Space>
      ) : null}
      {isActive && !step.dueDate ? <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>{t('timeline.noDue')}</Typography.Text> : null}
      {step.assignedByRule ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {t('timeline.rule', { rule: t(`rule.${step.assignedByRule}`) })}
        </Typography.Text>
      ) : null}
      {logs.map((entry) => (
        <LogLine key={entry.id} entry={entry} />
      ))}
    </Flex>
  );
}

/** Màu chấm trên dòng thời gian theo trạng thái bước — lấy từ token giao diện (màu chủ đạo của doanh nghiệp dành cho nút). */
function dotColor(step: TicketStepView, token: GlobalToken): string {
  switch (step.status) {
    case 'DONE':
      return token.colorSuccess;
    case 'IN_PROGRESS':
      return token.colorInfo;
    case 'FORWARDED':
      return token.colorWarning;
    default:
      return token.colorTextQuaternary;
  }
}

/** Dòng thời gian của đơn. */
export function TicketTimeline({ ticket, entries, round, onRoundChange, now }: TicketTimelineProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const visible = entries.filter((entry) => !HIDDEN_ACTIONS.includes(entry.action));
  const ticketLevel = visible.filter((entry) => entry.ticketStepId === null || !ticket.steps.some((step) => step.id === entry.ticketStepId));
  const roundOptions = Array.from({ length: ticket.submissionRound }, (_, index) => ({ value: index + 1, label: t('timeline.roundOption', { n: index + 1 }) }));

  const steps = [
    {
      color: token.colorTextQuaternary,
      children: (
        <Flex vertical gap={token.marginXXS}>
          <Typography.Text strong>{t('timeline.submitted')}</Typography.Text>
          <PersonName person={ticket.creator} />
          {ticketLevel.map((entry) => (
            <LogLine key={entry.id} entry={entry} />
          ))}
        </Flex>
      ),
    },
    ...ticket.steps.map((step) => ({
      color: dotColor(step, token),
      children: (
        <StepItem step={step} stepCount={ticket.steps.length} logs={visible.filter((entry) => entry.ticketStepId === step.id)} now={now} />
      ),
    })),
  ];
  const items = steps.map((item, index) => ({ ...item, style: drawIndexStyle(Math.min(index, MAX_DRAW_INDEX)) }));

  return (
    <Flex vertical gap={token.margin}>
      {ticket.submissionRound > 1 ? (
        <Space>
          <Typography.Text>{t('timeline.roundFilter')}</Typography.Text>
          <Select<number | 'ALL'>
            aria-label={t('timeline.roundFilter')}
            value={round ?? 'ALL'}
            style={{ minWidth: ROUND_SELECT_WIDTH }}
            onChange={(value) => onRoundChange(value === 'ALL' ? null : value)}
            options={[{ value: 'ALL', label: t('timeline.allRounds') }, ...roundOptions]}
          />
        </Space>
      ) : null}
      <Timeline className="sflow-timeline-draw" items={items} />
    </Flex>
  );
}
