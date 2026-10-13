/**
 * Đổi ngôn ngữ Việt ↔ Anh (FR-78) — ở SCR-01, SCR-02 và thanh trên của SCR-08.
 * Áp ngay, không tải lại, không đăng xuất (NFR-26); người dùng tenant lưu vào hồ sơ (BR-69).
 */
import { GlobalOutlined } from '@ant-design/icons';
import { Select } from 'antd';
import { useTranslation } from 'react-i18next';

import { notifier } from '@/components/feedback/notifier';
import { changeLanguage } from '@/lib/i18n/languageSync';
import { useSessionStore } from '@/lib/store/sessionStore';
import { LANGUAGES, type Language } from '@/types/enums';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation('common');
  const language = useSessionStore((s) => s.language);
  const onChange = (next: Language) => {
    changeLanguage(next).catch(() => notifier.show({ code: 'MSG-59' }));
  };
  return (
    <Select<Language>
      value={language}
      onChange={onChange}
      variant={compact ? 'borderless' : 'outlined'}
      suffixIcon={<GlobalOutlined />}
      aria-label={t('language.label')}
      popupMatchSelectWidth={false}
      options={LANGUAGES.map((value) => ({ value, label: compact ? value.toUpperCase() : t(`language.${value}`) }))}
    />
  );
}
