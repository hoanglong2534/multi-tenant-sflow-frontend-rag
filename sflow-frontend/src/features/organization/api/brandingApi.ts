/** Cổng nhận diện doanh nghiệp: đọc, lưu màu và tên hiển thị, tải logo, khôi phục mặc định của nền tảng. */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { BrandingInput, BrandingSaveResult, BrandingSettings } from '../types/branding';

import { brandingHttpApi } from './brandingHttpApi';

/** Các thao tác với nhận diện doanh nghiệp. */
export interface BrandingApi {
  /** Cấu hình nhận diện hiện tại kèm tên pháp lý. */
  getBranding(): Promise<BrandingSettings>;
  /** Lưu màu chủ đạo và tên hiển thị. */
  saveBranding(input: BrandingInput): Promise<BrandingSaveResult>;
  /** Tải logo mới (png, jpg, jpeg, svg; tối đa 1 MB, cạnh dài tối đa 1024 px); trả địa chỉ logo mới. */
  uploadLogo(file: File): Promise<{ logoUrl: string }>;
  /** Đặt lại logo, màu, tên hiển thị về mặc định của nền tảng. */
  resetBranding(): Promise<BrandingSettings>;
}

/** Cổng nhận diện doanh nghiệp — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const brandingApi = selectAdapter<BrandingApi>(brandingHttpApi, () =>
  import('@/testing/mocks/brandingMockApi').then((m) => m.brandingMockApi),
);
