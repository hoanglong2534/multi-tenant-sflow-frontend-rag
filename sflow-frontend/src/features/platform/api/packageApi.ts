/** Cổng gói dịch vụ. Chỉ quản trị viên nền tảng gọi được. */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { LimitImpactRow, PackageInput, PackageListQuery, PackageQuotas, ServicePackage } from '../types/package';

import { packageHttpApi } from './packageHttpApi';

/** Các thao tác với gói dịch vụ mà giao diện cần. */
export interface PackageApi {
  /** Lấy một trang gói, lọc đang bán / ngừng bán. */
  listPackages(query: PackageListQuery): Promise<Page<ServicePackage>>;
  /** Lấy chi tiết một gói. */
  getPackage(id: number): Promise<ServicePackage>;
  /** Tạo gói mới; mã trùng → 400. */
  createPackage(input: PackageInput): Promise<ServicePackage>;
  /** Sửa gói; giảm hạn mức làm doanh nghiệp đang dùng bị vượt mà chưa xác nhận → 400. */
  updatePackage(id: number, input: PackageInput): Promise<ServicePackage>;
  /** Ngừng bán hoặc bán lại; doanh nghiệp đang dùng gói không bị ảnh hưởng. */
  setPackageActive(id: number, isActive: boolean): Promise<ServicePackage>;
  /** Xoá gói chưa có hợp đồng tham chiếu; còn hợp đồng → 422. */
  deletePackage(id: number): Promise<void>;
  /** Xem trước doanh nghiệp nào sẽ vượt nếu gói đổi sang các hạn mức mới. Rỗng = không ai vượt. */
  previewLimitImpact(id: number, quotas: PackageQuotas): Promise<LimitImpactRow[]>;
}

/** Cổng gói dịch vụ — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const packageApi = selectAdapter<PackageApi>(packageHttpApi, () =>
  import('@/testing/mocks/packageMockApi').then((m) => m.packageMockApi),
);
