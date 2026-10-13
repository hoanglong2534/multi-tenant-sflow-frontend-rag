/**
 * Điều hướng có hiệu ứng chuyển màn (HU-01) — thay cho `useNavigate` của React Router ở mọi nơi trong ứng dụng.
 * ESLint chặn import `useNavigate`, `Link`, `NavLink` ngoài tệp này, TransitionLink và routes/,
 * để mọi lần chuyển màn đi cùng một đường và cùng một nhịp.
 *
 * `to` là đường dẫn tuyệt đối dựng bằng pathOf(), hoặc một số để đi lùi/tiến trong lịch sử (-1 = Quay lại).
 * Đi theo lịch sử không dùng View Transitions; màn hiện ra vẫn có hiệu ứng vào bằng CSS.
 */
import { useCallback } from 'react';
import { useNavigate, type NavigateOptions } from 'react-router-dom';

import { navigateWithTransition } from '@/lib/motion';

export type AppNavigate = (to: string | number, options?: NavigateOptions) => void;

export function useAppNavigate(): AppNavigate {
  const navigate = useNavigate();
  return useCallback<AppNavigate>(
    (to, options) => {
      if (typeof to === 'number') {
        navigate(to);
        return;
      }
      void navigateWithTransition(() => navigate(to, options), to);
    },
    [navigate],
  );
}
