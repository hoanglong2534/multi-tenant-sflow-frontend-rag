# Chương 10.4 — Đơn từ: tạo, xử lý, dòng thời gian, uỷ quyền, hàng đợi chung

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **cao** — luồng demo chính

## ⚡ Đọc nhanh

- Đơn có **7 trạng thái**, mỗi bước của đơn có **5 trạng thái**; đơn hoàn tất khi **không còn bước chưa xử lý** (không có cờ "bước cuối").
- Nút trên trang chi tiết **theo `allowedActions` do máy chủ trả** — giao diện không tự suy ai được bấm gì.
- **Khoá lạc quan** bằng `version`: hai người cùng duyệt một bước → người sau nhận **409** → giao diện nạp lại đơn.
- Khối **"Đơn sẽ đi qua"** xem trước đường đi với dữ liệu đang nhập — người gửi biết trước đơn tới tay ai.
- **Uỷ quyền** và **hàng đợi chung** có màn riêng; khi đang thay mặt ai, mọi màn hiện dải *"Bạn đang thay mặt …"*.

---

## 📘 Kiến thức nền

### Máy trạng thái

Một đối tượng chỉ ở **một** trạng thái tại mỗi thời điểm và chỉ chuyển theo các mũi tên cho phép — giúp nói rõ "đơn đã từ chối thì không duyệt được nữa".

### Khoá lạc quan (optimistic locking)

Mỗi bản ghi có số `version`. Gửi thao tác kèm `version` đang thấy; máy chủ thấy `version` đã tăng (người khác vừa sửa) thì từ chối bằng 409. Không khoá cứng bản ghi trong lúc người dùng đang đọc.

> 💡 **Ví dụ đời thường:** hai người cùng sửa một văn bản in. Mỗi bản có số hiệu ở góc; ai nộp bản có số cũ hơn bản đang lưu thì bị trả lại, phải xem bản mới rồi sửa lại.

---

## 🔧 Trong SFLOW

### 1. Các màn

| Trang | Việc | Quyền |
|---|---|---|
| Chọn mẫu đơn | Chọn mẫu theo lĩnh vực | Tạo đơn |
| **Soạn đơn** | Soạn, lưu nháp, gửi | Tạo đơn |
| Danh sách đơn | 4 tab, bộ lọc | Xem đơn của mình / đơn vị / toàn bộ |
| **Chi tiết đơn** | Nội dung, dòng thời gian, thao tác | như trên |
| Hiệu chỉnh | Sửa và gửi lại khi bị yêu cầu | Tạo đơn |
| Uỷ quyền | Uỷ quyền đi vắng | Quản lý uỷ quyền |
| Hàng đợi chung | Nhận việc chưa có người nhận | Xử lý đơn |

6 trên 7 màn dùng được trên điện thoại (trừ Uỷ quyền).

📂 Xem code: [features/ticket/pages/](../../../sflow-frontend/src/features/ticket/pages)

### 2. Vòng đời đơn

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Lưu nháp
    DRAFT --> PENDING: Gửi đơn (sinh sẵn mọi bước, giao bước đầu)
    PENDING --> PENDING: duyệt một bước → bước kế
    PENDING --> APPROVED: không còn bước chưa xử lý
    PENDING --> REJECTED: Từ chối
    PENDING --> REVISION_REQUESTED: Yêu cầu hiệu chỉnh (tối đa 3 lần)
    REVISION_REQUESTED --> PENDING: Gửi lại (về đúng bước đã yêu cầu)
    PENDING --> RECALLED: Thu hồi (khi chưa ai xử lý)
    RECALLED --> PENDING: sửa rồi gửi lại
    PENDING --> CANCELLED: Huỷ
```

Trạng thái **bước**: chờ (`WAITING`) · đang xử lý (`IN_PROGRESS`) · xong (`DONE`) · đã chuyển tiếp (`FORWARDED`) · bỏ qua (`SKIPPED`).

**Vì sao không có cờ "bước cuối":** bước cuối đổi theo dữ liệu người dùng điền (bước có điều kiện có thể bị bỏ qua), nên không cố định trên định nghĩa quy trình được.

> 💡 **Ví dụ:** quy trình 3 bước, bước 2 *chỉ khi số tiền > 50 triệu*. Đơn 10 triệu: bước 2 → `SKIPPED` ngay khi gửi; duyệt xong bước 1 rồi bước 3 → không còn bước chưa xử lý → `APPROVED`. Đơn 80 triệu: phải qua cả 3 bước.

📂 Xem code: [testing/mocks/engine/ticketFlow.ts](../../../sflow-frontend/src/testing/mocks/engine/ticketFlow.ts)

### 3. Soạn đơn

- Biểu mẫu dựng bằng `DynamicForm` (chương 10.1) từ **đúng phiên bản** mẫu đơn; ô tệp tải lên thật.
- **Lưu nháp** không kiểm đủ ràng buộc; **Gửi** kiểm đủ, sai thì chỉ rõ từng ô và giữ nguyên nháp.
- Mã đơn dạng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>` do máy chủ cấp, ví dụ `NGHI_PHEP-202611-0007`.
- Trên điện thoại, hàng nút *Huỷ · Lưu nháp · Gửi* neo đáy màn.

