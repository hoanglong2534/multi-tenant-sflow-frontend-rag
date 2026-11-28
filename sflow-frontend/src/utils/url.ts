/**
 * Kiểm `returnTo` trước khi điều hướng sau đăng nhập — chống chuyển hướng sang trang lạ.
 * Chỉ nhận đường dẫn TƯƠNG ĐỐI trong đúng cây của phiên vừa đăng nhập; không quay về trang đăng nhập, trạng thái, lần đầu.
 */
import type { Scope } from '@/types/enums';

/** Trả `returnTo` nếu an toàn để quay lại; không thì `null`. */
export function safeReturnTo(raw: string | null | undefined, scope: Scope, tenantCode: string | null): string | null {
  if (!raw) return null;
  // Chặn `//evil.com`, `/\evil.com`, `https://…`, ký tự điều khiển
  const hasControlChar = [...raw].some((char) => char.charCodeAt(0) < 0x20);
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || hasControlChar) return null;
  let url: URL;
  try {
    url = new URL(raw, window.location.origin);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  const path = url.pathname;
  const root = scope === 'PLATFORM' ? '/admin' : `/t/${tenantCode ?? ''}`;
  if (path !== root && !path.startsWith(`${root}/`)) return null;
  if (/\/(login|status|first-login)(\/|$)/.test(path)) return null;
  return `${path}${url.search}`;
}
