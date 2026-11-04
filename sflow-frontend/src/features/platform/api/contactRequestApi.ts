/**
 * Cổng yêu cầu tư vấn ở khu quản trị nền tảng: xem danh sách khách để lại thông tin trên trang giới thiệu, đổi trạng thái,
 * ghi chú, gắn doanh nghiệp đã tạo. Tài liệu API chưa có các điểm cuối này — giao diện làm thêm, chờ duyệt (EP-03-59).
 */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { ContactRequestQuery, ContactRequestRow, ContactRequestUpdate } from '../types/contactRequest';

import { contactRequestHttpApi } from './contactRequestHttpApi';

/** Các thao tác với yêu cầu tư vấn. */
export interface ContactRequestApi {
  /** Một trang yêu cầu, mới gửi trước. */
  listContactRequests(query: ContactRequestQuery): Promise<Page<ContactRequestRow>>;
  /** Một yêu cầu; không có → 404. */
  getContactRequest(id: number): Promise<ContactRequestRow>;
  /** Đổi trạng thái, ghi chú; chuyển "đã tạo doanh nghiệp" phải kèm khoá doanh nghiệp. */
  updateContactRequest(id: number, input: ContactRequestUpdate): Promise<ContactRequestRow>;
}

/** Cổng yêu cầu tư vấn — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const contactRequestApi = selectAdapter<ContactRequestApi>(contactRequestHttpApi, () =>
  import('@/testing/mocks/contactRequestMockApi').then((m) => m.contactRequestMockApi),
);
