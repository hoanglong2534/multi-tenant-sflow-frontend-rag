/**
 * Khoá truy vấn theo module (11 §7.1) — `[module, thực thể, ...tham số]`.
 * Đăng xuất, đăng nhập và 401 xoá TOÀN BỘ bộ đệm (queryClient.clear), nên khoá không cần mang mã tenant.
 */
export const queryKeys = {
  session: {
    all: ['session'] as const,
    platformMe: ['session', 'platform-me'] as const,
    tenantMe: ['session', 'tenant-me'] as const,
  },
  // Thông báo (chuông, SCR-07) — làm mới cả nhóm bằng `notification.all` sau khi đánh dấu đã đọc
  notification: {
    all: ['notification'] as const,
    list: (query: object) => ['notification', 'list', query] as const,
    unreadCount: ['notification', 'unread-count'] as const,
    platformAlerts: (days: number) => ['notification', 'platform-alerts', days] as const,
  },
  // Danh bạ người dùng cho ô chọn người
  directory: {
    users: (query: object) => ['directory', 'users', query] as const,
  },
  // Nhật ký tenant (SCR-38)
  audit: {
    all: ['audit'] as const,
    list: (query: object) => ['audit', 'list', query] as const,
  },
  auth: {
    loginBranding: (tenantCode: string) => ['auth', 'login-branding', tenantCode] as const,
    resetToken: (scope: string, tenantCode: string | null, token: string) =>
      ['auth', 'reset-token', scope, tenantCode, token] as const,
  },
} as const;
