/**
 * Khởi tạo TanStack Query — nơi giữ dữ liệu lấy từ máy chủ.
 * Mọi lỗi của truy vấn và thao tác ghi đi về MỘT bộ xử lý toàn cục (lib/api/errorHandler.ts, đăng ký ở main.tsx),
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

/** Thông tin thêm khai ở `meta` của truy vấn hoặc thao tác ghi. */
interface SflowQueryMeta extends Record<string, unknown> {
  /** Cách hiển thị lỗi; bỏ trống = `global`. */
  errorMode?: ErrorMode;
}

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: SflowQueryMeta;
    mutationMeta: SflowQueryMeta;
  }
}

/** Bối cảnh của một lỗi gửi cho bộ xử lý chung. */
export interface ErrorContext {
  /** Lỗi xảy ra khi đọc hay khi ghi. */
  operation: Operation;
  /** Cách hiển thị lỗi đã khai. */
  mode: ErrorMode;
}

/** Hàm xử lý lỗi chung của mọi truy vấn và thao tác ghi. */
type GlobalErrorHandler = (error: unknown, context: ErrorContext) => void;

let globalErrorHandler: GlobalErrorHandler | null = null;

/** Đăng ký đúng một lần ở main.tsx — tách đăng ký để không tạo vòng phụ thuộc queryClient ↔ errorHandler */
export function registerGlobalErrorHandler(handler: GlobalErrorHandler): void {
  globalErrorHandler = handler;
}

/**
 * Tuỳ chọn cho dữ liệu người khác hay đổi trong lúc mình đang mở trang — đơn, việc chờ xử lý, đề nghị, danh mục mẫu đơn:
 * quay lại thẻ hoặc cửa sổ này là tải lại ngay, không chờ hết thời gian giữ bộ đệm. Mặc định toàn ứng dụng vẫn không tải lại
 * khi quay lại, để các màn cấu hình không tải lại thừa.
 */
export const REFRESH_ON_RETURN = { refetchOnWindowFocus: 'always' } as const;

/** QueryClient dùng chung toàn ứng dụng; lỗi của mọi truy vấn và thao tác ghi chuyển về bộ xử lý chung. */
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
      // Mặc định thư viện tạm dừng lời gọi khi trình duyệt báo mất mạng — trang quay mãi, không báo gì. Luôn gửi để lỗi mất
      // mạng đi qua bộ xử lý chung và hiện câu báo
      networkMode: 'always',
    },
    mutations: { retry: 0, networkMode: 'always' },
  },
});
