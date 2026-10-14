/** CỔNG gói dịch vụ (MOD-03) — 07 §7.1, EP-03-01 → 07. Chỉ System Admin gọi được. */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { LimitImpactRow, PackageInput, PackageListQuery, PackageQuotas, ServicePackage } from '../types/package';

import { packageHttpApi } from './packageHttpApi';

/** Các thao tác với gói dịch vụ mà giao diện cần. */
export interface PackageApi {
  /** Lấy một trang gói, lọc đang bán / ngừng bán (EP-03-01). */
  listPackages(query: PackageListQuery): Promise<Page<ServicePackage>>;
  /** Lấy chi tiết một gói (EP-03-02). */
  getPackage(id: number): Promise<ServicePackage>;
  /** Tạo gói mới; mã trùng → 400 MSG-61 (EP-03-03). */
  createPackage(input: PackageInput): Promise<ServicePackage>;
  /** Sửa gói; giảm hạn mức làm tenant vượt mà chưa xác nhận → 400 (EP-03-04). */
  updatePackage(id: number, input: PackageInput): Promise<ServicePackage>;
  /** Ngừng bán hoặc bán lại; tenant đang dùng không bị ảnh hưởng (EP-03-05, BR-03). */
  setPackageActive(id: number, isActive: boolean): Promise<ServicePackage>;
  /** Xoá gói chưa có hợp đồng tham chiếu; còn hợp đồng → 422 MSG-60 (EP-03-06). */
  deletePackage(id: number): Promise<void>;
  /** Xem trước tenant nào sẽ vượt nếu gói đổi sang các hạn mức mới (EP-03-07). Rỗng = không ai vượt. */
  previewLimitImpact(id: number, quotas: PackageQuotas): Promise<LimitImpactRow[]>;
}

/** Cổng gói dịch vụ — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const packageApi = selectAdapter<PackageApi>(packageHttpApi, () =>
  import('@/testing/mocks/packageMockApi').then((m) => m.packageMockApi),
);
