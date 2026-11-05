/**
 * Phần "Câu hỏi thường gặp" trên trang giới thiệu: sáu câu dạng gập mở, mỗi lần mở một câu. Trang giữ câu đang mở để thẻ
 * tính năng "dữ liệu tách riêng" mở thẳng câu hỏi về bảo mật.
 */
import { Collapse } from 'antd';
import { useTranslation } from 'react-i18next';

import { LandingSection } from './LandingSection';

/** Khoá các câu hỏi, theo thứ tự hiện. */
export const FAQ_KEYS = ['security', 'setup', 'trial', 'upgrade', 'support', 'export'] as const;

/** Mã một câu hỏi. */
export type FaqKey = (typeof FAQ_KEYS)[number];

/** Props của `FaqSection`. */
interface FaqSectionProps {
  /** Mã neo của phần. */
  id: string;
  /** Câu đang mở; `null` = không câu nào mở. */
  openKey: FaqKey | null;
  /** Đổi câu đang mở. */
  onOpenChange: (key: FaqKey | null) => void;
}

/** Phần câu hỏi thường gặp. */
export function FaqSection({ id, openKey, onOpenChange }: FaqSectionProps) {
  const { t } = useTranslation('a_platform');
  return (
    <LandingSection id={id} title={t('landing.faq.title')} subtitle={t('landing.faq.subtitle')} tone="tinted">
      <Collapse
        accordion
        className="sl-faq"
        activeKey={openKey ?? undefined}
        onChange={(keys) => {
          const key = Array.isArray(keys) ? keys[0] : keys;
          onOpenChange((key as FaqKey | undefined) ?? null);
        }}
        items={FAQ_KEYS.map((key) => ({
          key,
          label: t(`landing.faq.${key}Q`),
          children: <p className="sl-faq-answer">{t(`landing.faq.${key}A`)}</p>,
        }))}
      />
    </LandingSection>
  );
}
