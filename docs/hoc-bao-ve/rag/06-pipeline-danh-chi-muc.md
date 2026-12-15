# Chương 06 — Quy trình đánh chỉ mục

## ⚡ Đọc nhanh

- Tải tài liệu lên trả **202** ngay; **bộ chạy nền** làm 5 giai đoạn: **bóc chữ → chia đoạn → nhúng → ghi chỉ mục → kích hoạt**. Mỗi giai đoạn ghi vào CSDL để giao diện thấy tiến trình.
- **Hàng đợi chính là bảng `knowledge_files`** với `FOR UPDATE SKIP LOCKED` — bền, cùng giao dịch với dữ liệu, tự cô lập theo doanh nghiệp, không cần Kafka/Redpanda.
- Lỗi **cố định** (bản quét, tệp hỏng, vượt trần) thất bại luôn; lỗi **tạm thời** thử lại sau **1 rồi 5 phút, tối đa 3 lần**.
- Khoá Gemini **hết hạn mức ngày** → tệp chờ đúng giờ Gemini hẹn, **không tính** lần thử.
- **Kích hoạt trong một giao dịch**: tệp cũ phục vụ tới phút cuối, không có lúc nào nửa cũ nửa mới.
- Giới hạn tốc độ đếm **theo đoạn**, dùng chung qua Redis; nội dung không đổi thì không nhúng lại.

---

## 📘 Kiến thức nền

### Việc chạy nền và hàng đợi bền

Nhúng một PDF 50 trang tốn khoảng 2 phút với Gemini gói miễn phí. Không thể bắt người tải lên chờ trong một yêu cầu HTTP. Nên:
1. Điểm cuối tải lên **lưu tệp, ghi một dòng "chờ xử lý"** rồi trả ngay `202 Accepted`.
2. Một **bộ chạy nền** lấy việc ra làm.

"Bền" nghĩa là tiến trình tắt giữa chừng thì việc **không mất** — khởi động lại vẫn thấy dòng đang chờ.

### `SELECT … FOR UPDATE SKIP LOCKED`

Nhiều luồng cùng lấy việc từ một bảng; cần bảo đảm **hai luồng không nhận cùng một việc**. `FOR UPDATE` khoá dòng vừa chọn; `SKIP LOCKED` bảo luồng khác **bỏ qua** dòng đang bị khoá và lấy dòng kế, thay vì đứng chờ.

> 💡 **Ví dụ đời thường:** quầy lấy số ở ngân hàng. Mỗi giao dịch viên bấm gọi số kế tiếp; số đã có người gọi thì người sau tự nhảy sang số sau, không ai phải đứng chờ người kia.

### Lỗi cố định và lỗi tạm thời

- **Cố định**: thử lại bao nhiêu lần cũng vậy — tệp hỏng, bản quét, vượt trần số đoạn.
- **Tạm thời**: lát nữa có thể ổn — Gemini quá tải (429), hết giờ chờ, CSDL mất kết nối.

Thử lại lỗi cố định là phí công; bỏ cuộc ngay với lỗi tạm thời thì mất việc oan.

---

## 🔧 Trong SFLOW

### 1. Tổng quan dòng chảy

```mermaid
flowchart TB
    U["Tải tài liệu lên"] --> CK["Kiểm tệp theo nội dung"]
    CK --> ROW["Lưu tệp + ghi dòng knowledge_files<br/>status = UPLOADED"]
    ROW --> R202["Trả 202 + đánh thức bộ chạy nền"]
    R202 -.-> CL["Nhận việc: FOR UPDATE SKIP LOCKED<br/>→ PROCESSING, lần thử + 1"]
    CL --> E1["① bóc chữ"] --> E2["② chia đoạn + kiểm trần số đoạn"]
    E2 --> RU{"Nội dung giống hệt<br/>tệp đang phục vụ?"}
    RU -->|có| E4C["④ chép đoạn + véc-tơ cũ"]
    RU -->|không| E3["③ nhúng theo lô 20 đoạn<br/>≤ 90 đoạn/phút"]
    E3 --> E4["④ ghi knowledge_chunks"]
    E4C --> E5
    E4 --> E5["⑤ KÍCH HOẠT — một giao dịch"]
    E5 --> OK["INDEXED"]
    E1 & E2 -->|lỗi cố định| F["FAILED"]
    E3 -->|lỗi tạm thời| RT{"lần thử < 3?"}
    RT -->|có| BACK["UPLOADED, chờ 1 / 5 phút"]
    RT -->|không| FX["FAILED · hết lượt thử"]
    E3 -->|hết hạn mức ngày| DQ["UPLOADED, chờ tới giờ Gemini hẹn<br/>không tính lần thử"]
```

