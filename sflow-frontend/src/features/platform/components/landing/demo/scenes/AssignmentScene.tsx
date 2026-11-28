/**
 * Cảnh "Phân công tự động" của demo: đơn mới đổ về phòng Nhân sự và được giao cho một nhân viên theo luật chọn — "cân tải"
 * (người đang giữ ít việc nhất) hoặc "chia đều" (lần lượt theo vòng). Thanh số việc của từng người tăng theo.
 * Người xem đổi luật chọn hoặc bấm "Thêm đơn mới" để tự xem kết quả.
 */
import { InboxOutlined, PlusOutlined, RedoOutlined, TeamOutlined } from '@ant-design/icons';
import { Button, Segmented } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ASSIGN_SCRIPT_COUNT, ASSIGN_STEP_MS, ASSIGNEE_CAPACITY, ASSIGNEES, NEW_TICKETS } from '../demoData';
import { StepControls, type SceneProps } from '../SceneControls';
import { useSceneTimeline } from '../useDemoPlayer';

/** Luật chọn người trong nhóm ứng viên. */
type AssignRule = 'balance' | 'roundRobin';

/** Một lần giao đơn. */
interface Assignment {
  /** Mã đơn. */
  code: string;
  /** Loại đơn (khoá dịch). */
  kind: string;
  /** Khoá người nhận. */
  assigneeKey: string;
  /** Số việc người nhận đang giữ ngay trước khi nhận. */
  loadBefore: number;
}

/** Vị trí người có ít việc nhất; bằng nhau thì lấy người đứng trước. */
function leastLoadedIndex(loads: number[]): number {
  let best = 0;
  loads.forEach((load, index) => {
    if (load < loads[best]) best = index;
  });
  return best;
}

/** Giao lần lượt `count` đơn đầu tiên theo luật chọn; trả các lần giao và số việc cuối của mỗi người. */
function simulate(count: number, rule: AssignRule): { assignments: Assignment[]; loads: number[] } {
  const loads = ASSIGNEES.map((person) => person.initialLoad);
  const assignments: Assignment[] = [];
  NEW_TICKETS.slice(0, count).forEach((ticket, order) => {
    const index = rule === 'balance' ? leastLoadedIndex(loads) : order % ASSIGNEES.length;
    assignments.push({ code: ticket.code, kind: ticket.kind, assigneeKey: ASSIGNEES[index].key, loadBefore: loads[index] });
    loads[index] += 1;
  });
  return { assignments, loads };
}

/** Cảnh phân công tự động. */
export function AssignmentScene({ playing, reduced, onDone }: SceneProps) {
  const { t } = useTranslation('a_platform');
  const timeline = useSceneTimeline({ total: ASSIGN_SCRIPT_COUNT, stepMs: ASSIGN_STEP_MS, playing, reduced, onDone });
  const [rule, setRule] = useState<AssignRule>('balance');
  // `null` = đang theo kịch bản; người xem bấm "Thêm đơn mới" thì tự giữ số đơn đã đổ về
  const [manualCount, setManualCount] = useState<number | null>(null);

  const count = manualCount ?? timeline.step;
  const { assignments, loads } = simulate(count, rule);
  const latest = assignments[assignments.length - 1];
  const nameOf = (key: string) => t(`landing.demo.assign.person.${key}`);

  const reason = latest
    ? t(rule === 'balance' ? 'landing.demo.assign.reasonBalance' : 'landing.demo.assign.reasonRoundRobin', {
        code: latest.code,
        name: nameOf(latest.assigneeKey),
        count: latest.loadBefore,
      })
    : t('landing.demo.assign.waiting');

  return (
    <div className="sl-scene sl-assign-scene">
      <div className="sl-panel">
        <div className="sl-panel-title">
          <InboxOutlined /> {t('landing.demo.assign.inbox')}
        </div>
        <ul className="sl-inbox">
          {NEW_TICKETS.slice(0, Math.max(count, 1)).map((ticket, index) => {
            const assignment = assignments[index];
            return (
              <li key={ticket.code} className={`sl-inbox-item${index === count - 1 ? ' sl-drop-in' : ''}`}>
                <span>
                  <span className="sl-ticket-code">{ticket.code}</span>
                  <small className="sl-muted"> · {t(`landing.demo.assign.kind.${ticket.kind}`)}</small>
                </span>
                <span className={`sl-status ${assignment ? 'sl-status-approved' : 'sl-status-pending'}`}>
                  {assignment ? `→ ${nameOf(assignment.assigneeKey)}` : t('landing.demo.assign.unassigned')}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="sl-row-actions">
          <Button icon={<PlusOutlined />} onClick={() => setManualCount(count + 1)} disabled={count >= NEW_TICKETS.length}>
            {t('landing.demo.assign.addTicket')}
          </Button>
          <Button icon={<RedoOutlined />} onClick={() => setManualCount(0)}>
            {t('landing.demo.assign.reset')}
          </Button>
        </div>
        <StepControls timeline={timeline} reduced={reduced && manualCount === null} />
      </div>

      <div className="sl-panel">
        <div className="sl-panel-title">
          <TeamOutlined /> {t('landing.demo.assign.department')}
        </div>
        <Segmented<AssignRule>
          block
          value={rule}
          onChange={setRule}
          options={[
            { value: 'balance', label: t('landing.demo.assign.ruleBalance') },
            { value: 'roundRobin', label: t('landing.demo.assign.ruleRoundRobin') },
          ]}
          aria-label={t('landing.demo.assign.rule')}
        />
        <div className="sl-org">
          <div className="sl-org-head">{t('landing.demo.assign.manager')}</div>
          <ul className="sl-org-members">
            {ASSIGNEES.map((person, index) => (
              <li key={person.key} className={latest?.assigneeKey === person.key ? 'is-hit' : undefined}>
                <span className="sl-avatar" aria-hidden>
                  {nameOf(person.key).split(' ').pop()?.charAt(0)}
                </span>
                <span className="sl-org-name">{nameOf(person.key)}</span>
                <span className="sl-load" aria-hidden>
                  <span style={{ width: `${(loads[index] / ASSIGNEE_CAPACITY) * 100}%` }} />
                </span>
                <span className="sl-load-text">{t('landing.demo.assign.load', { count: loads[index] })}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sl-callout" aria-live="polite" data-testid="demo-assign-reason">
          {reason}
        </div>
      </div>
    </div>
  );
}
