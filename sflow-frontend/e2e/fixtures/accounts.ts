/**
 * Tài khoản MOCK cho kiểm thử đầu–cuối — khớp dữ liệu mẫu ở src/testing/mocks/.
 * Mật khẩu chỉ đúng ở chế độ mock; máy chủ thật không biết nó.
 */
export const MOCK_PASSWORD = 'Sflow@2026';

/** Tên đăng nhập của quản trị viên nền tảng mẫu. */
export const PLATFORM_ADMIN = 'sysadmin';

/** Mã các doanh nghiệp demo. */
export const TENANTS = {
  bcphong: { code: 'bcphong', name: 'Công ty TNHH BC Phong' },
  hoanglong: { code: 'hoanglong', name: 'Công ty Cổ phần Hoàng Long' },
  congphong: { code: 'congphong', name: 'Công Phong Group' },
} as const;

/** Tên đăng nhập mẫu — trùng nhau ở cả ba doanh nghiệp demo (dữ liệu mỗi doanh nghiệp tách riêng nên trùng được). */
export const USERS = {
  admin: 'admin',
  manager: 'quanly',
  staff: 'nhanvien',
  firstLogin: 'moi.vaolam',
  privacyPending: 'chua.xacnhan',
  locked: 'bi.khoa',
} as const;
