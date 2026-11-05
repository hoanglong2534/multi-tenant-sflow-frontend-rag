/**
 * Cảnh "Báo cáo" của demo: ba thẻ số (đơn tháng này, thời gian duyệt trung bình, tỉ lệ duyệt), biểu đồ cột số đơn sáu tháng
 * và vòng tỉ lệ kết quả. Vẽ bằng HTML, CSS và SVG — trang công khai không nạp thư viện biểu đồ. Mọi con số là số minh hoạ.
 */
import { useTranslation } from 'react-i18next';

import { CountUp } from '@/components/motion/CountUp';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatNumber } from '@/utils/format/number';

import { REPORT_AVG_HOURS, REPORT_MONTHLY, REPORT_OUTCOMES, REPORT_STEP_MS } from '../demoData';
import { StepControls, type SceneProps } from '../SceneControls';
import { useSceneTimeline } from '../useDemoPlayer';

/** Bán kính vòng tỉ lệ (theo hệ toạ độ 0–100 của SVG). */
const RING_RADIUS = 40;
/** Chu vi vòng tỉ lệ. */
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
/** Ba nhịp: hiện thẻ số, biểu đồ cột, vòng tỉ lệ. */
const TOTAL_STEPS = 3;

/** Cảnh báo cáo. */
export function ReportScene({ playing, reduced, onDone }: SceneProps) {
  const { t } = useTranslation('a_platform');
  const language = currentLanguage();
  const timeline = useSceneTimeline({ total: TOTAL_STEPS, stepMs: REPORT_STEP_MS, playing, reduced, onDone });
  const maxCount = Math.max(...REPORT_MONTHLY.map((item) => item.count));
  const thisMonth = REPORT_MONTHLY[REPORT_MONTHLY.length - 1];
  const approvedPercent = REPORT_OUTCOMES.find((item) => item.key === 'approved')?.percent ?? 0;

  // Mỗi phần của vòng bắt đầu ngay sau phần trước
  let ringOffset = 0;
  const ringSegments = REPORT_OUTCOMES.map((item) => {
    const length = (item.percent / 100) * RING_LENGTH;
    const segment = { key: item.key, length, offset: ringOffset };
    ringOffset += length;
    return segment;
  });

  return (
    <div className="sl-scene sl-report-scene">
      <div className="sl-report-head">
        <span className="sl-pill sl-pill-muted">{t('landing.demo.report.sample')}</span>
      </div>
      <div className={`sl-kpis sl-reveal${timeline.step >= 1 ? ' is-shown' : ''}`}>
        <div className="sl-kpi">
          <span className="sl-muted">{t('landing.demo.report.thisMonth')}</span>
          <strong>{timeline.step >= 1 ? <CountUp value={thisMonth.count} format={(value) => formatNumber(value, language)} /> : '—'}</strong>
        </div>
        <div className="sl-kpi">
          <span className="sl-muted">{t('landing.demo.report.avgTime')}</span>
          <strong>{t('landing.demo.report.hours', { value: formatNumber(REPORT_AVG_HOURS, language, 1) })}</strong>
        </div>
        <div className="sl-kpi">
          <span className="sl-muted">{t('landing.demo.report.approvalRate')}</span>
          <strong>{timeline.step >= 1 ? <CountUp value={approvedPercent} format={(value) => `${formatNumber(value, language)}%`} /> : '—'}</strong>
        </div>
      </div>

      <div className="sl-report-body">
        <div className={`sl-panel sl-reveal${timeline.step >= 2 ? ' is-shown' : ''}`}>
          <div className="sl-panel-title">{t('landing.demo.report.monthly')}</div>
          <ul className={`sl-bars${timeline.step >= 2 ? ' is-grown' : ''}`} aria-label={t('landing.demo.report.monthly')}>
            {REPORT_MONTHLY.map((item, index) => (
              <li key={item.month} aria-label={t('landing.demo.report.barLabel', { month: item.month, count: item.count })}>
                {/* Khung cột cao cố định, cột chiếm phần trăm của khung — nhãn số và tháng nằm ngoài khung */}
                <span className="sl-bar-track" aria-hidden>
                  <span className="sl-bar" style={{ height: `${(item.count / maxCount) * 100}%`, ['--sl-i' as string]: index }} />
                </span>
                <span className="sl-bar-value" aria-hidden>
                  {item.count}
                </span>
                <span className="sl-bar-label" aria-hidden>
                  {item.month.slice(0, 2)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className={`sl-panel sl-reveal${timeline.step >= 3 ? ' is-shown' : ''}`}>
          <div className="sl-panel-title">{t('landing.demo.report.outcomes')}</div>
          <div className="sl-ring-wrap">
            <svg viewBox="0 0 100 100" className="sl-ring" role="img" aria-label={t('landing.demo.report.ringLabel', { percent: approvedPercent })}>
              <circle cx="50" cy="50" r={RING_RADIUS} className="sl-ring-track" />
              {ringSegments.map((segment) => (
                <circle
                  key={segment.key}
                  cx="50"
                  cy="50"
                  r={RING_RADIUS}
                  className={`sl-ring-seg sl-ring-${segment.key}`}
                  strokeDasharray={`${segment.length} ${RING_LENGTH}`}
                  strokeDashoffset={-segment.offset}
                />
              ))}
              <text x="50" y="54" textAnchor="middle" className="sl-ring-text">
                {approvedPercent}%
              </text>
            </svg>
            <ul className="sl-legend">
              {REPORT_OUTCOMES.map((item) => (
                <li key={item.key}>
                  <i className={`sl-ring-${item.key}`} aria-hidden />
                  {t(`landing.demo.report.outcome.${item.key}`)} <strong>{item.percent}%</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <StepControls timeline={timeline} reduced={reduced} />
    </div>
  );
}
