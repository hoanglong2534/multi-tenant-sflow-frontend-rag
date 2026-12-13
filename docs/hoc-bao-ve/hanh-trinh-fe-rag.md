# Hành trình xuyên suốt: giao diện ↔ backend ↔ RAG

> Tệp nối hai bộ tài liệu. Đọc sau khi đã nắm [frontend chương 04](frontend/04-luong-du-lieu-mot-chieu.md) (luồng một chiều) và [RAG chương 09](rag/09-luong-hoi-dap-dau-cuoi.md) (luồng hỏi đáp). Mục tiêu: kể được **trọn một câu hỏi** và **trọn một lần tải tài liệu** từ cú bấm tới màn hình, qua đủ các chặng — và nói được lỗi ở chặng nào thì người dùng thấy gì.

## ⚡ Đọc nhanh

- Trình duyệt gọi **thẳng** `rag-service` qua Cloudflare Tunnel → Traefik; không vòng qua service Java nào. Traefik chọn service theo đường dẫn: `/api/t/ai/**`, `/api/t/knowledge/**` → `rag-service`.
- Phía giao diện đi đúng **4 tầng**: trang → hook (TanStack Query) → cổng `chatApi` → bộ HTTP `chatHttpApi` (hoặc bộ mock khi chạy không có máy chủ).
- `rag-service` tự kiểm JWT, rồi hỏi `org-service` (thông số doanh nghiệp, hồ sơ quyền, giữ chỗ lượt) và `ticket-service` (tra đơn) — luôn bằng **mã thông báo của chính người hỏi**.
- Câu trả lời về **một lần**, đã kiểm trích dẫn; giao diện chỉ việc biến `[n]` thành nút mở nguồn.
- Tải tài liệu trả **202** ngay; giao diện **hỏi lại mỗi 5 giây** chỉ khi còn tài liệu đang xử lý.

---

## 1. Bản đồ các chặng

```mermaid
flowchart LR
    subgraph FE["Trình duyệt — sflow-frontend"]
        P["Trang<br/>AssistantChatPage"] --> H["Hook<br/>chatQueries.ts"] --> G["Cổng<br/>chatApi.ts"] --> HT["Bộ HTTP<br/>chatHttpApi.ts → Axios"]
    end
    HT -->|"HTTPS + Bearer JWT"| CF["Cloudflare Tunnel<br/>sflow.io.vn"] --> T["Traefik<br/>chọn service theo đường dẫn"]
    T -->|"/api/t/ai/**"| R["rag-service<br/>Python · FastAPI"]
    R -->|"/internal/** + X-Internal-Token"| ORG["org-service<br/>doanh nghiệp · quyền · lượt"]
    R -->|"/api/tickets/** (JWT người hỏi)"| TK["ticket-service<br/>tra đơn"]
    R --> DB[("CSDL riêng của doanh nghiệp<br/>pgvector")]
    R --> RD[("Redis<br/>đệm, bộ đếm")]
    R --> GM["Gemini API"]
```

| Chặng | Ở đâu | Làm gì |
|---|---|---|
| ① Trang | `sflow-frontend/src/features/assistant/pages/AssistantChatPage.tsx` | Ô nhập, chỉ báo chờ, hiện câu trả lời |
| ② Hook | `features/assistant/api/chatQueries.ts` | Gọi cổng, làm mới bộ đệm phiên sau khi có câu trả lời |
| ③ Cổng | `features/assistant/api/chatApi.ts` | Chọn bộ HTTP hay bộ mock (một chỗ duy nhất) |
| ④ Bộ HTTP | `features/assistant/api/chatHttpApi.ts` → `lib/api/http.ts` | Gắn JWT, ngôn ngữ; bóc khung `{success, data, meta, error}`; lỗi → `AppError` |
| ⑤ Cửa vào | Cloudflare Tunnel + Traefik (repo backend `infra/apps/backend-ingress-route.yaml`) | HTTPS, chọn service theo đường dẫn |
| ⑥ rag-service | `sflow-rag/src/sflow_rag/chat/api.py` → `chat/ask.py` | Chuỗi kiểm, giữ chỗ lượt, truy xuất, gọi Gemini, hậu kiểm |
| ⑦ Service Java | `org-service`, `ticket-service` | Thông số doanh nghiệp, hồ sơ quyền, lượt tháng; API đơn |
| ⑧ Lưu trữ / mô hình | CSDL riêng doanh nghiệp, Redis, Gemini | Đoạn + véc-tơ, câu hỏi/trả lời; đệm; nhúng + trả lời |

