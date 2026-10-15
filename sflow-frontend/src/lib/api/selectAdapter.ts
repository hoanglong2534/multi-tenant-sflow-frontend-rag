/**
 * Chỗ duy nhất chọn bộ điều hợp mock (dữ liệu giả) hay HTTP (API thật), theo biến môi trường `VITE_API_MODE`.
 *
 * Mỗi cổng dịch vụ (xxxApi.ts) gọi hàm này đúng một lần. Màn hình chỉ gọi cổng qua hook,
 * nên không bao giờ biết mình đang chạy dữ liệu giả hay API thật.
 * Bộ mock nạp lười bằng import() và bị vite.config.ts loại khỏi bản dựng http.
 */
import { env } from '@/config/env';

/**
 * Trả bộ điều hợp HTTP khi chạy API thật; khi chạy mock thì trả một vỏ cùng giao diện, lần gọi đầu mới nạp bộ mock.
 */
export function selectAdapter<T extends object>(httpAdapter: T, loadMockAdapter: () => Promise<T>): T {
  if (env.apiMode === 'http') return httpAdapter;

  let pending: Promise<T> | null = null;
  const load = () => (pending ??= loadMockAdapter());

  return new Proxy({} as T, {
    get(_target, property) {
      // Không để cổng bị nhận nhầm là Promise khi ai đó `await` nó
      if (property === 'then') return undefined;
      return async (...args: unknown[]) => {
        const adapter = await load();
        const method = adapter[property as keyof T];
        if (typeof method !== 'function') {
          throw new Error(`Bộ điều hợp mock chưa có phương thức ${String(property)}`);
        }
        return (method as (...callArgs: unknown[]) => unknown).apply(adapter, args);
      };
    },
  });
}
