/**
 * Vẽ sơ đồ cây từ trên xuống bằng HTML và SVG thuần: mỗi nút là một ô chữ, đường nối gấp khúc từ cha xuống con.
 * Dùng để xuất sơ đồ ra ảnh hoặc PDF (chụp bằng html2canvas), nên chỉ dùng kiểu chữ, màu cố định, không phụ thuộc theme tối.
 */
import { forwardRef, type ReactNode } from 'react';

import { palette } from '@/lib/theme/tokens';

import { layoutTree, type TreeInput, type TreeSpacing } from './layoutTree';

/** Kích thước mặc định: ô đủ cho tên đơn vị hai dòng ở cỡ chữ 14 px, đọc được khi in A4. */
const DEFAULT_SPACING: TreeSpacing = { nodeWidth: 220, nodeHeight: 84, gapX: 24, gapY: 48 };
/** Lề quanh sơ đồ, điểm ảnh. */
const PADDING = 24;

/** Một nút đầu vào của sơ đồ: khoá, nội dung ô và các nút con. */
export interface DiagramNode extends TreeInput {
  /** Nội dung hiện trong ô. */
  content: ReactNode;
  /** Màu viền nhấn của ô (ví dụ màu chủ đạo của doanh nghiệp); bỏ trống = xám. */
  accent?: string;
  /** Các nút con. */
  children: DiagramNode[];
}

/** Props của `TreeDiagram`. */
interface TreeDiagramProps {
  /** Các nút gốc. */
  roots: DiagramNode[];
  /** Tiêu đề in phía trên sơ đồ. */
  title?: ReactNode;
}

/** Gom mọi nút của rừng cây vào một bảng tra theo khoá. */
function indexNodes(roots: DiagramNode[]): Map<string, DiagramNode> {
  const byId = new Map<string, DiagramNode>();
  const visit = (node: DiagramNode) => {
    byId.set(node.id, node);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return byId;
}

/** Sơ đồ cây vẽ từ trên xuống; `ref` trỏ tới khối ngoài cùng để chụp. */
export const TreeDiagram = forwardRef<HTMLDivElement, TreeDiagramProps>(function TreeDiagram({ roots, title }, ref) {
  const spacing = DEFAULT_SPACING;
  const layout = layoutTree(roots, spacing);
  const byId = indexNodes(roots);
  const placedById = new Map(layout.nodes.map((node) => [node.id, node]));
  const halfGap = spacing.gapY / 2;

  return (
    <div
      ref={ref}
      style={{ background: palette.bgContainer, color: palette.text, padding: PADDING, fontFamily: 'Inter, system-ui, sans-serif', width: 'max-content' }}
    >
      {title ? <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 16 }}>{title}</div> : null}
      <div style={{ position: 'relative', width: layout.width, height: layout.height }}>
        <svg width={layout.width} height={layout.height} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
          {layout.nodes.map((node) => {
            const parent = node.parentId ? placedById.get(node.parentId) : undefined;
            if (!parent) return null;
            const fromX = parent.x + spacing.nodeWidth / 2;
            const fromY = parent.y + spacing.nodeHeight;
            const toX = node.x + spacing.nodeWidth / 2;
            const toY = node.y;
            const path = `M ${fromX} ${fromY} V ${fromY + halfGap} H ${toX} V ${toY}`;
            return <path key={node.id} d={path} fill="none" stroke={palette.textQuaternary} strokeWidth={1.5} />;
          })}
        </svg>
        {layout.nodes.map((node) => {
          const source = byId.get(node.id);
          return (
            <div
              key={node.id}
              style={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: spacing.nodeWidth,
                height: spacing.nodeHeight,
                boxSizing: 'border-box',
                border: `1px solid ${palette.border}`,
                borderTop: `4px solid ${source?.accent ?? palette.textQuaternary}`,
                borderRadius: 8,
                background: palette.bgContainer,
                padding: '6px 10px',
                fontSize: 14,
                lineHeight: 1.35,
                overflow: 'hidden',
              }}
            >
              {source?.content}
            </div>
          );
        })}
      </div>
    </div>
  );
});
