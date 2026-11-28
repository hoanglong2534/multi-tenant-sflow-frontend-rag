/**
 * Vẽ sơ đồ dòng chảy dọc bằng HTML và SVG thuần (vị trí lấy từ layoutFlow.ts): nút bắt đầu, ô bước, hình thoi điều kiện,
 * đường nối có mũi tên, đường vòng "không thoả → bỏ qua bước". Cùng một bản vẽ dùng cho màn hình và cho tệp xuất ảnh, PDF,
 * nên chỉ dùng màu cố định của nền tảng, không phụ thuộc màu doanh nghiệp hay theme tối.
 * Bản trên màn có thể bật `drawEdges`: đường nối tự vẽ lần lượt từ trên xuống khi sơ đồ hiện. Bản để xuất tệp không bật — ảnh chụp
 * giữa chừng hoạt cảnh sẽ thiếu nét.
 */
import { forwardRef, useId, type CSSProperties, type ReactNode } from 'react';

import { drawIndexStyle } from '@/lib/motion';
import { palette } from '@/lib/theme/tokens';

import { FLOW_SIZES, layoutFlow, type FlowPoint, type PlacedFlowNode } from './layoutFlow';

/** Một bước đầu vào của sơ đồ. */
export interface FlowDiagramStep {
  /** Khoá bước. */
  id: string;
  /** Nội dung trong ô bước. */
  content: ReactNode;
  /** Nội dung trong hình thoi điều kiện; `null` = bước luôn áp dụng, không vẽ hình thoi. */
  condition: ReactNode | null;
  /** Nhãn của đường vòng khi điều kiện không thoả, ví dụ "Không thoả → bỏ qua bước 2". */
  skipLabel: string;
  /** Tên đọc cho trình đọc màn hình khi ô bước bấm được. */
  ariaLabel: string;
  /** `true` để viền ô màu cảnh báo (bước còn thiếu cấu hình). */
  warning?: boolean;
}

/** Props của `FlowDiagram`. */
interface FlowDiagramProps {
  /** Các bước theo thứ tự. */
  steps: FlowDiagramStep[];
  /** Chữ trong nút bắt đầu. */
  startLabel: string;
  /** Chữ trong nút kết thúc. */
  endLabel: string;
  /** Nhãn của nhánh điều kiện thoả. */
  passLabel: string;
  /** Tiêu đề in phía trên sơ đồ (dùng khi xuất tệp). */
  title?: ReactNode;
  /** Bấm một ô bước; bỏ trống = ô không bấm được (bản vẽ để xuất tệp). */
  onStepClick?: (stepId: string) => void;
  /** Khoá ô bước đang được chọn — viền đậm hơn. */
  selectedId?: string | null;
  /** `true` = đường nối tự vẽ khi sơ đồ hiện (chỉ bật cho bản trên màn, không bật cho bản xuất tệp). */
  drawEdges?: boolean;
}

const LINE_COLOR = palette.textQuaternary;
/** Thứ tự vẽ lớn nhất — sơ đồ nhiều bước vẫn vẽ xong trong khoảng một giây rưỡi. */
const MAX_DRAW_INDEX = 6;
const FONT = 'Inter, system-ui, sans-serif';

