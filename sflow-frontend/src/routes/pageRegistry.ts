/**
 * Sổ đăng ký trang — mã màn hình → thành phần trang, tải lười theo tuyến (mỗi trang một gói riêng).
 * Tuyến chỉ import thư mục pages/ của feature. Thêm màn mới thì thêm một dòng, kèm các tệp dịch nạp lười mà trang dùng.
 */
import type { ScreenCode } from '@/config/screens';
import type { LazyNamespace } from '@/lib/i18n/i18n';

import { lazyPage, type LazyPage } from './lazyPage';

/**
 * Tệp dịch nạp lười mà trang của từng nhóm chức năng dùng — tải cùng lúc với mã của trang.
 * Trang chỉ dùng chữ nạp sẵn (chữ dùng chung, đăng nhập, thông báo) thì không khai.
 */
const NS = {
  platform: ['a_platform'],
  organization: ['c_org'],
  formTemplate: ['d_form'],
  workflow: ['e_workflow'],
  ticket: ['f_ticket'],
  // Bảng điều khiển và báo cáo mượn nhãn trạng thái của doanh nghiệp, hoá đơn và đơn từ
  report: ['h_report', 'a_platform', 'f_ticket'],
  assistant: ['i_assistant'],
  // Trang hồ sơ cá nhân hiện đơn vị, chức danh bằng chữ của nhóm tổ chức
  profile: ['c_org'],
} as const satisfies Record<string, readonly LazyNamespace[]>;

