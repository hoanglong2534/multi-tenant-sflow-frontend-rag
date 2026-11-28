/**
 * Chỗ DUY NHẤT đọc, ghi, xoá mã đăng nhập (JWT) — lưu ở `localStorage`, khoá `sflow.token`.
 * Riêng chế độ mock: mỗi thẻ trình duyệt giữ mã của mình ở `sessionStorage` để mở nhiều thẻ, mỗi thẻ một tài khoản, dùng
 * chung dữ liệu giả (dữ liệu giả nằm ở `localStorage`, chung cho mọi thẻ). API thật vẫn một phiên cho cả trình duyệt.
 *
 * Mã đăng nhập chỉ mang DANH TÍNH: `sub`, `tenant` (chỉ phạm vi doanh nghiệp), `iat`, `exp`. KHÔNG mang tập quyền —
 * tập quyền lấy riêng từ máy chủ. Phần giải mã dưới đây KHÔNG kiểm chữ ký và chỉ dùng để:
 *   - biết phạm vi (nền tảng hay doanh nghiệp) mà điều hướng cho đúng cây,
 *   - biết `exp` để đưa người dùng về trang đăng nhập SỚM.
 * Đó là trải nghiệm, KHÔNG phải thẩm quyền: máy chủ kiểm chữ ký và hạn ở mọi yêu cầu. Không có mã làm mới.
 */
import { env } from '@/config/env';

const TOKEN_KEY = 'sflow.token';

/** `true` khi mỗi thẻ giữ phiên riêng — chỉ chế độ mock, để thử nhiều tài khoản cùng lúc trên cùng dữ liệu giả. */
const TOKEN_PER_TAB = env.apiMode === 'mock';

/** Giá trị đánh dấu thẻ đã đăng xuất — để thẻ không tự nhận lại mã đăng nhập của thẻ khác (chỉ chế độ mock). */
const SIGNED_OUT = '';

/** Ba thông tin danh tính đọc từ mã đăng nhập. */
export interface TokenClaims {
  /** Khoá người dùng. */
  sub: string;
  /** Mã doanh nghiệp: có → phạm vi doanh nghiệp; `null` → phạm vi nền tảng. */
  tenant: string | null;
  /** Giây kể từ mốc Unix */
  exp: number;
}

/** Kho dùng chung mọi thẻ; `null` khi trình duyệt chặn lưu trữ. */
function sharedStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Kho riêng của thẻ này (chỉ dùng ở chế độ mock); `null` khi trình duyệt chặn lưu trữ. */
function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Đọc mã đăng nhập đã lưu; `null` khi chưa có.
 * Ở chế độ mock, thẻ mới mở chưa có mã riêng thì nhận mã đăng nhập gần nhất của trình duyệt rồi giữ làm của mình — sau đó
 * thẻ khác đăng nhập tài khoản khác cũng không đổi phiên của thẻ này. Thẻ đã đăng xuất thì không nhận nữa.
 */
export function readToken(): string | null {
  const shared = sharedStorage()?.getItem(TOKEN_KEY) ?? null;
  if (!TOKEN_PER_TAB) return shared;
  const own = tabStorage()?.getItem(TOKEN_KEY) ?? null;
  if (own === SIGNED_OUT) return null;
  if (own !== null) return own;
  if (shared) tabStorage()?.setItem(TOKEN_KEY, shared);
  return shared;
}

/** Lưu mã đăng nhập mới. */
export function writeToken(token: string): void {
  sharedStorage()?.setItem(TOKEN_KEY, token);
  if (TOKEN_PER_TAB) tabStorage()?.setItem(TOKEN_KEY, token);
}

/**
 * Xoá mã đăng nhập. Ở chế độ mock chỉ xoá mã của thẻ này và đánh dấu thẻ đã đăng xuất; mã dùng chung chỉ xoá khi đó cũng
 * là mã của thẻ này (thẻ khác đã đăng nhập tài khoản khác sau đó thì giữ nguyên cho thẻ mới mở nhận).
 */
export function clearToken(): void {
  if (!TOKEN_PER_TAB) {
    sharedStorage()?.removeItem(TOKEN_KEY);
    return;
  }
  const own = tabStorage()?.getItem(TOKEN_KEY) ?? null;
  tabStorage()?.setItem(TOKEN_KEY, SIGNED_OUT);
  if (own && sharedStorage()?.getItem(TOKEN_KEY) === own) sharedStorage()?.removeItem(TOKEN_KEY);
}

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Giải phần thân mã thông báo — trả null nếu sai dạng. Bỏ qua mọi claim khác ba claim danh tính. */
export function readTokenClaims(token: string | null = readToken()): TokenClaims | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload: unknown = JSON.parse(decodeBase64Url(parts[1] ?? ''));
    if (typeof payload !== 'object' || payload === null) return null;
    const { sub, tenant, exp } = payload as Record<string, unknown>;
    if ((typeof sub !== 'string' && typeof sub !== 'number') || typeof exp !== 'number') return null;
    return { sub: String(sub), tenant: typeof tenant === 'string' ? tenant : null, exp };
  } catch {
    return null;
  }
}

/** `true` khi mã đăng nhập đã hết hạn tại thời điểm `nowMs`. */
export function isExpired(claims: TokenClaims, nowMs: number = Date.now()): boolean {
  return claims.exp * 1000 <= nowMs;
}

/**
 * Báo khi tab khác đổi hoặc xoá mã thông báo — ví dụ tab kia đăng nhập sang tenant khác.
 * Không để tab này tiếp tục hiển thị giao diện tenant cũ trong khi gửi mã của tenant mới.
 */
export function onTokenChangedElsewhere(handler: () => void): () => void {
  // Mock: mỗi thẻ giữ phiên riêng nên thẻ khác đăng nhập không ảnh hưởng thẻ này
  if (TOKEN_PER_TAB) return () => undefined;
  const listener = (event: StorageEvent) => {
    if (event.key === TOKEN_KEY || event.key === null) handler();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
