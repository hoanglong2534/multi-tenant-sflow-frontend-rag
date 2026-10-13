/**
 * TanStack Query — trạng thái máy chủ (ADR-07, 04 §5.3).
 * Mọi lỗi của truy vấn và thao tác ghi đi về MỘT bộ xử lý toàn cục (lib/api/errorHandler.ts, đăng ký ở App.tsx),
 * nên màn hình không tự viết try/catch. Trang cần tự hiển thị lỗi tại chỗ thì khai `meta.errorMode = 'inline'`.
 */
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { isAppError } from '@/lib/api/envelope';
import type { Operation } from '@/lib/api/errorMapping';

/**
 * global — bộ xử lý chung hiển thị và điều hướng (mặc định)
 * inline — trang tự hiển thị; bộ xử lý chung chỉ lo việc của PHIÊN (hết hạn, bị khoá)
 * silent — không hiển thị gì (ví dụ đăng xuất: lỗi cũng bỏ qua)
 */
export type ErrorMode = 'global' | 'inline' | 'silent';

export interface SflowQueryMeta extends Record<string, unknown> {
  errorMode?: ErrorMode;
}

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: SflowQueryMeta;
    mutationMeta: SflowQueryMeta;
  }
}

export interface ErrorContext {
  operation: Operation;
  mode: ErrorMode;
}

type GlobalErrorHandler = (error: unknown, context: ErrorContext) => void;

let globalErrorHandler: GlobalErrorHandler | null = null;

/** Đăng ký đúng một lần ở App.tsx — tách đăng ký để không tạo vòng phụ thuộc queryClient ↔ errorHandler */
export function registerGlobalErrorHandler(handler: GlobalErrorHandler): void {
  globalErrorHandler = handler;
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => globalErrorHandler?.(error, { operation: 'read', mode: query.meta?.errorMode ?? 'global' }),
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) =>
      globalErrorHandler?.(error, { operation: 'write', mode: mutation.meta?.errorMode ?? 'global' }),
  }),
  defaultOptions: {
    queries: {
      // Chỉ thử lại một lần khi mất mạng hoặc lỗi máy chủ; lỗi 4xx là kết luận, không thử lại
      retry: (failureCount, error) =>
        failureCount < 1 && isAppError(error) && (error.status === 0 || error.status >= 500),
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
    mutations: { retry: 0 },
  },
});
