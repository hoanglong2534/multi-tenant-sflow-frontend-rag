/** Hook dữ liệu của gói dịch vụ, vòng đời doanh nghiệp và kỳ hợp đồng. */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';

import { isObject, requireShape } from '@/lib/api/http';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { PackageInput, PackageListQuery, PackageQuotas, ServicePackage } from '../types/package';
import type {
  ProvisionProgress,
  SubscriptionCreateInput,
  TenantCreateInput,
  TenantDataDeletion,
  TenantEditableInfo,
  TenantListQuery,
  TenantStatusChange,
} from '../types/tenant';

import { packageApi } from './packageApi';
import { tenantApi } from './tenantApi';

/** Chu kỳ hỏi tiến trình khởi tạo khi còn bước đang chạy, mili giây. */
const PROVISION_POLL_MS = 1_000;
/** Cỡ trang đủ lấy hết gói đang bán cho danh sách chọn gói (khởi tạo doanh nghiệp, đổi gói). */
const ALL_PACKAGES_SIZE = 100;

// ─── Gói dịch vụ ──────────────────────────────────────────────────────────────────────────────────────

/** Tải một trang gói dịch vụ theo bộ lọc. */
export function usePackages(query: PackageListQuery) {
  return useQuery({
    queryKey: queryKeys.packages.list(query),
    queryFn: () => packageApi.listPackages(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Tải mọi gói đang bán — cho danh sách chọn gói khi khởi tạo tenant và khi đổi gói. */
export function useActivePackages() {
  const query: PackageListQuery = { active: true, page: 0, size: ALL_PACKAGES_SIZE, sort: ['price,asc'] };
  return useQuery({
    queryKey: queryKeys.packages.list(query),
    queryFn: () => packageApi.listPackages(query),
    meta: { errorMode: 'inline' },
  });
}

/** Tải chi tiết một gói; `id` rỗng (chế độ tạo) thì không tải. */
export function usePackage(id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.packages.detail(id ?? 0),
    queryFn: () => packageApi.getPackage(id ?? 0),
    enabled: id !== undefined,
    meta: { errorMode: 'inline' },
  });
}

/** `true` khi gói có đủ hai trường mà biểu mẫu sửa gói sẽ ghi đè lại: trạng thái đang bán và các mô-đun. */
function isEditablePackage(value: unknown): boolean {
  return isObject(value) && typeof value.isActive === 'boolean' && isObject(value.features);
}

/**
 * Một gói để SỬA: như `usePackage`, kèm kiểm khuôn phản hồi. Thiếu trạng thái đang bán hoặc các mô-đun thì trang báo
 * "Không tải được dữ liệu" thay vì đổ giá trị sai vào biểu mẫu — bấm Lưu lúc đó sẽ ghi đè cấu hình thật của gói.
 * Dùng chung bộ nhớ đệm với `usePackage` nên không gọi máy chủ thêm lần nào.
 */
export function usePackageForEdit(id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.packages.detail(id ?? 0),
    queryFn: () => packageApi.getPackage(id ?? 0),
    enabled: id !== undefined,
    select: (pkg: ServicePackage) => requireShape('EP-03-02', pkg, isEditablePackage),
    meta: { errorMode: 'inline' },
  });
}

/** Tạo gói mới. Lỗi hiện tại chỗ trên biểu mẫu (mã trùng, ô sai). */
export function useCreatePackage() {
  return useAppMutation({
    mutationFn: (input: PackageInput) => packageApi.createPackage(input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.packages.all],
    errorMode: 'inline',
  });
}

/** Sửa một gói. Lỗi hiện tại chỗ trên biểu mẫu. */
export function useUpdatePackage(id: number) {
  return useAppMutation({
    mutationFn: (input: PackageInput) => packageApi.updatePackage(id, input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.packages.all],
    errorMode: 'inline',
  });
}

/** Ngừng bán hoặc bán lại một gói. */
export function useSetPackageActive() {
  return useAppMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) => packageApi.setPackageActive(id, isActive),
    successCode: 'MSG-01',
    invalidate: [queryKeys.packages.all],
  });
}

/** Xoá một gói chưa có hợp đồng tham chiếu. */
export function useDeletePackage() {
  return useAppMutation({
    mutationFn: (id: number) => packageApi.deletePackage(id),
    invalidate: [queryKeys.packages.all],
  });
}

/** Xem trước tenant sẽ vượt nếu gói đổi sang các hạn mức mới — gọi ngay trước khi lưu ở chế độ sửa. */
export function usePreviewLimitImpact(id: number) {
  return useAppMutation({
    mutationFn: (quotas: PackageQuotas) => packageApi.previewLimitImpact(id, quotas),
  });
}

// ─── Doanh nghiệp ─────────────────────────────────────────────────────────────────────────────────────

