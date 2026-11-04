# Lỗi backend phát hiện khi kiểm thử bản deploy

| | |
|---|---|
| **Tên tài liệu** | Lỗi backend phát hiện khi kiểm thử bản deploy `sflow.io.vn` |
| **Phiên bản** | v1.0 |
| **Ngày** | 04/11/2026 |
| **Trạng thái** | Draft — gửi nhóm backend |

## Mục lục

1. [Phạm vi và môi trường](#1-phạm-vi-và-môi-trường)
2. [Tóm tắt](#2-tóm-tắt)
3. [Chi tiết từng lỗi](#3-chi-tiết-từng-lỗi)
4. [Phần frontend đã xử lý](#4-phần-frontend-đã-xử-lý)
5. [Dữ liệu kiểm thử cần dọn](#5-dữ-liệu-kiểm-thử-cần-dọn)
6. [Cách kiểm lại sau khi sửa](#6-cách-kiểm-lại-sau-khi-sửa)

---

## 1. Phạm vi và môi trường

- **Bản deploy:** `https://sflow.io.vn`. Frontend dựng lúc 03/11/2026 11:43 (gói `index-Y32AGfYy.js`).
- **Backend đối chiếu:** `multi-tenant-sflow-backend-infra`, nhánh `master`, commit `c712d1d`. Mọi đường dẫn tệp và số dòng bên dưới tính theo commit này.
- **Tài khoản kiểm:** `system_admin` (quản trị nền tảng).
- **Cách kiểm:** dùng Playwright trên Edge. Mở 31 màn của khu quản trị nền tảng, F5 ở từng màn, rồi chạy các thao tác chính. Trong lúc đó ghi lại lỗi console, request 4xx/5xx, request gửi trùng và request chậm hơn 2 giây.
- **Khu doanh nghiệp (`/t/<mã>/…`) chưa kiểm được** vì lỗi BE-01: không đăng nhập được vào bất kỳ doanh nghiệp nào.
- **Quy ước phân loại:**
  - **BE**: lỗi logic hoặc bảo mật ở backend.
  - **Hợp đồng**: phản hồi khác kiểu dữ liệu đã thống nhất. Theo quyết định ngày 03/11/2026, kiểu chuẩn là kiểu frontend ở `sflow-frontend/src/features/*/types/`, và backend đổi phản hồi theo kiểu đó.

## 2. Tóm tắt

| Mã | Mức độ | Loại | Nội dung |
|---|---|---|---|
| BE-01 | Critical | BE | Mọi điểm cuối trước đăng nhập của doanh nghiệp trả 401, không ai đăng nhập được |
| BE-02 | Critical | BE | Khởi tạo doanh nghiệp không tạo tài khoản quản trị đầu tiên, không gửi thư |
| BE-03 | High | BE | Danh sách ghi doanh nghiệp *Đang hoạt động* trong khi tiến trình khởi tạo báo lỗi; ngày hiệu lực, hết hạn rỗng |
| BE-04 | High | Hợp đồng | Chi tiết doanh nghiệp trả một dòng SQL phẳng, không theo kiểu `TenantDetail` |
| BE-05 | High | Hợp đồng | Danh sách kỳ hợp đồng không theo kiểu `Subscription` |
| BE-06 | High | Hợp đồng | Danh sách bản sao lưu bọc hai lớp, tên trường snake_case, thiếu `startedAt` |
| BE-07 | High | BE | Danh sách bản sao lưu trả kèm toàn bộ nội dung tệp sao lưu |
| BE-08 | High | Hợp đồng | Phản hồi của khu doanh nghiệp lệch kiểu ở phần lớn phân hệ |
| BE-09 | Medium | BE | Mã đối tượng sai dạng gây lỗi 500 thay vì 400 hoặc 404 |
| BE-10 | Medium | BE | Nhật ký nền tảng không ghi tạm khoá, mở khoá doanh nghiệp, tạo gói, ngừng bán gói |
| BE-11 | Low | Hợp đồng | Lỗi "đã tồn tại" dùng mã chung `MSG-61`, không kèm ô lỗi, không kèm tham số |
| BE-12 | Low | BE | Tìm doanh nghiệp phân biệt dấu ("Phòng" không khớp "Phong") |
| BE-13 | Low | BE | Dữ liệu mẫu có hoá đơn thanh toán trước ngày lập |
| BE-14 | Low | Hợp đồng | Lý do khởi tạo lỗi kết thúc bằng dấu chấm |
| BE-15 | Info | BE | Bể kết nối vẫn là một bể dùng chung `shared-schema-pool` |
| BE-16 | Info | Triển khai | Bản frontend trên deploy cũ hơn nhánh hiện tại |

## 3. Chi tiết từng lỗi

### BE-01 — Không đăng nhập được vào doanh nghiệp nào · Critical

- **Tái hiện:** mở `https://sflow.io.vn/t/phong/login`, nhập tài khoản bất kỳ, bấm *Đăng nhập*.
- **Kỳ vọng:**
  - `GET /api/t/{mã}/auth/login-info` trả 200 cùng logo, tên doanh nghiệp, hoặc 404 `MSG-32` khi mã không tồn tại.
  - `POST /api/t/{mã}/auth/login` trả 200, hoặc 401 `MSG-10` khi sai mật khẩu.
- **Thực tế:** cả hai điểm cuối đều trả 401 `MSG-16` "Cần đăng nhập hoặc mã thông báo không hợp lệ", với mọi mã doanh nghiệp (`phong`, `bcphong`, `qa-test-2254`, `khongtontai`).

  ```text
  GET https://sflow.io.vn/api/t/phong/auth/login-info
  → 401 {"success":false,"data":null,"meta":null,"error":{"code":"MSG-16","message":"Cần đăng nhập hoặc mã thông báo không hợp lệ"}}
  ```

- **Nguyên nhân:** `libs/common/src/main/java/com/doan/sflow/config/TenantSecurityConfiguration.java:76-83`. Các luật cho qua không cần đăng nhập viết `/api/t/*/login-info`, `/api/t/*/login`, `/api/t/*/forgot-password`, `/api/t/*/reset-password/**`, **thiếu đoạn `/auth/`**. Đường dẫn thật trong `AuthContractController` là `/api/t/{tenantCode}/auth/...`.
- **Đề xuất:**

  ```java
  .requestMatchers(HttpMethod.GET, "/api/t/*/auth/login-info").permitAll()
  .requestMatchers(HttpMethod.POST,
      "/api/t/*/auth/login",
      "/api/t/*/auth/forgot-password",
      "/api/t/*/auth/reset-password/**").permitAll()
  ```

  Sau khi sửa, mã doanh nghiệp không tồn tại phải trả **404 `MSG-32`**. Frontend dựa vào mã này để hiện trang "không tìm thấy doanh nghiệp".

### BE-02 — Khởi tạo không tạo tài khoản quản trị đầu tiên · Critical

- **Tái hiện:** quản trị nền tảng → *Khởi tạo doanh nghiệp* → điền đủ ba bước → *Xác nhận khởi tạo*.
- **Kỳ vọng:**
  - Sáu bước đều xong.
  - Có tài khoản quản trị doanh nghiệp theo `adminUsername`, `adminFullName`, `adminEmail`.
  - Có thư kích hoạt gửi tới `adminEmail`.
  - Kỳ hợp đồng đầu tiên bắt đầu từ `effectiveDate`.
- **Thực tế:** bước 5 thất bại.

  ```text
  GET /api/admin/tenants/7/provisioning
  → {"status":"PROVISION_FAILED", "steps":[… {"no":5,"name":"CREATE_ADMIN","state":"FAILED"} …],
     "error":"CREATE_ADMIN: Backend chưa tạo tài khoản quản trị tenant đầu tiên."}
  ```

  Không có thư nào được gửi. Ở cả danh sách lẫn chi tiết, `effectiveDate` và `expireDate` đều là `null`.
- **Nguyên nhân:** `OrganizationService.createTenant()` (`services/org-service/.../OrganizationService.java:1871-1920`) chỉ ghi `public.tenants` rồi chạy migration cấu trúc. Hàm bỏ qua `adminUsername`, `adminFullName`, `adminEmail`, `effectiveDate`. Migration tenant `V1` → `V6` cũng không chèn người dùng nào.
- **Đề xuất:**
  - Thêm bước tạo người dùng quản trị trong CSDL của doanh nghiệp: gán vai trò quản trị hệ thống, `must_change_password = true`, mật khẩu ngẫu nhiên.
  - Gửi thư kích hoạt.
  - Tạo kỳ hợp đồng đầu tiên từ `effectiveDate` và số tháng của gói.
  - Hoàn thiện cả nhánh *Chạy lại khởi tạo* cho bước này.

### BE-03 — Trạng thái doanh nghiệp không khớp tiến trình · High

- **Thực tế:** doanh nghiệp `qa-test-2254` có trạng thái `ACTIVE` trong `GET /api/admin/tenants`, nhưng `GET /api/admin/tenants/7/provisioning` báo `PROVISION_FAILED`. `provisionError` ở danh sách cũng là `null`.
- **Nguyên nhân:** `createTenant()` chèn thẳng `status = 'ACTIVE'` trước khi các bước chạy.
- **Đề xuất:**
  - Ghi `PROVISIONING` khi bắt đầu.
  - Bước cuối xong thì chuyển `ACTIVE`; có bước lỗi thì chuyển `PROVISION_FAILED` và lưu lý do vào `provisionError`.
  - Doanh nghiệp chưa khởi tạo xong không được đăng nhập.

### BE-04 — Chi tiết doanh nghiệp không theo kiểu `TenantDetail` · High · Hợp đồng

- **Điểm cuối:** `GET /api/admin/tenants/{id}` (EP-03-11).
- **Thực tế:** `OrganizationService.tenantDetail()` (`OrganizationService.java:396`) trả nguyên một dòng `select t.*, p.package_code, p.package_name …`: tên trường snake_case, không có các khối lồng.
- **Hậu quả:** trang Chi tiết doanh nghiệp (cả 5 tab) không dùng được. Nút *Gia hạn* và trang Hợp đồng cũng không dùng được.
- **Kiểu frontend cần** (`sflow-frontend/src/features/platform/types/tenant.ts:238`):

  ```jsonc
  {
    "info": {
      "id": 7, "tenantCode": "qa-test-2254", "tenantName": "…", "status": "ACTIVE",
      "provisionError": null,
      "package": { "id": 4, "packageName": "Tiêu chuẩn" },
      "createdAt": "2026-11-04T16:00:46Z", "effectiveDate": "2026-11-04", "expireDate": "2027-11-03",
      "terminatedAt": null,
      "taxCode": null, "adminEmail": "…", "phone": null, "address": null, "defaultLanguage": "vi"
    },
    "connection": { "host": "…", "port": 5432, "dbName": "…", "dbUser": "…", "schemaVersion": "6", "latestSchemaVersion": "6" },
    "subscriptions": [ /* tối đa 5 kỳ gần nhất, kiểu Subscription — xem BE-05 */ ],
    "invoices": [ { "id": 1, "invoiceNo": "…", "amount": 1500000, "issueDate": "2026-11-04", "dueDate": "2026-11-18", "status": "UNPAID" } ],
    "usage": { "periodMonth": "2026-11", "updatedAt": null, "metrics": null },
    "dataSummary": { "userCount": 0, "ticketCount": 0, "documentCount": 0 }
  }
  ```

  `PUT /api/admin/tenants/{id}` (EP-03-12) và `PATCH /api/admin/tenants/{id}/status` (EP-03-16) trả khối `info` ở trên.

### BE-05 — Kỳ hợp đồng không theo kiểu `Subscription` · High · Hợp đồng

- **Điểm cuối:** `GET`, `POST /api/admin/tenants/{id}/subscriptions` (EP-03-20, EP-03-21). Mã ở `OrganizationService.tenantSubscriptions()` (`:538`) và `createSubscription()` (`:548`).
- **Kiểu cần** (`tenant.ts:186`):

  ```jsonc
  { "id": 1, "no": 1, "package": { "id": 4, "packageName": "Tiêu chuẩn" },
    "startDate": "2026-11-04", "endDate": "2027-11-03", "price": 1500000,
    "status": "ACTIVE", "note": null,
    "invoice": { "id": 1, "invoiceNo": "HD-202611-0001", "status": "UNPAID" } }
  ```

  Danh sách trả theo khuôn trang chuẩn: `data` là mảng, `meta` ở ngoài cùng.

### BE-06 — Danh sách bản sao lưu lệch kiểu · High · Hợp đồng

- **Điểm cuối:** `GET /api/admin/tenants/{id}/backups` (EP-03-37), mã ở `OrganizationService.backups()` (`:1073`); `POST …/backups` (EP-03-38), mã ở `backup()` (`:816`).
- **Thực tế:** `data` là `{ "data": [ … ] }` (bọc hai lớp). Mỗi dòng có `tenant_id`, `file_key`, `created_at`, `backup_type`, `file_name`, `file_size_bytes`, nhưng không có `startedAt`, `schemaVersion`, `createdBy`.
- **Kiểu cần** (`sflow-frontend/src/features/platform/types/operations.ts:131`):

  ```jsonc
  { "id": 1, "backupType": "FULL", "status": "SUCCESS", "fileName": "tenant-7-….json.gz",
    "fileSizeBytes": 823, "schemaVersion": "6", "startedAt": "2026-11-04T16:12:55Z",
    "createdBy": { "id": 1, "fullName": "System Admin" } }
  ```

### BE-07 — Danh sách bản sao lưu trả kèm nội dung tệp · High

- **Thực tế:** mỗi dòng của `GET /api/admin/tenants/{id}/backups` có `file_content` (base64 của toàn bộ bản sao lưu) và `checksum_sha256`. Dữ liệu doanh nghiệp đi kèm cả khi chỉ cần xem danh sách. Phản hồi phình theo kích thước bản sao lưu.
- **Đề xuất:** bỏ `file_content` khỏi truy vấn danh sách. Nội dung chỉ tải qua điểm cuối tải xuống (`backupFile()`, `:864`).

### BE-08 — Phản hồi của khu doanh nghiệp lệch kiểu · High · Hợp đồng

- **Bằng chứng:** đối chiếu tên trường phản hồi của backend `c712d1d` với kiểu frontend. Số điểm cuối lệch so với tổng số điểm cuối của từng phân hệ:

  | Phân hệ | Điểm cuối lệch / tổng |
  |---|---|
  | Đơn từ | 27 / 27 |
  | Mẫu đơn | 17 / 17 |
  | Quy trình | 15 / 17 |
  | Tổ chức | 22 / 30 |
  | Báo cáo | 5 / 6 |

  Lỗi thường gặp: trả hàng SQL `snake_case` (`ticket_code`, `submitter_id`), thiếu đối tượng lồng (`form`, `creator`, `department`, `position`, `roles`), khác mô hình dữ liệu.
- **Đề xuất:**
  - Đổi phản hồi theo kiểu ở `sflow-frontend/src/features/<phân hệ>/types/`.
  - Ưu tiên chi tiết đơn `GET /api/t/tickets/{id}` (EP-08-14, kiểu `TicketDetail` ở `ticket/types/ticket.ts:374`) và các danh sách đơn.
  - Khu này chỉ kiểm thật được sau khi sửa BE-01.

### BE-09 — Mã đối tượng sai dạng gây lỗi 500 · Medium

- **Tái hiện:** `GET /api/admin/tenants/NaN`.
- **Thực tế:** 500 `MSG-59`, mã tham chiếu `A74A9C33`, vì `Long.parseLong(id)` ném lỗi không được bắt.
- **Đề xuất:** trả 400 `MSG-58` hoặc 404 `MSG-32`, áp cho mọi `@PathVariable` dạng số. Frontend đã thôi gửi request khi mã sai dạng, nhưng backend vẫn cần tự chặn.

### BE-10 — Nhật ký nền tảng thiếu thao tác · Medium

- **Tái hiện:** tạm khoá rồi mở khoá doanh nghiệp `qa-test-2254`; tạo gói `QA_TEST_PKG_2300` rồi ngừng bán.
- **Thực tế:** `GET /api/admin/audit-logs` chỉ có `TENANT_CREATE` và `LOGOUT`.
- **Đề xuất:** gọi `platformAudit(...)` ở `setTenantStatus()` (`:461`, `TENANT_SUSPEND` / `TENANT_RESUME` / `TENANT_TERMINATE`), `createServicePackage()`, `updateServicePackage()` (`:1959`) và chỗ ngừng bán gói.

### BE-11 — Lỗi "đã tồn tại" thiếu ô và tham số · Low · Hợp đồng

- **Thực tế:** tạo doanh nghiệp trùng mã trả 409 `MSG-61` "Mã doanh nghiệp đã tồn tại". Tạo gói trùng mã trả 409 `MSG-61` "Mã gói đã tồn tại". Cả hai không có `fields`, không có tham số. Câu `MSG-61` có chỗ điền `{giaTri}` nên khi frontend tự điền mẫu câu thì thành "Giá trị {{giaTri}} đã tồn tại".
- **Đề xuất:**
  - Mã doanh nghiệp trùng dùng `MSG-63`, đúng tài liệu API.
  - Kèm `fields: [{ "key": "tenantCode", "message": "…" }]` (gói: `packageCode`).
- **Ghi chú:** frontend nay đã nhận cả `MSG-61` lẫn `MSG-63` và hiện câu của máy chủ, nên mục này không còn chặn người dùng.

### BE-12 — Tìm doanh nghiệp phân biệt dấu · Low

- **Thực tế:** `q=Phòng` không ra doanh nghiệp "Phong"; `q=phong` thì ra.
- **Đề xuất:** so sánh bằng `lower(unaccent(…))`.

### BE-13 — Dữ liệu mẫu có hoá đơn thanh toán trước ngày lập · Low

- **Thực tế:** hoá đơn `SEED-HITEX-2026-01` lập ngày 31/10/2026 nhưng mốc thanh toán là 15/08/2026. Báo cáo doanh thu vì thế tính khoản này vào tháng 8.
- **Đề xuất:** sửa dữ liệu mẫu.

### BE-14 — Lý do khởi tạo lỗi có dấu chấm cuối · Low · Hợp đồng

- **Thực tế:** `error` = `"CREATE_ADMIN: Backend chưa tạo tài khoản quản trị tenant đầu tiên."`. Câu báo của frontend đã thêm dấu chấm sau chỗ điền, nên hiện thành "…đầu tiên..".
- **Ghi chú:** frontend nay tự bỏ dấu chấm cuối. Backend nên trả lý do không có dấu chấm cuối.

### BE-15 — Bể kết nối dùng chung · Info

- **Thực tế:** màn *Kiểm chứng cô lập* hiện một dòng `shared-schema-pool` cho mọi doanh nghiệp. Như vậy cụm vẫn chạy schema dùng chung, chưa phải mỗi doanh nghiệp một CSDL.
- **Ghi chú:** đây là việc đã giao trước đó (đổi `CREATE SCHEMA` / `search_path` sang `CREATE DATABASE` + `REVOKE CONNECT … FROM PUBLIC`).

### BE-16 — Bản frontend trên deploy đã cũ · Info

- **Thực tế:** `/admin/contact-requests` trả trang "không tìm thấy". Bản deploy dựng ngày 03/11, chưa có trang giới thiệu, yêu cầu tư vấn và các bản sửa ở mục 4.
- **Đề xuất:** dựng lại ảnh `sflow-frontend` từ nhánh frontend mới nhất. Tệp `nginx.conf` của frontend đã được sửa (xem mục 4), cần dựng lại ảnh mới có hiệu lực.

## 4. Phần frontend đã xử lý

Các chỗ dưới đây đã sửa phía frontend, để một phản hồi lệch không làm sập cả trang. Backend vẫn cần sửa các lỗi ở mục 3.

| Việc | Ảnh hưởng tới backend |
|---|---|
| Chặn gửi trùng khi bấm đúp nút lưu: lần gửi thứ hai với cùng dữ liệu, trong lúc lần đầu chưa xong, không sinh request | Không còn cặp "201 rồi 409" khi người dùng bấm đúp |
| Hộp báo lỗi tại chỗ hiện câu `message` và mã `reference` của máy chủ | Câu `error.message` của backend sẽ hiện thẳng cho người dùng, nên cần viết dễ hiểu, bằng ngôn ngữ của người dùng |
| Trùng mã khi khởi tạo doanh nghiệp: nhận cả `MSG-61` lẫn `MSG-63`, quay về bước 1 và hiện lỗi ở ô *Mã doanh nghiệp*; trùng mã gói thì hiện lỗi ở ô *Mã gói* | — |
| Chi tiết doanh nghiệp, chi tiết đơn thiếu các khối lồng: trang báo "Không tải được dữ liệu" thay vì sập | Muốn trang hiện được dữ liệu thì backend phải sửa BE-04, BE-08 |
| Ngày rỗng hoặc sai dạng hiện "—", không còn "01/01/1970 · còn NaN ngày" | — |
| Mã sai dạng trên địa chỉ trang (`/admin/tenants/abc`): hiện "Không tìm thấy", không gọi API | — |
| Lỗi 404 hiện "Không tìm thấy nội dung" thay vì "Không tải được dữ liệu" | Frontend dựa vào mã HTTP 404 |
| Sau khi deploy bản frontend mới, ai đang mở thẻ cũ thì trang tự tải lại một lần | — |
| `nginx.conf`: tệp `.map` trả 404 (trước rơi xuống `index.html` với mã 200); bỏ `expires 7d` để chỉ còn một tiêu đề `Cache-Control` | Cần dựng lại ảnh frontend |

## 5. Dữ liệu kiểm thử cần dọn

Toàn bộ dữ liệu sinh ra khi kiểm thử đều mang tiền tố `QA_TEST_` (mã doanh nghiệp không cho chữ hoa và dấu gạch dưới nên dùng `qa-test-`). Không dữ liệu có sẵn nào bị sửa.

| Loại | Định danh | Trạng thái | Cách dọn |
|---|---|---|---|
| Doanh nghiệp | `qa-test-2254`, id 7, "QA_TEST_ Doanh nghiệp kiểm thử 2254", gói Tiêu chuẩn | CSDL / schema, 31 bảng và dữ liệu nền đã tạo; khởi tạo lỗi ở bước 5 (BE-02); đã tạm khoá rồi mở khoá một lần | Xoá doanh nghiệp, CSDL / schema và tài khoản truy cập của nó |
| Bản sao lưu | id 1 của doanh nghiệp 7, `tenant-7-d43edc36-….json.gz` | SUCCESS | Xoá cùng doanh nghiệp |
| Gói dịch vụ | `QA_TEST_PKG_2300`, id 7 | Đã ngừng bán, không doanh nghiệp nào dùng | Xoá gói |
| Nhật ký | Một lần đăng nhập sai của `system_admin`, một lần đăng nhập thất bại vào `qa-test-2254` | — | Không cần dọn |

## 6. Cách kiểm lại sau khi sửa

1. **BE-01:** `curl https://sflow.io.vn/api/t/phong/auth/login-info` phải trả 200; với mã không tồn tại phải trả 404 `MSG-32`.
2. **BE-02, BE-03:** khởi tạo một doanh nghiệp mới, `GET /api/admin/tenants/{id}/provisioning` phải đủ 6 bước `DONE`; đăng nhập được bằng tài khoản quản trị trong thư kích hoạt.
3. **BE-04 → BE-08:** mở trang Chi tiết doanh nghiệp, trang Hợp đồng, trang Sao lưu; các trang phải hiện dữ liệu và tab Console không được có lỗi. Phía frontend sẽ chạy lại phép đối chiếu tên trường phản hồi với kiểu frontend.
4. Báo lại để phía frontend chạy lại bộ kiểm thử trên deploy cho cả khu doanh nghiệp.
