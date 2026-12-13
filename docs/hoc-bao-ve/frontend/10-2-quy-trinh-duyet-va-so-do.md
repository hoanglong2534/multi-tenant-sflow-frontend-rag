# Chương 10.2 — Thiết kế quy trình duyệt và sơ đồ tự vẽ bằng SVG

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **cao** — hội đồng hay hỏi "rẽ nhánh làm sao", "vì sao không dùng thư viện sơ đồ"

## ⚡ Đọc nhanh

- Quy trình **tối đa 7 bước, chạy nối tiếp**; "rẽ nhánh" = gắn **điều kiện áp dụng** cho bước — không thoả thì bước bị **bỏ qua**. Không có nhánh song song.
- **Hai chiều phân công**: *cách xác định nhóm ứng viên* (5 giá trị) × *luật chọn* (4 giá trị); luật chọn chỉ chạy khi nhóm có > 1 người.
- Thứ tự **4 giai đoạn**: giải nhóm → **thay** người đang uỷ quyền đi vắng → **loại** người bị khoá / người gửi / người đã xử lý → áp luật chọn.
- Điều kiện lưu **có cấu trúc** `trường · toán tử · giá trị`, có khối **Thử điều kiện** — không có ô nhập biểu thức tự do.
- **Sơ đồ tự sinh, chỉ xem**, vẽ bằng **HTML + SVG** từ hàm thuần `layoutFlow`; đã thử React Flow rồi gỡ.

---

## 📘 Kiến thức nền

### Quy trình duyệt

Một chuỗi bước mà đơn phải đi qua; mỗi bước có người xử lý (duyệt hoặc thực hiện). Trong SFLOW: bước **nối tiếp theo thứ tự**; muốn "rẽ nhánh" thì gắn **điều kiện** — không thoả thì bước **bị bỏ qua**.

> 💡 **Ví dụ đời thường:** đơn mua sắm. Bước 1 Trưởng phòng duyệt · Bước 2 *chỉ khi số tiền > 50 triệu* Giám đốc duyệt · Bước 3 Kế toán thực hiện. Đơn 10 triệu đi 1 → 3; đơn 80 triệu đi 1 → 2 → 3.

### SVG

Scalable Vector Graphics — mô tả hình bằng toạ độ (`<path d="M 10 10 L 100 10"/>`, `<polygon>`), sắc nét ở mọi mức phóng, React dựng được như thẻ HTML.

---

## 🔧 Trong SFLOW

### 1. Các màn

```mermaid
flowchart LR
    L["Danh sách quy trình"] --> S["Danh sách bước<br/>(≤ 7, kéo thả sắp thứ tự)"]
    S --> D["Chi tiết bước<br/>người xử lý · luật chọn · dự phòng · thời hạn"]
    D --> C["Điều kiện áp dụng<br/>trường · toán tử · giá trị + Thử"]
    S --> G["Sơ đồ tự sinh (chỉ xem)"]
    S --> P["Xuất bản (kiểm điều kiện)"]
```

- Quy trình **định nghĩa độc lập** với mẫu đơn, dùng lại được cho nhiều mẫu đơn.
- Quy trình **không có phiên bản** — khi gửi đơn, máy chủ **sinh sẵn bản sao các bước** cho đơn đó, nên sửa quy trình không ảnh hưởng đơn đang chạy.
- Danh sách bước kéo thả bằng dnd-kit như trình dựng mẫu đơn; dải cảnh báo liệt kê mục còn thiếu để xuất bản.

📂 Xem code: [features/workflow/pages/](../../../sflow-frontend/src/features/workflow/pages)

### 2. Chi tiết bước — hai chiều phân công

Loại bước: **duyệt** (`APPROVAL`) hoặc **thực hiện** (`TASK`).

**Chiều 1 — cách xác định nhóm ứng viên:**

| Giá trị | Nghĩa | Ví dụ |
|---|---|---|
| `DEPARTMENT_MANAGER` | Trưởng đơn vị của người gửi (theo cây tổ chức) | Trưởng phòng của nhân viên gửi đơn |
| `RANK_THRESHOLD` | Theo cấp bậc chức danh | Mọi người có chức danh từ Phó giám đốc trở lên |
| `SPECIFIC_USER` | Một người cụ thể | Kế toán trưởng Nguyễn Văn An |
| `SPECIFIC_ROLE` | Theo vai trò | Mọi người giữ vai trò *Kế toán* |
| `DEPARTMENT_POOL` | Mọi người trong một bộ phận | Cả Phòng Hành chính |

**Chiều 2 — luật chọn** (chỉ chạy khi chiều 1 ra **nhiều hơn một** người):