📂 Xem code: [features/assistant/](../../sflow-frontend/src/features/assistant) · [sflow-rag/src/sflow_rag/chat/](../../sflow-rag/src/sflow_rag/chat) · [backend-ingress-route.yaml](<../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps/backend-ingress-route.yaml>)

---

## 2. Hành trình một câu hỏi

> 💡 **Tình huống:** nhân viên Phòng Nhân sự của Minh Long mở *Trợ lý ảo* và gõ *"Mỗi năm tôi được nghỉ phép bao nhiêu ngày?"*, bấm Enter.

```mermaid
sequenceDiagram
    autonumber
    actor U as Nhân viên
    participant P as AssistantChatPage
    participant HT as chatHttpApi + Axios
    participant T as Traefik
    participant R as rag-service
    participant O as org-service
    participant DB as CSDL Minh Long
    participant G as Gemini

    U->>P: gõ câu hỏi, Enter
    P->>P: kiểm 3–2.000 ký tự · bỏ Enter khi đang gõ dấu
    opt chưa có phiên
        P->>HT: POST /api/t/ai/sessions
    end
    P->>P: hiện câu hỏi · ba chấm sau 0,6 s · "Đang tìm…" sau 5 s
    P->>HT: POST /api/t/ai/sessions/{id}/messages
    HT->>T: HTTPS + Authorization: Bearer JWT
    T->>R: /api/t/ai/** → rag-service
    R->>R: kiểm chữ ký JWT → tenant = minhlong
    R->>O: thông số doanh nghiệp + hồ sơ quyền (đệm 5 phút / 30 giây)
    R->>O: giữ chỗ 1 lượt tháng
    R->>DB: ghi câu hỏi + COMMIT
    R->>G: nhúng câu hỏi
    R->>DB: search(): lọc phạm vi rồi xếp hạng
    R->>G: quy tắc + lịch sử + 5 đoạn + câu hỏi
    G-->>R: "Được nghỉ 14 ngày làm việc [1]…"
    R->>R: lọc định dạng → sửa số [n] → hậu kiểm
    R->>DB: lưu câu trả lời + bản chụp nguồn
    R-->>HT: 200 {question, answer}
    HT-->>P: dữ liệu đã bóc khung
    P-->>U: câu trả lời MỘT LẦN, [1] bấm được
```

**Từng chặng làm gì với câu hỏi này:**

| # | Chặng | Việc cụ thể |
|---|---|---|
| 1–2 | Trang | Ô nhập kiểm độ dài; bỏ qua Enter khi bộ gõ đang ghép dấu (`isComposing`) |
| 3 | Trang | Chưa có phiên → tạo phiên, ghi `?session=<id>` lên địa chỉ trang |
| 4 | Trang | Hiện câu hỏi ngay; chỉ báo chờ sau 600 ms (chỉ tiêu ≤ 1 giây) |
| 5–7 | Bộ HTTP, cửa vào | Gắn JWT + `Accept-Language`; Traefik chọn `rag-service` theo đường dẫn |
| 8 | rag-service | Mã doanh nghiệp **chỉ** lấy từ JWT — không từ địa chỉ hay thân yêu cầu |
| 9 | org-service | Hồ sơ quyền: chuỗi đơn vị `[Phòng Nhân sự, Khối Văn phòng, Công ty]`, vai trò, quyền hỏi |
| 10 | org-service | `UPDATE … WHERE dùng < hạn mức` nguyên tử — 10 người cùng hỏi lúc còn 1 lượt thì chỉ 1 người được |
| 11 | CSDL | Câu hỏi được lưu **trước** khi gọi Gemini → Gemini lỗi thì câu hỏi vẫn còn |
| 12–13 | Gemini, CSDL | Một câu SQL vừa lọc phạm vi đọc vừa xếp hạng; đoạn gần nhất là *Quy chế nghỉ phép › Điều 4* (≥ 0,75) |
| 14–15 | Gemini | Đoạn bọc trong thẻ `<tai_lieu id="1">`; mô hình ghi `[1]` sau ý |
| 16 | rag-service | `[n]` ngoài khoảng bị bỏ, đánh số lại; không còn `[n]` hợp lệ → thay bằng câu từ chối |
| 17 | CSDL | Bản chụp nguồn (tên tài liệu, "Chương II › Điều 4", trang, đoạn trích, câu tô sáng) lưu cùng câu trả lời |
| 18–20 | Giao diện | Câu trả lời hiện một lần; `[1]` thành nút mở popup nguồn; mở PDF đúng trang bằng `#page=n` |