Giao diện kho tri thức hỏi lại mỗi 5 giây và hiện: trạng thái (chờ / đang xử lý / đã dùng được / thất bại) + giai đoạn đang chạy + lịch sử từng lần thử.

### 2. Hàng đợi chính là bảng `knowledge_files`

Mỗi dòng có `status = 'UPLOADED'` là **một việc**. Đoạn này nhận việc kế tiếp:

```sql
-- sflow-rag/src/sflow_rag/indexing/queue.py — CLAIM_SQL (rút gọn)
WITH next_file AS (
  SELECT id FROM knowledge_files
  WHERE status = 'UPLOADED' AND (next_attempt_at IS NULL OR next_attempt_at <= now())   -- đã tới lượt
  ORDER BY created_at, id                                                                -- chờ lâu nhất trước
  LIMIT 1
  FOR UPDATE SKIP LOCKED                                                                 -- dòng đang khoá → lấy dòng kế
)
UPDATE knowledge_files AS f
SET status = 'PROCESSING', claimed_at = now(), attempt_count = f.attempt_count + 1
FROM next_file WHERE f.id = next_file.id
RETURNING f.id, f.document_id, f.generation, f.attempt_count
```

- Nhận việc xong **xác nhận giao dịch ngay** rồi mới xử lý — xử lý kéo dài nhiều phút, không được giữ khoá dòng suốt thời gian đó.
- **Việc bị bỏ dở** (tiến trình tắt, treo) được xếp lại: lúc khởi động (mọi dòng `PROCESSING`) và khi quét định kỳ (dòng nhận quá 15 phút). Lần bị cắt ngang **vẫn tính một lần thử** — nếu không, một tệp làm sập tiến trình sẽ bị xử lý lại mãi.
- **Mỗi doanh nghiệp một hàng đợi riêng**, vì bảng nằm trong CSDL riêng của từng doanh nghiệp.

📂 Xem code: [indexing/queue.py](../../../sflow-rag/src/sflow_rag/indexing/queue.py)

### 3. Bộ chạy nền

| Thông số | Giá trị |
|---|---|
| Số luồng xử lý | 2 |
| Quét định kỳ | 2 phút |
| Coi là bỏ dở sau | 15 phút |

- Mỗi doanh nghiệp **tối đa một luồng** cùng lúc — một doanh nghiệp tải 30 tệp không chiếm hết hai luồng của mọi doanh nghiệp khác.
- Tải lên xong, điểm cuối **đánh thức** bộ chạy nền ngay, không đợi tới lần quét.
- Lần quét định kỳ hỏi org-service danh sách doanh nghiệp có trợ lý, rồi đánh dấu tất cả là "có thể có việc" — nhờ vậy việc hẹn thử lại vẫn được nhặt.

> 💡 **Ví dụ:** doanh nghiệp A tải 30 tệp cùng lúc, doanh nghiệp B tải 1 tệp sau đó. Luồng 1 làm lần lượt 30 tệp của A; luồng 2 rảnh nên nhận ngay tệp của B — B không phải chờ A xong.

📂 Xem code: [indexing/worker.py](../../../sflow-rag/src/sflow_rag/indexing/worker.py)

### 4. Năm giai đoạn

