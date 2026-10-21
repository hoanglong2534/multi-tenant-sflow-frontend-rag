/**
 * TOKEN CHUYỂN ĐỘNG — nguồn DUY NHẤT của nhịp chuyển động toàn ứng dụng ("một nhịp thở").
 *
 * Mọi hiệu ứng (Motion, CSS ở motion.css, chuyển màn, cả modal/dropdown của antd) đọc từ đây:
 * - CSS đọc qua biến `--motion-*` do `applyMotionCssVariables()` ghi lên <html> lúc khởi động;
 * - Motion đọc qua `motionSeconds()` để nhân được hệ số chậm của trang demo;
 * - antd đọc qua `antdMotionTokens` (ghép trong buildTheme).
 * Muốn đổi tốc độ cả hệ thống: sửa bảng `motionDuration`. Không viết số thời lượng, đường cong ở nơi khác.
 */

/** Thời lượng theo nhóm, đơn vị giây */
export const motionDuration = {
  /** Phản hồi thao tác: hover, nhấn, focus — khoảng 150–250 ms */
  micro: 0.2,
  /** Thành phần giao diện: popup, ngăn kéo, danh sách sắp lại, CHUYỂN MÀN THƯỜNG — khoảng 300–450 ms */
  ui: 0.35,
  /** Hé lộ nội dung: tiêu đề, ảnh, vẽ nét — khoảng 700–1000 ms */
  reveal: 0.8,
  /** Chuyển màn có phần tử chung (danh sách → chi tiết) — khoảng 600–900 ms */
  page: 0.6,
} as const;

/** Tên một nhịp thời lượng: `micro`, `ui`, `reveal`, `page`. */
export type MotionSpeed = keyof typeof motionDuration;

/** Đường cong: `out` cho chuyển động đi vào (≈ expo.out), `inOut` cho chuyển cảnh (≈ power2.inOut) */
export const motionEase = {
  out: [0.16, 1, 0.3, 1],
  inOut: [0.45, 0, 0.55, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Tên một đường cong: `out` hoặc `inOut`. */
export type MotionEaseName = keyof typeof motionEase;

/** Lệch nhịp giữa các phần tử con; tổng một danh sách không vượt `max` dù danh sách dài */
export const motionStagger = { step: 0.06, max: 0.5 } as const;

/** Khoảng dịch, đơn vị px: phần tử đi vào trồi lên `enter`; vi tương tác dịch `micro` (mũi tên, ô lỗi rung); thẻ nhấc lên `lift` khi rê chuột */
export const motionDistance = { enter: 8, micro: 4, lift: 2 } as const;

/** Màn chờ khởi động: chỉ hiện nếu khởi động lâu hơn `showAfterMs`; đã hiện thì giữ tối thiểu `minVisibleMs` cho khỏi nháy (mili giây). */
export const bootSplashTiming = { showAfterMs: 300, minVisibleMs: 400 } as const;

/** Chuỗi `cubic-bezier(...)` cho CSS và antd */
export function cubicBezier(name: MotionEaseName): string {
  return `cubic-bezier(${motionEase[name].join(', ')})`;
}

/** Token chuyển động của antd ánh xạ từ bảng trên — modal, dropdown, menu của antd chạy cùng nhịp */
export const antdMotionTokens = {
  motionDurationFast: '0.15s',
  motionDurationMid: '0.25s',
  motionDurationSlow: `${motionDuration.ui}s`,
  motionEaseOut: cubicBezier('out'),
  motionEaseOutCirc: cubicBezier('out'),
  motionEaseInOut: cubicBezier('inOut'),
} as const;
