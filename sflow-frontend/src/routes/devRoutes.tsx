/**
 * Tuyến CHỈ có khi chạy `npm run dev`: trang demo các hiệu ứng chuyển động `/dev/motion` và trang cổng thanh toán giả
 * `/dev/mock-gateway` (thay VNPay sandbox khi chạy mock, để thử trọn luồng trang thanh toán → kết quả thanh toán).
 * routes/index.tsx chỉ gọi hàm này dưới `import.meta.env.DEV`; bản dựng thay giá trị đó bằng false nên nhánh bị bỏ,
 * và vite.config.ts còn thay mọi import `@/dev/*` bằng mô-đun rỗng — mã dev không thể lọt vào production.
 * Trang tải lười được tạo ở lần gọi đầu (không chạy gì ở cấp tệp) để Rollup bỏ được cả tệp này,
 * và giữ lại cho các lần vẽ sau — tạo mới mỗi lần sẽ làm trang bị gắn lại.
 */
import { Route } from 'react-router-dom';

import { lazyPage, type LazyPage } from './lazyPage';
import { LazyScreen } from './screenRoutes';

let motionDemoPage: LazyPage | null = null;
let mockGatewayPage: LazyPage | null = null;

/** Các tuyến chỉ có khi phát triển. */
export function devRoutes() {
  motionDemoPage ??= lazyPage(() => import('@/dev/motion/MotionDemoPage'), 'MotionDemoPage');
  mockGatewayPage ??= lazyPage(() => import('@/dev/payment-gateway/MockGatewayPage'), 'MockGatewayPage');
  return [
    <Route key="dev-motion" path="/dev/motion/*" element={<LazyScreen page={motionDemoPage} />} />,
    <Route key="dev-mock-gateway" path="/dev/mock-gateway" element={<LazyScreen page={mockGatewayPage} />} />,
  ];
}
