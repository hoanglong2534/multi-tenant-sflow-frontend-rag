/**
 * Cảnh "Gửi và duyệt đơn" của demo: đơn nghỉ phép chạy qua từng bước, nhãn trạng thái đổi màu, có thông báo và lịch sử duyệt.
 * Kịch bản tự duyệt lần lượt từng bước; người xem bấm "Duyệt" / "Từ chối" để tự quyết thay người duyệt đang tới lượt.
 * Số bước phụ thuộc số ngày nghỉ chọn ở cảnh quy trình (nghỉ quá 3 ngày thì thêm bước Giám đốc).
 */
import { BellOutlined, CheckOutlined, CloseOutlined, RedoOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  APPROVAL_STEPS,
  APPROVAL_STEP_MS,
  DEMO_MINUTES_BETWEEN_ACTIONS,
  DEMO_SUBMITTED_AT,
  DEMO_TICKET_CODE,
  DIRECTOR_THRESHOLD_DAYS,
  type DemoApprovalStep,
} from '../demoData';
import { StepControls, type SceneProps } from '../SceneControls';
import { useSceneTimeline } from '../useDemoPlayer';

/** Quyết định của một người duyệt. */
type Decision = 'approve' | 'reject';

/** Trạng thái hiện trên một bước. */
type StepState = 'approved' | 'rejected' | 'pending' | 'waiting' | 'skipped';

/** Trạng thái chung của đơn. */
type TicketState = 'pending' | 'approved' | 'rejected';

/** Giờ của dòng lịch sử thứ `index` (0 = lúc gửi), dạng `HH:mm`. */
function eventTime(index: number): string {
  const totalMinutes = DEMO_SUBMITTED_AT.hour * 60 + DEMO_SUBMITTED_AT.minute + index * DEMO_MINUTES_BETWEEN_ACTIONS;
  const hour = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const minute = String(totalMinutes % 60).padStart(2, '0');
  return `${hour}:${minute}`;
}

/** Trạng thái của bước thứ `index` trong các bước đang áp dụng, theo các quyết định đã có. */
function stateOf(index: number, decisions: Decision[], ended: boolean): StepState {
  if (index < decisions.length) return decisions[index] === 'approve' ? 'approved' : 'rejected';
  if (index === decisions.length && !ended) return 'pending';
  return 'waiting';
}

/** Trạng thái chung của đơn theo các quyết định đã có. */
function ticketStateOf(decisions: Decision[], stepCount: number): TicketState {
  if (decisions.includes('reject')) return 'rejected';
  if (decisions.length >= stepCount) return 'approved';
  return 'pending';
}

/** Props của `ApprovalScene`. */
interface ApprovalSceneProps extends SceneProps {
  /** Số ngày nghỉ của đơn mẫu. */
  leaveDays: number;
}

