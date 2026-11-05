/**
 * Hình động bên phải phần mở đầu trang giới thiệu: một đơn nghỉ phép lần lượt được Trưởng phòng, Giám đốc, Nhân sự duyệt, nhãn
 * trạng thái đổi màu và có thông báo nổi lên. Chỉ để minh hoạ, không bấm được; giảm chuyển động thì đứng yên ở bước giữa.
 */
import { BellOutlined, FileTextOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useReducedMotion } from '@/lib/motion';

import { APPROVAL_STEPS, DEMO_TICKET_CODE } from './demo/demoData';

/** Mỗi nhịp đổi trạng thái cách nhau chừng này, mili giây. */
const PHASE_MS = 1800;
/** Nhịp đứng yên khi giảm chuyển động: đã qua Trưởng phòng, đang chờ Giám đốc. */
const STILL_PHASE = 1;
/** Số nhịp một vòng: chờ từng bước, đã duyệt hết, và một nhịp nghỉ trước khi lặp lại. */
const PHASE_COUNT = APPROVAL_STEPS.length + 2;

/** Hình động đơn chạy qua các bước duyệt. */
export function HeroMockup() {
  const { t } = useTranslation('a_platform');
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(reduced ? STILL_PHASE : 0);

  useEffect(() => {
    if (reduced) {
      setPhase(STILL_PHASE);
      return undefined;
    }
    const timer = window.setInterval(() => setPhase((value) => (value + 1) % PHASE_COUNT), PHASE_MS);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const approvedCount = Math.min(phase, APPROVAL_STEPS.length);
  const isDone = approvedCount === APPROVAL_STEPS.length;
  const pendingStep = isDone ? null : APPROVAL_STEPS[approvedCount];
  const notification = isDone
    ? t('landing.demo.approval.notifyDone')
    : t('landing.demo.approval.notifyNext', { name: t(`landing.demo.person.${APPROVAL_STEPS[approvedCount].key}`) });

  return (
    <div className="sl-hero-mockup" role="img" aria-label={t('landing.hero.mockupLabel')}>
      <div className="sl-mock-card" aria-hidden>
        <div className="sl-ticket-head">
          <div>
            <div className="sl-ticket-code">
              <FileTextOutlined /> {DEMO_TICKET_CODE}
            </div>
            <strong>{t('landing.demo.form.formName')}</strong>
            <div className="sl-muted">{t('landing.demo.approval.requester')}</div>
          </div>
          <span className={`sl-status sl-status-${isDone ? 'approved' : 'pending'}`}>
            {t(`landing.demo.status.${isDone ? 'approved' : 'pending'}`)}
          </span>
        </div>
        <ol className="sl-steps">
          {APPROVAL_STEPS.map((step, index) => {
            let state = 'waiting';
            if (index < approvedCount) state = 'approved';
            if (step === pendingStep) state = 'pending';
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
      </div>
      <div key={phase} className="sl-mock-toast sl-slide-in" aria-hidden>
        <BellOutlined /> {notification}
      </div>
    </div>
  );
}
