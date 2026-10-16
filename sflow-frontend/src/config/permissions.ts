/**
 * 38 mã quyền — phải khớp danh sách quyền ở tài liệu yêu cầu, dữ liệu mẫu của CSDL và lớp `PermissionCode` phía máy chủ.
 * Doanh nghiệp KHÔNG tạo được quyền mới: thêm quyền là sửa cả ba nơi.
 *
 * Giao diện chỉ dùng mã quyền để ẩn/hiện cho đỡ khó chịu — thẩm quyền thật ở máy chủ.
 */
/** Toàn bộ mã quyền của hệ thống. */
export const PERMISSIONS = [
  // Tổ chức
  'ORG_VIEW',
  'ORG_EDIT',
  'ORG_LEVEL_EDIT',
  'POSITION_VIEW',
  'POSITION_EDIT',
  // Nhân sự
  'USER_VIEW',
  'USER_CREATE',
  'USER_EDIT',
  'USER_LOCK',
  'USER_RESET_PASSWORD',
  // Phân quyền
  'ROLE_VIEW',
  'ROLE_EDIT',
  // Mẫu đơn
  'CATEGORY_EDIT',
  'FORM_VIEW',
  'FORM_CREATE',
  'FORM_EDIT',
  'FORM_PUBLISH',
  'FORM_ARCHIVE',
  // Quy trình
  'WORKFLOW_VIEW',
  'WORKFLOW_EDIT',
  'WORKFLOW_PUBLISH',
  'ASSIGNMENT_RULE_EDIT',
  // Đơn từ
  'TICKET_CREATE',
  'TICKET_VIEW_OWN',
  'TICKET_VIEW_DEPT',
  'TICKET_VIEW_ALL',
  'TICKET_APPROVE',
  'TICKET_PROCESS',
  'TICKET_FORWARD',
  'TICKET_REASSIGN',
  'TICKET_CANCEL',
  'DELEGATION_MANAGE',
  // Báo cáo
  'REPORT_VIEW',
  'REPORT_EXPORT',
  // Tri thức và trợ lý ảo
  'KNOWLEDGE_MANAGE',
  'KNOWLEDGE_QUERY',
  // Hệ thống
  'AUDIT_VIEW',
  'BRANDING_EDIT',
] as const;

/** Một mã quyền. */
export type PermissionCode = (typeof PERMISSIONS)[number];

/** Kiểm một giá trị có phải mã quyền hợp lệ không. */
export function isPermissionCode(value: unknown): value is PermissionCode {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

/** Khoá của 9 nhóm quyền, theo thứ tự cố định của ma trận phân quyền. */
export type PermissionGroupKey = 'organization' | 'people' | 'access' | 'form' | 'workflow' | 'ticket' | 'report' | 'assistant' | 'system';

/**
 * 38 quyền gom 9 nhóm để hiển thị (trang cấu hình vai trò, quyền hiệu lực của nhân viên). Thứ tự nhóm và thứ tự quyền
 * trong nhóm cố định — mỗi quyền thuộc đúng một nhóm. Tên nhóm ở khoá dịch `common:permissionGroup.<khoá>`.
 */
export const PERMISSION_GROUPS: readonly { key: PermissionGroupKey; codes: readonly PermissionCode[] }[] = [
  { key: 'organization', codes: ['ORG_VIEW', 'ORG_EDIT', 'ORG_LEVEL_EDIT', 'POSITION_VIEW', 'POSITION_EDIT'] },
  { key: 'people', codes: ['USER_VIEW', 'USER_CREATE', 'USER_EDIT', 'USER_LOCK', 'USER_RESET_PASSWORD'] },
  { key: 'access', codes: ['ROLE_VIEW', 'ROLE_EDIT'] },
  { key: 'form', codes: ['CATEGORY_EDIT', 'FORM_VIEW', 'FORM_CREATE', 'FORM_EDIT', 'FORM_PUBLISH', 'FORM_ARCHIVE'] },
  { key: 'workflow', codes: ['WORKFLOW_VIEW', 'WORKFLOW_EDIT', 'WORKFLOW_PUBLISH', 'ASSIGNMENT_RULE_EDIT'] },
  {
    key: 'ticket',
    codes: [
      'TICKET_CREATE',
      'TICKET_VIEW_OWN',
      'TICKET_VIEW_DEPT',
      'TICKET_VIEW_ALL',
      'TICKET_APPROVE',
      'TICKET_PROCESS',
      'TICKET_FORWARD',
      'TICKET_REASSIGN',
      'TICKET_CANCEL',
      'DELEGATION_MANAGE',
    ],
  },
  { key: 'report', codes: ['REPORT_VIEW', 'REPORT_EXPORT'] },
  { key: 'assistant', codes: ['KNOWLEDGE_MANAGE', 'KNOWLEDGE_QUERY'] },
  { key: 'system', codes: ['AUDIT_VIEW', 'BRANDING_EDIT'] },
];