/** Đổi dãy điểm thành thuộc tính `d` của đường SVG. */
function toPath(points: FlowPoint[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

/** Kiểu chung của khối đặt tuyệt đối theo toạ độ xếp chỗ. */
function placedStyle(node: PlacedFlowNode): CSSProperties {
  return { position: 'absolute', left: node.x, top: node.y, width: node.width, height: node.height, boxSizing: 'border-box' };
}

/** Kiểu của ô bước theo trạng thái chọn và cảnh báo. */
function stepBoxStyle(node: PlacedFlowNode, isSelected: boolean, warning: boolean, clickable: boolean): CSSProperties {
  let borderColor: string = palette.border;
  if (warning) borderColor = palette.warning;
  if (isSelected) borderColor = palette.link;
  return {
    ...placedStyle(node),
    border: `${isSelected || warning ? 2 : 1}px solid ${borderColor}`,
    borderRadius: 8,
    background: warning ? palette.warningSoft : palette.bgContainer,
    padding: '8px 12px',
    fontSize: 13,
    lineHeight: 1.4,
    textAlign: 'left',
    overflow: 'hidden',
    color: palette.text,
    font: 'inherit',
    cursor: clickable ? 'pointer' : 'default',
  };
}

/** Sơ đồ dòng chảy dọc; `ref` trỏ tới khối ngoài cùng để chụp. */
export const FlowDiagram = forwardRef<HTMLDivElement, FlowDiagramProps>(function FlowDiagram(
  { steps, startLabel, endLabel, passLabel, title, onStepClick, selectedId, drawEdges = false },
  ref,
) {
  // Khoá mũi tên riêng cho từng sơ đồ — trang có thể vẽ hai bản (bản xem và bản ẩn để xuất tệp); bỏ dấu `:` để dùng được trong url(#…)
  const arrowId = `flow-arrow-${useId().replace(/:/g, '')}`;
  const layout = layoutFlow(steps.map((step) => ({ id: step.id, hasCondition: step.condition !== null })));
  const stepById = new Map(steps.map((step) => [step.id, step]));

  return (
    <div ref={ref} style={{ background: palette.bgContainer, color: palette.text, fontFamily: FONT, width: 'max-content', padding: title ? 16 : 0 }}>
      {title ? <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>{title}</div> : null}
      <div style={{ position: 'relative', width: layout.width, height: layout.height }}>
        <svg
          width={layout.width}
          height={layout.height}
          style={{ position: 'absolute', inset: 0 }}
          className={drawEdges ? 'sflow-draw-play' : undefined}
          aria-hidden="true"
        >
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={LINE_COLOR} />
            </marker>
          </defs>
          {layout.edges.map((edge, index) => {
            const isSkip = edge.label?.kind === 'skip';
            // Đường nét đứt "bỏ qua bước" đã dùng nét đứt riêng nên không vẽ dần được — chỉ hiện dần cùng lượt
            let drawClass: string | undefined;
            if (drawEdges) drawClass = isSkip ? 'sflow-draw-fade' : 'sflow-draw';
            return (
              <path
                key={edge.id}
                d={toPath(edge.points)}
                fill="none"
                stroke={LINE_COLOR}
                strokeWidth={1.5}
                strokeDasharray={isSkip ? '5 4' : undefined}
                pathLength={drawEdges && !isSkip ? 1 : undefined}
                className={drawClass}
                style={drawEdges ? drawIndexStyle(Math.min(index, MAX_DRAW_INDEX)) : undefined}
                markerEnd={`url(#${arrowId})`}
              />
            );
          })}
          {layout.nodes
            .filter((node) => node.kind === 'condition')
            .map((node) => {
              const middleX = node.x + node.width / 2;
              const middleY = node.y + node.height / 2;
              const corners = `${middleX},${node.y} ${node.x + node.width},${middleY} ${middleX},${node.y + node.height} ${node.x},${middleY}`;
              return <polygon key={`diamond-${node.id}`} points={corners} fill={palette.bgSubtle} stroke={palette.borderStrong} strokeWidth={1.5} />;
            })}
        </svg>

        {layout.edges.map((edge) => {
          if (!edge.label) return null;
          const isSkip = edge.label.kind === 'skip';
          const text = isSkip ? stepById.get(edge.label.stepId)?.skipLabel : passLabel;
          const labelStyle: CSSProperties = {
            position: 'absolute',
            left: edge.label.at.x,
            top: edge.label.at.y,
            transform: 'translateY(-50%)',
            maxWidth: isSkip ? FLOW_SIZES.labelWidth : 120,
            fontSize: 12,
            color: palette.textSecondary,
            background: palette.bgContainer,
            paddingInline: 2,
          };
          return (
            <div key={`label-${edge.id}`} style={labelStyle} data-flow-label={edge.label.kind}>
              {text}
            </div>
          );
        })}

        {layout.nodes.map((node) => {
          if (node.kind === 'start' || node.kind === 'end') {
            const pillStyle: CSSProperties = {
              ...placedStyle(node),
              borderRadius: 999,
              background: palette.text,
              color: palette.bgContainer,
              fontWeight: 600,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            };
            return (
              <div key={node.kind} style={pillStyle}>
                {node.kind === 'start' ? startLabel : endLabel}
              </div>
            );
          }
          const step = stepById.get(node.id);
          if (!step) return null;
          if (node.kind === 'condition') {
            // Chữ nằm trong phần giữa hình thoi — chừa lề hai bên để không tràn ra ngoài cạnh chéo
            const textStyle: CSSProperties = {
              ...placedStyle(node),
              padding: `0 ${node.width * 0.2}px`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              fontSize: 12,
              lineHeight: 1.3,
              overflow: 'hidden',
            };
            return (
              <div key={`condition-${node.id}`} style={textStyle} data-testid="flow-condition">
                {step.condition}
              </div>
            );
          }
          const isSelected = selectedId === node.id;
          const style = stepBoxStyle(node, isSelected, step.warning ?? false, onStepClick !== undefined);
          if (!onStepClick) {
            return (
              <div key={`step-${node.id}`} style={style} data-testid="flow-step">
                {step.content}
              </div>
            );
          }
          return (
            <button
              key={`step-${node.id}`}
              type="button"
              style={style}
              data-testid="flow-step"
              aria-label={step.ariaLabel}
              aria-pressed={isSelected}
              onClick={() => onStepClick(node.id)}
            >
              {step.content}
            </button>
          );
        })}
      </div>
    </div>
  );
});
