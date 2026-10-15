/**
 * Màn dùng chung hai khu (đổi mật khẩu, thông báo, trang trạng thái, kiểm chứng cô lập) — MỘT khai báo, CẢ HAI cây cùng gắn.
 * Hồ sơ cá nhân chỉ có ở khu doanh nghiệp — `renderScreenRoutes` tự bỏ ở cây nền tảng vì màn này không có tuyến `admin`
 * trong danh mục màn.
 */
/** Mã màn gắn vào cả cây nền tảng lẫn cây doanh nghiệp: đổi mật khẩu, hồ sơ, thông báo, trang trạng thái, kiểm chứng cô lập. */
export const SHARED_SCREENS = ['SCR-05', 'SCR-06', 'SCR-07', 'SCR-09', 'SCR-28'] as const;
