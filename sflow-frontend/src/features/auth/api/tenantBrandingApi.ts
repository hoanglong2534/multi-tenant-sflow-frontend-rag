/**
 * Cổng lấy nhận diện doanh nghiệp (logo, tên, màu) cho màn đăng nhập.
 * Sau đăng nhập, nhận diện đến từ thông tin phiên; trang Nhận diện doanh nghiệp sẽ có cổng quản lý riêng.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { LoginBrandingResponse } from '../types/auth';

import { tenantBrandingHttpApi } from './tenantBrandingHttpApi';

/** Các thao tác của cổng nhận diện. */
export interface TenantBrandingApi {
  /** Lấy nhận diện màn đăng nhập — không lộ trạng thái doanh nghiệp; mã lạ hoặc doanh nghiệp chưa sẵn sàng → 404 "không tìm thấy". */
  getLoginBranding(tenantCode: string): Promise<LoginBrandingResponse>;
}

/** Cổng nhận diện đang dùng — HTTP hay mock tuỳ chế độ chạy. */
export const tenantBrandingApi = selectAdapter<TenantBrandingApi>(tenantBrandingHttpApi, () =>
  import('@/testing/mocks/tenantBrandingMockApi').then((m) => m.tenantBrandingMockApi),
);