**Khối "Đơn sẽ đi qua"** — hỏi máy chủ các bước đơn sẽ đi qua **với dữ liệu đang nhập** (không ghi gì), hiện người nhận dự kiến, bước không áp dụng hiện mờ:

```ts
// src/features/ticket/components/PathPreviewBox.tsx
const PREVIEW_DEBOUNCE_MS = 400;
const debouncedValues = useDebouncedValue(values, PREVIEW_DEBOUNCE_MS);   // chỉ hỏi khi ngừng gõ 400 ms
const preview = usePathPreview({ formId, values: debouncedValues, ticketId });
```

> 💡 **Ví dụ:** gõ số tiền 30 triệu → khối hiện *"1. Trưởng phòng Bình duyệt · ~~2. Giám đốc duyệt~~ (không áp dụng) · 3. Kế toán thực hiện (chia đều trong 3 người)"*. Sửa thành 80 triệu → 0,4 giây sau bước 2 sáng lên với tên Giám đốc.

📂 Xem code: [TicketComposePage.tsx](../../../sflow-frontend/src/features/ticket/pages/TicketComposePage.tsx) · [PathPreviewBox.tsx](../../../sflow-frontend/src/features/ticket/components/PathPreviewBox.tsx)

### 4. Danh sách đơn

Tab: *Đơn tôi gửi* · *Chờ tôi xử lý* · *Liên quan tới tôi* · và *Đơn của đơn vị* (trưởng đơn vị) hoặc *Toàn bộ đơn* (người xem được mọi đơn). Bộ lọc, tab, trang nằm trên địa chỉ trang. Tab *Chờ tôi xử lý* có **nút duyệt nhanh** ngay tại dòng. Dữ liệu đơn **tải lại khi quay lại thẻ** (chương 05).

### 5. Chi tiết đơn — nút theo `allowedActions`

```ts
// src/types/enums.ts
/** Thao tác người xem làm được trên đơn ngay lúc này — máy chủ trả kèm chi tiết đơn. */
export const TICKET_ACTIONS = ['APPROVE', 'REJECT', 'REQUEST_REVISION', 'FORWARD', 'REASSIGN',
                               'RECALL', 'RESUBMIT', 'CLAIM', 'RELEASE', 'ADD_ATTACHMENT'] as const;
```

```tsx
// src/features/ticket/components/TicketActionPanel.tsx (rút gọn)
const allowed = new Set(ticket.allowedActions);
const candidates = [
  allowed.has('APPROVE') ? { key: 'approve', label: t(isTask ? 'detail.complete' : 'detail.approve'), primary: true } : null,
  allowed.has('REJECT') ? { key: 'reject', danger: true } : null,
  allowed.has('REQUEST_REVISION') ? { … } : null,
  allowed.has('CLAIM') ? { key: 'claim', onClick: onClaim } : null,
  allowed.has('RELEASE') ? { key: 'release', inMore: true } : null,       // thao tác ít dùng gom vào menu "Thêm"
  …
];
const onClaim = () => claim.mutate({ id: ticket.id, version: ticket.version }, { onError: refreshOnConflict });
```

**Vì sao để máy chủ quyết:** điều kiện được bấm phụ thuộc quyền, vị trí quản lý, người giữ bước, uỷ quyền, trạng thái bước — tự suy ở giao diện sẽ lệch với máy chủ.

> 💡 **Ví dụ:** cùng mở đơn `NGHI_PHEP-202611-0007` đang ở bước 1:
> | Người xem | `allowedActions` | Nút thấy |
> |---|---|---|
> | Người gửi (chưa ai xử lý) | `["RECALL"]` | Thu hồi |
> | Trưởng phòng Bình (người giữ bước) | `["APPROVE","REJECT","REQUEST_REVISION","FORWARD"]` | Duyệt, Từ chối, Yêu cầu hiệu chỉnh, Chuyển tiếp |
> | Nhân viên khác cùng phòng | `[]` | Không có nút — chỉ xem |

