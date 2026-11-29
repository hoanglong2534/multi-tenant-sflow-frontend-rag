/**
 * Vòng đời phiên đăng nhập — chỗ DUY NHẤT bắt đầu, khôi phục và kết thúc phiên.
 *
 * Đăng nhập → dọn sạch → ghi mã → nạp danh tính và tập quyền từ máy chủ → áp nhận diện, ngôn ngữ.
 * Đăng xuất · 401 · hết 8 giờ → dọn sạch mã, bộ đệm truy vấn, kho phiên, kho giao diện — không để lại dữ liệu
 * của doanh nghiệp trước trong bộ nhớ trình duyệt. Không có mã làm mới, không làm mới ngầm.
 */
import { notifier } from '@/components/feedback/notifier';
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

import { discardRescuedDrafts, draftOwnerOf, rescueDrafts } from './draftRescue';
import { useSessionStore } from './sessionStore';
import { clearToken, isExpired, readTokenClaims, writeToken } from './token';
import { useUiStore } from './uiStore';

/** Lý do quay về trang đăng nhập — trang đăng nhập CHỈ nhận các mã trong danh sách này từ địa chỉ */
export const LOGIN_REASONS = ['MSG-16', 'MSG-12'] as const satisfies readonly MsgCode[];
/** Một lý do quay về trang đăng nhập: phiên hết hạn, hoặc tài khoản bị khoá. */
export type LoginReason = (typeof LOGIN_REASONS)[number];

let expiryTimer: ReturnType<typeof setTimeout> | null = null;

function clearExpiryTimer(): void {
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = null;
}

/** Đồng hồ phía trình duyệt CHỈ để điều hướng sớm khi chạm `exp`; máy chủ vẫn là bên từ chối. */
function scheduleExpiry(): void {
  clearExpiryTimer();
  const claims = readTokenClaims();
  if (!claims) return;
  const remaining = claims.exp * 1000 - Date.now();
  // setTimeout chỉ nhận tối đa ~24,8 ngày
  expiryTimer = setTimeout(() => expireSession(), Math.max(0, Math.min(remaining, 2_147_000_000)));
}

/** Dọn mọi thứ phía trình duyệt — gọi trước khi ghi mã mới và khi kết thúc phiên */
function clearClientState(): void {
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
  await applyLanguage(me.user.language);
}

async function loadPlatformSession(): Promise<void> {
  const me = await queryClient.fetchQuery({
    queryKey: queryKeys.session.platformMe,
    queryFn: () => sessionApi.getPlatformMe(),
    staleTime: 0,
    meta: { errorMode: 'silent' },
  });
  useSessionStore.getState().setPlatformSession(me);
  await applyLanguage(readBrowserLanguage() ?? DEFAULT_LANGUAGE);
}

/** Gọi sau khi đăng nhập thành công. Dọn TRƯỚC khi ghi mã mới — đăng nhập doanh nghiệp B sau A không còn gì của A. */
export async function startSession(token: string): Promise<void> {
  clearClientState();
  writeToken(token);
  const claims = readTokenClaims(token);
  if (claims?.tenant) await loadTenantSession();
  else await loadPlatformSession();
  // Nội dung đang điền dở người trước để lại trên thẻ này thì bỏ; của chính người này thì giữ để trang điền lại
  discardRescuedDrafts(draftOwnerOf(useSessionStore.getState()));
  scheduleExpiry();
}

/** Mở trang hoặc tải lại: còn mã hợp lệ thì nạp lại tập quyền, không thì là khách */
export async function bootstrapSession(): Promise<void> {
  try {
    await restoreSession();
  } finally {
    // Màn chờ khởi động chuyển sang nấc kế tiếp dù có phiên hay không
    markBootSessionReady();
  }
}

async function restoreSession(): Promise<void> {
  const claims = readTokenClaims();
  if (!claims || isExpired(claims)) {
    clearToken();
    useSessionStore.getState().markAnonymous();
    await applyLanguage(readBrowserLanguage() ?? DEFAULT_LANGUAGE);
    // Có mã cũ đã hết hạn (mở lại thẻ hôm sau) thì nói rõ vì sao phải đăng nhập lại; chưa từng đăng nhập thì không báo gì
    if (claims) notifier.show({ code: 'MSG-16' });
    return;
  }
  try {
    if (claims.tenant) await loadTenantSession();
    else await loadPlatformSession();
    scheduleExpiry();
  } catch (error) {
    // Mã bị máy chủ từ chối, tài khoản hay doanh nghiệp đã bị khoá: bắt đầu lại từ trang đăng nhập
    endSession();
    // Mã bị từ chối: báo "phiên đã hết hạn"; bị khoá: báo đúng lý do máy chủ trả — không để người dùng về trang đăng nhập
    // mà không biết vì sao
    if (isAppError(error) && error.status === 401) {
      notifier.show({ code: 'MSG-16' });
      return;
    }
    if (isAppError(error) && error.status === 403) {
      notifier.showError(error, 'read');
      return;
    }
    // Máy chủ không trả lời hoặc lỗi máy chủ: vẫn về trang đăng nhập, nhưng báo "Không tải được dữ liệu"
    // để người dùng biết vì sao phải đăng nhập lại
    if (isAppError(error)) notifier.showError(error, 'read');
    else notifier.show({ code: 'MSG-50' });
  }
}

/** Nạp lại danh tính và tập quyền sau khi đổi mật khẩu, xác nhận quyền riêng tư, hoặc gặp 403 bất ngờ. */
export async function refreshSession(): Promise<void> {
  const { scope } = useSessionStore.getState();
  if (scope === 'TENANT') await loadTenantSession();
  else if (scope === 'PLATFORM') await loadPlatformSession();
}

/** Kết thúc phiên phía trình duyệt — không điều hướng */
function endSession(): void {
  clearToken();
  clearClientState();
  useSessionStore.getState().markAnonymous();
}

/** Đăng xuất: báo máy chủ để ghi nhật ký (lỗi cũng bỏ qua), rồi dọn sạch và thay mục lịch sử. */
export async function logout(): Promise<void> {
  const { scope, tenantCode } = useSessionStore.getState();
  try {
    if (scope) await sessionApi.logout(scope);
  } catch {
    // Đăng xuất phía trình duyệt vẫn phải xảy ra dù không ghi được nhật ký
  }
  discardRescuedDrafts();
  endSession();
  // Thay mục lịch sử: nút Quay lại không đưa về trang cần đăng nhập
  hardRedirect(loginPathFor(scope, tenantCode));
}

/**
 * 401 hoặc đồng hồ chạm `exp`: về đúng trang đăng nhập của phạm vi kèm lý do, nhớ màn đang dở để quay lại.
 * Mã doanh nghiệp lấy từ PHIÊN, không từ địa chỉ.
 */
export function expireSession(reason: LoginReason = 'MSG-16'): void {
  const session = useSessionStore.getState();
  const { scope, tenantCode, status } = session;
  if (status !== 'authenticated') return;
  const returnTo = currentLocation();
  // Cất nội dung biểu mẫu đang điền dở để người này đăng nhập lại thì trang điền lại, không mất công gõ lại
  rescueDrafts(draftOwnerOf(session));
  endSession();
  const query = new URLSearchParams({ reason, returnTo });
  hardRedirect(`${loginPathFor(scope, tenantCode)}?${query.toString()}`);
}
