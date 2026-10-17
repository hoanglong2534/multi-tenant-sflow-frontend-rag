/**
 * Khung xem sơ đồ có thu phóng và kéo di chuyển: thanh công cụ (thu nhỏ, thanh trượt 50–200 %, phóng to, vừa khung) và
 * vùng xem kéo được bằng chuột (Pointer Events). Bàn phím khi vùng xem đang được chọn: `+` `-` thu phóng, `0` vừa khung,
 * phím mũi tên di chuyển. Lúc mở, sơ đồ vừa khung nhưng không nhỏ hơn 80 % để chữ còn đọc được. Chỉ đổi cách nhìn — không
 * sửa gì trên sơ đồ.
 */
import { CompressOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Flex, Slider, theme, Tooltip } from 'antd';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

const MIN_SCALE = 0.5;
const MAX_SCALE = 2;
const SCALE_STEP = 0.1;
/** Quãng di chuyển mỗi lần bấm phím mũi tên, điểm ảnh. */
const KEY_PAN_STEP = 40;
/** Lề trên khi sơ đồ cao hơn khung, điểm ảnh. */
const TOP_MARGIN = 16;
/** Mức thu phóng nhỏ nhất lúc mới mở — vừa khung mà nhỏ hơn mức này thì chữ khó đọc, nên mở ở mức này và cho kéo xem tiếp. */
const MIN_INITIAL_SCALE = 0.8;
const PERCENT = 100;

/** Chữ trên các nút của thanh công cụ. */
export interface ZoomPanLabels {
  /** Tên vùng xem cho trình đọc màn hình, kèm cách dùng bàn phím. */
  viewport: string;
  /** Nút thu nhỏ. */
  zoomOut: string;
  /** Nút phóng to. */
  zoomIn: string;
  /** Thanh trượt mức thu phóng. */
  zoom: string;
  /** Nút vừa khung. */
  fit: string;
}

/** Props của `ZoomPanViewport`. */
interface ZoomPanViewportProps {
  /** Bề rộng thật của nội dung ở mức 100 %, điểm ảnh. */
  contentWidth: number;
  /** Bề cao thật của nội dung ở mức 100 %, điểm ảnh. */
  contentHeight: number;
  /** Chữ của thanh công cụ. */
  labels: ZoomPanLabels;
  /** Bề cao vùng xem, điểm ảnh. */
  height?: number;
  /** Nội dung — sơ đồ ở kích thước thật. */
  children: ReactNode;
}

/** Giữ mức thu phóng trong khoảng 50–200 %, làm tròn tới 1 %. */
function clampScale(scale: number): number {
  const rounded = Math.round(scale * PERCENT) / PERCENT;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, rounded));
}

/** Vùng xem sơ đồ có thu phóng và kéo di chuyển. */
export function ZoomPanViewport({ contentWidth, contentHeight, labels, height = 600, children }: ZoomPanViewportProps) {
  const { token } = theme.useToken();
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ pointerX: number; pointerY: number; offsetX: number; offsetY: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  /**
   * Đặt mức thu phóng rồi canh sơ đồ: giữa khung theo chiều ngang; theo chiều dọc giữa khung nếu vừa, không thì sát mép trên.
   * @param minScale mức nhỏ nhất được phép — nút "Vừa khung" truyền 0 để co trọn sơ đồ.
   */
  const fitWithMinimum = useCallback(
    (minScale: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const fitScale = Math.min(viewport.clientWidth / contentWidth, viewport.clientHeight / contentHeight, 1);
      const nextScale = clampScale(Math.max(fitScale, minScale));
      const x = (viewport.clientWidth - contentWidth * nextScale) / 2;
      const y = Math.max(TOP_MARGIN, (viewport.clientHeight - contentHeight * nextScale) / 2);
      setScale(nextScale);
      setOffset({ x, y });
    },
    [contentWidth, contentHeight],
  );

  /** Mức vừa khung (không phóng quá 100 %) và đặt sơ đồ giữa khung. */
  const fit = useCallback(() => fitWithMinimum(0), [fitWithMinimum]);

  useEffect(() => {
    fitWithMinimum(MIN_INITIAL_SCALE);
  }, [fitWithMinimum]);

  /** Đổi mức thu phóng, giữ nguyên điểm ở giữa khung. */
  const zoomTo = (nextScale: number) => {
    const viewport = viewportRef.current;
    const clamped = clampScale(nextScale);
    if (!viewport || clamped === scale) return;
    const centerX = viewport.clientWidth / 2;
    const centerY = viewport.clientHeight / 2;
    const ratio = clamped / scale;
    setOffset({ x: centerX - (centerX - offset.x) * ratio, y: centerY - (centerY - offset.y) * ratio });
    setScale(clamped);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Chỉ kéo khi bấm vào nền — bấm vào ô bước (nút) là chọn bước, không phải kéo
    const target = event.target as HTMLElement;
    if (target.closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { pointerX: event.clientX, pointerY: event.clientY, offsetX: offset.x, offsetY: offset.y };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start) return;
    setOffset({ x: start.offsetX + event.clientX - start.pointerX, y: start.offsetY + event.clientY - start.pointerY });
  };

  const stopDragging = () => {
    dragStart.current = null;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const panBy = (dx: number, dy: number) => setOffset((current) => ({ x: current.x + dx, y: current.y + dy }));
    const actions: Record<string, () => void> = {
      '+': () => zoomTo(scale + SCALE_STEP),
      '=': () => zoomTo(scale + SCALE_STEP),
      '-': () => zoomTo(scale - SCALE_STEP),
      '0': fit,
      ArrowLeft: () => panBy(KEY_PAN_STEP, 0),
      ArrowRight: () => panBy(-KEY_PAN_STEP, 0),
      ArrowUp: () => panBy(0, KEY_PAN_STEP),
      ArrowDown: () => panBy(0, -KEY_PAN_STEP),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const percent = Math.round(scale * PERCENT);

  return (
    <Flex vertical gap={token.marginXS}>
      <Flex align="center" gap={token.marginXS} wrap>
        <Tooltip title={labels.zoomOut}>
          <Button icon={<MinusOutlined />} aria-label={labels.zoomOut} onClick={() => zoomTo(scale - SCALE_STEP)} disabled={scale <= MIN_SCALE} />
        </Tooltip>
        <Slider
          min={MIN_SCALE * PERCENT}
          max={MAX_SCALE * PERCENT}
          step={SCALE_STEP * PERCENT}
          value={percent}
          onChange={(value) => zoomTo(value / PERCENT)}
          tooltip={{ formatter: (value) => `${value ?? percent}%` }}
          style={{ width: 160, marginInline: token.marginXS }}
          aria-label={labels.zoom}
        />
        <Tooltip title={labels.zoomIn}>
          <Button icon={<PlusOutlined />} aria-label={labels.zoomIn} onClick={() => zoomTo(scale + SCALE_STEP)} disabled={scale >= MAX_SCALE} />
        </Tooltip>
        <span data-testid="zoom-percent" style={{ fontVariantNumeric: 'tabular-nums', minWidth: 48 }}>
          {percent}%
        </span>
        <Button icon={<CompressOutlined />} onClick={fit}>
          {labels.fit}
        </Button>
      </Flex>
      <div
        ref={viewportRef}
        role="group"
        tabIndex={0}
        aria-label={labels.viewport}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onKeyDown={handleKeyDown}
        style={{
          position: 'relative',
          height,
          overflow: 'hidden',
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          background: token.colorFillQuaternary,
          cursor: 'grab',
          touchAction: 'none',
        }}
      >
        <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}>
          {children}
        </div>
      </div>
    </Flex>
  );
}
