# Chương 10.1 — Trình dựng mẫu đơn kéo thả và biểu mẫu động

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **cao** — phần "tuỳ biến theo doanh nghiệp" dễ demo nhất

## ⚡ Đọc nhanh

- Quản trị doanh nghiệp **tự thiết kế mẫu đơn**: kéo thả 7 kiểu trường, khai ràng buộc và câu lỗi tuỳ biến — không cần lập trình viên.
- Kéo thả bằng **dnd-kit**, dùng được cả **chuột và bàn phím**; bấm vào kiểu trường cũng thêm được.
- **`DynamicForm`** dựng biểu mẫu **từ cấu hình** — một thành phần dùng cho cả *xem trước mẫu đơn* lẫn *soạn đơn* → nhân viên thấy đúng cái quản trị đã xem trước.
- **Một bộ luật kiểm thuần** (`fieldRules.ts`) dùng chung cho giao diện và máy chủ giả.
- **Mẫu đơn có phiên bản**: sửa mẫu đang dùng tạo bản mới, đơn cũ mở lại vẫn đúng cấu trúc cũ; xuất bản phải qua **5 điều kiện**.

---

## 📘 Kiến thức nền

### Biểu mẫu dựng từ cấu hình (schema-driven form)

Thay vì lập trình viên viết cứng từng ô, quản trị tự khai danh sách trường (mã, nhãn, kiểu, ràng buộc); giao diện đọc danh sách đó và tự sinh biểu mẫu.

> 💡 **Ví dụ đời thường:** tờ khai in sẵn có các ô trống. Bộ phận hành chính tự thiết kế tờ khai (mẫu đơn); nhân viên chỉ điền (gửi đơn). Muốn thêm ô thì sửa mẫu, không cần gọi thợ in (lập trình viên).

> 💡 **Ví dụ cấu hình** một trường:
> ```json
> {"fieldKey": "so_ngay_nghi", "fieldLabel": "Số ngày nghỉ", "fieldType": "NUMBER",
>  "helpText": "Tối đa 14 ngày mỗi lần",
>  "validation": {"isRequired": true, "minValue": 0.5, "maxValue": 14,
>                 "errorMessage": "Số ngày nghỉ phải từ 0,5 đến 14"}}
> ```
> → giao diện tự vẽ một ô số bắt buộc, chặn ngoài khoảng 0,5–14 và báo đúng câu quản trị đã soạn.

### Kéo thả trên web

HTML5 Drag and Drop có sẵn nhưng khó dùng với bàn phím và màn chạm. **dnd-kit** là thư viện React xử lý kéo thả bằng *cảm biến* (sensor): chuột / chạm, bàn phím, kèm thông báo cho trình đọc màn hình.

---

## 🔧 Trong SFLOW

### 1. Các màn

| Trang | Việc | Quyền xem |
|---|---|---|
| Danh mục lĩnh vực | Nhóm mẫu đơn (Nhân sự, Hành chính…) | Sửa lĩnh vực |
| Danh sách mẫu đơn | Lọc, tìm, trạng thái | Xem mẫu đơn |
| Thông tin chung | Tên, mã, lĩnh vực, **gán quy trình** | Xem / tạo / sửa mẫu đơn |
| **Trình dựng** | Kéo thả bố cục | Xem hoặc sửa mẫu đơn |
| Xem trước | Biểu mẫu như nhân viên sẽ thấy | Xem mẫu đơn |
| Lịch sử phiên bản | So sánh, khôi phục | Xem mẫu đơn |

```mermaid
stateDiagram-v2
    [*] --> DRAFT: tạo mẫu đơn
    DRAFT --> DRAFT: dựng bố cục, lưu
    DRAFT --> PUBLISHED: Xuất bản — đạt 5 điều kiện
    PUBLISHED --> DRAFT_MỚI: sửa bố cục → máy chủ tạo bản nháp phiên bản +1
    DRAFT_MỚI --> PUBLISHED: xuất bản bản mới — bản cũ thôi dùng
    PUBLISHED --> ARCHIVED: lưu trữ
```

📂 Xem code: [features/form-template/pages/](../../../sflow-frontend/src/features/form-template/pages)

### 2. Bảy kiểu trường

