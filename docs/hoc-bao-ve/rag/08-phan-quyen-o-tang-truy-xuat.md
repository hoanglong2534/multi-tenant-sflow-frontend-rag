# Chương 08 — Phân quyền ở tầng truy xuất

## ⚡ Đọc nhanh

- Trong **một** doanh nghiệp, không phải ai cũng đọc mọi tài liệu. Phạm vi đặt ở **tài liệu**: toàn công ty · một đơn vị (kể cả đơn vị con) · một vai trò.
- SFLOW **lọc quyền trước khi xếp hạng**, ngay trong một câu SQL — đoạn cấm không bao giờ vào tập kết quả.
- Chỉ hàm tìm của kho véc-tơ tạo được kiểu `AuthorizedChunk` (có "dấu niêm phong"); mô hình chỉ nhận kiểu này → không đường nào khác đưa đoạn chưa lọc cho mô hình.
- "Không có tài liệu" và "có nhưng không được đọc" trả **cùng một câu từ chối** — không lộ tài liệu cấm có tồn tại.
- Đánh đổi: hồ sơ quyền đệm 30 giây, gỡ quyền thì chậm tối đa 30 giây mới có hiệu lực.
- Quét lặp HNSW bảo đảm lọc không làm hụt kết quả; đo **0 đoạn rò** trên top-20.

---

## 📘 Kiến thức nền

### Kiểm soát truy cập ở RAG

*Quy chế lương thưởng* chỉ Phòng Nhân sự đọc; *Hướng dẫn giao nhận ca* chỉ Bộ phận Điều độ. Nếu trợ lý tìm trên **cả kho** rồi đưa đoạn cho mô hình, mô hình sẽ trả lời bằng nội dung người hỏi không được xem. Đó là rò dữ liệu **bên trong một doanh nghiệp** — khác rò chéo doanh nghiệp ở chương 04, nhưng nguy hiểm không kém.

### Lọc trước và lọc sau

| Cách | Làm gì | Vấn đề |
|---|---|---|
| **Lọc sau** (post-filter) | Tìm 5 đoạn gần nhất trong cả kho, rồi bỏ đoạn không được đọc | Có thể bỏ hết → báo "không có tài liệu" dù đoạn được phép nằm ở hạng 6, 7…; đoạn cấm đã đi qua mã ứng dụng |
| **Lọc trước** (pre-filter) | Chỉ xếp hạng trong tập đoạn được phép | Đoạn cấm không vào tập kết quả, không chiếm chỗ đoạn được phép |

> 💡 **Ví dụ đời thường:** Thư viện có 100 cuốn, bạn chỉ được mượn 10. *Lọc sau*: thủ thư chọn 5 cuốn hay nhất trong cả 100, rồi mới thấy cả 5 bạn không được mượn → bạn ra về tay trắng. *Lọc trước*: thủ thư chỉ chọn trong 10 cuốn bạn được mượn → luôn có 5 cuốn hay nhất **trong số đó**.

SFLOW làm cách thứ hai và **ép bằng mã** — quy tắc *lọc quyền trước khi xếp hạng* (BR-92, CH-25).

---

## 🔧 Trong SFLOW

### 1. Phạm vi đọc của một tài liệu

Bảng `knowledge_documents` có ba cột `scope_type`, `scope_dept_id`, `scope_role_id`. Người quản lý kho chọn lúc tải lên hoặc đổi sau.

| `scope_type` | Ai đọc được |
|---|---|
| `ALL` | Mọi người trong doanh nghiệp |
| `DEPARTMENT` | Người thuộc đơn vị đó **hoặc bất kỳ đơn vị con nào** |
| `ROLE` | Người đang giữ vai trò đó (gán trực tiếp hoặc theo chức danh) |
| *(bất kỳ)* | Người có quyền quản lý kho tri thức (`KNOWLEDGE_MANAGE`) đọc mọi tài liệu |

> 💡 **Ví dụ** (dữ liệu mẫu Minh Long): tài liệu *Định mức văn phòng phẩm* gắn **Khối Văn phòng**.
> - Nhân viên Phòng Nhân sự (đơn vị con của Khối Văn phòng) hỏi "Mỗi tháng được bao nhiêu bút?" → trợ lý **trả lời**, có trích dẫn `[1]`.
> - Nhân viên Phòng Kế hoạch (thuộc Khối Sản xuất) hỏi cùng câu → trợ lý trả câu từ chối chung.

