# Chương 14 — Gợi ý tài liệu liên quan khi soạn / xem đơn

> Mức ưu tiên **Should**. Đã có trong mã và giao diện; trên bản chạy thật, backend đã trả đủ thông tin lĩnh vực của mẫu đơn nên gợi ý theo đơn chạy được.

## ⚡ Đọc nhanh

- Soạn hoặc xem một đơn thì bên cạnh hiện tối đa **3 tài liệu** liên quan, mỗi tài liệu một đoạn trích — người dùng không phải hỏi.
- Đây là **tìm kiếm ngữ nghĩa thuần**: chỉ nhúng câu tìm và lấy đoạn gần nhất, **không gọi mô hình trả lời**, **không tính lượt**.
- Câu tìm ghép từ **tên mẫu đơn + lĩnh vực + tên bước** do quản trị đặt — không bao giờ từ chữ người dùng nhập.
- Dùng lại **đúng hàm `search()`** có lọc quyền và ngưỡng 0,75 — mỗi người chỉ thấy tài liệu mình được đọc.
- Rag lỗi thì khối trống, **không làm hỏng trang đơn**.
- Véc-tơ câu tìm **đệm 1 ngày** theo doanh nghiệp, mẫu đơn, bước, phiên bản chỉ mục.

---

## 📘 Kiến thức nền

**Tìm kiếm ngữ nghĩa** (semantic search) là nửa đầu của RAG — nhúng câu tìm, lấy đoạn gần nhất — không có nửa sau (mô hình sinh câu trả lời). Kết quả là **danh sách đoạn trích**, người dùng tự đọc.

> 💡 **Ví dụ đời thường:** soạn *đơn xin nghỉ phép* thì bên cạnh hiện sẵn *Quy chế nghỉ phép · Điều 7 · Thủ tục đăng ký* — giống hiệu sách đặt "sách liên quan" cạnh cuốn bạn đang cầm.

---

## 🔧 Trong SFLOW

### 1. Ở đâu, gọi gì

| Trang giao diện | Gọi | Câu tìm ghép từ |
|---|---|---|
| Soạn đơn | `GET /api/t/ai/related-documents?formId=11` | tên mẫu đơn + tên lĩnh vực |
| Chi tiết đơn | `GET /api/t/ai/related-documents?ticketId=1` | tên mẫu đơn + lĩnh vực + **tên bước đang xử lý** (chỉ khi đơn đang chờ) |

Khối hiển thị dùng chung ở giao diện; quyền cần: hỏi trợ lý (`KNOWLEDGE_QUERY`).

📂 Xem code giao diện: [RelatedDocumentsPanel.tsx](../../../sflow-frontend/src/components/knowledge/RelatedDocumentsPanel.tsx)

### 2. Luồng

```mermaid
flowchart LR
    A["formId hoặc ticketId"] --> B["Hỏi ticket-service: mẫu đơn / chi tiết đơn<br/>bằng mã thông báo người gọi<br/>không thấy → 404"]
    B --> C["Câu tìm = tên mẫu đơn<br/>+ lĩnh vực + tên bước"]
    C --> D{"Véc-tơ có trong đệm?"}
    D -->|có| F
    D -->|không| E["Nhúng câu tìm, đệm 1 ngày"]
    E -->|lỗi| Z["[] — không làm hỏng trang đơn"]
    E --> F["search(): lọc phạm vi, ngưỡng 0,75<br/>mỗi tài liệu 1 đoạn, ≤ 3"]
    F --> G["Đoạn trích + câu tô sáng"]
```

> 💡 **Ví dụ:** đơn *"Đề nghị nghỉ phép"*, lĩnh vực *"Nhân sự"*, đang ở bước *"Trưởng đơn vị duyệt"* → câu tìm `Đề nghị nghỉ phép Nhân sự Trưởng đơn vị duyệt` → khối hiện:
> - *Quy chế nghỉ phép* · Chương III › Điều 7. Thủ tục đăng ký nghỉ — câu tô sáng *"…gửi đơn cho trưởng đơn vị duyệt trước ít nhất 03 ngày làm việc"*
> - *Sổ tay nhân viên* · Mục 2.3 …

📂 Xem code: [chat/related.py](../../../sflow-rag/src/sflow_rag/chat/related.py)

> 🔗 **Phía backend:** `rag-service` lấy tên mẫu đơn, lĩnh vực, bước từ `ticket-service` (`GET /api/tickets/{id}`, `GET /api/tickets/form-catalog/{formId}`) bằng **mã thông báo của người đang xem** → người không xem được đơn thì cũng không có gợi ý (404). Ngược lại, ticket-service **không** gọi rag-service — giao diện gọi thẳng, nên trợ lý vẫn là "lá" trong đồ thị phụ thuộc.

### 3. Vì sao không dùng chữ người dùng nhập

Câu tìm chỉ gồm **tên do quản trị đặt**. Ba lý do:
1. **Không có đường tiêm lệnh**: nội dung đơn do người gửi nhập, có thể chứa bất cứ gì.
2. **Đệm được**: mọi đơn cùng mẫu, cùng bước có cùng câu tìm → một véc-tơ dùng cho tất cả.
3. **Riêng tư**: nội dung đơn (lý do nghỉ, số tiền…) không bị gửi tới Google chỉ để gợi ý tài liệu.

