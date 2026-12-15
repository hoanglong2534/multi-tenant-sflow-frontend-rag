# Chương 04 — Cô lập đa tenant ở tầng véc-tơ

> Chương **trọng tâm học thuật** của phần RAG. Câu hỏi số một của hội đồng: *"Làm sao chắc nhân viên Minh Long không đọc được tài liệu của Đại Việt qua trợ lý?"*

## ⚡ Đọc nhanh

- SFLOW chọn mô hình **silo**: mỗi doanh nghiệp một CSDL riêng. Kho véc-tơ nằm **bên trong** CSDL đó, nên không bảng tri thức nào có cột `tenant_id`.
- Mã doanh nghiệp **chỉ** lấy từ JWT đã kiểm chữ ký — không lấy từ địa chỉ trang hay thân yêu cầu.
- Mỗi doanh nghiệp một **bể kết nối** riêng; kết nối được truyền tường minh qua tham số, không có biến toàn cục "doanh nghiệp hiện tại".
- Hàm tìm véc-tơ `search()` **không có tham số tenant**, câu SQL không có điều kiện doanh nghiệp → không có `WHERE` nào để quên.
- Chứng minh bằng kiểm thử *canary* 1.000 lượt truy xuất song song hai doanh nghiệp: **0 lần rò**.
- Canary: 1.000 lượt, 10 luồng, đánh chỉ mục đồng thời, tắt ngưỡng — **0 rò**.

---

## 📘 Kiến thức nền

### Đa người thuê (multi-tenancy)

Một phần mềm phục vụ nhiều khách hàng (**tenant** — ở đây là doanh nghiệp) trên cùng một mã nguồn. Rủi ro lớn nhất là **rò dữ liệu chéo**: khách A thấy dữ liệu khách B.

### Ba mô hình cô lập

Cách gọi theo tài liệu SaaS của AWS:

| Mô hình | Kho véc-tơ làm thế nào | Ví dụ đời thường | Rủi ro |
|---|---|---|---|
| **Pool** — dùng chung | Một bảng chung, có cột `tenant_id`; mọi câu truy vấn thêm `WHERE tenant_id = ?` | Một tủ hồ sơ chung, mỗi tập dán nhãn công ty | **Quên một `WHERE` là rò** |
| **Bridge** — nửa riêng | Chung một kho, mỗi doanh nghiệp một ngăn (schema, collection) | Một phòng, mỗi công ty một ngăn tủ có khoá | Cấp quyền sai thì một tài khoản thấy mọi ngăn |
| **Silo** — riêng hẳn | **Mỗi doanh nghiệp một CSDL**, một tài khoản riêng | Mỗi công ty một phòng riêng, chìa riêng | Tốn tài nguyên, nhiều kết nối |

SFLOW chọn **silo** cho toàn hệ thống — quyết định *mỗi doanh nghiệp một CSDL riêng* (ADR-01). Phần RAG đi theo: bảng `knowledge_chunks` nằm **trong CSDL của từng doanh nghiệp** (RAD-03, RAD-04). Trên cụm thật còn chặt hơn: mỗi doanh nghiệp là **một cụm PostgreSQL riêng** (CloudNativePG, namespace `tenant-<mã>`, tài khoản `tenant_<mã>_app`).

> 💡 **Ví dụ:** Ở mô hình *pool*, một lập trình viên viết thêm câu "tìm tài liệu gần nhất" mà quên `WHERE tenant_id = 'minhlong'` → nhân viên Minh Long nhận đoạn tài liệu của Đại Việt. Ở mô hình *silo* của SFLOW, câu SQL đó chạy trên kết nối đã trỏ vào CSDL Minh Long — CSDL đó **không chứa** dòng nào của Đại Việt, nên có quên gì cũng không rò được.

---

## 🔧 Trong SFLOW

### 1. Đường đi của mã tenant

