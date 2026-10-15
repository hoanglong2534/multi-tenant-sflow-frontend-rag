/**
 * Chỗ DUY NHẤT đọc, ghi, xoá mã đăng nhập (JWT) — lưu ở `localStorage`, khoá `sflow.token`.
 *
 * Mã đăng nhập chỉ mang DANH TÍNH: `sub`, `tenant` (chỉ phạm vi doanh nghiệp), `iat`, `exp`. KHÔNG mang tập quyền —
 * tập quyền lấy riêng từ máy chủ. Phần giải mã dưới đây KHÔNG kiểm chữ ký và chỉ dùng để:
 *   - biết phạm vi (nền tảng hay doanh nghiệp) mà điều hướng cho đúng cây,
 *   - biết `exp` để đưa người dùng về trang đăng nhập SỚM.
 * Đó là trải nghiệm, KHÔNG phải thẩm quyền: máy chủ kiểm chữ ký và hạn ở mọi yêu cầu. Không có mã làm mới.
 */
const TOKEN_KEY = 'sflow.token';

/** Ba thông tin danh tính đọc từ mã đăng nhập. */
export interface TokenClaims {
  /** Khoá người dùng. */
  sub: string;
  /** Mã doanh nghiệp: có → phạm vi doanh nghiệp; `null` → phạm vi nền tảng. */
  tenant: string | null;
  /** Giây kể từ mốc Unix */
  exp: number;
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Đọc mã đăng nhập đã lưu; `null` khi chưa có. */
export function readToken(): string | null {
  return storage()?.getItem(TOKEN_KEY) ?? null;
}

/** Lưu mã đăng nhập mới. */
export function writeToken(token: string): void {
  storage()?.setItem(TOKEN_KEY, token);
}

/** Xoá mã đăng nhập. */
export function clearToken(): void {
  storage()?.removeItem(TOKEN_KEY);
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
  const listener = (event: StorageEvent) => {
    if (event.key === TOKEN_KEY || event.key === null) handler();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
