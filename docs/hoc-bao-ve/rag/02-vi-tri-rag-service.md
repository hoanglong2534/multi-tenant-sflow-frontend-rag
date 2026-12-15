# Chương 02 — Vị trí `rag-service` trong SFLOW

## ⚡ Đọc nhanh

- `rag-service` là **một service Python** (FastAPI) đứng ngang hàng 5 service Java. Traefik đưa mọi yêu cầu `/api/t/ai/**` và `/api/t/knowledge/**` **thẳng** tới nó.
- Nó **chỉ sở hữu 7 bảng tri thức** trong CSDL từng doanh nghiệp. Mọi dữ liệu khác (quyền, đơn vị, đơn, gói) lấy **qua API** — không đọc bảng của service khác, không chạm Master DB.
- Hai ngôn ngữ nói chuyện được nhờ **hợp đồng**: ba bí mật dùng chung (khoá JWT, khoá AES, mã nội bộ) + khuôn phản hồi bốn khoá `{success, data, meta, error}`.
- **BE giả lập** (`dev/be_stub/`) đóng vai các service Java, nên làm xong RAG trước khi có backend thật; nối thật **chỉ đổi biến** `SFLOW_URL_*`.
- Hàm tra cứu đơn gọi API bằng **mã thông báo của chính người hỏi**.

---

## 📘 Kiến thức nền

### Microservice và hợp đồng

Khi hệ thống chia thành nhiều service, mỗi service là một chương trình riêng, có thể viết bằng ngôn ngữ riêng, nói chuyện qua HTTP. Thứ giữ cho cả hệ không vỡ là **hợp đồng** (contract): đường dẫn nào, gửi gì, nhận về JSON khuôn nào, lỗi mã gì.

> 💡 **Ví dụ đời thường:** hai phòng ban dùng chung một **mẫu công văn**. Phòng A soạn bằng Word, phòng B viết tay — không sao, miễn là đúng mẫu.

### Hai cách lấy dữ liệu của service khác

| Cách | Ví dụ | Hệ quả |
|---|---|---|
| **Đọc thẳng bảng** | `SELECT * FROM users WHERE …` | Nhanh, nhưng service kia đổi tên cột là mình hỏng |
| **Gọi API** | `GET /internal/users/me/access-profile` | Thêm một lượt gọi mạng, nhưng chỉ phụ thuộc hợp đồng |

SFLOW chọn cách thứ hai cho `rag-service` (quyết định RAD-02).

---

## 🔧 Trong SFLOW

### 1. Sơ đồ vị trí

Cụm K3s thật chạy **sáu service**: `auth`, `org` (gánh luôn phần nền tảng: doanh nghiệp, gói, hoá đơn), `form`, `workflow`, `ticket` (gánh luôn thông báo), `rag`.

```mermaid
flowchart LR
    B["Trình duyệt<br/>sflow-frontend"] -->|HTTPS| CF["Cloudflare Tunnel<br/>sflow.io.vn"]
    CF --> T["Traefik"]
    T -->|"/api/t/(ai|knowledge)/**"| R["rag-service :8086<br/>Python 3.13 + FastAPI"]
    T -->|"/api/** còn lại"| J["5 service Java<br/>auth · org · form · workflow · ticket"]
    R -->|"/internal/** + X-Internal-Token"| ORG["org-service"]
    R -->|"API đơn, mã thông báo của người hỏi"| TK["ticket-service"]
    ORG -->|"/internal/** của rag"| R
    R -->|"mỗi doanh nghiệp một bể"| DB[("CSDL riêng từng doanh nghiệp<br/>7 bảng tri thức + pgvector")]
    R --> RD[("Redis — khoá rag:*")]
    R -->|"google-genai"| G["Gemini API"]
```

Ba điều cần nhớ:
1. **Trình duyệt gọi thẳng `rag-service`** qua Traefik — không vòng qua service Java.
2. **`/internal/**` không đi qua Traefik**: chỉ gọi trong cụm bằng tên service. Mã `X-Internal-Token` là lớp bảo vệ thứ hai, phòng khi một pod bị chiếm.
3. **`rag-service` không kết nối Master DB.** Thông số CSDL của doanh nghiệp nó hỏi org-service qua API (chương 04).

