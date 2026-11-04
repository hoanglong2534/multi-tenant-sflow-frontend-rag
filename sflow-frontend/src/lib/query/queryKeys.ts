/**
 * Khoá truy vấn của TanStack Query, gom theo nhóm chức năng — dạng `[nhóm, thực thể, ...tham số]`.
 * Đăng xuất, đăng nhập và 401 xoá TOÀN BỘ bộ đệm (queryClient.clear), nên khoá không cần mang mã tenant.
 */
export const queryKeys = {
  session: {
    all: ['session'] as const,
    platformMe: ['session', 'platform-me'] as const,
    tenantMe: ['session', 'tenant-me'] as const,
  },
  // Thông báo (chuông, Trung tâm thông báo) — làm mới cả nhóm bằng `notification.all` sau khi đánh dấu đã đọc
  notification: {
    all: ['notification'] as const,
    list: (query: object) => ['notification', 'list', query] as const,
    unreadCount: ['notification', 'unread-count'] as const,
    platformAlerts: (days: number) => ['notification', 'platform-alerts', days] as const,
  },
  // Danh bạ người dùng và danh mục tổ chức rút gọn cho ô chọn ở feature khác
  directory: {
    users: (query: object) => ['directory', 'users', query] as const,
    departmentTree: ['directory', 'department-tree'] as const,
    roles: ['directory', 'roles'] as const,
    positions: ['directory', 'positions'] as const,
    publishedWorkflows: ['directory', 'published-workflows'] as const,
  },
  // Gói dịch vụ — làm mới cả nhóm bằng `packages.all`
  packages: {
    all: ['packages'] as const,
    list: (query: object) => ['packages', 'list', query] as const,
    detail: (id: number) => ['packages', 'detail', id] as const,
  },
  // Doanh nghiệp, khởi tạo, kỳ hợp đồng — làm mới cả nhóm bằng `tenants.all`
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
  // Hoá đơn phía quản trị nền tảng — làm mới cả nhóm bằng `invoices.all`
  invoices: {
    all: ['invoices'] as const,
    list: (query: object) => ['invoices', 'list', query] as const,
    detail: (id: number) => ['invoices', 'detail', id] as const,
  },
  // Hợp đồng và hoá đơn phía quản trị doanh nghiệp — làm mới cả nhóm bằng `billing.all`
  billing: {
    all: ['billing'] as const,
    overview: ['billing', 'overview'] as const,
    subscriptions: ['billing', 'subscriptions'] as const,
    invoices: (query: object) => ['billing', 'invoices', query] as const,
    invoice: (invoiceNo: string) => ['billing', 'invoice', invoiceNo] as const,
  },
  // Trang thanh toán công khai — không thuộc phiên nào
  payment: {
    invoice: (invoiceNo: string, sig: string) => ['payment', 'invoice', invoiceNo, sig] as const,
    result: (search: string) => ['payment', 'result', search] as const,
  },
  // Vận hành nền tảng (giám sát, nâng cấp cấu trúc, sao lưu) — làm mới cả nhóm bằng `operations.all`
  operations: {
    all: ['operations'] as const,
    usages: (query: object) => ['operations', 'usages', query] as const,
    schemaVersions: ['operations', 'schema-versions'] as const,
    upgradeRun: (runCode: string) => ['operations', 'upgrade-run', runCode] as const,
    backups: (tenantId: number, page: number, size: number) => ['operations', 'backups', tenantId, page, size] as const,
  },
  // Nhật ký nền tảng
  platformAudit: {
    all: ['platform-audit'] as const,
    list: (query: object) => ['platform-audit', 'list', query] as const,
  },
  // Trang giới thiệu công khai và yêu cầu tư vấn của khách
  publicSite: {
    packages: ['public-site', 'packages'] as const,
  },
  contactRequests: {
    all: ['contact-requests'] as const,
    list: (query: object) => ['contact-requests', 'list', query] as const,
    detail: (id: number) => ['contact-requests', 'detail', id] as const,
  },
  // Tài khoản quản trị nền tảng
  systemAdmins: {
    all: ['system-admins'] as const,
    list: (query: object) => ['system-admins', 'list', query] as const,
  },
  // Kiểm chứng cô lập dữ liệu
  isolation: {
    status: ['isolation', 'status'] as const,
    pools: ['isolation', 'pools'] as const,
  },
  // Cơ cấu tổ chức: cấp, cây và bảng đơn vị, chức danh, vai trò, nhân viên — một thay đổi làm mới cả nhóm bằng
  // `organization.all`, vì số người giữ chức danh, số nhân viên của đơn vị, số người giữ vai trò đều liên quan nhau
  organization: {
    all: ['organization'] as const,
    levels: ['organization', 'levels'] as const,
    tree: ['organization', 'tree'] as const,
    departments: (query: object) => ['organization', 'departments', query] as const,
    positions: (query: object) => ['organization', 'positions', query] as const,
    roles: ['organization', 'roles'] as const,
    roleList: (query: object) => ['organization', 'roles', 'list', query] as const,
    role: (id: number) => ['organization', 'roles', 'detail', id] as const,
    permissions: (language: string) => ['organization', 'permissions', language] as const,
    users: (query: object) => ['organization', 'users', 'list', query] as const,
    user: (id: number) => ['organization', 'users', 'detail', id] as const,
  },
  // Quy trình, bước, điều kiện — mọi thay đổi làm mới cả nhóm bằng `workflows.all` (số bước, kết quả kiểm hợp lệ liên quan nhau)
  workflows: {
    all: ['workflows'] as const,
    list: (query: object) => ['workflows', 'list', query] as const,
    detail: (id: number) => ['workflows', 'detail', id] as const,
    validation: (id: number) => ['workflows', 'validation', id] as const,
    forms: (id: number) => ['workflows', 'forms', id] as const,
    conditionFields: (id: number) => ['workflows', 'condition-fields', id] as const,
    candidates: (id: number, input: object) => ['workflows', 'candidates', id, input] as const,
  },
  // Lĩnh vực mẫu đơn
  formCategories: {
    all: ['form-categories'] as const,
  },
  // Mẫu đơn, phiên bản, trường, kiểm xuất bản — mọi thay đổi làm mới cả nhóm bằng `forms.all`
  forms: {
    all: ['forms'] as const,
    list: (query: object) => ['forms', 'list', query] as const,
    detail: (id: number) => ['forms', 'detail', id] as const,
    versions: (id: number) => ['forms', 'versions', id] as const,
    workflowCheck: (id: number, workflowId: number) => ['forms', 'workflow-check', id, workflowId] as const,
    publishCheck: (id: number) => ['forms', 'publish-check', id] as const,
    fieldReferences: (id: number, fieldKey: string) => ['forms', 'field-references', id, fieldKey] as const,
  },
  // Đơn từ — mọi thao tác ghi làm mới cả nhóm bằng `tickets.all`
  tickets: {
    all: ['tickets'] as const,
    catalog: (query: object) => ['tickets', 'catalog', query] as const,
    composeForm: (formId: number) => ['tickets', 'compose-form', formId] as const,
    pathPreview: (input: object) => ['tickets', 'path-preview', input] as const,
    list: (scope: string, query: object) => ['tickets', 'list', scope, query] as const,
    detail: (id: number) => ['tickets', 'detail', id] as const,
    timeline: (id: number, round: number | null) => ['tickets', 'timeline', id, round] as const,
    candidates: (kind: string, id: number, mode: string, q: string) => ['tickets', 'candidates', kind, id, mode, q] as const,
    queue: (query: object) => ['tickets', 'queue', query] as const,
    requests: (kind: string, query: object) => ['tickets', 'requests', kind, query] as const,
    delegations: ['tickets', 'delegations'] as const,
    delegationCandidates: (q: string) => ['tickets', 'delegation-candidates', q] as const,
  },
  // Kho tri thức, khoá mô hình ngôn ngữ, mức dùng trợ lý — thao tác ghi làm mới cả nhóm bằng `knowledge.all`
  knowledge: {
    all: ['knowledge'] as const,
    list: (query: object) => ['knowledge', 'list', query] as const,
    detail: (id: number) => ['knowledge', 'detail', id] as const,
    chunks: (id: number, query: object) => ['knowledge', 'chunks', id, query] as const,
    aiConfig: ['knowledge', 'ai-config'] as const,
    usage: (month: string) => ['knowledge', 'usage', month] as const,
  },
  // Hỏi đáp với trợ lý — hỏi, đánh giá, đổi tên, xoá làm mới cả nhóm bằng `chat.all`
  chat: {
    all: ['chat'] as const,
    sessions: (query: object) => ['chat', 'sessions', query] as const,
    sessionFeed: (query: object) => ['chat', 'session-feed', query] as const,
    messages: (sessionId: number) => ['chat', 'messages', sessionId] as const,
  },
  // Nguồn tri thức dùng chung: kiểm lại nguồn, tài liệu liên quan tới loại đơn
  knowledgeSource: {
    all: ['knowledge-source'] as const,
    check: (documentId: number, generation: number) => ['knowledge-source', 'check', documentId, generation] as const,
    related: (target: object) => ['knowledge-source', 'related', target] as const,
  },
  // Hồ sơ cá nhân của người đang đăng nhập
  profile: ['profile'] as const,
  // Nhận diện doanh nghiệp
  branding: ['branding'] as const,
  // Bảng điều khiển và báo cáo (nền tảng, doanh nghiệp) — chỉ đọc, luôn tải lại khi mở trang nên không cần làm mới theo nhóm
  reports: {
    platformDashboard: (query: object) => ['reports', 'platform-dashboard', query] as const,
    revenue: (query: object) => ['reports', 'revenue', query] as const,
    growth: (query: object) => ['reports', 'growth', query] as const,
    tenantDashboard: (departmentId: number | null) => ['reports', 'tenant-dashboard', departmentId] as const,
    tickets: (query: object) => ['reports', 'tickets', query] as const,
    processingTime: (query: object) => ['reports', 'processing-time', query] as const,
  },
  // Nhật ký hoạt động của doanh nghiệp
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