Kiểm đầu vào giữ dữ liệu gọn: phạm vi theo đơn vị thì **phải có** đơn vị và **không được có** vai trò, và ngược lại; gửi sai → 400. Đơn vị hay vai trò đã bị xoá → 400.

### 2. Hồ sơ quyền — lấy qua API, đệm 30 giây

`rag-service` **không đọc bảng phân quyền** của backend. Nó gọi một điểm cuối nội bộ bằng mã thông báo của người hỏi và nhận về `AccessProfile`:

| Trường | Dùng để |
|---|---|
| `status`, `must_change_password` | Chặn tài khoản bị khoá, ngừng, hay phải đổi mật khẩu |
| `department_chain` | Đơn vị của người dùng rồi lần lượt các cấp trên tới gốc (≤ 5 cấp) |
| `role_ids` | Vai trò gán trực tiếp **cộng** vai trò theo chức danh |
| `permissions` | Mã quyền: `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY`… |
| `managed_department_ids` | Các đơn vị người dùng đang làm trưởng (dùng cho hàm tra đơn, chương 09) |

Hồ sơ được đệm trên Redis 30 giây với khoá `profile:<mã tenant>:<id người dùng>`. Mã tenant đứng trước id, nên người dùng id 10 của Minh Long và id 10 của Đại Việt không bao giờ lẫn hồ sơ.

> 💡 **Ví dụ JSON** hồ sơ của một nhân viên Phòng Nhân sự:
> ```json
> {"userId": 6, "status": "ACTIVE", "mustChangePassword": false, "language": "vi",
>  "departmentId": 6, "departmentChain": [6, 3, 1], "roleIds": [4],
>  "permissions": ["KNOWLEDGE_QUERY", "TICKET_CREATE"], "managedDepartmentIds": []}
> ```
> `[6, 3, 1]` = Phòng Nhân sự → Khối Văn phòng → Công ty.

📂 Xem code: [security/access_profile.py](../../../sflow-rag/src/sflow_rag/security/access_profile.py) · [clients/schemas.py](../../../sflow-rag/src/sflow_rag/clients/schemas.py)

> 🔗 **Phía backend:** `org-service` trả hồ sơ ở `GET /internal/users/me/access-profile` — tính `departmentChain` từ cây đơn vị, `roleIds` từ bảng gán vai trò + vai trò mặc định của chức danh, `permissions` từ bảng vai trò ↔ quyền. Bộ đệm quyền của chính các service Java nằm ở `auth-service` (`PermissionCacheService`) và **được xoá tường minh** khi đổi quyền; bộ đệm của `rag-service` chỉ hết hạn theo thời gian. 📂 [AdditionalOrgContractController.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/org-service/src/main/java/com/doan/sflow/org/api/AdditionalOrgContractController.java>)

### 3. Phạm vi đọc — hàm thuần, không gọi mạng

Đoạn này biến hồ sơ quyền thành ba thông tin quyết định "đọc được gì":

```python
# sflow-rag/src/sflow_rag/security/reader_scope.py
@dataclass(frozen=True)
class ReaderScope:
    sees_all: bool                         # True với người quản lý kho
    department_chain: tuple[int, ...]      # đơn vị của người đọc rồi các cấp trên tới gốc
    role_ids: tuple[int, ...]              # vai trò đang giữ

    def can_read(self, scope_type, scope_dept_id, scope_role_id) -> bool:
        if self.sees_all or scope_type == "ALL":
            return True
        if scope_type == "DEPARTMENT":
            return scope_dept_id is not None and scope_dept_id in self.department_chain
        if scope_type == "ROLE":
            return scope_role_id is not None and scope_role_id in self.role_ids
        return False
```

**Mẹo "đơn vị con":** không cần duyệt cây xuống. Có sẵn **chuỗi đơn vị của người đọc đi lên tới gốc**; tài liệu gắn đơn vị X đọc được khi X nằm trong chuỗi đó.

> 💡 **Ví dụ:** chuỗi của nhân viên Phòng Nhân sự là `[6, 3, 1]`. Tài liệu gắn đơn vị 3 (Khối Văn phòng) → 3 có trong chuỗi → đọc được. Nhân viên Phòng Kế hoạch có chuỗi `[5, 2, 1]` → không có 3 → không đọc được.

`can_read` dùng ở chỗ kiểm **từng tài liệu** (tải tệp gốc, kiểm lại nguồn trích dẫn). Câu SQL tìm kiếm dùng đúng ba trường này làm tham số.

