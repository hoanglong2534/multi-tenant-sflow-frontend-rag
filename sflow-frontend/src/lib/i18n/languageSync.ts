/**
 * Đổi ngôn ngữ giao diện: đổi NGAY, không tải lại trang, không đăng xuất.
 * - Người dùng doanh nghiệp: lưu vào hồ sơ trên máy chủ — vì thư điện tử gửi theo ngôn ngữ của NGƯỜI NHẬN.
 * - Quản trị viên nền tảng và người chưa đăng nhập: chỉ lưu ở trình duyệt.
 */
import { sessionApi } from '@/lib/api/sessionApi';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isLanguage, type Language } from '@/types/enums';

import { DEFAULT_LANGUAGE, i18n } from './i18n';

const BROWSER_LANGUAGE_KEY = 'sflow.lang';

/** Đọc ngôn ngữ đã lưu ở trình duyệt; `null` khi chưa lưu hoặc không đọc được bộ nhớ trình duyệt. */
export function readBrowserLanguage(): Language | null {
  try {
    const stored = window.localStorage.getItem(BROWSER_LANGUAGE_KEY);
    return isLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

function writeBrowserLanguage(language: Language): void {
  try {
    window.localStorage.setItem(BROWSER_LANGUAGE_KEY, language);
  } catch {
    // Trình duyệt chặn lưu trữ — ngôn ngữ vẫn đổi trong phiên này
  }
}

/** Áp ngôn ngữ vào giao diện, không lưu đi đâu — dùng khi nạp phiên (ngôn ngữ đã nằm trong hồ sơ) */
export function applyLanguage(language: Language): void {
  void i18n.changeLanguage(language);
  document.documentElement.lang = language;
  useSessionStore.getState().setLanguage(language);
}

/** Ngôn ngữ lúc mở trang khi chưa có phiên: lựa chọn đã lưu ở trình duyệt, không thì tiếng Việt. */
export function initialLanguage(): Language {
  return readBrowserLanguage() ?? DEFAULT_LANGUAGE;
}

/** Người dùng chủ động đổi ngôn ngữ ở thanh trên cùng hoặc màn đăng nhập. */
export async function changeLanguage(language: Language): Promise<void> {
  const { scope, language: previous } = useSessionStore.getState();
  applyLanguage(language);
  if (scope === 'TENANT') {
    try {
      await sessionApi.updateLanguage(language);
    } catch (error) {
      applyLanguage(previous);
      throw error;
    }
  } else {
    writeBrowserLanguage(language);
  }
}
