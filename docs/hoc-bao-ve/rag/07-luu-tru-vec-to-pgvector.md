# Chương 07 — Lưu trữ véc-tơ bằng pgvector

## ⚡ Đọc nhanh

- Kho véc-tơ chỉ là **một cột `vector(768)`** trong bảng `knowledge_chunks`, nằm **trong CSDL riêng** của từng doanh nghiệp.
- Chỉ mục **HNSW** cho tìm nhanh; khi tìm đặt `ef_search = 100` + **quét lặp** để bộ lọc quyền không làm hụt kết quả.
- Xoá / thay tài liệu → đoạn và véc-tơ đi theo **trong cùng giao dịch** (`ON DELETE CASCADE`).
- Mỗi đoạn ghi **phiên bản chỉ mục** (mô hình + số chiều + bộ chia đoạn) → không bao giờ so lẫn véc-tơ của hai mô hình.
- Chọn pgvector thay Qdrant/Pinecone: một kho, một giao dịch, một bản sao lưu, cô lập "miễn phí". Đo p95 vài chục mili-giây ở 20.000 đoạn.

---

## 📘 Kiến thức nền

### pgvector

Phần mở rộng (extension) của PostgreSQL, thêm:
- kiểu cột **`vector(n)`** — mảng n số thực;
- toán tử khoảng cách, trong đó **`<=>` = khoảng cách cô-sin** (1 − cô-sin);
- chỉ mục gần đúng **HNSW** (và IVFFlat).

Véc-tơ chỉ là một cột trong bảng, nên dùng được **mọi thứ của PostgreSQL**: giao dịch, khoá ngoại, `JOIN`, `WHERE`, sao lưu `pg_dump`.

### Lọc + HNSW: vấn đề "hụt kết quả" và quét lặp

HNSW trả ứng viên gần nhất **trước**, điều kiện `WHERE` áp **sau**.

> 💡 **Ví dụ:** `ef_search = 40` cho 40 ứng viên gần nhất, nhưng 38 cái thuộc tài liệu người hỏi không được đọc → còn 2, trong khi cần 20.
>
> **Quét lặp** (iterative scan, từ pgvector 0.8): chỉ mục **quét tiếp** tới khi đủ số dòng khớp `WHERE`. `relaxed_order` cho phép thứ tự hơi lệch để nhanh hơn; câu truy vấn tự sắp lại ở ngoài.

---

## 🔧 Trong SFLOW

### 1. Bảy bảng tri thức

```mermaid
erDiagram
    knowledge_documents ||--o{ knowledge_files : "các thế hệ tệp"
    knowledge_documents |o--o| knowledge_files : "active_file_id = tệp đang phục vụ"
    knowledge_files ||--o{ knowledge_chunks : "ON DELETE CASCADE"
    knowledge_files ||--o{ knowledge_index_runs : "lịch sử lần thử"
    chat_sessions ||--o{ chat_messages : "ON DELETE CASCADE"
    chat_messages |o--o{ llm_usage_logs : "lượt gọi mô hình"

    knowledge_documents {
        bigint id PK
        varchar scope_type "ALL | DEPARTMENT | ROLE"
        bigint scope_dept_id "chỉ lưu id"
        bigint active_file_id FK
    }
    knowledge_files {
        bigint id PK
        int generation
        varchar status
        smallint attempt_count "0-3"
    }
    knowledge_chunks {
        bigint id PK
        text content
        boolean flagged
        vector embedding "768 chiều, HNSW"
        varchar embedding_model "phiên bản chỉ mục"
    }
    chat_messages {
        bigint id PK
        text content
        jsonb sources "bản chụp nguồn"
    }
```

| Bảng | Chứa gì |
|---|---|
| `knowledge_documents` | Một tài liệu: tên, phạm vi đọc, trạng thái, tệp đang phục vụ |
| `knowledge_files` | Mỗi lần tải lên là một **thế hệ** tệp; trạng thái đánh chỉ mục, số lần thử |
| `knowledge_chunks` | Đoạn chữ + véc-tơ 768 chiều + vị trí (mục, trang) |
| `knowledge_index_runs` | Lịch sử từng lần thử đánh chỉ mục |
| `chat_sessions`, `chat_messages` | Phiên trò chuyện, câu hỏi, câu trả lời kèm bản chụp nguồn |
| `llm_usage_logs` | Mỗi lượt gọi Gemini: token, độ trễ, kết quả |