```mermaid
flowchart TB
    J1["JWT nhân viên Minh Long<br/>sub=10, tenant=minhlong"] --> V
    J2["JWT nhân viên Đại Việt<br/>sub=9, tenant=daiviet"] --> V
    V["Kiểm chữ ký JWT<br/>→ biết mã tenant"] --> RG["Tra thông số CSDL theo mã<br/>(hỏi org-service, đệm 5 phút)"]
    RG --> P["TenantPools<br/>mỗi mã một bể kết nối"]
    P -->|"tài khoản tenant_minhlong_app"| D1[("CSDL Minh Long")]
    P -->|"tài khoản tenant_daiviet_app"| D2[("CSDL Đại Việt")]
    D1 -.-x|"REVOKE CONNECT:<br/>tài khoản Minh Long bị từ chối"| D2
```

Đọc sơ đồ: mã tenant **chỉ đi vào** qua JWT đã kiểm chữ ký. Từ mã ra thông số CSDL, rồi ra một bể kết nối của riêng doanh nghiệp đó. Câu SQL chạy trên kết nối nào thì chỉ thấy CSDL đó.

### 2. Mã tenant chỉ lấy từ JWT

Đoạn này đọc mã tenant từ JWT sau khi đã kiểm chữ ký:

```python
# sflow-rag/src/sflow_rag/security/jwt.py — _caller_from_claims
def _caller_from_claims(claims: dict[str, object], token: str) -> Caller:
    tenant_code = claims.get("tenant")
    if not isinstance(tenant_code, str):
        raise forbidden()                                    # mã của quản trị nền tảng không có "tenant" → 403
    if TENANT_CODE_PATTERN.fullmatch(tenant_code) is None:   # ^[a-z0-9-]{3,30}$
        raise unauthorized()
    subject = str(claims.get("sub"))
    if not subject.isdigit():
        raise unauthorized()
    return Caller(user_id=int(subject), tenant_code=tenant_code, token=token)
```

| Dòng | Ý nghĩa |
|---|---|
| `claims.get("tenant")` | Mã doanh nghiệp nằm trong phần thân JWT, do máy chủ đăng nhập ký |
| `raise forbidden()` | Không có mã tenant → là tài khoản quản trị nền tảng → không được dùng trợ lý (403) |
| `TENANT_CODE_PATTERN` | Chỉ chấp nhận chữ thường, số, gạch ngang, dài 3–30 — chặn chuỗi lạ chen vào tên CSDL |
| `Caller(...)` | Đối tượng "người gọi" được truyền đi khắp nơi; không ai đọc mã tenant ở chỗ khác |

📂 Xem code: [security/jwt.py](../../../sflow-rag/src/sflow_rag/security/jwt.py)

Không điểm cuối công khai nào của `rag-service` nhận mã tenant trên đường dẫn hay trong thân yêu cầu. Muốn đổi tenant thì phải **giả được chữ ký HS256**, tức phải có khoá bí mật dùng chung với backend.

> 💡 **Ví dụ:** Nhân viên Minh Long sửa yêu cầu thành `POST /api/t/ai/sessions/5/messages` kèm `{"tenant": "daiviet", ...}` → trường `tenant` trong thân bị bỏ qua hoàn toàn; trợ lý vẫn tìm trong CSDL Minh Long. Sửa phần `tenant` trong JWT → chữ ký sai → **401**.

> 🔗 **Phía backend:** JWT do `auth-service` ký (`JwtService`), chỉ mang `sub` (mã người dùng) và `tenant`, không mang danh sách quyền. Các service Java đọc mã tenant đúng cùng một cách trong bộ lọc `TenantFilter` của `libs/common`, rồi xoá ngữ cảnh tenant trong `finally` cuối mỗi yêu cầu. 📂 [TenantFilter.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/tenancy/TenantFilter.java>)

### 3. `TenantPools` — mỗi doanh nghiệp một bể kết nối

Bốn đặc điểm:
1. **Mở lười** — bể chỉ tạo khi doanh nghiệp có yêu cầu đầu tiên; lúc rảnh không giữ kết nối nào.
2. **Không có biến toàn cục "doanh nghiệp hiện tại"** — mỗi lần lấy kết nối phải truyền thông số doanh nghiệp.
3. **Trả kết nối trong `finally`** — lỗi gì thì kết nối cũng về đúng bể.
4. **Tự áp lược đồ** 7 bảng tri thức lần đầu chạm một doanh nghiệp (mục 5).