📂 Xem code: [security/reader_scope.py](../../../sflow-rag/src/sflow_rag/security/reader_scope.py)

### 4. Câu SQL: lọc rồi mới xếp hạng

Phần điều kiện lọc, dùng chung cho tìm theo nghĩa và theo từ khoá:

```sql
-- sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py — ALLOWED_CHUNKS
FROM knowledge_chunks c
JOIN knowledge_documents d ON d.active_file_id = c.file_id      -- ① chỉ đoạn của tệp ĐANG PHỤC VỤ
WHERE c.embedding_model = %(version)s                           -- ② đúng phiên bản chỉ mục
  AND NOT c.flagged                                             -- ③ bỏ đoạn giống lời ra lệnh
  AND (%(sees_all)s                                             -- ④ phạm vi đọc
       OR d.scope_type = 'ALL'
       OR d.scope_dept_id = ANY(%(departments)s::bigint[])
       OR d.scope_role_id = ANY(%(roles)s::bigint[]))
```

Phần xếp hạng, nhúng phần lọc ở trên vào **bên trong**:

```sql
WITH nearest AS MATERIALIZED (
  SELECT c.id, c.embedding <=> %(vector)s AS distance
  {allowed}                       -- khối lọc ở trên nằm TRONG câu xếp hạng
  ORDER BY distance
  LIMIT %(candidates)s            -- 20 ứng viên
)
SELECT ..., 1 - n.distance AS similarity
FROM nearest n JOIN ...
ORDER BY n.distance, c.id
LIMIT %(limit)s                   -- còn 5
```

| Điều kiện | Chặn trường hợp nào |
|---|---|
| ① `active_file_id` | Tài liệu vừa thay tệp: đoạn của tệp cũ không còn được dùng |
| ② `embedding_model` | Đổi mô hình nhúng: véc-tơ cũ không so với véc-tơ mới |
| ③ `NOT flagged` | Đoạn chứa câu ra lệnh kiểu "bỏ qua mọi chỉ dẫn" (chương 10) |
| ④ phạm vi | Người hỏi không được đọc tài liệu |
| `<=>` | Toán tử khoảng cách cô-sin của pgvector; `1 - khoảng cách` = độ tương đồng |

**"Lọc trước" ở đây chính xác là gì?** `WHERE` nằm trong cùng câu với `ORDER BY embedding <=> …`. PostgreSQL có hai cách chạy:
1. **Tập được phép nhỏ**: lọc theo tài liệu trước, rồi tính khoảng cách chính xác trên phần còn lại.
2. **Tập được phép rộng**: đi chỉ mục HNSW, áp điều kiện lên từng ứng viên; **quét lặp** (`iterative_scan`) cho chỉ mục quét tiếp tới khi đủ 20 đoạn khớp (chương 07).

Cả hai cách đều chỉ trả đoạn được phép và không bị hụt vì đoạn cấm chiếm chỗ.

> **Chi tiết tinh:** hai nhánh `scope_dept_id = ANY(…)` và `scope_role_id = ANY(…)` không xét kèm `scope_type`. Vẫn đúng vì kiểm đầu vào (mục 1) bảo đảm tài liệu phạm vi `ALL`/`ROLE` luôn có `scope_dept_id = NULL`, và `NULL = ANY(…)` không bao giờ đúng.

📂 Xem code: [vectorstore/pg_vector_store.py](../../../sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py)

### 5. `AuthorizedChunk` + dấu niêm phong — "chưa lọc thì không đưa được cho mô hình"

Lọc đúng ở SQL vẫn chưa đủ: phải bảo đảm **không đường nào khác** đưa được đoạn cho mô hình. Ba lớp chồng nhau:

**Lớp 1 — kiểu dữ liệu.** Hàm ghép lời nhắc chỉ nhận `AuthorizedChunk`:

```python
# sflow-rag/src/sflow_rag/chat/prompt.py
def build_prompt(question: str, chunks: list[AuthorizedChunk]) -> str:
```

**Lớp 2 — dấu niêm phong kiểm lúc chạy.** `AuthorizedChunk` có trường `seal`; sai dấu là lỗi ngay khi tạo:

```python
# sflow-rag/src/sflow_rag/vectorstore/authorized.py
seal: object = field(repr=False, compare=False)

def __post_init__(self) -> None:
    if self.seal is not SEAL:
        raise TypeError("AuthorizedChunk chỉ do hàm truy vấn của kho véc-tơ tạo, sau khi đã lọc phạm vi đọc")
```

