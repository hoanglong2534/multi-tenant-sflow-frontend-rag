/**
 * Phần bốn tính năng chính trên trang giới thiệu: mẫu đơn và quy trình tự dựng, phân công tự động, trợ lý ảo, dữ liệu tách riêng.
 * Ba thẻ đầu có liên kết mở đúng cảnh trong phần demo; thẻ dữ liệu tách riêng mở câu hỏi về bảo mật ở phần hỏi đáp.
 */
import { ApartmentOutlined, FormOutlined, RobotOutlined, SafetyOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { DemoTab } from './demo/demoData';
import { LandingSection } from './LandingSection';

/** Bốn tính năng: biểu tượng, khoá dịch, cảnh demo tương ứng (`null` = thẻ trỏ sang phần hỏi đáp). */
const FEATURES: { icon: ReactNode; key: 'forms' | 'assign' | 'assistant' | 'isolation'; tab: DemoTab | null }[] = [
  { icon: <FormOutlined />, key: 'forms', tab: 'form' },
  { icon: <ApartmentOutlined />, key: 'assign', tab: 'assign' },
  { icon: <RobotOutlined />, key: 'assistant', tab: 'assistant' },
  { icon: <SafetyOutlined />, key: 'isolation', tab: null },
];

/** Props của `FeaturesSection`. */
interface FeaturesSectionProps {
  /** Mã neo của phần. */
  id: string;
  /** Mở một cảnh của phần demo. */
  onOpenDemo: (tab: DemoTab) => void;
  /** Mở câu hỏi về bảo mật ở phần hỏi đáp. */
  onOpenSecurityFaq: () => void;
}

/** Phần bốn tính năng chính. */
export function FeaturesSection({ id, onOpenDemo, onOpenSecurityFaq }: FeaturesSectionProps) {
  const { t } = useTranslation('a_platform');
  return (
    <LandingSection id={id} title={t('landing.featuresTitle')} tone="tinted">
      <div className="sl-grid sl-grid-4">
        {FEATURES.map((feature) => (
          <article key={feature.key} className="sl-card sl-card-hover" data-testid="feature-card">
            <span className="sl-card-icon" aria-hidden>
              {feature.icon}
            </span>
            <h3>{t(`landing.feature.${feature.key}Title`)}</h3>
            <p>{t(`landing.feature.${feature.key}Body`)}</p>
            <Button
              type="link"
              className="sl-inline-link sl-card-link"
              onClick={() => (feature.tab ? onOpenDemo(feature.tab) : onOpenSecurityFaq())}
            >
              {feature.tab ? t('landing.seeDemo') : t('landing.feature.isolationLink')} →
            </Button>
          </article>
        ))}
      </div>
    </LandingSection>
  );
}