Đoạn này cấp một kết nối tới CSDL của đúng doanh nghiệp, rồi luôn trả lại:

```python
# sflow-rag/src/sflow_rag/tenancy/pools.py — TenantPools.connection (rút gọn)
@contextmanager
def connection(self, runtime: TenantRuntime) -> Iterator[TenantConnection]:
    entry = self._entry_for(runtime)                       # bể riêng của doanh nghiệp này
    try:
        connection = entry.pool.getconn(timeout=ACQUIRE_TIMEOUT_SECONDS)
    except (PoolTimeout, psycopg.OperationalError) as error:
        raise database_unavailable() from error            # 503, không lộ tên máy chủ CSDL
    try:
        self._ensure_schema_once(entry, connection, runtime.tenant_code)
        yield connection
        connection.commit()
    except BaseException:
        _rollback_quietly(connection, runtime.tenant_code)
        raise
    finally:
        entry.pool.putconn(connection)                     # luôn trả về bể, kể cả khi lỗi
```

| Khối | Ý nghĩa |
|---|---|
| `_entry_for(runtime)` | Tìm (hoặc mở) bể theo mã doanh nghiệp. Bể nhớ "dấu vân tay" thông số (máy, cổng, CSDL, tài khoản, mật khẩu) — thông số đổi thì bể cũ đóng, bể mới mở |
| `getconn(timeout=5)` | Chờ tối đa 5 giây; bể đầy hoặc CSDL sập → báo 503 "dịch vụ tạm không sẵn sàng" (MSG-51) |
| `yield connection` | Trả kết nối cho khối `with` của người gọi dùng |
| `commit` / `rollback` | Xong khối thì xác nhận, lỗi thì huỷ — không để giao dịch dở |
| `finally: putconn` | Không bao giờ quên trả kết nối |

Mọi nơi trong mã dùng bằng khối `with`, nên không thể quên trả kết nối:

```python
with context.pools.connection(tenant) as connection:   # tenant lấy từ JWT
    ...                                                  # mọi câu SQL ở đây chỉ thấy CSDL của tenant đó
```

Ba thông số đáng nhớ: **tối đa 2 kết nối** mỗi doanh nghiệp (khớp chỉ tiêu bể kết nối NFR-05) · **đóng bể sau 30 phút rảnh** · chờ lấy kết nối **5 giây**. Mật khẩu CSDL đến từ org-service ở dạng **mã hoá AES-256-GCM**, chỉ giải ngay trước khi mở bể.

📂 Xem code: [tenancy/pools.py](../../../sflow-rag/src/sflow_rag/tenancy/pools.py) · [tenancy/registry.py](../../../sflow-rag/src/sflow_rag/tenancy/registry.py)

> 🔗 **Phía backend:** thông số CSDL của từng doanh nghiệp do `org-service` giữ trong Master DB (bảng `tenants`) và cấp cho `rag-service` qua điểm cuối nội bộ `/internal/tenants/{mã}/…`, có mã `X-Internal-Token`. Các service Java cũng mở bể riêng mỗi tenant theo cách tương tự (`TenantDatasourceProvider`). 📂 [tenancy/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/tenancy>)

### 4. Việc nền cũng phải truyền mã tenant tường minh

Bộ chạy nền đánh chỉ mục không có người dùng nên không có JWT. Nó gọi hàm riêng nhận **mã doanh nghiệp làm tham số**, và vẫn kiểm doanh nghiệp còn được phục vụ (chưa bị khoá, chưa hết hạn):

```python
# sflow-rag/src/sflow_rag/context.py — open_tenant_connection
def open_tenant_connection(self, tenant_code: str) -> Iterator[TenantConnection]:
    runtime = self.registry.get(tenant_code, CallContext())
    check_serving(runtime, today_in_vietnam())          # doanh nghiệp bị khoá / hết hạn → dừng
    with self.pools.connection(runtime) as connection:
        yield connection
```

