/**
 * Tải lười một trang có xuất CÓ TÊN — React.lazy chỉ nhận xuất mặc định nên bọc lại ở đây, một lần.
 * `preload()` tải trước mã của trang (dùng chung một lời gọi với React.lazy) — hiệu ứng chuyển màn
 * gọi nó trước khi chụp ảnh màn mới, để ảnh đó là màn thật chứ không phải khung xương.
 * Không tải được mã của trang vì vừa có bản deploy mới (tệp cũ đã mất) thì tự tải lại cả trang một lần.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import { clearChunkReloadFlag, isChunkLoadError, reloadOnceForNewVersion } from '@/utils/route/chunkLoadError';

/** Thành phần trang tải lười, kèm hàm `preload()` để tải trước mã. */
export type LazyPage = LazyExoticComponent<ComponentType> & { preload: () => Promise<unknown> };

/**
 * Tạo trang tải lười từ một mô-đun có xuất có tên.
 * @param exportName tên xuất của thành phần trang trong mô-đun, ví dụ `'AuditLogPage'`.
 */
export function lazyPage<M extends object>(loader: () => Promise<M>, exportName: keyof M & string): LazyPage {
  let loading: Promise<M> | null = null;
  const load = () => {
    loading ??= loader()
      .then((module) => {
        clearChunkReloadFlag();
        return module;
      })
      .catch((error: unknown) => {
        // Tải hỏng (mất mạng) thì lần sau thử lại, không giữ lời hứa đã hỏng
        loading = null;
        // Tệp mã cũ không còn sau khi deploy bản mới: React giữ mãi lỗi của trang tải lười, nút Thử lại không cứu được —
        // tải lại cả trang để nhận danh sách tệp mới
        if (isChunkLoadError(error)) reloadOnceForNewVersion();
        throw error;
      });
    return loading;
  };
  const component = lazy(async () => ({ default: (await load())[exportName] as ComponentType }));
  return Object.assign(component, { preload: load });
}