Bảng chính của phần véc-tơ:

```sql
-- sflow-rag/src/sflow_rag/migrations/sql/V1__knowledge.sql — knowledge_chunks (rút gọn)
CREATE TABLE knowledge_chunks (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  file_id BIGINT NOT NULL,
  seq INTEGER NOT NULL,
  section_path VARCHAR(500) NULL,          -- "Chương II › Điều 4" — hiện trong trích dẫn
  content TEXT NOT NULL,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,  -- đoạn giống lời ra lệnh — không bao giờ vào lời nhắc
  embedding VECTOR(768) NOT NULL,
  embedding_model VARCHAR(60) NOT NULL,    -- PHIÊN BẢN CHỈ MỤC, ví dụ gemini-embedding-2@768/c1
  search_text TSVECTOR GENERATED ALWAYS AS (to_tsvector('sflow_vi', content)) STORED,
  CONSTRAINT fk_knowledge_chunks_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE CASCADE
);
CREATE INDEX ix_knowledge_chunks_embedding ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ix_knowledge_chunks_search_text ON knowledge_chunks USING gin (search_text);
```

Năm điểm thiết kế đáng nói:
1. **Không cột `tenant_id`** — bảng nằm trong CSDL của từng doanh nghiệp (chương 04).
2. **Chỉ lưu id** đơn vị, vai trò, người dùng — không khoá ngoại sang bảng của service khác.
3. **`ON DELETE CASCADE`** từ tệp xuống đoạn: xoá tài liệu hay kích hoạt tệp mới thì đoạn cũ biến mất trong cùng giao dịch.
4. **Cột `embedding_model` thực chứa phiên bản chỉ mục** = mô hình + số chiều + phiên bản bộ chia đoạn. Câu tìm kiếm so cột này với phiên bản của véc-tơ câu hỏi → véc-tơ hai mô hình khác nhau không bao giờ bị so lẫn. (Tên cột gây hiểu nhầm một chút, nhưng không được sửa tệp migration đã chạy.)
5. **Cột sinh `search_text`**: PostgreSQL tự tính `tsvector` mỗi khi ghi — không thể quên cập nhật.

> 💡 **Ví dụ dung lượng:** 20.000 đoạn × 768 số × 4 byte ≈ **60 MB** véc-tơ cho doanh nghiệp gói lớn nhất. Đo thật 19.980 đoạn: bảng 168 MB, chỉ mục HNSW 78 MB.

📂 Xem code: [migrations/sql/V1__knowledge.sql](../../../sflow-rag/src/sflow_rag/migrations/sql/V1__knowledge.sql)

### 2. Chỉ mục HNSW và tham số

- **Dựng:** dùng mặc định pgvector `m = 16`, `ef_construction = 64`.
- **Tìm:** đặt trong **từng giao dịch** bằng `SET LOCAL`:

```python
# sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py — search
EF_SEARCH = 100   # lớn hơn mặc định 40 để bộ lọc phạm vi không làm hụt kết quả

with connection.transaction():
    connection.execute("SET LOCAL hnsw.iterative_scan = relaxed_order")
    connection.execute(sql.SQL("SET LOCAL hnsw.ef_search = {}").format(sql.Literal(EF_SEARCH)))
    rows = connection.execute(statement, params).fetchall()
```

| Dòng | Ý nghĩa |
|---|---|
| `SET LOCAL` | Chỉ có hiệu lực tới hết giao dịch → không "rò" sang câu lệnh khác khi kết nối quay về bể |
| `iterative_scan = relaxed_order` | Bật quét lặp; thứ tự có thể hơi lệch, câu SQL sắp lại ở ngoài |
| `ef_search = 100` | Giữ 100 ứng viên mỗi lượt quét |