| Giai đoạn | Làm gì | Lỗi có thể gặp |
|---|---|---|
| ① Bóc chữ | Đọc tệp gốc, bóc khối có cấu trúc (chương 05) | Bản quét · tệp hỏng · quá 300 trang → **cố định** |
| ② Chia đoạn | Chia đoạn; kiểm **trần số đoạn** của gói: đoạn đang dùng (trừ chính tài liệu đang thay) + đoạn mới ≤ trần | Vượt trần → **cố định**, giao diện báo *"Kho tri thức đã dùng …/… đoạn… cần thêm khoảng … đoạn"* (MSG-121) |
| ③ Nhúng | Nhúng theo lô 20 đoạn; mỗi lô ghi một dòng nhật ký lượt gọi. Bỏ qua nếu dùng lại được véc-tơ cũ | Gemini 429 / quá giờ / 5xx → **tạm thời** |
| ④ Ghi chỉ mục | Ghi đoạn + véc-tơ + phiên bản chỉ mục (hoặc chép từ tệp cũ) | CSDL lỗi → tạm thời |
| ⑤ Kích hoạt | **Một giao dịch**: tệp mới thành tệp đang phục vụ, tệp cũ bị xoá (mục 6) | — |

Trần số đoạn theo gói: Cơ bản **0** (không có trợ lý) · Nâng cao **5.000** · Doanh nghiệp **20.000**. Trần áp cả khi doanh nghiệp dùng khoá Gemini riêng.

📂 Xem code: [indexing/pipeline.py](../../../sflow-rag/src/sflow_rag/indexing/pipeline.py)

### 5. Ba loại lỗi và lịch thử lại

Đoạn này quyết định làm gì với từng loại lỗi:

```python
# sflow-rag/src/sflow_rag/indexing/pipeline.py — IndexingPipeline.__call__ (rút gọn)
try:
    self._run_stages(tenant_code, job, progress)
except IndexingFailedError as failure:
    self._fail(tenant_code, job, progress, failure)                  # cố định: thất bại luôn
except LlmTemporaryError as error:
    if error.daily_quota:
        self._wait_for_quota(tenant_code, job, progress, error)      # hết hạn mức NGÀY: chờ đúng giờ hẹn
    else:
        self._retry_later(tenant_code, job, progress, str(error))    # tạm thời: hẹn 1 / 5 phút
except Exception as error:
    logger.exception(...)                                            # lỗi bất ngờ cũng tính một lần thử
    self._retry_later(tenant_code, job, progress, str(error))
```

| Loại | Làm gì | Tính lần thử? |
|---|---|---|
| Cố định | `FAILED` ngay, ghi lý do | — |
| Tạm thời | Lần thử < 3 → về hàng đợi, chờ **1 phút** (sau lần 1) / **5 phút** (sau lần 2). Lần 3 vẫn lỗi → `FAILED`, lý do *hết lượt thử* | Có (tối đa 3) |
| **Hết hạn mức ngày** của khoá Gemini | Về hàng đợi, chờ **đúng giờ Gemini hẹn** (không có giờ hẹn thì 1 giờ, tối đa 25 giờ) | **Không** — tệp không có lỗi gì, chỉ phải chờ |
| Lỗi bất ngờ | Như tạm thời, kèm ghi nhật ký đầy đủ | Có |

> 💡 **Ví dụ vì sao cần nhánh "hết hạn mức ngày":** nếu coi hết hạn mức ngày như lỗi tạm thời, khoá hết lượt lúc 10 giờ sáng thì tệp thử lại sau 1 phút, rồi 5 phút — cả ba lần đều gặp cùng lỗi → tệp **thất bại oan** dù không có gì sai. Có nhánh riêng: Gemini báo "mở lại lúc 15:00" → tệp chờ tới 15:00, lần thử không bị trừ, chạy tiếp bình thường.

**Hai lớp thử lại khác nhau:**

| Lớp | Khi nào | Bao lâu |
|---|---|---|
| Lùi ngắn trong cùng lần thử | Một lô bị 429 vì giới hạn **phút** | 2 rồi 4 giây, gọi lại đúng lô đó (không lùi khi đã biết là hết hạn mức **ngày** — lùi vài giây cũng vô ích) |
| Hẹn thử lại | Hết lùi ngắn mà vẫn lỗi, hoặc lỗi tạm thời khác | 1 rồi 5 phút |

