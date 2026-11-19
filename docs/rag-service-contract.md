# HỢP ĐỒNG TÍCH HỢP RAG-SERVICE VỚI CÁC SERVICE JAVA

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Hợp đồng tích hợp `rag-service` (RAG Service Integration Contract) — INT-MTA-01 |
| **Phiên bản** | v1.1 |
| **Ngày** | 19/11/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Mọi lời gọi **giữa `rag-service` (Python) và năm service Java**: bí mật dùng chung, quy ước gọi, API công khai mà `rag-service` gọi, điểm cuối nội bộ mỗi bên phải làm, yêu cầu với Tenant DB, định tuyến, cách đổi đích khi nối. Điểm cuối trình duyệt gọi `rag-service` (`EP-11-01` → `EP-11-24`) **không** chép lại ở đây — nguồn là `07` §14.
>
> **Vì sao có tài liệu này.** `rag-service` không đọc bảng của module khác (`05` §9.5, `03` ADR-25). Hai bên chỉ nối nhau qua HTTP, nên lệch tên trường hay đường dẫn chỉ lộ lúc chạy (`03` RR-20). Tài liệu này là **nguồn chân lý duy nhất** cho các lời gọi đó: thêm hay đổi điểm cuối thì sửa ở đây trước, rồi mới viết mã ở cả hai bên.
>
> **Người đọc.** Nhóm backend Java đọc §2, §3, §5, §7, §8 để làm phần của mình; §6 là những gì `rag-service` cung cấp cho service Java; §9, §10 dùng khi nối và kiểm.

---

## MỤC LỤC