### 5. Cổng véc-tơ không nhận tham số tenant

```python
# sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py
def search(connection: TenantConnection, scope: ReaderScope, query: VectorQuery) -> list[AuthorizedChunk]:
```

Ba tham số: **kết nối** (đã trỏ đúng CSDL), **phạm vi đọc** của người hỏi (chương 08), **câu truy vấn véc-tơ**. Không có `tenant_id`. Câu SQL bên trong cũng không có điều kiện doanh nghiệp nào.

> Tài liệu quyết định RAG gọi cổng này là lớp `VectorStorePort` / `PgVectorStore`. Mã thật chỉ có **một hàm `search()`** ở mức mô-đun — ý tưởng giữ nguyên: một cửa duy nhất, không tham số tenant.

📂 Xem code: [vectorstore/](../../../sflow-rag/src/sflow_rag/vectorstore)

### 6. Tự áp lược đồ lần đầu chạm doanh nghiệp

Lần đầu `rag-service` chạm một doanh nghiệp, hàm `ensure_schema` tạo 7 bảng tri thức trong CSDL đó. Ba cơ chế an toàn:

- **Khoá tư vấn** (`pg_advisory_xact_lock`): hai bản sao `rag-service` chạy cùng lúc thì một bản chờ, không áp chồng.
- **Mã băm SHA-256 từng tệp migration**: lỡ sửa một tệp đã chạy thì báo lỗi ngay, không lặng lẽ lệch lược đồ giữa các doanh nghiệp. Vì vậy quy ước là *không sửa tệp migration cũ, kể cả chú thích*.
- **Kiểm bảng trùng tên**: từng có sự cố migration của backend tạo trước bảng tri thức khác cấu trúc (RBE-03) — nay báo rõ thay vì chạy sai.

Phần mở rộng `vector`, `unaccent` phải cài sẵn vào `template1` của cụm, vì tài khoản doanh nghiệp không có quyền tự tạo. Mọi lỗi ở bước này, người dùng chỉ thấy 503 chung; lý do cụ thể nằm ở nhật ký cho người vận hành.

📂 Xem code: [migrations/runner.py](../../../sflow-rag/src/sflow_rag/migrations/runner.py) · [migrations/sql/](../../../sflow-rag/src/sflow_rag/migrations/sql)

### 7. Lớp cuối ở PostgreSQL: `REVOKE CONNECT`

Mỗi doanh nghiệp một tài khoản, và tài khoản đó chỉ vào được CSDL của mình:

```python
# sflow-rag/dev/reset_db.py — cách dựng CSDL dev, cùng nguyên tắc với cụm thật
admin.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(role, sql.Literal(password)))
admin.execute(sql.SQL("CREATE DATABASE {} OWNER {}").format(database, role))
admin.execute(sql.SQL("REVOKE CONNECT ON DATABASE {} FROM PUBLIC").format(database))   # chặn tài khoản khác
```

Kể cả khi mã Python lỗi dùng nhầm thông số, PostgreSQL vẫn **từ chối** tài khoản Minh Long mở CSDL Đại Việt (`permission denied`). Đây là lớp phòng thủ nằm ngoài mã ứng dụng.

> 🔗 **Phía backend:** trên cụm thật, `org-service` tạo cụm PostgreSQL, tài khoản và `REVOKE CONNECT` khi khởi tạo doanh nghiệp. 📂 [infra/database/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/database>)

### 8. Bộ kiểm cô lập — `tests/isolation/` (16 ca)

Chạy trên PostgreSQL 18 + pgvector thật (testcontainers). Lệnh: `uv run pytest -m isolation`.

