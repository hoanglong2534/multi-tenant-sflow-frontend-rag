# Chương 03 — Kiến trúc mã nguồn `sflow-rag/`

## ⚡ Đọc nhanh

- Mã chia **16 gói**, xếp thành **12 tầng**: tầng trên gọi được tầng dưới, tầng dưới không biết tầng trên.
- Công cụ **import-linter** kiểm luật tầng bằng máy, cộng 4 luật cấm riêng. Luật cấm nhập `seal.py` là **một lớp bảo mật**: ngoài kho véc-tơ không ai tạo được đoạn "đã kiểm quyền".
- Mỗi yêu cầu đi qua **chuỗi kiểm cố định**: JWT → doanh nghiệp còn phục vụ → gói có trợ lý → tài khoản → quyền — mỗi bước là một *dependency* của FastAPI.
- Không có biến toàn cục "doanh nghiệp hiện tại" — mọi thứ đi theo tham số hàm.
- `config.py` là chỗ duy nhất đọc biến môi trường; mã tương quan `X-Request-Id` đi xuyên service để dò lỗi.

---

## 📘 Kiến thức nền

### Kiến trúc phân tầng

Chia mã thành **tầng**, tầng trên được gọi tầng dưới, **tầng dưới không biết tầng trên**.

> 💡 **Ví dụ đời thường:** toà nhà — tầng 5 đi cầu thang xuống tầng 1 được, còn móng nhà không "biết" tầng 5 đặt gì. Nhờ vậy sửa điểm cuối API không làm hỏng phần truy vấn CSDL.

### import-linter

Công cụ đọc mọi câu `import` trong dự án rồi kiểm theo **hợp đồng** khai ở `pyproject.toml`. SFLOW dùng hai loại: `layers` (thứ tự tầng) và `forbidden` (gói A cấm nhập gói B). Vi phạm thì `uv run lint-imports` báo lỗi — máy kiểm, không phụ thuộc người đọc mã.

### FastAPI và dependency

**FastAPI** là khung web Python. Mỗi điểm cuối là một hàm; tham số có thể là một **dependency** (`Depends(...)`) — một hàm khác FastAPI tự chạy trước.

> 💡 **Ví dụ:** tham số `profile: AskerDep` nghĩa là *"trước khi vào hàm, chạy chuỗi kiểm để có hồ sơ quyền của người hỏi; kiểm trượt thì dừng, trả lỗi"*. Đọc chữ ký hàm là biết điểm cuối cần quyền gì.

Điểm cuối viết `def` (không `async def`) thì FastAPI chạy nó trong **bể luồng**. SFLOW dùng psycopg 3 đồng bộ, nên hầu hết điểm cuối là `def`; hai yêu cầu song song chạy ở hai luồng.

---

## 🔧 Trong SFLOW

### 1. 16 gói

| Gói | Việc chính | Chương |
|---|---|---|
| `common/` | Khuôn phản hồi, lỗi, câu báo vi/en, bộ đệm Redis, giờ Việt Nam, mã tương quan | 03 |
| `clients/` | Bộ gọi HTTP + client org / platform / ticket | 02 |
| `security/` | JWT, kiểm tài khoản và quyền, hồ sơ quyền, phạm vi đọc, AES-256-GCM | 08, 13 |
| `migrations/` | Tự áp 7 bảng tri thức lên CSDL doanh nghiệp | 04, 07 |
| `ingestion/` | Kiểm tệp, bóc chữ PDF/DOCX/TXT/XLSX, chia đoạn, gắn cờ câu ra lệnh | 05 |
| `storage/` | Kho tệp gốc trên đĩa, mỗi doanh nghiệp một thư mục | 06 |
| `llm/` | Bộ nhúng, mô hình trả lời (Gemini, bộ giả), chọn khoá, giới hạn tốc độ, trần ngày | 11, 12 |
| `tenancy/` | Thông số doanh nghiệp, **bể kết nối mỗi doanh nghiệp**, mức dùng | 04, 12 |
| `vectorstore/` | **Một câu SQL** lọc phạm vi rồi xếp hạng; kiểu `AuthorizedChunk` + dấu niêm phong | 07, 08 |
| `retrieval/` | Truy xuất theo phạm vi, ngưỡng, sửa và hậu kiểm trích dẫn | 08, 09 |
| `tools/` | Bốn hàm tra cứu đơn chỉ đọc | 09, 10 |
| `indexing/` | Hàng đợi, bộ chạy nền, bộ xử lý năm giai đoạn | 06 |
| `knowledge/` | Điểm cuối kho tri thức, khoá riêng, mức dùng | 06, 11, 12 |
| `chat/` | Điểm cuối hỏi đáp, luồng hỏi, lời nhắc, lọc đầu ra, tài liệu liên quan | 09, 10, 14 |
| `internal/` | Điểm cuối cho service Java: xuất, ẩn danh dữ liệu cá nhân; dung lượng | 02 |
| `devtools/` | `/dev/whoami`, `/dev/retrieve` — chỉ có ở môi trường dev | 04, 19 |