**Phản hồi người dùng nhận** (rút gọn):

```json
{"success": true, "data": {
  "question": {"id": 41, "senderType": "USER", "content": "Mỗi năm tôi được nghỉ phép bao nhiêu ngày?"},
  "answer": {"id": 42, "senderType": "ASSISTANT", "answerKind": "SOURCED", "replyToMessageId": 41,
    "content": "Người lao động làm đủ 12 tháng được nghỉ **14 ngày làm việc** mỗi năm, hưởng nguyên lương [1].",
    "sources": [{"index": 1, "documentId": 12, "docName": "Quy chế nghỉ phép", "fileType": "PDF",
                 "fileGeneration": 2, "position": "Chương II › Điều 4", "page": 1,
                 "excerpt": "Người lao động làm đủ 12 tháng…", "highlight": "…được nghỉ hằng năm 14 ngày làm việc…"}],
    "functionCalled": null, "ticketRefs": []}},
 "meta": null, "error": null}
```

| Trường | Giao diện dùng để |
|---|---|
| `content` | Dựng đoạn, chữ đậm, danh sách, bảng bằng thành phần React (không chèn HTML); `[n]` thành nút |
| `sources[]` | Popup nguồn; `[n]` luôn là `sources[n-1]` vì máy chủ đã đánh số lại liền nhau |
| `answerKind` | `SOURCED` / `TICKET_LOOKUP` / `REFUSED` / `GREETING` — chọn có khung nguồn, nút đánh giá hay không |
| `messageCode` | Câu từ chối / câu chào hiện **theo ngôn ngữ người xem** |
| `ticketRefs[]` | Mã đơn vừa có trong kết quả hàm vừa được nhắc → thành liên kết tới trang chi tiết đơn |
| `replyToMessageId` | Câu trả lời về muộn vẫn hiện đúng dưới câu hỏi của nó |

📂 Xem code: [AssistantChatPage.tsx](../../sflow-frontend/src/features/assistant/pages/AssistantChatPage.tsx) · [chatHttpApi.ts](../../sflow-frontend/src/features/assistant/api/chatHttpApi.ts) · [types/chat.ts](../../sflow-frontend/src/features/assistant/types/chat.ts) ↔ [chat/schemas.py](../../sflow-rag/src/sflow_rag/chat/schemas.py) · [chat/ask.py](../../sflow-rag/src/sflow_rag/chat/ask.py)

### Biến thể: câu hỏi về đơn

> 💡 *"Đơn nghỉ phép của tôi duyệt chưa?"* → không đoạn nào đạt ngưỡng → rag-service **vẫn gọi Gemini** kèm khai báo 4 hàm → Gemini xin gọi `MY_TICKETS` → rag-service gọi `GET /api/tickets/mine` **bằng JWT của chính nhân viên** → ticket-service chỉ trả đơn của người đó → Gemini viết *"Đơn NGHI_PHEP-202611-0007 đang chờ Trưởng phòng duyệt"* → `answerKind = TICKET_LOOKUP`, `ticketRefs` có mã đơn → giao diện biến mã đơn thành liên kết.

---

## 3. Lỗi ở chặng nào → người dùng thấy gì

