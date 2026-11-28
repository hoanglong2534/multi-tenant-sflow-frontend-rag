/**
 * Tạo bộ sinh số ngẫu nhiên có hạt cố định (thuật toán mulberry32): cùng hạt thì cùng dãy số, nên dữ liệu mẫu giống hệt
 * nhau ở mọi lần dựng lại và kiểm thử ổn định.
 * @returns `next()` số thực trong [0, 1) · `int(min, max)` số nguyên trong [min, max] · `pick(list)` một phần tử bất kỳ.
 */
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    // Các hằng và phép dịch bit là của thuật toán mulberry32 — giữ nguyên, không có ý nghĩa nghiệp vụ
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T,
  };
}

/** Bộ sinh số do `seededRandom` trả về. */
export type SeededRandom = ReturnType<typeof seededRandom>;

/** Chuỗi ISO của thời điểm cách `now` đúng `minutes` phút về trước. */
export function minutesAgo(minutes: number, now = Date.now()): string {
  return new Date(now - minutes * 60_000).toISOString();
}
