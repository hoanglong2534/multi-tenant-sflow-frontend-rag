/**
 * Hook dữ liệu của các trang đơn từ: danh mục mẫu đơn, cấu trúc mẫu đơn để soạn, xem trước đường đi, danh sách và số đếm
 * theo phạm vi, chi tiết, dòng thời gian và các thao tác ghi. Mọi thao tác ghi làm mới cả nhóm đơn, chuông thông báo, số
 * đơn ở trang mẫu đơn và quy trình.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { Priority } from '@/types/enums';

import type { CatalogQuery, PathPreviewInput, TicketListQuery, TicketScope, TicketValues } from '../types/ticket';

import { ticketApi } from './ticketApi';

/** Khoá cần làm mới sau mọi thao tác ghi trên đơn. */
const TICKET_KEYS = [queryKeys.tickets.all, queryKeys.notification.all, queryKeys.forms.all, queryKeys.workflows.all];
/** Thời gian giữ kết quả xem trước đường đi khi dữ liệu không đổi, mili giây. */
const PREVIEW_STALE_MS = 30_000;

/** Danh mục mẫu đơn gửi được kèm hạn mức số đơn tháng. */
export function useFormCatalog(query: CatalogQuery) {
  return useQuery({
    queryKey: queryKeys.tickets.catalog(query),
    queryFn: () => ticketApi.getCatalog(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Cấu trúc một phiên bản mẫu đơn để soạn đơn mới; `formId` `null` = không tải. */
export function useComposeForm(formId: number | null) {
  return useQuery({
    queryKey: queryKeys.tickets.composeForm(formId ?? 0),
    queryFn: () => ticketApi.getComposeForm(formId ?? 0),
    enabled: formId !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Xem trước đường đi với dữ liệu đang nhập; `input` `null` = chưa đủ dữ liệu để xem. */
export function usePathPreview(input: PathPreviewInput | null) {
  return useQuery({
    queryKey: queryKeys.tickets.pathPreview(input ?? {}),
    queryFn: () => ticketApi.previewPath(input as PathPreviewInput),
    enabled: input !== null,
    placeholderData: keepPreviousData,
    staleTime: PREVIEW_STALE_MS,
    meta: { errorMode: 'silent' },
  });
}

/** Một trang đơn theo phạm vi và bộ lọc. */
export function useTicketList(scope: TicketScope, query: TicketListQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.tickets.list(scope, query),
    queryFn: () => ticketApi.listTickets(scope, query),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Số đơn của một phạm vi với cùng bộ lọc — số trên tab; lỗi thì không hiện số. */
export function useTicketCount(scope: TicketScope, query: TicketListQuery, enabled = true) {
  const countQuery: TicketListQuery = { ...query, page: 0, size: 1, sort: undefined };
  return useQuery({
    queryKey: queryKeys.tickets.list(scope, { ...countQuery, count: true }),
    queryFn: () => ticketApi.listTickets(scope, countQuery),
    enabled,
    select: (page) => page.meta.totalElements,
    meta: { errorMode: 'silent' },
  });
}

/**
 * Chi tiết một đơn; `id` `null` = không tải. Lỗi đi qua bộ xử lý chung: đơn không tồn tại hoặc ngoài phạm vi xem thì mở
 * trang "không tìm thấy" như mọi đối tượng khác.
 */
export function useTicket(id: number | null) {
  return useQuery({
    queryKey: queryKeys.tickets.detail(id ?? 0),
    queryFn: () => ticketApi.getTicket(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'global' },
  });
}

/** Dòng thời gian của đơn; `round` `null` = mọi vòng nộp. */
export function useTicketTimeline(id: number | null, round: number | null) {
  return useQuery({
    queryKey: queryKeys.tickets.timeline(id ?? 0, round),
    queryFn: () => ticketApi.getTimeline(id ?? 0, round ?? undefined),
    enabled: id !== null,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Dữ liệu lưu nháp: đơn mới (`id` `null`) hoặc đơn đã có. */
export interface SaveDraftInput {
  /** Khoá đơn; `null` khi lưu lần đầu. */
  id: number | null;
  /** Phiên bản mẫu đơn — dùng khi lưu lần đầu. */
  formId: number;
  /** Số phiên bản dòng đọc lúc mở — dùng khi lưu lại. */
  version: number;
  /** Độ ưu tiên. */
  priority: Priority;
  /** Giá trị các trường. */
  values: TicketValues;
}

/** Lưu nháp (tạo hoặc ghi lại); trang tự báo câu "đã lưu nháp" khi người dùng bấm Lưu nháp. */
export function useSaveDraft() {
  return useAppMutation({
    mutationFn: ({ id, formId, version, priority, values }: SaveDraftInput) =>
      id === null ? ticketApi.createDraft({ formId, priority, values }) : ticketApi.updateDraft(id, { version, priority, values }),
    invalidate: [queryKeys.tickets.all],
    errorMode: 'inline',
  });
}

/** Xoá đơn nháp. */
export function useDeleteDraft() {
  return useAppMutation({
    mutationFn: (id: number) => ticketApi.deleteDraft(id),
    invalidate: [queryKeys.tickets.all],
  });
}

/** Gửi đơn; lỗi trả về để trang hiện dưới ô hoặc ở đầu biểu mẫu. */
export function useSubmitTicket() {
  return useAppMutation({
    mutationFn: ({ id, version, values }: { id: number; version: number; values: TicketValues }) => ticketApi.submitTicket(id, { version, values }),
    invalidate: TICKET_KEYS,
    errorMode: 'inline',
  });
}

/** Thu hồi đơn; lỗi trả về để popup hiện. */
export function useRecallTicket() {
  return useAppMutation({
    mutationFn: ({ id, version, reason }: { id: number; version: number; reason: string | null }) => ticketApi.recallTicket(id, { version, reason }),
    successCode: 'MSG-01',
    invalidate: TICKET_KEYS,
    errorMode: 'inline',
  });
}

/** Gửi đề nghị huỷ đơn; lỗi trả về để popup hiện. */
export function useRequestCancel() {
  return useAppMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => ticketApi.requestCancel(id, reason),
    successCode: 'MSG-01',
    invalidate: TICKET_KEYS,
    errorMode: 'inline',
  });
}

/** Tải một tệp lên trường tệp của đơn; lỗi trả về để ô tệp hiện. */
export function useUploadAttachment() {
  return useAppMutation({
    mutationFn: ({ id, fieldKey, file }: { id: number; fieldKey: string; file: File }) => ticketApi.uploadAttachment(id, fieldKey, file),
    errorMode: 'inline',
  });
}

/** Gỡ một tệp đính kèm. */
export function useDeleteAttachment() {
  return useAppMutation({
    mutationFn: ({ id, attachmentId }: { id: number; attachmentId: number }) => ticketApi.deleteAttachment(id, attachmentId),
    invalidate: [queryKeys.tickets.all],
  });
}

/** Tải một tệp đính kèm về máy. */
export function useDownloadAttachment() {
  return useAppMutation({
    mutationFn: ({ id, attachmentId, fileName }: { id: number; attachmentId: number; fileName: string }) =>
      ticketApi.downloadAttachment(id, attachmentId, fileName),
  });
}
