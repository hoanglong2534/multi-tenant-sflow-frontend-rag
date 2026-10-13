/**
 * Tuyến CHỈ có khi chạy `npm run dev` — trang demo ngôn ngữ chuyển động `/dev/motion` (HU-01 → HU-12).
 * routes/index.tsx chỉ gọi hàm này dưới `import.meta.env.DEV`; bản dựng thay giá trị đó bằng false nên nhánh bị bỏ,
 * và vite.config.ts còn thay mọi import `@/dev/*` bằng mô-đun rỗng — mã demo không thể lọt vào production.
 * Trang tải lười được tạo ở lần gọi đầu (không chạy gì ở cấp tệp) để Rollup bỏ được cả tệp này,
 * và giữ lại cho các lần vẽ sau — tạo mới mỗi lần sẽ làm trang demo bị gắn lại.
 */
import { Route } from 'react-router-dom';

import { lazyPage, type LazyPage } from './lazyPage';
import { LazyScreen } from './screenRoutes';

let motionDemoPage: LazyPage | null = null;

export function devRoutes() {
  motionDemoPage ??= lazyPage(() => import('@/dev/motion/MotionDemoPage'), 'MotionDemoPage');
  return <Route key="dev-motion" path="/dev/motion/*" element={<LazyScreen page={motionDemoPage} />} />;
}
