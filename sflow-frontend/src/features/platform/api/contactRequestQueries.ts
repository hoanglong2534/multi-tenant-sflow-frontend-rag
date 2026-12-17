/**
 * Hook truy vấn của trang giới thiệu công khai (bảng giá, gửi yêu cầu tư vấn) và màn Yêu cầu tư vấn của quản trị nền tảng.
 * Trang chỉ gọi các hook này, không gọi thẳng cổng API.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { ContactRequestInput, ContactRequestQuery, ContactRequestUpdate } from '../types/contactRequest';

import { contactRequestApi } from './contactRequestApi';
import { publicSiteApi } from './publicSiteApi';

/** Các gói đang bán cho bảng giá công khai. */
export function usePublicPackages() {
  return useQuery({
    queryKey: queryKeys.publicSite.packages,
    queryFn: () => publicSiteApi.listPublicPackages(),
    meta: { errorMode: 'inline' },
  });
}

/** Gửi yêu cầu tư vấn; lỗi trả về để form hiện dưới ô hoặc trên đầu form. */
export function useSubmitContactRequest() {
  return useAppMutation({
    mutationFn: (input: ContactRequestInput) => publicSiteApi.submitContactRequest(input),
    errorMode: 'inline',
  });
}

/** Một trang yêu cầu tư vấn. */
export function useContactRequests(query: ContactRequestQuery) {
  return useQuery({
    queryKey: queryKeys.contactRequests.list(query),
    queryFn: () => contactRequestApi.listContactRequests(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Một yêu cầu tư vấn; `id` `null` = không tải (trang tạo doanh nghiệp không mở từ yêu cầu nào). */
export function useContactRequest(id: number | null) {
  return useQuery({
    queryKey: queryKeys.contactRequests.detail(id ?? 0),
    queryFn: () => contactRequestApi.getContactRequest(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Đổi trạng thái, ghi chú của yêu cầu; báo "Đã lưu thay đổi" khi thành công. */
export function useUpdateContactRequest() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: ContactRequestUpdate }) =>
      contactRequestApi.updateContactRequest(id, input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.contactRequests.all, queryKeys.notification.all],
    errorMode: 'inline',
  });
}

/** Gắn doanh nghiệp vừa tạo vào yêu cầu tư vấn — chạy ngầm sau khi khởi tạo, không báo riêng. */
export function useLinkContactRequestTenant() {
  return useAppMutation({
    mutationFn: ({ id, tenantId, note }: { id: number; tenantId: number; note: string | null }) =>
      contactRequestApi.updateContactRequest(id, { status: 'CONVERTED', note, tenantId }),
    invalidate: [queryKeys.contactRequests.all, queryKeys.notification.all],
    errorMode: 'silent',
  });
}
