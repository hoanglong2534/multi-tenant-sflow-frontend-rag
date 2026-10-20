/**
 * Hàm thuần xếp chỗ cho sơ đồ dòng chảy dọc một cột: nút "bắt đầu", các ô bước nối tiếp, nút "kết thúc". Bước có điều
 * kiện được vẽ thêm một hình thoi phía trên ô: nhánh "thoả" đi thẳng xuống ô, nhánh "không thoả" vòng sang phải rồi nhập
 * lại ngay dưới ô — tức bước bị bỏ qua, không phải nhánh song song. Kết quả là toạ độ điểm ảnh, gốc ở góc trên trái.
 */

/** Kích thước các khối, điểm ảnh — đủ cho tên bước hai dòng và câu tóm tắt ở cỡ chữ 13–14 px, đọc được khi in A4. */
export const FLOW_SIZES = {
  boxWidth: 300,
  boxHeight: 108,
  diamondWidth: 260,
  diamondHeight: 92,
  pillWidth: 160,
  pillHeight: 40,
  /** Khoảng cách dọc giữa hai khối liền nhau. */
  gap: 40,
  /** Khoảng từ mép phải ô bước tới đường vòng "không thoả". */
  bypassOffset: 48,
  /** Bề rộng chừa cho nhãn của đường vòng. */
  labelWidth: 210,
  padding: 24,
} as const;

/** Một điểm trên sơ đồ. */
export interface FlowPoint {
  /** Toạ độ ngang, điểm ảnh tính từ mép trái sơ đồ. */
  x: number;
  /** Toạ độ dọc, điểm ảnh tính từ mép trên sơ đồ. */
  y: number;
}

/** Một khối đã xếp chỗ. */
export interface PlacedFlowNode {
  /** Loại khối. */
  kind: 'start' | 'end' | 'step' | 'condition';
  /** Khoá: khoá bước với ô bước và hình thoi của bước đó; `start`, `end` với hai nút đầu cuối. */
  id: string;
  /** Mép trái. */
  x: number;
  /** Mép trên. */
  y: number;
  /** Bề rộng. */
  width: number;
  /** Bề cao. */
  height: number;
}

/** Một đường nối đã xếp chỗ, vẽ bằng các đoạn thẳng qua `points`, có mũi tên ở điểm cuối. */
export interface PlacedFlowEdge {
  /** Khoá đường nối. */
  id: string;
  /** Các điểm gấp khúc, từ đầu tới cuối. */
  points: FlowPoint[];
  /** Nhãn: `pass` = nhánh thoả, `skip` = nhánh không thoả của bước có khoá `stepId`; bỏ trống = không nhãn. */
  label?: { kind: 'pass' | 'skip'; stepId: string; at: FlowPoint };
}

/** Kết quả xếp chỗ. */
export interface FlowLayout {
  /** Bề rộng cả sơ đồ. */
  width: number;
  /** Bề cao cả sơ đồ. */
  height: number;
  /** Các khối. */
  nodes: PlacedFlowNode[];
  /** Các đường nối. */
  edges: PlacedFlowEdge[];
}

/** Một bước đầu vào: khoá và có điều kiện hay không. */
export interface FlowStepInput {
  /** Khoá bước. */
  id: string;
  /** `true` khi bước có điều kiện áp dụng — vẽ thêm hình thoi và đường vòng. */
  hasCondition: boolean;
}

/** Xếp chỗ cả sơ đồ cho dãy bước theo thứ tự. */
export function layoutFlow(steps: FlowStepInput[]): FlowLayout {
  const size = FLOW_SIZES;
  const hasAnyCondition = steps.some((step) => step.hasCondition);
  const centerX = size.padding + size.boxWidth / 2;
  const bypassX = centerX + size.boxWidth / 2 + size.bypassOffset;
  const nodes: PlacedFlowNode[] = [];
  const edges: PlacedFlowEdge[] = [];

  let y = size.padding;
  nodes.push({ kind: 'start', id: 'start', x: centerX - size.pillWidth / 2, y, width: size.pillWidth, height: size.pillHeight });
  y += size.pillHeight;
  let previousBottom: FlowPoint = { x: centerX, y };

  for (const step of steps) {
    y += size.gap;
    if (step.hasCondition) {
      const diamondTop = y;
      const diamondMiddle = diamondTop + size.diamondHeight / 2;
      nodes.push({ kind: 'condition', id: step.id, x: centerX - size.diamondWidth / 2, y: diamondTop, width: size.diamondWidth, height: size.diamondHeight });
      edges.push({ id: `to-condition-${step.id}`, points: [previousBottom, { x: centerX, y: diamondTop }] });
      y += size.diamondHeight + size.gap;
      const passLabelAt = { x: centerX + 8, y: y - size.gap / 2 };
      edges.push({
        id: `pass-${step.id}`,
        points: [{ x: centerX, y: diamondTop + size.diamondHeight }, { x: centerX, y }],
        label: { kind: 'pass', stepId: step.id, at: passLabelAt },
      });
      nodes.push({ kind: 'step', id: step.id, x: centerX - size.boxWidth / 2, y, width: size.boxWidth, height: size.boxHeight });
      y += size.boxHeight;
      // Nhánh không thoả nhập lại giữa ô bước và khối kế tiếp
      const mergeY = y + size.gap / 2;
      edges.push({
        id: `skip-${step.id}`,
        points: [
          { x: centerX + size.diamondWidth / 2, y: diamondMiddle },
          { x: bypassX, y: diamondMiddle },
          { x: bypassX, y: mergeY },
          { x: centerX, y: mergeY },
        ],
        label: { kind: 'skip', stepId: step.id, at: { x: bypassX + 8, y: (diamondMiddle + mergeY) / 2 } },
      });
    } else {
      edges.push({ id: `to-step-${step.id}`, points: [previousBottom, { x: centerX, y }] });
      nodes.push({ kind: 'step', id: step.id, x: centerX - size.boxWidth / 2, y, width: size.boxWidth, height: size.boxHeight });
      y += size.boxHeight;
    }
    previousBottom = { x: centerX, y };
  }

  y += size.gap;
  edges.push({ id: 'to-end', points: [previousBottom, { x: centerX, y }] });
  nodes.push({ kind: 'end', id: 'end', x: centerX - size.pillWidth / 2, y, width: size.pillWidth, height: size.pillHeight });
  y += size.pillHeight + size.padding;

  const width = hasAnyCondition ? bypassX + 8 + size.labelWidth + size.padding : size.padding * 2 + size.boxWidth;
  return { width, height: y, nodes, edges };
}
