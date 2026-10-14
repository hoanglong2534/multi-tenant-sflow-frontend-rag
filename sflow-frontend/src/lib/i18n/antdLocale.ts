/**
 * Ghép ngôn ngữ của antd (lịch, phân trang, nút mặc định) với ngôn ngữ giao diện (NFR-25, ADR-06).
 * Ô chọn ngày của antd tính bằng dayjs — đổi luôn ngôn ngữ của dayjs để tên tháng, thứ trong lịch theo giao diện.
 */
import type { Locale } from 'antd/es/locale';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';

import type { Language } from '@/types/enums';

const ANTD_LOCALES: Record<Language, Locale> = { vi: viVN, en: enUS };

/** Trả gói ngôn ngữ của antd ứng với ngôn ngữ giao diện, đồng thời đổi ngôn ngữ của dayjs cho lịch chọn ngày. */
export function antdLocaleOf(language: Language): Locale {
  // Gọi lại mỗi lần vẽ cũng không sao: đặt cùng một ngôn ngữ nhiều lần không đổi gì
  dayjs.locale(language);
  return ANTD_LOCALES[language];
}
