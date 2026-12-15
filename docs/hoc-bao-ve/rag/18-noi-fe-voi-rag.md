# Chương 18 — Nối giao diện với RAG

> Chương này nhìn từ phía **máy chủ**: giao diện gọi điểm cuối nào, nhận khuôn gì, vì sao máy chủ trả đúng những trường đó. Hành trình trọn vẹn một câu hỏi và một lần tải tài liệu, cùng bảng *lỗi ở chặng nào → người dùng thấy gì*, nằm ở **[Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md)**. Cách giao diện vẽ, mở PDF đúng trang: [frontend 10.5](../frontend/10-5-tro-ly-ao-va-kho-tri-thuc.md).

## ⚡ Đọc nhanh

- Giao diện gọi **thẳng** `rag-service` qua Traefik, cùng JWT với mọi service khác; 24 điểm cuối phục vụ 7 màn trợ lý / kho tri thức + khối tài liệu liên quan.
- Câu trả lời mang sẵn `answerKind`, `messageCode`, `sources` (bản chụp), `ticketRefs` — giao diện **không phải đoán** gì.
- `[n]` đã được máy chủ đánh số lại liền nhau → `[n]` luôn là `sources[n-1]`.
- Đầu trang hỏi đáp có `meta.quota` → nhân viên thường cũng biết còn hỏi được bao nhiêu, hôm nay đã hết lượt chung chưa.
- Chạy được giao diện thật với rag-service + BE giả lập, không cần service Java.
- Trạng thái đánh chỉ mục: **hỏi vòng 5 giây**, tự dừng — không WebSocket.

---

## 🔧 Trong SFLOW

### 1. Điểm cuối theo màn

| Màn giao diện | Điểm cuối `rag-service` | Quyền |
|---|---|---|
| **Trợ lý ảo** | `GET/POST /api/t/ai/sessions` · `PUT/DELETE …/sessions/{id}` · `GET/POST …/sessions/{id}/messages` · `PUT /api/t/ai/messages/{id}/rating` · `GET /api/t/ai/sources/{documentId}?generation=` | Hỏi trợ lý |
| **Lịch sử hỏi đáp** | `GET /api/t/ai/sessions?q=&from=&to=` | Hỏi trợ lý |
| **Kho tri thức** | `GET /api/t/knowledge/documents` (lọc, sắp, tổng hợp theo trạng thái) | Quản lý kho |
| **Tải tài liệu** | `POST /api/t/knowledge/documents` (multipart `file` + `meta`) → **202** | Quản lý kho |
| **Chi tiết tài liệu** | `GET/PUT …/documents/{id}` · `PUT …/scope` · `PUT …/file` · `POST …/reindex` · `GET …/chunks` · `GET …/file` · `DELETE` | Quản lý kho (tải tệp gốc: cả người hỏi, trong phạm vi) |
| **Khoá mô hình riêng** | `GET/PUT/DELETE /api/t/ai/config` · `POST /api/t/ai/config/test` | Quản lý kho |
| **Mức dùng trợ lý** | `GET /api/t/ai/usage?month=` | Quản lý kho |
| **Soạn / chi tiết đơn** (khối dùng chung) | `GET /api/t/ai/related-documents?formId=` / `?ticketId=` | Hỏi trợ lý |

Mỗi lời gọi ở giao diện gắn một **mã điểm cuối** (`EP-11-xx`) để lỗi biết đến từ điểm cuối nào — 24 mã EP-11-01 → EP-11-24 khớp danh mục API.

📂 Xem code: [chatHttpApi.ts](../../../sflow-frontend/src/features/assistant/api/chatHttpApi.ts), [knowledgeHttpApi.ts](../../../sflow-frontend/src/features/assistant/api/knowledgeHttpApi.ts), [aiConfigHttpApi.ts](../../../sflow-frontend/src/features/assistant/api/aiConfigHttpApi.ts) · phía máy chủ: [chat/api.py](../../../sflow-rag/src/sflow_rag/chat/api.py), [knowledge/api.py](../../../sflow-rag/src/sflow_rag/knowledge/api.py)

### 2. Khuôn câu trả lời — vì sao có từng trường