Các popup:
- **Duyệt / Hoàn tất** — cho biết trước bước kế hoặc đơn sẽ hoàn tất.
- **Từ chối** — lý do bắt buộc.
- **Yêu cầu hiệu chỉnh** — đếm số lần; tối đa **3 lần**, lần thứ tư cảnh báo đỏ vì đơn sẽ tự bị từ chối.
- **Chuyển tiếp** — danh sách người nhận do máy chủ lọc sẵn.
- **Ghi đè người xử lý / Giao việc** — trưởng đơn vị chọn người trong đơn vị mình, kèm số việc đang tồn.
- **Thu hồi** — của người gửi, chỉ khi chưa ai xử lý.

Đang gửi một thao tác thì cả khối khoá lại để không bấm hai lần.

📂 Xem code: [TicketActionPanel.tsx](../../../sflow-frontend/src/features/ticket/components/TicketActionPanel.tsx) · [StepDecisionModals.tsx](../../../sflow-frontend/src/features/ticket/components/StepDecisionModals.tsx)

### 6. Chống xung đột

```ts
// src/features/ticket/utils/conflict.ts
const CONFLICT_CODES = ['MSG-96', 'MSG-97', 'MSG-104', 'MSG-34'];   // các lỗi "đơn vừa đổi tình trạng"

export function refreshOnConflict(error: unknown): void {
  if (isAppError(error) && error.code !== null && CONFLICT_CODES.includes(error.code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.tickets.all });
  }
}
```

| Câu người dùng thấy | Khi nào | Mã |
|---|---|---|
| *"Bước này vừa được **Trần Thị Bình** duyệt lúc 09:12. Đơn đã chuyển sang bước tiếp theo."* | Người khác vừa xử lý bước | MSG-96 |
| *"Việc này vừa được **Lê Văn Cường** nhận."* | Người khác vừa nhận việc ở hàng đợi chung | MSG-97 |
| *"Đơn này không còn ở trạng thái cần hiệu chỉnh…"* | Đơn đã rời trạng thái chờ hiệu chỉnh | MSG-104 |
| *"… đang ở trạng thái … nên không thực hiện được thao tác này…"* | Trạng thái đơn không cho thao tác | MSG-34 |

```mermaid
sequenceDiagram
    actor A as Người A
    actor B as Người B
    participant S as ticket-service
    A->>S: Duyệt bước 2 (version 7)
    S-->>A: OK → version 8
    B->>S: Duyệt bước 2 (version 7 — bản cũ)
    S-->>B: 409 "Bước này vừa được A duyệt lúc …"
    Note over B: popup giữ câu báo · nạp lại đơn → B thấy tình trạng mới
```

📂 Xem code: [utils/conflict.ts](../../../sflow-frontend/src/features/ticket/utils/conflict.ts)

### 7. Dòng thời gian

Mục *Gửi đơn* rồi từng bước: trạng thái, người giữ (**cả hai tên** khi xử lý thay theo uỷ quyền), luật chọn đã dùng, lúc nhận, lúc xong, thời gian giữ, hạn, ý kiến. Đơn qua nhiều vòng nộp có ô lọc theo vòng. Đường dọc tự vẽ từ trên xuống, chấm bật nhẹ lần lượt; chữ luôn hiện ngay.

### 8. Hiệu chỉnh và gửi lại

Đầu trang hiện yêu cầu hiệu chỉnh gần nhất (ai, bước nào, lúc nào, lần thứ mấy trên ba). Ô đã sửa có dấu *"Đã đổi"* ở trang chi tiết đơn — chỉ so khi đơn đã nộp từ vòng 2 (`submissionRound > 1`): máy chủ thật trả `previousValues: {}` thay cho `null` với đơn mới nộp một vòng, không chặn thì mọi ô của mọi đơn đều bị gắn nhầm (BE-123; giao diện tự chặn từ 30/11/2026). Khối **"Đường đi sẽ thay đổi"** nêu bước sẽ thêm / bỏ khi dữ liệu mới làm đổi điều kiện; bước đã xử lý giữ nguyên kết quả. Gửi lại → đơn quay về **đúng bước đã yêu cầu**.

### 9. Uỷ quyền

- Khối *"Tôi uỷ quyền cho người khác"* (đang hiệu lực lên đầu, rồi sắp tới, rồi đã kết thúc; sửa, huỷ sớm) và *"Người khác uỷ quyền cho tôi"*.
- Máy chủ kiểm: không tự uỷ quyền, ngày hợp lệ, không chồng lấn, không tạo vòng.
- Khi đang có người uỷ quyền cho mình, **mọi màn** hiện dải *"Bạn đang thay mặt … duyệt đơn tới hết ngày …"* — dữ liệu lấy từ `actingFor` trong phiên, không gọi thêm API.

📂 Xem code: [components/layout/ActingForBanner.tsx](../../../sflow-frontend/src/components/layout/ActingForBanner.tsx)

### 10. Hàng đợi việc chung