**Chi tiết dễ hỏi:** dịch vụ từ chối hẳn (khoá sai, tên mô hình sai) thì pipeline **vẫn coi là tạm thời** và cho thử lại — vì đó là lỗi cấu hình người quản trị sửa được; với khoá riêng còn ghi nhật ký hoạt động để quản trị biết.

### 6. Kích hoạt trong một giao dịch — tệp cũ phục vụ tới phút cuối

```python
# sflow-rag/src/sflow_rag/indexing/store.py — activate (rút gọn)
old_urls = DELETE FROM knowledge_files WHERE document_id = %s AND id <> %s RETURNING file_url
                                             # ON DELETE CASCADE xoá luôn đoạn của tệp cũ
UPDATE knowledge_files SET status = 'INDEXED', index_version = %s, chunk_count = %s WHERE id = %s
UPDATE knowledge_documents SET active_file_id = %s, status = 'INDEXED' WHERE id = %s
return old_urls                              # tệp gốc cũ chỉ xoá khỏi đĩa SAU khi giao dịch xác nhận
```

Câu SQL tìm kiếm chỉ lấy đoạn có `d.active_file_id = c.file_id` (chương 08). Vì vậy:
- **trong lúc** nhúng tệp mới (có thể nhiều phút), mọi câu hỏi vẫn trả lời bằng tệp cũ;
- **ngay khi** giao dịch xác nhận, mọi câu hỏi chuyển sang tệp mới.

Không có lúc nào thấy nửa cũ nửa mới, cũng không có lúc nào trống.

> 💡 **Ví dụ:** quản trị thay *Quy chế nghỉ phép* (14 → 15 ngày). Trong 2 phút nhúng, nhân viên hỏi vẫn nhận "14 ngày [1]". Ngay sau khi kích hoạt, câu hỏi kế tiếp nhận "15 ngày [1]".

📂 Xem code: [indexing/store.py](../../../sflow-rag/src/sflow_rag/indexing/store.py)

### 7. Thế hệ tệp và "mỗi tài liệu tối đa một tệp đang chờ"

- **Tài liệu** (`knowledge_documents`) là thứ người dùng thấy: tên, phạm vi đọc.
- **Tệp** (`knowledge_files`) là một lần tải lên của tài liệu đó. Thay tệp tạo **dòng tệp mới**, thế hệ = lớn nhất + 1.
- Trích dẫn lưu thế hệ tệp → mở lại câu trả lời cũ thì biết nguồn đã bị thay hay chưa.

Ràng buộc trong lược đồ:

```sql
pending_document_id BIGINT GENERATED ALWAYS AS (CASE WHEN status <> 'INDEXED' THEN document_id END) STORED,
CONSTRAINT uq_knowledge_files_pending UNIQUE (pending_document_id),
```

Cột sinh bằng `document_id` khi tệp **chưa** dùng được, ngược lại là `NULL`. PostgreSQL cho nhiều `NULL` trong cột UNIQUE → nghĩa là **mỗi tài liệu tối đa một tệp đang chờ hoặc đang xử lý**. Thay tệp lần nữa khi bản trước còn chờ → 409. Luật ép ngay trong CSDL, không phụ thuộc mã kiểm trước.

### 8. Dùng lại véc-tơ khi nội dung không đổi

Lúc tải lên tính mã băm SHA-256 của nội dung. Ở giai đoạn ③: nếu mã băm **trùng** tệp đang phục vụ và phiên bản chỉ mục chưa đổi → chép đoạn và véc-tơ cũ bằng một câu `INSERT … SELECT`, **không tốn lượt Gemini nào**.

> 💡 **Ví dụ:** quản trị lỡ tải lại đúng tệp cũ, hoặc bấm *Đánh chỉ mục lại* khi chưa đổi mô hình → xong trong vài trăm mili-giây, 0 lượt nhúng. Tính chất này gọi là **idempotent**: làm lại không thêm chi phí, không khác kết quả.

