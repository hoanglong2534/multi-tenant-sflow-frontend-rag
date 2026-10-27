/** Đọc thông tin tệp ảnh ở trình duyệt: đuôi tệp, kích thước điểm ảnh, nội dung dạng data URL — dùng để kiểm ảnh trước khi tải lên. */

/** Kích thước một ảnh, đơn vị điểm ảnh. */
interface ImageSize {
  /** Bề rộng. */
  width: number;
  /** Chiều cao. */
  height: number;
}

/** Số byte của 1 MB — dùng khi đổi dung lượng sang MB để hiện cho người dùng. */
export const BYTES_PER_MB = 1024 * 1024;

/** Đuôi tệp viết thường, không có dấu chấm; `''` khi tên tệp không có đuôi. */
export function fileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  return dotIndex < 0 ? '' : fileName.slice(dotIndex + 1).toLowerCase();
}

/**
 * Đọc kích thước điểm ảnh của tệp ảnh (gồm cả SVG có khai báo kích thước hoặc `viewBox`).
 * Ảnh nạp qua data URL, không qua địa chỉ `blob:` — chính sách bảo mật nội dung (CSP) của cửa vào chỉ cho ảnh
 * từ cùng nguồn và `data:`, nạp bằng `blob:` thì bị chặn và mọi tệp đều bị coi là không mở được.
 * @returns `null` khi trình duyệt không đọc hoặc không mở được ảnh.
 */
export async function readImageSize(file: Blob): Promise<ImageSize | null> {
  let dataUrl: string;
  try {
    dataUrl = await readFileAsDataUrl(file);
  } catch {
    // Không đọc được tệp thì cũng coi như ảnh không mở được — nơi gọi báo lỗi định dạng cho người dùng
    return null;
  }
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = dataUrl;
  });
}

/** Đọc nội dung tệp thành chuỗi data URL (dùng để xem trước hoặc lưu ảnh nhỏ). */
export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Không đọc được tệp ảnh'));
    reader.readAsDataURL(file);
  });
}