/** Thành phần trang của từng mã màn hình (trừ khung trang, vốn không phải một trang). */
export const PAGES: Record<Exclude<ScreenCode, 'SCR-08'>, LazyPage> = {
  'SCR-01': lazyPage(() => import('@/features/auth/pages/PlatformLoginPage'), 'PlatformLoginPage'),
  'SCR-02': lazyPage(() => import('@/features/auth/pages/TenantLoginPage'), 'TenantLoginPage'),
  'SCR-03': lazyPage(() => import('@/features/auth/pages/ForgotPasswordPage'), 'ForgotPasswordPage'),
  'SCR-04': lazyPage(() => import('@/features/auth/pages/ResetPasswordPage'), 'ResetPasswordPage'),
  'SCR-05': lazyPage(() => import('@/features/auth/pages/ChangePasswordPage'), 'ChangePasswordPage'),
  'SCR-06': lazyPage(() => import('@/features/auth/pages/ProfilePage'), 'ProfilePage', NS.profile),
  'SCR-07': lazyPage(() => import('@/features/notification/pages/NotificationCenterPage'), 'NotificationCenterPage'),
  'SCR-09': lazyPage(() => import('@/features/common/pages/SystemStatusPage'), 'SystemStatusPage'),
  'SCR-10': lazyPage(() => import('@/features/report/pages/PlatformDashboardPage'), 'PlatformDashboardPage', NS.report),
  'SCR-11': lazyPage(() => import('@/features/platform/pages/PackageListPage'), 'PackageListPage', NS.platform),
  'SCR-12': lazyPage(() => import('@/features/platform/pages/PackageFormPage'), 'PackageFormPage', NS.platform),
  'SCR-13': lazyPage(() => import('@/features/platform/pages/TenantListPage'), 'TenantListPage', NS.platform),
  'SCR-14': lazyPage(() => import('@/features/platform/pages/TenantProvisionPage'), 'TenantProvisionPage', NS.platform),
  'SCR-15': lazyPage(() => import('@/features/platform/pages/TenantDetailPage'), 'TenantDetailPage', NS.platform),
  'SCR-16': lazyPage(() => import('@/features/platform/pages/SubscriptionPage'), 'SubscriptionPage', NS.platform),
  'SCR-17': lazyPage(() => import('@/features/platform/pages/InvoiceListPage'), 'InvoiceListPage', NS.platform),
  'SCR-18': lazyPage(() => import('@/features/platform/pages/InvoiceDetailPage'), 'InvoiceDetailPage', NS.platform),
  'SCR-19': lazyPage(() => import('@/features/platform/pages/InvoicePaymentPage'), 'InvoicePaymentPage', NS.platform),
  'SCR-20': lazyPage(() => import('@/features/platform/pages/PaymentResultPage'), 'PaymentResultPage', NS.platform),
  'SCR-21': lazyPage(() => import('@/features/platform/pages/ResourceMonitorPage'), 'ResourceMonitorPage', NS.platform),
  'SCR-22': lazyPage(() => import('@/features/platform/pages/SchemaUpgradePage'), 'SchemaUpgradePage', NS.platform),
  'SCR-23': lazyPage(() => import('@/features/platform/pages/BackupRestorePage'), 'BackupRestorePage', NS.platform),
  'SCR-24': lazyPage(() => import('@/features/platform/pages/PlatformAuditLogPage'), 'PlatformAuditLogPage', NS.platform),
  'SCR-25': lazyPage(() => import('@/features/platform/pages/PlatformAccountPage'), 'PlatformAccountPage', NS.platform),
  'SCR-26': lazyPage(() => import('@/features/report/pages/RevenueReportPage'), 'RevenueReportPage', NS.report),
  'SCR-27': lazyPage(() => import('@/features/report/pages/TenantGrowthReportPage'), 'TenantGrowthReportPage', NS.report),
  'SCR-28': lazyPage(() => import('@/features/tenancy/pages/IsolationCheckPage'), 'IsolationCheckPage'),
  'SCR-29': lazyPage(() => import('@/features/report/pages/TenantDashboardPage'), 'TenantDashboardPage', NS.report),
  'SCR-30': lazyPage(() => import('@/features/organization/pages/OrgLevelPage'), 'OrgLevelPage', NS.organization),
  'SCR-31': lazyPage(() => import('@/features/organization/pages/OrgChartPage'), 'OrgChartPage', NS.organization),
  'SCR-32': lazyPage(() => import('@/features/organization/pages/PositionListPage'), 'PositionListPage', NS.organization),
  'SCR-33': lazyPage(() => import('@/features/organization/pages/RoleListPage'), 'RoleListPage', NS.organization),
  'SCR-34': lazyPage(() => import('@/features/organization/pages/RoleFormPage'), 'RoleFormPage', NS.organization),
  'SCR-35': lazyPage(() => import('@/features/organization/pages/EmployeeListPage'), 'EmployeeListPage', NS.organization),
  'SCR-36': lazyPage(() => import('@/features/organization/pages/EmployeeProfilePage'), 'EmployeeProfilePage', NS.organization),
  'SCR-37': lazyPage(() => import('@/features/organization/pages/BrandingPage'), 'BrandingPage', NS.organization),
  'SCR-38': lazyPage(() => import('@/features/common/pages/AuditLogPage'), 'AuditLogPage'),
  'SCR-39': lazyPage(() => import('@/features/form-template/pages/CategoryListPage'), 'CategoryListPage', NS.formTemplate),
  'SCR-40': lazyPage(() => import('@/features/form-template/pages/FormListPage'), 'FormListPage', NS.formTemplate),
  'SCR-41': lazyPage(() => import('@/features/form-template/pages/FormGeneralPage'), 'FormGeneralPage', NS.formTemplate),
  'SCR-42': lazyPage(() => import('@/features/form-template/pages/FormBuilderPage'), 'FormBuilderPage', NS.formTemplate),
  'SCR-43': lazyPage(() => import('@/features/form-template/pages/FormPreviewPage'), 'FormPreviewPage', NS.formTemplate),
  'SCR-44': lazyPage(() => import('@/features/form-template/pages/FormVersionHistoryPage'), 'FormVersionHistoryPage', NS.formTemplate),
  'SCR-45': lazyPage(() => import('@/features/workflow/pages/WorkflowListPage'), 'WorkflowListPage', NS.workflow),
  'SCR-46': lazyPage(() => import('@/features/workflow/pages/WorkflowStepsPage'), 'WorkflowStepsPage', NS.workflow),
  'SCR-47': lazyPage(() => import('@/features/workflow/pages/StepDetailPage'), 'StepDetailPage', NS.workflow),
  'SCR-48': lazyPage(() => import('@/features/workflow/pages/StepConditionPage'), 'StepConditionPage', NS.workflow),
  'SCR-49': lazyPage(() => import('@/features/workflow/pages/WorkflowDiagramPage'), 'WorkflowDiagramPage', NS.workflow),
  'SCR-51': lazyPage(() => import('@/features/ticket/pages/FormPickerPage'), 'FormPickerPage', NS.ticket),
  'SCR-52': lazyPage(() => import('@/features/ticket/pages/TicketComposePage'), 'TicketComposePage', NS.ticket),
  'SCR-53': lazyPage(() => import('@/features/ticket/pages/TicketListPage'), 'TicketListPage', NS.ticket),
  'SCR-54': lazyPage(() => import('@/features/ticket/pages/TicketDetailPage'), 'TicketDetailPage', NS.ticket),
  'SCR-55': lazyPage(() => import('@/features/ticket/pages/TicketRevisePage'), 'TicketRevisePage', NS.ticket),
  'SCR-56': lazyPage(() => import('@/features/ticket/pages/PendingRequestsPage'), 'PendingRequestsPage', NS.ticket),
  'SCR-57': lazyPage(() => import('@/features/ticket/pages/DelegationPage'), 'DelegationPage', NS.ticket),
  'SCR-58': lazyPage(() => import('@/features/ticket/pages/SharedQueuePage'), 'SharedQueuePage', NS.ticket),
  'SCR-59': lazyPage(() => import('@/features/report/pages/TicketReportPage'), 'TicketReportPage', NS.report),
  'SCR-60': lazyPage(() => import('@/features/report/pages/ProcessingTimeReportPage'), 'ProcessingTimeReportPage', NS.report),
  'SCR-61': lazyPage(() => import('@/features/assistant/pages/KnowledgeBasePage'), 'KnowledgeBasePage', NS.assistant),
  'SCR-62': lazyPage(() => import('@/features/assistant/pages/KnowledgeUploadPage'), 'KnowledgeUploadPage', NS.assistant),
  'SCR-63': lazyPage(() => import('@/features/assistant/pages/LlmKeyPage'), 'LlmKeyPage', NS.assistant),
  'SCR-64': lazyPage(() => import('@/features/assistant/pages/AssistantChatPage'), 'AssistantChatPage', NS.assistant),
  'SCR-65': lazyPage(() => import('@/features/organization/pages/EmployeeImportPage'), 'EmployeeImportPage', NS.organization),
  'SCR-66': lazyPage(() => import('@/features/platform/pages/TenantBillingPage'), 'TenantBillingPage', NS.platform),
  'SCR-67': lazyPage(() => import('@/features/assistant/pages/KnowledgeDocumentPage'), 'KnowledgeDocumentPage', NS.assistant),
  'SCR-68': lazyPage(() => import('@/features/assistant/pages/ChatHistoryPage'), 'ChatHistoryPage', NS.assistant),
  'SCR-69': lazyPage(() => import('@/features/assistant/pages/AssistantUsagePage'), 'AssistantUsagePage', NS.assistant),
  'SCR-70': lazyPage(() => import('@/features/platform/pages/LandingPage'), 'LandingPage', NS.platform),
  'SCR-71': lazyPage(() => import('@/features/platform/pages/ContactRequestListPage'), 'ContactRequestListPage', NS.platform),
};

/** Trang chặn thông báo xử lý dữ liệu cá nhân ở lần đăng nhập đầu — tài liệu đặc tả chưa cấp mã màn cho trang này. */
export const PrivacyNoticePage = lazyPage(() => import('@/features/auth/pages/PrivacyNoticePage'), 'PrivacyNoticePage');