| Chặng hỏng | Máy chủ trả | Giao diện hiện | Câu hỏi còn? | Lượt tháng |
|---|---|---|---|---|
| Câu < 3 hoặc > 2.000 ký tự | — (chặn ở giao diện); nếu lọt: 400 | Bộ đếm ký tự, nút Gửi mờ | — | Không trừ |
| JWT hết hạn | 401 | Chuyển về trang đăng nhập | — | Không trừ |
| Doanh nghiệp tạm khoá / gói không có trợ lý / thiếu quyền | 403 | Câu báo lỗi tương ứng; mục menu trợ lý ẩn sẵn nếu biết trước | — | Không trừ |
| Hết lượt tháng | 429 + tên gói, hạn mức | Dải đỏ *"Đã dùng hết lượt hỏi trợ lý ảo trong tháng…"*, khoá ô nhập | Không ghi | Không trừ |
| Nền tảng hết lượt chung hôm nay (kể cả khi Gemini báo hết hạn mức ngày) | 429 + giờ mở lại | Dải vàng *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau 15:00…"*, khoá ô nhập | Không ghi (hoặc đã ghi nếu Gemini báo giữa chừng) | Hoàn |
| CSDL doanh nghiệp không kết nối được | 503 | *"Không kết nối được tới dữ liệu doanh nghiệp…"* | Chưa ghi | Hoàn |
| Gemini lỗi, quá giờ, khoá riêng bị từ chối | 503 | Câu hỏi hiện "chưa hoàn tất" + nút **Gửi lại** | **Còn** | **Hoàn** |
| Không có căn cứ | 200, `REFUSED` | *"Tôi không tìm thấy căn cứ trong các tài liệu nội bộ bạn được xem…"* | Còn | Trừ 1 |
| Người dùng bấm **Dừng chờ** | (yêu cầu vẫn chạy) | Bỏ qua kết quả về sau; tải lại phiên — câu trả lời vẫn được máy chủ lưu nếu về | Còn | Theo kết quả |
| Lỗi bất ngờ | 500 + mã tham chiếu 8 ký tự | Câu báo chung + mã tham chiếu để báo người vận hành | Tuỳ | Hoàn |

> 💡 **Ví dụ "Gửi lại":** Gemini quá tải lúc 10:15 → 503. Câu hỏi đã lưu, hiện với nhãn "chưa hoàn tất" và nút *Gửi lại*. Bấm → giao diện gửi lại kèm `retryOfMessageId = 41` → rag-service xoá câu hỏi 41 bỏ dở rồi ghi câu mới ở cuối phiên → phiên không bị lặp hai câu hỏi giống nhau.

📂 Xem code: [AssistantChatPage.tsx](../../sflow-frontend/src/features/assistant/pages/AssistantChatPage.tsx) (hàm `send`, `ComposerBanners`) · [lib/api/](../../sflow-frontend/src/lib/api) (chuẩn hoá lỗi) · [chat/quota.py](../../sflow-rag/src/sflow_rag/chat/quota.py)

---

## 4. Hành trình tải một tài liệu

> 💡 **Tình huống:** quản trị Minh Long tải lên *Quy chế nghỉ phép 2026.pdf* (14 trang), phạm vi *toàn công ty*.

```mermaid
sequenceDiagram
    autonumber
    actor A as Quản trị
    participant P as KnowledgeUploadPage
    participant R as rag-service
    participant O as org-service / ticket-service
    participant DB as CSDL Minh Long
    participant W as Bộ chạy nền
    participant G as Gemini

    A->>P: chọn tệp
    P->>P: đọc byte đầu: %PDF- ✓ · ≤ 20 MB ✓ · ≤ 300 trang ✓
    P->>R: POST /api/t/knowledge/documents (multipart: file + meta)
    R->>R: kiểm lại theo nội dung (không tin giao diện)
    R->>O: dung lượng tệp đính kèm đơn (tính chung dung lượng gói)
    R->>DB: lưu tệp + dòng knowledge_files = UPLOADED
    R-->>P: 202 Accepted
    R->>W: đánh thức
    loop mỗi 5 giây khi còn tài liệu đang xử lý
        P->>R: GET /api/t/knowledge/documents
        R-->>P: trạng thái + giai đoạn + số lần thử
    end
    W->>DB: nhận việc (FOR UPDATE SKIP LOCKED)
    W->>W: bóc chữ → chia 14 đoạn
    W->>G: nhúng 14 đoạn (≤ 90 đoạn/phút)
    W->>DB: ghi đoạn + véc-tơ → KÍCH HOẠT (một giao dịch)
    W->>O: báo tổng số đoạn cho màn giám sát nền tảng
    P-->>A: "Đã dùng được" — bảng ngừng hỏi lại
```