📂 Xem code: [vectorstore/pg_vector_store.py](../../../sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py)

### 3. Số đo hiệu năng — đọc cho đúng

| Đo ở đâu | Kết quả p95 |
|---|---|
| 20.000 véc-tơ ngẫu nhiên, qua mã `rag-service`, laptop + Docker | **58,3 ms** (thấy mọi tài liệu) · **39,7 ms** (phạm vi hẹp) |
| 19.980 véc-tơ, `EXPLAIN ANALYZE` trực tiếp trên PostgreSQL 18 | quét tuần tự **81,7 ms** · HNSW quét lặp **12,4 ms** |
| 19 tài liệu thật (vài trăm đoạn), 68 câu Gemini | **5,7 ms**; Hit@5 HNSW = quét tuần tự = 0,961 |

Tất cả dưới xa chỉ tiêu p95 ≤ 1 giây ở 20.000 đoạn (NFR-55). Ba số khác nhau vì **máy, dữ liệu, cách đo khác nhau** — khi trình bày nói rõ nguồn từng số.

> Tài liệu CSDL ghi `rag-service` đặt `SET LOCAL enable_seqscan = off` cho người quản lý kho. **Mã không có lệnh này.** Hệ quả: khi tập được phép rộng, PostgreSQL có thể chọn quét tuần tự — kết quả vẫn **đúng**, chỉ chậm hơn (~82 ms), vẫn trong chỉ tiêu.

### 4. Tìm theo từ khoá — đang tắt

PostgreSQL không có từ điển tiếng Việt, nên dự án tự tạo cấu hình `sflow_vi` = tách theo khoảng trắng + **bỏ dấu** (`unaccent`). Nhờ vậy *"nghi om"* khớp *"nghỉ ốm"*.

Tìm kết hợp lấy top-20 theo nghĩa và top-20 theo từ khoá (cùng bộ lọc quyền), rồi **hợp nhất thứ hạng** RRF: điểm của một đoạn = tổng `1 / (60 + thứ hạng)` ở từng danh sách.

> 💡 **Ví dụ RRF:** đoạn A hạng 1 theo nghĩa, hạng 3 theo từ khoá → 1/61 + 1/63 ≈ 0,0323. Đoạn B chỉ có ở danh sách nghĩa, hạng 2 → 1/62 ≈ 0,0161. A xếp trên B.

**Vì sao tắt** (`RETRIEVAL_HYBRID=false`) — đo bằng Gemini:

| Cấu hình | Hit@1 | Hit@5 | MRR |
|---|---|---|---|
| Chỉ theo nghĩa | **0,961** | 0,961 | **0,967** |
| Kết hợp từ khoá | 0,843 | **0,980** | 0,904 |

Kết hợp kéo được một câu vào top-5 nhưng **đẩy đoạn đúng khỏi vị trí 1** ở nhiều câu. Với mô hình nhúng bge-m3 thì khác: kết hợp sửa được câu gõ không dấu (Hit@5 0,922 → 1,000). Kết luận: với Gemini không đáng bật; bật được bằng một biến (chương 15).

### 5. Sao lưu, xoá doanh nghiệp

- `pg_dump` CSDL doanh nghiệp là có luôn véc-tơ — không có kho thứ hai phải sao lưu riêng.
- Tệp gốc nằm ở `/data/uploads/tenant_<mã>/knowledge/`.
- Xoá doanh nghiệp = xoá CSDL (trên cụm: xoá cụm) — véc-tơ đi theo, không có kiểu "xoá bằng bộ lọc rồi sót".

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án | Vì sao loại |
|---|---|
| **pgvector trong CSDL từng doanh nghiệp** ✔ | — Chọn: một kho, một giao dịch, một bản sao lưu; cô lập có sẵn; `JOIN` với bảng tài liệu để lọc quyền ngay trong SQL; 0 container thêm |
| **Qdrant** | Thêm container; hai kho không chung giao dịch (ghi Qdrant xong mà CSDL lỗi thì sao?); cơ chế cô lập thứ hai phải chứng minh lại; sao lưu hai nơi |
| **Pinecone** (đám mây) | Trả phí ở quy mô thật, gửi dữ liệu nội bộ ra ngoài, trái ngân sách 0 đồng |
| **Chroma** | Thêm kho thứ hai như Qdrant |
| Bảng véc-tơ chung ở Master DB | Mô hình pool — "quên WHERE là rò" |

