/** CỔNG vòng đời tenant và kỳ hợp đồng (MOD-03) — 07 §7.2, §7.3, EP-03-08 → 22. Chỉ System Admin gọi được. */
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
  /** Lấy một trang doanh nghiệp theo bộ lọc; không truyền `sort` thì tenant cần can thiệp lên trước (EP-03-08). */
  listTenants(query: TenantListQuery): Promise<Page<TenantListItem>>;
  /** Kiểm mã tenant còn dùng được không (EP-03-09). */
  checkTenantCode(code: string): Promise<CodeAvailability>;
  /** Khởi tạo tenant: nhận ngay (202), khởi tạo chạy nền (EP-03-10). */
  createTenant(input: TenantCreateInput): Promise<TenantCreateResult>;
  /** Lấy chi tiết tenant, đủ năm tab (EP-03-11). */
  getTenant(id: number): Promise<TenantDetail>;
  /** Sửa thông tin tenant; mã không sửa được (EP-03-12). */
  updateTenant(id: number, input: TenantEditableInfo): Promise<TenantInfo>;
  /** Lấy tiến trình sáu bước khởi tạo (EP-03-13). */
  getProvisioning(id: number): Promise<ProvisionProgress>;
  /** Chạy lại khởi tạo từ bước lỗi (EP-03-14). */
  retryProvision(id: number): Promise<ProvisionProgress>;
  /** Xoá dấu vết khởi tạo dở rồi chạy lại từ đầu; phải gõ đúng mã (EP-03-15). */
  resetProvision(id: number, confirmCode: string): Promise<ProvisionProgress>;
  /** Tạm khoá, mở khoá, chấm dứt; chuyển sai → 409 MSG-34 (EP-03-16). */
  changeTenantStatus(id: number, change: TenantStatusChange): Promise<TenantInfo>;
  /** Xoá vùng dữ liệu của tenant đã chấm dứt đủ 90 ngày; chưa đủ → 422 MSG-65 (EP-03-17). */
  deleteTenantData(id: number, input: TenantDataDeletion): Promise<void>;
  /** Thử mở kết nối tới vùng dữ liệu (EP-03-18). */
  testConnection(id: number): Promise<ConnectionTestResult>;
  /** Lấy mức sử dụng của một tháng `yyyy-MM` (EP-03-19). */
  getTenantUsage(id: number, month: string): Promise<TenantUsage>;
  /** Lấy toàn bộ lịch sử kỳ hợp đồng, mới nhất trước (EP-03-20). */
  listSubscriptions(id: number): Promise<Subscription[]>;
  /** Tạo kỳ hợp đồng mới — gia hạn hoặc đổi gói; chồng kỳ → MSG-66 (EP-03-21). */
  createSubscription(id: number, input: SubscriptionCreateInput): Promise<Subscription>;
  /** Đối chiếu mức đang dùng với hạn mức của gói định chuyển (EP-03-22). */
  checkPackageFit(id: number, packageId: number): Promise<PackageFit>;
}

/** Cổng tenant — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const tenantApi = selectAdapter<TenantApi>(tenantHttpApi, () => import('@/testing/mocks/tenantMockApi').then((m) => m.tenantMockApi));