| Giá trị | Nghĩa |
|---|---|
| `ROUND_ROBIN` | Chia đều lần lượt |
| `LOAD_BALANCING` | Giao người đang ít việc nhất |
| `QUEUE` | Hàng đợi chung — ai rảnh tự **nhận việc** |
| `MANUAL` | Giao tay — người có quyền chọn người |

> 💡 **Ví dụ:** bước "Kế toán xử lý", nhóm = vai trò *Kế toán* (3 người), luật = chia đều → đơn 1 cho An, đơn 2 cho Bình, đơn 3 cho Chi, đơn 4 lại cho An. Nếu vai trò *Kế toán* chỉ có 1 người → giao luôn, luật chọn không được gọi.

**Khối Xem trước nhóm ứng viên:** cho người cấu hình thấy **ngay** cấu hình đang soạn sẽ giải ra ai — một người, nhiều người (cần luật chọn) hay không ai (đơn chuyển cho người dự phòng) — thay vì phải gửi thử một đơn.

**Thứ tự 4 giai đoạn:**

```mermaid
flowchart LR
    A["① Giải nhóm<br/>theo cách xác định"] --> B["② THAY người đang uỷ quyền đi vắng"]
    B --> C["③ LOẠI người bị khoá, chính người gửi,<br/>người đã xử lý đơn này"]
    C --> D{"Còn bao nhiêu?"}
    D -->|"1"| ONE["Giao người đó"]
    D -->|"> 1"| R["④ Áp luật chọn"]
    D -->|"0"| F["Người dự phòng của bước<br/>→ không có thì quản trị doanh nghiệp + cảnh báo"]
```

**Vì sao thay trước loại?** Loại trước thì bước chỉ có một người đang đi vắng sẽ ra nhóm rỗng → uỷ quyền **không bao giờ có hiệu lực**.

> 💡 **Ví dụ:** Trưởng phòng Bình nghỉ phép, uỷ quyền cho Phó phòng Cường. Đơn của nhân viên cần Trưởng phòng duyệt → ① nhóm = [Bình] → ② Bình đang uỷ quyền → thay bằng [Cường] → ③ Cường không bị khoá, không phải người gửi → ④ còn 1 → giao Cường.

Xem trước và gửi đơn thật **gọi chung một hàm** giải nhóm (trong bộ mock mô phỏng), nên kết quả xem trước không lệch.

📂 Xem code: [components/CandidatePreviewCard.tsx](../../../sflow-frontend/src/features/workflow/components/CandidatePreviewCard.tsx) · [testing/mocks/engine/assignment.ts](../../../sflow-frontend/src/testing/mocks/engine/assignment.ts)

### 3. Điều kiện áp dụng bước

Khai các vế **"trường · toán tử · giá trị"** quyết định bước được thực hiện hay bị bỏ qua — cách duy nhất để rẽ nhánh. Trường chỉ chọn trong các trường **có ở mọi mẫu đơn đang dùng quy trình**; toán tử và ô giá trị đổi theo kiểu trường.

- Toán tử: bằng · khác · lớn hơn · ≥ · nhỏ hơn · ≤ · chứa · thuộc danh sách.
- **Thử điều kiện:** nhập giá trị mẫu → máy chủ chạy **đúng hàm đánh giá dùng khi gửi đơn thật**, hiện thoả / không kèm giải thích từng vế. Các vế gộp trái → phải bằng VÀ / HOẶC.

> 💡 **Ví dụ điều kiện lưu trong CSDL:**
> ```json
> [{"fieldKey": "so_tien", "operator": "GT", "value": "50000000", "logicOperator": null},
>  {"fieldKey": "loai_chi", "operator": "IN", "value": "THIET_BI,XAY_DUNG", "logicOperator": "AND"}]
> ```
> (`logicOperator` là cách nối với vế **liền trước**; vế đầu luôn `null`.)
>
> Thử với `so_tien = 80.000.000`, `loai_chi = THIET_BI` → *"Thoả: vế 1 đúng (80.000.000 > 50.000.000), vế 2 đúng"* → bước được áp dụng.

**Vì sao có cấu trúc, không phải chuỗi biểu thức:** không phải viết bộ phân tích cú pháp, không có lỗi cú pháp, không có nguy cơ chèn mã; ô nhập đổi theo kiểu trường được.

📂 Xem code: [components/ConditionTester.tsx](../../../sflow-frontend/src/features/workflow/components/ConditionTester.tsx) · [testing/mocks/engine/conditionEvaluator.ts](../../../sflow-frontend/src/testing/mocks/engine/conditionEvaluator.ts)

### 4. Sơ đồ tự sinh — thuật toán `layoutFlow`