### 9. Giới hạn tốc độ đếm theo đoạn

Khảo sát Gemini gói miễn phí: dịch vụ nhúng giới hạn **100 lượt mỗi phút**, và **mỗi đoạn trong một lô tính một lượt** — gửi lô 20 đoạn thì 5 lô là hết phút. Vì vậy bộ giới hạn đếm **số đoạn**, mặc định **90 đoạn/phút** (chừa khoảng an toàn).

```python
# sflow-rag/src/sflow_rag/llm/rate_limit.py — MinuteRateLimiter.acquire (rút gọn)
wanted = min(units, self._per_minute)            # lô lớn hơn cả hạn mức thì tính bằng hạn mức
while True:
    minute = int(now // 60)                      # cửa sổ cố định theo phút
    count = self._cache.increment(f"rate:{self._name}:{minute}", COUNTER_TTL_SECONDS, wanted)   # Redis INCRBY
    if count is None or count <= self._per_minute:
        return                                   # còn chỗ (Redis hỏng thì cho qua)
    self._sleep((minute + 1) * 60 - now)         # ngủ tới đầu phút sau
```

- Bộ đếm trên **Redis** → mọi bản sao `rag-service` dùng chung một hạn mức.
- Chỉ áp cho **khoá nền tảng**. Doanh nghiệp có khoá riêng có hạn mức riêng ở Google.

Số đo: PDF 50 trang mất **120,1 giây** (chỉ tiêu ≤ 4 phút — NFR-56). Hầu hết thời gian là chờ hạn mức phút.

📂 Xem code: [llm/rate_limit.py](../../../sflow-rag/src/sflow_rag/llm/rate_limit.py)

### 10. Vòng đời trạng thái của một tệp

```mermaid
stateDiagram-v2
    [*] --> UPLOADED: tải lên (202)
    UPLOADED --> PROCESSING: nhận việc (lần thử + 1)
    PROCESSING --> INDEXED: kích hoạt xong
    PROCESSING --> FAILED: lỗi cố định
    PROCESSING --> UPLOADED: lỗi tạm thời, còn lượt (chờ 1 / 5 phút)
    PROCESSING --> UPLOADED: hết hạn mức ngày (chờ giờ hẹn, hoàn lần thử)
    PROCESSING --> FAILED: lỗi tạm thời ở lần 3
    PROCESSING --> UPLOADED: bị bỏ dở > 15 phút / khởi động lại
    FAILED --> UPLOADED: quản trị bấm đánh chỉ mục lại (bản quét thì không)
    INDEXED --> [*]: bị thay bằng tệp mới / xoá tài liệu
```

Kiểm bằng PostgreSQL thật + bộ nhúng giả; tốc độ nhúng đo với Gemini thật. Trên bản chạy thật `sflow.io.vn`, tài liệu đã được đánh chỉ mục bằng Gemini thật.

> 🔗 **Phía backend:** sau khi kích hoạt, `rag-service` báo tổng số đoạn cho `org-service` (`PUT /internal/tenants/{mã}/usage/knowledge-chunks`) để màn giám sát của quản trị nền tảng hiện mức dùng. Dung lượng tệp tri thức được `ticket-service` hỏi qua `/internal/storage/knowledge-files` khi tính chung dung lượng gói.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án | Vì sao loại |
|---|---|
| Chạy nền kiểu "bắn rồi quên" (`BackgroundTasks`) | Tắt tiến trình là mất việc; không có thử lại, không có lịch sử |
| Một topic Redpanda / Kafka | Thêm hạ tầng; gửi tin xong mà ghi CSDL lỗi thì sao; mỗi doanh nghiệp một CSDL nên vẫn phải biết CSDL nào |
| Thư viện hàng đợi (Celery…) | Thêm phụ thuộc, tiến trình; bảng hàng đợi dùng chung, không nằm trong CSDL từng doanh nghiệp |

