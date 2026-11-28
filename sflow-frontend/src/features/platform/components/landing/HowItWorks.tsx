/**
 * Phần "Cách hoạt động — 3 bước" trên trang giới thiệu: tạo mẫu đơn → thiết lập quy trình → nhân viên gửi và theo dõi. Mỗi
 * bước có liên kết mở đúng cảnh tương ứng trong phần demo.
 */
import { CheckSquareOutlined, FormOutlined, ShareAltOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { DemoTab } from './demo/demoData';
import { LandingSection } from './LandingSection';

/** Ba bước: biểu tượng, khoá dịch, cảnh demo tương ứng. */
const STEPS: { icon: ReactNode; key: 'build' | 'flow' | 'run'; tab: DemoTab }[] = [
  { icon: <FormOutlined />, key: 'build', tab: 'form' },
  { icon: <ShareAltOutlined />, key: 'flow', tab: 'workflow' },
  { icon: <CheckSquareOutlined />, key: 'run', tab: 'approval' },
];

/** Props của `HowItWorks`. */
interface HowItWorksProps {
  /** Mở một cảnh của phần demo. */
  onOpenDemo: (tab: DemoTab) => void;
}

/** Phần ba bước sử dụng. */
export function HowItWorks({ onOpenDemo }: HowItWorksProps) {
  const { t } = useTranslation('a_platform');
  return (
    <LandingSection title={t('landing.how.title')} subtitle={t('landing.how.subtitle')}>
      <ol className="sl-how">
        {STEPS.map((step, index) => (
          <li key={step.key} className="sl-how-step">
            <span className="sl-how-number" aria-hidden>
              {index + 1}
            </span>
            <span className="sl-how-icon" aria-hidden>
              {step.icon}
            </span>
            <h3>{t(`landing.how.${step.key}Title`)}</h3>
            <p>{t(`landing.how.${step.key}Body`)}</p>
            <Button type="link" className="sl-inline-link" onClick={() => onOpenDemo(step.tab)}>
              {t('landing.seeDemo')} →
            </Button>
          </li>
        ))}
      </ol>
    </LandingSection>
  );
}