/** Cảnh gửi và duyệt đơn. */
export function ApprovalScene({ playing, reduced, onDone, leaveDays }: ApprovalSceneProps) {
  const { t } = useTranslation('a_platform');
  const needsDirector = leaveDays > DIRECTOR_THRESHOLD_DAYS;
  const activeSteps: DemoApprovalStep[] = APPROVAL_STEPS.filter((step) => needsDirector || !step.conditional);
  const timeline = useSceneTimeline({ total: activeSteps.length, stepMs: APPROVAL_STEP_MS, playing, reduced, reducedStart: 0, onDone });
  // `null` = đang theo kịch bản (mỗi nhịp một lượt duyệt); người xem bấm nút thì giữ danh sách quyết định riêng
  const [manualDecisions, setManualDecisions] = useState<Decision[] | null>(null);

  // Cắt theo số bước đang áp dụng — phòng khi số ngày nghỉ vừa đổi làm quy trình ngắn lại
  const decisions: Decision[] = (manualDecisions ?? Array.from({ length: timeline.step }, () => 'approve' as const)).slice(0, activeSteps.length);
  const ticketState = ticketStateOf(decisions, activeSteps.length);
  const ended = ticketState !== 'pending';
  const currentStep = ended ? null : activeSteps[decisions.length];

  /** Người xem quyết định thay người duyệt đang tới lượt. */
  const decide = (decision: Decision) => {
    if (ended) return;
    setManualDecisions([...decisions, decision]);
  };

  /** Gửi lại một đơn mới từ đầu. */
  const resubmit = () => setManualDecisions([]);

  // Dòng lịch sử: lúc gửi + mỗi quyết định
  const history = [
    { time: eventTime(0), text: t('landing.demo.approval.historySubmitted') },
    ...decisions.map((decision, index) => ({
      time: eventTime(index + 1),
      text: t(decision === 'approve' ? 'landing.demo.approval.historyApproved' : 'landing.demo.approval.historyRejected', {
        name: t(`landing.demo.person.${activeSteps[index].key}`),
        step: t(`landing.demo.step.${activeSteps[index].key}`),
      }),
    })),
  ];
  const personOf = (index: number) => t(`landing.demo.person.${activeSteps[index].key}`);
  let notification = t('landing.demo.approval.notifyNext', { name: currentStep ? t(`landing.demo.person.${currentStep.key}`) : '' });
  if (decisions.length === 0) notification = t('landing.demo.approval.notifySubmitted', { name: personOf(0) });
  if (ticketState === 'approved') notification = t('landing.demo.approval.notifyDone');
  if (ticketState === 'rejected') notification = t('landing.demo.approval.notifyRejected', { name: personOf(decisions.length - 1) });

  return (
    <div className="sl-scene sl-approval-scene">
      <div className="sl-panel">
        <div className="sl-ticket-head">
          <div>
            <div className="sl-ticket-code">{DEMO_TICKET_CODE}</div>
            <strong>{t('landing.demo.form.formName')}</strong>
            <div className="sl-muted">
              {t('landing.demo.approval.requester')} · {t('landing.demo.days', { count: leaveDays })}
            </div>
          </div>
          <span className={`sl-status sl-status-${ticketState}`} data-testid="demo-ticket-status">
            {t(`landing.demo.status.${ticketState}`)}
          </span>
        </div>

        <ol className="sl-steps">
          <li className="sl-step is-approved">
            <span className="sl-step-dot" />
            <span className="sl-step-body">
              <strong>{t('landing.demo.workflow.submit')}</strong>
              <small>{t('landing.demo.approval.requesterName')}</small>
            </span>
            <span className="sl-status sl-status-approved">{t('landing.demo.status.submitted')}</span>
          </li>
          {APPROVAL_STEPS.map((step) => {
            const activeIndex = activeSteps.indexOf(step);
            const state: StepState = activeIndex < 0 ? 'skipped' : stateOf(activeIndex, decisions, ended);
            return (
              <li key={step.key} className={`sl-step is-${state}`}>
                <span className="sl-step-dot" />
                <span className="sl-step-body">
                  <strong>{t(`landing.demo.step.${step.key}`)}</strong>
                  <small>{t(`landing.demo.person.${step.key}`)}</small>
                </span>
                <span className={`sl-status sl-status-${state}`}>{t(`landing.demo.status.${state}`)}</span>
              </li>
            );
          })}
        </ol>

        <div className="sl-approval-actions">
          {currentStep ? (
            <>
              <span className="sl-muted">{t('landing.demo.approval.actingAs', { name: t(`landing.demo.person.${currentStep.key}`) })}</span>
              <Button type="primary" icon={<CheckOutlined />} onClick={() => decide('approve')}>
                {t('landing.demo.approval.approve')}
              </Button>
              <Button danger icon={<CloseOutlined />} onClick={() => decide('reject')}>
                {t('landing.demo.approval.reject')}
              </Button>
            </>
          ) : (
            <Button icon={<RedoOutlined />} onClick={resubmit}>
              {t('landing.demo.approval.resubmit')}
            </Button>
          )}
        </div>
        <StepControls timeline={timeline} reduced={reduced && manualDecisions === null} />
      </div>

      <div className="sl-panel">
        <div key={notification} className="sl-toast sl-slide-in" role="status" aria-live="polite">
          <BellOutlined /> {notification}
        </div>
        <div className="sl-panel-title">{t('landing.demo.approval.history')}</div>
        <ul className="sl-history">
          {history.map((item, index) => (
            <li key={index} className={index === history.length - 1 ? 'sl-drop-in' : undefined}>
              <time>{item.time}</time>
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
