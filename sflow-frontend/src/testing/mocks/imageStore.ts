/**
 * Kho ảnh của mock — logo doanh nghiệp và ảnh đại diện người dùng: nội dung ảnh (dạng data URL) lưu ở khoá localStorage
 * riêng, còn vùng dữ liệu chỉ giữ địa chỉ giả (`mock-logo:…`, `mock-avatar:…`). Tách ra để dữ liệu mock chính — và các bản
 * sao lưu chụp lại nó — không phình theo ảnh. Bộ mock nào trả địa chỉ ảnh cho giao diện đều đổi địa chỉ giả thành ảnh thật
 * qua `resolveLogoUrl` / `resolveAvatarUrl`.
 */

/** Một loại ảnh trong kho: tiền tố khoá lưu và tiền tố địa chỉ giả. */
interface ImageKind {
  /** Tiền tố khoá localStorage chứa nội dung ảnh. */
  keyPrefix: string;
  /** Tiền tố địa chỉ giả ghi vào vùng dữ liệu. */
  scheme: string;
}

const LOGO: ImageKind = { keyPrefix: 'sflow.mock.logo.', scheme: 'mock-logo:' };
const AVATAR: ImageKind = { keyPrefix: 'sflow.mock.avatar.', scheme: 'mock-avatar:' };

/** Lưu ảnh theo khoá; trả địa chỉ giả để ghi vào vùng dữ liệu. Trình duyệt hết chỗ lưu → ném lỗi. */
function storeImage(kind: ImageKind, ownerKey: string, dataUrl: string): string {
  window.localStorage.setItem(kind.keyPrefix + ownerKey, dataUrl);
  // Thêm mốc thời gian để mỗi lần tải là một địa chỉ mới — trình duyệt không dùng lại ảnh cũ trong bộ nhớ đệm
  return `${kind.scheme}${ownerKey}:${Date.now()}`;
}

/** Xoá ảnh theo khoá. */
function removeImage(kind: ImageKind, ownerKey: string): void {
  try {
    window.localStorage.removeItem(kind.keyPrefix + ownerKey);
  } catch {
    // Trình duyệt chặn lưu trữ — không có gì để xoá
  }
}

/** Đổi địa chỉ giả thành ảnh thật; địa chỉ thật trả nguyên; `null` khi ảnh đã mất. */
function resolveImage(kind: ImageKind, ownerKey: string, url: string | null): string | null {
  if (!url?.startsWith(kind.scheme)) return url;
  try {
    return window.localStorage.getItem(kind.keyPrefix + ownerKey);
  } catch {
    return null;
  }
}

/** Khoá ảnh đại diện: mã doanh nghiệp + khoá người dùng — hai doanh nghiệp có thể cùng có người dùng số 1. */
function avatarKey(tenantCode: string, userId: number): string {
  return `${tenantCode}.${userId}`;
}

/** Lưu ảnh logo của một doanh nghiệp; trả địa chỉ giả để ghi vào cấu hình. */
export function storeLogo(tenantCode: string, dataUrl: string): string {
  return storeImage(LOGO, tenantCode, dataUrl);
}

/** Xoá ảnh logo của một doanh nghiệp (khôi phục mặc định). */
export function removeLogo(tenantCode: string): void {
  removeImage(LOGO, tenantCode);
}

/**
 * Đổi địa chỉ logo đang lưu thành địa chỉ ảnh giao diện hiển thị được.
 * @returns địa chỉ thật như cũ khi không phải địa chỉ giả; `null` khi ảnh đã mất (ví dụ người dùng xoá dữ liệu trình duyệt).
 */
export function resolveLogoUrl(tenantCode: string, logoUrl: string | null): string | null {
  return resolveImage(LOGO, tenantCode, logoUrl);
}

/** Lưu ảnh đại diện của một người dùng; trả địa chỉ giả để ghi vào hồ sơ. */
export function storeAvatar(tenantCode: string, userId: number, dataUrl: string): string {
  return storeImage(AVATAR, avatarKey(tenantCode, userId), dataUrl);
}

/** Xoá ảnh đại diện của một người dùng. */
export function removeAvatar(tenantCode: string, userId: number): void {
  removeImage(AVATAR, avatarKey(tenantCode, userId));
}

/** Đổi địa chỉ ảnh đại diện đang lưu thành địa chỉ ảnh hiển thị được; `null` khi chưa có ảnh hoặc ảnh đã mất. */
export function resolveAvatarUrl(tenantCode: string, userId: number, avatarUrl: string | null): string | null {
  return resolveImage(AVATAR, avatarKey(tenantCode, userId), avatarUrl);
}
