/**
 * Cất tạm nội dung biểu mẫu đang điền dở lúc phiên đăng nhập hết hạn, để đúng người đó đăng nhập lại thì trang điền lại
 * được. Chỉ nằm trong bộ nhớ của thẻ trình duyệt (`sessionStorage`) — đóng thẻ là mất; người dùng tự đăng xuất hoặc người
 * khác đăng nhập trên thẻ này thì xoá.
 */
import { DAY_MS } from '@/utils/format/dateTime';

const KEY_PREFIX = 'sflow.draft.';
/** Bản cất cũ hơn mốc này thì bỏ, mili giây (1 ngày). */
const MAX_AGE_MS = DAY_MS;

/** Hàm chụp nội dung đang điền của một trang; trả `null` khi không có gì cần cất. */
type DraftSnapshot = () => unknown;

/** Một bản cất trong bộ nhớ thẻ. */
interface StoredDraft {
  /** Người đã điền — dạng `phạm vi:mã doanh nghiệp:mã người dùng`. */
  owner: string;
  /** Lúc cất, mili giây. */
  savedAt: number;
  /** Nội dung trang tự chụp. */
  value: unknown;
}

const snapshots = new Map<string, DraftSnapshot>();

/** Bộ nhớ của thẻ; `null` khi trình duyệt chặn (chế độ riêng tư chặt). */
function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    // Trình duyệt chặn bộ nhớ: không cất được thì thôi, việc chuyển về trang đăng nhập vẫn phải chạy
    return null;
  }
}

/** Đọc một bản cất; `null` khi không có hoặc hỏng. */
function readDraft(store: Storage, storageKey: string): StoredDraft | null {
  const raw = store.getItem(storageKey);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as StoredDraft;
  } catch {
    // Bản cất hỏng (sửa tay, khác phiên bản) — coi như không có
    return null;
  }
}

/** Các khoá bản cất đang có trong bộ nhớ thẻ. */
function draftKeys(store: Storage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (key?.startsWith(KEY_PREFIX)) keys.push(key);
  }
  return keys;
}

/** Người đang đăng nhập dưới dạng chuỗi so được — bản cất chỉ trả lại cho đúng người này. */
export function draftOwnerOf(session: { scope: string | null; tenantCode: string | null; user: { id: number } | null }): string {
  return `${session.scope ?? ''}:${session.tenantCode ?? ''}:${session.user?.id ?? ''}`;
}

/** Trang có biểu mẫu dở đăng ký hàm chụp nội dung; gọi hàm trả về để huỷ đăng ký khi rời trang. */
export function registerDraftSnapshot(key: string, snapshot: DraftSnapshot): () => void {
  snapshots.set(key, snapshot);
  return () => {
    if (snapshots.get(key) === snapshot) snapshots.delete(key);
  };
}

/** Phiên vừa hết hạn: cất nội dung của mọi trang đang đăng ký, gắn với người đang đăng nhập. */
export function rescueDrafts(owner: string): void {
  const store = tabStorage();
  if (!store) return;
  for (const [key, snapshot] of snapshots) {
    const value = snapshot();
    if (value === null || value === undefined) continue;
    const draft: StoredDraft = { owner, savedAt: Date.now(), value };
    try {
      store.setItem(KEY_PREFIX + key, JSON.stringify(draft));
    } catch {
      // Bộ nhớ thẻ đầy — mất bản cất này, nhưng không được chặn việc chuyển về trang đăng nhập
    }
  }
}

/**
 * Đọc bản cất của một trang nếu đúng người và còn hạn; `null` khi không có. Chỉ đọc, không xoá — React có thể gọi hàm khởi
 * tạo trạng thái hai lần, nên trang xoá riêng bằng `forgetRescuedDraft` sau khi đã gắn.
 */
export function peekRescuedDraft(key: string, owner: string): unknown {
  const store = tabStorage();
  if (!store) return null;
  const draft = readDraft(store, KEY_PREFIX + key);
  if (!draft || draft.owner !== owner || Date.now() - draft.savedAt > MAX_AGE_MS) return null;
  return draft.value;
}

/** Xoá bản cất của một trang — sau khi trang đã điền lại, để lần mở sau không điền lại lần nữa. */
export function forgetRescuedDraft(key: string): void {
  tabStorage()?.removeItem(KEY_PREFIX + key);
}

/** Xoá bản cất không thuộc `owner`; không truyền `owner` thì xoá hết (người dùng tự đăng xuất). */
export function discardRescuedDrafts(owner?: string): void {
  const store = tabStorage();
  if (!store) return;
  for (const key of draftKeys(store)) {
    if (owner === undefined || readDraft(store, key)?.owner !== owner) store.removeItem(key);
  }
}
