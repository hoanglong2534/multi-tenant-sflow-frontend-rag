/**
 * Cầu điều hướng cho mã không nằm trong cây React (bộ xử lý lỗi, vòng đời phiên).
 * `routes/index.tsx` đăng ký hàm `navigate` của React Router; trước khi đăng ký thì dùng điều hướng của trình duyệt.
 */
export interface NavigateOptions {
  /** `true` thì thay mục lịch sử hiện tại thay vì thêm mục mới. */
  replace?: boolean;
  /** Dữ liệu gửi kèm cho trang đích, không hiện trên địa chỉ. */
  state?: unknown;
}

/** Hàm chuyển màn của bộ định tuyến, được khung ứng dụng đăng ký để mã ngoài React gọi được. */
type NavigateFn = (to: string, options?: NavigateOptions) => void;

let navigator: NavigateFn | null = null;

/** Đăng ký (hoặc gỡ khi truyền `null`) hàm điều hướng của React Router. */
export function registerNavigator(fn: NavigateFn | null): void {
  navigator = fn;
}

/** Điều hướng tới `to` — qua React Router nếu đã đăng ký, không thì qua trình duyệt. */
export function navigateTo(to: string, options: NavigateOptions = {}): void {
  if (navigator) navigator(to, options);
  else if (options.replace) window.location.replace(to);
  else window.location.assign(to);
}

/**
 * Chuyển trang CỨNG, thay mục lịch sử hiện tại — dùng khi kết thúc phiên (đăng xuất, hết hạn, bị khoá).
 * Tải lại trang xoá luôn MỌI trạng thái trong bộ nhớ JavaScript, mạnh hơn dọn bộ đệm từng phần; và không để bộ chặn tuyến
 * kịp chen một lệnh điều hướng khác vào giữa.
 */
export function hardRedirect(to: string): void {
  window.location.replace(to);
}

/** Đường dẫn + chuỗi truy vấn đang xem — để quay lại đúng màn sau khi đăng nhập lại. */
export function currentLocation(): string {
  return `${window.location.pathname}${window.location.search}`;
}