> 🔗 **Phía backend:** luật định tuyến nằm ở `infra/apps/backend-ingress-route.yaml` của repo backend: ``PathRegexp(`^/api/t/(knowledge|ai)(/.*)?$`)`` → `rag-service`; `/api/t/auth/*` → `auth-service`; `/api/t/users|departments|roles…` → `org-service`; `/api/t/tickets…` → `ticket-service`. 📂 [backend-ingress-route.yaml](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps/backend-ingress-route.yaml>)

### 2. Sở hữu dữ liệu

`rag-service` chỉ sở hữu:
- **7 bảng tri thức** trong CSDL từng doanh nghiệp: `knowledge_documents`, `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`, `chat_sessions`, `chat_messages`, `llm_usage_logs` (+ bảng phiên bản lược đồ `rag_schema_version`);
- thư mục tệp tri thức;
- các khoá Redis bắt đầu bằng `rag:`.

Hệ quả thấy ngay trong lược đồ: 7 bảng **chỉ lưu id** người dùng, đơn vị, vai trò — **không có khoá ngoại** sang bảng của service khác. Tên thì lấy qua API khi cần hiện.

> 💡 **Ví dụ:** đơn vị "Phòng Nhân sự" (id 6) bị xoá ở org-service → tài liệu gắn phạm vi đơn vị 6 không còn ai khớp → tự "đóng", không ai đọc được, mà không cần xoá dây chuyền giữa hai service.

📂 Xem code: [migrations/sql/V1__knowledge.sql](../../../sflow-rag/src/sflow_rag/migrations/sql/V1__knowledge.sql)

### 3. Ba bí mật dùng chung

Cả sáu service dùng **cùng giá trị**, cấp từ Secret của cụm. Ở `rag-service`, chỉ đọc ở **một chỗ**: `config.py`.

| Biến | Để làm gì |
|---|---|
| `SFLOW_JWT_SECRET_BASE64` | Khoá ký mã thông báo HS256 (≥ 32 byte). auth-service **ký**, rag-service chỉ **kiểm** |
| `SFLOW_APP_AES_KEY_BASE64` | Khoá AES-256-GCM (đúng 32 byte): giải mật khẩu CSDL doanh nghiệp, mã hoá khoá Gemini riêng |
| `SFLOW_INTERNAL_TOKEN` | Mã xác thực lời gọi nội bộ, gửi trong tiêu đề `X-Internal-Token` |

`config.py` **dừng service ngay lúc khởi động** nếu thiếu địa chỉ service hay khoá sai độ dài — đỡ lỗi khó hiểu lúc chạy.

> 💡 **Ví dụ:** đặt nhầm `SFLOW_APP_AES_KEY_BASE64` thành khoá 16 byte → service không lên, nhật ký báo *"SFLOW_APP_AES_KEY_BASE64 phải đúng 32 byte, đang có 16"*.

Hai ngôn ngữ phải ra cùng kết quả mã hoá, nên hợp đồng có **bộ số kiểm** (test vector): một khoá, một nonce, một bản rõ `Tenant@Pass-2026` cố định phải ra đúng một chuỗi mã hoá cho trước — cả Java lẫn Python cùng kiểm.

📂 Xem code: [config.py](../../../sflow-rag/src/sflow_rag/config.py) · [security/crypto.py](../../../sflow-rag/src/sflow_rag/security/crypto.py) · [tests/unit/test_crypto.py](../../../sflow-rag/tests/unit/test_crypto.py)

### 4. Khuôn phản hồi bốn khoá

Mọi phản hồi — kể cả `/internal/**` — có đủ `success`, `data`, `meta`, `error`, tên trường camelCase, giống service Java. Lỗi 500 có thêm `error.reference` 8 ký tự hex, trùng mã ghi trong nhật ký kỹ thuật. Ngoại lệ duy nhất: `GET /health` trả `{"status": "UP"}` cho bộ thăm dò của cụm.

> 💡 **Ví dụ** phản hồi lỗi:
> ```json
> {"success": false, "data": null, "meta": null,
>  "error": {"code": "MSG-57", "message": "Trợ lý ảo hiện không trả lời được. Vui lòng thử lại sau ít phút."}}
> ```

> 🔗 **Phía backend:** service Java dựng cùng khuôn bằng `ApiResponse` và `GlobalExceptionHandler` của `libs/common`. 📂 [ApiResponse.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/response/ApiResponse.java>)

### 5. Hai kiểu gọi nội bộ

