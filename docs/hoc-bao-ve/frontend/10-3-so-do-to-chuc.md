# Chương 10.3 — Sơ đồ tổ chức động (tối đa 5 cấp)

> Ước thời gian học: 1 giờ · Mức cần nắm: **trung bình – cao**

## ⚡ Đọc nhanh

- Cây tổ chức **tối đa 5 cấp** (tính cả cấp gốc mang tên doanh nghiệp); giao diện kiểm để báo sớm, máy chủ kiểm thật.
- Màn hình có **hai cách xem**: **cây** (`Tree` của antd, kéo thả đổi đơn vị cha, tìm tự mở tới nút khớp) và **bảng** (lọc theo cấp, lọc đơn vị chưa có trưởng).
- Bản **xuất PNG / PDF** vẽ cây từ trên xuống bằng thuật toán `layoutTree` tự viết: **hai lượt đệ quy, O(n)**, nút cha canh giữa các con, nhánh không chồng nhau.
- Xuất PDF bằng **html2canvas + jsPDF nạp lười**, chia nhiều trang A4, giữ đúng dấu tiếng Việt.
- Tách **quyền hạn** (vai trò → nút được bấm) khỏi **vị trí quản lý** (trưởng đơn vị → ai duyệt đơn của ai).

---

## 📘 Kiến thức nền

### Cây và đệ quy

Cây tổ chức: mỗi đơn vị có **một** đơn vị cha (trừ gốc) và nhiều đơn vị con. Duyệt cây tự nhiên nhất bằng **đệ quy**: xử lý một nút = xử lý nút đó + xử lý từng con.

> 💡 **Ví dụ đời thường:** vẽ gia phả. Muốn gọn trên giấy, mỗi ông bà phải đứng **giữa phía trên** đám con cháu, và hai nhánh không được đè lên nhau → phải biết **cả nhánh rộng bao nhiêu** trước khi đặt.

---

## 🔧 Trong SFLOW

### 1. Các màn

| Trang | Việc |
|---|---|
| Cấp tổ chức | Khai tên và thứ tự các **cấp** (tối đa 5), kéo thả đổi thứ tự, xem trước cấu trúc |
| **Sơ đồ tổ chức** | Dựng và xem cây **đơn vị**, gán trưởng / phó đơn vị, xuất PNG / PDF |
| Chức danh | Có **bậc** — dùng cho cách xác định người duyệt theo cấp bậc (chương 10.2) |
| Vai trò | Gán 37 quyền cho vai trò do doanh nghiệp tự tạo |
| Nhân viên | Danh sách, hồ sơ, nhập từ Excel |
| Nhận diện | Logo, màu, tên (chương 09) |

> 💡 **Ví dụ cây 5 cấp** (dữ liệu mẫu Minh Long): *Công ty Minh Long* (cấp 1) → *Khối Văn phòng* (cấp 2) → *Phòng Nhân sự* (cấp 3) → *Tổ Tuyển dụng* (cấp 4) → *Nhóm Tuyển dụng IT* (cấp 5). Thêm đơn vị con dưới *Nhóm Tuyển dụng IT* → bị chặn.

**Hai khái niệm phải tách bạch** (quy tắc kiến trúc): **quyền hạn** (vai trò → quyền) quyết định được bấm nút nào; **vị trí quản lý** (trưởng đơn vị) quyết định ai duyệt đơn của ai. Trang Sơ đồ tổ chức là nơi gán trưởng / phó.

📂 Xem code: [features/organization/pages/](../../../sflow-frontend/src/features/organization/pages)

### 2. Hai cách xem trên màn hình

Cách xem, từ khoá và bộ lọc nằm trên **địa chỉ trang** (tải lại vẫn giữ).

**Cây** — `Tree` của antd, kéo thả đổi đơn vị cha:

```tsx
// src/features/organization/components/DepartmentTreeView.tsx (rút gọn)
const handleDrop: TreeProps<DepartmentDataNode>['onDrop'] = (info) => {
  const targetElement = (info.event.target as HTMLElement).closest('[data-dept-id]');  // phần tử dưới con trỏ
  const targetId = Number(targetElement?.getAttribute('data-dept-id'));
  const target = findById(tree, targetId) ?? info.node.department;
  if (target.id === info.dragNode.department.id) return;
  onMove(info.dragNode.department, target);                                             // thả lên đơn vị nào → làm con đơn vị đó
};

<Tree blockNode showLine treeData={toDataNodes(tree)} titleRender={renderTitle}
      draggable={canEdit ? { icon: false } : false}     // chỉ người có quyền sửa mới kéo được
      onDrop={handleDrop} selectable={false} />
```

| Điểm | Vì sao |
|---|---|
| Đích thả = phần tử **dưới con trỏ** | Một quy tắc dễ đoán, thay cho cách antd tự suy "thả vào khe, lùi lên một bậc" |
| antd tự chặn thả vào nhánh con của chính nó | Không tạo vòng |
| Tiêu đề nút có tên, mã, cấp, số người | Bấm số người → danh sách nhân viên lọc theo đơn vị |

