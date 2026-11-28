/**
 * Nút đổi ngôn ngữ Việt ↔ Anh — ở hai màn đăng nhập và thanh trên cùng của khung trang.
 * Áp ngay, không tải lại, không đăng xuất; người dùng doanh nghiệp được lưu vào hồ sơ.
 */
import { GlobalOutlined } from '@ant-design/icons';
import { Select } from 'antd';
import { useTranslation } from 'react-i18next';

import { notifier } from '@/components/feedback/notifier';
import { changeLanguage } from '@/lib/i18n/languageSync';
import { useSessionStore } from '@/lib/store/sessionStore';
import { LANGUAGES, type Language } from '@/types/enums';

/** Ô chọn ngôn ngữ; `compact` = gọn, không viền, chỉ hiện mã VI/EN. */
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