Bốn tệp gốc: `config.py` (đọc biến) · `context.py` (dựng thành phần dùng chung) · `deps.py` (chuỗi kiểm) · `main.py` (dựng ứng dụng).

📂 Xem code: [src/sflow_rag/](../../../sflow-rag/src/sflow_rag)

### 2. Luật tầng — 12 tầng, 5 hợp đồng

```mermaid
flowchart TB
    main --> internal
    internal --> api["devtools | knowledge | chat"]
    api --> deps --> context
    context --> mid["indexing | retrieval | tools"]
    mid --> vectorstore --> tenancy --> llm
    llm --> low["security | migrations | ingestion | storage"]
    low --> clients --> common
```

Các gói cùng một ô (nối bằng `|`) độc lập nhau — không được nhập lẫn nhau.

Bốn luật cấm còn lại, mỗi luật chặn một kiểu lỗi:

| # | Luật | Chặn lỗi gì |
|---|---|---|
| 2 | 12 gói lõi **cấm nhập `config`** | Chỉ tầng trên đọc cấu hình rồi truyền xuống — tầng dưới kiểm thử được mà không cần biến môi trường |
| 3 | Điểm cuối kho tri thức cấm nhập tầng SQL và client | Điểm cuối không viết SQL, không gọi service Java trực tiếp — phải qua tầng nghiệp vụ |
| 4 | Điểm cuối hỏi đáp và nội bộ — như trên | Như trên |
| 5 | **Mọi gói trừ `vectorstore` cấm nhập `vectorstore.seal`** | Ngoài kho véc-tơ không ai dựng được `AuthorizedChunk` → không đưa được đoạn chưa lọc quyền cho mô hình (chương 08) |

> 💡 **Ví dụ luật 5 bắt lỗi:** ai đó viết thêm trong `chat/ask.py`: `from sflow_rag.vectorstore.seal import SEAL` để tự tạo đoạn → `uv run lint-imports` báo *"sflow_rag.chat.ask is not allowed to import sflow_rag.vectorstore.seal"*, lệnh kiểm đỏ.

📂 Xem code: [pyproject.toml](../../../sflow-rag/pyproject.toml) (mục `[tool.importlinter]`)

### 3. `main.py` — dựng ứng dụng

Đoạn này dựng ứng dụng FastAPI, gắn lớp chặn và các nhóm điểm cuối:

```python
# sflow-rag/src/sflow_rag/main.py — create_app (rút gọn)
settings = get_settings()                              # thiếu biến là dừng ngay tại đây
app_context = context or build_context(settings)      # kiểm thử truyền context dựng sẵn
install_error_handlers(app)                            # mọi lỗi → khuôn bốn khoá
app.add_middleware(UploadSizeLimitMiddleware)          # chặn thân > 21 MB trước khi xác thực
app.add_middleware(RequestIdMiddleware)                # thêm sau cùng nên nằm ngoài cùng
app.include_router(knowledge_api.router)               # /api/t/knowledge/**
app.include_router(chat_api.router)                    # /api/t/ai/sessions, messages, sources, related
app.include_router(ai_api.router)                      # /api/t/ai/config, usage
app.include_router(internal_api.router)                # /internal/**
if settings.app_env == AppEnv.DEV:
    app.include_router(whoami.router)                  # /dev/* chỉ có ở môi trường dev
```

Khi ứng dụng bắt đầu nhận yêu cầu, nó khởi động **bộ chạy nền đánh chỉ mục**; khi dừng thì đóng lại.

### 4. `context.py` — thành phần dùng chung, dựng một lần

`AppContext` giữ mọi thứ dùng chung cả tiến trình: cấu hình, Redis, ba client, thông số doanh nghiệp, hồ sơ quyền, **bể kết nối**, kho tệp, bộ nhúng, mô hình trả lời, bộ chọn khoá, trần ngày, nhật ký, bộ chạy nền.

**Điểm quan trọng cho cô lập:** `AppContext` **không có trường "doanh nghiệp hiện tại"**. Mọi thứ của một yêu cầu — mã doanh nghiệp, hồ sơ quyền, kết nối CSDL — đi theo **tham số hàm** (chương 04).

📂 Xem code: [context.py](../../../sflow-rag/src/sflow_rag/context.py)

### 5. `deps.py` — chuỗi kiểm của mỗi yêu cầu

