/**
 * Kho logo của mock: nội dung ảnh (dạng data URL) lưu ở một khoá localStorage riêng cho từng doanh nghiệp, còn vùng dữ liệu
 * chỉ giữ địa chỉ giả `mock-logo:…`. Tách ra để dữ liệu mock chính — và các bản sao lưu chụp lại nó — không phình theo ảnh.
 * Bộ mock nào trả `logoUrl` cho giao diện đều đổi địa chỉ giả thành ảnh thật qua `resolveLogoUrl`.
 */
const KEY_PREFIX = 'sflow.mock.logo.';
const FAKE_SCHEME = 'mock-logo:';

/** Lưu ảnh logo của một doanh nghiệp; trả địa chỉ giả để ghi vào cấu hình. Trình duyệt hết chỗ lưu → ném lỗi. */
export function storeLogo(tenantCode: string, dataUrl: string): string {
  window.localStorage.setItem(KEY_PREFIX + tenantCode, dataUrl);
  // Thêm mốc thời gian để mỗi lần tải là một địa chỉ mới — trình duyệt không dùng lại ảnh cũ trong bộ nhớ đệm
  return `${FAKE_SCHEME}${tenantCode}:${Date.now()}`;
}

/** Xoá ảnh logo của một doanh nghiệp (khôi phục mặc định). */
export function removeLogo(tenantCode: string): void {
  try {
    window.localStorage.removeItem(KEY_PREFIX + tenantCode);
  } catch {
    // Trình duyệt chặn lưu trữ — không có gì để xoá
  }
}

/**
 * Đổi địa chỉ logo đang lưu thành địa chỉ ảnh giao diện hiển thị được.
 * @returns địa chỉ thật như cũ khi không phải địa chỉ giả; `null` khi ảnh đã mất (ví dụ người dùng xoá dữ liệu trình duyệt).
 */
export function resolveLogoUrl(tenantCode: string, logoUrl: string | null): string | null {
  if (!logoUrl?.startsWith(FAKE_SCHEME)) return logoUrl;
  try {
    return window.localStorage.getItem(KEY_PREFIX + tenantCode);
  } catch {
    return null;
  }
}
