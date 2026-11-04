/**
 * Nhận ra lỗi tải mã của một trang (tệp `.js` tách riêng) — thường do vừa deploy bản mới, tệp cũ không còn trên máy chủ —
 * và tải lại cả trang đúng một lần để trình duyệt nhận danh sách tệp mới.
 */

/** Khoá đánh dấu đã tự tải lại một lần, giữ trong phiên của thẻ này. */
const RELOAD_FLAG_KEY = 'sflow.chunk-reload';

/** Câu lỗi của Chrome/Edge, Firefox, Safari khi không tải được một mô-đun nhập động. */
const CHUNK_ERROR_PATTERN = /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i;

/** Lỗi có phải do không tải được tệp mã của trang không. */
export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR_PATTERN.test(error.message);
}

/**
 * Tải lại trang một lần sau lỗi tải mã. Không tải lại khi đang mất mạng (tải lại chỉ ra trang lỗi của trình duyệt) hoặc đã tải
 * lại một lần mà vẫn lỗi (tệp hỏng thật — để trang báo lỗi, không lặp vô hạn).
 * @returns `true` khi đã bắt đầu tải lại.
 */
export function reloadOnceForNewVersion(): boolean {
  if (!navigator.onLine) return false;
  try {
    if (sessionStorage.getItem(RELOAD_FLAG_KEY)) return false;
    sessionStorage.setItem(RELOAD_FLAG_KEY, '1');
  } catch {
    // Trình duyệt chặn lưu trữ phiên thì không đánh dấu được — không tự tải lại để tránh lặp vô hạn
    return false;
  }
  window.location.reload();
  return true;
}

/** Xoá dấu "đã tự tải lại" sau khi tải mã thành công, để lần deploy sau vẫn tự tải lại được. */
export function clearChunkReloadFlag(): void {
  try {
    sessionStorage.removeItem(RELOAD_FLAG_KEY);
  } catch {
    // Không xoá được thì lần sau chỉ không tự tải lại — trang vẫn báo lỗi và người dùng tự tải lại
  }
}