`TEXT` (chữ một dòng) · `TEXTAREA` (nhiều dòng) · `NUMBER` · `DATE` · `SELECT` (chọn một) · `CHECKBOX` (không khai lựa chọn = một ô có/không; ≥ 2 lựa chọn = nhiều ô) · `FILE`.

Mã trường: chữ thường, số, `_`, bắt đầu bằng chữ, 2–50 ký tự (`/^[a-z][a-z0-9_]{1,49}$/`) — vì quy trình dùng mã này làm điều kiện rẽ nhánh (chương 10.2).

### 3. Trình dựng ba cột

```mermaid
flowchart LR
    PAL["Cột kiểu trường<br/>7 kiểu (kéo, hoặc bấm / Enter để thêm cuối)"] -->|"kéo thả"| CAN
    CAN["Cột bố cục<br/>kéo đổi thứ tự · sửa · nhân bản · xoá"] -->|"chọn"| PROP
    PROP["Cột thuộc tính<br/>nhãn, mã, ràng buộc…"] -->|"áp dụng"| CAN
    CAN -->|"Lưu MỘT lần"| SAVE["gửi cả bố cục lên máy chủ"]
```

Mọi thay đổi nằm trên trình duyệt tới khi bấm **Lưu** — lưu một lần cả bố cục.

```tsx
// src/features/form-template/pages/FormBuilderPage.tsx (rút gọn)
const DRAG_DISTANCE = 6;                                      // phải kéo 6 px mới tính là kéo — bấm thường vẫn là bấm
const sensors = useSensors(
  useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE } }),
  useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),   // kéo bằng phím mũi tên
);

const onDragEnd = ({ active, over }: DragEndEvent) => {
  if (!over) return;
  const activeId = String(active.id);
  if (activeId.startsWith(PALETTE_PREFIX)) {                  // kéo từ cột KIỂU TRƯỜNG → thêm trường mới
    const type = activeId.slice(PALETTE_PREFIX.length) as FieldType;
    void addField(type, /* vị trí thả */);
    return;
  }
  const from = fields.findIndex((f) => f.uid === active.id);
  const to = fields.findIndex((f) => f.uid === over.id);
  change(arrayMove(fields, from, to));                        // đổi thứ tự trong bố cục
};
```

| Chi tiết | Vì sao |
|---|---|
| Mỗi trường có `uid` riêng trên trình duyệt | Trường mới chưa lưu (chưa có `id` máy chủ) cũng kéo được |
| Áp dụng thay đổi đang dở trước khi đổi chọn | Cột thuộc tính còn lỗi thì giữ nguyên trường đang chọn, không mất chữ đang gõ |
| Cảnh báo rời trang khi chưa lưu | `useWarnBeforeUnload` + hộp thoại *có thay đổi chưa lưu* |
| Trường bị quy trình dùng làm điều kiện | Khoá mã trường; xoá thì hỏi: vẫn xoá / sửa điều kiện trước / huỷ |
| Kiểm cấu hình, mã trùng | Hàm thuần trong `lib/forms/fieldRules.ts` |
| Người chỉ có quyền xem | Thấy bố cục chỉ đọc |

> 💡 **Ví dụ cảnh báo tham chiếu:** quy trình *Nghỉ phép* có bước *"Giám đốc duyệt — chỉ khi `so_ngay_nghi > 5`"*. Quản trị xoá trường `so_ngay_nghi` → hộp thoại liệt kê *"Bước 3 của quy trình Nghỉ phép dùng trường này làm điều kiện"* với ba lựa chọn.

📂 Xem code: [FormBuilderPage.tsx](../../../sflow-frontend/src/features/form-template/pages/FormBuilderPage.tsx) · [features/form-template/components/](../../../sflow-frontend/src/features/form-template/components)

### 4. Biểu mẫu động — `DynamicForm`

Dùng chung cho **xem trước** (mẫu đơn) và **soạn đơn** (đơn từ) nên nằm ở phần dùng chung `components/form-renderer/`.

