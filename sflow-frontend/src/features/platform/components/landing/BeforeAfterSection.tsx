/**
 * Phần "Trước và sau khi dùng SFLOW" trên trang giới thiệu: hai cột so sánh quy trình giấy tờ, thư điện tử với quy trình trên
 * SFLOW, mỗi cột bốn ý.
 */
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { LandingSection } from './LandingSection';

/** Khoá dịch bốn ý của mỗi cột. */
const POINTS = ['p1', 'p2', 'p3', 'p4'] as const;

/** Phần so sánh trước và sau. */
export function BeforeAfterSection() {
  const { t } = useTranslation('a_platform');
  return (
    <LandingSection title={t('landing.beforeAfter.title')} subtitle={t('landing.beforeAfter.subtitle')}>
      <div className="sl-compare">
        <div className="sl-compare-col sl-compare-before">
          <h3>{t('landing.beforeAfter.before')}</h3>
          <ul>
            {POINTS.map((key) => (
              <li key={key}>
                <CloseCircleFilled className="sl-icon-bad" aria-hidden />
                <span>{t(`landing.beforeAfter.beforePoint.${key}`)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sl-compare-col sl-compare-after">
          <h3>{t('landing.beforeAfter.after')}</h3>
          <ul>
            {POINTS.map((key) => (
              <li key={key}>
                <CheckCircleFilled className="sl-icon-good" aria-hidden />
                <span>{t(`landing.beforeAfter.afterPoint.${key}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </LandingSection>
  );
}
