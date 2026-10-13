/**
 * Đặt bên trong Suspense của mỗi màn (routes/screenRoutes.tsx): chỉ gắn khi mã màn đã tải xong và màn đã vẽ.
 * Báo cho lần chuyển màn đang chờ (HU-01) và cho màn chờ khởi động (HU-03).
 */
import { useLayoutEffect } from 'react';

import { markBootPageReady, notifyPageMounted } from '@/lib/motion';

export function PageMountSignal() {
  useLayoutEffect(() => {
    notifyPageMounted();
    markBootPageReady();
  }, []);
  return null;
}