`layoutFlow` là **hàm thuần**: nhận dãy bước `{ id, hasCondition }`, trả toạ độ điểm ảnh của mọi khối và đường nối.

```ts
// src/components/diagram/layoutFlow.ts (rút gọn)
const centerX = size.padding + size.boxWidth / 2;                  // MỘT cột dọc giữa
const bypassX = centerX + size.boxWidth / 2 + size.bypassOffset;   // làn bên phải cho đường "bỏ qua"
let y = size.padding;
nodes.push({ kind: 'start', … });
for (const step of steps) {
  y += size.gap;
  if (step.hasCondition) {
    nodes.push({ kind: 'condition', id: step.id, … });              // hình thoi điều kiện phía trên ô bước
    edges.push({ id: `pass-${step.id}`, …, label: { kind: 'pass' } });   // thoả: đi thẳng xuống ô bước
    nodes.push({ kind: 'step', id: step.id, … });
    edges.push({ id: `skip-${step.id}`,                             // không thoả: vòng sang phải rồi NHẬP LẠI ngay dưới ô
                 points: [/* rìa thoi */, { x: bypassX, … }, { x: bypassX, y: mergeY }, { x: centerX, y: mergeY }],
                 label: { kind: 'skip' } });
  } else {
    nodes.push({ kind: 'step', id: step.id, … });                   // bước luôn áp dụng: chỉ một ô
  }
}
nodes.push({ kind: 'end', … });
```

| Điểm | Ý nghĩa |
|---|---|
| Một cột dọc | Sơ đồ luôn là chuỗi nối tiếp → không cần thuật toán xếp đồ thị tổng quát |
| Cộng dồn `y` | Độ phức tạp **O(n)** với n ≤ 7 |
| Làn bên phải | Đường "bỏ qua" không đè lên các ô |
| Nét đứt cho đường bỏ qua | Người xem hiểu là *bỏ qua bước*, không phải nhánh song song |

```mermaid
flowchart TD
    S([Bắt đầu]) --> B1["Bước 1 — Trưởng phòng duyệt ★"]
    B1 --> C2{"Số tiền > 50 triệu?"}
    C2 -->|"thoả"| B2["Bước 2 — Giám đốc duyệt"]
    C2 -.->|"không thoả → bỏ qua"| M(( ))
    B2 --> M
    M --> B3["Bước 3 — Kế toán thực hiện ★"]
    B3 --> E([Kết thúc])
```

*(Minh hoạ bằng Mermaid; ứng dụng vẽ bằng HTML + SVG. ★ = bước luôn áp dụng — quy trình phải có ít nhất một bước như vậy.)*

📂 Xem code: [components/diagram/layoutFlow.ts](../../../sflow-frontend/src/components/diagram/layoutFlow.ts)

### 5. Vẽ — `FlowDiagram`

- Một `<svg>` đặt tuyệt đối vẽ **đường nối** (`<path>` có mũi tên `<marker>`) và **hình thoi** (`<polygon>`).
- Ô bước, nút bắt đầu / kết thúc là **`<div>` HTML** đặt theo toạ độ — chữ tiếng Việt xuống dòng tự nhiên, bấm được để xem cấu hình bước.
- `useId()` sinh khoá mũi tên riêng vì trang có thể vẽ hai bản (bản xem và bản ẩn để xuất).
- Hiệu ứng **vẽ nét**: đường nối tự vẽ dần từ trên xuống; bản xuất tệp không bật để ảnh không chụp giữa chừng (chương 13).
- Chỉ dùng màu cố định của nền tảng — ảnh xuất luôn in đẹp.

**Thu phóng, kéo, xuất tệp** (dùng chung với sơ đồ tổ chức):
- Thanh công cụ thu nhỏ / thanh trượt 50–200 % / phóng to / vừa khung; kéo bằng chuột; bàn phím `+` `-` `0` và mũi tên; mở lần đầu vừa khung nhưng **không nhỏ hơn 80 %** để chữ còn đọc được.
- Xuất **PNG** hoặc **PDF A4**: sơ đồ vẽ ở một khối ẩn sau nội dung trang, chụp bằng html2canvas, đặt vào jsPDF; sơ đồ lớn chia nhiều trang. Hai thư viện **nạp lười** khi bấm xuất.

📂 Xem code: [components/diagram/](../../../sflow-frontend/src/components/diagram) · [lib/export/pdf.ts](../../../sflow-frontend/src/lib/export/pdf.ts)

