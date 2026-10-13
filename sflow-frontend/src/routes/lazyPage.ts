/** Tải lười một trang có xuất CÓ TÊN (11 §10.5) — React.lazy chỉ nhận xuất mặc định nên bọc lại ở đây, một lần. */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export type LazyPage = LazyExoticComponent<ComponentType>;

export function lazyPage<M extends object>(loader: () => Promise<M>, exportName: keyof M & string): LazyPage {
  return lazy(async () => ({ default: (await loader())[exportName] as ComponentType }));
}