**Bảng** — phân trang, lọc theo cấp, lọc *đơn vị chưa có trưởng* (để quản trị biết đơn vị nào đơn gửi lên sẽ không có người duyệt).

> 🔗 **Phía backend:** `org-service` lưu cây đơn vị (`departments`, cột `parent_id`, `manager_id`), kiểm lại khi đổi cha: **không vượt 5 cấp, không tạo vòng**. Đơn vị đang có nhân viên hoặc đơn đang chạy thì không xoá được. Từng có lỗi backend: xoá đơn vị / chức danh không được dù không còn tham chiếu (BE-78) — đã sửa 28/11. 📂 [DepartmentPositionRoleController.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/org-service/src/main/java/com/doan/sflow/org/api/DepartmentPositionRoleController.java>)

📂 Xem code: [components/DepartmentTreeView.tsx](../../../sflow-frontend/src/features/organization/components/DepartmentTreeView.tsx)

### 3. Bản xuất tệp — thuật toán `layoutTree`

Màn hình dùng cây thụt lề; khi **xuất**, giao diện vẽ cây dạng **từ trên xuống** (như sơ đồ in) bằng `layoutTree` + `TreeDiagram`. Hai lượt đệ quy:

```ts
// src/components/diagram/layoutTree.ts (rút gọn)
/** Lượt 1 — bề rộng cả nhánh: đủ chỗ cho mọi con xếp cạnh nhau, ít nhất bằng một ô. */
function branchWidth(node, spacing, cache): number {
  const cached = cache.get(node.id);
  if (cached !== undefined) return cached;                    // nhớ kết quả: mỗi nút chỉ tính một lần
  const childrenWidth = node.children.reduce((total, child, index) =>
    total + (index === 0 ? 0 : spacing.gapX) + branchWidth(child, spacing, cache), 0);
  const width = Math.max(spacing.nodeWidth, childrenWidth);
  cache.set(node.id, width);
  return width;
}

/** Lượt 2 — đặt từ gốc xuống. */
const place = (node, parentId, left, depth) => {
  const width = branchWidth(node, spacing, widths);
  nodes.push({ id: node.id, parentId,
               x: left + (width - spacing.nodeWidth) / 2,     // nút cha CANH GIỮA nhánh của nó
               y: depth * (spacing.nodeHeight + spacing.gapY) }); // tầng = độ sâu
  let childLeft = left + (width - childrenWidth) / 2;
  for (const child of node.children) {
    place(child, node.id, childLeft, depth + 1);
    childLeft += branchWidth(child, spacing, widths) + spacing.gapX;
  }
};
```

> 💡 **Ví dụ tính tay** (ô rộng 220, khe ngang 24 — giá trị mặc định của bản vẽ): *Khối Văn phòng* có 3 phòng con, mỗi phòng không có con → mỗi nhánh con rộng 220 → nhánh *Khối Văn phòng* rộng 220 + 24 + 220 + 24 + 220 = **708**. Đặt *Khối Văn phòng* ở `left = 0` → `x = 0 + (708 − 220) / 2 = 244` — đứng giữa phía trên ba phòng (đặt ở x = 0, 244, 488).

```mermaid
flowchart TD
    A["layoutTree(roots)"] --> B["Lượt 1 — branchWidth (từ lá lên):<br/>bề rộng nhánh = max(ô, tổng bề rộng các con + khe)"]
    B --> C["Lượt 2 — place (từ gốc xuống):<br/>x = trái + (bề rộng nhánh − ô) / 2 · y = độ sâu × (cao ô + khe)"]
    C --> D["Toạ độ mỗi nút + kích thước sơ đồ"]
    D --> E["TreeDiagram: ô = div HTML · đường gấp khúc cha → con = SVG"]
```

- **O(n)** nhờ bộ nhớ đệm `Map`.
- Nhánh **không bao giờ chồng nhau** vì mỗi nhánh được cấp đúng khoảng ngang `[left, left + bề rộng nhánh)`.
- `TreeDiagram` chỉ dùng màu, kiểu chữ cố định (không phụ thuộc theme) — ảnh xuất in đẹp.

📂 Xem code: [components/diagram/layoutTree.ts](../../../sflow-frontend/src/components/diagram/layoutTree.ts) · [components/diagram/TreeDiagram.tsx](../../../sflow-frontend/src/components/diagram/TreeDiagram.tsx)

### 4. Xuất PDF nhiều trang

```ts
// src/lib/export/pdf.ts — exportElementToPdfPages (rút gọn)
const [canvas, { jsPDF }] = await Promise.all([captureElement(element), import('jspdf')]);   // nạp lười jsPDF
const fitScale = Math.min(pageWidth / sourceWidth, pageHeight / sourceHeight);
const mmPerPx = Math.max(fitScale, MIN_MM_PER_PX);       // không thu nhỏ quá 0,2 mm/px — chữ 14 px in ra ~8 pt
const columns = Math.ceil(canvas.width / sliceWidth);
const rows = Math.ceil(canvas.height / sliceHeight);
for (let row = 0; row < rows; row += 1) {
  for (let column = 0; column < columns; column += 1) {
    if (row > 0 || column > 0) pdf.addPage('a4', orientation);
    // cắt ảnh chụp thành từng ô vừa một trang rồi đặt vào trang
  }
}
return rows * columns;                                    // báo số trang cho người dùng
```

