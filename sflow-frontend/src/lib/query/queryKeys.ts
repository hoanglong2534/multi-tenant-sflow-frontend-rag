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
  auth: {
    loginBranding: (tenantCode: string) => ['auth', 'login-branding', tenantCode] as const,
    resetToken: (scope: string, tenantCode: string | null, token: string) =>
      ['auth', 'reset-token', scope, tenantCode, token] as const,
  },
} as const;
