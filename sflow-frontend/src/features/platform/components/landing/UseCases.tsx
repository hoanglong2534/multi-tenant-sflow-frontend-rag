/**
 * Phần "Ứng dụng theo phòng ban" trên trang giới thiệu: bốn thẻ Nhân sự, Kế toán, Hành chính, IT, mỗi thẻ hai loại đơn ví dụ.
 * Chỉ là ví dụ loại đơn doanh nghiệp tự dựng được, không phải mẫu đơn có sẵn.
 */
import { CalculatorOutlined, DesktopOutlined, ShoppingOutlined, TeamOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { LandingSection } from './LandingSection';

/** Bốn phòng ban: biểu tượng + khoá dịch. */
const DEPARTMENTS: { icon: ReactNode; key: 'hr' | 'accounting' | 'admin' | 'it' }[] = [
  { icon: <TeamOutlined />, key: 'hr' },
  { icon: <CalculatorOutlined />, key: 'accounting' },
  { icon: <ShoppingOutlined />, key: 'admin' },
  { icon: <DesktopOutlined />, key: 'it' },
];

/** Khoá dịch hai loại đơn ví dụ của mỗi phòng. */
const EXAMPLES = ['e1', 'e2'] as const;

/** Phần ứng dụng theo phòng ban. */
export function UseCases() {
  const { t } = useTranslation('a_platform');
  return (
    <LandingSection title={t('landing.useCases.title')} subtitle={t('landing.useCases.subtitle')}>
      <div className="sl-grid sl-grid-4">
        {DEPARTMENTS.map((department) => (
          <article key={department.key} className="sl-card sl-card-hover">
            <span className="sl-card-icon" aria-hidden>
              {department.icon}
            </span>
            <h3>{t(`landing.useCases.${department.key}.name`)}</h3>
            <ul className="sl-usecase-list">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <strong>{t(`landing.useCases.${department.key}.${example}Title`)}</strong>
                  <span>{t(`landing.useCases.${department.key}.${example}Body`)}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </LandingSection>
  );
}
