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
  // Gói dịch vụ (SCR-11, 12) — làm mới cả nhóm bằng `packages.all`
  packages: {
    all: ['packages'] as const,
    list: (query: object) => ['packages', 'list', query] as const,
    detail: (id: number) => ['packages', 'detail', id] as const,
  },
  // Doanh nghiệp, khởi tạo, kỳ hợp đồng (SCR-13 → 16) — làm mới cả nhóm bằng `tenants.all`
  tenants: {
    all: ['tenants'] as const,
    list: (query: object) => ['tenants', 'list', query] as const,
    detail: (id: number) => ['tenants', 'detail', id] as const,
    provisioning: (id: number) => ['tenants', 'provisioning', id] as const,
    usage: (id: number, month: string) => ['tenants', 'usage', id, month] as const,
    subscriptions: (id: number) => ['tenants', 'subscriptions', id] as const,
    codeAvailability: (code: string) => ['tenants', 'code-availability', code] as const,
    packageFit: (id: number, packageId: number) => ['tenants', 'package-fit', id, packageId] as const,
  },
  // Hoá đơn phạm vi nền tảng (SCR-17, 18) — làm mới cả nhóm bằng `invoices.all`
  invoices: {
    all: ['invoices'] as const,
    list: (query: object) => ['invoices', 'list', query] as const,
    detail: (id: number) => ['invoices', 'detail', id] as const,
  },
  // Hợp đồng và hoá đơn phía Tenant Admin (SCR-66) — làm mới cả nhóm bằng `billing.all`
  billing: {
    all: ['billing'] as const,
    overview: ['billing', 'overview'] as const,
    subscriptions: ['billing', 'subscriptions'] as const,
    invoices: (query: object) => ['billing', 'invoices', query] as const,
    invoice: (invoiceNo: string) => ['billing', 'invoice', invoiceNo] as const,
  },
  // Thanh toán công khai (SCR-19, 20) — không thuộc phiên nào
  payment: {
    invoice: (invoiceNo: string, sig: string) => ['payment', 'invoice', invoiceNo, sig] as const,
    result: (search: string) => ['payment', 'result', search] as const,
  },
  // Vận hành nền tảng (SCR-21 → 23) — làm mới cả nhóm bằng `operations.all`
  operations: {
    all: ['operations'] as const,
    usages: (query: object) => ['operations', 'usages', query] as const,
    schemaVersions: ['operations', 'schema-versions'] as const,
    upgradeRun: (runCode: string) => ['operations', 'upgrade-run', runCode] as const,
    backups: (tenantId: number, page: number, size: number) => ['operations', 'backups', tenantId, page, size] as const,
  },
  // Nhật ký nền tảng (SCR-24)
  platformAudit: {
    all: ['platform-audit'] as const,
    list: (query: object) => ['platform-audit', 'list', query] as const,
  },
  // Tài khoản quản trị nền tảng (SCR-25)
  systemAdmins: {
    all: ['system-admins'] as const,
    list: (query: object) => ['system-admins', 'list', query] as const,
  },
  // Kiểm chứng cô lập (SCR-28)
  isolation: {
    status: ['isolation', 'status'] as const,
    pools: ['isolation', 'pools'] as const,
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