| Kiểu | Khi nào | Tiêu đề gửi | Doanh nghiệp xác định từ |
|---|---|---|---|
| **A — thay mặt người dùng** | Đang phục vụ một câu hỏi, cần biết *ai* | `Authorization: Bearer <mã của người dùng>` + `X-Internal-Token` | Claim `tenant` trong mã thông báo |
| **B — theo mã doanh nghiệp** | Việc nền không có người dùng (đánh chỉ mục, quét bù) | `X-Internal-Token` | Đường `/internal/tenants/{mã}/…` |

Bộ gọi HTTP tự gắn tiêu đề theo kiểu:

```python
# sflow-rag/src/sflow_rag/clients/http.py — _headers
headers = {"Accept-Language": context.language, "Accept": "application/json"}
if path.startswith(INTERNAL_PREFIX):                 # chỉ đường /internal/ mới mang mã nội bộ
    headers["X-Internal-Token"] = self._internal_token
if context.user_token is not None:                   # kiểu A: chuyển tiếp nguyên mã của người dùng
    headers["Authorization"] = f"Bearer {context.user_token}"
if context.request_id is not None:                   # mã tương quan đi xuyên service
    headers["X-Request-Id"] = context.request_id
```

Quy ước chờ và thử lại: chờ kết nối 2 giây, chờ đọc 10 giây · `GET` được thử lại **một lần** khi lỗi mạng hoặc 5xx · `POST` **không bao giờ** thử lại (có thể ghi trùng).

📂 Xem code: [clients/](../../../sflow-rag/src/sflow_rag/clients)

### 6. Điểm cuối nội bộ — hai chiều

**`rag-service` gọi sang backend** (nhóm theo việc):

| Nhóm | Ví dụ điểm cuối | Dùng để |
|---|---|---|
| Thông số doanh nghiệp | `GET /internal/tenants/{mã}/runtime` | Thông số CSDL (mật khẩu đã mã hoá) + gói (có trợ lý không, hạn mức) |
| Hạn mức | `POST …/usage/ai-calls/reserve` · `…/release` · `PUT …/usage/knowledge-chunks` | Giữ chỗ / hoàn lượt hỏi tháng, báo tổng số đoạn |
| Quyền | `GET /internal/users/me/access-profile` | Chuỗi đơn vị, vai trò, quyền của người hỏi |
| Danh bạ, khoá, nhật ký | `/internal/directory` · `…/settings/llm-key` · `…/audit-logs` | Đổi id ra tên · khoá Gemini riêng · ghi nhật ký hoạt động |
| Đơn (API công khai) | `GET /api/tickets/mine`, `/assigned`, `/department`, `/{id}` | Bốn hàm tra cứu đơn, gọi bằng mã của người hỏi |

**Backend gọi `rag-service`** — cần cả `X-Internal-Token` lẫn mã thông báo của người thao tác:

| Điểm cuối | Ai gọi | Dùng để |
|---|---|---|
| `GET /internal/personal-data/{userId}` | org-service | Xuất dữ liệu cá nhân (phiên và tin nhắn trợ lý) |
| `POST /internal/personal-data/{userId}/anonymize` | org-service | Ẩn danh người dùng bị xoá |
| `GET /internal/storage/knowledge-files` | ticket-service | Dung lượng tệp tri thức, để chặn khi vượt dung lượng gói |

> 🔗 **Phía backend:** các điểm cuối nội bộ của org-service nằm ở `AdditionalOrgContractController`; bộ lọc `TenantFilter` của `libs/common` kiểm `X-Internal-Token` cho mọi đường `/internal/**` (so bằng `MessageDigest.isEqual` — so thời gian hằng). 📂 [org-service/api/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/org-service/src/main/java/com/doan/sflow/org/api>)

### 7. Đổi đích bằng biến môi trường

Mỗi service đích có biến riêng `SFLOW_URL_<TÊN>`; không đặt thì dùng chung `SFLOW_BE_BASE_URL`.

| Biến | Máy dev | Trong cụm |
|---|---|---|
| `SFLOW_URL_PLATFORM` | trống → `http://localhost:9000` (BE giả lập) | `http://org-service:8082` — phần nền tảng nằm ở org-service |
| `SFLOW_URL_ORG` | trống | `http://org-service:8082` |
| `SFLOW_URL_TICKET` | trống | `http://ticket-service:8085` |

> Tài liệu kiến trúc vẽ tám service, có `platform-service` riêng. Cụm thật chạy **sáu**, phần nền tảng nằm trong org-service. Khi trình bày, theo hệ thống thật.