**Giới hạn chấp nhận:** ở hàng triệu đoạn, pgvector kém hệ chuyên dụng — không phải quy mô đồ án (trần 20.000 đoạn mỗi doanh nghiệp).

---

## ❓ Hội đồng có thể hỏi

**1. Sao không dùng Qdrant / Pinecone cho "chuyên nghiệp"?**
> Đồ án cần chứng minh cô lập, và pgvector cho cô lập **miễn phí**: véc-tơ nằm trong CSDL riêng của doanh nghiệp, cùng giao dịch với bảng tài liệu. Qdrant thêm một kho với cơ chế cô lập thứ hai, hai nơi sao lưu, không có giao dịch chung (kích hoạt tệp mới không còn nguyên tử). Đo ở 20.000 đoạn: p95 58 ms, chỉ tiêu 1 giây.

**2. Lên hàng triệu đoạn thì sao?**
> Gói lớn nhất có trần 20.000 đoạn mỗi doanh nghiệp, mỗi doanh nghiệp một CSDL, nên "hàng triệu" chỉ xảy ra khi đổi gói. Khi đó: chỉnh `m`, `ef_construction` và dựng lại chỉ mục; lượng tử hoá véc-tơ (`halfvec`); hoặc chuyển sang kho chuyên dụng. Mọi truy vấn véc-tơ đi qua đúng một hàm `search()`, nên đổi kho chỉ thay một tệp.

**3. `ef_search = 100` lấy ở đâu ra?**
> Mặc định 40 có thể hụt kết quả khi lọc quyền loại nhiều ứng viên. 100 cùng quét lặp cho kết quả HNSW **bằng** quét tuần tự trên bộ thử (Hit@5 0,961 cả hai).

**4. Đổi mô hình nhúng thì dữ liệu cũ thế nào?**
> Phiên bản chỉ mục lưu ở từng đoạn và từng tệp. Câu tìm chỉ so đoạn cùng phiên bản với véc-tơ câu hỏi → đoạn cũ tự bị loại; màn chi tiết tài liệu báo "cần đánh chỉ mục lại". Không bao giờ so véc-tơ Gemini với véc-tơ bge-m3.

**5. Không có từ điển tiếng Việt thì tìm từ khoá có tác dụng không?**
> Một phần: bắt được câu gõ không dấu, nhưng không tách từ ghép, không có từ đồng nghĩa. Với Gemini, kết hợp làm Hit@1 tụt 0,961 → 0,843, nên đang tắt.

**6. pgvector có làm chậm các bảng nghiệp vụ khác không?**
> 7 bảng tri thức nằm trong CSDL của doanh nghiệp nhưng tách bảng; chỉ mục HNSW chỉ dùng khi truy vấn `ORDER BY embedding <=>`. Đánh chỉ mục chạy nền, tối đa 2 kết nối mỗi doanh nghiệp, nên không chiếm hết kết nối của service khác.

---

## 📂 Nguồn trong code

- Lược đồ 7 bảng, HNSW, GIN, `sflow_vi`: [migrations/sql/](../../../sflow-rag/src/sflow_rag/migrations/sql)
- Câu tìm kiếm, `ef_search`, quét lặp, RRF: [vectorstore/pg_vector_store.py](../../../sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py)
- Ghi đoạn + véc-tơ: [indexing/store.py](../../../sflow-rag/src/sflow_rag/indexing/store.py)
- Phiên bản chỉ mục: [llm/embedding.py](../../../sflow-rag/src/sflow_rag/llm/embedding.py), [ingestion/limits.py](../../../sflow-rag/src/sflow_rag/ingestion/limits.py)
- Đo hiệu năng: [tests/integration/test_retrieval_performance.py](../../../sflow-rag/tests/integration/test_retrieval_performance.py)
