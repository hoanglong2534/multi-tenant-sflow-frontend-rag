/** Hook đo thời gian chạy của một phép thử trên trang Kiểm chứng cô lập — kết quả hiện kèm thời gian chạy. */
import { useState } from 'react';

/**
 * Bọc một lời gọi để đo từ lúc bấm tới lúc có kết quả (thành công hay lỗi).
 * @returns `run(task)` chạy và đo · `elapsedMs` thời gian của lần chạy gần nhất, `null` khi chưa chạy.
 */
export function useTimedAction() {
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const run = async <T>(task: () => Promise<T>): Promise<T> => {
    const startedAt = performance.now();
    try {
      return await task();
    } finally {
      setElapsedMs(Math.round(performance.now() - startedAt));
    }
  };
  return { run, elapsedMs };
}
