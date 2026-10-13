/**
 * VÒNG ĐỜI PHIÊN — chỗ DUY NHẤT bắt đầu, khôi phục và kết thúc phiên (kế hoạch base §4).
 *
 * Đăng nhập → dọn sạch → ghi mã → nạp tập quyền từ EP-04-15/07 → áp nhận diện, ngôn ngữ.
 * Đăng xuất · 401 · hết 8 giờ → dọn sạch mã, bộ đệm truy vấn, kho phiên, kho giao diện — không để lại dữ liệu
 * của tenant trước trong bộ nhớ trình duyệt (BR-16, NFR-11). Không mã làm mới, không làm mới ngầm (ADR-15).
 */
import { pathOf } from '@/config/screens';
import { currentLocation, hardRedirect } from '@/lib/api/navigation';
import { sessionApi } from '@/lib/api/sessionApi';
import { isAppError } from '@/lib/api/envelope';
import { applyLanguage, readBrowserLanguage } from '@/lib/i18n/languageSync';
import { DEFAULT_LANGUAGE } from '@/lib/i18n/i18n';
import { markBootSessionReady } from '@/lib/motion';
import { queryClient } from '@/lib/query/queryClient';
import { queryKeys } from '@/lib/query/queryKeys';
import type { MsgCode } from '@/config/messages';
import type { Scope } from '@/types/enums';

import { useSessionStore } from './sessionStore';
import { clearToken, isExpired, readTokenClaims, writeToken } from './token';
import { useUiStore } from './uiStore';

/** Lý do quay về trang đăng nhập — trang đăng nhập CHỈ nhận các mã trong danh sách này từ địa chỉ */
export const LOGIN_REASONS = ['MSG-16', 'MSG-12'] as const satisfies readonly MsgCode[];
export type LoginReason = (typeof LOGIN_REASONS)[number];

let expiryTimer: ReturnType<typeof setTimeout> | null = null;

function clearExpiryTimer(): void {
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = null;
}

/** Đồng hồ phía trình duyệt CHỈ để điều hướng sớm khi chạm `exp`; máy chủ vẫn là bên từ chối (NFR-18) */
function scheduleExpiry(): void {
  clearExpiryTimer();
  const claims = readTokenClaims();
  if (!claims) return;
  const remaining = claims.exp * 1000 - Date.now();
  // setTimeout chỉ nhận tối đa ~24,8 ngày
  expiryTimer = setTimeout(() => expireSession(), Math.max(0, Math.min(remaining, 2_147_000_000)));
}

/** Dọn mọi thứ phía trình duyệt — gọi trước khi ghi mã mới và khi kết thúc phiên */
export function clearClientState(): void {
  clearExpiryTimer();
  void queryClient.cancelQueries();
  queryClient.clear();
  useSessionStore.getState().reset();
  useUiStore.getState().reset();
}

function loginPathFor(scope: Scope | null, tenantCode: string | null): string {
  return scope === 'TENANT' && tenantCode ? pathOf('SCR-02', { tenantCode }) : pathOf('SCR-01');
}

async function loadTenantSession(): Promise<void> {
  const me = await queryClient.fetchQuery({
    queryKey: queryKeys.session.tenantMe,
    queryFn: () => sessionApi.getTenantMe(),
    staleTime: 0,
    meta: { errorMode: 'silent' },
  });
  useSessionStore.getState().setTenantSession(me);
  applyLanguage(me.user.language);
}

async function loadPlatformSession(): Promise<void> {
  const me = await queryClient.fetchQuery({
    queryKey: queryKeys.session.platformMe,
    queryFn: () => sessionApi.getPlatformMe(),
    staleTime: 0,
    meta: { errorMode: 'silent' },
  });
  useSessionStore.getState().setPlatformSession(me);
  applyLanguage(readBrowserLanguage() ?? DEFAULT_LANGUAGE);
}

/** Sau EP-04-01 / EP-04-09 thành công. Dọn TRƯỚC khi ghi mã mới — đăng nhập tenant B sau A không còn gì của A */
export async function startSession(token: string): Promise<void> {
  clearClientState();
  writeToken(token);
  const claims = readTokenClaims(token);
  if (claims?.tenant) await loadTenantSession();
  else await loadPlatformSession();
  scheduleExpiry();
}

/** Mở trang hoặc tải lại: còn mã hợp lệ thì nạp lại tập quyền, không thì là khách */
export async function bootstrapSession(): Promise<void> {
  try {
    await restoreSession();
  } finally {
    // Màn chờ khởi động (HU-03) chuyển sang nấc kế tiếp dù có phiên hay không
    markBootSessionReady();
  }
}

async function restoreSession(): Promise<void> {
  const claims = readTokenClaims();
  if (!claims || isExpired(claims)) {
    clearToken();
    useSessionStore.getState().markAnonymous();
    applyLanguage(readBrowserLanguage() ?? DEFAULT_LANGUAGE);
    return;
  }
  try {
    if (claims.tenant) await loadTenantSession();
    else await loadPlatformSession();
    scheduleExpiry();
  } catch (error) {
    // Mã bị máy chủ từ chối, tài khoản hay doanh nghiệp đã bị khoá: bắt đầu lại từ trang đăng nhập
    endSession();
    if (isAppError(error) && error.status !== 401 && error.status !== 403) throw error;
  }
}

/** Nạp lại tập quyền sau khi đổi mật khẩu, xác nhận quyền riêng tư, hoặc gặp 403 bất ngờ (07 EP-04-15) */
export async function refreshSession(): Promise<void> {
  const { scope } = useSessionStore.getState();
  if (scope === 'TENANT') await loadTenantSession();
  else if (scope === 'PLATFORM') await loadPlatformSession();
}

/** Kết thúc phiên phía trình duyệt — không điều hướng */
export function endSession(): void {
  clearToken();
  clearClientState();
  useSessionStore.getState().markAnonymous();
}

/** Đăng xuất ở SCR-08: gọi EP-04-02/10 để ghi nhật ký (lỗi cũng bỏ qua), rồi dọn và thay lịch sử (FR-14) */
export async function logout(): Promise<void> {
  const { scope, tenantCode } = useSessionStore.getState();
  try {
    if (scope) await sessionApi.logout(scope);
  } catch {
    // Đăng xuất phía trình duyệt vẫn phải xảy ra dù không ghi được nhật ký (07 EP-04-02)
  }
  endSession();
  // Thay mục lịch sử: nút Quay lại không đưa về trang cần đăng nhập (FR-14)
  hardRedirect(loginPathFor(scope, tenantCode));
}

/**
 * 401 hoặc đồng hồ chạm `exp`: về đúng trang đăng nhập của phạm vi kèm lý do, nhớ màn đang dở để quay lại
 * (02 SCR-08 mục e, 04 §5.4). Mã tenant lấy từ PHIÊN, không từ địa chỉ.
 */
export function expireSession(reason: LoginReason = 'MSG-16'): void {
  const { scope, tenantCode, status } = useSessionStore.getState();
  if (status !== 'authenticated') return;
  const returnTo = currentLocation();
  endSession();
  const query = new URLSearchParams({ reason, returnTo });
  hardRedirect(`${loginPathFor(scope, tenantCode)}?${query.toString()}`);
}