**Chọn bảng `knowledge_files` làm hàng đợi bền:** dòng việc và dữ liệu **cùng CSDL, cùng giao dịch**; cô lập có sẵn; giao diện đọc tiến trình bằng một câu `SELECT`.

**Đánh đổi:** bộ chạy nền phải quét định kỳ mọi doanh nghiệp có trợ lý — với hàng trăm doanh nghiệp thì tốn lượt kết nối. Chấp nhận ở quy mô đồ án (≥ 10 doanh nghiệp).

---

## ❓ Hội đồng có thể hỏi

**1. Tiến trình sập giữa lúc đang nhúng thì sao?**
> Dòng tệp vẫn ở `PROCESSING` trong CSDL. Khởi động lại, bộ chạy nền xếp lại mọi dòng `PROCESSING`: còn lượt thì về hàng đợi, hết lượt thì thất bại. Lần bị cắt ngang vẫn tính một lần thử, để một tệp gây sập không bị xử lý lại mãi.

**2. Hai bản sao `rag-service` có nhận trùng một việc không?**
> Không. Câu nhận việc dùng `FOR UPDATE SKIP LOCKED` rồi đổi ngay sang `PROCESSING` trong cùng câu lệnh, xác nhận trước khi xử lý. Bản sao kia bỏ qua dòng đang khoá. Hiện cụm chạy một bản sao, nhưng thiết kế không phụ thuộc điều đó.

**3. Đang thay tệp mà có người hỏi thì trả lời theo bản nào?**
> Theo bản cũ, tới đúng lúc giao dịch kích hoạt xác nhận; sau đó theo bản mới. Câu tìm chỉ lấy đoạn của tệp đang phục vụ, và bước kích hoạt đổi tệp đang phục vụ cùng lúc với xoá tệp cũ trong một giao dịch.

**4. Sao không dùng Kafka / Redpanda có sẵn trong cụm?**
> Hàng đợi bằng bảng cho ba thứ Redpanda không cho: cùng giao dịch với dữ liệu; tự cô lập theo doanh nghiệp; giao diện đọc trực tiếp tiến trình, số lần thử, lý do lỗi. Redpanda trong SFLOW chỉ dùng cho yêu cầu gửi thông báo.

**5. Gemini gói miễn phí chỉ 100 lượt/phút, tài liệu 300 trang thì sao?**
> Bộ giới hạn đếm theo **đoạn** trên Redis, tối đa 90 đoạn/phút. Tài liệu lớn chỉ chậm chứ không lỗi. 50 trang đo được 120 giây; 300 trang (≈ 900 đoạn) ước khoảng 10 phút — chưa đo bằng Gemini.

**6. Khoá Gemini hết hạn mức cả ngày thì tài liệu đang chờ có bị hỏng không?**
> Không. Gemini trả kèm thông tin "hết hạn mức theo ngày" và giờ hẹn gọi lại; pipeline hẹn tệp đúng giờ đó và **không trừ** lần thử, nên tệp không thành thất bại vì hết lượt. Tới giờ, tệp chạy tiếp bình thường.

**7. Tải lại đúng tệp cũ có tốn lượt nhúng không?**
> Không. Mã băm nội dung trùng tệp đang phục vụ và phiên bản chỉ mục chưa đổi → chép đoạn và véc-tơ cũ.

---

## 📂 Nguồn trong code

- Hàng đợi, bộ chạy nền, 5 giai đoạn, SQL: [indexing/](../../../sflow-rag/src/sflow_rag/indexing) (`queue.py`, `worker.py`, `pipeline.py`, `store.py`)
- Tải lên, thay tệp: [knowledge/](../../../sflow-rag/src/sflow_rag/knowledge) (`service.py`, `manage.py`, `api.py`)
- Giới hạn tốc độ: [llm/rate_limit.py](../../../sflow-rag/src/sflow_rag/llm/rate_limit.py)
- Kiểm thử: [tests/integration/test_indexing_pipeline.py](../../../sflow-rag/tests/integration/test_indexing_pipeline.py), [test_indexing_queue.py](../../../sflow-rag/tests/integration/test_indexing_queue.py)
