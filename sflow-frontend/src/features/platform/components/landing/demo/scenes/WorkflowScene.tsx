/**
 * Cảnh "Thiết lập quy trình duyệt" của demo: sơ đồ dọc Nhân viên gửi → Trưởng phòng → (nghỉ quá 3 ngày) Giám đốc → Nhân sự.
 * Thanh trượt "số ngày nghỉ" cho người xem thấy bước có điều kiện: nghỉ ít ngày thì bước Giám đốc được bỏ qua.
 */
import { BranchesOutlined, CheckCircleFilled, FileTextOutlined, UserOutlined } from '@ant-design/icons';
import { Slider } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { APPROVAL_STEPS, DIRECTOR_THRESHOLD_DAYS, LEAVE_DAYS_DEFAULT, LEAVE_DAYS_RANGE, WORKFLOW_STEP_MS } from '../demoData';
import { StepControls, type SceneProps } from '../SceneControls';
import { useSceneTimeline } from '../useDemoPlayer';

/** Số ngày kịch bản tự kéo thanh trượt về, để thấy bước Giám đốc bị bỏ qua. */
const SCRIPT_SHORT_LEAVE_DAYS = 2;
/** Số nút trên sơ đồ: nút gửi, nút điều kiện và ba bước duyệt. */
const NODE_COUNT = 5;
/** Nhịp kịch bản: hiện lần lượt các nút, rồi kéo thanh trượt xuống và trả lại. */
const TOTAL_STEPS = NODE_COUNT + 2;

/** Props của `WorkflowScene`. */
interface WorkflowSceneProps extends SceneProps {
  /** Số ngày nghỉ của đơn mẫu (dùng chung với cảnh duyệt đơn). */
  leaveDays: number;
  /** Đổi số ngày nghỉ. */
  onLeaveDaysChange: (days: number) => void;
}

/** Cảnh thiết lập quy trình duyệt. */
export function WorkflowScene({ playing, reduced, onDone, leaveDays, onLeaveDaysChange }: WorkflowSceneProps) {
  const { t } = useTranslation('a_platform');
  const timeline = useSceneTimeline({ total: TOTAL_STEPS, stepMs: WORKFLOW_STEP_MS, playing, reduced, onDone });
  const needsDirector = leaveDays > DIRECTOR_THRESHOLD_DAYS;
  const shownNodes = Math.min(timeline.step, NODE_COUNT);

  // Hai nhịp cuối của kịch bản: kéo thanh trượt về đơn ngắn rồi trả lại — chỉ khi kịch bản đang tự chạy
  useEffect(() => {
    if (!playing) return;
    if (timeline.step === NODE_COUNT + 1) onLeaveDaysChange(SCRIPT_SHORT_LEAVE_DAYS);
    if (timeline.step === NODE_COUNT + 2) onLeaveDaysChange(LEAVE_DAYS_DEFAULT);
  }, [timeline.step, playing, onLeaveDaysChange]);

  /** Lớp hiện dần của nút thứ `index` trên sơ đồ. */
  const nodeClass = (index: number) => `sl-flow-node${index < shownNodes ? ' is-shown' : ''}`;
  const stepCount = needsDirector ? APPROVAL_STEPS.length : APPROVAL_STEPS.length - 1;

  return (
    <div className="sl-scene sl-flow-scene">
      <div className="sl-panel">
        <div className="sl-panel-title">{t('landing.demo.workflow.title')}</div>
        <ol className="sl-flow" aria-label={t('landing.demo.workflow.title')}>
          <li className={nodeClass(0)}>
            <span className="sl-flow-icon">
              <FileTextOutlined />
            </span>
            <span>
              <strong>{t('landing.demo.workflow.submit')}</strong>
              <small>{t('landing.demo.workflow.submitBy')}</small>
            </span>
          </li>
          <li className={nodeClass(1)}>
            <span className="sl-flow-icon">
              <UserOutlined />
            </span>
            <span>
              <strong>{t('landing.demo.step.manager')}</strong>
              <small>{t('landing.demo.workflow.byTree')}</small>
            </span>
          </li>
          <li className={`${nodeClass(2)} sl-flow-cond`}>
            <span className="sl-flow-icon sl-flow-diamond">
              <BranchesOutlined />
            </span>
            <span>
              <strong>{t('landing.demo.workflow.condition', { days: DIRECTOR_THRESHOLD_DAYS })}</strong>
              <small>{needsDirector ? t('landing.demo.workflow.condYes') : t('landing.demo.workflow.condNo')}</small>
            </span>
          </li>
          <li className={`${nodeClass(3)}${needsDirector ? '' : ' is-skipped'}`}>
            <span className="sl-flow-icon">
              <UserOutlined />
            </span>
            <span>
              <strong>{t('landing.demo.step.director')}</strong>
              <small>{needsDirector ? t('landing.demo.workflow.byRank') : t('landing.demo.workflow.skipped')}</small>
            </span>
          </li>
          <li className={nodeClass(4)}>
            <span className="sl-flow-icon">
              <CheckCircleFilled />
            </span>
            <span>
              <strong>{t('landing.demo.step.hr')}</strong>
              <small>{t('landing.demo.workflow.byDepartment')}</small>
            </span>
          </li>
        </ol>
      </div>

      <div className="sl-panel">
        <div className="sl-panel-title">{t('landing.demo.workflow.tryTitle')}</div>
        <label className="sl-field-label" htmlFor="sl-leave-days">
          {t('landing.demo.workflow.leaveDays')}: <strong>{t('landing.demo.days', { count: leaveDays })}</strong>
        </label>
        <Slider
          id="sl-leave-days"
          min={LEAVE_DAYS_RANGE.min}
          max={LEAVE_DAYS_RANGE.max}
          value={leaveDays}
          onChange={onLeaveDaysChange}
          marks={{ [DIRECTOR_THRESHOLD_DAYS]: String(DIRECTOR_THRESHOLD_DAYS) }}
          tooltip={{ formatter: (value) => t('landing.demo.days', { count: value ?? 0 }) }}
          aria-label={t('landing.demo.workflow.leaveDays')}
        />
        <div className={`sl-callout${needsDirector ? '' : ' is-success'}`} aria-live="polite">
          {needsDirector
            ? t('landing.demo.workflow.resultLong', { days: leaveDays, count: stepCount })
            : t('landing.demo.workflow.resultShort', { days: leaveDays, count: stepCount })}
        </div>
        <ul className="sl-check-list">
          <li>{t('landing.demo.workflow.point1')}</li>
          <li>{t('landing.demo.workflow.point2')}</li>
          <li>{t('landing.demo.workflow.point3')}</li>
        </ul>
        <StepControls timeline={timeline} reduced={reduced} />
      </div>
    </div>
  );
}