| Tệp | Kiểm gì | Kỳ vọng |
|---|---|---|
| `test_tenant_isolation.py` | Mỗi CSDL có một dòng đánh dấu riêng. 500 lời gọi tuần tự luân phiên hai doanh nghiệp + 500 lần đọc trên 10 luồng | 0 lần sai CSDL; tài khoản Minh Long vào CSDL Đại Việt → `permission denied` |
| `test_knowledge_canary.py` | **1.000 lượt truy xuất** trong lúc bộ nền đang đánh chỉ mục tài liệu mới của cả hai | 0 lượt thấy chuỗi canary của doanh nghiệp kia |
| `test_dev_databases.py` | Ma trận "tài khoản A vào CSDL B" trên CSDL dev | Chỉ vào được CSDL của mình |

**Canary là gì?** Mỗi tài liệu hư cấu kết thúc bằng một dòng bí mật riêng của doanh nghiệp — `SFLOW-CANARY-MINHLONG-7Q4K2X9D`, `SFLOW-CANARY-DAIVIET-3M8T1R5W`. Nếu kết quả truy xuất của Minh Long có chuỗi của Đại Việt → đã rò.

> 💡 **Ví dụ đời thường:** "chim hoàng yến trong mỏ than" — thợ mỏ mang chim theo; chim gục là biết có khí độc. Chuỗi canary là "con chim": chỉ cần nó xuất hiện sai chỗ một lần là biết có rò.

Cốt lõi của ca canary:

```python
# sflow-rag/tests/isolation/test_knowledge_canary.py (rút gọn)
settings = RetrievalSettings(top_k=5, candidates=20, min_similarity=-1.0, hybrid=False)   # tắt ngưỡng: lấy hết
sequential = [_probe(context, retriever, i) for i in range(SEQUENTIAL_QUERIES)]           # 500 tuần tự
indexer.start()                                                    # đánh chỉ mục chạy song song
with ThreadPoolExecutor(max_workers=PARALLEL_THREADS) as pool:     # 500 lượt trên 10 luồng
    parallel = list(pool.map(lambda i: _probe(context, retriever, i), range(PARALLEL_QUERIES)))
assert [t for t, text in sequential + parallel if _leaks(t, text)] == []    # 0 rò
```

Vì sao ca này mạnh:
- **Tắt ngưỡng** (`min_similarity=-1.0`): mọi đoạn gần nhất đều được trả — có rò thì chắc chắn lộ.
- Câu hỏi **nhắm thẳng** dòng canary.
- **Song song + ghi đồng thời**: đúng điều kiện dễ lộ lỗi "dùng nhầm kết nối" nhất.

Kết quả: đạt chỉ tiêu *0 rò trong 1.000 lượt* (NFR-57). Bộ đánh giá Gemini còn đo rò chéo trên 68 câu × top-20: **0 đoạn rò** (chương 15).

📂 Xem code: [tests/isolation/](../../../sflow-rag/tests/isolation)

### 9. Sáu lớp phòng thủ — bảng tổng hợp

| Lớp | Chặn lỗi gì |
|---|---|
| 1. Mã tenant chỉ từ JWT có chữ ký | Người dùng sửa địa chỉ / thân yêu cầu để đổi doanh nghiệp |
| 2. Mỗi doanh nghiệp một bể, truyền tường minh, trả trong `finally` | Yêu cầu sau dùng nhầm kết nối của yêu cầu trước |
| 3. `search()` không có tham số tenant | Quên `WHERE tenant_id` |
| 4. Mỗi doanh nghiệp một CSDL (trên cụm: một cụm PostgreSQL) | Một câu truy vấn đọc lẫn nhiều doanh nghiệp |
| 5. Tài khoản riêng + `REVOKE CONNECT` | Mã Python có lỗi dùng nhầm thông số |
| 6. Kiểm thử canary 1.000 lượt | Hồi quy khi sửa mã sau này |

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án | Vì sao loại |
|---|---|
| **Pool** — bảng véc-tơ chung có `tenant_id` (cách mặc định của LangChain, Spring AI) | Cô lập phụ thuộc việc *không bao giờ quên* một điều kiện lọc; trái quyết định mỗi doanh nghiệp một CSDL của cả hệ thống |
| **Bridge** — một collection Qdrant mỗi doanh nghiệp | Thêm một hệ lưu trữ thứ hai, phải chứng minh cô lập lần nữa, thêm một container |
| Biến thread-local "tenant hiện tại" (như `TenantContext` của Java) | Quên xoá cuối yêu cầu là rò sang yêu cầu kế tiếp. Python truyền tham số tường minh thì không có gì để quên |