### 4. Đệm véc-tơ 1 ngày

Khoá đệm gồm: **mã doanh nghiệp** · mã mẫu đơn · băm tên bước · **phiên bản chỉ mục**.

> 💡 **Ví dụ khoá:** `rag:related-vector:minhlong:NGHI_PHEP:3f1c9a0b2d4e5f67:gemini-embedding-2@768/c1`
> - Mã doanh nghiệp đứng đầu → không lẫn giữa hai doanh nghiệp.
> - Tên bước băm ngắn → khoá không có dấu cách, dấu tiếng Việt.
> - Có phiên bản chỉ mục → đổi mô hình nhúng thì đệm cũ tự hết dùng được.

Khoá **không** có id người dùng — đúng, vì thứ được đệm chỉ là **véc-tơ của câu tìm**, không phải kết quả. Kết quả luôn tìm lại theo **phạm vi đọc của từng người**.

### 5. Mỗi tài liệu một đoạn, tối đa 3, trong phạm vi đọc

```python
# sflow-rag/src/sflow_rag/retrieval/retriever.py — nearest_per_document (rút gọn)
best_by_document: dict[int, AuthorizedChunk] = {}
for chunk in search(connection, reader_scope(profile), query):     # cùng hàm search() có lọc quyền
    if chunk.similarity < self._settings.min_similarity:
        break                                                      # đã sắp giảm dần, dưới ngưỡng thì dừng
    best_by_document.setdefault(chunk.document_id, chunk)          # đoạn đầu tiên = gần nhất của tài liệu đó
    if len(best_by_document) == max_documents:
        break
return list(best_by_document.values())
```

| Điểm | Ý nghĩa |
|---|---|
| Dùng lại `search()` | Lọc phạm vi, bỏ đoạn gắn cờ, đúng phiên bản (chương 08) — không có đường tắt nào bỏ qua phân quyền |
| Cùng ngưỡng 0,75 | Không có tài liệu đủ gần thì khối trống, không gợi ý bừa |
| `setdefault` theo tài liệu | 3 gợi ý là **3 tài liệu khác nhau**, không phải 3 đoạn của cùng một quy chế |

Câu tô sáng: câu trong đoạn chung **≥ 2 từ** với câu tìm (câu tìm ngắn nên ngưỡng thấp hơn mức 3 từ của trích dẫn trả lời).

### 6. Chi phí và lỗi

| | Tài liệu liên quan | Hỏi trợ lý |
|---|---|---|
| Gọi mô hình trả lời | **Không** | Có |
| Lượt nhúng | 1 (0 nếu đã đệm) | 1–2 |
| Tính lượt tháng | **Không** | 1 |
| Trần ngày (khoá nền tảng) | Kiểm còn ≥ 1 chỗ, đếm 1 lượt | Kiểm còn ≥ 2 chỗ |
| Dịch vụ nhúng lỗi / hết hạn mức ngày | Trả `[]` — khối chỉ là gợi ý | Báo lỗi (503 / 429) |

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án loại | Lý do |
|---|---|
| Quản trị tự gắn tài liệu vào từng mẫu đơn / bước | Tốn công, dễ quên cập nhật khi thêm tài liệu mới |
| Để mô hình tóm tắt tài liệu liên quan | Tốn lượt trả lời mỗi lần mở trang đơn |
| Dùng nội dung đơn làm câu tìm | Lộ dữ liệu đơn ra ngoài, không đệm được, có đường tiêm lệnh |
| ticket-service gọi rag-service để nhúng kết quả vào chi tiết đơn | Tạo phụ thuộc ngược; rag lỗi thì trang đơn lỗi |

---

## ❓ Hội đồng có thể hỏi

**1. Khối này có lộ tài liệu người xem không được đọc không?**
> Không. Nó gọi đúng hàm `search()` với phạm vi đọc của người đang xem. Thứ được đệm chung chỉ là véc-tơ câu tìm, không phải kết quả.

**2. Sao không tính lượt hỏi?**
> Không gọi mô hình trả lời — chỉ một lượt nhúng, thường lấy từ đệm. Vẫn đếm vào trần ngày và ghi nhật ký lượt gọi để không ai lạm dụng hạn mức chung.

**3. Rag-service hỏng thì trang soạn đơn có hỏng không?**
> Không. Dịch vụ nhúng lỗi thì trả danh sách rỗng; giao diện gọi khối này riêng. ticket-service cũng không gọi rag-service.

**4. Cùng mẫu đơn mà mỗi người thấy gợi ý khác nhau được không?**
> Được, và đúng ý đồ: véc-tơ câu tìm giống nhau, nhưng tập đoạn được tìm khác theo phạm vi đọc. Nhân viên Phòng Nhân sự thấy *Quy chế lương thưởng*; nhân viên sản xuất thì không.

---

## 📂 Nguồn trong code

- Luồng chính: [chat/related.py](../../../sflow-rag/src/sflow_rag/chat/related.py)
- Mỗi tài liệu một đoạn: [retrieval/retriever.py](../../../sflow-rag/src/sflow_rag/retrieval/retriever.py)
- Đoạn trích, tô sáng: [chat/snapshot.py](../../../sflow-rag/src/sflow_rag/chat/snapshot.py)
- Giao diện: [components/knowledge/](../../../sflow-frontend/src/components/knowledge)