| Chặng | Việc cụ thể |
|---|---|
| Giao diện kiểm sớm | Đọc byte đầu (`%PDF-`, `PK…` + `word/document.xml`…) để báo lỗi ngay — **chỉ để tiện**, máy chủ kiểm lại |
| Gửi | `FormData` gồm `file` + `meta` (JSON); thanh tiến trình theo byte đã gửi; nhiều tệp gửi **lần lượt**, tệp lỗi không chặn tệp khác |
| rag-service nhận | Kiểm lại loại tệp theo nội dung, giới hạn gói; lưu tệp; trả **202** ngay |
| Giao diện theo dõi | TanStack Query `refetchInterval`: còn tài liệu bận → hỏi lại mỗi **5 giây**; xong hết → **ngừng** |
| Bộ chạy nền | 5 giai đoạn, mỗi giai đoạn ghi vào CSDL ngay → mỗi lần hỏi lại đều thấy tiến trình thật |
| Kích hoạt | Một giao dịch: tệp mới thành tệp đang phục vụ, tệp cũ bị xoá — câu hỏi trong lúc đó vẫn dùng tệp cũ |

**Lỗi khi tải:**

| Tình huống | Người dùng thấy |
|---|---|
| Đổi đuôi `video.mp4` → `video.pdf` | Báo ngay ở giao diện: tệp không hợp lệ, loại thật khác đuôi |
| PDF bản quét | Tải lên được, nhưng sau vài giây bảng báo *"Tệp … là bản quét ảnh, Hệ thống không đọc được chữ…"*, không thử lại |
| Kho chạm trần số đoạn của gói | *"Kho tri thức đã dùng …/… đoạn của gói … cần thêm khoảng … đoạn…"* |
| Gemini quá tải | Bảng hiện "đang chờ thử lại lúc HH:mm", lần thử 2/3 |
| Khoá Gemini hết hạn mức ngày | Tệp chờ tới giờ Gemini hẹn, **không** bị trừ lần thử |

📂 Xem code: [KnowledgeUploadPage.tsx](../../sflow-frontend/src/features/assistant/pages/KnowledgeUploadPage.tsx) · [lib/knowledge/fileRules.ts](../../sflow-frontend/src/lib/knowledge/fileRules.ts) · [knowledgeQueries.ts](../../sflow-frontend/src/features/assistant/api/knowledgeQueries.ts) · [sflow-rag/.../indexing/](../../sflow-rag/src/sflow_rag/indexing)

---

## 5. Hai chế độ chạy để demo

| Chế độ | Lệnh | Khi nào dùng |
|---|---|---|
| **Mock** — không máy chủ | `npm run dev` trong `sflow-frontend/` | Demo giao diện khi không có mạng; bộ mock mô phỏng chia đoạn, tìm theo từ, lọc phạm vi, `[n]` — **không** gọi mô hình thật |
| **rag-service + BE giả lập** | Trong `sflow-rag/`: chạy `dev.be_stub.app` (cổng 9000) và `sflow_rag.main` (cổng 8086); trong `sflow-frontend/`: `VITE_DEV_PROXY_TARGET=http://127.0.0.1:9000 npx vite --mode http` | Demo trợ lý thật (Gemini thật hoặc bộ giả) mà không cần service Java |
| **Bản chạy thật** | `https://sflow.io.vn/t/<mã>/login` | Demo đầy đủ — phụ thuộc cụm trên laptop thành viên backend đang bật và khoá Gemini còn hạn mức |

