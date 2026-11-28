/**
 * Hình minh hoạ ở dải trái các màn trước đăng nhập: một lá đơn đi qua hai bước duyệt rồi hoàn tất — đúng việc hệ thống làm.
 * Vẽ bằng SVG nội tuyến, tô theo màu chủ đạo của doanh nghiệp đang xem (biến `--sflow-accent`, `--sflow-accent-soft`), nên ba
 * doanh nghiệp ba màu. Các đường nối và dấu tích tự vẽ lần lượt khi hình hiện (hiệu ứng vẽ nét); khung ngoài hé lộ bằng
 * khung cắt (đặt ở AuthShell). Hình chỉ để trang trí — trình đọc màn hình bỏ qua.
 */
import { useEffect, useState } from 'react';

import { drawIndexStyle, markPlayedOnce, shouldPlayOnce } from '@/lib/motion';
import { palette } from '@/lib/theme/tokens';

/** Bề rộng tối đa của hình, điểm ảnh — vừa nửa trái màn 1280 px. */
const MAX_WIDTH = 360;

/** Hình dùng chung cho mọi màn trước đăng nhập — chỉ vẽ lần đầu mỗi lần tải trang (đi sang quên mật khẩu không vẽ lại). */
const PLAY_ONCE_KEY = 'auth-illustration-draw';

const ACCENT = 'var(--sflow-accent)';
const ACCENT_SOFT = 'var(--sflow-accent-soft)';

/** Một dòng chữ giả trên lá đơn: vị trí và bề rộng, điểm ảnh trong khung hình. */
const FORM_LINES = [
  { y: 98, width: 56 },
  { y: 114, width: 64 },
  { y: 130, width: 44 },
  { y: 146, width: 60 },
];

/** Một bước duyệt: tâm vòng tròn, thứ tự vẽ vòng tròn và dấu tích. */
const STEPS = [
  { cx: 174, circleIndex: 2, checkIndex: 3 },
  { cx: 258, circleIndex: 5, checkIndex: 6 },
];

/** Đường nối giữa các khối (lá đơn → bước 1 → bước 2 → hoàn tất), kèm thứ tự vẽ. */
const CONNECTORS = [
  { d: 'M116 120 H146', index: 1 },
  { d: 'M202 120 H230', index: 4 },
  { d: 'M286 120 H312', index: 7 },
];

/** Hình minh hoạ lá đơn đi qua các bước duyệt. */
export function LoginIllustration() {
  const [playing] = useState(() => shouldPlayOnce(PLAY_ONCE_KEY));
  useEffect(() => markPlayedOnce(PLAY_ONCE_KEY), []);
  return (
    <svg
      viewBox="0 0 400 240"
      width="100%"
      style={{ maxWidth: MAX_WIDTH, display: 'block', marginInline: 'auto' }}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={playing ? 'sflow-draw-play' : undefined}
      data-testid="login-illustration"
    >
      <rect className="sflow-draw-fade" x="8" y="16" width="384" height="208" rx="24" style={{ fill: ACCENT_SOFT, ...drawIndexStyle(0) }} />

      {/* Lá đơn: khung, dải đầu màu chủ đạo, các dòng chữ giả */}
      <g className="sflow-draw-fade" style={drawIndexStyle(0)}>
        <rect x="24" y="64" width="92" height="112" rx="10" fill={palette.bgContainer} stroke={palette.border} strokeWidth="2" />
        <path d="M24 74 a10 10 0 0 1 10 -10 h72 a10 10 0 0 1 10 10 v8 h-92 z" style={{ fill: ACCENT }} />
        {FORM_LINES.map((line) => (
          <path key={line.y} d={`M36 ${line.y} h${line.width}`} stroke={palette.borderStrong} strokeWidth="4" />
        ))}
      </g>

      {CONNECTORS.map((connector) => (
        <path
          key={connector.d}
          className="sflow-draw"
          pathLength={1}
          d={connector.d}
          strokeWidth="3"
          style={{ stroke: ACCENT, ...drawIndexStyle(connector.index) }}
        />
      ))}

      {STEPS.map((step) => (
        <g key={step.cx}>
          <circle cx={step.cx} cy="120" r="26" fill={palette.bgContainer} />
          <path
            className="sflow-draw"
            pathLength={1}
            d={`M${step.cx} 94 a26 26 0 1 1 0 52 a26 26 0 1 1 0 -52`}
            strokeWidth="3"
            style={{ stroke: ACCENT, ...drawIndexStyle(step.circleIndex) }}
          />
          <path
            className="sflow-draw"
            pathLength={1}
            d={`M${step.cx - 10} 121 l7 7 l13 -15`}
            strokeWidth="4"
            style={{ stroke: ACCENT, ...drawIndexStyle(step.checkIndex) }}
          />
        </g>
      ))}

      {/* Đơn hoàn tất: khung tự vẽ, dấu tích lớn */}
      <rect x="314" y="80" width="64" height="80" rx="10" fill={palette.bgContainer} />
      <path
        className="sflow-draw"
        pathLength={1}
        d="M324 80 h44 a10 10 0 0 1 10 10 v60 a10 10 0 0 1 -10 10 h-44 a10 10 0 0 1 -10 -10 v-60 a10 10 0 0 1 10 -10 z"
        strokeWidth="2"
        style={{ stroke: ACCENT, ...drawIndexStyle(8) }}
      />
      <path className="sflow-draw" pathLength={1} d="M332 121 l10 10 l20 -23" strokeWidth="5" style={{ stroke: ACCENT, ...drawIndexStyle(9) }} />
    </svg>
  );
}
