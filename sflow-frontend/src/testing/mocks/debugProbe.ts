/**
 * Đầu dò gỡ lỗi — CHỈ chế độ mock, bị loại khỏi bản dựng http. Mở bảng điều khiển trình duyệt và gõ `__sflowDebug`.
 * Playwright dùng nó để kiểm: đăng nhập tenant B sau A thì bộ đệm không còn khoá truy vấn nào của A.
 */
import { queryClient } from '@/lib/query/queryClient';
import { useSessionStore } from '@/lib/store/sessionStore';

import { setAiFault, type AiFault } from './aiFaults';
import { getDb, resetMockDb } from './db';

/** Các hàm gỡ lỗi gắn lên `window.__sflowDebug`. */
export interface SflowDebug {
  /** Các khoá truy vấn đang có trong bộ đệm. */
  queryKeys(): unknown[];
  /** Dữ liệu đang nằm trong bộ đệm truy vấn — để kiểm không còn dữ liệu tenant trước */
  cachedData(): unknown[];
  /** Tóm tắt phiên hiện tại; `permissions` là số quyền đang có. */
  session(): { status: string; scope: string | null; tenantCode: string | null; permissions: number };
  /** Toàn bộ dữ liệu mock đang dùng. */
  db(): unknown;
  /** Xoá dữ liệu mock đã lưu và dựng lại từ bản seed. */
  resetDb(): void;
  /** Giả lập sự cố của dịch vụ trả lời (không phản hồi, chậm, hết lượt chung trong ngày); `null` để trở lại bình thường. */
  aiFault(fault: AiFault | null): void;
}

declare global {
  interface Window {
    __sflowDebug?: SflowDebug;
  }
}

/** Gắn đầu dò gỡ lỗi lên `window` — chỉ gọi ở chế độ mock. */
export function installDebugProbe(): void {
  window.__sflowDebug = {
    queryKeys: () => queryClient.getQueryCache().getAll().map((query) => query.queryKey),
    cachedData: () => queryClient.getQueryCache().getAll().map((query) => query.state.data),
    session: () => {
      const s = useSessionStore.getState();
      // Không đưa mã thông báo ra đây — chỉ thông tin để kiểm
      return { status: s.status, scope: s.scope, tenantCode: s.tenantCode, permissions: s.permissions.length };
    },
    db: () => getDb(),
    resetDb: resetMockDb,
    aiFault: setAiFault,
  };
}