Cổng dev `dev/be_stub/fe_gateway.py` trả vài điểm cuối khung giao diện cần (đăng nhập **không kiểm mật khẩu**, `/me`, cây đơn vị…) rồi chuyển nguyên `/api/t/ai/**`, `/api/t/knowledge/**` sang rag-service.

📂 Xem code: [dev/be_stub/fe_gateway.py](../../sflow-rag/dev/be_stub/fe_gateway.py)

---

## 6. Ai chịu trách nhiệm gì — bảng để trả lời "cái này ở FE hay BE?"

| Việc | Giao diện | rag-service | Service Java |
|---|---|---|---|
| Ẩn / hiện menu trợ lý theo quyền và gói | ✔ (chỉ để tiện) | Kiểm lại thật | — |
| Kiểm độ dài câu hỏi, loại tệp | ✔ báo sớm | ✔ kiểm thật | — |
| Biết người hỏi là ai, doanh nghiệp nào | — | ✔ từ JWT | ✔ ký JWT (auth-service) |
| Hồ sơ quyền, chuỗi đơn vị | — | Đọc, đệm 30 s | ✔ tính (org-service) |
| Lượt hỏi tháng | Hiện, cảnh báo 90 % | Giữ chỗ / hoàn | ✔ bộ đếm nguyên tử (org-service) |
| Lọc tài liệu theo phạm vi đọc | — | ✔ trong câu SQL | — |
| Gọi Gemini, kiểm trích dẫn | — | ✔ | — |
| Tra đơn của người hỏi | Liên kết mã đơn | Gọi API bằng JWT người hỏi | ✔ kiểm quyền xem đơn (ticket-service) |
| Hiện câu trả lời an toàn | ✔ tự dựng, không HTML | Lọc ảnh / liên kết | — |
| Mở PDF đúng trang | ✔ Blob URL + `#page=n` | Trả tệp gốc nếu còn quyền | — |

---

## ❓ Hội đồng có thể hỏi

**1. Kể trọn một câu hỏi từ lúc bấm Enter.**
> Trang kiểm độ dài rồi gọi hook → cổng → bộ HTTP gắn JWT → Cloudflare, Traefik đưa `/api/t/ai/**` tới rag-service → rag-service kiểm JWT lấy mã doanh nghiệp, hỏi org-service hồ sơ quyền và giữ chỗ 1 lượt → ghi câu hỏi → nhúng, một câu SQL lọc phạm vi rồi xếp hạng → Gemini trả lời kèm `[n]` → hậu kiểm trích dẫn → lưu kèm bản chụp nguồn → trả về một lần → giao diện biến `[n]` thành nút mở nguồn.

**2. Vì sao giao diện gọi thẳng rag-service, không qua service Java?**
> Đỡ một chặng chuyển tiếp; rag-service tự kiểm JWT bằng cùng khoá. Service Java không cần biết gì về trợ lý — trợ lý là "lá" trong đồ thị phụ thuộc, hỏng thì phần đơn từ vẫn chạy.

**3. Gemini sập giữa chừng thì người dùng mất gì?**
> Không mất gì: câu hỏi đã lưu trước, lượt được hoàn, giao diện hiện nút *Gửi lại*; gửi lại thì câu cũ bỏ dở bị xoá để không lặp.

**4. Giao diện có tự lọc tài liệu theo quyền không?**
> Không. Giao diện chỉ ẩn menu cho tiện. Lọc thật nằm trong câu SQL của rag-service, theo hồ sơ quyền lấy từ org-service. Gõ thẳng địa chỉ hay gọi API bằng công cụ khác cũng không vượt được.

**5. Trạng thái đánh chỉ mục cập nhật lên màn hình kiểu gì, sao không dùng WebSocket?**
> Hỏi lại mỗi 5 giây khi còn tài liệu bận, tự dừng khi xong. Người quản lý kho ít, việc đánh chỉ mục kéo dài vài phút — hỏi vòng đủ mượt, không cần thêm kênh kết nối dài qua Traefik và Cloudflare Tunnel.