Ví dụ JSON đầy đủ và bảng "giao diện dùng để làm gì" ở [Hành trình FE ↔ RAG, mục 2](../hanh-trinh-fe-rag.md#2-hành-trình-một-câu-hỏi). Ở đây chỉ nói **vì sao máy chủ phải trả**:

| Trường | Vì sao máy chủ trả, không để giao diện tự suy |
|---|---|
| `answerKind` | Chỉ máy chủ biết câu trả lời đi đường nào (có nguồn, tra đơn, từ chối, chào) |
| `messageCode` | Câu từ chối / chào phải hiện theo **ngôn ngữ người xem**, không theo ngôn ngữ lúc lưu |
| `sources[]` (bản chụp) | Tài liệu có thể bị thay / xoá sau đó — giao diện không thể dựng lại nguồn lúc đó |
| `ticketRefs[]` | Chỉ mã đơn **có trong kết quả hàm** mới được biến thành liên kết — giao diện không tin mã đơn mô hình tự viết |
| `replyToMessageId` | Câu trả lời về muộn (sau khi người dùng đã gửi câu kế) vẫn ghép đúng câu hỏi |

Các trường này là **trường bổ sung** máy chủ trả thêm cho giao diện. Quy ước của dự án: giao diện **không đổi tên trường** — máy chủ trả đúng kiểu giao diện khai.

📂 Xem code: [types/chat.ts](../../../sflow-frontend/src/features/assistant/types/chat.ts) ↔ [chat/schemas.py](../../../sflow-rag/src/sflow_rag/chat/schemas.py)

### 3. Kiểm lại nguồn trước khi mở tệp gốc

Bấm `[n]` → popup hiện bản chụp. Bấm *Mở tài liệu gốc* → giao diện hỏi `GET /api/t/ai/sources/{documentId}?generation=`:
- máy chủ trả `available: false` **giống hệt nhau** cho tài liệu đã xoá, đã thay tệp, hay người xem hết quyền đọc (không lộ tài liệu cấm có tồn tại — chương 08);
- giao diện vẫn hiện đoạn trích đã chụp, chỉ báo "không còn mở được".

### 4. Trạng thái đánh chỉ mục — hỏi vòng 5 giây

```ts
// sflow-frontend/src/features/assistant/api/knowledgeQueries.ts
const KNOWLEDGE_REFRESH_MS = 5_000;
refetchInterval: (state) => (state.state.data && hasBusyDocument(state.state.data.items) ? KNOWLEDGE_REFRESH_MS : false),
```

Còn tài liệu đang chờ / đang xử lý → hỏi lại mỗi **5 giây**; xong hết → **ngừng**. Có được nhờ máy chủ ghi giai đoạn vào CSDL ngay mỗi lần chuyển (chương 06), và trả mỗi tài liệu: trạng thái, giai đoạn, lần thử / tối đa, giờ thử lại kế, lý do thất bại.

**Vì sao không WebSocket / SSE:** người quản lý kho ít, việc đánh chỉ mục kéo dài vài phút — hỏi vòng 5 giây đủ mượt, không cần thêm kênh kết nối dài qua Traefik và Cloudflare Tunnel.

### 5. Chờ câu trả lời — không stream

Máy chủ không stream (phải hậu kiểm trích dẫn trên cả câu trước), nên giao diện bù bằng:
- **ba chấm** sau 600 ms (chỉ tiêu chỉ báo "đang gõ" ≤ 1 giây);
- dòng *"Đang tìm trong tài liệu nội bộ…"* sau **5 giây**;
- lỗi 503 → nút **Gửi lại** kèm `retryOfMessageId` để máy chủ bỏ câu hỏi cũ chưa được trả lời.

### 6. Hạn mức trên giao diện

`GET /api/t/ai/sessions` trả kèm `meta.quota`: nguồn khoá, lượt đã dùng / hạn mức, ngày đặt lại, **đã hết lượt chung hôm nay chưa + giờ mở lại**, số tài liệu đang xử lý / dùng được. Nhờ vậy nhân viên thường (không xem được trang *Mức dùng*) vẫn thấy dải báo phía trên ô nhập:

| `meta.quota` | Dải báo |
|---|---|
| Đã dùng ≥ hạn mức tháng | Đỏ: *"Đã dùng hết lượt hỏi trợ lý ảo trong tháng. Gói … cho phép … lượt mỗi tháng."* — khoá ô nhập |
| `dailyLimitReached = true` | Vàng: *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau HH:mm…"* — khoá ô nhập |
| Có tài liệu đang xử lý | Vàng: số tài liệu đang xử lý chưa tham gia câu trả lời |
| Kho trống | Xanh: kho chưa có tài liệu nào dùng được |

Trang *Mức dùng* cảnh báo khi dùng ≥ 90 %.

📂 Xem code: [AssistantChatPage.tsx](../../../sflow-frontend/src/features/assistant/pages/AssistantChatPage.tsx) (hàm `ComposerBanners`) · [chat/quota.py](../../../sflow-rag/src/sflow_rag/chat/quota.py) (hàm `build_quota`)

### 7. Chạy giao diện với rag-service mà không cần service Java

```bash
# trong sflow-rag/
uv run uvicorn --factory dev.be_stub.app:create_stub_app --host 127.0.0.1 --port 9000
SFLOW_BE_BASE_URL=http://127.0.0.1:9000 uv run uvicorn --factory sflow_rag.main:create_app --host 127.0.0.1 --port 8086
# trong sflow-frontend/
VITE_DEV_PROXY_TARGET=http://127.0.0.1:9000 npx vite --mode http --port 5174
```

Mở `http://localhost:5174/t/minhlong/login`. Cổng dev trả các điểm cuối khung giao diện cần (đăng nhập **không kiểm mật khẩu**, `/me`, cây đơn vị…) và chuyển nguyên `/api/t/ai/**`, `/api/t/knowledge/**` sang rag-service. Dùng cho demo (chương 19).

📂 Xem code: [dev/be_stub/fe_gateway.py](../../../sflow-rag/dev/be_stub/fe_gateway.py)

> 🔗 **Phía backend:** trên bản chạy thật, đăng nhập và `/me` do `auth-service` trả, cây đơn vị do `org-service` — cổng dev chỉ đóng vai hai service này. Đường `/api/t/ai/**`, `/api/t/knowledge/**` được Traefik đưa thẳng tới rag-service giống hệt.

---

## ❓ Hội đồng có thể hỏi

**1. Giao diện có thể hiện nhầm nguồn không?**
> Máy chủ đánh số `[n]` lại liền nhau theo thứ tự xuất hiện và dựng `sources` đúng thứ tự đó, nên `[n]` luôn là phần tử thứ n. Nguồn là **bản chụp** lúc trả lời, không đổi khi tài liệu bị sửa sau.

**2. Sao không stream chữ như ChatGPT cho mượt?**
> Vì phải hậu kiểm trích dẫn **trên cả câu trả lời** trước khi hiện. Stream thì chữ đã ra rồi mới biết không có nguồn hợp lệ. Bù bằng chỉ báo 600 ms, câu "đang tìm…" sau 5 s.

**3. Trạng thái đánh chỉ mục cập nhật kiểu gì?**
> Hỏi vòng 5 giây khi còn tài liệu bận, tự dừng khi xong. Máy chủ ghi giai đoạn vào CSDL ngay ở mỗi bước, nên mỗi lần hỏi đều thấy tiến trình thật, kể cả số lần thử và giờ thử lại.

**4. Nhân viên thường làm sao biết trợ lý hết lượt?**
> Danh sách phiên trả kèm thông tin hạn mức; giao diện hiện dải báo và khoá ô nhập trước khi người dùng kịp gõ — không phải gửi rồi mới bị từ chối.

---

## 📂 Nguồn trong code

- Lớp gọi HTTP, hỏi vòng: [features/assistant/api/](../../../sflow-frontend/src/features/assistant/api)
- Kiểu dữ liệu: [features/assistant/types/](../../../sflow-frontend/src/features/assistant/types) ↔ [chat/schemas.py](../../../sflow-rag/src/sflow_rag/chat/schemas.py), [knowledge/schemas.py](../../../sflow-rag/src/sflow_rag/knowledge/schemas.py)
- Popup nguồn, khối tài liệu liên quan: [components/knowledge/](../../../sflow-frontend/src/components/knowledge)
- Cổng dev: [dev/be_stub/fe_gateway.py](../../../sflow-rag/dev/be_stub/fe_gateway.py)
