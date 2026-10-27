/**
 * Điều hướng có hiệu ứng chuyển màn — thay cho `useNavigate` của React Router ở mọi nơi trong ứng dụng.
 * ESLint chặn import `useNavigate`, `Link`, `NavLink` ngoài tệp này, TransitionLink và routes/,
 * để mọi lần chuyển màn đi cùng một đường và cùng một nhịp.
 *
 * `to` là đường dẫn tuyệt đối dựng bằng pathOf(), hoặc một số để đi lùi/tiến trong lịch sử (-1 = Quay lại).
 * Đi theo lịch sử không dùng View Transitions; màn hiện ra vẫn có hiệu ứng vào bằng CSS.
 * `sharedElement` (tuỳ chọn): phần tử vừa bấm ở danh sách bay sang tiêu đề trang chi tiết.
 */
import { useCallback } from 'react';
import { useNavigate, type NavigateOptions } from 'react-router';

import { navigateWithTransition, type TransitionOptions } from '@/lib/motion';

/** Tuỳ chọn điều hướng: của React Router, thêm phần tử chung của hiệu ứng chuyển màn. */
export type AppNavigateOptions = NavigateOptions & TransitionOptions;

/** Hàm điều hướng: nhận đường dẫn tuyệt đối, hoặc số bước lùi/tiến trong lịch sử. */
export type AppNavigate = (to: string | number, options?: AppNavigateOptions) => void;

/** Hook trả hàm điều hướng có hiệu ứng chuyển màn. */
export function useAppNavigate(): AppNavigate {
  const navigate = useNavigate();
  return useCallback<AppNavigate>(
    (to, options) => {
      if (typeof to === 'number') {
        navigate(to);
        return;
      }
      const { sharedElement, ...routerOptions } = options ?? {};
      void navigateWithTransition(() => navigate(to, routerOptions), to, { sharedElement });
    },
    [navigate],
  );
}