Việc chưa có người nhận mà người xem thuộc nhóm ứng viên (luật chọn hàng đợi chung). **Thứ tự cố định** — quá hạn lên đầu, rồi hạn gần nhất, rồi ưu tiên — không cho đổi để ai cũng nhận theo cùng thứ tự. **Nhận việc** → việc thuộc về mình, mở chi tiết đơn; **Trả việc** → về lại hàng đợi. Người khác vừa nhận trước → báo tên người đó và bỏ việc khỏi danh sách.

> 🔗 **Phía backend:** `ticket-service` sinh mã đơn qua bảng `code_sequences` có khoá; khi gửi đơn sinh sẵn toàn bộ bản sao bước (`ticket_steps`) và chạy 4 giai đoạn phân công; tính `allowedActions` cho từng người xem; kiểm `version` và trả 409 khi xung đột. Tình trạng lỗi backend liên quan (29/11/2026): ô tìm mã đơn trong danh sách từng trả 500 (BE-108) — **đã sửa**; dòng hàng đợi chung thiếu trường làm nút *Nhận việc* gọi sai đơn (BE-118) và người trong nhóm hàng đợi mở đơn bị 404 trước khi nhận (BE-119) — **đã sửa**; `allowedActions` thiếu *Trả lại hàng đợi* trước khi nhận (BE-107) — phía backend đã hết theo BE-119, **chờ kiểm lại trên giao diện**. Đo tải k6 gửi đơn + duyệt (5 người ảo × 2 phút): **0 % lỗi**, p95 gửi đơn ~250 ms. 📂 [TicketContractController.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/ticket-service/src/main/java/com/doan/sflow/ticket/api/TicketContractController.java>)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Máy chủ trả `allowedActions` | Một nguồn quyết; không lệch máy chủ | Giao diện tự suy từ quyền + trạng thái |
| `version` + 409 + nạp lại | Không khoá cứng; người đến sau thấy ngay tình trạng mới | Khoá đơn khi có người mở |
| Xem trước đường đi có trễ 400 ms | Không gọi máy chủ mỗi phím | Gọi mỗi lần đổi ô |
| Thứ tự hàng đợi cố định | Công bằng | Cho người dùng tự sắp |
| Dải "đang thay mặt" lấy từ phiên | Không gọi API thêm ở mọi màn | Mỗi màn tự hỏi |

---

## ❓ Hội đồng có thể hỏi

**1. Làm sao biết người dùng được bấm nút Duyệt?**
> Máy chủ trả danh sách `allowedActions` kèm chi tiết đơn; giao diện chỉ vẽ nút có trong danh sách. Điều kiện phụ thuộc người giữ bước, uỷ quyền, vị trí quản lý, trạng thái bước — để máy chủ quyết thì không bao giờ lệch.

**2. Hai người cùng duyệt một bước thì sao?**
> Thao tác gửi kèm `version`. Người đến sau nhận 409 với câu *"Bước này vừa được … duyệt lúc …"*; giao diện nạp lại dữ liệu đơn, popup giữ câu báo để người dùng đọc.

**3. Người gửi biết trước đơn sẽ qua ai không?**
> Có — khối "Đơn sẽ đi qua" gọi máy chủ xem trước với dữ liệu đang nhập, sau khi ngừng gõ 400 ms. Bước bị điều kiện bỏ qua hiện mờ.

**4. Giới hạn 3 lần hiệu chỉnh thể hiện ở đâu?**
> Popup yêu cầu hiệu chỉnh hiện số lần đã yêu cầu và cảnh báo đỏ ở lần thứ tư; trang hiệu chỉnh hiện "lần thứ mấy trên ba". Máy chủ ép luật.

**5. Uỷ quyền hiện thế nào với người được uỷ quyền?**
> Phiên có danh sách `actingFor`; mọi màn hiện dải "Bạn đang thay mặt …". Dòng thời gian của đơn ghi cả tên người được uỷ quyền và người uỷ quyền.

**6. Đơn dừng ở một bước quá hạn thì sao?**
> Dòng thời gian và danh sách hiện hạn, quá hạn tô đỏ; hàng đợi chung đưa việc quá hạn lên đầu. Trưởng đơn vị có thể giao lại / ghi đè người xử lý. Nhắc hạn và thông báo do máy chủ gửi.

---

## 📂 Nguồn trong code

- Trang, thành phần đơn từ: [features/ticket/](../../../sflow-frontend/src/features/ticket)
- Kiểu liệt kê trạng thái, thao tác: [types/enums.ts](../../../sflow-frontend/src/types/enums.ts)
- Dải thay mặt: [components/layout/ActingForBanner.tsx](../../../sflow-frontend/src/components/layout/ActingForBanner.tsx)
- Mock luồng đơn: [testing/mocks/engine/](../../../sflow-frontend/src/testing/mocks/engine)
