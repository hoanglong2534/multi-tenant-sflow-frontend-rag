/**
 * Đổi ngôn ngữ giao diện: đổi NGAY, không tải lại trang, không đăng xuất.
 * - Người dùng doanh nghiệp: lưu vào hồ sơ trên máy chủ — vì thư điện tử gửi theo ngôn ngữ của NGƯỜI NHẬN.
 * - Quản trị viên nền tảng và người chưa đăng nhập: chỉ lưu ở trình duyệt.
 */
import { notifier } from '@/components/feedback/notifier';
import { sessionApi } from '@/lib/api/sessionApi';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isLanguage, type Language } from '@/types/enums';

import { DEFAULT_LANGUAGE, i18n, loadLanguage } from './i18n';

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

/**
 * Áp ngôn ngữ vào giao diện, không lưu đi đâu — dùng khi nạp phiên (ngôn ngữ đã nằm trong hồ sơ).
 * Tải bản dịch trước khi đổi; tải hỏng (mất mạng) thì giữ tiếng Việt và báo "Không tải được dữ liệu" — không chặn đăng nhập vì bản dịch.
 */
export async function applyLanguage(language: Language): Promise<void> {
  let applied = language;
  try {
    await loadLanguage(language);
  } catch {
    // Lỗi đã được báo cho người dùng; giao diện vẫn chạy bằng tiếng Việt có sẵn
    notifier.show({ code: 'MSG-50' });
    applied = DEFAULT_LANGUAGE;
  }
  // eslint-disable-next-line no-restricted-syntax -- chỗ duy nhất được đổi ngôn ngữ, bản dịch đã nạp ở trên
  await i18n.changeLanguage(applied);
  document.documentElement.lang = applied;
  useSessionStore.getState().setLanguage(applied);
}

/** Người dùng chủ động đổi ngôn ngữ ở thanh trên cùng hoặc màn đăng nhập. */
export async function changeLanguage(language: Language): Promise<void> {
  const { scope, language: previous } = useSessionStore.getState();
  // Người dùng tự chọn: tải bản dịch hỏng thì báo lỗi cho họ thấy, không lặng lẽ giữ ngôn ngữ cũ
  await loadLanguage(language);
  await applyLanguage(language);
  if (scope === 'TENANT') {
    try {
      await sessionApi.updateLanguage(language);
    } catch (error) {
      await applyLanguage(previous);
      throw error;
    }
  } else {
    writeBrowserLanguage(language);
  }
}
