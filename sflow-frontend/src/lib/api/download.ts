/**
 * Tải tệp (07 §1.10): điểm cuối trả luồng tệp kèm `Content-Disposition: attachment; filename*=UTF-8''…`.
 * Lỗi vẫn là envelope JSON với mã HTTP đúng — responseInterceptor đọc được cả khi phản hồi là Blob.
 * Trình duyệt lưu tệp bằng Blob + `URL.createObjectURL`, không mở tab mới, không lộ mã thông báo lên địa chỉ.
 */

/** Đợi bao lâu sau khi bấm tải rồi mới thu hồi địa chỉ tạm của tệp. */
const REVOKE_DELAY_MS = 1_000;

/** Một tệp đã tải về bộ nhớ, sẵn sàng lưu xuống máy người dùng. */
export interface DownloadedFile {
  /** Nội dung tệp. */
  blob: Blob;
  /** Tên tệp khi lưu, có thể có dấu tiếng Việt. */
  filename: string;
}

/**
 * Lấy tên tệp từ header `Content-Disposition`; ưu tiên `filename*` (mã hoá UTF-8, giữ dấu tiếng Việt).
 * @param fallback tên dùng khi header không có hoặc hỏng.
 */
export function filenameFromDisposition(header: unknown, fallback: string): string {
  const value = typeof header === 'string' ? header : '';
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(value)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // Tên mã hoá sai thì bỏ qua, thử dạng `filename=` thường ở dưới
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(value)?.[1];
  return plain?.trim() || fallback;
}

/** Cho trình duyệt lưu tệp xuống máy người dùng bằng một liên kết tạm, không mở tab mới. */
export function saveFile({ blob, filename }: DownloadedFile): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Thu hồi ngay thì một số trình duyệt huỷ lượt tải — chờ một chút cho trình duyệt nhận tệp
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