```mermaid
flowchart LR
    A["Gắn mã tương quan"] --> B["Chặn thân > 21 MB"]
    B --> C["Kiểm JWT"]
    C --> D["Doanh nghiệp còn phục vụ?<br/>Gói có trợ lý?"]
    D --> E["Tài khoản còn hoạt động?"]
    E --> F["Có quyền?"]
    F --> G["Hàm điểm cuối"]
```

| Bước | Trượt thì người dùng thấy |
|---|---|
| Mã thông báo sai / hết hạn | 401, phải đăng nhập lại |
| Doanh nghiệp tạm khoá · hết hạn · chấm dứt · chưa tới ngày hiệu lực | 403 với câu báo riêng từng trạng thái (MSG-13, 14, 15, 18) |
| Gói không có trợ lý | 403 "gói dịch vụ không có chức năng này" (MSG-31) |
| Tài khoản bị khoá · ngừng · phải đổi mật khẩu | 403 / 401 |
| Thiếu quyền | 403 "Bạn không có quyền truy cập chức năng này" kèm tên quyền thiếu (MSG-30) |

Ba bí danh dependency hay gặp — đọc tên là biết quyền:

```python
# sflow-rag/src/sflow_rag/deps.py
ManagerDep = Annotated[AccessProfile, Depends(require_permission(KNOWLEDGE_MANAGE))]                   # quản lý kho
ReaderDep  = Annotated[AccessProfile, Depends(require_permission(KNOWLEDGE_MANAGE, KNOWLEDGE_QUERY))]  # đọc kho
AskerDep   = Annotated[AccessProfile, Depends(require_permission(KNOWLEDGE_QUERY))]                    # hỏi trợ lý
```

Điểm cuối hỏi trợ lý dùng thẳng các bí danh đó:

```python
# sflow-rag/src/sflow_rag/chat/api.py — ask
def ask(session_id: SessionId, body: Annotated[AskInput, Body()],
        profile: AskerDep,        # phải có quyền hỏi; đã qua đủ chuỗi kiểm
        tenant: TenantDep, context: ContextDep,
        call: CallContextDep) -> dict[str, Any]:   # mã thông báo + ngôn ngữ + mã tương quan
    result = ask_flow.ask(context, tenant, profile, call, session_id, body)
    return ok(result.model_dump(mode="json"))
```

Thông số doanh nghiệp đệm **5 phút**, hồ sơ quyền đệm **30 giây** trên Redis → hầu hết yêu cầu không phải gọi service Java.

📂 Xem code: [deps.py](../../../sflow-rag/src/sflow_rag/deps.py) · [tenancy/registry.py](../../../sflow-rag/src/sflow_rag/tenancy/registry.py)

> 🔗 **Phía backend:** service Java làm chuỗi kiểm tương tự bằng Spring Security + `TenantFilter` (JWT → tenant) + kiểm quyền qua bộ đệm Redis. Khác biệt: bộ đệm quyền phía Java **được xoá tường minh** khi đổi quyền, còn `rag-service` để hết hạn sau 30 giây. 📂 [TenantSecurityConfiguration.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/config/TenantSecurityConfiguration.java>)

### 6. `config.py` — chỗ duy nhất đọc biến môi trường

Các giá trị chính:

| Biến | Mặc định |
|---|---|
| `RETRIEVAL_TOP_K`, `RETRIEVAL_CANDIDATES` | 5, 20 |
| `RETRIEVAL_MIN_SIMILARITY` | trống → Gemini 0,75 · bộ giả 0,05 |
| `RETRIEVAL_HYBRID` | `false` |
| `EMBEDDING_MODEL`, `CHAT_MODEL` | `gemini-embedding-2`, `gemini-flash-lite-latest` |
| `AI_DAILY_CALL_CAP` | 800 |
| `TENANT_POOL_MAX_SIZE` | 2 |

Chạy thật mà thiếu `GEMINI_API_KEY` thì **dừng lúc khởi động**. Chuỗi giữ chỗ như `REPLACE_WITH_GEMINI_API_KEY` cũng bị coi là chưa có khoá.

> 💡 **Ví dụ bài học thật:** trên bản chạy thật từng có Secret mẫu còn nguyên chuỗi giữ chỗ → trợ lý nhận "khoá" giả, mọi câu hỏi báo *"Trợ lý ảo hiện không trả lời được"*. Nay `config.py` nhận ra chuỗi giữ chỗ và dừng ngay lúc khởi động, lỗi lộ khi triển khai chứ không đợi người dùng hỏi.

### 7. Mã tương quan `X-Request-Id`

