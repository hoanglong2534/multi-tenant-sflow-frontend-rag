/**
 * Xếp vị trí cho sơ đồ cây vẽ từ trên xuống: mỗi nút cha nằm giữa phía trên các nút con, các nhánh không chồng lên nhau.
 * Chỉ tính toạ độ (đơn vị điểm ảnh), không vẽ — `TreeDiagram` dùng kết quả để vẽ bản xuất của sơ đồ tổ chức.
 * Sơ đồ quy trình xếp chỗ bằng `layoutFlow.ts`.
 */

/** Một nút đầu vào: khoá và các nút con. */
export interface TreeInput {
  /** Khoá duy nhất của nút. */
  id: string;
  /** Các nút con, theo thứ tự trái sang phải. */
  children: TreeInput[];
}

/** Một nút đã xếp chỗ. */
interface PlacedNode {
  /** Khoá nút. */
  id: string;
  /** Khoá nút cha; `null` với nút gốc. */
  parentId: string | null;
  /** Toạ độ góc trái trên, điểm ảnh. */
  x: number;
  /** Toạ độ góc trái trên, điểm ảnh. */
  y: number;
}

/** Kết quả xếp chỗ: các nút và kích thước toàn sơ đồ. */
interface TreeLayout {
  /** Mọi nút đã có toạ độ. */
  nodes: PlacedNode[];
  /** Bề rộng sơ đồ, điểm ảnh. */
  width: number;
  /** Chiều cao sơ đồ, điểm ảnh. */
  height: number;
}

/** Kích thước ô và khoảng cách giữa các ô, điểm ảnh. */
export interface TreeSpacing {
  /** Bề rộng một ô. */
  nodeWidth: number;
  /** Chiều cao một ô. */
  nodeHeight: number;
  /** Khoảng cách ngang giữa hai ô cạnh nhau. */
  gapX: number;
  /** Khoảng cách dọc giữa hai tầng. */
  gapY: number;
}

/** Bề rộng cả nhánh của một nút: đủ chỗ cho mọi nút con xếp cạnh nhau, ít nhất bằng một ô. */
function branchWidth(node: TreeInput, spacing: TreeSpacing, cache: Map<string, number>): number {
  const cached = cache.get(node.id);
  if (cached !== undefined) return cached;
  const childrenWidth = node.children.reduce((total, child, index) => {
    const gap = index === 0 ? 0 : spacing.gapX;
    return total + gap + branchWidth(child, spacing, cache);
  }, 0);
  const width = Math.max(spacing.nodeWidth, childrenWidth);
  cache.set(node.id, width);
  return width;
}

/**
 * Xếp chỗ cho cả rừng cây (nhiều nút gốc đặt cạnh nhau).
 * @returns toạ độ từng nút và kích thước sơ đồ.
 */
export function layoutTree(roots: TreeInput[], spacing: TreeSpacing): TreeLayout {
  const widths = new Map<string, number>();
  const nodes: PlacedNode[] = [];
  let maxDepth = 0;

  /** Đặt một nhánh vào khoảng ngang [left, left + bề rộng nhánh) ở tầng `depth`. */
  const place = (node: TreeInput, parentId: string | null, left: number, depth: number) => {
    const width = branchWidth(node, spacing, widths);
    maxDepth = Math.max(maxDepth, depth);
    nodes.push({
      id: node.id,
      parentId,
      x: left + (width - spacing.nodeWidth) / 2,
      y: depth * (spacing.nodeHeight + spacing.gapY),
    });
    const childrenWidth = node.children.reduce((total, child, index) => total + (index === 0 ? 0 : spacing.gapX) + branchWidth(child, spacing, widths), 0);
    // Các nút con canh giữa dưới nút cha khi nhánh con hẹp hơn ô cha
    let childLeft = left + (width - childrenWidth) / 2;
    for (const child of node.children) {
      place(child, node.id, childLeft, depth + 1);
      childLeft += branchWidth(child, spacing, widths) + spacing.gapX;
    }
  };

  let left = 0;
  for (const root of roots) {
    place(root, null, left, 0);
    left += branchWidth(root, spacing, widths) + spacing.gapX;
  }
  const width = Math.max(0, left - spacing.gapX);
  const height = roots.length === 0 ? 0 : (maxDepth + 1) * spacing.nodeHeight + maxDepth * spacing.gapY;
  return { nodes, width, height };
}