1. [Nguyên tắc sở hữu dữ liệu](#1-nguyên-tắc-sở-hữu-dữ-liệu)
2. [Bí mật dùng chung](#2-bí-mật-dùng-chung)
3. [Quy ước chung](#3-quy-ước-chung)
4. [API công khai mà rag-service gọi](#4-api-công-khai-mà-rag-service-gọi)
5. [Điểm cuối nội bộ các service Java phải làm](#5-điểm-cuối-nội-bộ-các-service-java-phải-làm)
6. [Điểm cuối rag-service cung cấp](#6-điểm-cuối-rag-service-cung-cấp)
7. [Yêu cầu với Tenant DB](#7-yêu-cầu-với-tenant-db)
8. [Định tuyến](#8-định-tuyến)
9. [Đổi đích khi nối](#9-đổi-đích-khi-nối)
10. [Cách kiểm hợp đồng](#10-cách-kiểm-hợp-đồng)
11. [Tổng hợp việc phía service Java](#11-tổng-hợp-việc-phía-service-java)

---

# 1. Nguyên tắc sở hữu dữ liệu

| Bên | Sở hữu | Bên kia lấy bằng cách |
|---|---|---|
| `rag-service` | 7 bảng tri thức trong Tenant DB — `knowledge_documents`, `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`, `chat_sessions`, `chat_messages`, `llm_usage_logs` (`06` §3.3.27 → §3.3.33) — cộng bảng ghi phiên bản cấu trúc `rag_schema_version`, thư mục tệp tri thức, các khoá Redis tiền tố `rag:` | §6 |
| Service Java | Mọi bảng còn lại của Master DB và Tenant DB, tệp đính kèm đơn, các khoá Redis khác | §4, §5 |

Bốn điều suy ra:

1. `rag-service` **không mở kết nối tới Master DB**, không đọc hay ghi bảng nào ngoài 7 bảng của mình. Thông số kết nối Tenant DB nhận qua §5.1.
2. Service Java **không tạo, không sửa** 7 bảng tri thức trong migration của mình — `rag-service` tự tạo và nâng cấp (§7).
3. 7 bảng tri thức **chỉ lưu id** của người dùng, đơn vị, vai trò — không khoá ngoại sang bảng của module khác. Đơn vị hay vai trò bị xoá thì không người hỏi nào còn khớp phạm vi đó, tài liệu tự đóng — cùng ý nghĩa `SET NULL` ở `06`.
4. Quyền và phạm vi xem **đơn** do ticket-service kiểm: `rag-service` gọi API đơn bằng **chính mã thông báo của người hỏi** (§4), không tự suy phạm vi xem đơn (`BR-75`, `BR-76`).

---

# 2. Bí mật dùng chung

Ba bí mật, **cùng giá trị** ở cả sáu service, cấp từ một Secret của cụm (ví dụ `sflow-shared-secrets`), không bao giờ ghi vào Git hay nhật ký.

| Biến môi trường | Dùng để | Bên ký / mã hoá | Bên kiểm / giải mã |
|---|---|---|---|
| `SFLOW_JWT_SECRET_BASE64` | Khoá ký mã thông báo HS256 | auth-service | Mọi service, kể cả `rag-service` |
| `SFLOW_APP_AES_KEY_BASE64` | Khoá AES-256-GCM cho mật khẩu Tenant DB và khoá mô hình ngôn ngữ của tenant | org-service (mật khẩu), `rag-service` (khoá mô hình) | `rag-service` (cả hai) |
| `SFLOW_INTERNAL_TOKEN` | Mã xác thực lời gọi nội bộ, gửi trong tiêu đề `X-Internal-Token` | Bên gọi | Bên nhận mọi đường `/internal/**` |

## 2.1. Mã thông báo

Đúng `07` §1.2 và lớp `JwtService` của auth-service:

| Hạng mục | Quy định |
|---|---|
| Khoá | Giải base64 chuẩn của `SFLOW_JWT_SECRET_BASE64` ra **đúng 32 byte trở lên** |
| Tiêu đề | `{"alg":"HS256"}` — bên kiểm không dựa vào `typ` |
| Claim | `sub` — id người dùng **dạng chuỗi** (`"7"`) · `tenant` — mã tenant, **chỉ có ở mã thông báo tenant** · `iat`, `exp` — giây Unix |
| Thời hạn | 8 giờ |
| `rag-service` | **Chỉ kiểm**, không ký. Thiếu `tenant` → 403 `MSG-30`; sai chữ ký, quá hạn → 401 `MSG-16` |

**Bộ số kiểm.** Hai bên dùng để thử cài đặt của mình cho cùng kết quả:

| | Giá trị |
|---|---|
| Khoá (base64) | `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=` *(32 byte `00 01 … 1f`)* |
| Claim | `{"sub":"7","tenant":"minhlong","iat":1793232000,"exp":1793260800}` |
| Mã thông báo | `eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI3IiwidGVuYW50IjoibWluaGxvbmciLCJpYXQiOjE3OTMyMzIwMDAsImV4cCI6MTc5MzI2MDgwMH0.spwouHuDjIuUdF1s372Qh2KgEd2f8WDEKqhYfdwtWB4` |

Mốc `exp` trên đã qua khi đọc tài liệu này — bộ số chỉ để kiểm **chữ ký**; thử thì tắt kiểm thời hạn.

## 2.2. Chuỗi mã hoá AES-256-GCM

| Hạng mục | Quy định |
|---|---|
| Khoá | Giải base64 chuẩn của `SFLOW_APP_AES_KEY_BASE64` ra **đúng 32 byte** |
| Nonce | 12 byte ngẫu nhiên, **sinh mới mỗi lần mã hoá** |
| Thẻ xác thực | 16 byte (128 bit) |
| Dữ liệu kèm (AAD) | Không dùng |
| Bản rõ | Chuỗi UTF-8 |
| Chuỗi lưu | `base64( nonce ‖ bản mã ‖ thẻ )` — base64 chuẩn, có đệm `=` |
| Java | `Cipher.getInstance("AES/GCM/NoPadding")`, `GCMParameterSpec(128, nonce)`; `doFinal` đã trả *bản mã ‖ thẻ*, chỉ cần ghép `nonce` vào trước |
| Python | `cryptography` `AESGCM(key).encrypt(nonce, data, None)` cũng trả *bản mã ‖ thẻ* |

Dùng cho `tenants.db_password_encrypted` (`06` §3.2.3) và `tenant_settings.llm_api_key_encrypted` (`06` §3.3.10).

**Bộ số kiểm** (nonce cố định chỉ để kiểm — mã thật luôn sinh ngẫu nhiên):

| | Giá trị |
|---|---|
| Khoá (base64) | `ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8=` *(32 byte `20 21 … 3f`)* |
| Nonce (hex) | `000102030405060708090a0b` |
| Bản rõ | `Tenant@Pass-2026` |
| Chuỗi lưu | `AAECAwQFBgcICQoLCDczxiRBq7zdirrrFENsCl5ba0C7uHGdrXyt4aTDgis=` *(44 byte sau khi giải base64: 12 + 16 + 16)* |

## 2.3. Mã xác thực nội bộ

- Mọi yêu cầu tới `/internal/**` mang tiêu đề `X-Internal-Token: <SFLOW_INTERNAL_TOKEN>`.
- Bên nhận so bằng phép so **thời gian hằng**. Thiếu hoặc sai → **403 `MSG-30`**, không nói rõ lý do.
- `/internal/**` không đi qua Traefik (§8) — mã này là lớp thứ hai, phòng khi một pod trong cụm bị chiếm.

---

# 3. Quy ước chung

## 3.1. Hai kiểu gọi nội bộ

| Kiểu | Khi nào | Tiêu đề gửi kèm | Tenant xác định từ |
|---|---|---|---|
| **A — thay mặt người dùng** | Lời gọi xảy ra trong lúc phục vụ một yêu cầu của người dùng và cần biết *ai* | `Authorization: Bearer <mã thông báo của người dùng>` (chuyển tiếp nguyên văn) · `X-Internal-Token` · `Accept-Language` | Claim `tenant` — bên nhận kiểm mã thông báo như mọi yêu cầu khác (`07` §1.1) |
| **B — theo mã tenant** | Lời gọi không gắn với người hỏi, hoặc **việc nền** không có người dùng (đánh chỉ mục, quét bù) | `X-Internal-Token` · `Accept-Language` nếu có | Đoạn `{tenantCode}` trên đường dẫn `/internal/tenants/{tenantCode}/…` |

- Kiểu B **chỉ** dùng ở đường `/internal/tenants/{tenantCode}/…`. Bên nhận đặt ngữ cảnh tenant theo mã trên đường dẫn **chỉ khi** `X-Internal-Token` đúng — quy tắc *"không tin mã tenant trên địa chỉ"* của `BR-16` vẫn giữ cho mọi đường công khai.
- Mã tenant sai định dạng (`^[a-z0-9-]{3,30}$`) hoặc không tồn tại → **404 `MSG-32`**.
- Trong cụm, hai service khác nhau có thể cùng có đường bắt đầu `/internal/tenants/` — không trùng, vì định tuyến nội bộ theo tên service (§8), không theo đường dẫn.

## 3.2. Khuôn phản hồi và lỗi

- **Đúng envelope bốn khoá** của `07` §1.3 — `success`, `data`, `meta`, `error` luôn có mặt — kể cả đường `/internal/**`. Thành công `200` (tạo mới `201`), xoá trả `200` với `data: null`.
- Mã HTTP và `error.code` theo `07` §1.4. Lỗi 500 có `error.reference`.
- Thời điểm ISO-8601 UTC có `Z`; ngày `yyyy-MM-dd` và tháng `yyyy-MM` **theo giờ Việt Nam**; id là số nguyên; tên trường camelCase (`07` §1.6).
- Thêm trường mới vào phản hồi là thay đổi **tương thích** — bên đọc bỏ qua trường lạ. Bỏ, đổi tên, đổi kiểu một trường là thay đổi **phá vỡ** — sửa tài liệu này trước.

## 3.3. Thời gian chờ, thử lại, đệm

| Hạng mục | Quy định |
|---|---|
| Thời gian chờ phía `rag-service` | Kết nối 2 giây, đọc 10 giây |
| Mục tiêu phía service Java | §5.1 và §5.2.1 — hai điểm cuối gọi ở mọi yêu cầu — dưới **200 ms** ở p95 |
| Thử lại | `rag-service` thử lại **một lần** với `GET` khi lỗi mạng hoặc 5xx. **Không** thử lại `POST`; `PUT` ở §5.1.4 đặt giá trị tuyệt đối nên thử lại an toàn |
| Đệm phía `rag-service` | Thông số tenant (§5.1.1) 5 phút trên Redis · hồ sơ quyền (§5.2.1) 30 giây · khoá mô hình (§5.2.3) 30 giây trên Redis, **bản đã mã hoá**, `rag-service` xoá ngay khi chính nó lưu hay gỡ khoá · mức dùng tháng hiện tại (§5.1.5) 30 giây trên Redis, xoá khi giữ chỗ hay hoàn lượt (§5.1.3) · không đệm phần còn lại |
| Mã tương quan | `X-Request-Id`: service nhận yêu cầu dùng mã người gọi gửi, thiếu (Traefik không tự sinh) hoặc sai dạng thì tự sinh; trả lại mã trong tiêu đề phản hồi; chuyển tiếp nguyên văn khi gọi service khác; ghi vào mọi dòng nhật ký kỹ thuật (`requestId=…`) để dò một yêu cầu xuyên service. Mã hợp lệ: chữ, số, `._:-`, tối đa 128 ký tự |

## 3.4. `rag-service` đổi lỗi của service Java thế nào

| Service Java trả | `rag-service` trả cho trình duyệt |
|---|---|
| 401 ở lời gọi kiểu A | 401 `MSG-16` |
| 403, 404 ở API đơn (§4) | Hàm tra cứu trả **rỗng**, không lộ lý do; `EP-11-20` theo `ticketId` → 404 `MSG-32` |
| 403, 404 ở điểm cuối nội bộ | 500 `MSG-50` / `MSG-59` kèm `reference` — đây là lỗi tích hợp, không phải lỗi người dùng |
| 5xx, hết thời gian chờ, mất kết nối | 500 `MSG-50` ở thao tác đọc, `MSG-59` ở thao tác ghi, kèm `reference` |
| Phản hồi thiếu trường, sai kiểu | Như dòng trên; nhật ký kỹ thuật ghi **tên service, đường dẫn, tên trường** lệch |

Không kết nối được Tenant DB → 503 `MSG-51`; dịch vụ mô hình ngôn ngữ không trả lời → 503 `MSG-57` (`07` §1.4).

---

# 4. API công khai mà rag-service gọi

Kiểu A — chuyển tiếp mã thông báo của người hỏi tới **API công khai** của ticket-service (`07` §12), như trình duyệt gọi. Không cần `X-Internal-Token`. ticket-service tự kiểm quyền và phạm vi xem đơn — đó là lớp chặn thật của bốn hàm tra cứu (`BR-75`, `BR-76`, `FR-72` kịch bản 3).

Bảng chỉ ghi **trường `rag-service` đọc**; phản hồi đủ ở `07`.

| Việc của `rag-service` | Điểm cuối | Tham số gửi | Trường đọc |
|---|---|---|---|
| Hàm *đơn của tôi* | `EP-08-09` `GET /api/t/tickets/mine` | `status` (lặp) · `size=10` · `sort=submittedAt,desc` | Mỗi dòng: `id`, `ticketCode`, `form.formName`, `submittedAt`, `status`, `currentStep { stepNo, stepCount, stepName }`, `assignee.fullName`, `dueDate`, `overdue` |
| Hàm *việc chờ tôi xử lý* | `EP-08-10` `GET /api/t/tickets/assigned` | `size=10` | Như trên, thêm `creator.fullName`, `priority` |
| Hàm *đơn của đơn vị tôi phụ trách* | `EP-08-12` `GET /api/t/tickets/department` | `departmentId` (tuỳ chọn) · `status` · `size=10` | Như dòng *việc chờ* |
| Hàm *chi tiết đơn* — bước 1: đổi mã đơn ra id | `EP-08-08` `GET /api/t/tickets` *(chỉ khi người hỏi có `TICKET_VIEW_ALL`)*, rồi `EP-08-11` `/related`, `EP-08-12` `/department`, `EP-08-10` `/assigned` | `q=<mã đơn>` · `size=5` | Dòng có `ticketCode` **trùng khít** → `id`. Dừng ở danh sách đầu tiên thấy |
| Hàm *chi tiết đơn* — bước 2 | `EP-08-14` `GET /api/t/tickets/{id}` | — | `ticketCode`, `status`, `priority`, `form { formName, category.categoryName }`, `creator.fullName`, `submittedAt`, `completedAt`, `currentStepId`, `steps[] { id, stepNo, stepName, status, assignee.fullName, delegatedFrom.fullName, completedAt, dueDate }`. **Không đọc** `values`, `attachments` |
| Tài liệu liên quan ở trang soạn đơn (`EP-11-20` `formId`) | `EP-08-02` `GET /api/t/tickets/form-catalog/{formId}` | — | `formCode`, `formName`, `category.categoryName` |
| Tài liệu liên quan ở chi tiết đơn (`EP-11-20` `ticketId`) | `EP-08-14` | — | `form { formCode, formName, category.categoryName }`, `currentStepId` → `steps[].stepName` |

- **Không có hàm ghi.** Yêu cầu duyệt, tạo, sửa bị từ chối bằng lời giải thích (`BR-77`) — `rag-service` không gọi điểm cuối ghi nào của ticket-service.
- Bước 1 của hàm *chi tiết đơn* dò lần lượt các danh sách vì không có điểm cuối tra đơn theo mã; danh sách nào trả 403 thì bỏ qua và dò danh sách kế.
- `category` ở `EP-08-02` và `form.category` ở `EP-08-14` có từ bản `07` cùng ngày với tài liệu này; `null` khi mẫu đơn chưa phân loại.

---

# 5. Điểm cuối nội bộ các service Java phải làm

Mỗi điểm cuối: kiểu gọi (§3.1), mẫu yêu cầu, mẫu phản hồi (chỉ ghi `data` — envelope theo §3.2), lỗi riêng. Lỗi chung của §2.3, §3.1 không ghi lại.

## 5.1. Điểm cuối nền tảng — org-service

### 5.1.1. `GET /internal/tenants/{tenantCode}/runtime` — thông số chạy của một tenant

Kiểu B. `rag-service` gọi ở **mọi yêu cầu** (đệm 5 phút) và ở mọi việc nền, để biết tenant còn được phục vụ không, kết nối Tenant DB nào, gói cho phép gì.

```json
{
  "tenantCode": "minhlong",
  "tenantName": "Công ty TNHH Minh Long",
  "status": "ACTIVE",
  "effectiveDate": "2026-01-01",
  "expireDate": "2027-12-31",
  "datasource": {
    "host": "sflow-pg-rw.sflow.svc.cluster.local",
    "port": 5432,
    "dbName": "tenant_minhlong",
    "dbUser": "tenant_minhlong_app",
    "dbPasswordEncrypted": "AAECAwQFBgcICQoL…"
  },
  "package": {
    "packageCode": "ADVANCED",
    "packageName": "Nâng cao",
    "aiEnabled": true,
    "maxAiCallsPerMonth": 500,
    "maxKnowledgeChunks": 5000,
    "storageLimitGb": 5
  }
}
```

| Trường | Nguồn ở `06` | Ghi chú |
|---|---|---|
| `status` | `tenants.status` | **Đã áp `BR-85`**: quá `expireDate` mà còn `ACTIVE` thì trả `EXPIRED` (và org-service tự ghi chuyển trạng thái) |
| `datasource.*` | `tenants.db_host`, `db_port`, `db_name`, `db_user`, `db_password_encrypted` | Mật khẩu **giữ nguyên bản mã hoá** §2.2 — chỉ `rag-service` giải |
| `package.aiEnabled` | `service_packages.features_json` khoá `ai` | `false` → `rag-service` chặn mọi điểm cuối của trợ lý bằng 403 `MSG-31` (`FR-75`) |
| `package.maxAiCallsPerMonth`, `maxKnowledgeChunks`, `storageLimitGb` | Cột cùng tên của `service_packages` | `null` = không giới hạn |

`rag-service` ánh xạ trạng thái: `SUSPENDED` → 403 `MSG-13`, `EXPIRED` → 403 `MSG-14`, `TERMINATED` → 403 `MSG-15`, `ACTIVE` nhưng chưa tới `effectiveDate` → 403 `MSG-18`, trạng thái khác `ACTIVE` → 403 `MSG-30`. Việc nền bỏ qua tenant không `ACTIVE`.

Platform-service **xoá khoá đệm** `rag:runtime:<tenantCode>` trên Redis khi đổi trạng thái hoặc gói của tenant — không thì tối đa 5 phút sau `rag-service` mới thấy.

### 5.1.2. `GET /internal/tenants?aiEnabled=true` — danh sách tenant cho việc nền

Kiểu B (không có `{tenantCode}`). Bộ quét bù của hàng đợi đánh chỉ mục gọi mỗi 2 phút (`ADR-26`) để biết phải quét Tenant DB nào.

```json
[ { "tenantCode": "minhlong" }, { "tenantCode": "daiviet" } ]
```

Chỉ tenant `ACTIVE` có gói bật `ai`. Danh sách nhỏ, trả cả mảng, `meta: null` (`07` §1.5).

### 5.1.3. Giữ chỗ và hoàn lượt hỏi

`POST /internal/tenants/{tenantCode}/usage/ai-calls/reserve` — kiểu B. Gọi **trước** khi gọi mô hình trả lời, chỉ khi tenant dùng khoá của nền tảng (`FR-70`). Thân rỗng.

```json
{ "granted": true, "month": "2026-10", "used": 243, "limit": 500 }
```

- Một câu `UPDATE tenant_usages SET ai_call_count = ai_call_count + 1 WHERE … AND (hạn mức IS NULL OR ai_call_count < hạn mức)` trên dòng của tháng hiện tại theo giờ Việt Nam; chưa có dòng thì tạo (`07` EP-11-18 bước 3).
- **Hết lượt không phải lỗi**: trả `200` với `granted: false`, `used` = `limit`. `rag-service` tự dựng 429 `MSG-44` kèm tên gói và hạn mức.

`POST /internal/tenants/{tenantCode}/usage/ai-calls/release` — kiểu B. Gọi khi mô hình lỗi sau khi đã giữ chỗ.

```json
{ "month": "2026-10" }
```

Giảm `ai_call_count` của **đúng tháng đã giữ chỗ** (giữ chỗ lúc 23:59 ngày cuối tháng, hoàn lúc 00:00 tháng sau vẫn trả về tháng cũ), không xuống dưới 0. Phản hồi `{ "month": "2026-10", "used": 242 }`.

### 5.1.4. `PUT /internal/tenants/{tenantCode}/usage/knowledge-chunks` — số đoạn tri thức

Kiểu B. Gọi sau khi một tài liệu kích hoạt hoặc bị xoá (`BR-90`). Thân `{ "count": 3180 }` — **giá trị tuyệt đối**, ghi vào `tenant_usages.knowledge_chunk_count` của tháng hiện tại. Phản hồi `{ "month": "2026-10", "count": 3180 }`. Trần số đoạn do `rag-service` tự kiểm trên bảng của mình; cột này phục vụ màn giám sát của nền tảng.

### 5.1.5. `GET /internal/tenants/{tenantCode}/usage?month=yyyy-MM` — mức dùng theo tháng

Kiểu B. Cho trang *Mức dùng trợ lý* (`EP-11-21`) và phần tóm tắt đầu trang kho tri thức (`EP-11-01`). Thiếu `month` thì lấy tháng hiện tại.

```json
{
  "month": "2026-10",
  "hasData": true,
  "aiCallCount": 243,
  "knowledgeChunkCount": 3180,
  "months": ["2026-10", "2026-09", "2026-08"]
}
```

`months` — mọi tháng có dòng `tenant_usages`, mới nhất trước. Tháng không có dòng → `hasData: false`, các số bằng 0. `month` sai định dạng → 400 `MSG-58`.

## 5.2. org-service

### 5.2.1. `GET /internal/users/me/access-profile` — hồ sơ quyền của người hỏi

Kiểu A. `rag-service` gọi ở mọi yêu cầu (đệm 30 giây) để kiểm quyền và dựng phạm vi đọc tài liệu (`BR-92`).

```json
{
  "userId": 7,
  "fullName": "Trần Thị Bình",
  "status": "ACTIVE",
  "mustChangePassword": false,
  "language": "vi",
  "departmentId": 12,
  "departmentChain": [12, 4, 1],
  "roleIds": [3, 5],
  "permissions": ["TICKET_CREATE", "TICKET_VIEW_OWN", "KNOWLEDGE_QUERY"],
  "managedDepartmentIds": [12]
}
```

| Trường | Cách tính |
|---|---|
| `status` | `users.status`; người đã xoá mềm hoặc ẩn danh trả `INACTIVE` |
| `departmentChain` | Đơn vị của người dùng **rồi lần lượt lên tới đơn vị gốc**; rỗng khi chưa xếp đơn vị. Tài liệu phạm vi *đơn vị* gồm cả đơn vị con, nên người ở đơn vị 12 đọc được tài liệu gắn đơn vị 4 hay 1 |
| `roleIds` | Vai trò gán trực tiếp **hợp** vai trò mặc định theo chức danh (`user_roles` ∪ `position_roles`), không trùng |
| `permissions` | Tập mã quyền của các vai trò trên — đúng tập mà `libs/common` dùng để kiểm quyền |
| `managedDepartmentIds` | Các đơn vị người dùng **đang là trưởng** (`departments.manager_id`), không kèm đơn vị con |

`rag-service` xử lý: `LOCKED` → 403 `MSG-12`; `INACTIVE` → 401 `MSG-16`; `mustChangePassword` → 403 `MSG-30`. Người dùng không tồn tại → 404 → `rag-service` trả 401 `MSG-16`.

### 5.2.2. `GET /internal/directory` — tên theo id

Kiểu A. Cho bảng tài liệu và trang chi tiết: tên đơn vị, vai trò trong phạm vi đọc, tên người tải lên. `rag-service` gom id của **cả trang** rồi gọi **một lần**.

Tham số lặp: `departmentIds`, `roleIds`, `userIds` — mỗi loại tối đa 200, quá thì 400 `MSG-58`.

```json
{
  "departments": [ { "id": 4, "name": "Phòng Kế toán", "parentId": 1 } ],
  "roles": [ { "id": 5, "name": "Kế toán viên" } ],
  "users": [ { "id": 7, "fullName": "Trần Thị Bình" } ]
}
```

Id không tồn tại (đã xoá) **không có** trong kết quả — không phải lỗi. Người đã ẩn danh trả tên đã ẩn danh.

### 5.2.3. Khoá mô hình ngôn ngữ riêng của tenant

Kiểu B — vì **việc nền đánh chỉ mục cũng cần khoá riêng** (`07` EP-11-11: *"tài liệu đánh chỉ mục sau đó cũng nhúng bằng khoá riêng"*) mà không có mã thông báo người dùng. org-service chỉ lưu và trả **bản đã mã hoá** §2.2, không bao giờ giải mã.

| Đường | Thân | `data` trả |
|---|---|---|
| `GET /internal/tenants/{tenantCode}/settings/llm-key` | — | `{ "encryptedKey": "…" \| null, "updatedAt": "2026-10-20T03:00:00Z" \| null }` |
| `PUT /internal/tenants/{tenantCode}/settings/llm-key` | `{ "encryptedKey": "…" }` — ≤ 500 ký tự (bằng cột `VARCHAR(500)`; khoá rõ dài tới 347 ký tự thì bản mã hoá còn vừa — `rag-service` chặn khoá dài hơn trước khi gọi) | Như `GET` |
| `DELETE /internal/tenants/{tenantCode}/settings/llm-key` | — | `null` |

Ghi vào `tenant_settings.llm_api_key_encrypted`. `updatedAt` là `tenant_settings.updated_at` — `06` không có cột mốc riêng cho khoá. Nhật ký `LLM_KEY_CHANGE` do `rag-service` ghi qua §5.2.4, không phải điểm cuối này.

### 5.2.4. `POST /internal/tenants/{tenantCode}/audit-logs` — ghi nhật ký tenant

Kiểu B. `rag-service` gọi **ngay sau khi lưu** thao tác của mình (`05` §9.2 luật 4); gọi lỗi thì ghi cảnh báo vào nhật ký kỹ thuật, không chặn thao tác.

```json
{
  "actorUserId": 7,
  "action": "LLM_KEY_CHANGE",
  "targetType": "TENANT_SETTINGS",
  "targetId": "1",
  "detail": "Đặt khoá riêng",
  "ipAddress": "203.113.10.5"
}
```

- `action` chỉ nhận `LLM_KEY_CHANGE`, `LLM_KEY_INVALID` (`06` §5.11); giá trị khác → 400 `MSG-58`.
- `actorUserId` lấy từ mã thông báo đã kiểm ở `rag-service`; `null` khi do việc nền phát hiện khoá hỏng. `detail` **không bao giờ** chứa giá trị khoá.
- Phản hồi `201`, `data: { "id": 9812 }`.
- `LLM_KEY_INVALID` do hệ thống phát hiện (lúc trả lời câu hỏi, đánh chỉ mục, tìm tài liệu liên quan) gửi **tối đa một dòng mỗi 10 phút** cho một tenant; người quản trị bấm thử khoá đang lưu thì luôn gửi, kèm `actorUserId`, `ipAddress`.

## 5.3. ticket-service

### 5.3.1. `GET /internal/storage/ticket-attachments` — dung lượng tệp đính kèm

Kiểu A. Hạn mức dung lượng của gói tính **chung** cho tệp đính kèm đơn và tài liệu tri thức (`07` §1.11). `rag-service` gọi trước khi nhận một tệp tri thức để so với `package.storageLimitGb`.

```json
{ "totalBytes": 734003200 }
```

Tổng kích thước mọi tệp đính kèm đơn của tenant, kể cả của đơn nháp.

---

# 6. Điểm cuối rag-service cung cấp

## 6.1. Cho trình duyệt

24 điểm cuối `EP-11-01` → `EP-11-24`, tiền tố `/api/t/ai` và `/api/t/knowledge` — đặc tả ở `07` §14, không chép lại.

## 6.2. Cho service Java

Đều là kiểu A: bên gọi chuyển tiếp mã thông báo của người đang thao tác ở service của mình, kèm `X-Internal-Token`.

### 6.2.1. `GET /internal/personal-data/{userId}` — xuất dữ liệu cá nhân

org-service gọi khi phục vụ `EP-05-33` (`FR-79`, cổng `PersonalDataContributorPort` — `05` §9.3). `rag-service` không kiểm `USER_EDIT` lần nữa — org-service đã kiểm.

```json
{
  "module": "assistant",
  "sections": [
    {
      "key": "chatSessions",
      "title": "Phiên hỏi đáp trợ lý",
      "rows": [ { "id": 41, "title": "Nghỉ phép năm", "createdAt": "2026-10-02T02:10:00Z", "updatedAt": "2026-10-02T02:14:00Z" } ]
    },
    {
      "key": "chatMessages",
      "title": "Tin nhắn hỏi đáp",
      "rows": [ { "sessionId": 41, "senderType": "USER", "content": "Tôi còn mấy ngày phép?", "createdAt": "2026-10-02T02:10:00Z", "rating": null } ]
    }
  ]
}
```

- `title` theo `Accept-Language`. Mỗi phần thành một trang tính của tệp `xlsx`, cùng nội dung cho bản `json` (`07` EP-05-33).
- Người chưa từng hỏi → hai phần với `rows` rỗng.

### 6.2.2. `POST /internal/personal-data/{userId}/anonymize` — ẩn danh

org-service gọi khi phục vụ `EP-05-34`. **Xoá mọi phiên hỏi đáp của người đó** — tin nhắn xoá theo — vì nội dung câu hỏi có thể chứa thông tin cá nhân và hỏi đáp không phải chứng cứ nghiệp vụ như nhật ký phê duyệt. Giữ nguyên `llm_usage_logs` (chỉ có id, số token) và `knowledge_documents.uploaded_by` (id, tên hiển thị lấy qua §5.2.2 nên tự thành tên đã ẩn danh).

```json
{ "deletedSessions": 5, "deletedMessages": 38 }
```

Gọi lại lần hai trả `0`, `0` — an toàn khi org-service thử lại.

### 6.2.3. `GET /internal/storage/knowledge-files` — dung lượng tài liệu tri thức

ticket-service gọi trước khi nhận tệp đính kèm, để so tổng với hạn mức dung lượng (`05` §9.3 `QuotaCounterPort`).

```json
{ "totalBytes": 52428800 }
```

Tổng kích thước mọi dòng `knowledge_files` còn trên đĩa, kể cả tệp đang chờ thay.

---

# 7. Yêu cầu với Tenant DB

Mỗi tenant một CSDL PostgreSQL 18 riêng (`03` ADR-01, `12` §6.2). `rag-service` mở kết nối bằng thông số §5.1.1 và cần:

| # | Yêu cầu | Ai làm |
|---|---|---|
| 1 | Mỗi tenant một **cụm riêng** (namespace `tenant-<mã>`, cơ sở dữ liệu `tenant`, tài khoản `tenant_<mã>_app`) — tài khoản của tenant này không tồn tại ở cụm của tenant khác. Điểm cuối §5.1.1 trả địa chỉ ghi `<mã>-rw.tenant-<mã>.svc.cluster.local` | org-service khi khởi tạo (`FR-02`) |
| 2 | Phần mở rộng **`vector`** và **`unaccent`** có sẵn trong cơ sở dữ liệu `tenant` — tạo bằng `postInitApplicationSQL` khi dựng cụm của tenant, vì `vector` không phải phần mở rộng *trusted*, tài khoản tenant không tự cài được | org-service khi tạo cụm |
| 3 | Tài khoản `tenant_<mã>_app` có quyền **tạo bảng, chỉ mục, cấu hình tìm kiếm toàn văn** trong schema `public` của cơ sở dữ liệu mình — là chủ cơ sở dữ liệu `tenant` của cụm | org-service khi khởi tạo |
| 4 | **Không tạo** 7 bảng tri thức, bảng `rag_schema_version`, cấu hình tìm kiếm `sflow_vi` trong migration của service Java — tên trùng sẽ làm migration của `rag-service` dừng | Nhóm backend |
| 5 | Bể kết nối của `rag-service`: tối đa **2 kết nối mỗi tenant**, mở lười, đóng sau 30 phút nhàn rỗi — tính vào trần `max_connections` của cụm riêng của tenant, cùng mức 2 kết nối với mỗi service Java (`01` NFR-05) | `rag-service` |

`rag-service` tự áp cấu trúc 7 bảng lần đầu chạm một tenant: khoá `pg_advisory_xact_lock`, so bảng `rag_schema_version`, áp phần còn thiếu. Cấu trúc theo `06` §3.3.27 → §3.3.33 và §11.2, **trừ** khoá ngoại sang bảng của module khác (§1 điều 3).

**Với DDL tenant ở `06` §11.2:** tệp này hiện liệt kê cả cấu hình `sflow_vi` và 7 bảng tri thức trong `V1__init.sql`. Khi chép vào nhánh `db/migration/tenant/` của org-service, **bỏ phần đó** — cấu hình `sflow_vi`, các bảng `knowledge_*`, `chat_*`, `llm_usage_logs` cùng chỉ mục và khoá ngoại của chúng. Phần còn lại giữ nguyên.

---

# 8. Định tuyến

| Đường | Đi qua | Đích |
|---|---|---|
| `/api/t/ai/**`, `/api/t/knowledge/**` | Traefik — luật ``PathRegexp(`^/api/t/(ai\|knowledge)(/\|$)`)`` sinh ở `07` §1.14 | `rag-service:8086` |
| `/internal/**` | **Không qua Traefik** — chỉ gọi trong cụm bằng tên service | `org-service:8082`, `ticket-service:8085`, `rag-service:8086` |
| API công khai §4 | Gọi thẳng `ticket-service:8085` trong cụm — không vòng ra Traefik | `ticket-service:8085` |

Ingress không được có luật nào khớp `/internal/`.

---

# 9. Đổi đích khi nối

`rag-service` đọc đích của từng service từ biến môi trường ở **một chỗ** (`sflow_rag/config.py`). Nối với service thật **chỉ đổi biến**, không sửa mã.

| Biến | Chạy cục bộ với BE giả lập | Chạy trong cụm |
|---|---|---|
| `SFLOW_URL_PLATFORM` | `http://localhost:9000` | `http://org-service:8082` — điểm cuối nền tảng nằm ở org-service |
| `SFLOW_URL_ORG` | `http://localhost:9000` | `http://org-service:8082` |
| `SFLOW_URL_TICKET` | `http://localhost:9000` | `http://ticket-service:8085` |
| `SFLOW_BE_BASE_URL` | Dùng cho biến nào ở trên bị bỏ trống | — |
| `SFLOW_JWT_SECRET_BASE64`, `SFLOW_APP_AES_KEY_BASE64`, `SFLOW_INTERNAL_TOKEN` | Giá trị dev trong `.env` | Secret `sflow-shared-secrets` |

- **BE giả lập** (`sflow-rag/dev/be_stub/`, cổng 9000) trả đúng mọi điểm cuối ở §4, §5 từ dữ liệu mẫu theo `01` Phụ lục F. Phản hồi dựng từ chính mô hình Pydantic mà `rag-service` dùng để đọc, nên không lệch tài liệu này.
- **Chạy cục bộ với service thật trong cụm:** chuyển cổng `kubectl port-forward svc/org-service 8082:8082` (tương tự cho hai service kia) rồi đặt `SFLOW_URL_ORG=http://localhost:8082`.

---

# 10. Cách kiểm hợp đồng

Bộ kiểm hợp đồng ở `sflow-rag/tests/contract/` gọi **từng** điểm cuối ở §4, §5 và so phản hồi với mô hình Pydantic của `rag-service`:

```bash
# trong sflow-rag/ — đích là bất kỳ bộ service nào, giả lập hay thật
uv run pytest -m contract \
  --platform-url=http://localhost:8082 --org-url=http://localhost:8082 --ticket-url=http://localhost:8085
```

| Phép | Đạt khi |
|---|---|
| Khuôn | Đủ bốn khoá envelope; `error.fields` là mảng |
| Trường | Mọi trường ở mẫu JSON của tài liệu này có mặt, đúng kiểu, đúng giá trị liệt kê |
| Bảo vệ nội bộ | Thiếu `X-Internal-Token` → 403 `MSG-30` ở mọi đường `/internal/**` |
| Mã tenant | Mã không tồn tại → 404 `MSG-32` ở mọi đường kiểu B |
| Bí mật | Mã thông báo ký bằng khoá §2.1 được chấp nhận; `dbPasswordEncrypted` giải được bằng khoá §2.2 |

Mỗi phép trượt in **tên service · đường dẫn · tên trường** lệch và mục tương ứng của tài liệu này. Bộ số kiểm §2.1, §2.2 thử riêng được ở phía Java bằng một ca kiểm thử đơn vị.

---

# 11. Tổng hợp việc phía service Java

Thứ tự gợi ý theo chức năng của trợ lý dùng tới trước:

| # | Service | Điểm cuối | Mục | Cần cho |
|---:|---|---|---|---|
| 1 | org-service | `GET /internal/tenants/{tenantCode}/runtime` | §5.1.1 | Mọi yêu cầu tới trợ lý |
| 2 | org-service | `GET /internal/users/me/access-profile` | §5.2.1 | Mọi yêu cầu tới trợ lý |
| 3 | ticket-service | `GET /internal/storage/ticket-attachments` | §5.3.1 | Tải tài liệu lên |
| 4 | org-service | `GET /internal/tenants?aiEnabled=true` | §5.1.2 | Hàng đợi đánh chỉ mục |
| 5 | org-service | `PUT /internal/tenants/{tenantCode}/usage/knowledge-chunks` | §5.1.4 | Đánh chỉ mục xong, xoá tài liệu |
| 6 | org-service | `GET /internal/directory` | §5.2.2 | Bảng kho tri thức |
| 7 | org-service | `GET /internal/tenants/{tenantCode}/usage` | §5.1.5 | Bảng kho tri thức, trang mức dùng |
| 8 | org-service | `POST …/usage/ai-calls/reserve`, `…/release` | §5.1.3 | Hỏi đáp |
| 9 | org-service | `GET`, `PUT`, `DELETE /internal/tenants/{tenantCode}/settings/llm-key` | §5.2.3 | Khoá riêng |
| 10 | org-service | `POST /internal/tenants/{tenantCode}/audit-logs` | §5.2.4 | Khoá riêng |
| 11 | ticket-service | Trả `category` ở `EP-08-02`, `form.category` ở `EP-08-14` | §4 | Tài liệu liên quan |
| 12 | org-service | Gọi `rag-service` §6.2.1, §6.2.2 khi xuất, ẩn danh dữ liệu cá nhân | §6.2 | `FR-79` |
| 13 | ticket-service | Gọi `rag-service` §6.2.3 khi kiểm dung lượng | §6.2 | Tải tệp đính kèm |
| 14 | Mọi service | Đọc ba bí mật §2 từ cùng một Secret; `/internal/**` kiểm `X-Internal-Token` | §2 | Tất cả |
| 15 | Hạ tầng, org-service | Bốn yêu cầu đầu của §7 | §7 | Tất cả |

---

**Lịch sử phiên bản:** v1.0 — 28/10/2026 — Bản đầu: bí mật dùng chung kèm bộ số kiểm, hai kiểu gọi nội bộ, API đơn mà trợ lý gọi, 13 điểm cuối nội bộ phía service Java, 3 điểm cuối nội bộ phía `rag-service`, yêu cầu với Tenant DB, định tuyến, đổi đích khi nối, bộ kiểm hợp đồng; số mẫu của gói *Nâng cao* sửa theo `BR-84` (500 lượt/tháng, 5 GB). 02/11/2026 — theo `rag-service` đã dựng phần khoá riêng: đệm khoá mô hình 30 giây trên Redis có xoá khi lưu, đệm mức dùng tháng hiện tại; giới hạn độ dài khoá rõ để bản mã hoá vừa cột lưu; nhật ký khoá bị từ chối tối đa một dòng mỗi 10 phút. 15/11/2026 — khớp hệ thống đang chạy: điểm cuối nền tảng ở org-service (§5.1, §8), mỗi tenant một cụm cơ sở dữ liệu riêng, phần mở rộng tạo khi dựng cụm, bể 2 kết nối như service Java (§7). · v1.1 — 19/11/2026 — Mã tương quan: service tự sinh khi thiếu, trả lại trong phản hồi, ghi vào nhật ký — như hai bên đang làm (§3.3).

*Hết tài liệu INT-MTA-01 v1.1.*
