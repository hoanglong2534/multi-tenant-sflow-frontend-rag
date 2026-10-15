/** Cổng vòng đời doanh nghiệp và kỳ hợp đồng. Chỉ quản trị viên nền tảng gọi được. */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  CodeAvailability,
  ConnectionTestResult,
  PackageFit,
  ProvisionProgress,
  Subscription,
  SubscriptionCreateInput,
  TenantCreateInput,
  TenantCreateResult,
  TenantDataDeletion,
  TenantDetail,
  TenantEditableInfo,
  TenantInfo,
  TenantListItem,
  TenantListQuery,
  TenantStatusChange,
  TenantUsage,
} from '../types/tenant';

import { tenantHttpApi } from './tenantHttpApi';

/** Các thao tác với tenant mà giao diện cần. */
export interface TenantApi {
  /** Lấy một trang doanh nghiệp theo bộ lọc; không truyền `sort` thì doanh nghiệp cần can thiệp lên trước. */
  listTenants(query: TenantListQuery): Promise<Page<TenantListItem>>;
  /** Kiểm mã doanh nghiệp còn dùng được không. */
  checkTenantCode(code: string): Promise<CodeAvailability>;
  /** Khởi tạo doanh nghiệp: máy chủ nhận ngay (202), khởi tạo chạy nền. */
  createTenant(input: TenantCreateInput): Promise<TenantCreateResult>;
  /** Lấy chi tiết doanh nghiệp, đủ năm tab. */
  getTenant(id: number): Promise<TenantDetail>;
  /** Sửa thông tin doanh nghiệp; mã không sửa được. */
  updateTenant(id: number, input: TenantEditableInfo): Promise<TenantInfo>;
  /** Lấy tiến trình sáu bước khởi tạo. */
  getProvisioning(id: number): Promise<ProvisionProgress>;
  /** Chạy lại khởi tạo từ bước lỗi. */
  retryProvision(id: number): Promise<ProvisionProgress>;
  /** Xoá dấu vết khởi tạo dở rồi chạy lại từ đầu; phải gõ đúng mã. */
  resetProvision(id: number, confirmCode: string): Promise<ProvisionProgress>;
  /** Tạm khoá, mở khoá, chấm dứt; chuyển trạng thái không hợp lệ → 409. */
  changeTenantStatus(id: number, change: TenantStatusChange): Promise<TenantInfo>;
  /** Xoá CSDL của doanh nghiệp đã chấm dứt đủ 90 ngày; chưa đủ → 422. */
  deleteTenantData(id: number, input: TenantDataDeletion): Promise<void>;
  /** Thử mở kết nối tới CSDL của doanh nghiệp. */
  testConnection(id: number): Promise<ConnectionTestResult>;
  /** Lấy mức sử dụng của một tháng `yyyy-MM`. */
  getTenantUsage(id: number, month: string): Promise<TenantUsage>;
  /** Lấy toàn bộ lịch sử kỳ hợp đồng, mới nhất trước. */
  listSubscriptions(id: number): Promise<Subscription[]>;
  /** Tạo kỳ hợp đồng mới — gia hạn hoặc đổi gói; chồng lên kỳ trước → lỗi. */
  createSubscription(id: number, input: SubscriptionCreateInput): Promise<Subscription>;
  /** Đối chiếu mức đang dùng với hạn mức của gói định chuyển. */
  checkPackageFit(id: number, packageId: number): Promise<PackageFit>;
}

/** Cổng tenant — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const tenantApi = selectAdapter<TenantApi>(tenantHttpApi, () => import('@/testing/mocks/tenantMockApi').then((m) => m.tenantMockApi));
