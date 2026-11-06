# Việc backend cần làm để nối `rag-service`

| | |
|---|---|
| **Tên tài liệu** | Việc backend cần làm để nối `rag-service` (trợ lý và kho tri thức) |
| **Phiên bản** | v1.1 |
| **Ngày** | 06/11/2026 |
| **Trạng thái** | Draft — gửi nhóm backend |

## Mục lục

1. [Phạm vi và cách soát](#1-phạm-vi-và-cách-soát)
2. [Tóm tắt](#2-tóm-tắt)
3. [Chi tiết từng việc](#3-chi-tiết-từng-việc)
4. [Phía rag-service đã chỉnh](#4-phía-rag-service-đã-chỉnh)
5. [Cách kiểm lại sau khi sửa](#5-cách-kiểm-lại-sau-khi-sửa)

---

## 1. Phạm vi và cách soát

- **`rag-service`** là service Python ở `sflow-rag/` của repo tài liệu. Nó chỉ sở hữu 7 bảng tri thức. Mọi dữ liệu khác (doanh nghiệp, gói, người dùng, quyền, đơn) lấy từ service Java qua API, theo **hợp đồng `docs/rag-service-contract.md`**. Tài liệu này chỉ ghi chỗ backend chưa khớp hợp đồng đó; mỗi việc dẫn mục hợp đồng tương ứng.
- **Backend đối chiếu:** `multi-tenant-sflow-backend-infra`, nhánh `master`, commit **`c712d1d`**. Mọi đường dẫn tệp và số dòng bên dưới tính theo commit này.
- **Cách soát:** đọc mã nguồn controller, service, migration và manifest hạ tầng. Riêng bản deploy `https://sflow.io.vn` chỉ gọi thử các đường công khai ngày 05/11/2026, vì chưa đăng nhập được doanh nghiệp nào (BE-01 ở `docs/qa-backend-issues.md`). Kết quả:
  - `GET /api/t/ai/sessions` → `403 {"code":"MSG-30","message":"Tenant context is missing or invalid"}`. Câu này do `libs/common` của Java trả, tức đường trợ lý đang tới **rag-service Java**, chưa tới `rag-service` Python.
  - `GET /api/t/anphat/auth/login-info` → `401 MSG-16` (BE-01 chưa sửa).
- **Kiểm lại 06/11/2026** với backend nhánh `main` (đổi tên từ `master`), commit **`f9dee1e`**:
  - Chạy lại bộ đối chiếu mọi lời gọi của `rag-service` với controller và luật Traefik của backend: 12 điểm cuối nội bộ vẫn chưa có (RBE-05 → RBE-09); 7 đường API đơn đã có; Traefik vẫn đưa `/api/t/(ai|knowledge)` sang rag-service Java (RBE-01).
  - Bản deploy: đăng nhập doanh nghiệp đã được (BE-01 đã sửa). Các trang Kho tri thức, Trợ lý gọi `/api/t/ai/*`, `/api/t/knowledge/*` nhận `500 MSG-59` từ rag-service Java (BE-48 ở `docs/qa-backend-issues.md`).
  - Cùng ngày, `rag-service` chạy ở máy với backend giả lập và Gemini thật, qua giao diện thật. Toàn bộ chức năng kho tri thức và trợ lý hoạt động đúng tài liệu. Phần `rag-service` đã chỉnh ở mục 4.
- **Quy ước phân loại:**
  - **Chặn**: còn việc này thì trợ lý không chạy được ở bất kỳ màn nào.
  - **Hợp đồng**: thiếu điểm cuối, hoặc phản hồi khác hợp đồng; trợ lý báo *"Không tải được dữ liệu"* ở chức năng dùng tới.
  - **Nhỏ**: không chặn, nên sửa cho khớp.
- Phần quyết định về tên trường: theo quyết định ngày 03/11/2026, kiểu chuẩn là kiểu frontend và tài liệu; backend đổi phản hồi theo đó. `rag-service` **không** tự đọc theo tên trường hiện có của backend.

## 2. Tóm tắt

Khớp hợp đồng: **mã thông báo** (§2.1 — HS256, `sub` là chuỗi id, claim `tenant`, 8 giờ, cùng tên biến `SFLOW_JWT_SECRET_BASE64`) và **khuôn bốn khoá** (§3.2). Mọi phần khác chưa có hoặc lệch.

| Mã | Mức độ | Loại | Nội dung | Hợp đồng |
|---|---|---|---|---|
| RBE-01 | Critical | Chặn | Traefik viết lại `/api/t/(ai\|knowledge)` sang `/api/assistant` và đưa tới rag-service Java | §8 |
| RBE-02 | Critical | Chặn | Mỗi tenant một schema trong một CSDL `sflow`, không phải mỗi tenant một CSDL; bảng tenant trùng tên ở schema `public` có thể bị đọc nhầm | §5.1.1, §7 |
| RBE-03 | Critical | Chặn | Migration của backend tạo trước các bảng tri thức trùng tên, khác cấu trúc | §1, §7 |
| RBE-04 | Critical | Chặn | Chưa có `SFLOW_APP_AES_KEY_BASE64`, `SFLOW_INTERNAL_TOKEN`; chưa có lớp kiểm `X-Internal-Token` cho `/internal/**` | §2.2, §2.3, §3.1 |
| RBE-05 | Critical | Chặn | Chưa có thông số chạy của tenant `GET /internal/tenants/{mã}/runtime` | §5.1.1 |
| RBE-06 | Critical | Chặn | Chưa có hồ sơ quyền `GET /internal/users/me/access-profile` | §5.2.1 |
| RBE-07 | High | Hợp đồng | Chưa có 4 điểm cuối nền tảng còn lại (danh sách tenant có trợ lý, giữ chỗ / hoàn lượt hỏi, số đoạn tri thức, mức dùng tháng) | §5.1.2 → §5.1.5 |
| RBE-08 | High | Hợp đồng | Chưa có `directory`, khoá mô hình riêng, ghi nhật ký tenant | §5.2.2 → §5.2.4 |
| RBE-09 | High | Hợp đồng | Chưa có dung lượng tệp đính kèm `GET /internal/storage/ticket-attachments`; bảng thiếu cột dung lượng | §5.3.1 |
| RBE-10 | High | Hợp đồng | Master DB thiếu cột, bảng mà các điểm cuối trên cần | §5.1 |
| RBE-11 | High | Hợp đồng | API đơn trả hàng SQL phẳng, thiếu trường bốn hàm tra cứu đơn đọc | §4 |
| RBE-12 | High | Hợp đồng | API đơn bỏ qua `status` lặp, `sort`, `departmentId` | §4 |
| RBE-13 | High | Hợp đồng | Cấu trúc mẫu đơn trả `name`, thiếu `formCode`, `category` | §4 |
| RBE-14 | Medium | Hợp đồng | Chưa có danh mục quyền seed, vai trò quản trị không có `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY`; thiếu `position_roles` | §5.2.1 |
| RBE-15 | Medium | Hợp đồng | Chưa có platform-service — cần chốt các điểm cuối nền tảng đặt ở service nào | §8, §9 |
| RBE-16 | Medium | Hợp đồng | Service Java chưa gọi 3 điểm cuối nội bộ của `rag-service` (xuất, ẩn danh dữ liệu cá nhân, dung lượng tệp tri thức) | §6.2 |
| RBE-17 | Low | Nhỏ | `error.fields` bị bỏ khi rỗng, hợp đồng cần luôn là mảng | §3.2 |
| RBE-18 | Low | Nhỏ | Không sinh, không ghi `X-Request-Id` — không lần theo được một yêu cầu đi qua nhiều service | §3.3 |
| RBE-19 | High | Hợp đồng | `GET /api/tickets/related` luôn trả 500 — trợ lý không tra được chi tiết đơn theo mã cho người không có quyền xem mọi đơn | §4 |

**Kiểm lại 06/11/2026 (`f9dee1e`):**
- **Vẫn còn:** RBE-01, RBE-02 (`TenantSchemaDataSource` vẫn đặt `search_path`), RBE-03 (`db/tenant/V1__tenant_schema.sql` vẫn tạo bảng tri thức), RBE-05 → RBE-09.
- **Xong một phần:** RBE-04 — đã có `SFLOW_APP_AES_KEY_BASE64` ở `infra/apps/backend-deployments.yaml:55` và `backend-secrets.env.example`. Vẫn thiếu `SFLOW_INTERNAL_TOKEN` và lớp kiểm `X-Internal-Token` cho `/internal/**`.
- **Chưa kiểm lại chi tiết:** RBE-10 → RBE-18. Bảy commit từ `c712d1d` chạm hợp đồng tổ chức, quy trình, mẫu đơn. Soát lại khi doanh nghiệp có dữ liệu (BE-37, BE-38 chặn việc tạo dữ liệu).
- **Mới:** RBE-19.

## 3. Chi tiết từng việc

### RBE-01 — Đường trợ lý đi nhầm tới rag-service Java · Critical · Chặn

**Hợp đồng §8, `07` §1.14:** `PathRegexp(^/api/t/(ai|knowledge)(/|$))` → `rag-service:8086`, **giữ nguyên đường dẫn**.

**Đang làm:**
- `infra/apps/backend-ingress-route.yaml:10-17`: middleware `legacy-tenant-assistant-path` viết `^/api/t/(knowledge|ai)` thành `/api/assistant/$1$2`.
- `infra/apps/backend-ingress-route.yaml:69-75`: luật trên đưa tới `rag-service:8086`.
- `infra/apps/backend-ingress-route.yaml:96-105`: thêm hai luật `/api/assistant`, `/api/t/assistant`.
- `infra/apps/backend-deployments.yaml:170-200`: Deployment `rag-service` chạy ảnh Java `ghcr.io/doan/sflow-rag-service:0.0.1` (mã ở `services/rag-service/`).

**Cần làm:**
1. Bỏ middleware `legacy-tenant-assistant-path` khỏi luật `/api/t/(knowledge|ai)`; bỏ hai luật `/api/assistant`, `/api/t/assistant`.
2. Thay Deployment `rag-service` Java bằng manifest ở `sflow-rag/deploy/k8s/` (cùng tên Service `rag-service`, cổng 8086, namespace `sflow-app`). Hướng dẫn dựng ảnh và tạo Secret ở `sflow-rag/deploy/k8s/README.md`.
3. Gỡ `services/rag-service/` khỏi bản dựng (`pom.xml:20`, `infra/apps/build-images.sh:14`).

**Kiểm:** `curl https://sflow.io.vn/api/t/ai/sessions` (không mã thông báo) trả `401 MSG-16` với `message` tiếng Việt của `rag-service`, không còn câu *"Tenant context is missing"*.

### RBE-02 — Mỗi tenant một schema thay vì mỗi tenant một CSDL · Critical · Chặn

**Hợp đồng §5.1.1, §7, `12` §6.2, `03` ADR-01:** mỗi tenant một CSDL PostgreSQL riêng, một tài khoản riêng chỉ kết nối được CSDL của mình (`REVOKE CONNECT … FROM PUBLIC`). Điểm cuối runtime trả `host`, `port`, `dbName`, `dbUser`, `dbPasswordEncrypted` của đúng CSDL đó.

**Đang làm:**
- `libs/common/src/main/java/com/doan/sflow/tenancy/TenantSchemaDataSource.java:43`: `SET search_path TO "tenant_<mã>", public` trên **một** bể chung.
- `infra/apps/backend-config.yaml:6`: một CSDL `sflow`; `SFLOW_TENANCY_SCHEMA_PREFIX: tenant_`.
- Master DB là schema `public` của chính CSDL đó.
- Tài khoản CSDL theo service (`sflow_rag_app`, `sflow_ticket_app`…), không theo tenant (`infra/apps/backend-secrets.env.example`).

**Rủi ro cô lập hiện tại:** Flyway của từng service chạy trên CSDL chung, schema mặc định `public`, và tạo **bảng của tenant** ở đó — `services/org-service/src/main/resources/db/migration/V1__init_org.sql` (`departments`, `positions`, `users`, `roles`, `role_permissions`, `user_roles`…), `services/ticket-service/.../V1__init_ticket.sql` (`tickets`, `ticket_steps`…), `services/rag-service/.../V1__init_rag.sql`. Mỗi kết nối lại đặt `search_path TO tenant_<mã>, public` (`TenantSchemaDataSource.java:43`). Schema của tenant thiếu bảng nào (khởi tạo dở, migration tenant chưa chạy tới) thì truy vấn **rơi xuống bảng chung ở `public`** mà không báo lỗi — dữ liệu ghi vào đó mọi tenant cùng thấy.

**Vì sao chặn:** `rag-service` mở bể kết nối theo thông số CSDL của từng tenant và tạo bảng, chỉ mục HNSW, cấu hình tìm toàn văn `sflow_vi`, khoá tư vấn ở **mức CSDL**. Chạy chung một CSDL thì tenant thứ hai bỏ qua bước tạo `sflow_vi` (đã có ở schema của tenant đầu) rồi lỗi khi tìm, và ranh giới cô lập không còn là CSDL.

**Cần làm** (việc (3) đã gửi trước đây, `12` §6.2):
1. Khởi tạo tenant: `CREATE ROLE tenant_<mã>_app LOGIN PASSWORD …` + `CREATE DATABASE tenant_<mã> OWNER tenant_<mã>_app` + `REVOKE CONNECT ON DATABASE … FROM PUBLIC` + `GRANT CONNECT … TO tenant_<mã>_app`. Tài khoản tenant phải **tạo được bảng, chỉ mục, cấu hình tìm kiếm toàn văn** trong schema `public` của CSDL mình — là chủ CSDL như trên, hoặc `GRANT CREATE ON SCHEMA public` (hợp đồng §7 dòng 3): `rag-service` tự tạo 7 bảng tri thức bằng chính tài khoản này.
2. Lưu mật khẩu đã mã hoá AES-256-GCM (RBE-04) ở Master `tenants.db_password_encrypted`, cùng `db_host`, `db_port`, `db_name`, `db_user`.
3. Bộ định tuyến nguồn dữ liệu của service Java chọn bể theo tenant thay vì đặt `search_path`.
4. Bỏ DDL bảng tenant khỏi migration riêng của từng service (chỉ giữ bảng của Master DB ở platform-service) — bảng tenant chỉ tạo bằng nhánh migration tenant trong CSDL của tenant.

**Kiểm:** `psql -U tenant_a_app -d tenant_b` bị từ chối; runtime của hai tenant trả hai `dbName` khác nhau.

### RBE-03 — Migration backend tạo trước các bảng tri thức · Critical · Chặn

**Hợp đồng §1 điểm 2, §7 dòng 4:** service Java **không tạo, không sửa** 7 bảng `knowledge_documents`, `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`, `chat_sessions`, `chat_messages`, `llm_usage_logs`, bảng `rag_schema_version` và cấu hình tìm kiếm toàn văn `sflow_vi` — `rag-service` tự tạo và nâng cấp. Khi chép DDL tenant ở `06` §11.2 vào migration tenant, bỏ phần cấu hình `sflow_vi`, các bảng `knowledge_*`, `chat_*`, `llm_usage_logs` cùng chỉ mục và khoá ngoại của chúng (hợp đồng §7).

**Đang làm:**
- `libs/common/src/main/resources/db/tenant/V1__tenant_schema.sql:22-27`: tạo `knowledge_documents` (tệp lưu `file_content BYTEA`, `scope TEXT`, trạng thái `PENDING/INDEXED/FAILED`), `knowledge_chunks`, `assistant_configs`, `chat_sessions`, `chat_messages`.
- `V4__assistant_contract_fields.sql:1-7`: sửa ba bảng trên.
- `V5__assistant_processing_and_links.sql:1-31`: tạo `knowledge_processing_runs`, `knowledge_document_links` (không có trong thiết kế `06`).
- `V6__service_runtime_privileges.sql:53`: cấp quyền trên các bảng trên.
- `services/rag-service/src/main/resources/db/migration/V1__init_rag.sql`, `V2…`, `V3…`: lặp lại các bảng đó.

**Vì sao chặn:** gặp bảng trùng tên mà khác cấu trúc, `rag-service` dừng ở lần chạm đầu và trả `503 MSG-51` cho mọi yêu cầu trợ lý của tenant đó. Nhật ký kỹ thuật ghi *"CSDL đã có bảng [...] do service khác tạo"*.

**Cần làm:**
1. Bỏ khỏi migration tenant: dòng 22-27 của V1 (giữ `CREATE EXTENSION` thì chuyển sang RBE-02 / §7), toàn bộ V4, V5, phần tri thức của V6 dòng 53.
2. Bỏ thư mục migration của rag-service Java (cùng RBE-01).
3. Trên các CSDL dev đã chạy, xoá các bảng này (`DROP TABLE … CASCADE`) trước khi `rag-service` chạm lần đầu.
4. Bảng khoá mô hình riêng là `tenant_settings.llm_api_key_encrypted` (RBE-10), không phải `assistant_configs`.

**Kiểm:** CSDL tenant mới chỉ có bảng của backend; sau lần hỏi trợ lý đầu có thêm đúng 7 bảng + `rag_schema_version`.

**Phần mở rộng (§7 dòng 2):** `rag-service` cần `vector` **và `unaccent`** có sẵn trong CSDL tenant (tài khoản tenant không tự cài được — `vector` không phải *trusted*). Hiện `unaccent` không xuất hiện ở đâu, `infra/database/cluster-postgres.yaml` chưa có `postInitTemplateSQL`. Thêm `CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS unaccent;` vào `postInitTemplateSQL` để mọi CSDL tạo sau có sẵn (việc (6) đã gửi).

### RBE-04 — Hai bí mật dùng chung và lớp kiểm lời gọi nội bộ · Critical · Chặn

**Hợp đồng §2:** ba bí mật **cùng giá trị** ở mọi service: `SFLOW_JWT_SECRET_BASE64`, `SFLOW_APP_AES_KEY_BASE64`, `SFLOW_INTERNAL_TOKEN`. Mọi yêu cầu tới `/internal/**` mang `X-Internal-Token`; sai hoặc thiếu → `403 MSG-30`. Kiểu gọi B (`/internal/tenants/{mã}/…`) đặt ngữ cảnh tenant theo mã trên đường **chỉ khi** mã nội bộ đúng.

**Đang làm:**
- `infra/apps/backend-secrets.env.example`: Secret `sflow-backend-secrets` chỉ có `SFLOW_JWT_SECRET_BASE64` và mật khẩu CSDL theo service. Không có hai khoá còn lại ở bất kỳ tệp nào.
- Không có đường `/internal/**` hay `X-Internal-Token` ở bất kỳ service nào.
- `libs/common/src/main/java/com/doan/sflow/config/TenantSecurityConfiguration.java:90`: `anyRequest()` đòi mã thông báo ở mọi đường khác nhóm đăng nhập.
- `libs/common/src/main/java/com/doan/sflow/tenancy/TenantFilter.java:111-114`: chỉ đặt ngữ cảnh tenant cho `/api/**`.
- rag-service Java mã hoá khoá mô hình bằng `SHA-256(khoá ký mã thông báo)` (`services/rag-service/.../assistant/service/AssistantService.java:50-52`) — sai khoá so với hợp đồng.

**Cần làm:**
1. Thêm `SFLOW_APP_AES_KEY_BASE64` (đúng 32 byte sau giải base64) và `SFLOW_INTERNAL_TOKEN` vào `sflow-backend-secrets`; mọi Deployment Java đọc cả ba. `rag-service` Python đọc cùng Secret này (`sflow-rag/deploy/k8s/deployment.yaml`). Lệnh tạo ở `sflow-rag/deploy/k8s/README.md` bước 2.
2. Ở `libs/common`: bộ lọc cho `/internal/**` so `X-Internal-Token` bằng phép so thời gian hằng (`MessageDigest.isEqual`), sai → `403 MSG-30`. Đường `/internal/**` không đòi mã thông báo ở chuỗi bảo mật, trừ các điểm cuối kiểu A (§3.1) nhận cả `Authorization`.
3. Kiểu B: lấy `{tenantCode}` trên đường, kiểm `^[a-z0-9-]{3,30}$` và tồn tại (không → `404 MSG-32`), đặt `TenantContext`, xoá trong `finally`.
4. Lớp mã hoá AES-256-GCM theo §2.2: `base64(nonce 12 ‖ bản mã ‖ thẻ 16)`, khoá lấy thẳng từ `SFLOW_APP_AES_KEY_BASE64`. Thử bằng bộ số kiểm ở §2.2.
5. Giữ nguyên: Ingress **không** có luật nào khớp `/internal/` (hợp đồng §8) — hiện đúng, lưu ý khi thêm luật mới.

**Kiểm:** bộ kiểm hợp đồng (§5 dưới) có ca *thiếu / sai mã nội bộ → 403* và ca *giải mã `dbPasswordEncrypted` bằng khoá chung*.

### RBE-05 — Thông số chạy của tenant · Critical · Chặn

**Hợp đồng §5.1.1:** `GET /internal/tenants/{mã}/runtime` (kiểu B) trả trạng thái tenant, ngày hiệu lực / hết hạn, gói (cờ mô-đun trợ lý, hạn mức lượt hỏi tháng, trần số đoạn tri thức, dung lượng) và `datasource` của CSDL tenant. Mọi yêu cầu tới trợ lý gọi điểm cuối này (đệm 5 phút).

**Đang làm:** chưa có. rag-service Java đọc thẳng bảng Master (`AssistantService.java:771-790`) — cách này trái nguyên tắc §1 và không dùng được cho service Python.

**Cần làm:**
1. Làm điểm cuối theo đúng ví dụ JSON ở §5.1.1.
2. `status` đã áp quy tắc tự hết hạn: quá `expireDate` mà còn `ACTIVE` thì trả `EXPIRED` (và tự ghi chuyển trạng thái). `effectiveDate`, `expireDate` lấy từ kỳ hợp đồng hiện hành (`tenant_subscriptions.start_date`, `end_date` ở backend hiện nay).
3. `package.aiEnabled` đọc khoá `ai` của `features_json`; ba hạn mức đọc cột cùng tên, `null` = không giới hạn.
4. Xoá khoá Redis `rag:runtime:<mã>` khi đổi trạng thái hoặc gói của tenant.
5. Mục tiêu p95 dưới **200 ms** (hợp đồng §3.3) — gọi ở mọi yêu cầu tới trợ lý.

Phụ thuộc RBE-02 (thông số CSDL), RBE-04 (mã hoá mật khẩu), RBE-10 (cột gói), RBE-15 (đặt ở service nào).

### RBE-06 — Hồ sơ quyền của người hỏi · Critical · Chặn

**Hợp đồng §5.2.1:** `GET /internal/users/me/access-profile` (kiểu A, chuyển tiếp mã thông báo người hỏi) trả `userId`, `status`, `departmentId`, `departmentChain` (đơn vị và các cấp trên), `managedDepartmentIds`, `roleIds`, `permissions`. Trợ lý dùng để lọc tài liệu theo phạm vi **trước** khi xếp hạng — thiếu thì không câu hỏi nào trả lời được.

**Đang làm:** chưa có. `/api/t/me` có một phần (`services/auth-service/.../auth/service/AuthService.java:196-218`) nhưng `managedDepartmentIds` gán cứng `List.of()` (dòng 214), không có `departmentChain`, `roleIds`, `status`.

**Cần làm:** làm điểm cuối ở org-service: chuỗi đơn vị theo `departments.parent_id`; đơn vị phụ trách theo `departments.manager_user_id`; `roleIds` = vai trò gán trực tiếp ∪ vai trò mặc định của chức danh; người đã xoá hoặc ẩn danh → `status` không hoạt động. Sửa luôn `managedDepartmentIds` của `/api/t/me` (frontend dùng để hiện menu trưởng đơn vị). Mục tiêu p95 dưới **200 ms** (hợp đồng §3.3).

### RBE-07 — Bốn điểm cuối nền tảng còn lại · High · Hợp đồng

**Hợp đồng §5.1.2 → §5.1.5**, đều kiểu B, đều chưa có:

| Điểm cuối | Trợ lý dùng khi |
|---|---|
| `GET /internal/tenants?aiEnabled=true` | Bộ chạy nền tìm việc đánh chỉ mục của mọi tenant có trợ lý |
| `POST /internal/tenants/{mã}/usage/ai-calls/reserve` · `…/release` | Giữ chỗ một lượt hỏi trước khi gọi mô hình, hoàn lượt khi lỗi — đếm nguyên tử. Hết lượt **không phải lỗi**: trả `200` với `granted: false`, `rag-service` tự báo `429 MSG-44` |
| `PUT /internal/tenants/{mã}/usage/knowledge-chunks` | Đánh chỉ mục xong hoặc xoá tài liệu — đặt giá trị tuyệt đối |
| `GET /internal/tenants/{mã}/usage?month=yyyy-MM` | Bảng kho tri thức, trang mức dùng |

**Đang làm:** rag-service Java tự đếm lượt hỏi từ nhật ký của nó (`AssistantService.java:734`), không có bộ đếm ở Master.

**Cần làm:** làm bốn nhóm trên theo ví dụ JSON trong hợp đồng, dựa trên bảng `tenant_usages` (RBE-10). Giữ chỗ phải khoá dòng hoặc `UPDATE … SET ai_call_count = ai_call_count + 1 WHERE … AND ai_call_count < hạn mức`.

### RBE-08 — Tên theo id, khoá mô hình riêng, nhật ký tenant · High · Hợp đồng

**Hợp đồng §5.2.2 → §5.2.4**, đều chưa có:

| Điểm cuối | Ghi chú cho backend |
|---|---|
| `GET /internal/directory?departmentIds=&roleIds=&userIds=` (kiểu A) | Tên đơn vị, vai trò, người theo id, tham số lặp, tối đa 200 id mỗi loại; id không còn thì không có trong kết quả |
| `GET`, `PUT`, `DELETE /internal/tenants/{mã}/settings/llm-key` (kiểu B) | Đọc / ghi `tenant_settings.llm_api_key_encrypted` — `rag-service` gửi **bản đã mã hoá**, backend chỉ lưu; hiện khoá nằm ở `assistant_configs.api_key_encrypted` (`V1__tenant_schema.sql:25`), bảng sẽ bỏ ở RBE-03 |
| `POST /internal/tenants/{mã}/audit-logs` (kiểu B) | Bảng `tenant_audit_logs` đã có (`V1__tenant_schema.sql:28`) nhưng chỉ có đường đọc. Ghi `targetType` vào `entity_type`, `detail` (chuỗi) vào cột `JSONB`; `action` chỉ nhận `LLM_KEY_CHANGE`, `LLM_KEY_INVALID` (giá trị khác → `400 MSG-58`); trả `201 { id }` |

### RBE-09 — Dung lượng tệp đính kèm đơn · High · Hợp đồng

**Hợp đồng §5.3.1:** `GET /internal/storage/ticket-attachments` (kiểu A) trả `{ totalBytes }` của tenant. Trợ lý cộng với dung lượng tệp tri thức để chặn tải lên vượt hạn mức dung lượng của gói.

**Đang làm:** chưa có; `ticket_attachments` không có cột dung lượng (`V1__tenant_schema.sql:16`), tệp nằm trên đĩa ở `SFLOW_FILE_STORAGE_PATH`.

**Cần làm:** thêm cột `file_size BIGINT` (ghi lúc tải lên, điền bù cho tệp cũ) rồi trả `SUM(file_size)`.

### RBE-10 — Master DB thiếu cột, bảng · High · Hợp đồng

Các điểm cuối RBE-05 → RBE-08 cần:

| Thiếu | Hiện có | Tài liệu |
|---|---|---|
| `service_packages.max_knowledge_chunks` | Không có (`services/auth-service/src/main/resources/db/migration/V3__service_packages_and_billing_core.sql:5-13`) | `06` `service_packages` |
| `tenant_usages (tenant_id, month, ai_call_count, knowledge_chunk_count…)` | Không có | `06` `tenant_usages` |
| `tenant_settings.llm_api_key_encrypted` (Tenant DB) | Không có bảng `tenant_settings` | `06` `tenant_settings` |
| Trạng thái tenant `EXPIRED`, `TERMINATED`… | `V1__init_auth.sql:8` chỉ `ACTIVE`, `SUSPENDED`, `DELETED` | `02` §4.1 |
| `tenants.db_host`, `db_port`, `db_name`, `db_user`, `db_password_encrypted` | Không có | RBE-02 |

Cờ bật trợ lý của gói là khoá `ai` trong `service_packages.features_json` (`06`: `{"ai":false,"report":true}`; hợp đồng §5.1.1) — backend đã có cột này (`V3__service_packages_and_billing_core.sql:12`, dạng `VARCHAR(1000)`, `06` ghi `JSONB`) và đang đọc ở `OrganizationService.java:2053`. Hạn mức lượt hỏi `max_ai_calls_per_month` cũng đã có (dòng 11).

### RBE-11 — API đơn thiếu trường bốn hàm tra cứu đọc · High · Hợp đồng

**Hợp đồng §4:** bốn hàm tra cứu của trợ lý (đơn của tôi, việc chờ tôi, đơn của đơn vị tôi phụ trách, chi tiết một mã đơn) gọi **API đơn công khai** bằng chính mã thông báo người hỏi. Trùng việc (17) đã gửi về phản hồi đơn — bảng dưới chỉ ghi trường trợ lý đọc.

**Danh sách** `mine`, `assigned`, `related`, `department`, danh sách chung — mỗi dòng cần:
`id`, `ticketCode`, `form.formName`, `submittedAt`, `status`, `currentStep { stepNo, stepCount, stepName }`, `assignee.fullName`, `dueDate`, `overdue`, `creator.fullName`, `priority`.

Đang trả hàng SQL phẳng (`services/ticket-service/.../ticket/service/TicketApplicationService.java`):
- `mine` / danh sách chung, dòng 1831-1833: `id, ticketCode, formId, formVersionId, submitterId, status, submittedAt, createdAt`.
- `related`, dòng 177-178: `id, ticketCode, formId, status, submittedAt`.
- `assigned`, dòng 245-247: thêm `submitterId`.
- `department`, dòng 293-295: thêm `submitterName`.

**Chi tiết** `GET /api/tickets/{id}` — cần:
`ticketCode`, `status`, `priority`, `form { formCode, formName, category.categoryName }`, `creator.fullName`, `submittedAt`, `completedAt`, `currentStepId`, `steps[] { id, stepNo, stepName, status, assignee.fullName, delegatedFrom.fullName, completedAt, dueDate }`.

Đang trả (dòng 1573-1597): khoá ngoài cùng `snake_case` (`ticket_code`, `form_id`, `submitter_id`…); `steps[]` có `assigneeUserId`, `delegatedFromUserId`, `stepOrder` (id, không tên); thiếu `priority`, `form{}`, `creator`, `completedAt`, `currentStepId`, `stepName`, `dueDate`. CSDL chưa có cột ưu tiên và hạn bước; `ticket_steps.completed_at` có (`V3`) nhưng không được chọn.

Trợ lý **không đọc** `values`, `attachments` của đơn.

**Hậu quả khi chưa sửa:** mọi câu hỏi về đơn trả `500 MSG-59` kèm mã tham chiếu; nhật ký kỹ thuật ghi tên trường lệch.

### RBE-12 — API đơn bỏ qua tham số · High · Hợp đồng

`services/ticket-service/.../ticket/api/AdditionalTicketContractController.java`:
- `status` gửi lặp (`?status=PENDING&status=RETURNED`) chỉ lấy giá trị đầu: dòng 206, 222, 241, 260 dùng `getFirst("status")`.
- `sort=submittedAt,desc` bị bỏ qua ở mọi danh sách.
- `departmentId` bị bỏ qua ở `/api/tickets/department` (dòng 247-262).
- `/assigned` không nhận `q` — trợ lý dò mã đơn qua danh sách này (§4, hàm chi tiết bước 1).

**Cần làm:** nhận `status` nhiều giá trị, `sort` theo danh sách cho phép, `departmentId`, `q` ở cả bốn danh sách.

### RBE-13 — Cấu trúc mẫu đơn · High · Hợp đồng

**Hợp đồng §4:** khối *tài liệu liên quan* ở trang soạn đơn gọi `GET /api/tickets/form-catalog/{formId}` và đọc `formCode`, `formName`, `category.categoryName` (`null` khi chưa phân loại).

**Đang làm:** `TicketApplicationService.java:1363-1383` trả `id, name, description, versionId, fields` — tên ở khoá `name`, thiếu `formCode`, `category`. Chi tiết đơn cũng chưa có `form.category` (RBE-11).

**Cần làm:** trả `formCode`, `formName`, `category { id, categoryName }` (việc (10) đã gửi).

**Lưu ý khoá:** `{formId}` mà frontend và `rag-service` gửi là khoá **phiên bản** mẫu đơn (`06`: mỗi phiên bản một dòng `form_templates`, đơn trỏ thẳng phiên bản). Backend đang tra theo khoá mẫu cộng cột `current_version` — thống nhất cùng đợt sửa mô hình mẫu đơn của việc (17).

### RBE-14 — Danh mục quyền và vai trò mặc định của chức danh · Medium · Hợp đồng

- Không có danh mục 38 quyền seed: danh sách quyền là `select distinct permission_code from role_permissions` (`services/org-service/.../OrganizationService.java:3162-3166`). Không tệp SQL nào có `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY` → vai trò *Quản trị doanh nghiệp* không có hai quyền này, không mở được kho tri thức và trợ lý. Seed đủ 38 quyền (`01` Phụ lục A) và gán đủ cho vai trò hệ thống.
- Không có bảng `position_roles` — hồ sơ quyền (RBE-06) cần vai trò mặc định theo chức danh để tính `roleIds`.

### RBE-15 — Điểm cuối nền tảng đặt ở service nào · Medium · Hợp đồng

**Tài liệu:** `platform-service` cổng 8087 (`07` §1.14, `12`). **Đang làm:** không có service này; chức năng nền tảng nằm ở org-service (`OrganizationService.java:1871-1921` tạo tenant).

**Cần chốt:** làm `platform-service`, **hoặc** đặt các điểm cuối §5.1 ở org-service. Phía `rag-service` chỉ đổi một dòng `SFLOW_URL_PLATFORM` trong `sflow-rag/deploy/k8s/configmap.yaml` (hiện `http://platform-service:8087`), không sửa mã.

### RBE-16 — Gọi điểm cuối nội bộ của rag-service · Medium · Hợp đồng

**Hợp đồng §6.2**, kiểu A, kèm `X-Internal-Token`:
- `GET /internal/personal-data/{userId}` — org-service gộp vào bản xuất dữ liệu cá nhân.
- `POST /internal/personal-data/{userId}/anonymize` — org-service gọi khi ẩn danh một người (xoá phiên hỏi đáp).
- `GET /internal/storage/knowledge-files` — ticket-service cộng vào dung lượng đã dùng khi kiểm hạn mức tải tệp đính kèm.

`rag-service` đã có cả ba (`sflow-rag/src/sflow_rag/internal/api.py`).

### RBE-17 — `error.fields` luôn là mảng · Low · Nhỏ

**Hợp đồng §3.2, `07` §1.3:** `error.fields` luôn có, rỗng thì `[]`. **Đang làm:** `libs/common/src/main/java/com/doan/sflow/response/ApiError.java:14` `@JsonInclude(NON_NULL)` bỏ `fields`, `reference` khi `null` (việc (2) đã gửi). `rag-service` vẫn đọc được lỗi khi thiếu `fields`, nhưng bộ kiểm hợp đồng báo lệch.

### RBE-18 — Mã tương quan `X-Request-Id` · Low · Nhỏ

**Hợp đồng §3.3:** mỗi yêu cầu có `X-Request-Id`; `rag-service` chuyển tiếp nguyên văn khi gọi service Java, hai bên ghi vào nhật ký kỹ thuật để dò một yêu cầu xuyên service.

**Đang làm:** không chỗ nào trong `infra/` hay `libs/common` sinh, đọc hay ghi tiêu đề này. Traefik **không tự sinh** `X-Request-Id`.

**Cần làm:** bộ lọc ở `libs/common` — có `X-Request-Id` thì dùng, không có thì sinh mới; đặt vào MDC của nhật ký và trả lại trong phản hồi. Khi lỗi 500, `error.reference` nên ghi cùng dòng nhật ký với mã này.

### RBE-19 — `GET /api/tickets/related` luôn trả 500 · High · Hợp đồng

**Hợp đồng §4:** hàm *xem chi tiết đơn theo mã* của trợ lý không có điểm cuối tra theo mã. Vì vậy nó dò lần lượt các danh sách người hỏi xem được: mọi đơn (nếu có quyền), rồi đơn liên quan tới tôi, đơn của đơn vị, việc được giao. Danh sách đầu tiên với người không có quyền xem mọi đơn là `/api/tickets/related` (`sflow-rag/src/sflow_rag/clients/ticket_client.py`, `find_ticket_id`).

**Đang làm:** điểm cuối này trả `500 MSG-59` với mọi tham số, kể cả `?page=0&size=1` (mã tham chiếu `54acdbb7-a549-46de-a2c2-babdf65f3ca2`). Nguyên nhân: `TicketApplicationService.related` dùng `select distinct t.id, … order by t.created_at desc`. PostgreSQL không cho `ORDER BY` một cột không nằm trong danh sách `SELECT DISTINCT`. Ghi chi tiết ở BE-44 của `docs/qa-backend-issues.md`.

**Ảnh hưởng tới trợ lý:** nhân viên thường hỏi *"Đơn NGHI_PHEP-202610-0001 đang ở bước nào?"* thì `rag-service` nhận 500 từ ticket-service. Trợ lý trả `500 MSG-59` kèm mã tham chiếu thay vì câu trả lời. Ba hàm còn lại không dùng điểm cuối này.

**Cần làm:** thêm `t.created_at` vào danh sách chọn, hoặc thay `distinct` bằng điều kiện `exists`. Thêm kiểm thử Testcontainers PostgreSQL cho điểm cuối này.

---

## 4. Phía rag-service đã chỉnh

| Chỗ | Đã làm | Vì sao |
|---|---|---|
| Đường API đơn | Gọi `/api/tickets/…` thay vì `/api/t/tickets/…` khi gọi thẳng `ticket-service:8085` trong cụm | ticket-service chỉ nhận `/api/tickets/**` (Traefik bỏ `/t`, `backend-ingress-route.yaml:1-8`). Tài liệu ghi `/api/t/tickets`; backend đổi về đúng tài liệu thì `rag-service` chỉ sửa một hằng |
| Secret | Ba bí mật dùng chung đọc từ `sflow-backend-secrets`; khoá Gemini ở `rag-service-secrets` | Cùng giá trị với service Java mà không phải sao chép |
| Bảng tri thức trùng tên | Lần chạm đầu gặp bảng do service khác tạo thì trả `503 MSG-51` và ghi rõ tên bảng ở nhật ký | Trước đó lỗi giữa chừng thành `500` khó dò |
| Luật Traefik, địa chỉ nền tảng | Ghi rõ trong `sflow-rag/deploy/k8s/README.md` | RBE-01, RBE-15 |
| `meta.sort` của danh sách *(06/11/2026)* | Trả chuỗi `trường,chiều` (nhiều cặp nối bằng `;`) thay vì mảng | Cùng kiểu `String` với `PageMeta` của `libs/common` và kiểu trang của frontend |
| Cổng thử giao diện *(06/11/2026, chỉ lúc dev)* | Backend giả lập có thêm đăng nhập, `/me`, ô chọn phạm vi và chuyển tiếp `/api/t/(ai|knowledge)` sang `rag-service` | Để kiểm cả giao diện thật với `rag-service` khi chưa nối được backend thật. Không ảnh hưởng hợp đồng |

Không đổi: kiểm mã thông báo (đã khớp), đọc lỗi (không đòi `fields`), mô hình **mỗi tenant một CSDL**.

## 5. Cách kiểm lại sau khi sửa

**Bộ kiểm hợp đồng** của `rag-service` gọi thẳng các service Java (trong cụm, hoặc `kubectl port-forward` ra máy). Cần dữ liệu mẫu tương đương `sflow-rag/dev/be_stub/seed/` (tenant `minhlong`, `daiviet`, các id đơn trong ca kiểm):

```bash
cd sflow-rag
uv run pytest -m contract \
  --platform-url=http://localhost:8087 \
  --org-url=http://localhost:8082 \
  --ticket-url=http://localhost:8085 \
  --internal-token="$SFLOW_INTERNAL_TOKEN"
```

Ca trượt nêu tên điểm cuối và trường lệch.

**Trên bản deploy**, khi đã đăng nhập được doanh nghiệp (BE-01), với `TOKEN` là mã thông báo doanh nghiệp:

```bash
# Đơn của tôi — mỗi dòng phải có form.formName, currentStep, assignee, dueDate, overdue (RBE-11)
curl -s -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/tickets/mine?size=2"
# Trợ lý — phải là phản hồi của rag-service (RBE-01), danh sách phiên hỏi đáp
curl -s -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/ai/sessions"
# Kho tri thức — 200 với người có KNOWLEDGE_MANAGE (RBE-05, RBE-06, RBE-14)
curl -s -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/knowledge/documents"
```

---

**Lịch sử phiên bản:** v1.0 — 05/11/2026 — Bản đầu: đối chiếu backend `c712d1d` với hợp đồng tích hợp `rag-service`, 17 việc RBE-01 → RBE-17, phần `rag-service` đã chỉnh, cách kiểm lại. Cùng ngày, soát lại từng mục hợp đồng: thêm RBE-18 (mã tương quan); RBE-02 thêm rủi ro bảng tenant ở schema `public` và quyền tạo bảng của tài khoản tenant; RBE-03 thêm `rag_schema_version`, `sflow_vi`; RBE-05 thêm quy tắc trạng thái, nguồn cờ trợ lý, mục tiêu 200 ms; sửa RBE-10 (cờ trợ lý đọc `features_json.ai`); RBE-13 lưu ý khoá phiên bản mẫu đơn. · v1.1 — 06/11/2026 — Kiểm lại với backend `main` `f9dee1e`: RBE-04 xong một phần, các việc chặn vẫn còn; thêm RBE-19 (đơn liên quan tới tôi trả 500); `rag-service` chỉnh `meta.sort` và thêm cổng thử giao diện ở backend giả lập.