📂 Xem code: [deploy/k8s/configmap.yaml](../../../sflow-rag/deploy/k8s/configmap.yaml)

### 8. BE giả lập `dev/be_stub/`

**Là gì:** một ứng dụng FastAPI nhỏ đóng vai org-service (cả phần nền tảng) và ticket-service, trả đúng mọi điểm cuối của hợp đồng từ dữ liệu mẫu JSON (`seed/minhlong.json`, `daiviet.json`…).

**Vì sao không lệch hợp đồng:** phản hồi dựng từ **chính các mô hình Pydantic** mà `rag-service` dùng để đọc. Bộ kiểm hợp đồng (`tests/contract/`, 49 ca) chạy được với cả BE giả lập lẫn service Java thật:

```bash
uv run pytest -m contract --platform-url=http://... --org-url=http://... --ticket-url=http://...
```

**Cổng cho giao diện** (`fe_gateway.py`): trả vài điểm cuối khung giao diện cần (đăng nhập **không kiểm mật khẩu**, `/me`, cây đơn vị…) rồi chuyển nguyên `/api/t/ai/**`, `/api/t/knowledge/**` sang `rag-service`. Nhờ vậy mở được các màn trợ lý và kho tri thức của `sflow-frontend` mà không cần service Java (chương 18).

📂 Xem code: [dev/be_stub/](../../../sflow-rag/dev/be_stub)

### 9. Trạng thái nối với backend thật (30/11/2026)

| Hạng mục | Trạng thái |
|---|---|
| Mọi điểm cuối nội bộ backend phải làm | ✅ đã có trên bản chạy thật |
| Trợ lý trên `sflow.io.vn`: gọi Gemini, đánh chỉ mục, trả lời có trích dẫn | ✅ |
| Service Java gọi ba điểm cuối nội bộ của rag (xuất / ẩn danh dữ liệu cá nhân, dung lượng) | ✅ |
| Lọc tài liệu theo vai trò lấy từ chức danh | ✅ |
| Hàm xem chi tiết đơn theo mã | ✅ hỏi lại 30/11/2026: nhân viên hỏi mã đơn của mình, trưởng phòng hỏi mã đơn của nhân viên đều trả đúng bước, người giữ, hạn; nhân viên phòng khác nhận "không tìm thấy" (RBE-21 hết) |
| Ảnh `rag-service` trên bản chạy thật | ✅ dựng lại chiều 30/11/2026, đủ các bản sửa mới (mã tương quan ở lỗi 500, bỏ đuôi tên tài liệu khi nhúng, xử lý hết hạn mức ngày, phân biệt *đơn của tôi* với *việc chờ tôi*) — RBE-26 hết |
| Hành trình xuyên suốt trên backend thật | ✅ 30/11/2026: 68/69 phép kiểm API (phép trượt là dao động của mô hình ở câu sát ngưỡng), 18/18 ca giao diện |
| Lúc org-service ngừng ngắn | ⚠️ trợ lý trả 500 vì phải hỏi org-service hồ sơ quyền — lỗi vận hành phía backend (BE-106) |

Phần lớn kiểm thử tự động chạy với **BE giả lập** 🧪; đánh giá chất lượng chạy với **Gemini thật** ✅ (chương 15).

---

## ⚖️ Vì sao chọn & phương án đã loại

**Bối cảnh.** Phương án đầu là viết RAG bằng Java và đọc thẳng bảng của module đơn, tổ chức. Đối chiếu với mã backend thì thấy bảng thật **khác tài liệu CSDL ở nhiều cột** → đọc thẳng bảng thì mỗi lần bên kia đổi lược đồ, RAG phải viết lại truy vấn.

| Phương án | Vì sao loại |
|---|---|
| Java, đọc thẳng bảng module khác | Gắn chặt vào lược đồ đã lệch; phải tự viết bộ chia đoạn |
| Python đứng **sau** một service Java | Mỗi câu hỏi phải truyền mã tenant, phạm vi quyền, khoá riêng qua mạng; thêm một tiến trình |
| Python + LangChain / LlamaIndex | Che phần ghép lời nhắc và lọc quyền — đúng phần đồ án phải trình bày; kho véc-tơ dựng sẵn giả định một bảng chung |
| Java + Spring AI / LangChain4j | `PgVectorStore` dùng một bảng véc-tơ chung, lọc bằng JSON — không khớp mô hình mỗi doanh nghiệp một CSDL |