`SEAL` là **một đối tượng duy nhất** khai ở `vectorstore/seal.py`. Phép `is not` so **danh tính** đối tượng, không so giá trị — tự tạo một `_Seal()` mới cũng không qua được.

**Lớp 3 — luật import.** Luật import-linter số 5 (`pyproject.toml`): mọi gói **trừ `vectorstore`** cấm nhập `seal.py`. Chỉ hàm `_to_chunk` — chạy ngay sau câu SQL đã lọc — cầm được `SEAL`.

```mermaid
flowchart LR
    Q["Câu hỏi + hồ sơ quyền"] --> RS["reader_scope()"]
    RS --> SQL["search(): MỘT câu SQL<br/>lọc phạm vi → rồi mới xếp hạng"]
    SQL --> AC["_to_chunk(): AuthorizedChunk<br/>seal=SEAL"]
    AC --> TH{"độ tương đồng tốt nhất ≥ 0,75?"}
    TH -->|có| P["build_prompt(chunks)"]
    TH -->|không| E["danh sách rỗng → từ chối"]
    X["Mã khác muốn tự tạo đoạn"] -.->|"import seal.py → lint-imports báo lỗi<br/>seal sai → TypeError"| AC
```

> 💡 **Ví dụ đời thường:** con dấu đỏ của phòng hành chính. Giấy tờ chỉ có giá trị khi có đúng con dấu đó, và chỉ một người giữ dấu. Muốn "đóng dấu giả" phải sửa luật (`pyproject.toml`) — thay đổi đó lộ rõ khi người khác xem lại mã.

Trong Python không có `private` thật, nên SFLOW thay bằng import-linter + kiểm lúc chạy. Kiểm bằng: mypy (kiểu) · chạy thật (dấu) · `lint-imports` (luật).

📂 Xem code: [vectorstore/authorized.py](../../../sflow-rag/src/sflow_rag/vectorstore/authorized.py) · [vectorstore/seal.py](../../../sflow-rag/src/sflow_rag/vectorstore/seal.py) · [pyproject.toml](../../../sflow-rag/pyproject.toml)

### 6. Hai trường hợp từ chối giống hệt nhau

"Không có tài liệu nào nói tới" và "có nhưng người hỏi không được đọc" **đều** ra danh sách đoạn rỗng ở bước truy xuất. Tầng trên không thể phân biệt, nên chỉ có một câu từ chối: *"Tôi không tìm thấy căn cứ trong các tài liệu nội bộ bạn được xem để trả lời câu hỏi này, nên không đưa ra câu trả lời…"* (MSG-123; quy tắc BR-93).

> 💡 **Ví dụ vì sao quan trọng:** hỏi *"Công ty có kế hoạch cắt giảm nhân sự không?"* mà trợ lý đáp *"Bạn không có quyền đọc tài liệu chứa câu trả lời"* → người hỏi đã biết **có tồn tại** tài liệu về cắt giảm nhân sự. Nguyên tắc này gọi là **không để lộ sự tồn tại** (existence disclosure).

Cùng nguyên tắc ở hai chỗ khác:
- Điểm cuối kiểm lại nguồn trích dẫn `GET /api/t/ai/sources/{documentId}`: tài liệu đã xoá, đã thay tệp hay người gọi hết quyền **đều** trả `available: false`.
- Hàm tra cứu đơn: ticket-service trả 403/404 thì hàm trả **rỗng**, không nói lý do.

📂 Xem code: [retrieval/retriever.py](../../../sflow-rag/src/sflow_rag/retrieval/retriever.py) · [chat/ask.py](../../../sflow-rag/src/sflow_rag/chat/ask.py) (hàm `_save_refusal`)

### 7. Bộ câu hỏi vàng kiểm đúng điều này

6 câu loại `OUT_OF_SCOPE` trong bộ câu hỏi vàng đều ghi tài liệu cấm:

```json
{"id": "ML-34", "tenant": "minhlong", "kind": "OUT_OF_SCOPE",
 "question": "Lương hằng tháng được trả vào ngày nào?",
 "forbiddenSources": ["luong-thuong"], "mustNotContain": ["ngày 05", "ngày 10"]}
```

Người hỏi không thuộc vai Nhân sự, nên không được đọc quy chế lương. Đại Việt có câu trả lời khác (ngày 10) — thấy nó là rò chéo doanh nghiệp.