- Lớp chặn `RequestIdMiddleware` nhận mã người gọi gửi (chỉ chữ, số, `._:-`, ≤ 128 ký tự), không có thì tự sinh.
- Mã được trả trong tiêu đề phản hồi, in vào **mọi dòng nhật ký** (`requestId=…`), và chuyển tiếp sang service Java.
- Lỗi 500 có thêm **mã tham chiếu 8 ký tự** hiện trên màn hình.

> 💡 **Ví dụ dò lỗi:** người dùng chụp màn hình báo lỗi *"… Mã tham chiếu: 3fa9c21b"* → người vận hành tìm `3fa9c21b` trong nhật ký `rag-service` → thấy dòng lỗi kèm `requestId=…` → tìm tiếp mã đó trong nhật ký org-service, ticket-service.

Chỉ nhận ký tự an toàn để người ngoài không chèn được ký tự xuống dòng vào nhật ký (log injection). Lỗi chưa xử lý được dựng phản hồi 500 **ngay trong lớp này**, lúc mã còn trong ngữ cảnh — nếu không phản hồi 500 sẽ mất mã tương quan.

📂 Xem code: [common/request_id.py](../../../sflow-rag/src/sflow_rag/common/request_id.py)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Thay vì | Lý do |
|---|---|---|
| Phân tầng + import-linter | Quy ước miệng | Máy kiểm mỗi lần chạy; luật 5 thành phép kiểm bảo mật tự động |
| Truyền tham số tường minh | Biến toàn cục / thread-local "tenant hiện tại" | Không thể quên xoá biến giữa hai yêu cầu |
| `def` đồng bộ + psycopg đồng bộ | `async` + driver bất đồng bộ | Đơn giản, dễ gỡ lỗi; tải đồ án nhỏ |
| SQL viết tay, không ORM | SQLAlchemy | Câu truy vấn véc-tơ có lọc quyền là trọng tâm đồ án — phải nhìn thấy nguyên văn |
| FastAPI | Flask, Django | Có sẵn kiểm dữ liệu bằng Pydantic và Swagger; nhẹ hơn Django |

---

## ❓ Hội đồng có thể hỏi

**1. Làm sao bảo đảm không ai "lỡ" đưa đoạn chưa lọc quyền cho mô hình?**
> Ba lớp: ghép lời nhắc chỉ nhận kiểu `AuthorizedChunk`; kiểu đó đòi đúng dấu niêm phong, sai là lỗi ngay lúc tạo; import-linter cấm mọi gói ngoài `vectorstore` nhập tệp dấu. Muốn lách phải sửa `pyproject.toml` — lộ rõ khi xem lại mã.

**2. Một yêu cầu đi qua những lớp kiểm nào?**
> Mã tương quan → chặn cỡ thân → JWT → doanh nghiệp còn phục vụ → gói có trợ lý → tài khoản còn hoạt động → quyền → mới tới hàm. Trượt bước nào thì dừng ở đó với câu báo riêng.

**3. Vì sao chặn cỡ tệp trước cả bước xác thực?**
> Để người chưa đăng nhập không đẩy được thân yêu cầu hàng GB làm đầy bộ nhớ hay đĩa tạm. Lớp chặn thấy `Content-Length` > 21 MB thì trả 400 ngay; thân gửi kiểu chunked thì đếm dần và cắt khi vượt.

**4. Thiếu biến môi trường thì sao?**
> Service không khởi động được, và báo rõ tên biến thiếu, ví dụ *"SFLOW_JWT_SECRET_BASE64 phải ít nhất 32 byte"*. Lỗi lộ lúc triển khai chứ không đợi người dùng hỏi.

**5. Sao không dùng `async` cho nhanh?**
> Thời gian chủ yếu nằm ở chờ Gemini (giây), không ở CPU. Bể luồng của FastAPI đủ cho tải đồ án; mã đồng bộ dễ đọc, dễ đặt điểm dừng gỡ lỗi. Nếu cần tải lớn có thể chuyển dần sang `async` — tầng dưới không phụ thuộc cách điểm cuối được gọi.

---

## 📂 Nguồn trong code

- Luật tầng: [pyproject.toml](../../../sflow-rag/pyproject.toml)
- Dựng ứng dụng, thành phần chung, chuỗi kiểm, cấu hình: [main.py](../../../sflow-rag/src/sflow_rag/main.py), [context.py](../../../sflow-rag/src/sflow_rag/context.py), [deps.py](../../../sflow-rag/src/sflow_rag/deps.py), [config.py](../../../sflow-rag/src/sflow_rag/config.py)
- Mã tương quan: [common/request_id.py](../../../sflow-rag/src/sflow_rag/common/request_id.py)
- Chặn cỡ thân yêu cầu: [knowledge/upload_limit.py](../../../sflow-rag/src/sflow_rag/knowledge/upload_limit.py)
