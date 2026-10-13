/** Ghép ngôn ngữ của antd (lịch, phân trang, nút mặc định) với ngôn ngữ giao diện (NFR-25, ADR-06). */
import type { Locale } from 'antd/es/locale';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';

import type { Language } from '@/types/enums';

const ANTD_LOCALES: Record<Language, Locale> = { vi: viVN, en: enUS };

export function antdLocaleOf(language: Language): Locale {
  return ANTD_LOCALES[language];
}
