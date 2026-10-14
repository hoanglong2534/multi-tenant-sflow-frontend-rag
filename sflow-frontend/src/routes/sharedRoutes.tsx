/**
 * Màn dùng chung hai phạm vi (04 §5.1): SCR-05, SCR-07, SCR-09, SCR-28 — MỘT khai báo, CẢ HAI cây cùng gắn (05 §5).
 * SCR-06 (hồ sơ cá nhân) chỉ thuộc phạm vi tenant theo 02 SCR-06 mục a — `renderScreenRoutes` tự bỏ ở cây nền tảng
 * vì SCR-06 không có tuyến `admin` trong danh mục.
 */
/** Mã màn (`02` §13.2) gắn vào cả cây nền tảng lẫn cây tenant: đổi mật khẩu, hồ sơ, thông báo, trang trạng thái, kiểm chứng cô lập. */
export const SHARED_SCREENS = ['SCR-05', 'SCR-06', 'SCR-07', 'SCR-09', 'SCR-28'] as const;