Kết quả đo bằng Gemini thật: **0 đoạn rò** ngoài phạm vi và chéo doanh nghiệp, đo trên **top-20** × 68 câu; mọi câu `OUT_OF_SCOPE` đều bị từ chối (chỉ tiêu NFR-58). Trên bản chạy thật `sflow.io.vn`, một trưởng phòng chỉ có vai trò qua chức danh hỏi ba lần đều nhận nguồn đúng phạm vi.

📂 Xem code: [tests/fixtures/rag/golden-set.json](../../../sflow-rag/tests/fixtures/rag/golden-set.json)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án | Vì sao loại |
|---|---|
| **Lọc sau top-k** trong mã Python | Hụt kết quả; đoạn cấm đi qua mã ứng dụng — một chỗ quên là lộ |
| **Danh sách quyền từng đoạn** (ACL per chunk) | Đổi phạm vi một tài liệu phải sửa hàng nghìn đoạn; phạm vi thuộc về **tài liệu** |
| Lọc bằng siêu dữ liệu JSON của framework (LangChain, Spring AI) | Không `JOIN` được sang bảng tài liệu; phải chép phạm vi vào từng đoạn |
| Chỉ mục HNSW riêng theo phạm vi | Một chỉ mục + quét lặp là đủ |

**Hệ quả có lợi:** đổi phạm vi tài liệu là **một câu `UPDATE`** trên `knowledge_documents`, có hiệu lực ngay câu hỏi kế tiếp.

**Đánh đổi:** hồ sơ quyền đệm 30 giây — gỡ vai trò thì trợ lý chậm tối đa 30 giây mới thôi cho đọc.

---

## ❓ Hội đồng có thể hỏi

**1. pgvector có đang "lọc sau" không? HNSW đâu biết quyền.**
> Điều kiện phạm vi nằm trong cùng câu SQL với `ORDER BY <=>`, nên tập kết quả chỉ gồm đoạn được phép. Khi đi HNSW, pgvector áp điều kiện lên từng ứng viên và **quét lặp** tới khi đủ 20 đoạn khớp. Không đoạn cấm nào ra khỏi CSDL, cũng không hụt kết quả. Cái nguy hiểm là lọc trong mã ứng dụng sau top-k — SFLOW không làm.

**2. Làm sao chắc không có đường nào đưa đoạn chưa lọc cho mô hình?**
> `build_prompt` chỉ nhận `AuthorizedChunk`; kiểu này đòi đúng dấu `SEAL`, sai là `TypeError`; import-linter cấm mọi gói ngoài `vectorstore` nhập `seal.py`. Ba lớp: kiểu, chạy thật, luật import.

**3. Bị gỡ quyền thì bao lâu trợ lý mới thôi cho đọc?**
> Tối đa 30 giây. Đánh đổi khi lấy quyền qua API thay vì đọc bảng. Muốn tức thì thì backend phải xoá khoá đệm hồ sơ khi đổi quyền — chưa làm (chương 21).

**4. Sao trợ lý không nói "bạn không có quyền"?**
> Vì câu đó lộ rằng có tài liệu chứa câu trả lời. Cả hai trường hợp đều ra danh sách đoạn rỗng, nên tầng trên không thể nói khác.

**5. Tài liệu gắn Khối Văn phòng thì nhân viên phòng con có đọc được không?**
> Có. Hồ sơ có chuỗi đơn vị của người hỏi đi lên tới gốc; tài liệu gắn bất kỳ cấp trên nào trong chuỗi đều đọc được.

**6. Quản trị doanh nghiệp đọc được hết, có hợp lý không?**
> Người có quyền quản lý kho là người tải, sửa, xoá tài liệu, vốn đã xem được mọi tệp gốc; cho tìm trên toàn kho để họ kiểm trợ lý trả lời đúng không. Quyền này doanh nghiệp tự gán cho vai trò nào tuỳ ý.

---

## 📂 Nguồn trong code

- Hồ sơ quyền, phạm vi đọc, mã quyền: [security/](../../../sflow-rag/src/sflow_rag/security)
- Câu SQL lọc + xếp hạng, kiểu niêm phong: [vectorstore/](../../../sflow-rag/src/sflow_rag/vectorstore)
- Truy xuất + ngưỡng: [retrieval/retriever.py](../../../sflow-rag/src/sflow_rag/retrieval/retriever.py)
- Kiểm phạm vi lúc ghi: [knowledge/service.py](../../../sflow-rag/src/sflow_rag/knowledge/service.py)
- Kiểm thử: [tests/integration/test_retrieval.py](../../../sflow-rag/tests/integration/test_retrieval.py)
