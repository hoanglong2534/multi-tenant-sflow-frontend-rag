/**
 * Câu báo "Bạn thao tác quá nhanh…" kèm đếm ngược theo Retry-After, khoá nút tới khi hết rồi tự bật lại.
 * Dùng chung cho các màn có giới hạn số lần thao tác (đăng nhập, quên và đặt lại mật khẩu, thanh toán).
 */
import { Alert } from 'antd';
import { useCallback, useEffect, useState } from 'react';

import { MessageText } from './MessageText';

/** Bộ đếm ngược: `start(giây)` khi nhận lỗi 429 thao tác quá nhanh; `active` để khoá nút. */
export function useRateLimitCountdown() {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (remaining <= 0) return undefined;
    const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);
  const start = useCallback((seconds: number) => setRemaining(Math.max(1, Math.ceil(seconds))), []);
  return { remaining, active: remaining > 0, start };
}

/** Dải cảnh báo "thao tác quá nhanh" kèm số giây còn phải chờ. */
export function RateLimitCountdown({ remaining }: { remaining: number }) {
  if (remaining <= 0) return null;
  return <Alert type="warning" showIcon message={<MessageText code="MSG-17" params={{ n: remaining }} />} />;
}