```tsx
// src/components/form-renderer/DynamicForm.tsx (rút gọn)
function fieldRule(field: FormFieldDefinition, t: TFunction): Rule {
  return {
    validator: async (_rule, value) => {
      const error = checkFieldValue(field, value ?? null);          // hàm thuần dùng chung với máy chủ giả
      if (error) throw new Error(fieldErrorText(field, error, t));   // câu lỗi quản trị soạn, hoặc câu mặc định
    },
  };
}

<Form.Item name={field.fieldKey} label={field.fieldLabel} extra={field.helpText}
           required={field.validation.isRequired} rules={[fieldRule(field, t)]}>
  <FieldControl field={field} />                                    {/* điều khiển antd theo kiểu trường */}
</Form.Item>
```

| Kiểu | Điều khiển antd |
|---|---|
| `TEXT` / `TEXTAREA` | `Input` / `Input.TextArea` tự giãn |
| `NUMBER` | `InputNumber` |
| `DATE` | `DatePicker` (chặn ngày ngoài khoảng) |
| `SELECT` | `Select` |
| `CHECKBOX` | `Checkbox` / `Checkbox.Group` |
| `FILE` | Xem trước: `Upload` chỉ kiểm đuôi, dung lượng · Soạn đơn: thay bằng ô **tải lên thật** |

- **Mẫu đơn > 15 trường** chia khối 10 trường gập mở; khối gập chỉ ẩn, ô vẫn trong biểu mẫu để giữ giá trị và kiểm lỗi.
- `lib/forms/fieldRules.ts` viết thuần (không React) để giao diện và máy chủ giả cùng dùng — **một nguồn luật** cho hai nơi.

```mermaid
flowchart TD
    CFG["Danh sách trường (từ máy chủ)"] --> DF["DynamicForm"]
    DF -->|"mỗi trường"| FI["Form.Item name = mã trường"]
    FI --> FC["FieldControl theo kiểu"]
    FI --> RULE["checkFieldValue (fieldRules.ts)"]
    DF --> USE1["Xem trước mẫu đơn — nút Gửi khoá"]
    DF --> USE2["Soạn đơn — ô tệp tải lên thật"]
```

📂 Xem code: [components/form-renderer/](../../../sflow-frontend/src/components/form-renderer) · [lib/forms/fieldRules.ts](../../../sflow-frontend/src/lib/forms/fieldRules.ts)

### 5. Phiên bản mẫu đơn

Quy tắc kiến trúc: bảng mẫu đơn **có** phiên bản; đơn trỏ thẳng vào **bản ghi phiên bản** → đơn cũ mở lại vẫn đúng cấu trúc cũ; mỗi mã mẫu đơn tối đa **một** bản đang xuất bản.

> 💡 **Ví dụ:** tháng 10, mẫu *Nghỉ phép* v1 có 5 trường; nhân viên gửi đơn NGHI_PHEP-202610-0003. Tháng 11, quản trị thêm trường *"Người bàn giao"* → v2. Mở lại đơn 0003 vẫn hiện đúng 5 trường của v1; đơn mới gửi từ tháng 11 có 6 trường.

Giao diện thể hiện:
- **Lịch sử phiên bản**: mọi phiên bản cùng mã, số đơn neo vào từng bản; **so sánh hai bản** (thêm, xoá, sửa từng thuộc tính *trước → sau*); **khôi phục** cấu trúc bản cũ thành bản nháp mới. *Không có chức năng xoá phiên bản.*
- **Xem trước**: chọn phiên bản cùng mã để xem lại cấu trúc cũ; có khung hẹp như điện thoại.

📂 Xem code: [utils/formDiff.ts](../../../sflow-frontend/src/features/form-template/utils/formDiff.ts) · [testing/mocks/engine/formVersions.ts](../../../sflow-frontend/src/testing/mocks/engine/formVersions.ts)

### 6. Xuất bản — năm điều kiện

Hộp xuất bản hỏi máy chủ năm điều kiện rồi hiện kết quả:
1. có ít nhất một trường;
2. đã gán quy trình;
3. quy trình đang dùng (không lưu trữ);
4. điều kiện của quy trình tìm được trường tương ứng;
5. còn hạn mức số mẫu đơn của gói.

Đạt hết → hỏi xác nhận kèm tóm tắt; thiếu → liệt kê từng điều kiện kèm liên kết đi sửa. Máy chủ vẫn kiểm lại khi bấm Xuất bản.

