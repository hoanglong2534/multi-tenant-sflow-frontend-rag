/**
 * MSG-17 "Bạn thao tác quá nhanh…" — đếm ngược theo Retry-After, khoá nút tới khi hết rồi tự bật lại
 * (02 SCR-01 → 04 mục f, SCR-19). Dùng chung cho các màn có giới hạn tần suất của 07 §1.8.
 */
import { Alert } from 'antd';
import { useCallback, useEffect, useState } from 'react';

import { MessageText } from './MessageText';

/** Bộ đếm ngược: `start(giây)` khi nhận 429 MSG-17; `active` để khoá nút */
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

export function RateLimitCountdown({ remaining }: { remaining: number }) {
  if (remaining <= 0) return null;
  return <Alert type="warning" showIcon message={<MessageText code="MSG-17" params={{ n: remaining }} />} />;
}
