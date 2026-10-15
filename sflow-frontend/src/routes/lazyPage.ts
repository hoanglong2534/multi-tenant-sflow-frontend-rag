/**
 * Tải lười một trang có xuất CÓ TÊN — React.lazy chỉ nhận xuất mặc định nên bọc lại ở đây, một lần.
 * `preload()` tải trước mã của trang (dùng chung một lời gọi với React.lazy) — hiệu ứng chuyển màn
 * gọi nó trước khi chụp ảnh màn mới, để ảnh đó là màn thật chứ không phải khung xương.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** Thành phần trang tải lười, kèm hàm `preload()` để tải trước mã. */
export type LazyPage = LazyExoticComponent<ComponentType> & { preload: () => Promise<unknown> };

/**
 * Tạo trang tải lười từ một mô-đun có xuất có tên.
 * @param exportName tên xuất của thành phần trang trong mô-đun, ví dụ `'AuditLogPage'`.
 */
export function lazyPage<M extends object>(loader: () => Promise<M>, exportName: keyof M & string): LazyPage {
  let loading: Promise<M> | null = null;
  const load = () => {
    loading ??= loader().catch((error: unknown) => {
      // Tải hỏng (mất mạng) thì lần sau thử lại, không giữ lời hứa đã hỏng
      loading = null;
      throw error;
    });
    return loading;
  };
  const component = lazy(async () => ({ default: (await load())[exportName] as ComponentType }));
  return Object.assign(component, { preload: load });
}