/** Tải một trang doanh nghiệp theo bộ lọc. */
export function useTenants(query: TenantListQuery) {
  return useQuery({
    queryKey: queryKeys.tenants.list(query),
    queryFn: () => tenantApi.listTenants(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Kiểm mã tenant còn dùng được không; `code` rỗng thì không kiểm. */
export function useTenantCodeAvailability(code: string) {
  return useQuery({ ...codeAvailabilityOptions(code), enabled: code.length > 0 });
}

/** Tuỳ chọn truy vấn kiểm mã tenant, dùng chung cho hook theo dõi và lệnh chờ kết quả. */
function codeAvailabilityOptions(code: string) {
  return {
    queryKey: queryKeys.tenants.codeAvailability(code),
    queryFn: () => tenantApi.checkTenantCode(code),
    staleTime: 0,
    meta: { errorMode: 'silent' as const },
  };
}

/**
 * Trả hàm chờ kết quả kiểm mã doanh nghiệp — dùng khi bấm *Tiếp tục* ở trang Khởi tạo doanh nghiệp lúc lượt kiểm khi rời ô
 * chưa xong.
 * Cùng khoá truy vấn với `useTenantCodeAvailability` nên kết quả hiện luôn dưới ô mã.
 */
export function useEnsureTenantCodeAvailability() {
  const queryClient = useQueryClient();
  return (code: string) => queryClient.fetchQuery(codeAvailabilityOptions(code));
}

/** Khởi tạo doanh nghiệp — máy chủ nhận ngay, sáu bước chạy nền. Lỗi hiện tại chỗ trên biểu mẫu (mã trùng). */
export function useCreateTenant() {
  return useAppMutation({
    mutationFn: (input: TenantCreateInput) => tenantApi.createTenant(input),
    invalidate: [queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

/** Số doanh nghiệp khớp bộ lọc — số trên tab của trang danh sách; lỗi thì không hiện số. */
export function useTenantCount(query: TenantListQuery) {
  const countQuery: TenantListQuery = { ...query, page: 0, size: 1, sort: undefined };
  return useQuery({
    queryKey: queryKeys.tenants.list({ ...countQuery, count: true }),
    queryFn: () => tenantApi.listTenants(countQuery),
    select: (page) => page.meta.totalElements,
    meta: { errorMode: 'silent' },
  });
}

/** Tải chi tiết tenant (năm tab); `id` là `null` (khoá trên địa chỉ trang sai dạng) thì không gọi máy chủ. */
export function useTenant(id: number | null) {
  return useQuery({
    queryKey: queryKeys.tenants.detail(id ?? 0),
    queryFn: () => tenantApi.getTenant(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/** `true` khi tiến trình còn bước chưa kết thúc — cần hỏi tiếp. */
function isProvisionRunning(progress: ProvisionProgress | undefined): boolean {
  return progress?.status === 'PROVISIONING' || progress?.status === 'PENDING';
}

/** Theo dõi tiến trình khởi tạo, tự hỏi lại mỗi giây tới khi xong hoặc lỗi. */
export function useProvisioning(id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.tenants.provisioning(id ?? 0),
    queryFn: () => tenantApi.getProvisioning(id ?? 0),
    enabled: id !== undefined,
    staleTime: 0,
    refetchInterval: (query) => (isProvisionRunning(query.state.data) ? PROVISION_POLL_MS : false),
    meta: { errorMode: 'inline' },
  });
}

/** Sửa thông tin tenant (tab Thông tin). Lỗi hiện tại chỗ. */
export function useUpdateTenant(id: number) {
  return useAppMutation({
    mutationFn: (input: TenantEditableInfo) => tenantApi.updateTenant(id, input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

/** Chạy lại khởi tạo từ bước lỗi. */
export function useRetryProvision(id: number) {
  return useAppMutation({
    mutationFn: () => tenantApi.retryProvision(id),
    invalidate: [queryKeys.tenants.all],
  });
}

/** Xoá dấu vết khởi tạo dở rồi chạy lại từ đầu. Lỗi (gõ sai mã) hiện tại chỗ trong popup. */
export function useResetProvision(id: number) {
  return useAppMutation({
    mutationFn: (confirmCode: string) => tenantApi.resetProvision(id, confirmCode),
    invalidate: [queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

/** Tạm khoá, mở khoá, chấm dứt. Lỗi hiện tại chỗ trong popup. */
export function useChangeTenantStatus(id: number) {
  return useAppMutation({
    mutationFn: (change: TenantStatusChange) => tenantApi.changeTenantStatus(id, change),
    successCode: 'MSG-01',
    invalidate: [queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

/** Xoá vùng dữ liệu của tenant đã chấm dứt đủ 90 ngày. Lỗi hiện tại chỗ trong popup. */
export function useDeleteTenantData(id: number) {
  return useAppMutation({
    mutationFn: (input: TenantDataDeletion) => tenantApi.deleteTenantData(id, input),
    invalidate: [queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

/** Thử kết nối tới vùng dữ liệu (tab Kết nối dữ liệu). */
export function useTestConnection(id: number) {
  return useAppMutation({
    mutationFn: () => tenantApi.testConnection(id),
  });
}

/** Tải mức sử dụng của một tháng `yyyy-MM`. */
export function useTenantUsage(id: number, month: string) {
  return useQuery({
    queryKey: queryKeys.tenants.usage(id, month),
    queryFn: () => tenantApi.getTenantUsage(id, month),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Tải toàn bộ lịch sử kỳ hợp đồng của một doanh nghiệp; `id` rỗng (chưa chọn doanh nghiệp ở popup lập hoá đơn) thì không tải. */
export function useSubscriptions(id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.tenants.subscriptions(id ?? 0),
    queryFn: () => tenantApi.listSubscriptions(id ?? 0),
    enabled: id !== undefined,
    meta: { errorMode: 'inline' },
  });
}

/** Tạo kỳ hợp đồng mới. Lỗi hiện tại chỗ trên biểu mẫu (chồng lên kỳ trước). */
export function useCreateSubscription(id: number) {
  return useAppMutation({
    mutationFn: (input: SubscriptionCreateInput) => tenantApi.createSubscription(id, input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

/** Đối chiếu mức đang dùng với gói định chuyển; `packageId` rỗng thì không đối chiếu. */
export function usePackageFit(id: number, packageId: number | undefined) {
  return useQuery({
    queryKey: queryKeys.tenants.packageFit(id, packageId ?? 0),
    queryFn: () => tenantApi.checkPackageFit(id, packageId ?? 0),
    enabled: packageId !== undefined,
    staleTime: 0,
    meta: { errorMode: 'inline' },
  });
}
