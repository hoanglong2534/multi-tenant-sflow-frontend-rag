/**
 * Cổng của trang giới thiệu công khai: bảng giá các gói đang bán và form đăng ký tư vấn. Không đăng nhập, không mã đăng nhập.
 * Tài liệu API chưa có hai điểm cuối này — giao diện làm thêm, chờ duyệt (EP-03-57).
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { ContactRequestInput, PublicPackage } from '../types/contactRequest';

import { publicSiteHttpApi } from './publicSiteHttpApi';

/** Các thao tác của trang giới thiệu. */
export interface PublicSiteApi {
  /** Các gói đang bán, rẻ nhất trước. */
  listPublicPackages(): Promise<PublicPackage[]>;
  /** Gửi một yêu cầu tư vấn. Ô sai → 400 kèm tên ô · gửi dồn dập → 429. */
  submitContactRequest(input: ContactRequestInput): Promise<void>;
}

/** Cổng trang giới thiệu — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const publicSiteApi = selectAdapter<PublicSiteApi>(publicSiteHttpApi, () =>
  import('@/testing/mocks/publicSiteMockApi').then((m) => m.publicSiteMockApi),
);