| Điểm | Vì sao |
|---|---|
| Chụp ảnh bằng html2canvas rồi đặt vào PDF | Giữ đúng phông và **dấu tiếng Việt** mà không phải nhúng phông TTF vào jsPDF; đổi lại chữ trong PDF là ảnh |
| Chụp ở tỉ lệ ×2 | Đủ nét khi in |
| Không thu nhỏ quá 0,2 mm / px | Chữ còn đọc được; sơ đồ lớn thì chia **nhiều trang** thay vì thu bé |
| Khối vẽ ẩn đặt **sau** nội dung (`zIndex: -1`) | html2canvas chụp theo khung nhìn — đẩy ra ngoài màn sẽ chụp trắng |
| Nạp lười hai thư viện | Không vào gói tải đầu |

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant B as Nút Xuất sơ đồ
    participant H as Khối ẩn
    participant P as lib/export/pdf.ts
    U->>B: Xuất → PDF
    B->>H: vẽ TreeDiagram (bản tĩnh, màu cố định)
    B->>P: exportElementToPdfPages(element)
    P->>P: tải html2canvas, jsPDF — chỉ lúc này
    P->>P: chụp ×2 → cắt ô → mỗi ô một trang A4 ngang
    P-->>U: tải tệp .pdf · báo "Đã xuất 3 trang"
```

📂 Xem code: [lib/export/pdf.ts](../../../sflow-frontend/src/lib/export/pdf.ts) · [components/diagram/DiagramExportButton.tsx](../../../sflow-frontend/src/components/diagram/DiagramExportButton.tsx)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Đã loại |
|---|---|---|
| `Tree` của antd cho màn hình | Có sẵn thụt lề, mở / đóng, kéo thả, tự chặn thả vào nhánh con — một lý do chọn antd | Tự dựng cây |
| Tự viết `layoutTree` cho bản xuất | Cây là cấu trúc đơn giản; hàm ngắn, có kiểu, không phụ thuộc | dagre (không có kiểu TypeScript, kéo theo lodash) |
| Chụp ảnh rồi đặt vào PDF | Giữ đúng phông và dấu tiếng Việt | Vẽ chữ bằng jsPDF — phải nhúng phông TTF tiếng Việt |
| Nạp lười html2canvas + jsPDF | Không vào gói tải đầu | Import tĩnh |

---

## ❓ Hội đồng có thể hỏi

**1. Giới hạn 5 cấp kiểm ở đâu?**
> Giao diện: hằng `MAX_ORG_LEVELS = 5`, trang cấu hình cấp khoá nút thêm khi đủ. Máy chủ kiểm lại khi lưu và khi đổi đơn vị cha. Giao diện chỉ để báo sớm.

**2. Thuật toán vẽ cây là gì?**
> Hai lượt đệ quy: lượt đầu tính bề rộng mỗi nhánh từ lá lên (có nhớ đệm); lượt sau đặt từ gốc xuống, mỗi nút cha canh giữa nhánh, tầng theo độ sâu. Tuyến tính theo số nút, nhánh không chồng nhau.

**3. Kéo một đơn vị vào chính con của nó thì sao?**
> `Tree` của antd đã chặn; máy chủ kiểm lại để không tạo vòng và không vượt 5 cấp.

**4. Xuất PDF có giữ được tiếng Việt không?**
> Có — chụp thành ảnh với đúng phông đang hiển thị rồi đặt vào trang A4, không cần nhúng phông. Đổi lại chữ trong PDF không bôi chọn được. Sơ đồ lớn được cắt thành nhiều trang.

**5. Màn sơ đồ tổ chức có thu phóng không?**
> Màn hình dùng cây thụt lề và bảng nên không cần thu phóng. Khung thu phóng dùng ở sơ đồ quy trình. Bản cây từ trên xuống chỉ dựng khi xuất.

**6. Đổi trưởng đơn vị thì đơn đang chờ duyệt có chuyển sang người mới không?**
> Bước đã giao cho ai thì giữ người đó (đơn chạy trên bản sao bước đã sinh khi gửi). Đơn gửi **sau** khi đổi mới giao cho trưởng đơn vị mới. Muốn chuyển đơn đang chờ thì quản trị dùng chức năng giao lại / ghi đè ở chi tiết đơn (chương 10.4).

---

## 📂 Nguồn trong code

- Trang, thành phần tổ chức: [features/organization/](../../../sflow-frontend/src/features/organization)
- Thuật toán cây, bản vẽ, nút xuất: [components/diagram/](../../../sflow-frontend/src/components/diagram)
- Xuất tệp: [lib/export/pdf.ts](../../../sflow-frontend/src/lib/export/pdf.ts)
- Mock cây tổ chức: [testing/mocks/orgTree.ts](../../../sflow-frontend/src/testing/mocks/orgTree.ts)
