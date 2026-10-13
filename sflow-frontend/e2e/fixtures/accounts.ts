/**
 * Tài khoản MOCK cho kiểm thử đầu–cuối — khớp src/testing/mocks/db.ts (dữ liệu theo 01 Phụ lục F, 06 §9).
 * Mật khẩu chỉ đúng ở chế độ mock; máy chủ thật không biết nó.
 */
export const MOCK_PASSWORD = 'Sflow@2026';

export const PLATFORM_ADMIN = 'sysadmin';

export const TENANTS = {
  bcphong: { code: 'bcphong', name: 'Công ty TNHH BC Phong' },
  hoanglong: { code: 'hoanglong', name: 'Công ty Cổ phần Hoàng Long' },
  congphong: { code: 'congphong', name: 'Công Phong Group' },
} as const;

/** Cùng tên đăng nhập ở cả ba tenant demo (BR-14) */
export const USERS = {
  admin: 'admin',
  manager: 'quanly',
  staff: 'nhanvien',
  firstLogin: 'moi.vaolam',
  privacyPending: 'chua.xacnhan',
  locked: 'bi.khoa',
} as const;
