/**
 * Đặt bên trong Suspense của mỗi màn (routes/screenRoutes.tsx): chỉ gắn khi mã màn đã tải xong và màn đã vẽ.
 * Báo cho lần chuyển màn đang chờ và cho màn chờ khởi động.
 */
import { useLayoutEffect } from 'react';

import { markBootPageReady, notifyPageMounted } from '@/lib/motion';

/** Không vẽ gì; khi gắn thì báo "màn đã vẽ xong". */
export function PageMountSignal() {
  useLayoutEffect(() => {
    notifyPageMounted();
    markBootPageReady();
  }, []);
  return null;
}