**Chọn:** Python 3.13 + FastAPI, lấy dữ liệu module khác **qua API**.

**Đánh đổi:**
- **Hai ngôn ngữ ở backend** — lệch hợp đồng chỉ lộ lúc chạy (rủi ro RR-20). Giảm bằng hợp đồng viết rõ + bộ số kiểm + BE giả lập + bộ kiểm hợp đồng.
- **Mỗi câu hỏi thêm một lượt lấy hồ sơ quyền** (đệm 30 giây).
- **Backend phải làm thêm khoảng mười điểm cuối nội bộ.**

**Được lại:** bốn hàm tra cứu đơn gọi API đơn bằng quyền của người hỏi → luật ai xem được đơn nào do chính ticket-service ép, không viết lại lần hai.

---

## ❓ Hội đồng có thể hỏi

**1. Vì sao backend hai ngôn ngữ? Có phức tạp hoá không?**
> Có thêm chi phí, đã ghi thành rủi ro. Lý do chọn: hệ sinh thái RAG mạnh nhất ở Python (SDK Gemini, bộ đọc PDF/DOCX, thư viện cho thực nghiệm bge-m3), và thư viện Java giả định một bảng véc-tơ chung, không khớp mô hình mỗi doanh nghiệp một CSDL. Hai bên chỉ chia sẻ **hợp đồng**: khoá JWT, khoá AES, mã nội bộ, khuôn bốn khoá — có bộ số kiểm và 49 ca kiểm hợp đồng.

**2. Vì sao không đọc thẳng bảng `users`, `tickets` cho nhanh?**
> Đọc thẳng là phụ thuộc lược đồ của service khác — đã lệch tài liệu khi đối chiếu. Qua API thì chỉ phụ thuộc hợp đồng; API đơn tự kiểm quyền bằng mã của người hỏi, nên trợ lý không thấy được đơn mà người đó không xem được trên giao diện; nối service thật chỉ đổi biến.

**3. Trình duyệt gọi thẳng `rag-service` thì ai kiểm mã thông báo?**
> Chính `rag-service`: dùng chung khoá HS256 với auth-service, kiểm ở mỗi yêu cầu, rồi lần lượt kiểm doanh nghiệp còn được phục vụ, gói có trợ lý, tài khoản còn hoạt động, có quyền hỏi (chương 13).

**4. `/internal/**` có bị người ngoài gọi được không?**
> Traefik không có luật nào khớp `/internal/`, nên từ Internet không tới được. Trong cụm, bên nhận còn đòi `X-Internal-Token`, so bằng phép so thời gian hằng. Thiếu hay sai → 403.

**5. BE giả lập có làm kết quả kiểm thử "đẹp giả" không?**
> BE giả lập chỉ thay **dữ liệu** của service Java, không thay logic RAG. Phản hồi dựng từ đúng mô hình mà rag-service đọc, bộ kiểm hợp đồng chạy được với service thật, chất lượng đo bằng Gemini thật. Trên bản chạy thật, trợ lý đã đánh chỉ mục và trả lời có trích dẫn.

**6. Nếu org-service sập thì trợ lý thế nào?**
> Hồ sơ quyền và thông số doanh nghiệp có đệm (30 giây và 5 phút), nên sập ngắn thì người đang dùng vẫn hỏi được tới khi đệm hết. Hết đệm thì trợ lý báo lỗi chung kèm mã tham chiếu, không đoán quyền — **thà từ chối còn hơn cho đọc sai**. `GET` được thử lại một lần.

---

## 📂 Nguồn trong code

- Biến môi trường, kiểm khoá lúc khởi động: [config.py](../../../sflow-rag/src/sflow_rag/config.py)
- Bộ gọi HTTP và client từng service: [clients/](../../../sflow-rag/src/sflow_rag/clients)
- Điểm cuối nội bộ rag cung cấp: [internal/](../../../sflow-rag/src/sflow_rag/internal) · kiểm mã nội bộ: [deps.py](../../../sflow-rag/src/sflow_rag/deps.py)
- Khuôn phản hồi, lỗi: [common/envelope.py](../../../sflow-rag/src/sflow_rag/common/envelope.py), [common/errors.py](../../../sflow-rag/src/sflow_rag/common/errors.py)
- BE giả lập: [dev/be_stub/](../../../sflow-rag/dev/be_stub) · kiểm hợp đồng: [tests/contract/](../../../sflow-rag/tests/contract)