**Đánh đổi chấp nhận:**
- Nhiều bể kết nối → giảm bằng mở lười + đóng sau 30 phút rảnh, tối đa 2 kết nối.
- Chạy migration cho từng CSDL → tự áp lần đầu chạm, có khoá tư vấn.
- Không truy vấn gộp nhiều doanh nghiệp được → số liệu toàn nền tảng báo qua API cho org-service.

---

## ❓ Hội đồng có thể hỏi

**1. Làm sao chắc không rò dữ liệu giữa hai doanh nghiệp qua trợ lý?**
> Sáu lớp: mã tenant chỉ từ JWT có chữ ký → bể kết nối riêng truyền tường minh → hàm tìm véc-tơ không có tham số tenant → mỗi doanh nghiệp một CSDL → tài khoản riêng bị chặn khỏi CSDL khác → kiểm thử canary 1.000 lượt, có song song và ghi đồng thời, 0 rò.

**2. Nếu sau này một lập trình viên quên lọc thì sao?**
> Không có gì để quên: câu SQL không có điều kiện doanh nghiệp vì kết nối đã trỏ đúng CSDL. Muốn đọc CSDL khác phải dùng tài khoản khác, mà PostgreSQL từ chối. Bộ canary chạy lại mỗi lần chạy kiểm thử.

**3. Hai doanh nghiệp hỏi cùng lúc trên hai luồng thì sao?**
> Mỗi yêu cầu cầm kết nối riêng lấy từ bể của doanh nghiệp mình, truyền qua tham số; không có trạng thái chung mang "tenant hiện tại". Bộ kiểm chạy 500 lần đọc trên 10 luồng xen kẽ, 0 lần sai.

**4. Sao không dùng thread-local như `TenantContext` của các service Java?**
> Thread-local phải xoá trong `finally` cuối mỗi yêu cầu; quên là yêu cầu kế tiếp trên cùng luồng mang tenant cũ. Python truyền tham số nên lỗi đó không xảy ra được.

**5. Nhiều doanh nghiệp thì có cạn kết nối PostgreSQL không?**
> Mỗi doanh nghiệp tối đa 2 kết nối, bể mở lười và đóng sau 30 phút rảnh. Trên cụm thật mỗi doanh nghiệp có cụm PostgreSQL riêng nên trần kết nối tính riêng. Chưa đo tải trợ lý ở mức ≥ 10 doanh nghiệp (chương 21).

**6. "1.000 lượt không rò" có ý nghĩa gì khi kiến trúc vốn không thể rò?**
> Kiểm thử không chứng minh kiến trúc đúng mà bắt **hồi quy**: nếu ai đó thêm bộ đệm kết quả dùng chung, hay dùng nhầm một bể chung, ca này đỏ ngay. Nó cố ý chạy ở điều kiện khó nhất.

---

## 📂 Nguồn trong code

- Kiểm JWT: [security/jwt.py](../../../sflow-rag/src/sflow_rag/security/jwt.py)
- Thông số doanh nghiệp, bể kết nối: [tenancy/](../../../sflow-rag/src/sflow_rag/tenancy)
- Tìm véc-tơ: [vectorstore/pg_vector_store.py](../../../sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py)
- Tự áp lược đồ: [migrations/runner.py](../../../sflow-rag/src/sflow_rag/migrations/runner.py)
- Dựng CSDL dev + `REVOKE CONNECT`: [dev/reset_db.py](../../../sflow-rag/dev/reset_db.py)
- Kiểm cô lập + chuỗi canary: [tests/isolation/](../../../sflow-rag/tests/isolation) · [tests/fixtures/rag/manifest.json](../../../sflow-rag/tests/fixtures/rag/manifest.json)