> 🔗 **Phía backend:** `form-service` lưu mẫu đơn và trường; **ràng buộc "một bản đang xuất bản mỗi mã"** ép ngay trong CSDL bằng chỉ mục UNIQUE trên cột sinh `published_form_code`. Kiểm điều kiện 4 cần hỏi `workflow-service`. Từng có lỗi backend: mẫu đơn mới không xuất bản được (BE-98), mẫu đơn xuất bản lại biến khỏi danh mục (BE-109) — đều đã sửa. 📂 [form-service/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/form-service>)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| dnd-kit | Hỗ trợ bàn phím và trình đọc màn hình, nhẹ, viết cho React | HTML5 Drag and Drop thuần — kém trợ năng, không chạy trên màn chạm |
| Thêm trường bằng **kéo hoặc bấm** | Người dùng bàn phím không cần kéo | Chỉ kéo |
| Lưu một lần cả bố cục | Một lời gọi, không lưu dở dang; bỏ được thay đổi | Lưu từng trường ngay khi sửa |
| `DynamicForm` dùng chung | Nhân viên thấy đúng cái quản trị xem trước | Hai biểu mẫu riêng — dễ lệch |
| Luật kiểm thuần dùng chung với mock | Một nguồn luật | Viết hai lần |
| Mẫu đơn có phiên bản | Sửa mẫu không làm hỏng đơn đã gửi | Sửa đè — đơn cũ mất cấu trúc |

---

## ❓ Hội đồng có thể hỏi

**1. Sửa mẫu đơn thì đơn đã gửi bị ảnh hưởng không?**
> Không. Sửa mẫu đang dùng thì máy chủ tạo bản ghi phiên bản mới; đơn đã gửi trỏ vào đúng bản ghi phiên bản của nó nên mở lại vẫn đúng cấu trúc cũ. Lịch sử phiên bản cho so sánh và khôi phục, không cho xoá.

**2. Kéo thả có dùng được bằng bàn phím không?**
> Có. dnd-kit có cảm biến bàn phím; thêm trường thì bấm hoặc nhấn Enter ở cột kiểu trường. Cảm biến chuột chỉ tính là kéo khi di quá 6 px để không nuốt cú bấm thường.

**3. Biểu mẫu động kiểm dữ liệu thế nào?**
> Mỗi ô có một luật gọi `checkFieldValue` theo kiểu và ràng buộc của trường, báo câu lỗi quản trị đã soạn hoặc câu mặc định. Máy chủ kiểm lại khi gửi; lỗi từng ô máy chủ trả về được gắn đúng ô.

**4. Mẫu đơn có 40 trường thì sao?**
> Quá 15 trường, biểu mẫu chia khối 10 trường gập mở; ô trong khối gập vẫn thuộc biểu mẫu nên không mất giá trị và kiểm lỗi.

**5. Xoá một trường mà quy trình đang dùng làm điều kiện thì sao?**
> Trình dựng tra tham chiếu; trường đang bị dùng bị khoá mã, và khi xoá thì liệt kê từng điều kiện bị ảnh hưởng, cho chọn vẫn xoá, sửa điều kiện trước hoặc huỷ.

**6. Đây có phải là phần "tuỳ biến theo doanh nghiệp" không?**
> Đúng — mỗi doanh nghiệp tự dựng mẫu đơn, quy trình của riêng mình trong CSDL riêng, cùng một mã nguồn. Cùng với nhận diện (logo, màu) và gói dịch vụ, đây là các trục tuỳ biến theo doanh nghiệp.

---

## 📂 Nguồn trong code

- Trang, thành phần trình dựng: [features/form-template/](../../../sflow-frontend/src/features/form-template)
- Biểu mẫu động: [components/form-renderer/](../../../sflow-frontend/src/components/form-renderer)
- Luật kiểm: [lib/forms/fieldRules.ts](../../../sflow-frontend/src/lib/forms/fieldRules.ts) · kiểu: [types/form.ts](../../../sflow-frontend/src/types/form.ts)
- Mock phiên bản: [testing/mocks/engine/formVersions.ts](../../../sflow-frontend/src/testing/mocks/engine/formVersions.ts)