> 🔗 **Phía backend:** `workflow-service` lưu định nghĩa quy trình (`workflow_steps`, `workflow_step_conditions` — điều kiện có cấu trúc), giải nhóm ứng viên cho khối xem trước, đánh giá điều kiện cho khối thử. Khi gửi đơn, `ticket-service` sinh bản sao các bước (`ticket_steps`) và chạy 4 giai đoạn phân công; luật chia đều **khoá dòng bước** (`SELECT … FOR UPDATE`) khi cập nhật người được giao gần nhất để hai đơn đồng thời không cùng rơi vào một người. Từng có lỗi backend: từ giao diện không dựng được mẫu đơn + quy trình (BE-73), bước sau giao nhầm cho người gửi (BE-74), bước đầu hàng đợi giao thẳng quản trị (BE-113) — đã sửa. 📂 [workflow-service/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/workflow-service>)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Đã loại |
|---|---|---|
| Bước nối tiếp + điều kiện bỏ qua | Đủ cho đơn từ nội bộ; thuật toán sinh bước đơn giản; trần 7 bước | Nhánh song song, bảng cạnh — **đã loại khỏi phạm vi** |
| Điều kiện có cấu trúc | Không parser, không lỗi cú pháp, ô nhập theo kiểu | Ô nhập biểu thức tự do |
| Sơ đồ **tự sinh, chỉ xem** | Cấu hình ở các trang biểu mẫu; sơ đồ để nhìn tổng thể | Trình vẽ canvas kéo-thả — đã loại |
| **Tự vẽ HTML + SVG** | Sơ đồ luôn một cột → hàm xếp chỗ ngắn; một bản vẽ cho màn hình và tệp xuất | **React Flow + dagre** — đã thử rồi gỡ: thế mạnh là kéo nút để sửa (đã loại), xuất ảnh phải vẽ thêm bản tĩnh, dagre không có kiểu TypeScript và kéo theo lodash; trang nặng thêm ~50 kB gzip |
| Xem trước dùng chung hàm với lúc gửi đơn | Kết quả xem trước không lệch thật | Hàm riêng cho xem trước |

---

## ❓ Hội đồng có thể hỏi

**1. Quy trình rẽ nhánh được không?**
> Có, bằng điều kiện áp dụng bước: không thoả thì bước bị bỏ qua. Không có nhánh song song — quyết định thu gọn phạm vi. Sơ đồ vẽ đường "không thoả" nét đứt vòng qua bước rồi nhập lại ngay sau.

**2. Vì sao không dùng React Flow cho sơ đồ?**
> Đã thử rồi gỡ. Thế mạnh của nó là kéo nút để sửa — đã loại khỏi phạm vi; xuất ảnh phải vẽ thêm bản tĩnh; dagre không có kiểu TypeScript, kéo theo lodash. Sơ đồ SFLOW luôn một cột nên `layoutFlow` vài chục dòng là đủ, và cùng một bản vẽ dùng cho màn hình lẫn PNG / PDF.

**3. Thuật toán vẽ sơ đồ hoạt động thế nào?**
> Duyệt các bước từ trên xuống, cộng dồn `y`. Bước có điều kiện thêm một hình thoi phía trên và một đường vòng ở làn bên phải nhập lại dưới ô bước. Kết quả là toạ độ điểm ảnh; đường vẽ bằng `<path>` SVG, ô bằng `<div>`.

**4. Cấu hình xong, làm sao biết đơn tới tay ai mà không phải gửi thử?**
> Khối "Xem trước nhóm ứng viên" gọi đúng hàm giải nhóm dùng khi gửi đơn, kết luận ra một người, nhiều người hay không ai. Khối "Thử điều kiện" chạy đúng hàm đánh giá.

**5. Uỷ quyền và loại trừ chạy theo thứ tự nào? Vì sao?**
> Giải nhóm → thay người đi vắng → loại người bị khoá, người gửi, người đã xử lý → áp luật chọn. Thay trước loại vì nếu loại trước, bước chỉ có một người đang đi vắng sẽ ra nhóm rỗng.

**6. Hai đơn gửi cùng lúc với luật chia đều có rơi vào cùng một người không?**
> Không — máy chủ khoá dòng bước khi cập nhật "người được giao gần nhất", nên hai giao dịch đồng thời phải chờ nhau và lần lượt lấy người kế tiếp.

---

## 📂 Nguồn trong code

- Trang, thành phần cấu hình: [features/workflow/](../../../sflow-frontend/src/features/workflow)
- Sơ đồ, thu phóng, xuất: [components/diagram/](../../../sflow-frontend/src/components/diagram) · [lib/export/](../../../sflow-frontend/src/lib/export)
- Kiểu liệt kê: [types/enums.ts](../../../sflow-frontend/src/types/enums.ts)
- Mock phân công, điều kiện: [testing/mocks/engine/](../../../sflow-frontend/src/testing/mocks/engine)
