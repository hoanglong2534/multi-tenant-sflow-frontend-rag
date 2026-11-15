# TÀI LIỆU THIẾT KẾ CƠ SỞ DỮ LIỆU

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Thiết kế cơ sở dữ liệu (Database Design) — DBD-MTA-01 |
| **Phiên bản** | v1.1 |
| **Ngày** | 15/11/2026 |
| **Trạng thái** | Approved |

> **Phạm vi.** Thiết kế logic và vật lý cho **45 bảng** — Master DB 10, Tenant DB 35 — trên **PostgreSQL 18** chạy bằng CloudNativePG, kèm phần mở rộng **`pgvector`** cho kho véc-tơ của trợ lý ảo (`03` §3.3, `ADR-09`, `ADR-13`): quyết định mô hình và chuẩn hoá, đặc tả từng cột, hành vi khoá ngoại, trạng thái, chỉ mục, sở hữu module, ma trận CRUD, dữ liệu seed, migration, sao lưu và DDL chạy được.

> **DDL đã chạy thật.** Toàn bộ §11 và seed §9 đã chạy trên **đúng ảnh của cụm** `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` *(PostgreSQL 18.6, pgvector 0.8.7)*, Tenant DB chạy bằng **vai trò của tenant, không phải siêu người dùng**: tạo đủ **10 + 35 bảng, 83 khoá ngoại, 119 ràng buộc CHECK, 39 UNIQUE, 34 trigger**, nạp seed không lỗi, **21/21 ca vi phạm cố ý bị CSDL từ chối đúng ràng buộc** và **7/7 ca hợp lệ chạy đúng**. Kết quả chi tiết ở §11.3.

> **Quy ước dẫn chiếu.** Mọi nhận định trỏ tới một mã cụ thể — `FR-44`, `BR-49`, `NFR-47`, `SCR-52`, `MSG-102`, `ADR-19`, `CH-17`. Mục của tài liệu khác ghi dạng `02` §4.2.

---

## MỤC LỤC

1. [Mô hình dữ liệu — quyết định, bản số, chuẩn hoá](#1-mô-hình-dữ-liệu--quyết-định-bản-số-chuẩn-hoá)
2. [ERD](#2-erd)
3. [Đặc tả bảng](#3-đặc-tả-bảng)
4. [Quan hệ và hành vi khi xoá](#4-quan-hệ-và-hành-vi-khi-xoá)
5. [Trạng thái và state diagram](#5-trạng-thái-và-state-diagram)
6. [Chỉ mục](#6-chỉ-mục)
7. [Bảng → module](#7-bảng--module)
8. [Ma trận CRUD](#8-ma-trận-crud)
9. [Dữ liệu seed](#9-dữ-liệu-seed)
10. [Migration và sao lưu](#10-migration-và-sao-lưu)
11. [Script DDL](#11-script-ddl)

---

# 1. MÔ HÌNH DỮ LIỆU — QUYẾT ĐỊNH, BẢN SỐ, CHUẨN HOÁ

## 1.1. Ba giá trị suy ra, không lưu

Ba giá trị dưới đây có thể lưu thành cột, nhưng cố ý **suy ra từ dữ liệu gốc** để không phải đồng bộ dữ liệu dẫn xuất.

| Giá trị | Cách suy ra | Vì sao không lưu |
|---|---|---|
| **Lần giao gần nhất** của một người — dùng cho luật cân tải phá hoà | `MAX(ticket_steps.started_at)` theo người được giao, có chỉ mục `(assignee_user_id, started_at)` | Cột riêng là **dữ liệu dẫn xuất** — phải cập nhật đồng bộ ở mọi chỗ giao việc (gửi đơn, chuyển bước, tính lại, nhận từ hàng đợi, ghi đè, chuyển việc); quên một chỗ là phá hoà sai. Suy ra từ dữ liệu gốc thì luôn đúng, và đúng 3NF |
| **Đơn đang có đề nghị huỷ** | Tồn tại dòng `PENDING` ở `ticket_cancel_requests`; trạng thái đơn vẫn `PENDING` | SCR-54-M7 ghi *"Trong lúc chờ, **đơn vẫn chạy bình thường**"*. Một trạng thái đơn riêng sẽ **chặn** người xử lý duyệt đơn trong lúc chờ — trái đặc tả và phải sửa máy trạng thái ở `02` §4.2 |
| **Số bước của đơn** — trần 7 bước lúc chạy (`BR-51`, `04` §6.2.6 nhánh A2) | Đếm `ticket_steps` của đơn trong cùng giao dịch khi gửi và khi chuyển tiếp | Số bước là dẫn xuất của chính bảng `ticket_steps`; UNIQUE `(ticket_id, step_no)` cho truy vấn đếm dùng chỉ mục |

Cùng nguyên tắc, **số đoạn bị gắn cờ** của một tài liệu (SCR-61) đếm từ `knowledge_chunks.flagged`, không lưu cột.

## 1.2. Bản số quan hệ

Bảng đầy đủ 83 khoá ngoại kèm bản số ở §4.2. Bốn quan hệ cần lưu ý:

| Quan hệ | Bản số | Vì sao đúng |
|---|---|---|
| `form_fields` – `validation_rules` | **1 – 0..1** | `validation_rules.field_id` UNIQUE. Giữ tách bảng thay vì gộp vào `form_fields` vì phần lớn trường không có ràng buộc — gộp sẽ thêm 9 cột phần lớn NULL |
| `tickets` – `ticket_steps` | **1 – 1..n** qua `ticket_id`, cộng **0..1 – 1** qua `current_step_id` | Hai khoá ngoại ngược chiều — một vòng khoá ngoại, tạo bằng `ALTER TABLE` sau (§11) |
| `departments` – `users` | **1 – 0..n** qua `users.department_id`, cộng **0..1 – 0..n** qua `manager_id`, `deputy_manager_id` | Một người được làm trưởng nhiều đơn vị (kiêm nhiệm) — cố ý **không** đặt UNIQUE trên `manager_id` |
| `knowledge_documents` – `knowledge_files` | **1 – 1..2** qua `document_id`, cộng **0..1 – 1** qua `active_file_id` | Mỗi tài liệu có **tệp đang phục vụ** và tối đa **một** tệp chưa dùng được (đang thay hoặc vừa lỗi) — cột sinh `pending_document_id` UNIQUE ép điều này. Vòng khoá ngoại thứ ba, tạo bằng `ALTER TABLE` |

## 1.3. Chuẩn hoá tới 3NF

**Kết luận: mô hình đạt 3NF, trừ 8 chỗ phi chuẩn hoá có chủ đích dưới đây.**

- **1NF** — mọi cột nguyên tử. Năm cột chứa dữ liệu có cấu trúc là **ngoại lệ có kiểm soát**: `service_packages.features_json` (cờ bật tắt mô-đun, đọc trọn một lần), `form_fields.options` (danh sách lựa chọn, đọc trọn để dựng ô chọn), `chat_messages.sources` và `chat_messages.ticket_refs` (bản chụp nguồn và mã đơn của một câu trả lời, chỉ hiển thị), `knowledge_chunks.embedding` (véc-tơ — một giá trị của kiểu `vector`). Không truy vấn nào lọc **bên trong** các cột đó, nên tách bảng không đổi lấy được gì. Ba cột JSON dùng kiểu `JSONB` để CSDL từ chối chuỗi không phải JSON.
- **2NF** — mọi bảng có khoá chính đơn `id`; các bảng nối (`role_permissions`, `user_roles`, `position_roles`) không có thuộc tính nào phụ thuộc một phần khoá.
- **3NF** — không có phụ thuộc bắc cầu, ngoại trừ:

| # | Chỗ phi chuẩn hoá | Lẽ ra suy từ | Vì sao giữ |
|---|---|---|---|
| 1 | `tenant_subscriptions.price` | `service_packages.price` | **Giá chốt lúc ký** — bảng giá đổi không được làm đổi hợp đồng đã ký. Cùng loại với *"lưu giá tại thời điểm đặt hàng"* |
| 2 | `invoices.tenant_id` | `tenant_subscriptions.tenant_id` | Truy vấn tenant tự kéo (BR-88) chạy **mỗi phiên**; lọc thẳng theo `(tenant_id, status)` không phải nối bảng |
| 3 | `ticket_steps.step_name`, `step_type` | `workflow_steps` | **Bản sao có chủ đích** — sửa quy trình không được làm đổi dòng thời gian của đơn đã gửi. Đây là cơ chế thay cho việc đánh phiên bản quy trình |
| 4 | `tickets.workflow_id` | `form_templates.workflow_id` | Ghi lại quy trình **lúc gửi**; cho phép báo cáo theo quy trình không phải nối qua mẫu đơn |
| 5 | `tickets.due_date` | `ticket_steps.due_date` của bước hiện tại | SCR-53 sắp xếp danh sách đơn theo hạn — tránh nối bảng ở màn hình dùng nhiều nhất |
| 6 | `tenant_usages.*_count` | Đếm trực tiếp ở từng Tenant DB | Ảnh chụp theo tháng; đếm trực tiếp phải mở kết nối tới **mọi** Tenant DB mỗi lần System Admin mở SCR-21. Gồm cả `knowledge_chunk_count` — bộ đếm số đoạn tri thức (BR-90) |
| 7 | `knowledge_documents.chunk_count` | Đếm `knowledge_chunks` của tệp đang phục vụ | Kiểm trần số đoạn (BR-90) cộng số đoạn **mọi** tài liệu ở mỗi lần tải lên, và SCR-61 hiện số đoạn từng dòng — cập nhật đúng **một** chỗ: giao dịch kích hoạt tệp |
| 8 | `tenants.default_language` và `tenant_settings.default_language` | — | **Không phải trùng lặp** — hai vai trò khác nhau: cột Master là ngôn ngữ **thư nền tảng gửi doanh nghiệp** (MAIL-01, MAIL-08) mà Master không đọc được Tenant DB (BR-88); cột Tenant là mặc định cho **người dùng mới** của doanh nghiệp |

## 1.4. Kho tri thức nằm trong Tenant DB

Véc-tơ nhúng của trợ lý ảo lưu ở **`knowledge_chunks.embedding`** kiểu `vector(768)`, **ngay trong Tenant DB** của từng doanh nghiệp (`03` `ADR-13`, `rag-decisions.md` RAD-03, RAD-04). Ba hệ quả lên thiết kế dữ liệu:

| Hệ quả | Cách thể hiện ở CSDL |
|---|---|
| **Cô lập tầng tri thức bằng đúng cơ chế cô lập tầng quan hệ** — không có kho riêng theo tenant, không có tên kho để định tuyến | Không cột nào ghi tên kho véc-tơ; câu truy vấn véc-tơ chạy trên kết nối Tenant DB như mọi câu khác (BR-78, NFR-57) |
| **Một giao dịch cho mọi thay đổi chỉ mục** | Kích hoạt tệp mới, gỡ tệp cũ, xoá tài liệu đều là một giao dịch: đoạn xoá theo khoá ngoại `CASCADE` (BR-96, BR-98) |
| **Lọc phạm vi đọc ngay trong câu truy vấn xếp hạng** | Phạm vi là cột của `knowledge_documents`, nối tới đoạn qua `active_file_id` — không phải đồng bộ siêu dữ liệu sang kho khác (BR-92, `02` §5.9) |

**Tìm kiếm lai.** Cột sinh `search_text` kiểu `tsvector` + chỉ mục GIN phục vụ phần tìm theo từ khoá. PostgreSQL không có từ điển tiếng Việt, nên migration `V1` tạo cấu hình tìm kiếm **`sflow_vi`**: tách theo khoảng trắng như cấu hình `simple`, rồi bỏ dấu bằng phần mở rộng `unaccent` — *"nghi phep"* khớp *"nghỉ phép"*. Hàm `to_tsvector('sflow_vi', …)` với tên cấu hình cố định là IMMUTABLE nên dùng được trong cột sinh. Hai phần mở rộng `vector`, `unaccent` cài sẵn trong `template1` của cụm (§10.2).

---

# 2. ERD

Hai sơ đồ tách theo hai loại cơ sở dữ liệu, **vì giữa chúng không có khoá ngoại nào** — ranh giới cô lập là chính cơ sở dữ liệu (`ADR-01`, `RB-01`). Liên kết xuyên hai vùng duy nhất là `notifications.ref_code` ↔ `invoices.invoice_no`, **dạng chuỗi**, cố ý không vẽ. Mỗi thực thể chỉ hiện khoá và các cột quyết định hành vi; cột đầy đủ ở §3.

Ký hiệu: `||--o{` một – nhiều bắt buộc · `|o--o{` một – nhiều tuỳ chọn (khoá ngoại cho phép NULL) · `||--o|` một – một. Nhãn quan hệ là tên cột khoá ngoại.

## 2.1. Master DB — 10 bảng

```mermaid
erDiagram
    system_admins {
        bigint id PK
        varchar username UK
        varchar email UK
        varchar status
    }
    service_packages {
        bigint id PK
        varchar package_code UK
    }
    tenants {
        bigint id PK
        bigint package_id FK
        varchar tenant_code UK
        varchar db_host UK
        varchar status
    }
    tenant_subscriptions {
        bigint id PK
        bigint tenant_id FK
        bigint package_id FK
        varchar status
    }
    invoices {
        bigint id PK
        bigint subscription_id FK
        bigint tenant_id FK
        varchar invoice_no UK
        varchar status
    }
    payment_transactions {
        bigint id PK
        bigint invoice_id FK
        varchar txn_ref UK
        varchar status
    }
    tenant_usages {
        bigint id PK
        bigint tenant_id FK
    }
    system_audit_logs {
        bigint id PK
        bigint actor_admin_id FK
        bigint tenant_id FK
        varchar action
    }
    tenant_schema_upgrades {
        bigint id PK
        bigint tenant_id FK
        varchar status
        bigint triggered_by_admin_id FK
    }
    tenant_backups {
        bigint id PK
        bigint tenant_id FK
        varchar status
        bigint created_by_admin_id FK
    }
    service_packages ||--o{ tenants : "package_id"
    tenants ||--o{ tenant_subscriptions : "tenant_id"
    service_packages ||--o{ tenant_subscriptions : "package_id"
    tenant_subscriptions ||--o{ invoices : "subscription_id"
    tenants ||--o{ invoices : "tenant_id"
    invoices ||--o{ payment_transactions : "invoice_id"
    tenants ||--o{ tenant_usages : "tenant_id"
    system_admins |o--o{ system_audit_logs : "actor_admin_id"
    tenants |o--o{ system_audit_logs : "tenant_id"
    tenants ||--o{ tenant_schema_upgrades : "tenant_id"
    system_admins |o--o{ tenant_schema_upgrades : "triggered_by_admin_id"
    tenants ||--o{ tenant_backups : "tenant_id"
    system_admins |o--o{ tenant_backups : "created_by_admin_id"
```

## 2.2. Tenant DB — 35 bảng

```mermaid
erDiagram
    org_levels {
        bigint id PK
        smallint level_order UK
    }
    departments {
        bigint id PK
        varchar dept_code UK
        bigint level_id FK
        bigint parent_id FK
        bigint manager_id FK
        bigint deputy_manager_id FK
    }
    positions {
        bigint id PK
        varchar position_code UK
        bigint department_id FK
    }
    users {
        bigint id PK
        varchar username UK
        varchar email UK
        bigint department_id FK
        bigint position_id FK
        varchar status
    }
    roles {
        bigint id PK
        varchar role_code UK
    }
    permissions {
        bigint id PK
        varchar perm_code UK
    }
    role_permissions {
        bigint id PK
        bigint role_id FK
        bigint permission_id FK
    }
    user_roles {
        bigint id PK
        bigint user_id FK
        bigint role_id FK
    }
    position_roles {
        bigint id PK
        bigint position_id FK
        bigint role_id FK
    }
    tenant_settings {
        bigint id PK
        smallint singleton_key UK
    }
    form_categories {
        bigint id PK
        varchar category_code UK
    }
    workflows {
        bigint id PK
        varchar workflow_code UK
        varchar status
        bigint created_by FK
    }
    workflow_steps {
        bigint id PK
        bigint workflow_id FK
        integer step_order
        varchar approver_type
        bigint approver_user_id FK
        bigint approver_role_id FK
        bigint handling_department_id FK
        varchar assignment_rule_type
        bigint last_assigned_user_id FK
        bigint fallback_user_id FK
    }
    workflow_step_conditions {
        bigint id PK
        bigint step_id FK
    }
    form_templates {
        bigint id PK
        varchar form_code
        bigint category_id FK
        integer version
        bigint workflow_id FK
        varchar status
        bigint created_by FK
    }
    form_fields {
        bigint id PK
        bigint form_id FK
    }
    validation_rules {
        bigint id PK
        bigint field_id FK, UK
    }
    tickets {
        bigint id PK
        varchar ticket_code UK
        bigint form_id FK
        bigint workflow_id FK
        bigint current_step_id FK
        bigint creator_user_id FK
        varchar status
        integer version
    }
    ticket_steps {
        bigint id PK
        bigint ticket_id FK
        integer step_no
        bigint workflow_step_id FK
        bigint assignee_user_id FK
        bigint delegated_from_user_id FK
        bigint created_by_user_id FK
        varchar status
    }
    ticket_field_values {
        bigint id PK
        bigint ticket_id FK
        bigint field_id FK
    }
    ticket_approval_logs {
        bigint id PK
        bigint ticket_id FK
        bigint ticket_step_id FK
        bigint actor_user_id FK
        bigint on_behalf_of_user_id FK
        varchar action
    }
    ticket_attachments {
        bigint id PK
        bigint ticket_id FK
        bigint field_id FK
        bigint uploaded_by FK
    }
    approval_delegations {
        bigint id PK
        bigint from_user_id FK
        bigint to_user_id FK
    }
    code_sequences {
        bigint id PK
        varchar seq_key UK
    }
    ticket_transfer_requests {
        bigint id PK
        bigint ticket_step_id FK
        bigint requester_user_id FK
        bigint proposed_user_id FK
        varchar status
        bigint decided_by_user_id FK
        bigint assigned_user_id FK
    }
    ticket_cancel_requests {
        bigint id PK
        bigint ticket_id FK
        bigint requester_user_id FK
        varchar status
        bigint decided_by_user_id FK
    }
    notifications {
        bigint id PK
        bigint user_id FK
        varchar type
    }
    tenant_audit_logs {
        bigint id PK
        bigint actor_user_id FK
        varchar action
    }
    knowledge_documents {
        bigint id PK
        bigint scope_dept_id FK
        bigint scope_role_id FK
        varchar status
        bigint active_file_id FK
        bigint uploaded_by FK
    }
    chat_sessions {
        bigint id PK
        bigint user_id FK
    }
    chat_messages {
        bigint id PK
        bigint session_id FK
        bigint reply_to_message_id FK
    }
    knowledge_files {
        bigint id PK
        bigint document_id FK
        integer generation
        varchar status
        bigint uploaded_by FK
    }
    knowledge_chunks {
        bigint id PK
        bigint file_id FK
        vector embedding
    }
    knowledge_index_runs {
        bigint id PK
        bigint file_id FK
    }
    llm_usage_logs {
        bigint id PK
        bigint user_id FK
        bigint chat_message_id FK
        bigint file_id FK
    }
    org_levels ||--o{ departments : "level_id"
    departments |o--o{ departments : "parent_id"
    users |o--o{ departments : "manager_id"
    users |o--o{ departments : "deputy_manager_id"
    departments |o--o{ positions : "department_id"
    departments |o--o{ users : "department_id"
    positions |o--o{ users : "position_id"
    roles ||--o{ role_permissions : "role_id"
    permissions ||--o{ role_permissions : "permission_id"
    users ||--o{ user_roles : "user_id"
    roles ||--o{ user_roles : "role_id"
    positions ||--o{ position_roles : "position_id"
    roles ||--o{ position_roles : "role_id"
    users ||--o{ workflows : "created_by"
    workflows ||--o{ workflow_steps : "workflow_id"
    users |o--o{ workflow_steps : "approver_user_id"
    roles |o--o{ workflow_steps : "approver_role_id"
    departments |o--o{ workflow_steps : "handling_department_id"
    users |o--o{ workflow_steps : "last_assigned_user_id"
    users |o--o{ workflow_steps : "fallback_user_id"
    workflow_steps ||--o{ workflow_step_conditions : "step_id"
    form_categories |o--o{ form_templates : "category_id"
    workflows |o--o{ form_templates : "workflow_id"
    users ||--o{ form_templates : "created_by"
    form_templates ||--o{ form_fields : "form_id"
    form_fields ||--o| validation_rules : "field_id"
    form_templates ||--o{ tickets : "form_id"
    workflows |o--o{ tickets : "workflow_id"
    ticket_steps |o--o{ tickets : "current_step_id"
    users ||--o{ tickets : "creator_user_id"
    tickets ||--o{ ticket_steps : "ticket_id"
    workflow_steps |o--o{ ticket_steps : "workflow_step_id"
    users |o--o{ ticket_steps : "assignee_user_id"
    users |o--o{ ticket_steps : "delegated_from_user_id"
    users |o--o{ ticket_steps : "created_by_user_id"
    tickets ||--o{ ticket_field_values : "ticket_id"
    form_fields ||--o{ ticket_field_values : "field_id"
    tickets ||--o{ ticket_approval_logs : "ticket_id"
    ticket_steps |o--o{ ticket_approval_logs : "ticket_step_id"
    users ||--o{ ticket_approval_logs : "actor_user_id"
    users |o--o{ ticket_approval_logs : "on_behalf_of_user_id"
    tickets ||--o{ ticket_attachments : "ticket_id"
    form_fields |o--o{ ticket_attachments : "field_id"
    users ||--o{ ticket_attachments : "uploaded_by"
    users ||--o{ approval_delegations : "from_user_id"
    users ||--o{ approval_delegations : "to_user_id"
    ticket_steps ||--o{ ticket_transfer_requests : "ticket_step_id"
    users ||--o{ ticket_transfer_requests : "requester_user_id"
    users |o--o{ ticket_transfer_requests : "proposed_user_id"
    users |o--o{ ticket_transfer_requests : "decided_by_user_id"
    users |o--o{ ticket_transfer_requests : "assigned_user_id"
    tickets ||--o{ ticket_cancel_requests : "ticket_id"
    users ||--o{ ticket_cancel_requests : "requester_user_id"
    users |o--o{ ticket_cancel_requests : "decided_by_user_id"
    users ||--o{ notifications : "user_id"
    users |o--o{ tenant_audit_logs : "actor_user_id"
    departments |o--o{ knowledge_documents : "scope_dept_id"
    roles |o--o{ knowledge_documents : "scope_role_id"
    knowledge_files |o--o{ knowledge_documents : "active_file_id"
    users ||--o{ knowledge_documents : "uploaded_by"
    users ||--o{ chat_sessions : "user_id"
    chat_sessions ||--o{ chat_messages : "session_id"
    chat_messages |o--o{ chat_messages : "reply_to_message_id"
    knowledge_documents ||--o{ knowledge_files : "document_id"
    users ||--o{ knowledge_files : "uploaded_by"
    knowledge_files ||--o{ knowledge_chunks : "file_id"
    knowledge_files ||--o{ knowledge_index_runs : "file_id"
    users |o--o{ llm_usage_logs : "user_id"
    chat_messages |o--o{ llm_usage_logs : "chat_message_id"
    knowledge_files |o--o{ llm_usage_logs : "file_id"
```

> **Không bảng nào trong Tenant DB có cột `tenant_id`.** Đã kiểm bằng máy trên catalog sau khi chạy DDL §11.2 (§11.3).

---

# 3. ĐẶC TẢ BẢNG

## 3.1. Quy ước chung

| Quy ước | Nội dung | Căn cứ |
|---|---|---|
| **Tên bảng** | `snake_case`, **số nhiều** (`ticket_steps`) | `05` §6.1 |
| **Tên cột, khoá ngoại** | `snake_case`, số ít; khoá ngoại `<tên số ít>_id` (`ticket_id` → `tickets`). Không tên nào trùng từ khoá cấm của PostgreSQL — không phải đặt trong dấu nháy | `05` §6.1 |
| **Tên ràng buộc** | `pk_<bảng>` · `fk_<bảng>_<cột>` · `uq_<bảng>_<…>` · `ck_<bảng>_<…>` · `ix_<bảng>_<…>` · `trg_<bảng>_updated_at` — đọc lỗi từ CSDL là biết ngay bảng và luật nào | — |
| **Khoá chính** | `id BIGINT GENERATED ALWAYS AS IDENTITY` ở mọi bảng, kể cả bảng nối — ứng dụng không tự đặt khoá | — |
| **Tiền** | `NUMERIC(15,2)` — **không bao giờ REAL/DOUBLE PRECISION** | `03` §3.10 |
| **Kiểu liệt kê** | `VARCHAR` + CHECK `IN (…)`, lưu chuỗi đọc được. Không dùng `CREATE TYPE … AS ENUM`: thêm giá trị thì được, nhưng **bỏ** một giá trị phải dựng lại kiểu; đổi CHECK chỉ là một câu `ALTER TABLE` | `03` §3.10.3 |
| **Nhật ký `action`** | `VARCHAR(50)` **không CHECK** — danh mục mở, thực thi bằng enum Java; thêm loại thao tác không cần migration | §5.12 |
| **Thời điểm** | `TIMESTAMPTZ` — PostgreSQL lưu mốc tuyệt đối (UTC). Kết nối đặt `timezone=UTC`; Hibernate `jdbc.time_zone=UTC`; giao diện đổi sang `Asia/Ho_Chi_Minh` khi hiển thị | NFR-53 |
| **Ngày nghiệp vụ** | `DATE` theo **giờ Việt Nam** — ngày hiệu lực, hạn hoá đơn, khoảng uỷ quyền là ngày trên giấy, không phải thời điểm | — |
| **Mật khẩu và mã bí mật** | Chỉ lưu băm: BCrypt cho mật khẩu, SHA-256 cho mã đặt lại. Khoá kết nối và khoá mô hình ngôn ngữ **mã hoá AES-256-GCM**, khoá giải mã ở biến môi trường | NFR-15, NFR-16 |
| **Bộ ký tự** | Mã hoá `UTF8`. Tìm tên tiếng Việt **không phân biệt dấu và hoa thường** bằng `unaccent(lower(…))` (`huong` khớp `Hương`) | `03` §3.3 |
| **JSON** | `JSONB` cho ba cột chỉ đọc trọn (§1.3) | — |
| **Cột sinh** | `GENERATED ALWAYS AS (…) STORED`. Bốn chỗ ép **"tối đa một dòng thoả điều kiện"** qua UNIQUE — `form_templates`, `ticket_transfer_requests`, `ticket_cancel_requests`, `knowledge_files`. PostgreSQL có chỉ mục một phần `WHERE …`, nhưng giữ cột sinh để ràng buộc có **tên, có cột** hiện ở §3 và giống nhau ở cả bốn chỗ. Một chỗ sinh `tsvector` cho tìm kiếm từ khoá (§1.4) | §1.4 |
| **Véc-tơ** | `VECTOR(768)` của `pgvector`, khoảng cách cô-sin. Số chiều nằm trong kiểu cột — đổi là một migration | `03` ADR-13 |

**Trường chuẩn — áp cho bảng nào:**

| Trường | Áp dụng | Không áp dụng, và vì sao |
|---|---|---|
| `created_at` | **Mọi bảng** — 42 bảng dùng đúng tên này | 3 bảng giữ tên cũ mang nghĩa nghiệp vụ: `user_roles.assigned_at`, `ticket_approval_logs.action_date`, `ticket_attachments.uploaded_at` |
| `updated_at` | **34 bảng có thao tác sửa**, tự ghi bằng trigger `set_updated_at` (`BEFORE UPDATE`) — PostgreSQL không có `ON UPDATE CURRENT_TIMESTAMP` | **11 bảng không bao giờ sửa**: hai bảng nhật ký, `ticket_approval_logs` *(chỉ ghi thêm — NFR-17)*, `permissions` *(chỉ migration đổi)*, ba bảng nối `role_permissions`, `user_roles`, `position_roles` *(chỉ thêm và xoá)*, `ticket_attachments` *(gỡ tệp là xoá dòng)*, `knowledge_chunks` *(đánh chỉ mục lại sinh đoạn mới)*, `knowledge_index_runs` *(ghi kết quả đúng một lần)*, `llm_usage_logs` *(chỉ ghi thêm)* |
| `created_by` | **Chỉ nơi người tạo là thông tin nghiệp vụ**: `form_templates.created_by`, `workflows.created_by`, `tickets.creator_user_id`, `knowledge_documents.uploaded_by`, `knowledge_files.uploaded_by`, `ticket_attachments.uploaded_by`, `tenant_backups.created_by_admin_id`, `tenant_schema_upgrades.triggered_by_admin_id` | Ở các bảng khác, *ai đã làm gì* đã nằm trong hai bảng nhật ký — thêm `created_by` khắp nơi là lưu trùng |
| **Xoá mềm** `deleted_at` | **Chỉ `users`** — người dùng bị tham chiếu từ đơn, nhật ký, cấu hình quy trình; xoá cứng là mất chứng cứ | Bảng khác dùng **trạng thái** (`ARCHIVED`, `INACTIVE`, `TERMINATED`) hoặc **xoá cứng có `RESTRICT`** bảo vệ. Thêm `deleted_at` khắp nơi buộc mọi truy vấn phải nhớ lọc — nguồn lỗi kinh điển |

## 3.2. Master DB — 10 bảng

### 3.2.1. `system_admins`

Tài khoản quản trị nền tảng (System Admin). Không đi qua RBAC của tenant. · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `username` | VARCHAR(50) |  | ✗ | — | UNIQUE | Tên đăng nhập trang quản trị nền tảng |
| `password_hash` | VARCHAR(255) |  | ✗ | — | — | Băm BCrypt độ mạnh 10 — **không bao giờ lưu mật khẩu thô** (NFR-16) |
| `full_name` | VARCHAR(100) |  | ✗ | — | — | Tên hiển thị, ghi vào nhật ký |
| `email` | VARCHAR(100) |  | ✗ | — | UNIQUE | Nhận cảnh báo và liên kết đặt lại mật khẩu |
| `status` | VARCHAR(20) |  | ✗ | 'ACTIVE' | CHECK IN ACTIVE · INACTIVE | BR-12: luôn còn ≥1 tài khoản ACTIVE — kiểm ở tầng nghiệp vụ |
| `reset_token_hash` | CHAR(64) |  | ✓ | — | — | SHA-256 của mã đặt lại mật khẩu. Thư chứa mã thô, CSDL chỉ giữ băm — lộ CSDL không lộ liên kết đặt lại (BR-17) |
| `reset_token_expiry` | TIMESTAMPTZ |  | ✓ | — | — | Hạn mã đặt lại, 30 phút (BR-17) |
| `failed_login_attempts` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Đếm sai liên tiếp (FR-18, BR-18) |
| `locked_until` | TIMESTAMPTZ |  | ✓ | — | — | Hết khoá tạm 15 phút |
| `last_login_at` | TIMESTAMPTZ |  | ✓ | — | — | Lần đăng nhập gần nhất |
| `must_change_password` | BOOLEAN |  | ✗ | FALSE | — | Buộc đổi mật khẩu ở lần đăng nhập kế sau khi được đặt lại (`02` SCR-25) |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.2.2. `service_packages`

Gói dịch vụ và 7 hạn mức có thực thi (FR-01, FR-74, BR-84). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `package_code` | VARCHAR(30) |  | ✗ | — | UNIQUE | Mã gói, không đổi theo thời gian |
| `package_name` | VARCHAR(100) |  | ✗ | — | — | Tên thương mại |
| `description` | VARCHAR(500) |  | ✓ | — | — | Mô tả quyền lợi |
| `max_users` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Số tài khoản tối đa. **NULL = không giới hạn** |
| `max_departments` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Số đơn vị tối đa. NULL = không giới hạn |
| `storage_limit_gb` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Dung lượng lưu trữ. NULL = không giới hạn |
| `max_form_templates` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Số mẫu đơn đã xuất bản. NULL = không giới hạn — gói *Doanh nghiệp* ở BR-84 |
| `max_tickets_per_month` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Số đơn gửi mỗi tháng. NULL = không giới hạn |
| `max_ai_calls_per_month` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Số lượt gọi trợ lý mỗi tháng. `0` = không bật trợ lý |
| `max_knowledge_chunks` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Trần số đoạn tri thức đã đánh chỉ mục (BR-90). NULL = không giới hạn; `0` khi gói không bật trợ lý |
| `features_json` | JSONB |  | ✗ | — | — | Bật/tắt mô-đun, ví dụ `{"ai":false,"report":true}` (FR-75). Đọc trọn một lần, không lọc bên trong (§1.3) |
| `cpu_limit_cores` | INTEGER |  | ✓ | — | — | Số nhân CPU theo cách ghi cũ, giữ cho tương thích; trần thật là cột dưới |
| `cpu_limit_millicores` | INTEGER |  | ✓ | — | CHECK NULL hoặc 250–64000 | **Trần CPU của cụm cơ sở dữ liệu riêng** của mỗi tenant dùng gói, millicore (1000 = 1 nhân). NULL = mặc định 250 (NFR-05) |
| `ram_limit_mb` | INTEGER |  | ✓ | — | — | **Trần RAM của cụm cơ sở dữ liệu riêng**, MB. NULL = mặc định 256 (NFR-05) |
| `price` | NUMERIC(15,2) |  | ✗ | — | CHECK ≥ 0 | Giá một chu kỳ, VND. Không dùng FLOAT/DOUBLE |
| `duration_months` | INTEGER |  | ✗ | — | CHECK > 0 | Độ dài một chu kỳ |
| `is_active` | BOOLEAN |  | ✗ | TRUE | — | Ngừng bán gói cũ mà vẫn giữ hợp đồng đang chạy |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.2.3. `tenants`

Doanh nghiệp thuê và thông số định tuyến tới CSDL riêng — **bảng được tra ở mọi yêu cầu**. · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `package_id` | BIGINT | FK → `service_packages` | ✗ | — | — | Gói đang dùng |
| `tenant_code` | VARCHAR(30) |  | ✗ | — | UNIQUE, CHECK `^[a-z0-9-]{3,30}$` | Khoá định tuyến. **Không sửa sau khi kích hoạt** (BR-01). CHECK giữ mã an toàn khi ghép vào tên namespace `tenant-<mã>`, tên cụm và tên tài khoản (`04` §8.1) |
| `tenant_name` | VARCHAR(200) |  | ✗ | — | — | Tên pháp lý |
| `tax_code` | VARCHAR(20) |  | ✓ | — | — | Mã số thuế |
| `admin_email` | VARCHAR(100) |  | ✗ | — | — | Nơi nhận MAIL-01, MAIL-08 |
| `phone` | VARCHAR(20) |  | ✓ | — | — | Liên hệ hỗ trợ |
| `address` | VARCHAR(500) |  | ✓ | — | — | Trụ sở |
| `db_host` | VARCHAR(100) |  | ✗ | — | UNIQUE | Địa chỉ ghi của cụm riêng `<mã>-rw.tenant-<mã>.svc.cluster.local` |
| `db_port` | INTEGER |  | ✗ | 5432 | CHECK 1–65535 | Cổng kết nối |
| `db_name` | VARCHAR(63) |  | ✗ | — | — | Tên cơ sở dữ liệu trong cụm riêng — `tenant`. 63 = độ dài tối đa của tên định danh PostgreSQL |
| `db_user` | VARCHAR(63) |  | ✗ | — | — | Vai trò `tenant_<mã>_app` — chủ cơ sở dữ liệu `tenant` của cụm riêng, không tồn tại ở cụm của tenant khác (`12` §6.2) |
| `db_password_encrypted` | VARCHAR(255) |  | ✗ | — | — | AES-256-GCM, khoá giải mã ở biến môi trường (NFR-15) |
| `schema_version` | VARCHAR(20) |  | ✓ | — | — | Phiên bản cấu trúc hiện tại (FR-08, NFR-35). NULL = chưa khởi tạo xong |
| `default_language` | VARCHAR(5) |  | ✗ | 'vi' | CHECK IN vi · en | Ngôn ngữ **thư nền tảng gửi doanh nghiệp** (MAIL-01, MAIL-08). Khác `tenant_settings.default_language` — xem §1 |
| `status` | VARCHAR(20) |  | ✗ | 'PENDING' | CHECK IN PENDING · PROVISIONING · PROVISION_FAILED · ACTIVE · SUSPENDED · EXPIRED · TERMINATED | Vòng đời 7 trạng thái — §5.1 |
| `provision_error` | VARCHAR(1000) |  | ✓ | — | — | Lỗi khởi tạo gần nhất |
| `effective_date` | DATE |  | ✗ | — | — | Ngày hợp đồng có hiệu lực (giờ Việt Nam) |
| `expire_date` | DATE |  | ✗ | — | — | Ngày hết hạn |
| `terminated_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc chấm dứt — gốc tính 90 ngày giữ dữ liệu (BR-07, NFR-39) |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_tenants_dates` `expire_date >= effective_date` — Hết hạn không trước hiệu lực

### 3.2.4. `tenant_subscriptions`

Hợp đồng theo kỳ (FR-04). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `tenant_id` | BIGINT | FK → `tenants` | ✗ | — | — | Doanh nghiệp |
| `package_id` | BIGINT | FK → `service_packages` | ✗ | — | — | Gói của kỳ này |
| `start_date` | DATE |  | ✗ | — | — | Ngày bắt đầu kỳ |
| `end_date` | DATE |  | ✗ | — | — | Ngày kết thúc kỳ |
| `price` | NUMERIC(15,2) |  | ✗ | — | CHECK ≥ 0 | **Giá chốt lúc ký** — cố ý lưu trùng, không đổi khi bảng giá đổi (§1.3) |
| `status` | VARCHAR(20) |  | ✗ | 'PENDING' | CHECK IN PENDING · ACTIVE · EXPIRED · CANCELLED | §5.2 |
| `note` | VARCHAR(500) |  | ✓ | — | — | Gia hạn, nâng cấp, hạ cấp |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_tenant_subscriptions_period` `end_date > start_date` — Kỳ có độ dài dương

### 3.2.5. `invoices`

Hoá đơn kỳ hợp đồng (FR-05). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `subscription_id` | BIGINT | FK → `tenant_subscriptions` | ✗ | — | — | Kỳ hợp đồng được thu |
| `tenant_id` | BIGINT | FK → `tenants` | ✗ | — | — | **Lưu trùng** từ kỳ hợp đồng để truy vấn theo doanh nghiệp không phải nối bảng (§1.3) |
| `invoice_no` | VARCHAR(30) |  | ✗ | — | UNIQUE | Số hoá đơn; cũng là `notifications.ref_code` bên Tenant DB (BR-88) |
| `amount` | NUMERIC(15,2) |  | ✗ | — | CHECK ≥ 0 | Số tiền phải thu |
| `issue_date` | DATE |  | ✗ | — | — | Ngày lập |
| `due_date` | DATE |  | ✗ | — | — | Hạn thanh toán |
| `status` | VARCHAR(20) |  | ✗ | 'PENDING' | CHECK IN PENDING · PROCESSING · PAID · FAILED · CANCELLED | §5.3 |
| `paid_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc thanh toán thành công |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_invoices_due` `due_date >= issue_date` — Hạn không trước ngày lập

### 3.2.6. `payment_transactions`

Giao dịch qua cổng thanh toán (FR-06). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `invoice_id` | BIGINT | FK → `invoices` | ✗ | — | — | Hoá đơn |
| `txn_ref` | VARCHAR(100) |  | ✗ | — | UNIQUE | Mã giao dịch hệ thống sinh. **UNIQUE là cơ chế chịu gọi lặp** của IPN (BR-10) |
| `gateway_txn_no` | VARCHAR(100) |  | ✓ | — | — | Mã do cổng trả về |
| `amount` | NUMERIC(15,2) |  | ✗ | — | CHECK ≥ 0 | Số tiền giao dịch |
| `bank_code` | VARCHAR(30) |  | ✓ | — | — | Ngân hàng |
| `response_code` | VARCHAR(10) |  | ✓ | — | — | Mã kết quả của cổng |
| `status` | VARCHAR(20) |  | ✗ | 'INITIATED' | CHECK IN INITIATED · SUCCESS · FAILED · SUSPICIOUS | §5.4 |
| `raw_response` | TEXT |  | ✓ | — | — | Nguyên văn phản hồi, phục vụ đối soát SCR-18 |
| `pay_date` | TIMESTAMPTZ |  | ✓ | — | — | Thời điểm thanh toán theo cổng |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.2.7. `tenant_usages`

Ảnh chụp mức sử dụng theo tháng (FR-07, `02` §5.7). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `tenant_id` | BIGINT | FK → `tenants` | ✗ | — | — | Doanh nghiệp |
| `period_month` | CHAR(7) |  | ✗ | — | CHECK `yyyy-MM` | Kỳ thống kê |
| `user_count` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Tài khoản đang hoạt động |
| `department_count` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Số đơn vị |
| `storage_used_mb` | BIGINT |  | ✗ | 0 | CHECK ≥ 0 | Dung lượng đã dùng |
| `form_template_count` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Mẫu đơn đã xuất bản |
| `ticket_count` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Đơn gửi trong kỳ |
| `ai_call_count` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Lượt gọi trợ lý trong kỳ — tăng **trước** khi gọi mô hình, hoàn lại nếu gọi lỗi |
| `knowledge_chunk_count` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Bản chụp số đoạn tri thức đang phục vụ — cập nhật khi kích hoạt hoặc xoá tài liệu (BR-90). Kiểm trần đọc thẳng Tenant DB; cột này cho SCR-21 |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_tenant_usages_tenant_period` `(tenant_id, period_month)` — Một dòng mỗi doanh nghiệp mỗi tháng; SCR-21 và FR-07 đọc theo cặp này

### 3.2.8. `system_audit_logs`

Nhật ký thao tác cấp nền tảng — **chỉ ghi thêm** (FR-10, BR-52, NFR-17). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `actor_admin_id` | BIGINT | FK → `system_admins` | ✓ | — | — | Người thực hiện; NULL = hệ thống tự làm (bộ định thời) |
| `tenant_id` | BIGINT | FK → `tenants` | ✓ | — | — | Doanh nghiệp bị tác động |
| `action` | VARCHAR(50) |  | ✗ | — | — | Danh mục mở, thực thi bằng enum Java — không CHECK. Giá trị ở §5.12 |
| `target_type` | VARCHAR(50) |  | ✓ | — | — | Loại đối tượng |
| `target_id` | VARCHAR(50) |  | ✓ | — | — | Định danh đối tượng, dạng chuỗi |
| `detail` | TEXT |  | ✓ | — | — | Nội dung thay đổi, trạng thái trước–sau (FR-10 kịch bản 1) |
| `ip_address` | VARCHAR(45) |  | ✓ | — | — | IPv4 hoặc IPv6 |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Thời điểm thao tác (UTC) |

### 3.2.9. `tenant_schema_upgrades`

Kết quả **từng tenant trong từng lần** nâng cấp cấu trúc (FR-08, BR-06, SCR-22). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `run_code` | CHAR(36) |  | ✗ | — | — | UUID gom các dòng của **một lần chạy hàng loạt** |
| `tenant_id` | BIGINT | FK → `tenants` | ✗ | — | — | Doanh nghiệp được nâng cấp |
| `from_version` | VARCHAR(20) |  | ✓ | — | — | Phiên bản trước khi chạy |
| `target_version` | VARCHAR(20) |  | ✗ | — | — | Phiên bản đích |
| `to_version` | VARCHAR(20) |  | ✓ | — | — | Phiên bản thực tế sau khi chạy. Lỗi → bằng `from_version` (BR-06: giữ nguyên bản cũ) |
| `status` | VARCHAR(20) |  | ✗ | 'RUNNING' | CHECK IN RUNNING · SUCCESS · FAILED | §5.8 |
| `failed_script` | VARCHAR(255) |  | ✓ | — | — | Tên tệp migration bị lỗi, vd `V11__add_sla.sql` |
| `error_message` | VARCHAR(2000) |  | ✓ | — | — | Thông điệp lỗi cụ thể hiển thị ở SCR-22 |
| `started_at` | TIMESTAMPTZ |  | ✗ | — | — | Bắt đầu |
| `finished_at` | TIMESTAMPTZ |  | ✓ | — | — | Kết thúc |
| `duration_ms` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Thời gian chạy — SCR-22 "V11 → V12 · 2,4 giây" |
| `triggered_by_admin_id` | BIGINT | FK → `system_admins` | ✓ | — | — | Người bấm chạy |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.2.10. `tenant_backups`

Bản ghi sao lưu theo tenant (FR-09, NFR-41, SCR-23). · **Module** MOD-03 · **CSDL** Master

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `tenant_id` | BIGINT | FK → `tenants` | ✗ | — | — | Doanh nghiệp |
| `backup_type` | VARCHAR(20) |  | ✗ | — | CHECK IN SCHEDULED · MANUAL · PRE_RESTORE | Hằng ngày · bấm tay ở SCR-23 · tự sao lưu ngay trước khi phục hồi |
| `status` | VARCHAR(20) |  | ✗ | 'RUNNING' | CHECK IN RUNNING · SUCCESS · FAILED · PURGED | `PURGED` = tệp đã bị dọn theo chính sách giữ 7 bản (NFR-41) → MSG-56 |
| `file_name` | VARCHAR(255) |  | ✓ | — | — | Tên tệp, vd `anphat_20260923T0200Z.sql.gz` |
| `file_path` | VARCHAR(500) |  | ✓ | — | — | Đường dẫn lưu trên máy ảo |
| `file_size_bytes` | BIGINT |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Kích thước — SCR-23 |
| `checksum_sha256` | CHAR(64) |  | ✓ | — | — | Kiểm toàn vẹn trước khi phục hồi |
| `schema_version` | VARCHAR(20) |  | ✓ | — | — | Phiên bản cấu trúc trong tệp — đối chiếu khi phục hồi |
| `offsite_uploaded_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc đẩy lên kho ngoài máy ảo (`04` §9.2) |
| `error_message` | VARCHAR(2000) |  | ✓ | — | — | Lỗi sao lưu |
| `started_at` | TIMESTAMPTZ |  | ✗ | — | — | Bắt đầu |
| `finished_at` | TIMESTAMPTZ |  | ✓ | — | — | Kết thúc |
| `purged_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc dọn tệp |
| `created_by_admin_id` | BIGINT | FK → `system_admins` | ✓ | — | — | Người bấm; NULL = bộ định thời hằng ngày |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_tenant_backups_success_file` `status <> 'SUCCESS' OR (file_path IS NOT NULL AND file_size_bytes IS NOT NULL AND checksum_sha256 IS NOT NULL)` — Bản SUCCESS phải đủ tệp, kích thước, băm

## 3.3. Tenant DB — 35 bảng

### 3.3.1. `org_levels`

Định nghĩa cấp tổ chức, tối đa 5 (FR-19). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `level_name` | VARCHAR(100) |  | ✗ | — | — | Khối, Phòng ban, Bộ phận, Nhóm, Tổ |
| `level_order` | SMALLINT |  | ✗ | — | UNIQUE, CHECK 1–5 | Thứ tự, nhỏ là cao. **CHECK 1–5 thực thi BR-20 ngay ở CSDL** |
| `description` | VARCHAR(500) |  | ✓ | — | — | Mô tả |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.2. `departments`

Cây đơn vị tự tham chiếu (FR-20). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `dept_code` | VARCHAR(30) |  | ✗ | — | UNIQUE | Mã đơn vị trong báo cáo |
| `dept_name` | VARCHAR(150) |  | ✗ | — | — | Tên trên sơ đồ |
| `description` | VARCHAR(500) |  | ✓ | — | — | Chức năng nhiệm vụ |
| `level_id` | BIGINT | FK → `org_levels` | ✗ | — | — | Cấp của đơn vị (BR-21 cấp liền sau cấp cha — kiểm ở tầng nghiệp vụ) |
| `parent_id` | BIGINT | FK → `departments` | ✓ | — | — | Đơn vị cha; NULL = gốc. Chống vòng lặp cây ở tầng nghiệp vụ (BR-19) |
| `manager_id` | BIGINT | FK → `users` | ✓ | — | — | Trưởng đơn vị — **cơ sở phân công theo cây tổ chức**, tách khỏi quyền hạn |
| `deputy_manager_id` | BIGINT | FK → `users` | ✓ | — | — | Cấp phó |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.3. `positions`

Chức danh có thứ bậc (FR-21). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `position_code` | VARCHAR(30) |  | ✗ | — | UNIQUE | Mã chức danh |
| `position_name` | VARCHAR(100) |  | ✗ | — | — | Tên chức danh |
| `rank_level` | INTEGER |  | ✗ | — | CHECK ≥ 1 | Thứ bậc, nhỏ là cao — cơ sở `RANK_THRESHOLD` |
| `department_id` | BIGINT | FK → `departments` | ✓ | — | — | Giới hạn trong một đơn vị; NULL = dùng chung |
| `description` | VARCHAR(500) |  | ✓ | — | — | Mô tả |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.4. `users`

Tài khoản kiêm hồ sơ nhân viên. **Không có cột vai trò**. · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `username` | VARCHAR(50) |  | ✗ | — | UNIQUE | Tên đăng nhập trong phạm vi tenant |
| `password_hash` | VARCHAR(255) |  | ✗ | — | — | BCrypt độ mạnh 10 (NFR-16, BR-15) |
| `full_name` | VARCHAR(100) |  | ✗ | — | — | Tên trên đơn, nhật ký, sơ đồ |
| `email` | VARCHAR(100) |  | ✗ | — | UNIQUE | Nhận thông báo và liên kết đặt lại |
| `phone` | VARCHAR(20) |  | ✓ | — | — | Liên hệ nội bộ |
| `gender` | VARCHAR(10) |  | ✓ | — | CHECK NULL hoặc IN MALE · FEMALE · OTHER | Tuỳ chọn (NFR-43: không bắt buộc) |
| `dob` | DATE |  | ✓ | — | — | Ngày sinh, tuỳ chọn |
| `avatar_url` | VARCHAR(500) |  | ✓ | — | — | Ảnh đại diện |
| `department_id` | BIGINT | FK → `departments` | ✓ | — | — | Đơn vị trực thuộc |
| `position_id` | BIGINT | FK → `positions` | ✓ | — | — | Chức danh |
| `status` | VARCHAR(20) |  | ✗ | 'ACTIVE' | CHECK IN ACTIVE · INACTIVE · LOCKED | §5.10 |
| `language` | VARCHAR(5) |  | ✗ | 'vi' | CHECK IN vi · en | Ngôn ngữ giao diện và thư (BR-69) |
| `must_change_password` | BOOLEAN |  | ✗ | TRUE | — | Ép đổi mật khẩu lần đầu (UC-B02 E6) |
| `reset_token_hash` | CHAR(64) |  | ✓ | — | — | SHA-256 của mã đặt lại — không lưu mã thô |
| `reset_token_expiry` | TIMESTAMPTZ |  | ✓ | — | — | Hạn 30 phút (BR-17) |
| `failed_login_attempts` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Đếm sai liên tiếp (BR-18) |
| `locked_until` | TIMESTAMPTZ |  | ✓ | — | — | Hết khoá tạm |
| `last_login_at` | TIMESTAMPTZ |  | ✓ | — | — | Lần đăng nhập gần nhất |
| `privacy_notice_ack_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc xác nhận đã đọc thông báo xử lý dữ liệu cá nhân ở lần đăng nhập đầu — **chỉ tiêu nghiệm thu của NFR-47** (`03` TD-39) |
| `deleted_at` | TIMESTAMPTZ |  | ✓ | — | — | Xoá mềm. NULL = còn dùng. Giữ tham chiếu từ đơn và nhật ký |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.5. `roles`

Vai trò do tenant tự tạo (FR-22). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `role_code` | VARCHAR(30) |  | ✗ | — | UNIQUE | Mã vai trò |
| `role_name` | VARCHAR(100) |  | ✗ | — | — | Tên do tenant đặt |
| `description` | VARCHAR(500) |  | ✓ | — | — | Mô tả |
| `is_system` | BOOLEAN |  | ✗ | FALSE | — | TRUE **chỉ** cho *Quản trị doanh nghiệp* — không sửa, không xoá, không gỡ quyền (BR-26) |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.6. `permissions`

Danh mục **38 quyền cố định**, nạp khi khởi tạo tenant (RB-11, BR-27). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `perm_code` | VARCHAR(50) |  | ✗ | — | UNIQUE | Mã quyền, khớp điểm kiểm tra trong mã nguồn |
| `perm_name` | VARCHAR(150) |  | ✗ | — | — | Tên hiển thị ở SCR-34 |
| `module` | VARCHAR(50) |  | ✗ | — | — | Nhóm hiển thị: Tổ chức, Nhân sự, Đơn từ… |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |

- Không có `updated_at`: tenant **không thêm, sửa, xoá** quyền; chỉ migration của nền tảng thay đổi bảng này.

### 3.3.7. `role_permissions`

Bảng nối vai trò – quyền (n–n). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `role_id` | BIGINT | FK → `roles` | ✗ | — | — | Vai trò |
| `permission_id` | BIGINT | FK → `permissions` | ✗ | — | — | Quyền |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |

- **UNIQUE** `uq_role_permissions_role_perm` `(role_id, permission_id)` — Không gán trùng; cũng là chỉ mục nạp tập quyền theo vai trò (ADR-19)

### 3.3.8. `user_roles`

Bảng nối người dùng – vai trò (n–n). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `user_id` | BIGINT | FK → `users` | ✗ | — | — | Người dùng |
| `role_id` | BIGINT | FK → `roles` | ✗ | — | — | Vai trò |
| `assigned_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc gán — đóng vai `created_at`, giữ tên cũ |

- **UNIQUE** `uq_user_roles_user_role` `(user_id, role_id)` — Không gán trùng; **đồng thời là chỉ mục nạp quyền mỗi yêu cầu** (ADR-19)

### 3.3.9. `position_roles`

Vai trò gán mặc định theo chức danh. · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `position_id` | BIGINT | FK → `positions` | ✗ | — | — | Chức danh |
| `role_id` | BIGINT | FK → `roles` | ✗ | — | — | Vai trò đi kèm |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |

- **UNIQUE** `uq_position_roles_pos_role` `(position_id, role_id)` — Không trùng

### 3.3.10. `tenant_settings`

Cấu hình do Tenant Admin tự quản — **đúng một dòng** (CH-15, FR-27, FR-70). · **Module** MOD-05 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `singleton_key` | SMALLINT |  | ✗ | 1 | UNIQUE, CHECK = 1 | **Khoá ép một dòng**: UNIQUE + CHECK = 1 làm cho dòng thứ hai không chèn được |
| `logo_url` | VARCHAR(500) |  | ✓ | — | — | Logo doanh nghiệp |
| `primary_color` | CHAR(7) |  | ✓ | — | CHECK `#RRGGBB` | Màu chủ đạo |
| `display_name` | VARCHAR(200) |  | ✓ | — | — | Tên hiển thị trên giao diện |
| `llm_api_key_encrypted` | VARCHAR(500) |  | ✓ | — | — | Khoá mô hình ngôn ngữ riêng, AES-256-GCM (NFR-15) |
| `default_language` | VARCHAR(5) |  | ✗ | 'vi' | CHECK IN vi · en | Ngôn ngữ mặc định cho **người dùng mới** của tenant — **cố định `vi` ở phiên bản này**: không màn hình, không điểm cuối nào ghi; mỗi người vẫn tự đổi `users.language` (FR-78) |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.11. `form_categories`

Lĩnh vực mẫu đơn (FR-29). · **Module** MOD-06 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `category_code` | VARCHAR(30) |  | ✗ | — | UNIQUE | Mã lĩnh vực |
| `category_name` | VARCHAR(100) |  | ✗ | — | — | Nhân sự, Tài chính, Hành chính… |
| `description` | VARCHAR(500) |  | ✓ | — | — | Mô tả — SCR-39 |
| `icon` | VARCHAR(50) |  | ✓ | — | — | Biểu tượng |
| `order_index` | INTEGER |  | ✗ | 0 | — | Thứ tự hiển thị |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.12. `workflows`

Định nghĩa quy trình — **không đánh phiên bản** (FR-36). · **Module** MOD-07 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `workflow_code` | VARCHAR(30) |  | ✗ | — | UNIQUE | Mã quy trình |
| `workflow_name` | VARCHAR(200) |  | ✗ | — | — | Tên |
| `description` | VARCHAR(500) |  | ✓ | — | — | Mô tả |
| `status` | VARCHAR(20) |  | ✗ | 'DRAFT' | CHECK IN DRAFT · PUBLISHED · ARCHIVED | §5.7 |
| `created_by` | BIGINT | FK → `users` | ✗ | — | — | Người thiết kế |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.13. `workflow_steps`

Bước **định nghĩa**, nối tiếp theo `step_order`; phân công hai chiều (FR-37, FR-39). · **Module** MOD-07 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `workflow_id` | BIGINT | FK → `workflows` | ✗ | — | — | Quy trình |
| `step_order` | INTEGER |  | ✗ | — | CHECK ≥ 1 | Thứ tự; các bước luôn nối tiếp. RB-08 (≤ 7) kiểm ở tầng nghiệp vụ — xem ghi chú |
| `step_code` | VARCHAR(30) |  | ✗ | — | — | Mã bước |
| `step_name` | VARCHAR(150) |  | ✗ | — | — | Tên trên dòng thời gian |
| `step_type` | VARCHAR(20) |  | ✗ | — | CHECK IN APPROVAL · TASK | Phê duyệt hoặc thực hiện |
| `approver_type` | VARCHAR(30) |  | ✗ | — | CHECK IN DEPARTMENT_MANAGER · RANK_THRESHOLD · SPECIFIC_USER · SPECIFIC_ROLE · DEPARTMENT_POOL | **Chiều 1** — cách xác định nhóm ứng viên, 5 giá trị |
| `approver_user_id` | BIGINT | FK → `users` | ✓ | — | — | Khi `SPECIFIC_USER` |
| `approver_role_id` | BIGINT | FK → `roles` | ✓ | — | — | Khi `SPECIFIC_ROLE` |
| `approver_rank_level` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 1 | Khi `RANK_THRESHOLD` |
| `handling_department_id` | BIGINT | FK → `departments` | ✓ | — | — | Khi `DEPARTMENT_POOL` |
| `assignment_rule_type` | VARCHAR(30) |  | ✓ | — | CHECK NULL hoặc IN MANUAL · ROUND_ROBIN · LOAD_BALANCING · QUEUE | **Chiều 2** — luật chọn, chỉ chạy khi nhóm > 1 người (BR-43). Bắt buộc khai trước khi xuất bản nếu có thể ra nhiều người (FR-39) |
| `last_assigned_user_id` | BIGINT | FK → `users` | ✓ | — | — | Con trỏ xoay vòng của *chia đều* — **khoá dòng `SELECT … FOR UPDATE`** khi cập nhật (BR-45) |
| `fallback_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người nhận khi nhóm rỗng (UC-F02 E4) |
| `sla_hours` | INTEGER |  | ✓ | — | CHECK NULL hoặc > 0 | Thời hạn xử lý |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_workflow_steps_wf_code` `(workflow_id, step_code)` — Mã bước không trùng trong quy trình
- **UNIQUE** `uq_workflow_steps_wf_order` `(workflow_id, step_order)` — Thứ tự không trùng; cũng là chỉ mục đọc bước theo thứ tự (`02` §5.1)
- **Không có `is_final_step`** — bước cuối của mỗi đơn thay đổi theo dữ liệu (BR-87).
- **RB-08 (≤ 7 bước) không đặt CHECK** vì sắp xếp lại bước cần đổi `step_order` qua giá trị tạm; một CHECK `BETWEEN 1 AND 7` sẽ chặn chính thao tác đó. Tầng nghiệp vụ chặn ở `FR-37` và `FR-42`.

### 3.3.14. `workflow_step_conditions`

Điều kiện áp dụng bước, **có cấu trúc** — không chuỗi biểu thức tự do (FR-38). · **Module** MOD-07 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `step_id` | BIGINT | FK → `workflow_steps` | ✗ | — | — | Bước được áp điều kiện |
| `field_key` | VARCHAR(50) |  | ✗ | — | — | Mã trường của mẫu đơn — chuỗi, không khoá ngoại (quy trình dùng chung cho nhiều phiên bản mẫu đơn) |
| `operator` | VARCHAR(20) |  | ✗ | — | CHECK IN EQ · NE · GT · GTE · LT · LTE · CONTAINS · IN | Toán tử |
| `value` | VARCHAR(255) |  | ✗ | — | — | Giá trị so sánh |
| `logic_operator` | VARCHAR(5) |  | ✓ | — | CHECK NULL hoặc IN AND · OR | Nối với điều kiện kế tiếp |
| `order_index` | INTEGER |  | ✗ | — | — | Thứ tự đánh giá |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_workflow_step_conditions_step_order` `(step_id, order_index)` — Thứ tự đánh giá xác định; cũng là chỉ mục đọc điều kiện của bước

### 3.3.15. `form_templates`

Mẫu đơn — **mỗi phiên bản là một bản ghi** (FR-30, FR-34, FR-35). · **Module** MOD-06 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `form_code` | VARCHAR(30) |  | ✗ | — | — | Mã mẫu đơn, giữ nguyên qua các phiên bản; tiền tố mã đơn |
| `form_name` | VARCHAR(200) |  | ✗ | — | — | Tên hiển thị |
| `description` | VARCHAR(500) |  | ✓ | — | — | Hướng dẫn |
| `category_id` | BIGINT | FK → `form_categories` | ✓ | — | — | Lĩnh vực |
| `form_type` | VARCHAR(20) |  | ✗ | — | CHECK IN APPROVAL · SERVICE | Chỉ để **gợi ý** tổ hợp phân công |
| `version` | INTEGER |  | ✗ | 1 | CHECK ≥ 1 | Số phiên bản |
| `workflow_id` | BIGINT | FK → `workflows` | ✓ | — | — | Quy trình áp dụng (FR-40) |
| `status` | VARCHAR(20) |  | ✗ | 'DRAFT' | CHECK IN DRAFT · PUBLISHED · ARCHIVED | §5.7 |
| `archived_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc chuyển lưu trữ |
| `archive_reason` | VARCHAR(20) |  | ✓ | — | CHECK NULL hoặc IN WITHDRAWN · SUPERSEDED | `WITHDRAWN` thu hồi chủ động · `SUPERSEDED` bị phiên bản mới thay — phân biệt ở SCR-40, SCR-44 |
| `published_form_code` | VARCHAR(30) |  | ✓ | — | Cột sinh STORED | Cột sinh: bằng `form_code` khi đang xuất bản, NULL khi khác. Đặt UNIQUE → **mỗi mã mẫu đơn có tối đa một phiên bản đang xuất bản** (BR-31) ngay ở CSDL |
| `created_by` | BIGINT | FK → `users` | ✗ | — | — | Người thiết kế |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo **phiên bản** |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_form_templates_code_version` `(form_code, version)` — Một số phiên bản mỗi mã; SCR-44 lịch sử phiên bản
- **UNIQUE** `uq_form_templates_published` `(published_form_code)` — BR-31 — tối đa một phiên bản `PUBLISHED` mỗi mã
- **CHECK** `ck_form_templates_archived` `(status = 'ARCHIVED') = (archived_at IS NOT NULL AND archive_reason IS NOT NULL)` — Lưu trữ ⇔ có mốc và lý do
- **Không có cột `form_version` ở `tickets`** — `tickets.form_id` trỏ thẳng bản ghi phiên bản.

### 3.3.16. `form_fields`

Trường của một phiên bản mẫu đơn (FR-31). · **Module** MOD-06 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `form_id` | BIGINT | FK → `form_templates` | ✗ | — | — | Phiên bản mẫu đơn |
| `field_key` | VARCHAR(50) |  | ✗ | — | CHECK `^[a-z][a-z0-9_]{0,49}$` | Mã trường — điều kiện quy trình tham chiếu tới nó; mảng `error.fields[].key` (`04` §6.3) |
| `field_label` | VARCHAR(200) |  | ✗ | — | — | Nhãn |
| `field_type` | VARCHAR(20) |  | ✗ | — | CHECK IN TEXT · TEXTAREA · NUMBER · DATE · SELECT · CHECKBOX · FILE | 7 kiểu (NFR-51) |
| `order_index` | INTEGER |  | ✗ | — | — | Thứ tự trên biểu mẫu |
| `options` | VARCHAR(1000) |  | ✓ | — | — | Lựa chọn cho SELECT, CHECKBOX |
| `default_value` | VARCHAR(255) |  | ✓ | — | — | Giá trị điền sẵn |
| `placeholder` | VARCHAR(255) |  | ✓ | — | — | Gợi ý |
| `help_text` | VARCHAR(500) |  | ✓ | — | — | Chú thích |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_form_fields_form_key` `(form_id, field_key)` — Mã trường duy nhất trong phiên bản; cũng là chỉ mục dựng biểu mẫu

### 3.3.17. `validation_rules`

Ràng buộc của trường — **1–1** với `form_fields` (FR-32). · **Module** MOD-06 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `field_id` | BIGINT | FK → `form_fields` | ✗ | — | UNIQUE | Trường — UNIQUE tạo quan hệ 1–1 |
| `is_required` | BOOLEAN |  | ✗ | FALSE | — | Bắt buộc |
| `min_length` | INTEGER |  | ✓ | — | — | Độ dài tối thiểu |
| `max_length` | INTEGER |  | ✓ | — | — | Độ dài tối đa |
| `min_value` | NUMERIC(15,2) |  | ✓ | — | — | Giá trị hoặc mốc ngày nhỏ nhất |
| `max_value` | NUMERIC(15,2) |  | ✓ | — | — | Giá trị hoặc mốc ngày lớn nhất |
| `custom_pattern` | VARCHAR(255) |  | ✓ | — | — | Biểu thức định dạng — chạy có thời hạn chống ReDoS (`04` §8.1) |
| `allowed_extensions` | VARCHAR(255) |  | ✓ | — | — | Đuôi tệp cho phép |
| `max_size_mb` | INTEGER |  | ✓ | — | CHECK NULL hoặc > 0 | Dung lượng tối đa mỗi tệp |
| `error_message` | VARCHAR(255) |  | ✓ | — | — | Thông báo lỗi tuỳ biến theo tenant |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_validation_rules_len` `min_length IS NULL OR max_length IS NULL OR min_length <= max_length` — min ≤ max
- **CHECK** `ck_validation_rules_val` `min_value IS NULL OR max_value IS NULL OR min_value <= max_value` — min ≤ max

### 3.3.18. `tickets`

Đơn từ (FR-43 → FR-58). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_code` | VARCHAR(50) |  | ✓ | — | UNIQUE | `<FORM_CODE>-<yyyyMM>-<4 số>` sinh khi gửi; NULL khi nháp. Độ dài 50 vì `form_code` tối đa 30 ký tự cộng 12 ký tự hậu tố = 42 |
| `form_id` | BIGINT | FK → `form_templates` | ✗ | — | — | **Bản ghi phiên bản** mẫu đơn tại lúc nộp |
| `workflow_id` | BIGINT | FK → `workflows` | ✓ | — | — | Quy trình lúc gửi — lưu trùng có chủ đích (§1) |
| `current_step_id` | BIGINT | FK → `ticket_steps` | ✓ | — | — | Bước **thể hiện** đang xử lý — trỏ `ticket_steps`, không trỏ `workflow_steps` |
| `creator_user_id` | BIGINT | FK → `users` | ✗ | — | — | Người gửi |
| `status` | VARCHAR(30) |  | ✗ | 'DRAFT' | CHECK IN DRAFT · PENDING · REVISION_REQUESTED · APPROVED · REJECTED · CANCELLED · RECALLED | 7 giá trị, **có `RECALLED`** theo CH-17 |
| `priority` | VARCHAR(20) |  | ✗ | 'NORMAL' | CHECK IN LOW · NORMAL · HIGH · URGENT | Mức ưu tiên |
| `submission_round` | INTEGER |  | ✗ | 1 | CHECK ≥ 1 | Vòng nộp, tăng sau mỗi lần gửi lại |
| `revision_count` | SMALLINT |  | ✗ | 0 | CHECK 0–3 | Số lần bị yêu cầu hiệu chỉnh. **CHECK 0–3 thực thi RB-09**; lần thứ 4 chuyển thẳng `REJECTED` (BR-62) |
| `due_date` | TIMESTAMPTZ |  | ✓ | — | — | Hạn của bước hiện tại — lưu trùng để sắp xếp SCR-53 (§1) |
| `version` | INTEGER |  | ✗ | 0 | — | **Khoá lạc quan** — người trước thắng, người sau nhận 409 (UC-F06 E3) |
| `submitted_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc gửi — gốc tính thời gian xử lý (FR-64) |
| `completed_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc kết thúc |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc bắt đầu soạn |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_tickets_code_when_sent` `status IN ('DRAFT', 'RECALLED') OR ticket_code IS NOT NULL` — Đã gửi thì phải có mã đơn
- **CHECK** `ck_tickets_submitted` `status = 'DRAFT' OR submitted_at IS NOT NULL` — Khác nháp thì đã có mốc gửi

### 3.3.19. `ticket_steps`

Bước **thể hiện** của từng đơn — sinh sẵn khi gửi (FR-45). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_id` | BIGINT | FK → `tickets` | ✗ | — | — | Đơn |
| `step_no` | INTEGER |  | ✗ | — | CHECK ≥ 1 | Số thứ tự trong đơn này |
| `workflow_step_id` | BIGINT | FK → `workflow_steps` | ✓ | — | — | Bước định nghĩa; NULL khi do chuyển tiếp thủ công tạo ra |
| `step_name` | VARCHAR(150) |  | ✗ | — | — | **Bản sao** tên bước — giữ nguyên dù định nghĩa đổi (§1) |
| `step_type` | VARCHAR(20) |  | ✗ | — | CHECK IN APPROVAL · TASK | Bản sao loại bước |
| `assignee_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người được giao; NULL khi hàng đợi chung hoặc giao tay chưa chỉ định |
| `delegated_from_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người được thay mặt khi có uỷ quyền (BR-57) |
| `assigned_by_rule` | VARCHAR(30) |  | ✓ | — | CHECK NULL hoặc IN MANUAL · ROUND_ROBIN · LOAD_BALANCING · QUEUE | Luật đã dùng — giải trình phân công |
| `created_from` | VARCHAR(20) |  | ✗ | 'RULE' | CHECK IN RULE · MANUAL_FORWARD · DELEGATION | Nguồn sinh bước |
| `created_by_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người tạo bước khi chuyển tiếp thủ công |
| `status` | VARCHAR(20) |  | ✗ | 'WAITING' | CHECK IN WAITING · IN_PROGRESS · DONE · FORWARDED · SKIPPED | §5.6 |
| `due_date` | TIMESTAMPTZ |  | ✓ | — | — | Hạn của bước |
| `started_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc được giao — **cũng là nguồn "lần giao gần nhất"** cho luật cân tải (§1.1) |
| `completed_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc hoàn tất |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_ticket_steps_ticket_no` `(ticket_id, step_no)` — Dựng dòng thời gian SCR-54

### 3.3.20. `ticket_field_values`

Giá trị người dùng điền (dạng EAV có kiểm soát). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_id` | BIGINT | FK → `tickets` | ✗ | — | — | Đơn |
| `field_id` | BIGINT | FK → `form_fields` | ✗ | — | — | Trường của đúng phiên bản mẫu đơn |
| `field_value` | TEXT |  | ✓ | — | — | Lưu chuỗi, ép kiểu khi xử lý theo `field_type` |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_ticket_field_values_ticket_field` `(ticket_id, field_id)` — Một giá trị mỗi trường; cũng là chỉ mục hiển thị nội dung đơn

### 3.3.21. `ticket_approval_logs`

Nhật ký phê duyệt — **chỉ ghi thêm, giữ vĩnh viễn** (FR-49, NFR-17, NFR-38). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_id` | BIGINT | FK → `tickets` | ✗ | — | — | Đơn |
| `ticket_step_id` | BIGINT | FK → `ticket_steps` | ✓ | — | — | Bước diễn ra thao tác |
| `submission_round` | INTEGER |  | ✗ | — | CHECK ≥ 1 | Vòng nộp — nhóm nhật ký khi có hiệu chỉnh |
| `actor_user_id` | BIGINT | FK → `users` | ✗ | — | — | Người thực hiện |
| `on_behalf_of_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người được thay mặt (BR-57) |
| `action` | VARCHAR(30) |  | ✗ | — | CHECK IN SUBMIT · RESUBMIT · APPROVE · REJECT · REQUEST_REVISION · FORWARD · REASSIGN · RECALL · CANCEL · AUTO_ASSIGN · CLAIM · TRANSFER_REQUEST · CANCEL_REQUEST · REQUEST_DECLINED · RELEASE | 15 giá trị — gồm `CLAIM`, `TRANSFER_REQUEST`, `CANCEL_REQUEST`, `REQUEST_DECLINED` và `RELEASE` *(trả việc về hàng đợi, SCR-58)* |
| `comment` | TEXT |  | ✓ | — | — | Ý kiến hoặc lý do; bắt buộc với REJECT, REQUEST_REVISION, FORWARD (BR-55, BR-61). Với `CLAIM` ghi danh sách ứng viên lúc nhận (CH-19) |
| `action_date` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Thời điểm — đóng vai `created_at`, giữ tên cũ |

### 3.3.22. `ticket_attachments`

Tệp đính kèm — tải xuống **qua API có kiểm quyền** (FR-57, ADR-16). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_id` | BIGINT | FK → `tickets` | ✗ | — | — | Đơn |
| `field_id` | BIGINT | FK → `form_fields` | ✓ | — | — | Trường kiểu tệp |
| `file_name` | VARCHAR(255) |  | ✗ | — | — | Tên gốc |
| `file_path` | VARCHAR(500) |  | ✗ | — | — | Đường dẫn thật, sinh lại tên để chặn đi ngang thư mục |
| `file_type` | VARCHAR(100) |  | ✗ | — | — | Kiểu nội dung dò bằng Tika. Độ dài 100 vì kiểu nội dung của `.docx` dài 71 ký tự |
| `file_size` | BIGINT |  | ✗ | — | CHECK ≥ 0 | Byte, tính vào hạn mức lưu trữ |
| `uploaded_by` | BIGINT | FK → `users` | ✗ | — | — | Người tải lên |
| `uploaded_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tải lên — đóng vai `created_at` |

### 3.3.23. `approval_delegations`

Uỷ quyền phê duyệt theo khoảng ngày (FR-56). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `from_user_id` | BIGINT | FK → `users` | ✗ | — | — | Người uỷ quyền |
| `to_user_id` | BIGINT | FK → `users` | ✗ | — | — | Người được uỷ quyền |
| `from_date` | DATE |  | ✗ | — | — | Ngày bắt đầu |
| `to_date` | DATE |  | ✗ | — | — | Ngày kết thúc |
| `reason` | VARCHAR(500) |  | ✓ | — | — | Lý do vắng mặt |
| `is_active` | BOOLEAN |  | ✗ | TRUE | — | Huỷ sớm |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **CHECK** `ck_approval_delegations_dates` `to_date >= from_date` — Khoảng ngày hợp lệ
- **CHECK** `ck_approval_delegations_not_self` `from_user_id <> to_user_id` — Không tự uỷ quyền cho mình
- Chồng lấn thời gian và vòng uỷ quyền kiểm ở tầng nghiệp vụ — CSDL không diễn đạt được ràng buộc giữa nhiều dòng.

### 3.3.24. `code_sequences`

Bộ đếm sinh mã đơn — **khoá bi quan** (FR-44, BR-49, `02` §5.6). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `seq_key` | VARCHAR(50) |  | ✗ | — | UNIQUE | `<FORM_CODE>-<yyyyMM>` |
| `last_number` | INTEGER |  | ✗ | 0 | CHECK 0–9999 | Số đã cấp gần nhất. Trần 9999 = 4 chữ số của BR-49 — vượt thì báo lỗi thay vì sinh mã sai định dạng |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- Đọc bằng `SELECT … FOR UPDATE` theo `seq_key` — chỉ mục UNIQUE làm khoá chỉ rơi vào đúng một dòng.

### 3.3.25. `ticket_transfer_requests`

Đề nghị chuyển việc — trưởng đơn vị quyết (FR-55, UC-F10). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_step_id` | BIGINT | FK → `ticket_steps` | ✗ | — | — | Bước đang giữ việc |
| `requester_user_id` | BIGINT | FK → `users` | ✗ | — | — | Người đề nghị = người được giao bước |
| `proposed_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người đề xuất nhận; NULL = để trưởng đơn vị chọn (SCR-54-M8) |
| `reason` | VARCHAR(2000) |  | ✗ | — | CHECK 5–2000 ký tự | Lý do đề nghị |
| `status` | VARCHAR(20) |  | ✗ | 'PENDING' | CHECK IN PENDING · APPROVED · REJECTED · CANCELLED | §5.9. `CANCELLED` = bước đã xong trước khi được quyết |
| `decided_by_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người quyết định |
| `assigned_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người nhận **thực tế** khi chấp thuận — có thể khác người đề xuất (SCR-56-M1) |
| `decision_note` | VARCHAR(2000) |  | ✓ | — | — | Ghi chú chấp thuận hoặc **lý do từ chối** (bắt buộc khi từ chối) |
| `decided_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc quyết định |
| `pending_step_id` | BIGINT |  | ✓ | — | Cột sinh STORED | Cột sinh để ép **một đề nghị đang chờ mỗi bước** |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc gửi đề nghị |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_ticket_transfer_requests_pending` `(pending_step_id)` — Không cho hai đề nghị chờ cùng một bước
- **CHECK** `ck_ticket_transfer_requests_decided` `(status IN ('PENDING', 'CANCELLED')) OR (decided_at IS NOT NULL)` — Đã quyết thì có mốc
- **CHECK** `ck_ticket_transfer_requests_reject_note` `status <> 'REJECTED' OR decision_note IS NOT NULL` — Từ chối phải có lý do (SCR-56-M2)

### 3.3.26. `ticket_cancel_requests`

Đề nghị huỷ đơn đang xử lý — người giữ đơn quyết (FR-58, BR-54, CH-05). · **Module** MOD-08 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `ticket_id` | BIGINT | FK → `tickets` | ✗ | — | — | Đơn |
| `requester_user_id` | BIGINT | FK → `users` | ✗ | — | — | Người gửi đơn |
| `reason` | VARCHAR(2000) |  | ✗ | — | CHECK 5–2000 ký tự | Lý do đề nghị huỷ |
| `status` | VARCHAR(20) |  | ✗ | 'PENDING' | CHECK IN PENDING · APPROVED · REJECTED · CANCELLED | §5.9. `CANCELLED` = đơn đã kết thúc trước khi được quyết |
| `decided_by_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người quyết = người đang giữ đơn |
| `decision_note` | VARCHAR(2000) |  | ✓ | — | — | Ghi chú hoặc lý do từ chối |
| `decided_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc quyết định |
| `pending_ticket_id` | BIGINT |  | ✓ | — | Cột sinh STORED | Cột sinh ép **một đề nghị huỷ đang chờ mỗi đơn** → MSG-102 |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc gửi đề nghị |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_ticket_cancel_requests_pending` `(pending_ticket_id)` — MSG-102 — đã có một đề nghị huỷ đang chờ
- **CHECK** `ck_ticket_cancel_requests_decided` `(status IN ('PENDING', 'CANCELLED')) OR (decided_at IS NOT NULL)` — Đã quyết thì có mốc
- **CHECK** `ck_ticket_cancel_requests_reject_note` `status <> 'REJECTED' OR decision_note IS NOT NULL` — Từ chối phải có lý do
- **Không thêm trạng thái đơn *chờ huỷ*.** SCR-54-M7 ghi *"Trong lúc chờ, đơn vẫn chạy bình thường"* — trạng thái đơn vẫn là `PENDING`; "đang có đề nghị huỷ" suy ra từ dòng `PENDING` ở bảng này (§1).

### 3.3.27. `notifications`

Thông báo trong ứng dụng; cờ gửi lại thư (FR-59, FR-60). · **Module** MOD-09 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `user_id` | BIGINT | FK → `users` | ✗ | — | — | Người nhận |
| `type` | VARCHAR(50) |  | ✗ | — | CHECK IN TICKET_ASSIGNED · TICKET_APPROVED · TICKET_REJECTED · TICKET_REVISION · TICKET_OVERDUE · DELEGATION_RECEIVED · ACCOUNT_CREATED · INVOICE_CREATED · TRANSFER_REQUESTED · CANCEL_REQUESTED · REQUEST_DECIDED · CONFIG_WARNING · TICKET_CANCELLED | 13 giá trị, ánh xạ 1–1 `NOTI-01` → `NOTI-13` (`02` §16.3) |
| `ref_code` | VARCHAR(50) |  | ✓ | — | — | Mã đối tượng **ngoài vùng dữ liệu tenant** (số hoá đơn) — chuỗi, không khoá ngoại (BR-88) |
| `title` | VARCHAR(200) |  | ✗ | — | — | Tiêu đề |
| `content` | VARCHAR(1000) |  | ✗ | — | — | Nội dung |
| `link` | VARCHAR(500) |  | ✓ | — | — | Đường dẫn tới đối tượng |
| `is_read` | BOOLEAN |  | ✗ | FALSE | — | Đã đọc |
| `email_sent` | BOOLEAN |  | ✗ | FALSE | — | Đã gửi thư. `FALSE` sau lần lỗi → **tác vụ nền gửi lại** quét trong 24 giờ, thử tối đa 3 lần (BR-70, `04` §8.1). Không màn hình nào sửa cột này |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_notifications_type_ref` `(type, ref_code)` — **Chống sinh trùng khi tenant tự kéo** (`02` §5.8 "không sinh trùng"): mỗi hoá đơn một thông báo. `ref_code` NULL ở mọi loại khác nên không bị ràng

### 3.3.28. `tenant_audit_logs`

Nhật ký hoạt động trong tenant — **chỉ ghi thêm** (FR-77, NFR-17). · **Module** MOD-02 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `actor_user_id` | BIGINT | FK → `users` | ✓ | — | — | Người thực hiện; NULL = hệ thống |
| `action` | VARCHAR(50) |  | ✗ | — | — | Danh mục mở, thực thi bằng enum Java — không CHECK. Giá trị ở §5.12 |
| `target_type` | VARCHAR(50) |  | ✓ | — | — | Loại đối tượng |
| `target_id` | VARCHAR(50) |  | ✓ | — | — | Định danh đối tượng |
| `detail` | TEXT |  | ✓ | — | — | Nội dung thay đổi |
| `ip_address` | VARCHAR(45) |  | ✓ | — | — | Địa chỉ truy cập |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Thời điểm |

### 3.3.29. `knowledge_documents`

Tài liệu tri thức — tên, phạm vi đọc và **tệp đang phục vụ** (FR-68, FR-69). Từng tệp và tiến trình xử lý ở `knowledge_files`. · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `doc_name` | VARCHAR(255) |  | ✗ | — | — | Tên, hiện khi trích dẫn nguồn (BR-79) |
| `description` | VARCHAR(1000) |  | ✓ | — | — | Phạm vi nội dung |
| `scope_type` | VARCHAR(20) |  | ✗ | 'ALL' | CHECK IN ALL · DEPARTMENT · ROLE | Phạm vi được đọc — lọc **ngay trong câu truy vấn véc-tơ** (BR-92) |
| `scope_dept_id` | BIGINT | FK → `departments` | ✓ | — | — | Khi `DEPARTMENT` — gồm cả các đơn vị con |
| `scope_role_id` | BIGINT | FK → `roles` | ✓ | — | — | Khi `ROLE` |
| `status` | VARCHAR(20) |  | ✗ | 'UPLOADED' | CHECK IN UPLOADED · PROCESSING · INDEXED · FAILED | §5.11 — `INDEXED` khi đã có tệp đang phục vụ; trạng thái của tệp đang thay nằm ở `knowledge_files` |
| `active_file_id` | BIGINT | FK → `knowledge_files` | ✓ | — | — | Tệp đang phục vụ câu trả lời; NULL khi chưa tệp nào dùng được. Đổi **trong một giao dịch** khi tệp mới kích hoạt (BR-98) |
| `chunk_count` | INTEGER |  | ✓ | — | — | Số đoạn của tệp đang phục vụ — lưu trùng có chủ đích để kiểm trần số đoạn và hiện SCR-61 không phải đếm (§1.3) |
| `indexed_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc tệp đang phục vụ bắt đầu dùng được |
| `uploaded_by` | BIGINT | FK → `users` | ✗ | — | — | Người nạp |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- Quy tắc `scope_type = DEPARTMENT` ⇔ `scope_dept_id` có giá trị **cố ý không đặt CHECK**: khi đơn vị bị xoá, `SET NULL` sẽ vi phạm CHECK đó và chặn luôn việc xoá đơn vị. Tầng nghiệp vụ kiểm lúc ghi; khi `SET NULL` xảy ra thì tài liệu **đóng lại** (không phạm vi nào khớp), không mở ra.
- Không còn cột `vector_collection`: véc-tơ nằm trong chính Tenant DB (`03` ADR-13), không có kho theo tenant để ghi tên.

### 3.3.30. `chat_sessions`

Phiên hỏi đáp (FR-71). · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `user_id` | BIGINT | FK → `users` | ✗ | — | — | Chủ phiên |
| `title` | VARCHAR(255) |  | ✓ | — | — | Sinh từ câu hỏi đầu |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.31. `chat_messages`

Tin nhắn trong phiên (FR-71, FR-72, FR-73). · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `session_id` | BIGINT | FK → `chat_sessions` | ✗ | — | — | Phiên |
| `sender_type` | VARCHAR(20) |  | ✗ | — | CHECK IN USER · ASSISTANT | Người hỏi hay trợ lý |
| `content` | TEXT |  | ✗ | — | — | Nội dung |
| `sources` | JSONB |  | ✓ | — | — | Mảng **bản chụp nguồn** lúc trả lời: `index`, `documentId`, `docName`, `fileType`, `fileGeneration`, `chunkSeq`, `position`, `page`, `excerpt` ≤ 1.500 ký tự, `highlight`, `score`. Bắt buộc khi trả lời từ tài liệu (BR-79, BR-94); không đổi khi tài liệu được thay sau đó |
| `answer_kind` | VARCHAR(20) |  | ✓ | — | CHECK NULL hoặc IN SOURCED · TICKET_LOOKUP · REFUSED · GREETING | Loại câu trả lời — quyết cách hiện ở SCR-64; NULL với câu hỏi |
| `message_code` | VARCHAR(10) |  | ✓ | — | CHECK NULL hoặc IN MSG-123 · MSG-124 | Câu báo cố định thay nội dung — lời từ chối thống nhất (BR-93), lời chào — để hiện đúng ngôn ngữ giao diện |
| `reply_to_message_id` | BIGINT | FK → `chat_messages` | ✓ | — | — | Câu hỏi mà câu trả lời này đáp; NULL với câu hỏi. Câu trả lời về muộn vẫn hiện đúng dưới câu hỏi của nó |
| `function_called` | VARCHAR(50) |  | ✓ | — | CHECK NULL hoặc IN MY_TICKETS · TICKET_DETAIL · MY_PENDING_STEPS · DEPARTMENT_TICKETS | Hàm tra cứu đã gọi (FR-72) |
| `ticket_refs` | JSONB |  | ✓ | — | — | Mã đơn nhắc tới trong câu trả lời tra cứu đơn kèm khoá đơn `[{ticketCode, ticketId}]` — để mã đơn bấm được |
| `rating` | VARCHAR(20) |  | ✓ | — | CHECK NULL hoặc IN HELPFUL · NOT_HELPFUL | Đánh giá (FR-73). Độ dài 20 vì `NOT_HELPFUL` dài 11 ký tự |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

### 3.3.32. `knowledge_files`

Một tệp của tài liệu tri thức, **kiêm hàng đợi đánh chỉ mục** — mỗi lần tải lên hoặc thay tệp một dòng (FR-68, FR-83, FR-86, `rag-decisions.md` RAD-07). · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `document_id` | BIGINT | FK → `knowledge_documents` | ✗ | — | — | Tài liệu |
| `generation` | INTEGER |  | ✗ | — | CHECK ≥ 1 | Thế hệ tệp của tài liệu, tăng mỗi lần thay tệp. Nguồn trích dẫn ghi thế hệ này — trích dẫn cũ không mở được bản gốc của thế hệ khác |
| `file_name` | VARCHAR(255) |  | ✗ | — | — | Tên tệp gốc |
| `file_url` | VARCHAR(500) |  | ✗ | — | — | Đường dẫn thật trên ổ đĩa bền, tên sinh lại để chặn đi ngang thư mục |
| `file_type` | VARCHAR(20) |  | ✗ | — | CHECK IN PDF · DOCX · TXT · XLSX | Dò theo nội dung tệp, không theo đuôi (BR-89) |
| `file_size` | BIGINT |  | ✗ | — | CHECK ≥ 0 | Byte, tính vào hạn mức lưu trữ |
| `page_count` | INTEGER |  | ✓ | — | CHECK NULL hoặc 1–300 | Số trang — chỉ với PDF (BR-89: ≤ 300) |
| `content_hash` | CHAR(64) |  | ✓ | — | — | SHA-256 của nội dung — trùng tệp đang phục vụ thì bỏ bước nhúng (lũy đẳng) |
| `status` | VARCHAR(20) |  | ✗ | 'UPLOADED' | CHECK IN UPLOADED · PROCESSING · INDEXED · FAILED | §5.11 — `UPLOADED` là **đang chờ trong hàng đợi** |
| `current_stage` | VARCHAR(20) |  | ✓ | — | CHECK NULL hoặc IN EXTRACT · CHUNK · EMBED · INDEX · ACTIVATE | Giai đoạn đang chạy, hoặc giai đoạn đã dừng khi đang chờ thử lại / đã lỗi; NULL khi chưa chạy hoặc đã xong |
| `attempt_count` | SMALLINT |  | ✗ | 0 | CHECK 0–3 | Số lần đã thử. **CHECK 0–3 thực thi BR-99**; nút *Xử lý lại* đặt lại về 0 |
| `next_attempt_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc được nhận lại sau lỗi tạm thời — lùi 1 / 5 / 15 phút |
| `claimed_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc một tiến trình nhận việc — bộ quét bù xếp lại việc treo quá 15 phút |
| `failure_reason` | VARCHAR(30) |  | ✓ | — | CHECK NULL hoặc IN SCANNED · CHUNK_LIMIT · RETRY_EXHAUSTED · TOO_LARGE · UNREADABLE | Loại lỗi — quyết câu báo và nút gỡ ở SCR-61, SCR-67 |
| `error_detail` | VARCHAR(1000) |  | ✓ | — | — | Chi tiết kỹ thuật cho nhật ký; **không** hiện cho người dùng (NFR-27) |
| `index_version` | VARCHAR(60) |  | ✓ | — | — | Phiên bản chỉ mục đã dùng, dạng `gemini-embedding-2@768/c1` — khác phiên bản hiện hành thì *"Cần đánh chỉ mục lại"* (BR-97) |
| `chunk_count` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Số đoạn của tệp này sau khi chia |
| `activated_at` | TIMESTAMPTZ |  | ✓ | — | — | Mốc kích hoạt |
| `pending_document_id` | BIGINT |  | ✓ | — | Cột sinh STORED | Cột sinh ép **mỗi tài liệu tối đa một tệp chưa dùng được** (đang chờ, đang xử lý hoặc lỗi) — không xếp chồng hai lần thay tệp |
| `uploaded_by` | BIGINT | FK → `users` | ✗ | — | — | Người tải tệp |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tải lên |
| `updated_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | Trigger `set_updated_at` | Mốc sửa gần nhất — trigger `set_updated_at` tự ghi |

- **UNIQUE** `uq_knowledge_files_doc_generation` `(document_id, generation)` — Một thế hệ mỗi số; cũng là chỉ mục đọc tệp của tài liệu
- **UNIQUE** `uq_knowledge_files_pending` `(pending_document_id)` — Không cho hai tệp chưa dùng được cùng một tài liệu
- Tệp cũ bị **xoá dòng** ngay trong giao dịch kích hoạt tệp mới — đoạn của nó xoá theo `CASCADE`, nên không lúc nào có hai thế hệ cùng phục vụ (BR-98).

### 3.3.33. `knowledge_chunks`

Đoạn tri thức kèm **véc-tơ nhúng** — kho véc-tơ của tenant nằm ngay trong Tenant DB (`03` ADR-13, BR-78). · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `file_id` | BIGINT | FK → `knowledge_files` | ✗ | — | — | Tệp sinh ra đoạn |
| `seq` | INTEGER |  | ✗ | — | CHECK ≥ 1 | Số thứ tự đoạn trong tệp, đếm từ 1 |
| `section_path` | VARCHAR(500) |  | ✓ | — | — | Vị trí *Chương II › Điều 5*, hoặc *Trang tính › Dòng a–b* với bảng tính; NULL khi tài liệu không có đề mục |
| `page_from` | INTEGER |  | ✓ | — | — | Trang bắt đầu — chỉ với PDF |
| `page_to` | INTEGER |  | ✓ | — | — | Trang kết thúc — chỉ với PDF |
| `content` | TEXT |  | ✗ | — | — | Toàn văn đoạn, ~512 token (`02` §5.10) |
| `flagged` | BOOLEAN |  | ✗ | FALSE | — | Nghi chứa câu ra lệnh cho trợ lý — cảnh báo **MSG-129**, **không** đưa vào prompt (BR-95) |
| `embedding` | VECTOR(768) |  | ✗ | — | — | Véc-tơ nhúng của tiền tố ngữ cảnh + nội dung; khoảng cách cô-sin |
| `embedding_model` | VARCHAR(60) |  | ✗ | — | — | Phiên bản chỉ mục đã sinh véc-tơ này — câu hỏi chỉ so với đoạn cùng phiên bản (BR-97) |
| `search_text` | TSVECTOR |  | ✓ | — | Cột sinh STORED | Cột sinh cho tìm kiếm từ khoá của tìm kiếm lai — cấu hình `sflow_vi` = `simple` + `unaccent` (§1.4) |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |

- **UNIQUE** `uq_knowledge_chunks_file_seq` `(file_id, seq)` — SCR-67 danh sách đoạn theo thứ tự; tra đoạn theo số khi mở nguồn trích dẫn
- **Không có `updated_at`:** đoạn không bao giờ sửa — đánh chỉ mục lại sinh tệp và đoạn mới.
- Số chiều `768` nằm trong kiểu cột. Đổi số chiều là một migration Tenant DB (FR-08) kèm đánh chỉ mục lại mọi tệp (BR-97).

### 3.3.34. `knowledge_index_runs`

Lịch sử **từng lần thử** đánh chỉ mục một tệp — bảng *Lịch sử xử lý* SCR-67 (FR-83, BR-99). · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `file_id` | BIGINT | FK → `knowledge_files` | ✗ | — | — | Tệp được xử lý |
| `attempt_no` | SMALLINT |  | ✗ | — | CHECK 1–3 | Lần thử |
| `started_at` | TIMESTAMPTZ |  | ✗ | — | — | Bắt đầu |
| `finished_at` | TIMESTAMPTZ |  | ✓ | — | — | Kết thúc; NULL khi đang chạy |
| `stopped_stage` | VARCHAR(20) |  | ✓ | — | CHECK NULL hoặc IN EXTRACT · CHUNK · EMBED · INDEX · ACTIVATE | Giai đoạn dừng lại; NULL khi chạy hết |
| `result` | VARCHAR(20) |  | ✗ | 'RUNNING' | CHECK IN RUNNING · SUCCESS · RETRY · FAILED | `RETRY` = lỗi tạm thời, sẽ thử lại. Không có kết quả huỷ: xoá tài liệu, xử lý lại bị chặn khi tệp đang chờ hoặc đang xử lý |
| `reason` | VARCHAR(30) |  | ✓ | — | CHECK NULL hoặc IN SERVICE_BUSY · SCANNED · CHUNK_LIMIT · RETRY_EXHAUSTED · TOO_LARGE · UNREADABLE | Lý do dừng; `SERVICE_BUSY` = dịch vụ nhúng giới hạn tần suất hoặc không phản hồi |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Mốc tạo bản ghi |

- **UNIQUE** `uq_knowledge_index_runs_file_started` `(file_id, started_at)` — SCR-67 lịch sử mới nhất trước; một tệp không có hai lần thử bắt đầu cùng lúc
- **Không có `updated_at`:** dòng được cập nhật đúng một lần khi lần thử kết thúc — ghi `finished_at`, `result`.

### 3.3.35. `llm_usage_logs`

Nhật ký **mỗi lượt gọi** dịch vụ mô hình và dịch vụ nhúng — đo token, độ trễ (FR-85, NFR-60, RAD-11). · **Module** MOD-11 · **CSDL** Tenant

| Cột | Kiểu | PK/FK | Null | Default | Ràng buộc | Mô tả |
|---|---|---|:---:|---|---|---|
| `id` | BIGINT | PK | ✗ | — | IDENTITY | Khoá chính, tự tăng |
| `operation` | VARCHAR(30) |  | ✗ | — | CHECK IN CHAT_ANSWER · QUERY_EMBEDDING · DOCUMENT_EMBEDDING · KEY_TEST | Trả lời · nhúng câu hỏi · nhúng tài liệu · gửi thử khoá riêng |
| `model` | VARCHAR(60) |  | ✗ | — | — | Mô hình đã gọi, đọc từ cấu hình lúc gọi |
| `key_source` | VARCHAR(20) |  | ✗ | — | CHECK IN PLATFORM_KEY · TENANT_KEY | Khoá nền tảng hay khoá riêng — chỉ khoá nền tảng tính vào hạn mức (FR-70) |
| `user_id` | BIGINT | FK → `users` | ✓ | — | — | Người hỏi; NULL với việc nền (nhúng tài liệu) |
| `chat_message_id` | BIGINT | FK → `chat_messages` | ✓ | — | — | Câu trả lời sinh ra từ lượt gọi |
| `file_id` | BIGINT | FK → `knowledge_files` | ✓ | — | — | Tệp được nhúng |
| `input_tokens` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Token vào |
| `output_tokens` | INTEGER |  | ✗ | 0 | CHECK ≥ 0 | Token ra, **kể cả token suy nghĩ** |
| `latency_ms` | INTEGER |  | ✓ | — | CHECK NULL hoặc ≥ 0 | Độ trễ |
| `result` | VARCHAR(20) |  | ✗ | — | CHECK IN SUCCESS · FAILED · RATE_LIMITED · TIMEOUT | Kết quả lượt gọi — `RATE_LIMITED` là lỗi 429 của nhà cung cấp |
| `created_at` | TIMESTAMPTZ |  | ✗ | CURRENT_TIMESTAMP | — | Thời điểm gọi |

- **Chỉ ghi thêm, không có `updated_at`.** Cùng loại dữ liệu với nhật ký — dọn sau 12 tháng như NFR-42.

---

# 4. QUAN HỆ VÀ HÀNH VI KHI XOÁ

## 4.1. Bốn nguyên tắc chọn hành vi

| Nguyên tắc | Hành vi | Áp cho |
|---|---|---|
| **Thành phần của cha** — không có nghĩa khi tách khỏi cha | `CASCADE` | Trường của mẫu đơn, bước của quy trình, điều kiện của bước, giá trị và tệp của đơn nháp, tin nhắn của phiên, tệp và đoạn của tài liệu tri thức |
| **Chứng từ, chứng cứ, lịch sử** | `RESTRICT` | Hợp đồng, hoá đơn, giao dịch, nhật ký phê duyệt, đề nghị, người gửi và người xử lý đơn |
| **Cấu hình tham chiếu tới thứ có thể mất** | `SET NULL` | Người duyệt cố định của bước, trưởng đơn vị, lĩnh vực của mẫu đơn, phạm vi đọc của tài liệu — mất thì cấu hình "rỗng", `FR-42` bắt lại lúc xuất bản; tài liệu thì **đóng lại** |
| **Người dùng không bao giờ xoá cứng** | Mọi khoá ngoại tới `users` là `RESTRICT` hoặc `SET NULL`; `CASCADE` tới `users` chỉ ở dữ liệu thuộc riêng người đó (vai trò, thông báo, phiên hỏi đáp, uỷ quyền) và **không bao giờ chạy** vì xoá mềm | TD-30, NFR-38, NFR-46 |

`ON UPDATE` luôn là `RESTRICT` — khoá chính `IDENTITY` không bao giờ đổi.

## 4.2. Bảng khoá ngoại đầy đủ — 83 quan hệ

Cột *Bản số* đọc theo chiều **cha – con**: `1 – 0..n` = một cha có nhiều con, con bắt buộc có cha; `0..1 – 0..n` = con có thể không có cha (khoá ngoại NULL); `1 – 0..1` = một – một.

### Master DB

| # | Bảng con | Cột | Bảng cha | Bản số | ON DELETE | Lý do nghiệp vụ |
|---|---|---|---|---|---|---|
| 1 | `tenants` | `package_id` | `service_packages` | 1 – 0..n | **RESTRICT** | Không xoá gói còn doanh nghiệp dùng; ngừng bán bằng `is_active` |
| 2 | `tenant_subscriptions` | `tenant_id` | `tenants` | 1 – 0..n | **RESTRICT** | Hợp đồng là chứng từ; doanh nghiệp không bao giờ xoá cứng |
| 3 | `tenant_subscriptions` | `package_id` | `service_packages` | 1 – 0..n | **RESTRICT** | Giữ tham chiếu gói của kỳ cũ |
| 4 | `invoices` | `subscription_id` | `tenant_subscriptions` | 1 – 0..n | **RESTRICT** | Hoá đơn là chứng từ kế toán |
| 5 | `invoices` | `tenant_id` | `tenants` | 1 – 0..n | **RESTRICT** | Như trên |
| 6 | `payment_transactions` | `invoice_id` | `invoices` | 1 – 0..n | **RESTRICT** | Giao dịch là chứng từ đối soát |
| 7 | `tenant_usages` | `tenant_id` | `tenants` | 1 – 0..n | **CASCADE** | Số liệu phái sinh, không phải chứng từ — mất cùng doanh nghiệp là đúng |
| 8 | `system_audit_logs` | `actor_admin_id` | `system_admins` | 0..1 – 0..n | **SET NULL** | Nhật ký sống lâu hơn tài khoản |
| 9 | `system_audit_logs` | `tenant_id` | `tenants` | 0..1 – 0..n | **SET NULL** | Như trên |
| 10 | `tenant_schema_upgrades` | `tenant_id` | `tenants` | 1 – 0..n | **RESTRICT** | Kết quả nâng cấp là hồ sơ vận hành |
| 11 | `tenant_schema_upgrades` | `triggered_by_admin_id` | `system_admins` | 0..1 – 0..n | **SET NULL** | Hồ sơ sống lâu hơn tài khoản |
| 12 | `tenant_backups` | `tenant_id` | `tenants` | 1 – 0..n | **RESTRICT** | Không mất lịch sử sao lưu |
| 13 | `tenant_backups` | `created_by_admin_id` | `system_admins` | 0..1 – 0..n | **SET NULL** | Hồ sơ sống lâu hơn tài khoản |

### Tenant DB

| # | Bảng con | Cột | Bảng cha | Bản số | ON DELETE | Lý do nghiệp vụ |
|---|---|---|---|---|---|---|
| 1 | `departments` | `level_id` | `org_levels` | 1 – 0..n | **RESTRICT** | Không xoá cấp còn đơn vị |
| 2 | `departments` | `parent_id` | `departments` | 0..1 – 0..n *(tự tham chiếu)* | **RESTRICT** | BR-22: không xoá đơn vị còn đơn vị con |
| 3 | `departments` | `manager_id` | `users` | 0..1 – 0..n | **SET NULL** | Trưởng đơn vị rời đi → đơn vị tạm không có trưởng, phân công leo lên cấp trên |
| 4 | `departments` | `deputy_manager_id` | `users` | 0..1 – 0..n | **SET NULL** | Như trên |
| 5 | `positions` | `department_id` | `departments` | 0..1 – 0..n | **SET NULL** | Đơn vị bị xoá → chức danh thành dùng chung, không mất |
| 6 | `users` | `department_id` | `departments` | 0..1 – 0..n | **SET NULL** | Đơn vị bị xoá không kéo theo nhân viên |
| 7 | `users` | `position_id` | `positions` | 0..1 – 0..n | **SET NULL** | Như trên |
| 8 | `role_permissions` | `role_id` | `roles` | 1 – 0..n | **CASCADE** | Xoá vai trò kéo theo tổ hợp quyền của nó |
| 9 | `role_permissions` | `permission_id` | `permissions` | 1 – 0..n | **CASCADE** | Quyền chỉ bị gỡ bằng migration nền tảng |
| 10 | `user_roles` | `user_id` | `users` | 1 – 0..n | **CASCADE** | Chỉ chạy khi xoá cứng người dùng — không xảy ra vì xoá mềm |
| 11 | `user_roles` | `role_id` | `roles` | 1 – 0..n | **RESTRICT** | BR-25: không xoá vai trò đang được gán |
| 12 | `position_roles` | `position_id` | `positions` | 1 – 0..n | **CASCADE** | Cấu hình phụ thuộc chức danh |
| 13 | `position_roles` | `role_id` | `roles` | 1 – 0..n | **CASCADE** | Cấu hình phụ thuộc vai trò |
| 14 | `workflows` | `created_by` | `users` | 1 – 0..n | **RESTRICT** | Giữ dấu vết người thiết kế; người dùng chỉ xoá mềm |
| 15 | `workflow_steps` | `workflow_id` | `workflows` | 1 – 0..n | **CASCADE** | Bước là thành phần của quy trình |
| 16 | `workflow_steps` | `approver_user_id` | `users` | 0..1 – 0..n | **SET NULL** | Cấu hình mất người → FR-42 bắt lại lúc xuất bản |
| 17 | `workflow_steps` | `approver_role_id` | `roles` | 0..1 – 0..n | **SET NULL** | Như trên |
| 18 | `workflow_steps` | `handling_department_id` | `departments` | 0..1 – 0..n | **SET NULL** | Như trên |
| 19 | `workflow_steps` | `last_assigned_user_id` | `users` | 0..1 – 0..n | **SET NULL** | Con trỏ mất người → vòng bắt đầu lại |
| 20 | `workflow_steps` | `fallback_user_id` | `users` | 0..1 – 0..n | **SET NULL** | Như trên |
| 21 | `workflow_step_conditions` | `step_id` | `workflow_steps` | 1 – 0..n | **CASCADE** | Điều kiện là thành phần của bước |
| 22 | `form_templates` | `category_id` | `form_categories` | 0..1 – 0..n | **SET NULL** | Xoá lĩnh vực không mất mẫu đơn |
| 23 | `form_templates` | `workflow_id` | `workflows` | 0..1 – 0..n | **RESTRICT** | Không xoá quy trình đang gán cho mẫu đơn |
| 24 | `form_templates` | `created_by` | `users` | 1 – 0..n | **RESTRICT** | Giữ dấu vết người thiết kế |
| 25 | `form_fields` | `form_id` | `form_templates` | 1 – 0..n | **CASCADE** | Trường là thành phần của phiên bản — nhưng xem ghi chú §4 về mẫu đơn đã có đơn |
| 26 | `validation_rules` | `field_id` | `form_fields` | 1 – 0..1 | **CASCADE** | Ràng buộc là thành phần của trường |
| 27 | `tickets` | `form_id` | `form_templates` | 1 – 0..n | **RESTRICT** | Đơn giữ nguyên cấu trúc cũ mãi mãi |
| 28 | `tickets` | `workflow_id` | `workflows` | 0..1 – 0..n | **RESTRICT** | Không xoá quy trình còn đơn |
| 29 | `tickets` | `current_step_id` | `ticket_steps` | 0..1 – 0..n | **SET NULL** | Bước bị xoá khi tính lại (`02` §5.5) → gán lại ngay trong cùng giao dịch |
| 30 | `tickets` | `creator_user_id` | `users` | 1 – 0..n | **RESTRICT** | Người gửi chỉ xoá mềm |
| 31 | `ticket_steps` | `ticket_id` | `tickets` | 1 – 0..n | **CASCADE** | Chỉ chạy khi xoá đơn nháp chưa từng gửi |
| 32 | `ticket_steps` | `workflow_step_id` | `workflow_steps` | 0..1 – 0..n | **SET NULL** | Sửa quy trình không ảnh hưởng đơn đang chạy — bản sao đã đủ thông tin |
| 33 | `ticket_steps` | `assignee_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Người xử lý chỉ xoá mềm |
| 34 | `ticket_steps` | `delegated_from_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Người dùng chỉ xoá mềm; lịch sử không xoá theo tầng |
| 35 | `ticket_steps` | `created_by_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Người dùng chỉ xoá mềm; lịch sử không xoá theo tầng |
| 36 | `ticket_field_values` | `ticket_id` | `tickets` | 1 – 0..n | **CASCADE** | Dữ liệu là thành phần của đơn |
| 37 | `ticket_field_values` | `field_id` | `form_fields` | 1 – 0..n | **RESTRICT** | Chặn xoá trường đã có dữ liệu |
| 38 | `ticket_approval_logs` | `ticket_id` | `tickets` | 1 – 0..n | **RESTRICT** | **Chặn xoá đơn đã có nhật ký** — chứng cứ nghiệp vụ (NFR-38) |
| 39 | `ticket_approval_logs` | `ticket_step_id` | `ticket_steps` | 0..1 – 0..n | **SET NULL** | Bước bị xoá khi tính lại vẫn giữ nhật ký |
| 40 | `ticket_approval_logs` | `actor_user_id` | `users` | 1 – 0..n | **RESTRICT** | Không xoá theo tầng tới nhật ký (TD-30) |
| 41 | `ticket_approval_logs` | `on_behalf_of_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Người dùng chỉ xoá mềm; lịch sử không xoá theo tầng |
| 42 | `ticket_attachments` | `ticket_id` | `tickets` | 1 – 0..n | **CASCADE** | Tệp là thành phần của đơn nháp bị xoá |
| 43 | `ticket_attachments` | `field_id` | `form_fields` | 0..1 – 0..n | **SET NULL** | Giữ tệp khi trường mất |
| 44 | `ticket_attachments` | `uploaded_by` | `users` | 1 – 0..n | **RESTRICT** | Người tải chỉ xoá mềm |
| 45 | `approval_delegations` | `from_user_id` | `users` | 1 – 0..n | **CASCADE** | Uỷ quyền thuộc về người uỷ quyền; chỉ chạy khi xoá cứng — không xảy ra vì xoá mềm. Dấu vết uỷ quyền đã nằm ở `ticket_approval_logs.on_behalf_of_user_id` |
| 46 | `approval_delegations` | `to_user_id` | `users` | 1 – 0..n | **RESTRICT** | Giữ dấu vết người được uỷ quyền |
| 47 | `ticket_transfer_requests` | `ticket_step_id` | `ticket_steps` | 1 – 0..n | **RESTRICT** | Bước có đề nghị không bị xoá — đề nghị là lịch sử. **Thu hồi đơn** xoá bước chưa xử lý nên **xoá trước** đề nghị của những bước đó trong cùng giao dịch — lịch sử còn ở `ticket_approval_logs` |
| 48 | `ticket_transfer_requests` | `requester_user_id` | `users` | 1 – 0..n | **RESTRICT** | Người dùng chỉ xoá mềm |
| 49 | `ticket_transfer_requests` | `proposed_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Như trên |
| 50 | `ticket_transfer_requests` | `decided_by_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Như trên |
| 51 | `ticket_transfer_requests` | `assigned_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Như trên |
| 52 | `ticket_cancel_requests` | `ticket_id` | `tickets` | 1 – 0..n | **RESTRICT** | Đề nghị là chứng cứ trên dòng thời gian (FR-58 kịch bản 2) |
| 53 | `ticket_cancel_requests` | `requester_user_id` | `users` | 1 – 0..n | **RESTRICT** | Người dùng chỉ xoá mềm |
| 54 | `ticket_cancel_requests` | `decided_by_user_id` | `users` | 0..1 – 0..n | **RESTRICT** | Như trên |
| 55 | `notifications` | `user_id` | `users` | 1 – 0..n | **CASCADE** | Thông báo thuộc về người nhận; chỉ chạy khi xoá cứng — không xảy ra |
| 56 | `tenant_audit_logs` | `actor_user_id` | `users` | 0..1 – 0..n | **SET NULL** | Nhật ký sống lâu hơn tài khoản |
| 57 | `knowledge_documents` | `scope_dept_id` | `departments` | 0..1 – 0..n | **SET NULL** | Mất đơn vị → tài liệu thành không ai xem được cho tới khi cấu hình lại (an toàn) |
| 58 | `knowledge_documents` | `scope_role_id` | `roles` | 0..1 – 0..n | **SET NULL** | Như trên |
| 59 | `knowledge_documents` | `active_file_id` | `knowledge_files` | 0..1 – 0..n | **SET NULL** | Tệp đang phục vụ chỉ bị xoá khi tệp khác thay trong cùng giao dịch, hoặc khi xoá cả tài liệu |
| 60 | `knowledge_documents` | `uploaded_by` | `users` | 1 – 0..n | **RESTRICT** | Người nạp chỉ xoá mềm |
| 61 | `chat_sessions` | `user_id` | `users` | 1 – 0..n | **CASCADE** | Phiên thuộc về người dùng; chỉ chạy khi xoá cứng |
| 62 | `chat_messages` | `session_id` | `chat_sessions` | 1 – 0..n | **CASCADE** | Tin nhắn là thành phần của phiên |
| 63 | `chat_messages` | `reply_to_message_id` | `chat_messages` | 0..1 – 0..n *(tự tham chiếu)* | **SET NULL** | Câu hỏi bị xoá cùng phiên — tin nhắn trả lời cũng xoá theo phiên |
| 64 | `knowledge_files` | `document_id` | `knowledge_documents` | 1 – 0..n | **CASCADE** | Tệp là thành phần của tài liệu; xoá tài liệu kéo theo tệp, đoạn và lịch sử xử lý trong **một giao dịch** (BR-96) |
| 65 | `knowledge_files` | `uploaded_by` | `users` | 1 – 0..n | **RESTRICT** | Người tải chỉ xoá mềm |
| 66 | `knowledge_chunks` | `file_id` | `knowledge_files` | 1 – 0..n | **CASCADE** | Đoạn là thành phần của tệp — thay hoặc xoá tệp gỡ đoạn trong cùng giao dịch |
| 67 | `knowledge_index_runs` | `file_id` | `knowledge_files` | 1 – 0..n | **CASCADE** | Lịch sử thuộc về tệp; tệp bị thay thì lịch sử của nó không còn ý nghĩa |
| 68 | `llm_usage_logs` | `user_id` | `users` | 0..1 – 0..n | **SET NULL** | Số liệu sống lâu hơn tài khoản |
| 69 | `llm_usage_logs` | `chat_message_id` | `chat_messages` | 0..1 – 0..n | **SET NULL** | Xoá phiên hỏi đáp không xoá số liệu token |
| 70 | `llm_usage_logs` | `file_id` | `knowledge_files` | 0..1 – 0..n | **SET NULL** | Xoá tài liệu không xoá số liệu token |

## 4.3. Năm điểm cần biết khi hiện thực

1. **Mẫu đơn đã có đơn không xoá được.** `tickets.form_id` chặn ngay (`RESTRICT`); kể cả khi không có, `ticket_field_values` cũng chặn xoá `form_fields` (`RESTRICT`) — cả chuỗi bị chặn. Đúng ý đồ: mẫu đơn đã dùng chỉ **lưu trữ**. Tầng nghiệp vụ kiểm trước để trả **thông báo nghiệp vụ** thay vì lỗi khoá ngoại. *Đã thử: §11.3 ca 2.*
2. **Đơn đã từng gửi không xoá cứng được** — `ticket_approval_logs` `RESTRICT`. Kể cả đơn **thu hồi** (`RECALLED`) vì đã có bản ghi `RECALL`. Chỉ đơn **nháp chưa từng gửi** xoá được, kéo theo giá trị, tệp và bước (nếu có).
3. **Ba vòng khoá ngoại** `departments ↔ users`, `tickets ↔ ticket_steps`, `knowledge_documents ↔ knowledge_files`: DDL tạo bảng trước, thêm khoá ngoại vòng bằng `ALTER TABLE` ở cuối script (§11). Khi nạp dữ liệu, chèn cha với cột vòng NULL rồi `UPDATE` sau — xem seed §9.4.
4. **Xoá tài liệu tri thức là một câu.** `knowledge_files` và `knowledge_chunks` xoá theo `CASCADE`, nên ngay khi giao dịch xoá commit, không đoạn nào còn được truy xuất (BR-96). *Đã thử: §11.3 ca 22.*
5. **Bốn điểm khác bản MySQL v1.0 — đã thử trên PostgreSQL 18.6:**

| Điểm | Thử | Hệ quả thiết kế |
|---|---|---|
| PostgreSQL **không tự tạo chỉ mục** cho cột khoá ngoại (InnoDB thì có) | Đếm catalog | Bộ sinh tạo **53 chỉ mục khoá ngoại** cho mọi khoá ngoại chưa có chỉ mục nào đứng đầu bằng cột đó (§6.2) — thiếu chúng thì xoá dòng cha phải quét cả bảng con |
| CHECK **được** tham chiếu cột có khoá ngoại `ON DELETE SET NULL` (MySQL lỗi 3823) | — | Vẫn **không** đặt CHECK *"phạm vi DEPARTMENT ⇔ có `scope_dept_id`"* ở `knowledge_documents`, nhưng lý do nay là ngữ nghĩa: khi đơn vị bị xoá, `SET NULL` sẽ vi phạm CHECK đó và **chặn luôn việc xoá đơn vị** |
| Phần mở rộng `vector` **không** thuộc loại *trusted*: chủ CSDL không phải siêu người dùng không `CREATE EXTENSION vector` được (`unaccent` thì được) | Lỗi *"permission denied to create extension"* | Cụm của mỗi tenant tạo `vector`, `unaccent` ngay sau khi khởi tạo bằng `postInitApplicationSQL` của CloudNativePG (chạy bằng siêu người dùng trong cơ sở dữ liệu `tenant`). `V1` vẫn ghi `CREATE EXTENSION IF NOT EXISTS` để chạy được trên cơ sở dữ liệu đã có (§10.2) |
| DDL **nằm trong giao dịch** — Flyway bọc mỗi tệp migration một giao dịch | — | Một tệp migration lỗi giữa chừng thì cả tệp rollback, tenant giữ **đúng** phiên bản trước (BR-06) — không còn cần quy tắc *"mỗi tệp một câu DDL"* của bản MySQL (§10.3) |

---

# 5. TRẠNG THÁI VÀ STATE DIAGRAM

Mười hai thực thể có vòng đời. Mọi cột trạng thái có **CHECK miền giá trị** ở CSDL (§3); **chuyển tiếp hợp lệ** thì do tầng nghiệp vụ kiểm — CSDL không diễn đạt được "từ A chỉ sang được B". Ý nghĩa nghiệp vụ của các trạng thái tenant, đơn, bước, mẫu đơn và hoá đơn ở `02` §4; mục này gắn chúng với cột, ràng buộc và chuyển tiếp ở mức dữ liệu. Sơ đồ chuyển trạng thái của tenant và của đơn ở `02` §4.1, §4.2.

## 5.1. `tenants.status` — 7 giá trị

Sơ đồ chuyển trạng thái: `02` §4.1. Hai chuyển tiếp cần lưu ý ở mức dữ liệu: `ACTIVE → TERMINATED` chấm dứt thẳng (SCR-15, `07` EP-03-16) và `PROVISIONING → PROVISION_FAILED` khi service khởi động lại giữa chừng (`04` §8.1).

| Trạng thái | Đăng nhập | Dữ liệu | Cột đi kèm |
|---|:---:|---|---|
| `PENDING`, `PROVISIONING` | ✗ | Chưa có / đang tạo | `schema_version` NULL |
| `PROVISION_FAILED` | ✗ | Có thể dở dang | `provision_error` |
| `ACTIVE` | ✓ *từ `effective_date`* | Đầy đủ | `effective_date` — ngày hiệu lực ở tương lai vẫn khởi tạo ngay, chỉ chặn đăng nhập tới ngày đó (`02` UC-A02 A2) |
| `SUSPENDED`, `EXPIRED` | ✗ | **Giữ nguyên** | — |
| `TERMINATED` | ✗ | Giữ ≥ 90 ngày | `terminated_at` — gốc tính 90 ngày (NFR-39) |

## 5.2. `tenant_subscriptions.status` — 4 giá trị

Chuyển tiếp suy từ FR-04 và luồng thanh toán `04` §6.2.8.

```mermaid
stateDiagram-v2
    [*] --> PENDING : lập hợp đồng kỳ mới · FR-04
    PENDING --> ACTIVE : tới start_date và đã thanh toán
    PENDING --> CANCELLED : huỷ trước khi bắt đầu
    ACTIVE --> EXPIRED : qua end_date
    ACTIVE --> CANCELLED : đổi gói giữa kỳ, kỳ mới thay thế
```

## 5.3. `invoices.status` — 5 giá trị

```mermaid
stateDiagram-v2
    [*] --> PENDING : SA lập hoá đơn, gửi MAIL-08 · FR-05
    PENDING --> PROCESSING : người dùng sang cổng thanh toán
    PROCESSING --> PAID : IPN hợp lệ · BR-10
    PROCESSING --> FAILED : giao dịch thất bại hoặc huỷ · E5
    PROCESSING --> FAILED : quá hạn giao dịch không có IPN — đóng ở lần thanh toán kế · 07 EP-03-54
    FAILED --> PROCESSING : thanh toán lại
    PENDING --> PAID : SA thu tay · SCR-18
    PROCESSING --> PAID : SA thu tay · SCR-18
    FAILED --> PAID : SA thu tay · SCR-18
    PENDING --> CANCELLED : SA huỷ
    FAILED --> CANCELLED : SA huỷ
    PAID --> [*]
```

`PAID` đặt `paid_at` và đẩy `tenants.expire_date` tới `end_date` của kỳ gắn hoá đơn — lấy giá trị lớn hơn với hạn hiện tại (`BR-82`) — **trong cùng giao dịch** với việc ghi `payment_transactions` hoặc ghi chú đối soát tay. Số tiền lệch (E2) **không** đổi trạng thái hoá đơn — giao dịch ghi `SUSPICIOUS`, hoá đơn giữ `PROCESSING` chờ SA đối soát ở SCR-18.

## 5.4. `payment_transactions.status` — 4 giá trị

```mermaid
stateDiagram-v2
    [*] --> INITIATED : sinh txn_ref, chuyển hướng sang cổng
    INITIATED --> SUCCESS : IPN chữ ký đúng, số tiền khớp
    INITIATED --> FAILED : IPN báo thất bại, hoặc quá hạn giao dịch không có IPN
    INITIATED --> SUSPICIOUS : IPN số tiền không khớp · E2
    SUSPICIOUS --> SUCCESS : SA đối soát tay · SCR-18
```

IPN gọi lặp cùng `txn_ref` → **không đổi gì** (UNIQUE `txn_ref`, BR-10). Giao dịch `SUSPICIOUS` **giữ nguyên làm bằng chứng** khi SA không xác nhận được tiền về — không có thao tác *đánh dấu sai*.

## 5.5. `tickets.status` — 7 giá trị

Sơ đồ và bảng chuyển trạng thái: `02` §4.2 — gồm `RECALLED` (CH-17).

| Trạng thái | Cột đi kèm |
|---|---|
| `DRAFT` | `ticket_code` NULL, `submitted_at` NULL — CHECK ép |
| `PENDING` | `ticket_code`, `submitted_at`, `current_step_id` có giá trị. **Đang có đề nghị huỷ vẫn là `PENDING`** (§1.1) |
| `RECALLED` | **Giữ `ticket_code` đã sinh** (SCR-54-M6); bước chưa xử lý bị xoá |
| `REVISION_REQUESTED` | `revision_count` 1–3; bước hiện tại **giữ nguyên, không đóng** |
| `APPROVED`, `REJECTED`, `CANCELLED` | `completed_at` có giá trị |

## 5.6. `ticket_steps.status` — 5 giá trị

```mermaid
stateDiagram-v2
    [*] --> WAITING : sinh khi gửi đơn · FR-45
    WAITING --> IN_PROGRESS : tới lượt, được giao · FR-46
    WAITING --> SKIPPED : đơn bị từ chối hoặc huỷ
    WAITING --> [*] : xoá khi tính lại sau hiệu chỉnh hoặc khi thu hồi
    IN_PROGRESS --> DONE : người xử lý quyết
    IN_PROGRESS --> FORWARDED : chuyển tiếp, chèn bước mới · FR-52
    IN_PROGRESS --> SKIPPED : đơn bị huỷ giữa chừng
```

Bước dùng luật **hàng đợi chung** hoặc **giao tay** vào `IN_PROGRESS` với `assignee_user_id` NULL cho tới khi có người nhận (SCR-58) hoặc được chỉ định; lúc đó ghi `started_at` — cũng là nguồn *"lần giao gần nhất"* của luật cân tải (§1.1).

## 5.7. `form_templates.status` và `workflows.status` — 3 giá trị

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PUBLISHED : xuất bản · FR-34, FR-42
    DRAFT --> [*] : xoá bản nháp
    PUBLISHED --> ARCHIVED : thu hồi chủ động, archive_reason WITHDRAWN
    PUBLISHED --> ARCHIVED : phiên bản mới thay, archive_reason SUPERSEDED · FR-35
    ARCHIVED --> [*]
```

Với **mẫu đơn**, sửa bản đã xuất bản **tạo bản ghi mới** `version + 1` ở `DRAFT`; khi bản mới xuất bản, bản cũ sang `ARCHIVED / SUPERSEDED` trong cùng giao dịch — UNIQUE `published_form_code` bảo đảm không lúc nào có hai bản `PUBLISHED`. **Quy trình** không có `archive_reason` và không đánh phiên bản: sửa quy trình đã xuất bản chỉ ảnh hưởng đơn gửi sau đó.

## 5.8. `tenant_schema_upgrades.status` và `tenant_backups.status`

```mermaid
stateDiagram-v2
    state "Nâng cấp cấu trúc" as UP {
        [*] --> RUNNING
        RUNNING --> SUCCESS : to_version = target_version
        RUNNING --> FAILED : giữ from_version · BR-06
        RUNNING --> FAILED : service khởi động lại giữa chừng · 04 §8.1
    }
    state "Sao lưu" as BK {
        [*] --> B_RUNNING
        B_RUNNING --> B_SUCCESS : có tệp, kích thước, SHA-256
        B_RUNNING --> B_FAILED
        B_RUNNING --> B_FAILED : ứng dụng khởi động lại giữa chừng
        B_SUCCESS --> B_PURGED : quá 7 bản gần nhất · NFR-41
    }
```

*(Tiền tố `B_` chỉ để sơ đồ phân biệt hai máy trạng thái; giá trị lưu trong cột là `RUNNING`, `SUCCESS`, `FAILED`, `PURGED`.)* Chạy lại một tenant lỗi ở SCR-22 **tạo dòng mới**, không sửa dòng cũ — lịch sử lỗi giữ nguyên.

## 5.9. `ticket_transfer_requests.status` và `ticket_cancel_requests.status` — 4 giá trị

```mermaid
stateDiagram-v2
    [*] --> PENDING : gửi đề nghị · SCR-54-M7, SCR-54-M8
    PENDING --> APPROVED : người có thẩm quyền chấp thuận · SCR-56-M1
    PENDING --> REJECTED : từ chối kèm lý do · SCR-56-M2
    PENDING --> CANCELLED : bước đã xong hoặc đơn đã kết thúc trước khi được quyết
```

Chấp thuận chuyển việc → cập nhật `ticket_steps.assignee_user_id` và ghi `assigned_user_id` trên đề nghị. Chấp thuận huỷ → `tickets.status = CANCELLED`, bước còn lại `SKIPPED`. Cả ba việc trong **một giao dịch** cùng dòng `ticket_approval_logs`.

## 5.10. `users.status` và `system_admins.status`

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : tạo tài khoản · FR-23, FR-80
    ACTIVE --> LOCKED : Tenant Admin khoá · FR-25, SCR-35-M1
    LOCKED --> ACTIVE : mở khoá
    ACTIVE --> INACTIVE : nghỉ việc — xoá mềm, đặt deleted_at · FR-23
    LOCKED --> INACTIVE : xoá mềm người đang bị khoá
    INACTIVE --> ACTIVE : kích hoạt lại — chỉ system_admins
```

Ba khái niệm **độc lập** với `status`, đừng gộp: **khoá tạm do sai mật khẩu** là `locked_until` (tự hết sau 15 phút, BR-18); **xoá mềm** là `deleted_at`; **ẩn danh** (FR-79) là cập nhật tại chỗ các cột cá nhân. `system_admins` chỉ có `ACTIVE` ↔ `INACTIVE`, và BR-12 chặn làm số tài khoản `ACTIVE` về 0. Với `users`, **khoá là `LOCKED`** *(mở lại được)*, **nghỉ việc là `INACTIVE` cùng `deleted_at`** *(không mở lại)* — `02` SCR-35-M1, `07` EP-05-27 theo đúng hai giá trị này.

## 5.11. `knowledge_files.status` và `knowledge_documents.status` — 4 giá trị

Trạng thái xử lý nằm ở **từng tệp** (`knowledge_files`) — bảng này đồng thời là hàng đợi đánh chỉ mục (`rag-decisions.md` RAD-07). `UPLOADED` nghĩa là **đang chờ trong hàng đợi**, kể cả chờ thử lại.

```mermaid
stateDiagram-v2
    [*] --> UPLOADED : tải lên hoặc thay tệp · FR-68, FR-82
    UPLOADED --> PROCESSING : một tiến trình nhận việc · FOR UPDATE SKIP LOCKED
    PROCESSING --> INDEXED : giao dịch kích hoạt — tệp cũ bị xoá cùng lúc · BR-98
    PROCESSING --> UPLOADED : lỗi tạm thời, chờ next_attempt_at · BR-99
    PROCESSING --> UPLOADED : treo quá 15 phút hoặc service khởi động lại
    PROCESSING --> FAILED : lỗi vĩnh viễn hoặc quá 3 lần thử
    FAILED --> UPLOADED : xử lý lại, attempt_count về 0 · FR-83
```

Trong `PROCESSING`, cột `current_stage` đi qua năm giai đoạn **EXTRACT → CHUNK → EMBED → INDEX → ACTIVATE**; tệp lỗi giữ giai đoạn đã dừng và `failure_reason`. Mỗi lần thử ghi một dòng `knowledge_index_runs`.

**Trạng thái của tài liệu** suy từ tệp: `INDEXED` khi đã có `active_file_id`, và **giữ `INDEXED`** trong lúc một tệp thay thế đang xử lý hoặc vừa lỗi — bản cũ vẫn phục vụ (BR-98). Tài liệu chưa có tệp nào dùng được thì mang trạng thái của tệp đầu tiên: `UPLOADED`, `PROCESSING` hoặc `FAILED`.

## 5.12. Danh mục `action` của hai bảng nhật ký

Không có vòng đời — ghi ở đây vì là danh mục giá trị. **Không đặt CHECK** (§3.1): thực thi bằng enum Java, thêm loại mới không cần migration.

| Bảng | Giá trị |
|---|---|
| `system_audit_logs` | `LOGIN` · `LOGOUT` *(FR-14 kịch bản 2)* · `TENANT_CREATE` · `TENANT_SUSPEND` · `TENANT_RESUME` · `TENANT_TERMINATE` · `PACKAGE_CHANGE` · `INVOICE_CREATE` · `PAYMENT_RECONCILE` · `SECURITY_ALERT` *(IPN sai chữ ký — `04` §6.2.8 E1)* · `SCHEMA_UPGRADE` · `BACKUP` · `RESTORE` *(FR-09, FR-10)* · `DATA_DELETE` · `ADMIN_CREATE` · `ADMIN_LOCK` · `LOG_PURGE` *(NFR-42)* |
| `tenant_audit_logs` | `LOGIN` · `LOGOUT` · `USER_CREATE` · `USER_IMPORT` *(FR-80)* · `USER_LOCK` · `USER_RESET_PASSWORD` · `USER_EXPORT_DATA` · `USER_ANONYMIZE` *(FR-79)* · `ROLE_CHANGE` · `PERMISSION_CHANGE` · `ORG_CHANGE` · `FORM_PUBLISH` · `WORKFLOW_CHANGE` · `BRANDING_CHANGE` *(FR-27)* · `LLM_KEY_CHANGE` *(FR-70)* · `LLM_KEY_INVALID` *(dịch vụ mô hình từ chối khoá riêng — `07` EP-11-18)* · `LOG_PURGE` |

**Giữ vĩnh viễn** *(`BR-52`)*: tác vụ dọn nhật ký **không xoá** dòng `DATA_DELETE`, `RESTORE`, `LOG_PURGE`, `SECURITY_ALERT` — bốn loại làm bằng chứng.

---

# 6. CHỈ MỤC

## 6.1. Nguyên tắc

1. **Mỗi chỉ mục gắn một truy vấn có thật** — một màn hình, một thuật toán ở `02` §5, hoặc một quy tắc. Cột *Phục vụ* ở bảng §6.2 không có ô nào trống.
2. **UNIQUE đã là chỉ mục.** Không khai thêm chỉ mục trùng cột với một ràng buộc UNIQUE.
3. **PostgreSQL không tự dựng chỉ mục cho khoá ngoại.** Chỉ mục ghép có **cột khoá ngoại đứng đầu** đã đủ cho khoá ngoại đó — ghi *"Thay chỉ mục khoá ngoại"* ở cột *Phục vụ*. Mọi khoá ngoại còn lại được bộ sinh **tự thêm một chỉ mục B-tree một cột** `ix_<bảng>_<cột>` — thiếu nó thì xoá một dòng cha phải quét cả bảng con để kiểm `RESTRICT`, `CASCADE`, `SET NULL`.
4. **Không chỉ mục đơn trên cột ít giá trị** (`status`, `is_read`) — luôn ghép sau cột lọc chính.
5. **Không chỉ mục cho tìm kiếm `LIKE '%…%'`** — B-tree không dùng được; ở quy mô ≤ 500 nhân viên mỗi tenant, quét bảng là đủ (§6.4).
6. **Hai chỉ mục không phải B-tree**, đều ở `knowledge_chunks`: **HNSW** `vector_cosine_ops` cho tìm theo nghĩa, **GIN** cho tìm theo từ khoá (§1.4).

## 6.2. Danh sách chỉ mục

**34 B-tree khai báo · 53 chỉ mục khoá ngoại · 2 chỉ mục HNSW và GIN · 19 UNIQUE mức bảng.** Ngoài các dòng dưới đây còn **20 UNIQUE một cột** khai ngay trên cột ở §3 (`username`, `email`, `tenant_code`, `invoice_no`, `txn_ref`, `ticket_code`…) — mỗi cái vừa là ràng buộc vừa là chỉ mục tra cứu theo mã.

| # | Bảng | Cột | Loại | Phục vụ truy vấn / SCR |
|---|---|---|---|---|
| 1 | `tenants` | `(status, expire_date)` | B-tree | SCR-13 lọc trạng thái; SCR-10 "sắp hết hạn"; BR-85 tự chuyển hết hạn |
| 2 | `tenants` | `(package_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 3 | `tenant_subscriptions` | `(tenant_id, start_date)` | B-tree | SCR-16 lịch sử hợp đồng của một doanh nghiệp, sắp theo kỳ |
| 4 | `tenant_subscriptions` | `(package_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 5 | `invoices` | `(tenant_id, status)` | B-tree | **Tenant tự kéo** hoá đơn `PENDING`/`FAILED` mỗi phiên (BR-88, `02` §5.8); SCR-17 lọc theo doanh nghiệp. Thay luôn chỉ mục khoá ngoại `tenant_id` |
| 6 | `invoices` | `(status, due_date)` | B-tree | SCR-17 lọc hoá đơn quá hạn; SCR-26 doanh thu theo kỳ |
| 7 | `invoices` | `(subscription_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 8 | `payment_transactions` | `(invoice_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 9 | `tenant_usages` | `(tenant_id, period_month)` | UNIQUE nhiều cột | Một dòng mỗi doanh nghiệp mỗi tháng; SCR-21 và FR-07 đọc theo cặp này |
| 10 | `system_audit_logs` | `(created_at)` | B-tree | SCR-24 lọc theo khoảng thời gian; tác vụ dọn nhật ký > 12 tháng (NFR-42) |
| 11 | `system_audit_logs` | `(tenant_id, created_at)` | B-tree | SCR-24 lọc theo doanh nghiệp (FR-10 kịch bản 1). Thay chỉ mục khoá ngoại `tenant_id` |
| 12 | `system_audit_logs` | `(action, created_at)` | B-tree | SCR-24 lọc theo loại thao tác |
| 13 | `system_audit_logs` | `(actor_admin_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 14 | `tenant_schema_upgrades` | `(tenant_id, started_at)` | B-tree | SCR-22 cột *Trạng thái lần chạy* = lần gần nhất của mỗi doanh nghiệp; bộ lọc "Lần chạy trước bị lỗi". Thay chỉ mục khoá ngoại `tenant_id` |
| 15 | `tenant_schema_upgrades` | `(run_code)` | B-tree | SCR-22 hiển thị tiến độ từng dòng của lần chạy đang diễn ra |
| 16 | `tenant_schema_upgrades` | `(triggered_by_admin_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 17 | `tenant_backups` | `(tenant_id, status, started_at)` | B-tree | SCR-23 lịch sử 7 bản gần nhất của một doanh nghiệp; tác vụ dọn bản cũ (NFR-41). Thay chỉ mục khoá ngoại `tenant_id` |
| 18 | `tenant_backups` | `(created_by_admin_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 19 | `departments` | `(level_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 20 | `departments` | `(parent_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 21 | `departments` | `(manager_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 22 | `departments` | `(deputy_manager_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 23 | `positions` | `(department_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 24 | `users` | `(department_id, status)` | B-tree | Giải ứng viên `DEPARTMENT_POOL`/`DEPARTMENT_MANAGER` (`02` §5.2); SCR-35 lọc theo đơn vị và trạng thái; đếm hạn mức người dùng (FR-74). Thay chỉ mục khoá ngoại `department_id` |
| 25 | `users` | `(position_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 26 | `role_permissions` | `(role_id, permission_id)` | UNIQUE nhiều cột | Không gán trùng; cũng là chỉ mục nạp tập quyền theo vai trò (ADR-19) |
| 27 | `role_permissions` | `(permission_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 28 | `user_roles` | `(user_id, role_id)` | UNIQUE nhiều cột | Không gán trùng; **đồng thời là chỉ mục nạp quyền mỗi yêu cầu** (ADR-19) |
| 29 | `user_roles` | `(role_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 30 | `position_roles` | `(position_id, role_id)` | UNIQUE nhiều cột | Không trùng |
| 31 | `position_roles` | `(role_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 32 | `workflows` | `(created_by)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 33 | `workflow_steps` | `(workflow_id, step_code)` | UNIQUE nhiều cột | Mã bước không trùng trong quy trình |
| 34 | `workflow_steps` | `(workflow_id, step_order)` | UNIQUE nhiều cột | Thứ tự không trùng; cũng là chỉ mục đọc bước theo thứ tự (`02` §5.1) |
| 35 | `workflow_steps` | `(approver_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 36 | `workflow_steps` | `(approver_role_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 37 | `workflow_steps` | `(handling_department_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 38 | `workflow_steps` | `(last_assigned_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 39 | `workflow_steps` | `(fallback_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 40 | `workflow_step_conditions` | `(step_id, order_index)` | UNIQUE nhiều cột | Thứ tự đánh giá xác định; cũng là chỉ mục đọc điều kiện của bước |
| 41 | `form_templates` | `(form_code, version)` | UNIQUE nhiều cột | Một số phiên bản mỗi mã; SCR-44 lịch sử phiên bản |
| 42 | `form_templates` | `(published_form_code)` | UNIQUE | BR-31 — tối đa một phiên bản `PUBLISHED` mỗi mã |
| 43 | `form_templates` | `(status, category_id)` | B-tree | SCR-51 chọn mẫu đơn `PUBLISHED` theo lĩnh vực; SCR-40 lọc trạng thái; đếm hạn mức BR-36 |
| 44 | `form_templates` | `(category_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 45 | `form_templates` | `(workflow_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 46 | `form_templates` | `(created_by)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 47 | `form_fields` | `(form_id, field_key)` | UNIQUE nhiều cột | Mã trường duy nhất trong phiên bản; cũng là chỉ mục dựng biểu mẫu |
| 48 | `tickets` | `(creator_user_id, status, created_at)` | B-tree | SCR-53 tab *Đơn của tôi* lọc trạng thái, sắp mới nhất; FR-79 xuất dữ liệu cá nhân. Thay chỉ mục khoá ngoại `creator_user_id` |
| 49 | `tickets` | `(status, submitted_at)` | B-tree | SCR-59 báo cáo theo khoảng thời gian gửi; SCR-29 bảng điều khiển; đếm hạn mức đơn/tháng (BR-53). SCR-60 lọc theo `completed_at`, không theo `submitted_at` — đo riêng ở §6.4 |
| 50 | `tickets` | `(form_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 51 | `tickets` | `(workflow_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 52 | `tickets` | `(current_step_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 53 | `ticket_steps` | `(ticket_id, step_no)` | UNIQUE nhiều cột | Dựng dòng thời gian SCR-54 |
| 54 | `ticket_steps` | `(assignee_user_id, status)` | B-tree | SCR-53 tab *Chờ tôi xử lý*; luật **cân tải** đếm việc tồn đọng (`02` §5.3). Thay chỉ mục khoá ngoại `assignee_user_id` |
| 55 | `ticket_steps` | `(assignee_user_id, started_at)` | B-tree | Luật cân tải phá hoà: `MAX(started_at)` theo người — không lưu cột riêng (§1.1) |
| 56 | `ticket_steps` | `(status, due_date)` | B-tree | FR-61 bộ định thời quét bước `IN_PROGRESS` quá hạn; SCR-29 thẻ "sắp quá hạn" |
| 57 | `ticket_steps` | `(workflow_step_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 58 | `ticket_steps` | `(delegated_from_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 59 | `ticket_steps` | `(created_by_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 60 | `ticket_field_values` | `(ticket_id, field_id)` | UNIQUE nhiều cột | Một giá trị mỗi trường; cũng là chỉ mục hiển thị nội dung đơn |
| 61 | `ticket_field_values` | `(field_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 62 | `ticket_approval_logs` | `(ticket_id, action_date)` | B-tree | Dòng thời gian SCR-54, SCR-55 (bản ghi `REQUEST_REVISION` mới nhất). Thay chỉ mục khoá ngoại `ticket_id` |
| 63 | `ticket_approval_logs` | `(actor_user_id, action_date)` | B-tree | FR-64 thời gian xử lý theo người; FR-79 xuất dữ liệu cá nhân của một người. Thay chỉ mục khoá ngoại `actor_user_id` |
| 64 | `ticket_approval_logs` | `(ticket_step_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 65 | `ticket_approval_logs` | `(on_behalf_of_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 66 | `ticket_attachments` | `(ticket_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 67 | `ticket_attachments` | `(field_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 68 | `ticket_attachments` | `(uploaded_by)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 69 | `approval_delegations` | `(from_user_id, is_active, from_date, to_date)` | B-tree | Thuật toán uỷ quyền chạy **mỗi lần giao việc** (`02` §5.4); SCR-57 danh sách của tôi. Thay chỉ mục khoá ngoại `from_user_id` |
| 70 | `approval_delegations` | `(to_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 71 | `ticket_transfer_requests` | `(pending_step_id)` | UNIQUE | Không cho hai đề nghị chờ cùng một bước |
| 72 | `ticket_transfer_requests` | `(status, created_at)` | B-tree | SCR-56 tab *Chờ quyết định* — cũ nhất lên đầu; tab *Đã quyết định*; SCR-29 thẻ đề nghị |
| 73 | `ticket_transfer_requests` | `(requester_user_id, created_at)` | B-tree | SCR-54 hiện đề nghị của tôi; FR-79 xuất dữ liệu cá nhân. Thay chỉ mục khoá ngoại `requester_user_id` |
| 74 | `ticket_transfer_requests` | `(ticket_step_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 75 | `ticket_transfer_requests` | `(proposed_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 76 | `ticket_transfer_requests` | `(decided_by_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 77 | `ticket_transfer_requests` | `(assigned_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 78 | `ticket_cancel_requests` | `(pending_ticket_id)` | UNIQUE | MSG-102 — đã có một đề nghị huỷ đang chờ |
| 79 | `ticket_cancel_requests` | `(status, created_at)` | B-tree | SCR-56 hai tab, sắp theo thời điểm gửi |
| 80 | `ticket_cancel_requests` | `(requester_user_id, created_at)` | B-tree | FR-79 xuất dữ liệu cá nhân. Thay chỉ mục khoá ngoại `requester_user_id` |
| 81 | `ticket_cancel_requests` | `(ticket_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 82 | `ticket_cancel_requests` | `(decided_by_user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 83 | `notifications` | `(type, ref_code)` | UNIQUE nhiều cột | **Chống sinh trùng khi tenant tự kéo** (`02` §5.8 "không sinh trùng"): mỗi hoá đơn một thông báo. `ref_code` NULL ở mọi loại khác nên không bị ràng |
| 84 | `notifications` | `(user_id, is_read, created_at)` | B-tree | Đếm chưa đọc **mỗi 60 giây** (ADR-11) và danh sách SCR-07 sắp mới nhất. Thay chỉ mục khoá ngoại `user_id` |
| 85 | `tenant_audit_logs` | `(created_at)` | B-tree | SCR-38 lọc thời gian; dọn nhật ký > 12 tháng (NFR-42) |
| 86 | `tenant_audit_logs` | `(actor_user_id, created_at)` | B-tree | SCR-38 lọc theo người; FR-79. Thay chỉ mục khoá ngoại `actor_user_id` |
| 87 | `tenant_audit_logs` | `(action, created_at)` | B-tree | SCR-38 lọc theo loại thao tác |
| 88 | `knowledge_documents` | `(status, created_at)` | B-tree | SCR-61 lọc trạng thái, sắp mới nhất; số liệu đầu trang theo trạng thái |
| 89 | `knowledge_documents` | `(scope_dept_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 90 | `knowledge_documents` | `(scope_role_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 91 | `knowledge_documents` | `(active_file_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 92 | `knowledge_documents` | `(uploaded_by)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 93 | `chat_sessions` | `(user_id, updated_at)` | B-tree | SCR-64 danh sách phiên của tôi, mới nhất trên cùng. Thay chỉ mục khoá ngoại `user_id` |
| 94 | `chat_messages` | `(session_id, created_at)` | B-tree | SCR-64 nạp lô 50 tin mới nhất trước (EP-11-17), tải tin cũ hơn khi cuộn. Thay chỉ mục khoá ngoại `session_id` |
| 95 | `chat_messages` | `(reply_to_message_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 96 | `knowledge_files` | `(document_id, generation)` | UNIQUE nhiều cột | Một thế hệ mỗi số; cũng là chỉ mục đọc tệp của tài liệu |
| 97 | `knowledge_files` | `(pending_document_id)` | UNIQUE | Không cho hai tệp chưa dùng được cùng một tài liệu |
| 98 | `knowledge_files` | `(status, next_attempt_at)` | B-tree | Nhận việc `FOR UPDATE SKIP LOCKED` và bộ quét bù mỗi 2 phút (RAD-07); SCR-61 lọc giai đoạn |
| 99 | `knowledge_files` | `(uploaded_by)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 100 | `knowledge_chunks` | `(file_id, seq)` | UNIQUE nhiều cột | SCR-67 danh sách đoạn theo thứ tự; tra đoạn theo số khi mở nguồn trích dẫn |
| 101 | `knowledge_chunks` | `embedding vector_cosine_ops` | HNSW | Tìm theo nghĩa top-20 (`02` §5.9). Truy vấn bật `hnsw.iterative_scan` để bộ lọc phạm vi không làm hụt kết quả |
| 102 | `knowledge_chunks` | `search_text` | GIN | Tìm theo từ khoá top-20 của tìm kiếm lai, hợp nhất bằng RRF (`02` §5.9) |
| 103 | `knowledge_index_runs` | `(file_id, started_at)` | UNIQUE nhiều cột | SCR-67 lịch sử mới nhất trước; một tệp không có hai lần thử bắt đầu cùng lúc |
| 104 | `llm_usage_logs` | `(created_at)` | B-tree | SCR-69 tổng token và lượt theo ngày của một tháng |
| 105 | `llm_usage_logs` | `(operation, created_at)` | B-tree | SCR-69 token trung bình mỗi lượt hỏi (NFR-60) |
| 106 | `llm_usage_logs` | `(user_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 107 | `llm_usage_logs` | `(chat_message_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |
| 108 | `llm_usage_logs` | `(file_id)` | B-tree khoá ngoại | Kiểm khoá ngoại khi xoá hoặc sửa dòng cha, nối bảng — PostgreSQL không tự tạo |

## 6.3. Cố ý không tạo

| Truy vấn | Vì sao không có chỉ mục |
|---|---|
| Tìm nhân viên theo tên ở SCR-35 (`LIKE '%hương%'`) | B-tree không dùng được cho `%…%`. ≤ 500 dòng mỗi tenant → quét toàn bảng dưới 1 ms. Tìm theo `username`, `email` đã có UNIQUE |
| Giải ứng viên `RANK_THRESHOLD` (`positions.rank_level <= ?`) | Bảng chức danh vài chục dòng |
| Lọc tài liệu tri thức theo `scope_type` | Vài trăm tài liệu mỗi tenant; phạm vi được đọc tính thành danh sách tệp rồi lọc ngay trên lượt quét đoạn (§6.4 dòng 19) |
| Chỉ mục HNSW **riêng theo phạm vi** hoặc theo phiên bản mô hình | Một chỉ mục HNSW cho cả bảng là đủ: tập đoạn được phép thường nhỏ thì PostgreSQL lọc trước rồi tính khoảng cách chính xác; tập rộng thì đi HNSW có quét lặp (§6.4 dòng 19–21) |
| Chỉ mục toàn văn trên `ticket_field_values` | FR-48 tìm theo mã đơn **và nội dung trường** (`07` §12.2 tham số `q`) — làm bằng `LIKE` trên `ticket_field_values.field_value` trong phạm vi đơn người xem được thấy, không cần GIN ở ≤ 2.001 đơn. Đo ở §6.4. Khi cần thì thêm chỉ mục `pg_trgm` (`03` §3.3) |

## 6.4. Kiểm chứng bằng `EXPLAIN` trên bộ dữ liệu chuẩn — PostgreSQL 18.6

**Môi trường:** ảnh của cụm `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` *(PostgreSQL 18.6, pgvector 0.8.7)*, container giới hạn **2 vCPU / 3 GB** — sát môi trường chuẩn `01` §7.0. **Master** 5 tenant, 20.000 dòng nhật ký nền tảng, 1.825 bản ghi sao lưu. **Tenant** An Phát: **50 người dùng, 2.001 đơn trải 12 tháng** *(khoảng 55% đã duyệt, 20% đang chờ, còn lại bị từ chối, nháp, chờ hiệu chỉnh, đã huỷ, đã thu hồi)*, 3.798 bước, 5.041 dòng nhật ký phê duyệt, 4.483 thông báo, 42 uỷ quyền, 183 đề nghị; cộng **30 tài liệu tri thức với 19.980 đoạn véc-tơ 768 chiều** — đúng quy mô `NFR-55` — chia đều ba loại phạm vi. Véc-tơ sinh ngẫu nhiên tất định: trường hợp **xấu nhất** cho HNSW, vì véc-tơ thật của văn bản có cụm rõ hơn. Bốn tenant còn lại cùng cấu trúc và mỗi tenant một cơ sở dữ liệu riêng, nên kế hoạch truy vấn đo trên một tenant là đại diện. Dữ liệu sinh bằng kịch bản có seed cố định — chạy lại cho cùng kết quả; `ANALYZE` trước khi đo; mỗi truy vấn chạy hai lần, lấy lần sau.

**Nạp 19.980 đoạn và dựng HNSW mất 108 giây**; chỉ mục HNSW 78 MB, cả bảng `knowledge_chunks` 168 MB.

| # | Truy vấn | Chỉ mục PostgreSQL chọn | Kiểu quét | Dòng ước tính | Thời gian (ms) | Khi cấm quét tuần tự |
|---|---|---|---|---:|---:|---|
| 1 | Tenant tự kéo hoá đơn chưa báo (BR-88, `02` §5.8) | *quét tuần tự* | Seq Scan | 1 | 0,04 | `ix_invoices_tenant_status` · 0,06 |
| 2 | Đếm thông báo chưa đọc mỗi 60 giây (ADR-11) | `ix_notifications_user_read_created` | Index Only Scan | 37 | 0,11 | |
| 3 | FR-61 quét bước quá hạn | `ix_ticket_steps_status_due` | Bitmap | 454 | 0,27 | |
| 4 | Cân tải — đếm việc tồn của một người (`02` §5.3) | `ix_ticket_steps_assignee_status` | Index Only Scan | 76 | 0,17 | |
| 5 | Tra uỷ quyền mỗi lần giao việc (`02` §5.4) | *quét tuần tự* | Seq Scan | 1 | 0,04 | `ix_approval_delegations_from_active` · 0,14 |
| 6 | Cân tải — phá hoà bằng lần giao gần nhất | `ix_ticket_steps_assignee_started` | Index Only Scan | 659 | 0,28 | |
| 7 | SCR-53 tab *Chờ tôi xử lý*, sắp theo hạn | `ix_ticket_steps_assignee_status` · *sắp xếp thêm* | Bitmap | 49 | 0,63 | |
| 8 | SCR-53 tab *Đơn của tôi*, lọc một trạng thái | `ix_tickets_creator_status_created` · *sắp xếp thêm* | Bitmap | 13 | 0,20 | |
| 9 | SCR-53 tab *Đơn của tôi*, mọi trạng thái | `ix_tickets_creator_status_created` · *sắp xếp thêm* | Bitmap | 61 | 0,19 | |
| 10 | SCR-59 báo cáo theo quý | `ix_tickets_status_submitted` | Index Only Scan | 759 | 0,33 | |
| 11 | SCR-07 danh sách thông báo, mới nhất trước | `ix_notifications_user_read_created` · *sắp xếp thêm* | Bitmap | 372 | 0,62 | |
| 12 | Nạp tập quyền mỗi yêu cầu (ADR-19) | *quét tuần tự* | Seq Scan | 1 | 0,20 | `uq_user_roles_user_role` · 0,23 |
| 13 | SCR-54 dòng thời gian một đơn | `ix_ticket_approval_logs_ticket_date` | Index Scan | 3 | 0,07 | |
| 14 | SCR-56 đề nghị chờ quyết định | *quét tuần tự* | Seq Scan | 37 | 0,08 | `ix_ticket_transfer_requests_status_created` · 0,10 |
| 15 | SCR-23 bảy bản sao lưu gần nhất | `ix_tenant_backups_tenant_status_started` | Index Scan | 7 | 0,06 | |
| 16 | SCR-24 nhật ký một doanh nghiệp trong tháng | `ix_system_audit_logs_tenant_created` | Index Scan | 160 | 0,22 | |
| 17 | SCR-60 thời gian xử lý theo khoảng `completed_at` (`07` EP-10-09) | *không có chỉ mục riêng* | Seq Scan | 174 | 0,42 | |
| 18 | SCR-53 tìm theo mã đơn **và nội dung trường** — FR-48, `07` §12.2 `q` | `ix_tickets_creator_status_created` · *sắp xếp thêm* | Bitmap | 61 | 0,83 | |
| 19 | **Tìm theo nghĩa top-20, lọc phạm vi đọc** — người hỏi được đọc ~30% kho (`02` §5.9) | `uq_knowledge_chunks_file_seq` — lọc tệp được phép, tính khoảng cách chính xác · *sắp xếp* | Bitmap | 5.719 | 80,86 | |
| 20 | Cùng câu, buộc tìm chính xác — mốc so sánh | `uq_knowledge_chunks_file_seq` · *sắp xếp* | Bitmap | 5.719 | 56,24 | |
| 21 | **Tìm theo nghĩa top-20, không lọc phạm vi** — người có `KNOWLEDGE_MANAGE` | *quét tuần tự* · *sắp xếp* | Seq Scan | 19.890 | 81,70 | `ix_knowledge_chunks_embedding` (HNSW, quét lặp) · **12,41** |
| 22 | Tìm từ khoá top-20 của tìm kiếm lai, *"nghi phep nam"* khớp *"nghỉ phép năm"* | `ix_knowledge_chunks_search_text` | Bitmap | 1 | 3,07 | |
| 23 | Nhận việc đánh chỉ mục `FOR UPDATE SKIP LOCKED` (RAD-07) | *quét tuần tự* | Seq Scan | 5 | 0,11 | `ix_knowledge_files_status_next` · 0,07 |

**Kết luận.**
- **17 truy vấn nghiệp vụ nóng (1–16, 18) chậm nhất 0,83 ms.** Năm truy vấn trên bảng vài chục dòng *(1, 5, 12, 14, 23)* được PostgreSQL chọn **quét tuần tự** — đúng, vì đọc vài chục dòng rẻ hơn tra chỉ mục. Cột cuối chứng minh chỉ mục thiết kế **dùng được** khi bảng lớn lên: cấm quét tuần tự thì cả năm đều đi đúng chỉ mục, dưới 0,25 ms.
- **Tìm theo nghĩa ở 19.980 đoạn chậm nhất 82 ms** — dưới xa ngưỡng 1 giây của `NFR-55`. Khi người hỏi chỉ được đọc một phần kho *(dòng 19)*, PostgreSQL **lọc theo danh sách tệp được phép trước, rồi tính khoảng cách chính xác** trên phần còn lại — đúng *"lọc trước khi xếp hạng"* (BR-92) và không mất kết quả nào. Khi tập được phép rộng *(dòng 21)*, HNSW có quét lặp nhanh gấp 6,6 lần quét tuần tự nhưng bộ lập kế hoạch vẫn chọn quét tuần tự — `rag-service` đặt `SET LOCAL enable_seqscan = off` cho câu tìm của người có `KNOWLEDGE_MANAGE`, và kiểm lại khi đo bằng véc-tơ thật (`rag-decisions.md` §9 việc 8).
- Dòng 17 quét cả bảng `tickets` nhưng 2.001 dòng chỉ mất 0,42 ms nên **chưa thêm chỉ mục** theo `completed_at`.

> **Năm truy vấn còn sắp xếp thêm** *(dòng 7, 8, 9, 11, 18)* vì cột sắp xếp không nằm ngay sau cột lọc trong chỉ mục. **Cố ý chưa thêm chỉ mục:** số dòng phải sắp nhỏ và mỗi truy vấn dưới 1 ms. Nếu đo tải ở Giai đoạn 4 thấy chậm, ứng viên đầu tiên là `notifications (user_id, created_at)` cho SCR-07, vì bảng thông báo là bảng duy nhất tăng không giới hạn theo thời gian.
>
> **Tải đồng thời** theo các NFR hiệu năng đo bằng k6 khi có ứng dụng chạy thật, ở Giai đoạn 4 (`03` §3.6).

---

# 7. BẢNG → MODULE

Mỗi bảng thuộc đúng một module sở hữu; phân bổ 45 bảng cho các module ở `05` §7.1, trách nhiệm và giao diện công khai của từng module ở `05` §2. Module sở hữu của từng bảng cũng ghi ở đầu mỗi bảng tại §3. Ba module **không sở hữu bảng nào**: MOD-01 Tenancy *(cơ chế thuần)*, MOD-04 Auth *(chính sách, đọc ghi `users` và `system_admins` qua dịch vụ hẹp)*, MOD-10 Report *(chỉ đọc)*.

---

# 8. MA TRẬN CRUD

**C** tạo · **R** đọc · **U** sửa · **D** xoá. Bảng Master in *nghiêng*. Mỗi dòng là một màn hình, kể cả popup của nó; khối cuối là 14 FR xử lý nền của `02` §17.2 cộng sáu tác vụ nền không gắn FR.

## 8.1. Phạm vi nền tảng — Master DB

| Màn hình | C | R | U | D |
|---|---|---|---|---|
| **SCR-01** Đăng nhập nền tảng | *system_audit_logs* | *system_admins* | *system_admins* | — |
| **SCR-03, 04** Quên và đặt lại mật khẩu *(cả hai phạm vi)* | — | *system_admins*, users | *system_admins*, users *(reset_token_hash)* | — |
| **SCR-05** Đổi mật khẩu *(cả hai phạm vi)* | *system_audit_logs*, tenant_audit_logs | *system_admins*, users | *system_admins*, users | — |
| **SCR-09** Trạng thái hệ thống | — | *tenants*, *service_packages* | — | — |
| **SCR-10** Bảng điều khiển nền tảng | — | *tenants*, *invoices*, *tenant_usages*, *service_packages* | — | — |
| **SCR-11, 12** Gói dịch vụ | *service_packages*, *system_audit_logs* | *service_packages*, *tenants* | *service_packages* | *service_packages* *(chỉ gói chưa có hợp đồng — BR-03)* |
| **SCR-13** Danh sách doanh nghiệp | *system_audit_logs* | *tenants*, *service_packages* | *tenants* | — |
| **SCR-14** Khởi tạo doanh nghiệp | *tenants*, *tenant_subscriptions*, *system_audit_logs* · **cả Tenant DB mới**: mọi bảng qua V1, V2, cộng departments *(gốc)*, users *(quản trị đầu tiên)*, user_roles | *service_packages* | *tenants* *(trạng thái, schema_version)* | — |
| **SCR-15** Chi tiết doanh nghiệp | *system_audit_logs* · **Cả Tenant DB** *(chạy lại khởi tạo — SCR-15-M2)* | *tenants*, *tenant_subscriptions*, *tenant_usages*, *invoices* | *tenants* | **Cả Tenant DB** *(xoá dữ liệu sau 90 ngày — `DROP DATABASE`)* |
| **SCR-16** Hợp đồng, gia hạn, đổi gói | *tenant_subscriptions*, *system_audit_logs* | *tenant_subscriptions*, *service_packages* | *tenant_subscriptions*, *tenants* | — |
| **SCR-17** Danh sách hoá đơn | *invoices*, *system_audit_logs* | *invoices*, *tenants* | *invoices* *(huỷ)* | — |
| **SCR-18** Chi tiết hoá đơn và giao dịch | *system_audit_logs* | *invoices*, *payment_transactions* | *payment_transactions*, *invoices*, *tenants* *(đối soát tay)* | — |
| **SCR-19** Trang thanh toán | *payment_transactions* | *invoices* | *invoices* *(PROCESSING)*, *payment_transactions* *(đóng giao dịch quá hạn → FAILED)* | — |
| **SCR-20** Kết quả thanh toán | — | *payment_transactions*, *invoices* | — | — |
| **SCR-21** Giám sát tài nguyên | — | *tenant_usages* *(cả `knowledge_chunk_count`)*, *service_packages*, *tenants* | — | — |
| **SCR-22** Nâng cấp cấu trúc | *tenant_schema_upgrades*, *system_audit_logs* · Tenant DB: bảng theo migration | *tenants*, *tenant_schema_upgrades* | *tenant_schema_upgrades*, *tenants* *(schema_version)* | — |
| **SCR-23** Sao lưu và phục hồi | *tenant_backups*, *system_audit_logs* | *tenants*, *tenant_backups* | *tenant_backups* · **Tenant DB bị ghi đè khi phục hồi** | — |
| **SCR-24** Nhật ký nền tảng | — | *system_audit_logs*, *system_admins*, *tenants* | — | — |
| **SCR-25** Tài khoản quản trị nền tảng | *system_admins*, *system_audit_logs* | *system_admins* | *system_admins* | — |
| **SCR-26** Báo cáo doanh thu | — | *invoices*, *payment_transactions*, *tenants*, *service_packages* | — | — |
| **SCR-27** Báo cáo tăng trưởng | — | *tenants*, *tenant_subscriptions* | — | — |
| **SCR-28** Kiểm chứng cô lập | — | *tenants* · Tenant DB đang phục vụ *(chỉ đọc)* | — | — |

## 8.2. Phạm vi tenant — Tenant DB

| Màn hình | C | R | U | D |
|---|---|---|---|---|
| **SCR-02** Đăng nhập tenant | tenant_audit_logs | *tenants* · tenant_settings, users, user_roles, role_permissions, permissions | users *(bộ đếm sai, last_login_at)* | — |
| **SCR-06** Hồ sơ cá nhân | — | users, departments, positions | users *(điện thoại, ảnh, ngôn ngữ, privacy_notice_ack_at)* | — |
| **SCR-07** Trung tâm thông báo | — | notifications | notifications *(is_read)* | — |
| **SCR-08** Khung ứng dụng | *system_audit_logs*, tenant_audit_logs *(đăng xuất `LOGOUT` — FR-14)* | tenant_settings, users, user_roles, role_permissions, notifications · *service_packages* | — | — |
| **SCR-29** Bảng điều khiển tenant | — | tickets, ticket_steps, notifications, ticket_transfer_requests, ticket_cancel_requests | — | — |
| **SCR-30** Cấp tổ chức | org_levels, tenant_audit_logs | org_levels | org_levels | org_levels |
| **SCR-31** Sơ đồ tổ chức | departments, tenant_audit_logs | departments, org_levels, users | departments | departments |
| **SCR-32** Chức danh | positions, position_roles | positions, position_roles, roles | positions | positions, position_roles |
| **SCR-33** Danh sách vai trò | — | roles, user_roles | — | roles |
| **SCR-34** Cấu hình vai trò | roles, role_permissions, tenant_audit_logs | roles, permissions, role_permissions | roles | role_permissions |
| **SCR-35** Danh sách nhân viên | tenant_audit_logs | users, departments, positions | users *(khoá `LOCKED`, mở khoá)* | — |
| **SCR-36** Hồ sơ nhân viên *(kể cả M1 → M5)* | users, user_roles, notifications, tenant_audit_logs | users, position_roles, roles · **FR-79 xuất**: tickets, ticket_approval_logs, notifications, chat_sessions, chat_messages, ticket_transfer_requests, ticket_cancel_requests | users *(hồ sơ, đặt lại mật khẩu, **ẩn danh tại chỗ** FR-79)* | user_roles |
| **SCR-37** Nhận diện doanh nghiệp | tenant_audit_logs | tenant_settings | tenant_settings | — |
| **SCR-38** Nhật ký tenant | — | tenant_audit_logs, users | — | — |
| **SCR-39** Danh mục lĩnh vực | form_categories | form_categories | form_categories | form_categories |
| **SCR-40** Danh sách mẫu đơn *(xuất bản, thu hồi, nhân bản)* | form_templates, form_fields, validation_rules, tenant_audit_logs | form_templates, form_categories | form_templates *(status, archived_at, archive_reason)* | form_templates *(chỉ bản nháp)* |
| **SCR-41** Thông tin chung mẫu đơn | form_templates | form_templates, workflows, form_categories | form_templates | — |
| **SCR-42** Trình dựng bố cục | form_templates *(bản nháp phiên bản mới khi sửa bản đang dùng — BR-31)*, form_fields, validation_rules | form_fields, validation_rules | form_templates, form_fields, validation_rules | form_fields, validation_rules |
| **SCR-43** Xem trước | — | form_templates, form_fields, validation_rules | — | — |
| **SCR-44** Lịch sử phiên bản | form_templates, form_fields, validation_rules *(khôi phục phiên bản cũ thành bản nháp)* | form_templates, tickets *(đếm)* | — | — |
| **SCR-45** Danh sách quy trình | workflows, workflow_steps, workflow_step_conditions *(nhân bản)* | workflows | workflows | workflows *(chỉ bản nháp chưa gán)* |
| **SCR-46** Danh sách bước *(kể cả M1 kiểm hợp lệ)* | workflow_steps, tenant_audit_logs | workflows, workflow_steps, workflow_step_conditions | workflow_steps, workflows *(xuất bản)* | workflow_steps |
| **SCR-47** Chi tiết bước | — | workflow_steps, users, roles, departments, positions | workflow_steps | — |
| **SCR-48** Điều kiện áp dụng | workflow_step_conditions | workflow_step_conditions, form_fields | workflow_step_conditions | workflow_step_conditions |
| **SCR-49** Sơ đồ quy trình | — | workflows, workflow_steps, workflow_step_conditions | — | — |
| **SCR-51** Chọn mẫu đơn | — | form_templates, form_categories | — | — |
| **SCR-52** Soạn và gửi đơn | tickets, ticket_field_values, ticket_attachments · **khi gửi**: ticket_steps, ticket_approval_logs, notifications, code_sequences | form_templates, form_fields, validation_rules, workflow_steps, workflow_step_conditions, users, departments, positions, user_roles, approval_delegations · knowledge_documents, knowledge_chunks *(khối tài liệu liên quan — FR-81)* | tickets, ticket_field_values, code_sequences, workflow_steps *(last_assigned_user_id)* | tickets, ticket_field_values, ticket_attachments *(chỉ nháp)* |
| **SCR-53** Danh sách đơn | — | tickets, ticket_steps, form_templates, users, ticket_approval_logs *(tab "liên quan")* | — | — |
| **SCR-54** Chi tiết đơn *(kể cả M1 → M8)* | ticket_steps *(chuyển tiếp)*, ticket_approval_logs, notifications, ticket_attachments, ticket_transfer_requests, ticket_cancel_requests | tickets, ticket_steps, ticket_field_values, ticket_approval_logs, ticket_attachments, form_fields · knowledge_documents, knowledge_chunks *(tài liệu liên quan — FR-81)* | tickets, ticket_steps | ticket_steps *(thu hồi)*, ticket_transfer_requests *(thu hồi — xoá đề nghị của bước bị xoá)*, ticket_attachments *(gỡ tệp)* |
| **SCR-55** Hiệu chỉnh và gửi lại | ticket_steps, ticket_attachments, ticket_approval_logs, notifications, ticket_field_values | tickets, ticket_field_values, ticket_approval_logs, ticket_steps | tickets *(kể cả tự huỷ → CANCELLED)*, ticket_field_values, ticket_steps *(tự huỷ → SKIPPED)* | ticket_steps *(WAITING sinh từ quy tắc)*, ticket_attachments, ticket_field_values |
| **SCR-56** Đề nghị chờ tôi quyết định *(M1, M2)* | ticket_approval_logs, notifications | ticket_transfer_requests, ticket_cancel_requests, tickets, ticket_steps, users | ticket_transfer_requests, ticket_cancel_requests, ticket_steps, tickets | — |
| **SCR-57** Uỷ quyền | approval_delegations, notifications | approval_delegations, users | approval_delegations | approval_delegations *(sắp tới, chưa phát sinh bước)* |
| **SCR-58** Hàng đợi việc chung | ticket_approval_logs *(CLAIM)* | ticket_steps, workflow_steps, tickets | ticket_steps *(nhận việc)* | — |
| **SCR-59** Báo cáo đơn theo đơn vị | — | tickets, departments, form_templates, form_categories | — | — |
| **SCR-60** Báo cáo thời gian xử lý | — | tickets, ticket_steps, ticket_approval_logs | — | — |
| **SCR-61** Kho tri thức | knowledge_files *(thay tệp)* | knowledge_documents, knowledge_files, knowledge_chunks *(đếm cờ nghi vấn)*, users · *tenant_usages*, *service_packages* | knowledge_documents *(phạm vi)*, knowledge_files *(xử lý lại)* | knowledge_documents *(kéo theo tệp, đoạn, lịch sử — BR-96)* |
| **SCR-62** Tải lên và phân quyền | knowledge_documents, knowledge_files | knowledge_documents, knowledge_files, departments, roles · *service_packages* | — | — |
| **SCR-63** Khoá mô hình ngôn ngữ | tenant_audit_logs, llm_usage_logs *(gửi thử khoá)* | tenant_settings · *tenant_usages* | tenant_settings | — |
| **SCR-64** Hỏi đáp trợ lý ảo *(kể cả M1 xem nguồn)* | chat_sessions, chat_messages, llm_usage_logs, tenant_audit_logs *(`LLM_KEY_INVALID`)* | chat_sessions, chat_messages, knowledge_documents, knowledge_files, knowledge_chunks, tenant_settings, user_roles, position_roles, departments · tickets, ticket_steps *(qua dịch vụ đã áp quyền — FR-72)* | chat_messages *(rating)*, chat_sessions · *tenant_usages* *(ai_call_count — BR-88)* | chat_sessions, chat_messages *(xoá phiên — tin nhắn xoá dây chuyền)* |
| **SCR-65** Nhập nhân viên hàng loạt | users, user_roles, notifications, tenant_audit_logs | departments, positions, users | — | — |
| **SCR-66** Hợp đồng và hoá đơn của doanh nghiệp | — | *tenants*, *tenant_subscriptions*, *invoices*, *service_packages* · **chỉ đọc Master DB, lọc cứng theo mã tenant trong mã thông báo** (`07` §1.9) | — | — |
| **SCR-67** Chi tiết tài liệu tri thức | knowledge_files *(thay tệp)* | knowledge_documents, knowledge_files, knowledge_index_runs, knowledge_chunks *(danh sách đoạn)*, users | knowledge_documents, knowledge_files *(xử lý lại)* | knowledge_documents |
| **SCR-68** Lịch sử hỏi đáp | — | chat_sessions, chat_messages | chat_sessions *(đổi tên)* | chat_sessions, chat_messages |
| **SCR-69** Mức dùng trợ lý và hạn mức tri thức | — | knowledge_documents, knowledge_files, llm_usage_logs, tenant_settings · *tenant_usages*, *service_packages* | — | — |

## 8.3. Xử lý nền — 14 FR của `02` §17.2 và sáu tác vụ không gắn FR

| Xử lý | C | R | U | D |
|---|---|---|---|---|
| **FR-14** Đăng xuất | *system_audit_logs*, tenant_audit_logs *(`LOGOUT` — FR-14 kịch bản 2)* | — | — | — |
| **FR-18** Chống dò mật khẩu | — | users, *system_admins* | users, *system_admins* *(failed_login_attempts, locked_until)* | — |
| **FR-28** Kiểm quyền mỗi yêu cầu | — | user_roles, role_permissions, permissions *(qua bộ đệm — ADR-19)* | — | — |
| **FR-35** Sinh phiên bản mẫu đơn | form_templates, form_fields, validation_rules | form_templates | form_templates *(bản cũ → ARCHIVED / SUPERSEDED)* | — |
| **FR-42** Kiểm hợp lệ quy trình | — | workflow_steps, workflow_step_conditions | — | — |
| **FR-45** Sinh danh sách bước | ticket_steps | workflow_steps, workflow_step_conditions, ticket_field_values, form_fields | — | — |
| **FR-46** Chọn người xử lý | — | users, departments, positions, user_roles, approval_delegations, ticket_steps | workflow_steps *(con trỏ xoay vòng, khoá dòng)*, ticket_steps | — |
| **FR-51** Chuyển bước, kết thúc đơn | notifications | ticket_steps | ticket_steps, tickets | — |
| **FR-60** Thư theo mốc | — | notifications | notifications *(email_sent)* | — |
| *Gửi lại thư lỗi* (BR-70, FR-60 kịch bản 3) | — | notifications *(email_sent = FALSE, 24 giờ)* | notifications *(email_sent)* | — |
| **FR-61** Cảnh báo quá hạn | notifications | ticket_steps, tickets | — | — |
| **FR-72** Bốn hàm tra cứu của trợ lý | — | tickets, ticket_steps, ticket_approval_logs, departments | — | — |
| **FR-74** Kiểm hạn mức | — | *service_packages* · users, departments, form_templates, tickets, ticket_attachments, knowledge_files, knowledge_documents *(chunk_count)*, chat_messages *(đếm)* | *tenant_usages* | — |
| **FR-75** Bật tắt mô-đun | — | *service_packages* *(features_json)* | — | — |
| **FR-86** Đánh chỉ mục tài liệu chạy nền | knowledge_chunks, knowledge_index_runs, llm_usage_logs | knowledge_files, knowledge_documents, tenant_settings *(khoá riêng)* · *service_packages* *(trần số đoạn)* | knowledge_files *(trạng thái, giai đoạn, lần thử)*, knowledge_documents *(active_file_id, chunk_count)*, knowledge_index_runs · *tenant_usages* *(knowledge_chunk_count)* | knowledge_files *(tệp cũ khi kích hoạt — đoạn xoá theo)* |
| *Tenant tự kéo* (BR-88) | notifications | *invoices* | — | — |
| *Sao lưu hằng ngày* (NFR-41) | *tenant_backups* | *tenants* | *tenant_backups* *(PURGED)* | tệp bản sao cũ |
| *Dọn nhật ký > 12 tháng* (NFR-42) | *system_audit_logs*, tenant_audit_logs *(dòng `LOG_PURGE`)* | — | — | *system_audit_logs*, tenant_audit_logs *(trừ bốn loại giữ vĩnh viễn — §5.12)*, llm_usage_logs |
| *Chuyển kỳ hợp đồng tới hạn* *(`07` §7.3)* | — | *tenant_subscriptions* | *tenant_subscriptions* *(→ ACTIVE, EXPIRED)*, *tenants* *(package_id khi hạ gói)* | — |
| *Xử lý việc dở dang lúc khởi động* *(`04` §8.1)* | — | *tenants*, *tenant_schema_upgrades*, *tenant_backups* · knowledge_files | *tenants* *(→ PROVISION_FAILED)*, *tenant_schema_upgrades*, *tenant_backups* *(→ FAILED)*, knowledge_files *(`PROCESSING` → `UPLOADED`: xếp lại hàng, không chuyển lỗi — RAD-07)* | — |

## 8.4. Phép kiểm bao phủ

- **Màn hình:** 68/68 — 22 ở §8.1 *(gộp 03, 04 và 11, 12 thành một dòng)* + 44 ở §8.2 = 66 dòng phủ 68 mã.
- **Mọi bảng có ít nhất một nơi tạo và một nơi đọc** — đã dò từng bảng trong 45 bảng. Bảng chỉ seed tạo: `permissions` *(V2 migration)*; bảng tạo bởi xử lý nền: `code_sequences`, `tenant_usages`, `tenant_backups` *(cũng có SCR-23)*, `knowledge_chunks`, `knowledge_index_runs` *(FR-86)*.
- **Không bảng nào bị bỏ rơi** — bảng không có chức năng nào đọc sẽ là dấu hiệu thừa, và không có trường hợp nào như vậy.

---

# 9. DỮ LIỆU SEED

## 9.1. Ba lớp seed

| Lớp | Nơi đặt | Chạy ở | Nội dung |
|---|---|---|---|
| **Danh mục cố định** | `db/migration/master/V2__seed_packages.sql` · `db/migration/tenant/V2__seed_catalog.sql` | **Mọi môi trường**, là migration Flyway bình thường | 3 gói dịch vụ · 38 quyền · 3 vai trò mẫu và tổ hợp quyền · cấp tổ chức mặc định · 1 dòng `tenant_settings` |
| **Dữ liệu chạy lúc khởi tạo** | Mã Java — `ProvisioningService` | Mỗi lần tạo tenant (FR-02) | Đơn vị gốc mang tên doanh nghiệp · tài khoản quản trị đầu tiên *(mật khẩu ngẫu nhiên, băm BCrypt, gửi MAIL-01)* · gán vai trò `TENANT_ADMIN` |
| **Dữ liệu demo** | `db/seed/dev/*.sql` — **không** nằm trong đường dẫn Flyway của production | **Chỉ hồ sơ `dev`** | 3 tenant của `01` Phụ lục F · 4 quy trình mẫu của Phụ lục E · người dùng demo · một đơn đã gửi (NFR-52) |

**Tài khoản System Admin đầu tiên không nằm trong migration** — `org-service` tạo lúc khởi động từ `SFLOW_ADMIN_USERNAME` / `SFLOW_ADMIN_PASSWORD` rồi băm BCrypt, **chỉ khi bảng `system_admins` đang rỗng**. Mật khẩu không bao giờ nằm trong kho mã (NFR-15). Seed demo đọc băm mật khẩu từ hai tham số phiên `sflow.admin_hash`, `sflow.demo_hash` do kịch bản nạp dev đặt lúc chạy (`SET sflow.demo_hash = '…'`); nếu thiếu, giá trị dự phòng là một chuỗi **không phải băm của mật khẩu nào** nên không đăng nhập được — an toàn theo mặc định.

## 9.2. Danh mục cố định của mỗi tenant — `V2__seed_catalog.sql`

```sql
-- db/migration/tenant/V2__seed_catalog.sql
-- Danh mục CỐ ĐỊNH nạp cho MỌI tenant, ở mọi môi trường (FR-02 bước 9–10, RB-11, BR-26)
-- Không chứa dữ liệu riêng của doanh nghiệp nào. Đơn vị gốc và tài khoản quản trị đầu tiên
-- do ProvisioningService tạo lúc chạy vì mang tên và email của từng doanh nghiệp.

-- 38 quyền — 01-requirements.md Phụ lục A.1
INSERT INTO permissions (perm_code, perm_name, module) VALUES
('ORG_VIEW', 'Xem cây tổ chức; xuất sơ đồ tổ chức', 'ORGANIZATION'),
('ORG_EDIT', 'Thêm, sửa, xoá đơn vị', 'ORGANIZATION'),
('ORG_LEVEL_EDIT', 'Định nghĩa cấp tổ chức', 'ORGANIZATION'),
('POSITION_VIEW', 'Xem danh mục chức danh', 'ORGANIZATION'),
('POSITION_EDIT', 'Quản lý chức danh', 'ORGANIZATION'),
('USER_VIEW', 'Xem danh sách nhân viên', 'PERSONNEL'),
('USER_CREATE', 'Tạo tài khoản; nhập nhân viên hàng loạt', 'PERSONNEL'),
('USER_EDIT', 'Sửa hồ sơ; xuất và ẩn danh dữ liệu cá nhân', 'PERSONNEL'),
('USER_LOCK', 'Khoá, mở khoá tài khoản', 'PERSONNEL'),
('USER_RESET_PASSWORD', 'Đặt lại mật khẩu cho nhân viên', 'PERSONNEL'),
('ROLE_VIEW', 'Xem vai trò và tập quyền', 'AUTHORIZATION'),
('ROLE_EDIT', 'Tạo, sửa vai trò; gán vai trò', 'AUTHORIZATION'),
('CATEGORY_EDIT', 'Quản lý danh mục lĩnh vực', 'FORM'),
('FORM_VIEW', 'Xem và xem trước mẫu đơn', 'FORM'),
('FORM_CREATE', 'Tạo và nhân bản mẫu đơn', 'FORM'),
('FORM_EDIT', 'Sửa mẫu đơn, bố cục, ràng buộc, gán quy trình', 'FORM'),
('FORM_PUBLISH', 'Xuất bản mẫu đơn', 'FORM'),
('FORM_ARCHIVE', 'Lưu trữ, thu hồi mẫu đơn', 'FORM'),
('WORKFLOW_VIEW', 'Xem quy trình', 'WORKFLOW'),
('WORKFLOW_EDIT', 'Tạo, sửa quy trình và các bước', 'WORKFLOW'),
('WORKFLOW_PUBLISH', 'Xuất bản quy trình', 'WORKFLOW'),
('ASSIGNMENT_RULE_EDIT', 'Cấu hình luật chọn của bước', 'WORKFLOW'),
('TICKET_CREATE', 'Tạo, gửi, thu hồi, hiệu chỉnh đơn; đính kèm tệp', 'TICKET'),
('TICKET_VIEW_OWN', 'Xem đơn của chính mình', 'TICKET'),
('TICKET_VIEW_DEPT', 'Xem đơn của đơn vị mình phụ trách', 'TICKET'),
('TICKET_VIEW_ALL', 'Xem toàn bộ đơn trong tenant', 'TICKET'),
('TICKET_APPROVE', 'Duyệt, từ chối, yêu cầu hiệu chỉnh', 'TICKET'),
('TICKET_PROCESS', 'Thực hiện bước xử lý', 'TICKET'),
('TICKET_FORWARD', 'Chuyển tiếp, trình cấp trên', 'TICKET'),
('TICKET_REASSIGN', 'Ghi đè người xử lý; quyết định đề nghị chuyển việc', 'TICKET'),
('TICKET_CANCEL', 'Huỷ đơn', 'TICKET'),
('DELEGATION_MANAGE', 'Thiết lập uỷ quyền phê duyệt', 'TICKET'),
('REPORT_VIEW', 'Xem báo cáo', 'REPORT'),
('REPORT_EXPORT', 'Xuất báo cáo ra tệp', 'REPORT'),
('KNOWLEDGE_MANAGE', 'Quản lý tài liệu tri thức', 'ASSISTANT'),
('KNOWLEDGE_QUERY', 'Sử dụng trợ lý ảo', 'ASSISTANT'),
('AUDIT_VIEW', 'Xem nhật ký hoạt động của tenant', 'SYSTEM'),
('BRANDING_EDIT', 'Cấu hình nhận diện doanh nghiệp', 'SYSTEM');

-- 3 vai trò mẫu — Phụ lục A.2. Chỉ TENANT_ADMIN là is_system (BR-26).
-- Quản lý 16 quyền, Nhân viên 7 quyền — gồm TICKET_CANCEL (đề nghị huỷ đơn của mình) theo ma trận 02 §11.2
INSERT INTO roles (role_code, role_name, description, is_system) VALUES
('TENANT_ADMIN', 'Quản trị doanh nghiệp', 'Vai trò hệ thống — không sửa, không xoá, không gỡ quyền', TRUE),
('MANAGER', 'Quản lý', 'Dữ liệu mẫu — tenant sửa hoặc xoá tuỳ ý', FALSE),
('STAFF', 'Nhân viên', 'Dữ liệu mẫu — tenant sửa hoặc xoá tuỳ ý', FALSE);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code = 'TENANT_ADMIN';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.perm_code IN
 ('ORG_VIEW','USER_VIEW','FORM_VIEW','WORKFLOW_VIEW','TICKET_CREATE','TICKET_VIEW_OWN','TICKET_VIEW_DEPT',
  'TICKET_APPROVE','TICKET_PROCESS','TICKET_FORWARD','TICKET_REASSIGN','DELEGATION_MANAGE','REPORT_VIEW',
  'REPORT_EXPORT','KNOWLEDGE_QUERY','TICKET_CANCEL')
WHERE r.role_code = 'MANAGER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.perm_code IN
 ('ORG_VIEW','FORM_VIEW','TICKET_CREATE','TICKET_VIEW_OWN','TICKET_PROCESS','KNOWLEDGE_QUERY','TICKET_CANCEL')
WHERE r.role_code = 'STAFF';

-- Cấp tổ chức mặc định — đơn vị gốc mang tên doanh nghiệp sẽ đặt ở cấp này (02 §3 UC-A02 bước 9)
INSERT INTO org_levels (level_name, level_order, description) VALUES ('Công ty', 1, 'Cấp gốc — tenant đổi tên ở SCR-30');

-- Đúng một dòng cấu hình (CH-15); singleton_key mặc định 1 chặn dòng thứ hai
INSERT INTO tenant_settings (default_language) VALUES ('vi');
```

## 9.3. Master — gói dịch vụ và dữ liệu demo

Hạn mức ba gói lấy nguyên từ **BR-84**. **Giá là giá minh hoạ** — không tài liệu nguồn nào quy định giá; System Admin sửa ở SCR-12.

```sql
-- db/migration/master/V2__seed_packages.sql  (mọi môi trường) — 3 gói theo BR-84, 7 hạn mức
-- Giá là GIÁ MINH HOẠ: tài liệu nguồn không quy định giá; System Admin sửa ở SCR-12.
INSERT INTO service_packages (package_code, package_name, description, max_users, max_departments, storage_limit_gb,
  max_form_templates, max_tickets_per_month, max_ai_calls_per_month, max_knowledge_chunks, features_json,
  cpu_limit_millicores, ram_limit_mb, price, duration_months) VALUES
('STANDARD', 'Gói Tiêu chuẩn', 'Không bật trợ lý ảo', 20, 10, 1, 10, 200, 0, 0,
 '{"tickets":true,"ai":false,"report":true}', 250, 256, 1000000.00, 12),
('PROFESSIONAL', 'Gói Chuyên nghiệp', 'Đủ mô-đun, trợ lý 500 lượt/tháng', 100, 50, 5, 50, 2000, 500, 5000,
 '{"tickets":true,"ai":true,"report":true}', 500, 512, 3500000.00, 12),
('ENTERPRISE', 'Gói Doanh nghiệp', 'Không giới hạn mẫu đơn', 500, 200, 20, NULL, 10000, 2000, 20000,
 '{"tickets":true,"ai":true,"report":true}', 1000, 1024, 10000000.00, 12);

-- ---------------------------------------------------------------------------------------------
-- db/seed/dev/master_demo.sql  (CHỈ hồ sơ dev — NFR-52, 01 Phụ lục F)
-- Tài khoản System Admin đầu tiên ở production KHÔNG nằm trong migration: org-service tạo lúc khởi động
-- từ biến môi trường SFLOW_ADMIN_USERNAME / SFLOW_ADMIN_PASSWORD rồi băm BCrypt (NFR-15).
-- Băm mật khẩu và mật khẩu kết nối đã mã hoá do kịch bản nạp dev đặt vào hai tham số phiên
-- sflow.admin_hash, sflow.enc_pw (SET sflow.admin_hash = '…') — không ghi cứng vào kho mã.
-- Thiếu tham số thì dùng chuỗi KHÔNG phải băm của mật khẩu nào → không đăng nhập được.
INSERT INTO system_admins (username, password_hash, full_name, email)
VALUES ('sysadmin',
        COALESCE(NULLIF(current_setting('sflow.admin_hash', true), ''), '$2a$10$DEVONLYxxxxxxxxxxxxxxuDEVONLYxxxxxxxxxxxxxxxxxxxxxxxxx'),
        'Quản trị nền tảng', 'sysadmin@sflow.local');

INSERT INTO tenants (package_id, tenant_code, tenant_name, admin_email, db_host, db_port, db_name, db_user,
  db_password_encrypted, schema_version, status, effective_date, expire_date)
SELECT p.id, v.code, v.name, v.email, v.code || '-rw.tenant-' || v.code || '.svc.cluster.local', 5432, 'tenant', 'tenant_' || v.code || '_app',
       COALESCE(NULLIF(current_setting('sflow.enc_pw', true), ''), 'ENC(dev-only)'),
       '2', 'ACTIVE', DATE '2026-09-01', DATE '2027-08-31'
FROM (VALUES ('anphat', 'Công ty TNHH An Phát', 'admin@anphat.local', 'STANDARD'),
             ('minhlong', 'Công ty Cổ phần Minh Long', 'admin@minhlong.local', 'PROFESSIONAL'),
             ('daiviet', 'Tập đoàn Đại Việt', 'admin@daiviet.local', 'ENTERPRISE')) AS v (code, name, email, pkg)
JOIN service_packages p ON p.package_code = v.pkg;

INSERT INTO tenant_subscriptions (tenant_id, package_id, start_date, end_date, price, status, note)
SELECT t.id, t.package_id, t.effective_date, t.expire_date, p.price, 'ACTIVE', 'Kỳ đầu'
FROM tenants t JOIN service_packages p ON p.id = t.package_id;

-- Một hoá đơn chờ thanh toán để demo tenant tự kéo (BR-88) và thanh toán sandbox (FR-06)
INSERT INTO invoices (subscription_id, tenant_id, invoice_no, amount, issue_date, due_date, status)
SELECT s.id, s.tenant_id, 'INV-202609-0001', s.price, DATE '2026-09-20', DATE '2026-10-05', 'PENDING'
FROM tenant_subscriptions s JOIN tenants t ON t.id = s.tenant_id WHERE t.tenant_code = 'anphat';

INSERT INTO tenant_usages (tenant_id, period_month, user_count, department_count, storage_used_mb,
  form_template_count, ticket_count, ai_call_count, knowledge_chunk_count)
SELECT id, '2026-09', 0, 0, 0, 0, 0, 0, 0 FROM tenants;
```

## 9.4. Tenant demo *An Phát* — tổ chức, bốn quy trình mẫu, một đơn đã gửi

Phủ **5/5 cách xác định nhóm ứng viên và 4/4 luật chọn** như `01` Phụ lục E.5, và chứa một đơn nghỉ 10 ngày sinh đúng **2 bước** như ví dụ `02` §9.2 — đủ để kiểm hai vòng khoá ngoại khi nạp.

```sql
-- db/seed/dev/tenant_anphat.sql  (CHỈ hồ sơ dev — NFR-52, 01 Phụ lục E, F)
-- Chạy SAU V1__init và V2__seed_catalog trên CSDL tenant_anphat.
-- Băm BCrypt của mật khẩu demo do kịch bản nạp dev đặt vào tham số phiên sflow.demo_hash
-- (SET sflow.demo_hash = '…'); thiếu thì dùng chuỗi không phải băm của mật khẩu nào.

-- 1. Tổ chức 3 cấp: Công ty (V2) → Phòng ban → Nhóm
INSERT INTO org_levels (level_name, level_order) VALUES ('Phòng ban', 2), ('Nhóm', 3);
INSERT INTO departments (dept_code, dept_name, level_id, parent_id)
SELECT 'ROOT', 'Công ty TNHH An Phát', id, NULL FROM org_levels WHERE level_order = 1;
INSERT INTO departments (dept_code, dept_name, level_id, parent_id)
SELECT v.code, v.name, l.id, r.id
FROM (VALUES ('KD', 'Phòng Kinh doanh'), ('KT', 'Phòng Kế toán'), ('NS', 'Phòng Nhân sự'),
             ('CNTT', 'Phòng Công nghệ thông tin')) AS v (code, name)
JOIN org_levels l ON l.level_order = 2 JOIN departments r ON r.dept_code = 'ROOT';
INSERT INTO departments (dept_code, dept_name, level_id, parent_id)
SELECT 'HTKT', 'Nhóm Hỗ trợ kỹ thuật', l.id, d.id FROM org_levels l JOIN departments d ON d.dept_code = 'CNTT' WHERE l.level_order = 3;

INSERT INTO positions (position_code, position_name, rank_level) VALUES
('GD', 'Giám đốc', 1), ('PGD', 'Phó giám đốc', 2), ('TP', 'Trưởng phòng', 3), ('KTT', 'Kế toán trưởng', 3), ('NV', 'Nhân viên', 5);

-- 2. Người dùng — mật khẩu băm, đã đổi mật khẩu lần đầu để demo được ngay
INSERT INTO users (username, password_hash, full_name, email, department_id, position_id, must_change_password, privacy_notice_ack_at)
SELECT v.u, COALESCE(NULLIF(current_setting('sflow.demo_hash', true), ''), '$2a$10$DEVONLYxxxxxxxxxxxxxxuDEVONLYxxxxxxxxxxxxxxxxxxxxxxxxx'),
       v.n, v.u || '@anphat.local', d.id, p.id, FALSE, CURRENT_TIMESTAMP
FROM (VALUES ('admin', 'Nguyễn Thị Hương', 'ROOT', 'TP'), ('giamdoc', 'Phạm Văn Long', 'ROOT', 'GD'),
             ('phogiamdoc', 'Đỗ Minh Quân', 'ROOT', 'PGD'), ('tp.kd', 'Trần Thị Bình', 'KD', 'TP'),
             ('nv.kd', 'Nguyễn Văn An', 'KD', 'NV'), ('ktt', 'Lê Thị Kim', 'KT', 'KTT'),
             ('nv.kt1', 'Vũ Thị Lan', 'KT', 'NV'), ('nv.kt2', 'Hoàng Văn Nam', 'KT', 'NV'),
             ('tp.ns', 'Bùi Thị Hoa', 'NS', 'TP'), ('nv.ns1', 'Ngô Thị Mai', 'NS', 'NV'),
             ('nv.ns2', 'Đặng Văn Tú', 'NS', 'NV'), ('tp.cntt', 'Phan Quốc Việt', 'CNTT', 'TP'),
             ('it1', 'Lý Văn Sơn', 'CNTT', 'NV'), ('it2', 'Trịnh Thị Thu', 'CNTT', 'NV'),
             ('ht1', 'Cao Văn Hải', 'HTKT', 'NV'), ('ht2', 'Mai Thị Yến', 'HTKT', 'NV')) AS v (u, n, dc, pc)
JOIN departments d ON d.dept_code = v.dc JOIN positions p ON p.position_code = v.pc;

UPDATE departments d SET manager_id = u.id
FROM users u
WHERE u.username = CASE d.dept_code WHEN 'ROOT' THEN 'giamdoc' WHEN 'KD' THEN 'tp.kd' WHEN 'KT' THEN 'ktt'
                                    WHEN 'NS' THEN 'tp.ns' WHEN 'CNTT' THEN 'tp.cntt' WHEN 'HTKT' THEN 'tp.cntt' END;
UPDATE departments d SET deputy_manager_id = u.id FROM users u WHERE u.username = 'phogiamdoc' AND d.dept_code = 'ROOT';

-- Vai trò do tenant tự tạo: "Nhân sự" cho bước 3 quy trình E.1
INSERT INTO roles (role_code, role_name, description) VALUES ('HR', 'Nhân sự', 'Vai trò tenant tự tạo — dùng cho E.1 bước 3');
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.perm_code IN ('ORG_VIEW','USER_VIEW','FORM_VIEW','TICKET_CREATE','TICKET_VIEW_OWN','TICKET_PROCESS')
WHERE r.role_code = 'HR';

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.role_code = CASE
  WHEN u.username = 'admin' THEN 'TENANT_ADMIN'
  WHEN u.username IN ('giamdoc','phogiamdoc','tp.kd','ktt','tp.ns','tp.cntt') THEN 'MANAGER'
  ELSE 'STAFF' END;
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.role_code = 'HR' WHERE u.username IN ('nv.ns1', 'nv.ns2');

UPDATE tenant_settings SET display_name = 'An Phát', primary_color = '#1168BD';

-- 3. Bốn quy trình mẫu — Phụ lục E: phủ 5/5 cách xác định nhóm ứng viên, 4/4 luật chọn
INSERT INTO workflows (workflow_code, workflow_name, status, created_by)
SELECT v.code, v.name, 'PUBLISHED', (SELECT id FROM users WHERE username = 'admin')
FROM (VALUES ('WF_NGHIPHEP', 'Xin nghỉ phép'), ('WF_THIETBI', 'Yêu cầu cấp thiết bị'),
             ('WF_TAMUNG', 'Đề nghị tạm ứng'), ('WF_HOTRO', 'Yêu cầu hỗ trợ kỹ thuật')) AS v (code, name);

INSERT INTO workflow_steps (workflow_id, step_order, step_code, step_name, step_type, approver_type,
  approver_user_id, approver_role_id, approver_rank_level, handling_department_id, assignment_rule_type, fallback_user_id, sla_hours)
SELECT w.id, v.o, v.c, v.n, v.t, v.a,
  (SELECT id FROM users WHERE username = v.uu), (SELECT id FROM roles WHERE role_code = v.rr), v.rk,
  (SELECT id FROM departments WHERE dept_code = v.dd), v.rule, (SELECT id FROM users WHERE username = 'admin'), v.sla
FROM (VALUES
  ('WF_NGHIPHEP', 1, 'B1', 'Trưởng đơn vị duyệt', 'APPROVAL', 'DEPARTMENT_MANAGER', NULL, NULL, NULL::INTEGER, NULL, NULL, 24),
  ('WF_NGHIPHEP', 2, 'B2', 'Ban Giám Đốc duyệt', 'APPROVAL', 'RANK_THRESHOLD', NULL, NULL, 2, NULL, 'ROUND_ROBIN', 24),
  ('WF_NGHIPHEP', 3, 'B3', 'Nhân sự lưu hồ sơ', 'TASK', 'SPECIFIC_ROLE', NULL, 'HR', NULL, NULL, 'LOAD_BALANCING', 48),
  ('WF_THIETBI', 1, 'B1', 'Trưởng đơn vị duyệt', 'APPROVAL', 'DEPARTMENT_MANAGER', NULL, NULL, NULL, NULL, NULL, 24),
  ('WF_THIETBI', 2, 'B2', 'Bộ phận CNTT thực hiện', 'TASK', 'DEPARTMENT_POOL', NULL, NULL, NULL, 'CNTT', 'LOAD_BALANCING', 48),
  ('WF_TAMUNG', 1, 'B1', 'Trưởng đơn vị duyệt', 'APPROVAL', 'DEPARTMENT_MANAGER', NULL, NULL, NULL, NULL, NULL, 24),
  ('WF_TAMUNG', 2, 'B2', 'Kế toán trưởng duyệt', 'APPROVAL', 'SPECIFIC_USER', 'ktt', NULL, NULL, NULL, NULL, 24),
  ('WF_TAMUNG', 3, 'B3', 'Ban Giám Đốc duyệt', 'APPROVAL', 'RANK_THRESHOLD', NULL, NULL, 2, NULL, 'MANUAL', 24),
  ('WF_TAMUNG', 4, 'B4', 'Kế toán chi tiền', 'TASK', 'DEPARTMENT_POOL', NULL, NULL, NULL, 'KT', 'ROUND_ROBIN', 48),
  ('WF_HOTRO', 1, 'B1', 'Đội hỗ trợ tiếp nhận', 'TASK', 'DEPARTMENT_POOL', NULL, NULL, NULL, 'HTKT', 'QUEUE', 8),
  ('WF_HOTRO', 2, 'B2', 'Trưởng bộ phận nghiệm thu', 'APPROVAL', 'DEPARTMENT_MANAGER', NULL, NULL, NULL, NULL, NULL, 24)
) AS v (wf, o, c, n, t, a, uu, rr, rk, dd, rule, sla)
JOIN workflows w ON w.workflow_code = v.wf;

INSERT INTO workflow_step_conditions (step_id, field_key, operator, value, logic_operator, order_index)
SELECT s.id, v.k, v.op, v.val, NULL, 1
FROM (VALUES ('WF_NGHIPHEP', 'B2', 'so_ngay', 'GT', '3'), ('WF_NGHIPHEP', 'B3', 'so_ngay', 'GT', '30'),
             ('WF_TAMUNG', 'B3', 'so_tien', 'GT', '20000000'), ('WF_HOTRO', 'B2', 'muc_do', 'EQ', 'Nghiêm trọng')) AS v (wf, sc, k, op, val)
JOIN workflows w ON w.workflow_code = v.wf JOIN workflow_steps s ON s.workflow_id = w.id AND s.step_code = v.sc;

-- 4. Lĩnh vực và bốn mẫu đơn đã xuất bản
INSERT INTO form_categories (category_code, category_name, description, order_index) VALUES
('NS', 'Nhân sự', 'Nghỉ phép, công tác', 1), ('TC', 'Tài chính', 'Tạm ứng, thanh toán', 2),
('HC', 'Hành chính', 'Thiết bị, văn phòng phẩm', 3), ('IT', 'Công nghệ thông tin', 'Hỗ trợ kỹ thuật', 4);

INSERT INTO form_templates (form_code, form_name, category_id, form_type, version, workflow_id, status, created_by)
SELECT v.fc, v.fn, c.id, v.ft, 1, w.id, 'PUBLISHED', (SELECT id FROM users WHERE username = 'admin')
FROM (VALUES ('NGHIPHEP', 'Đơn xin nghỉ phép', 'NS', 'APPROVAL', 'WF_NGHIPHEP'),
             ('THIETBI', 'Yêu cầu cấp thiết bị', 'HC', 'SERVICE', 'WF_THIETBI'),
             ('TAMUNG', 'Đề nghị tạm ứng', 'TC', 'APPROVAL', 'WF_TAMUNG'),
             ('HOTRO', 'Yêu cầu hỗ trợ kỹ thuật', 'IT', 'SERVICE', 'WF_HOTRO')) AS v (fc, fn, cc, ft, wf)
JOIN form_categories c ON c.category_code = v.cc JOIN workflows w ON w.workflow_code = v.wf;

INSERT INTO form_fields (form_id, field_key, field_label, field_type, order_index, options)
SELECT f.id, v.k, v.l, v.t, v.o, v.opt
FROM (VALUES ('NGHIPHEP', 'so_ngay', 'Số ngày nghỉ', 'NUMBER', 1, NULL),
             ('NGHIPHEP', 'tu_ngay', 'Từ ngày', 'DATE', 2, NULL),
             ('NGHIPHEP', 'ly_do', 'Lý do', 'TEXTAREA', 3, NULL),
             ('THIETBI', 'thiet_bi', 'Thiết bị cần cấp', 'SELECT', 1, 'Máy tính,Màn hình,Bàn phím'),
             ('TAMUNG', 'so_tien', 'Số tiền tạm ứng', 'NUMBER', 1, NULL),
             ('TAMUNG', 'ly_do', 'Lý do tạm ứng', 'TEXTAREA', 2, NULL),
             ('TAMUNG', 'chung_tu', 'Chứng từ', 'FILE', 3, NULL),
             ('HOTRO', 'muc_do', 'Mức độ', 'SELECT', 1, 'Thường,Gấp,Nghiêm trọng'),
             ('HOTRO', 'mo_ta', 'Mô tả sự cố', 'TEXTAREA', 2, NULL)) AS v (fc, k, l, t, o, opt)
JOIN form_templates f ON f.form_code = v.fc;

INSERT INTO validation_rules (field_id, is_required, min_value, max_value, min_length, max_length, allowed_extensions, max_size_mb, error_message)
SELECT ff.id, TRUE,
  CASE ff.field_key WHEN 'so_ngay' THEN 1 WHEN 'so_tien' THEN 100000 END,
  CASE ff.field_key WHEN 'so_ngay' THEN 60 WHEN 'so_tien' THEN 500000000 END,
  CASE WHEN ff.field_type = 'TEXTAREA' THEN 5 END,
  CASE WHEN ff.field_type = 'TEXTAREA' THEN 2000 END,
  CASE WHEN ff.field_type = 'FILE' THEN 'pdf,jpg,png' END,
  CASE WHEN ff.field_type = 'FILE' THEN 5 END,
  CASE ff.field_key WHEN 'so_ngay' THEN 'Số ngày nghỉ phải từ 1 đến 60.' END
FROM form_fields ff;

-- 5. Một đơn đã gửi: nghỉ 10 ngày → sinh 2 bước (02 §9.2) — kiểm hai vòng khoá ngoại
INSERT INTO code_sequences (seq_key, last_number) VALUES ('NGHIPHEP-202609', 1);
INSERT INTO tickets (ticket_code, form_id, workflow_id, creator_user_id, status, submission_round, submitted_at, due_date)
SELECT 'NGHIPHEP-202609-0001', f.id, f.workflow_id, u.id, 'PENDING', 1, TIMESTAMPTZ '2026-09-22 02:00:00+00', TIMESTAMPTZ '2026-09-23 02:00:00+00'
FROM form_templates f JOIN users u ON u.username = 'nv.kd' WHERE f.form_code = 'NGHIPHEP';
INSERT INTO ticket_field_values (ticket_id, field_id, field_value)
SELECT t.id, ff.id, CASE ff.field_key WHEN 'so_ngay' THEN '10' WHEN 'tu_ngay' THEN '2026-10-01' ELSE 'Về quê' END
FROM tickets t JOIN form_fields ff ON ff.form_id = t.form_id WHERE t.ticket_code = 'NGHIPHEP-202609-0001';
INSERT INTO ticket_steps (ticket_id, step_no, workflow_step_id, step_name, step_type, assignee_user_id, status, due_date, started_at)
SELECT t.id, s.step_order, s.id, s.step_name, s.step_type,
  CASE s.step_code WHEN 'B1' THEN (SELECT id FROM users WHERE username = 'tp.kd') END,
  CASE s.step_code WHEN 'B1' THEN 'IN_PROGRESS' ELSE 'WAITING' END,
  CASE s.step_code WHEN 'B1' THEN TIMESTAMPTZ '2026-09-23 02:00:00+00' END,
  CASE s.step_code WHEN 'B1' THEN TIMESTAMPTZ '2026-09-22 02:00:00+00' END
FROM tickets t JOIN workflow_steps s ON s.workflow_id = t.workflow_id
WHERE t.ticket_code = 'NGHIPHEP-202609-0001' AND s.step_code IN ('B1', 'B2');
UPDATE tickets t SET current_step_id = s.id
FROM ticket_steps s WHERE s.ticket_id = t.id AND s.step_no = 1 AND t.ticket_code = 'NGHIPHEP-202609-0001';
INSERT INTO ticket_approval_logs (ticket_id, ticket_step_id, submission_round, actor_user_id, action, action_date)
SELECT id, NULL, 1, creator_user_id, 'SUBMIT', submitted_at FROM tickets WHERE ticket_code = 'NGHIPHEP-202609-0001';
INSERT INTO notifications (user_id, type, title, content, link)
SELECT id, 'TICKET_ASSIGNED', 'Bạn được giao xử lý đơn NGHIPHEP-202609-0001',
  'Đơn xin nghỉ phép của Nguyễn Văn An · bước 1/2 Trưởng đơn vị duyệt', '/tickets/NGHIPHEP-202609-0001'
FROM users WHERE username = 'tp.kd';
```

## 9.5. Ba tenant demo — số cấp tính cả cấp gốc

| Tenant | Gói | Cấp tổ chức khi seed | Ghi chú |
|---|---|---|---|
| `anphat` | Cơ bản | 3: **Công ty → Phòng ban → Nhóm** | Seed đầy đủ ở §9.4. Không bật trợ lý (NT-23) |
| `minhlong` | Nâng cao | 5: **Công ty → Khối → Phòng ban → Bộ phận → Nhóm** | Kiểm giới hạn 5 cấp (BR-20) |
| `daiviet` | Doanh nghiệp | 4 *(tính cả cấp gốc)* | Đủ mô-đun |

> **Số cấp tính cả cấp gốc.** `02` §3 UC-A02 bước 9 đặt **đơn vị gốc mang tên doanh nghiệp ở cấp 1**, và BR-20 đếm **tính cả cấp gốc** — khớp `01` Phụ lục F. CHECK `level_order BETWEEN 1 AND 5` thực thi giới hạn này ở CSDL.

---

# 10. MIGRATION VÀ SAO LƯU

## 10.1. Hai nhánh Flyway — không dùng chung tệp nào (NFR-34)

```text
src/main/resources/db/
├── migration/
│   ├── master/                       chạy MỘT LẦN khi ứng dụng khởi động, trên Master DB
│   │   ├── V1__init.sql              10 bảng — §11.1
│   │   └── V2__seed_packages.sql     3 gói dịch vụ, 7 hạn mức — §9.3
│   └── tenant/                       chạy CHO TỪNG tenant — khi khởi tạo (FR-02) và nâng cấp (FR-08)
│       ├── V1__init.sql              phần mở rộng, cấu hình tìm kiếm sflow_vi, 35 bảng — §11.2
│       └── V2__seed_catalog.sql      38 quyền, 3 vai trò, cấp mặc định, 1 dòng cấu hình — §9.2
└── seed/dev/                         KHÔNG phải vị trí Flyway; nạp bằng kịch bản dev
    ├── master_demo.sql
    └── tenant_anphat.sql · tenant_minhlong.sql · tenant_daiviet.sql
```

**Quy ước tên:** `V<số>__<mô_tả_ngắn>.sql`, số tăng dần riêng cho từng nhánh (`05` §6.1). Không dùng migration lặp lại (`R__`) — mọi thay đổi phải có số phiên bản để `tenants.schema_version` và SCR-22 so sánh được.

## 10.2. Chạy ở đâu, lúc nào

| Nhánh | Khi nào | Cách chạy | Phiên bản lưu ở |
|---|---|---|---|
| **Master** | Mỗi lần `org-service` khởi động — **service duy nhất chạy Flyway** (`05` §9.1) | Flyway tích hợp của Spring Boot, cấu hình trỏ `db/migration/master`, **chỉ** trên nguồn dữ liệu Master | `flyway_schema_history` trong Master DB |
| **Tenant — khởi tạo** | `ProvisioningService` ở FR-02, theo đúng các bước `12` §6.2: tạo namespace `tenant-<mã>` → Secret tài khoản `tenant_<mã>_app` → `Cluster` CloudNativePG hai bản, chủ cơ sở dữ liệu `tenant` là `tenant_<mã>_app`, trần CPU, RAM, dung lượng theo gói → chờ hai bản sẵn sàng. Hai phần mở rộng `vector`, `unaccent` do `postInitApplicationSQL` của cụm tạo — vai trò của tenant không tự tạo được `vector` (§4.3) | `Flyway.configure().dataSource(<bể của tenant>).locations("classpath:db/migration/tenant").load().migrate()` | `flyway_schema_history` **trong từng Tenant DB** — nguồn chân lý; `tenants.schema_version` là bản sao để SCR-22 đọc không cần mở kết nối tới từng tenant |
| **Tenant — nâng cấp** | System Admin bấm ở SCR-22 (FR-08) | Lặp **tuần tự từng tenant**; mỗi tenant bọc `try/catch` riêng, ghi một dòng `tenant_schema_upgrades` — **một tenant lỗi không chặn tenant khác** (BR-06, NFR-24) | Như trên, cộng `tenant_schema_upgrades` |

**Không service nào tự nâng cấp Tenant DB lúc khởi động** — service khác `org-service` chỉ kiểm cấu trúc. Nâng cấp là thao tác có chủ đích của System Admin, có kết quả từng tenant; tự chạy lúc khởi động thì một tenant lỗi sẽ làm ứng dụng khởi động chậm hoặc hỏng.

## 10.3. Năm quy tắc viết migration

1. **Không sửa tệp đã chạy** ở bất kỳ môi trường nào — Flyway kiểm băm và sẽ từ chối. Sửa sai bằng tệp mới.
2. **Mỗi tệp một thay đổi có nghĩa, chạy trong một giao dịch.** PostgreSQL cho DDL nằm trong giao dịch và Flyway bọc mỗi tệp một giao dịch, nên tệp lỗi giữa chừng rollback trọn — tenant dừng **đúng ở ranh giới phiên bản trước** (BR-06). Ngoại lệ: `CREATE INDEX CONCURRENTLY` không chạy được trong giao dịch — tách thành tệp riêng đánh dấu không giao dịch; dựng lại HNSW trên bảng lớn thuộc loại này.
3. **Thay đổi phá vỡ theo hai nhịp mở rộng → thu hẹp:** thêm cột mới NULL → mã mới ghi cả hai → chuyển dữ liệu → mã chỉ dùng cột mới → bản sau mới gỡ cột cũ. Không bao giờ đổi tên cột trong một bước.
4. **Thêm giá trị liệt kê** là một tệp `ALTER TABLE … DROP CONSTRAINT …, ADD CONSTRAINT … CHECK (…)` — rẻ vì không đổi dữ liệu.
5. **Nhánh tenant không bao giờ chứa dữ liệu của một doanh nghiệp cụ thể** — chỉ danh mục cố định. Dữ liệu riêng đi qua `ProvisioningService` hoặc seed dev.

## 10.4. Sao lưu và phục hồi

| Hạng mục | Quyết định | Căn cứ |
|---|---|---|
| **Công cụ** | `pg_dump --format=plain --no-owner --no-privileges` **từng CSDL riêng** — Master và mỗi Tenant DB một tệp, nén gzip. `pg_dump` đọc trong một ảnh chụp giao dịch nên bản sao nhất quán mà không khoá bảng. Bản sao Tenant DB **chứa luôn đoạn tri thức và véc-tơ** — không có kho véc-tơ riêng phải sao kèm (`rag-decisions.md` RAD-13); tệp gốc tài liệu ở thư mục tenant sao cùng | FR-09, TD-22 |
| **Định dạng** | `<mã>_<yyyyMMddTHHmmZ>.sql.gz`, kèm SHA-256 lưu ở `tenant_backups.checksum_sha256` | SCR-23 |
| **Tần suất và giữ** | Bộ định thời trong ứng dụng **1 lần/ngày lúc 02:00 giờ Việt Nam**; mỗi tenant giữ **7 bản `SCHEDULED` gần nhất**, bản cũ hơn xoá tệp và đánh dấu `PURGED`. Bản `MANUAL` và `PRE_RESTORE` không tính vào 7 | NFR-41, CH-12 |
| **Nơi lưu** | Đĩa máy ảo **và** kho ngoài *(Backblaze B2 hoặc Google Drive gói miễn phí)* — `offsite_uploaded_at` ghi mốc đẩy lên. Mất máy ảo vẫn còn bản ngoài | `04` §9.2, RB-03 |
| **RPO / RTO** | RPO ≤ 24 giờ nhờ sao lưu hằng ngày · RTO ≤ 4 giờ nhờ quy trình phục hồi đã diễn tập | NFR-21 |
| **Phục hồi** | ① Tự sao lưu `PRE_RESTORE` bản hiện tại — hệ thống làm thay cho hộp kiểm ở SCR-23-M1 · ② kiểm SHA-256 và mã tenant trong tệp (MSG-55) · ③ chặn truy cập tenant trong lúc phục hồi · ④ tạo lại Tenant DB theo các bước khởi tạo rồi nạp tệp bằng `psql` dưới vai trò của tenant · ⑤ nếu bản sao cũ hơn phiên bản hiện tại, chạy Flyway nhánh tenant để đưa lên · ⑥ ghi `system_audit_logs` `RESTORE` | FR-09 kịch bản 2, NFR-36 |
| **Diễn tập** | Ít nhất một lần trước ngày bảo vệ: xoá một tenant thử nghiệm, phục hồi từ bản gần nhất, **đối chiếu số bản ghi từng bảng** — đạt khi khớp 100% | NFR-40, NFR-21 |
| **Dọn nhật ký** | Tác vụ tháng: xoá dòng hai bảng nhật ký quá 12 tháng, và **trong cùng giao dịch** ghi một dòng `LOG_PURGE` với khoảng thời gian, số dòng đã xoá, thống kê theo `action`. Cùng tác vụ dọn `llm_usage_logs` quá 12 tháng. **Không bao giờ chạm `ticket_approval_logs`**, và **không xoá** bốn loại dòng bằng chứng `DATA_DELETE`, `RESTORE`, `LOG_PURGE`, `SECURITY_ALERT` | NFR-42, NFR-38, BR-52 |

---

# 11. SCRIPT DDL

Hai script dưới đây **sinh tự động từ cùng tệp đặc tả với §3** và đã chạy thật. Thứ tự tạo bảng là **sắp xếp tô-pô theo khoá ngoại**; ba khoá ngoại vòng thêm bằng `ALTER TABLE` ở cuối script Tenant. Mỗi script tạo trước hàm trigger `set_updated_at`; script Tenant tạo trước hai phần mở rộng và cấu hình tìm kiếm `sflow_vi`. Sau mỗi bảng là chỉ mục khai báo, chỉ mục khoá ngoại, chỉ mục HNSW/GIN và trigger của bảng đó.

## 11.1. Master DB — `db/migration/master/V1__init.sql`

```sql
-- db/migration/master/V1__init.sql
-- Master DB — org-service chạy MỘT LẦN lúc khởi động
-- PostgreSQL 18 · mã hoá UTF8 · mọi mốc thời gian là TIMESTAMPTZ

-- Ghi updated_at mỗi lần sửa dòng — PostgreSQL không có ON UPDATE CURRENT_TIMESTAMP
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

-- system_admins · MOD-03 — Tài khoản quản trị nền tảng (System Admin). Không đi qua RBAC của tenant
CREATE TABLE system_admins (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  username VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  reset_token_hash CHAR(64) NULL,
  reset_token_expiry TIMESTAMPTZ NULL,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  last_login_at TIMESTAMPTZ NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_system_admins PRIMARY KEY (id),
  CONSTRAINT uq_system_admins_username UNIQUE (username),
  CONSTRAINT uq_system_admins_email UNIQUE (email),
  CONSTRAINT ck_system_admins_status CHECK (status IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_system_admins_failed CHECK (failed_login_attempts >= 0)
);
CREATE TRIGGER trg_system_admins_updated_at BEFORE UPDATE ON system_admins FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- service_packages · MOD-03 — Gói dịch vụ và 7 hạn mức có thực thi (FR-01, FR-74, BR-84)
CREATE TABLE service_packages (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  package_code VARCHAR(30) NOT NULL,
  package_name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  max_users INTEGER NULL,
  max_departments INTEGER NULL,
  storage_limit_gb INTEGER NULL,
  max_form_templates INTEGER NULL,
  max_tickets_per_month INTEGER NULL,
  max_ai_calls_per_month INTEGER NULL,
  max_knowledge_chunks INTEGER NULL,
  features_json JSONB NOT NULL,
  cpu_limit_cores INTEGER NULL,
  cpu_limit_millicores INTEGER NULL,
  ram_limit_mb INTEGER NULL,
  price NUMERIC(15,2) NOT NULL,
  duration_months INTEGER NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_service_packages PRIMARY KEY (id),
  CONSTRAINT uq_service_packages_package_code UNIQUE (package_code),
  CONSTRAINT ck_service_packages_max_users CHECK (max_users IS NULL OR max_users >= 0),
  CONSTRAINT ck_service_packages_max_depts CHECK (max_departments IS NULL OR max_departments >= 0),
  CONSTRAINT ck_service_packages_storage CHECK (storage_limit_gb IS NULL OR storage_limit_gb >= 0),
  CONSTRAINT ck_service_packages_max_forms CHECK (max_form_templates IS NULL OR max_form_templates >= 0),
  CONSTRAINT ck_service_packages_max_tickets CHECK (max_tickets_per_month IS NULL OR max_tickets_per_month >= 0),
  CONSTRAINT ck_service_packages_max_ai CHECK (max_ai_calls_per_month IS NULL OR max_ai_calls_per_month >= 0),
  CONSTRAINT ck_service_packages_max_chunks CHECK (max_knowledge_chunks IS NULL OR max_knowledge_chunks >= 0),
  CONSTRAINT ck_service_packages_cpu CHECK (cpu_limit_millicores IS NULL OR cpu_limit_millicores BETWEEN 250 AND 64000),
  CONSTRAINT ck_service_packages_price CHECK (price >= 0),
  CONSTRAINT ck_service_packages_duration CHECK (duration_months > 0)
);
CREATE TRIGGER trg_service_packages_updated_at BEFORE UPDATE ON service_packages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- tenants · MOD-03 — Doanh nghiệp thuê và thông số định tuyến tới CSDL riêng — bảng được tra ở mọi yêu cầu
CREATE TABLE tenants (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  package_id BIGINT NOT NULL,
  tenant_code VARCHAR(30) NOT NULL,
  tenant_name VARCHAR(200) NOT NULL,
  tax_code VARCHAR(20) NULL,
  admin_email VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NULL,
  address VARCHAR(500) NULL,
  db_host VARCHAR(100) NOT NULL,
  db_port INTEGER NOT NULL DEFAULT 5432,
  db_name VARCHAR(63) NOT NULL,
  db_user VARCHAR(63) NOT NULL,
  db_password_encrypted VARCHAR(255) NOT NULL,
  schema_version VARCHAR(20) NULL,
  default_language VARCHAR(5) NOT NULL DEFAULT 'vi',
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  provision_error VARCHAR(1000) NULL,
  effective_date DATE NOT NULL,
  expire_date DATE NOT NULL,
  terminated_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenants PRIMARY KEY (id),
  CONSTRAINT uq_tenants_tenant_code UNIQUE (tenant_code),
  CONSTRAINT uq_tenants_db_host UNIQUE (db_host),
  CONSTRAINT ck_tenants_code CHECK (tenant_code ~ '^[a-z0-9-]{3,30}$'),
  CONSTRAINT ck_tenants_port CHECK (db_port BETWEEN 1 AND 65535),
  CONSTRAINT ck_tenants_default_language CHECK (default_language IN ('vi', 'en')),
  CONSTRAINT ck_tenants_status CHECK (status IN ('PENDING', 'PROVISIONING', 'PROVISION_FAILED', 'ACTIVE', 'SUSPENDED', 'EXPIRED', 'TERMINATED')),
  CONSTRAINT ck_tenants_dates CHECK (expire_date >= effective_date),
  CONSTRAINT fk_tenants_package_id FOREIGN KEY (package_id) REFERENCES service_packages (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_tenants_status_expire ON tenants (status, expire_date);
CREATE INDEX ix_tenants_package_id ON tenants (package_id);
CREATE TRIGGER trg_tenants_updated_at BEFORE UPDATE ON tenants FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- tenant_subscriptions · MOD-03 — Hợp đồng theo kỳ (FR-04)
CREATE TABLE tenant_subscriptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  tenant_id BIGINT NOT NULL,
  package_id BIGINT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  price NUMERIC(15,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  note VARCHAR(500) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenant_subscriptions PRIMARY KEY (id),
  CONSTRAINT ck_tenant_subscriptions_price CHECK (price >= 0),
  CONSTRAINT ck_tenant_subscriptions_status CHECK (status IN ('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED')),
  CONSTRAINT ck_tenant_subscriptions_period CHECK (end_date > start_date),
  CONSTRAINT fk_tenant_subscriptions_tenant_id FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_tenant_subscriptions_package_id FOREIGN KEY (package_id) REFERENCES service_packages (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_tenant_subscriptions_tenant_start ON tenant_subscriptions (tenant_id, start_date);
CREATE INDEX ix_tenant_subscriptions_package_id ON tenant_subscriptions (package_id);
CREATE TRIGGER trg_tenant_subscriptions_updated_at BEFORE UPDATE ON tenant_subscriptions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- invoices · MOD-03 — Hoá đơn kỳ hợp đồng (FR-05)
CREATE TABLE invoices (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  subscription_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  invoice_no VARCHAR(30) NOT NULL,
  amount NUMERIC(15,2) NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  paid_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_invoices PRIMARY KEY (id),
  CONSTRAINT uq_invoices_invoice_no UNIQUE (invoice_no),
  CONSTRAINT ck_invoices_amount CHECK (amount >= 0),
  CONSTRAINT ck_invoices_status CHECK (status IN ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_invoices_due CHECK (due_date >= issue_date),
  CONSTRAINT fk_invoices_subscription_id FOREIGN KEY (subscription_id) REFERENCES tenant_subscriptions (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_invoices_tenant_id FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_invoices_tenant_status ON invoices (tenant_id, status);
CREATE INDEX ix_invoices_status_due ON invoices (status, due_date);
CREATE INDEX ix_invoices_subscription_id ON invoices (subscription_id);
CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- payment_transactions · MOD-03 — Giao dịch qua cổng thanh toán (FR-06)
CREATE TABLE payment_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  invoice_id BIGINT NOT NULL,
  txn_ref VARCHAR(100) NOT NULL,
  gateway_txn_no VARCHAR(100) NULL,
  amount NUMERIC(15,2) NOT NULL,
  bank_code VARCHAR(30) NULL,
  response_code VARCHAR(10) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'INITIATED',
  raw_response TEXT NULL,
  pay_date TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_payment_transactions PRIMARY KEY (id),
  CONSTRAINT uq_payment_transactions_txn_ref UNIQUE (txn_ref),
  CONSTRAINT ck_payment_transactions_amount CHECK (amount >= 0),
  CONSTRAINT ck_payment_transactions_status CHECK (status IN ('INITIATED', 'SUCCESS', 'FAILED', 'SUSPICIOUS')),
  CONSTRAINT fk_payment_transactions_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_payment_transactions_invoice_id ON payment_transactions (invoice_id);
CREATE TRIGGER trg_payment_transactions_updated_at BEFORE UPDATE ON payment_transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- tenant_usages · MOD-03 — Ảnh chụp mức sử dụng theo tháng (FR-07, 02 §5.7)
CREATE TABLE tenant_usages (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  tenant_id BIGINT NOT NULL,
  period_month CHAR(7) NOT NULL,
  user_count INTEGER NOT NULL DEFAULT 0,
  department_count INTEGER NOT NULL DEFAULT 0,
  storage_used_mb BIGINT NOT NULL DEFAULT 0,
  form_template_count INTEGER NOT NULL DEFAULT 0,
  ticket_count INTEGER NOT NULL DEFAULT 0,
  ai_call_count INTEGER NOT NULL DEFAULT 0,
  knowledge_chunk_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenant_usages PRIMARY KEY (id),
  CONSTRAINT uq_tenant_usages_tenant_period UNIQUE (tenant_id, period_month),
  CONSTRAINT ck_tenant_usages_period CHECK (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT ck_tenant_usages_users CHECK (user_count >= 0),
  CONSTRAINT ck_tenant_usages_depts CHECK (department_count >= 0),
  CONSTRAINT ck_tenant_usages_storage CHECK (storage_used_mb >= 0),
  CONSTRAINT ck_tenant_usages_forms CHECK (form_template_count >= 0),
  CONSTRAINT ck_tenant_usages_tickets CHECK (ticket_count >= 0),
  CONSTRAINT ck_tenant_usages_ai CHECK (ai_call_count >= 0),
  CONSTRAINT ck_tenant_usages_chunks CHECK (knowledge_chunk_count >= 0),
  CONSTRAINT fk_tenant_usages_tenant_id FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE TRIGGER trg_tenant_usages_updated_at BEFORE UPDATE ON tenant_usages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- system_audit_logs · MOD-03 — Nhật ký thao tác cấp nền tảng — chỉ ghi thêm (FR-10, BR-52, NFR-17)
CREATE TABLE system_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  actor_admin_id BIGINT NULL,
  tenant_id BIGINT NULL,
  action VARCHAR(50) NOT NULL,
  target_type VARCHAR(50) NULL,
  target_id VARCHAR(50) NULL,
  detail TEXT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_system_audit_logs PRIMARY KEY (id),
  CONSTRAINT fk_system_audit_logs_actor_admin_id FOREIGN KEY (actor_admin_id) REFERENCES system_admins (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_system_audit_logs_tenant_id FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_system_audit_logs_created ON system_audit_logs (created_at);
CREATE INDEX ix_system_audit_logs_tenant_created ON system_audit_logs (tenant_id, created_at);
CREATE INDEX ix_system_audit_logs_action_created ON system_audit_logs (action, created_at);
CREATE INDEX ix_system_audit_logs_actor_admin_id ON system_audit_logs (actor_admin_id);

-- tenant_schema_upgrades · MOD-03 — Kết quả từng tenant trong từng lần nâng cấp cấu trúc (FR-08, BR-06, SCR-22)
CREATE TABLE tenant_schema_upgrades (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  run_code CHAR(36) NOT NULL,
  tenant_id BIGINT NOT NULL,
  from_version VARCHAR(20) NULL,
  target_version VARCHAR(20) NOT NULL,
  to_version VARCHAR(20) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
  failed_script VARCHAR(255) NULL,
  error_message VARCHAR(2000) NULL,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ NULL,
  duration_ms INTEGER NULL,
  triggered_by_admin_id BIGINT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenant_schema_upgrades PRIMARY KEY (id),
  CONSTRAINT ck_tenant_schema_upgrades_status CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED')),
  CONSTRAINT ck_tenant_schema_upgrades_duration CHECK (duration_ms IS NULL OR duration_ms >= 0),
  CONSTRAINT fk_tenant_schema_upgrades_tenant_id FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_tenant_schema_upgrades_triggered_by_admin_id FOREIGN KEY (triggered_by_admin_id) REFERENCES system_admins (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_tenant_schema_upgrades_tenant_started ON tenant_schema_upgrades (tenant_id, started_at);
CREATE INDEX ix_tenant_schema_upgrades_run ON tenant_schema_upgrades (run_code);
CREATE INDEX ix_tenant_schema_upgrades_triggered_by_admin_id ON tenant_schema_upgrades (triggered_by_admin_id);
CREATE TRIGGER trg_tenant_schema_upgrades_updated_at BEFORE UPDATE ON tenant_schema_upgrades FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- tenant_backups · MOD-03 — Bản ghi sao lưu theo tenant (FR-09, NFR-41, SCR-23)
CREATE TABLE tenant_backups (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  tenant_id BIGINT NOT NULL,
  backup_type VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
  file_name VARCHAR(255) NULL,
  file_path VARCHAR(500) NULL,
  file_size_bytes BIGINT NULL,
  checksum_sha256 CHAR(64) NULL,
  schema_version VARCHAR(20) NULL,
  offsite_uploaded_at TIMESTAMPTZ NULL,
  error_message VARCHAR(2000) NULL,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ NULL,
  purged_at TIMESTAMPTZ NULL,
  created_by_admin_id BIGINT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenant_backups PRIMARY KEY (id),
  CONSTRAINT ck_tenant_backups_backup_type CHECK (backup_type IN ('SCHEDULED', 'MANUAL', 'PRE_RESTORE')),
  CONSTRAINT ck_tenant_backups_status CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED', 'PURGED')),
  CONSTRAINT ck_tenant_backups_size CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  CONSTRAINT ck_tenant_backups_success_file CHECK (status <> 'SUCCESS' OR (file_path IS NOT NULL AND file_size_bytes IS NOT NULL AND checksum_sha256 IS NOT NULL)),
  CONSTRAINT fk_tenant_backups_tenant_id FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_tenant_backups_created_by_admin_id FOREIGN KEY (created_by_admin_id) REFERENCES system_admins (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_tenant_backups_tenant_status_started ON tenant_backups (tenant_id, status, started_at);
CREATE INDEX ix_tenant_backups_created_by_admin_id ON tenant_backups (created_by_admin_id);
CREATE TRIGGER trg_tenant_backups_updated_at BEFORE UPDATE ON tenant_backups FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

## 11.2. Tenant DB — `db/migration/tenant/V1__init.sql`

```sql
-- db/migration/tenant/V1__init.sql
-- Tenant DB — org-service chạy CHO TỪNG tenant khi khởi tạo (FR-02) hoặc nâng cấp (FR-08)
-- PostgreSQL 18 · mã hoá UTF8 · mọi mốc thời gian là TIMESTAMPTZ

-- Phần mở rộng: kho véc-tơ (ADR-13) và bỏ dấu tiếng Việt khi tìm kiếm. Cụm của tenant tạo sẵn hai phần mở rộng
-- bằng postInitApplicationSQL ngay khi khởi tạo; IF NOT EXISTS để chạy lại được trên cơ sở dữ liệu đã có.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Cấu hình tìm kiếm toàn văn cho tiếng Việt: tách theo khoảng trắng (simple) rồi bỏ dấu (unaccent).
-- PostgreSQL không có từ điển tiếng Việt; to_tsvector với tên cấu hình cố định là IMMUTABLE nên dùng được trong cột sinh.
CREATE TEXT SEARCH CONFIGURATION sflow_vi (COPY = simple);
ALTER TEXT SEARCH CONFIGURATION sflow_vi ALTER MAPPING FOR word, hword, hword_part, asciiword, asciihword, hword_asciipart
  WITH unaccent, simple;

-- Ghi updated_at mỗi lần sửa dòng — PostgreSQL không có ON UPDATE CURRENT_TIMESTAMP
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

-- org_levels · MOD-05 — Định nghĩa cấp tổ chức, tối đa 5 (FR-19)
CREATE TABLE org_levels (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  level_name VARCHAR(100) NOT NULL,
  level_order SMALLINT NOT NULL,
  description VARCHAR(500) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_org_levels PRIMARY KEY (id),
  CONSTRAINT uq_org_levels_level_order UNIQUE (level_order),
  CONSTRAINT ck_org_levels_order CHECK (level_order BETWEEN 1 AND 5)
);
CREATE TRIGGER trg_org_levels_updated_at BEFORE UPDATE ON org_levels FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- departments · MOD-05 — Cây đơn vị tự tham chiếu (FR-20)
CREATE TABLE departments (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  dept_code VARCHAR(30) NOT NULL,
  dept_name VARCHAR(150) NOT NULL,
  description VARCHAR(500) NULL,
  level_id BIGINT NOT NULL,
  parent_id BIGINT NULL,
  manager_id BIGINT NULL,
  deputy_manager_id BIGINT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_departments PRIMARY KEY (id),
  CONSTRAINT uq_departments_dept_code UNIQUE (dept_code),
  CONSTRAINT fk_departments_level_id FOREIGN KEY (level_id) REFERENCES org_levels (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_departments_parent_id FOREIGN KEY (parent_id) REFERENCES departments (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_departments_level_id ON departments (level_id);
CREATE INDEX ix_departments_parent_id ON departments (parent_id);
CREATE INDEX ix_departments_manager_id ON departments (manager_id);
CREATE INDEX ix_departments_deputy_manager_id ON departments (deputy_manager_id);
CREATE TRIGGER trg_departments_updated_at BEFORE UPDATE ON departments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- positions · MOD-05 — Chức danh có thứ bậc (FR-21)
CREATE TABLE positions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  position_code VARCHAR(30) NOT NULL,
  position_name VARCHAR(100) NOT NULL,
  rank_level INTEGER NOT NULL,
  department_id BIGINT NULL,
  description VARCHAR(500) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_positions PRIMARY KEY (id),
  CONSTRAINT uq_positions_position_code UNIQUE (position_code),
  CONSTRAINT ck_positions_rank CHECK (rank_level >= 1),
  CONSTRAINT fk_positions_department_id FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_positions_department_id ON positions (department_id);
CREATE TRIGGER trg_positions_updated_at BEFORE UPDATE ON positions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- users · MOD-05 — Tài khoản kiêm hồ sơ nhân viên. Không có cột vai trò
CREATE TABLE users (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  username VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NULL,
  gender VARCHAR(10) NULL,
  dob DATE NULL,
  avatar_url VARCHAR(500) NULL,
  department_id BIGINT NULL,
  position_id BIGINT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  language VARCHAR(5) NOT NULL DEFAULT 'vi',
  must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  reset_token_hash CHAR(64) NULL,
  reset_token_expiry TIMESTAMPTZ NULL,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  last_login_at TIMESTAMPTZ NULL,
  privacy_notice_ack_at TIMESTAMPTZ NULL,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_users PRIMARY KEY (id),
  CONSTRAINT uq_users_username UNIQUE (username),
  CONSTRAINT uq_users_email UNIQUE (email),
  CONSTRAINT ck_users_gender CHECK (gender IS NULL OR gender IN ('MALE', 'FEMALE', 'OTHER')),
  CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOCKED')),
  CONSTRAINT ck_users_language CHECK (language IN ('vi', 'en')),
  CONSTRAINT ck_users_failed CHECK (failed_login_attempts >= 0),
  CONSTRAINT fk_users_department_id FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_users_position_id FOREIGN KEY (position_id) REFERENCES positions (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_users_dept_status ON users (department_id, status);
CREATE INDEX ix_users_position_id ON users (position_id);
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- roles · MOD-05 — Vai trò do tenant tự tạo (FR-22)
CREATE TABLE roles (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  role_code VARCHAR(30) NOT NULL,
  role_name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_roles PRIMARY KEY (id),
  CONSTRAINT uq_roles_role_code UNIQUE (role_code)
);
CREATE TRIGGER trg_roles_updated_at BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- permissions · MOD-05 — Danh mục 38 quyền cố định, nạp khi khởi tạo tenant (RB-11, BR-27)
CREATE TABLE permissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  perm_code VARCHAR(50) NOT NULL,
  perm_name VARCHAR(150) NOT NULL,
  module VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_permissions PRIMARY KEY (id),
  CONSTRAINT uq_permissions_perm_code UNIQUE (perm_code)
);

-- role_permissions · MOD-05 — Bảng nối vai trò – quyền (n–n)
CREATE TABLE role_permissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  role_id BIGINT NOT NULL,
  permission_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_role_permissions PRIMARY KEY (id),
  CONSTRAINT uq_role_permissions_role_perm UNIQUE (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role_id FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_role_permissions_permission_id FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_role_permissions_permission_id ON role_permissions (permission_id);

-- user_roles · MOD-05 — Bảng nối người dùng – vai trò (n–n)
CREATE TABLE user_roles (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  user_id BIGINT NOT NULL,
  role_id BIGINT NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_user_roles PRIMARY KEY (id),
  CONSTRAINT uq_user_roles_user_role UNIQUE (user_id, role_id),
  CONSTRAINT fk_user_roles_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_user_roles_role_id FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_user_roles_role_id ON user_roles (role_id);

-- position_roles · MOD-05 — Vai trò gán mặc định theo chức danh
CREATE TABLE position_roles (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  position_id BIGINT NOT NULL,
  role_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_position_roles PRIMARY KEY (id),
  CONSTRAINT uq_position_roles_pos_role UNIQUE (position_id, role_id),
  CONSTRAINT fk_position_roles_position_id FOREIGN KEY (position_id) REFERENCES positions (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_position_roles_role_id FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_position_roles_role_id ON position_roles (role_id);

-- tenant_settings · MOD-05 — Cấu hình do Tenant Admin tự quản — đúng một dòng (CH-15, FR-27, FR-70)
CREATE TABLE tenant_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  singleton_key SMALLINT NOT NULL DEFAULT 1,
  logo_url VARCHAR(500) NULL,
  primary_color CHAR(7) NULL,
  display_name VARCHAR(200) NULL,
  llm_api_key_encrypted VARCHAR(500) NULL,
  default_language VARCHAR(5) NOT NULL DEFAULT 'vi',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenant_settings PRIMARY KEY (id),
  CONSTRAINT uq_tenant_settings_singleton_key UNIQUE (singleton_key),
  CONSTRAINT ck_tenant_settings_singleton CHECK (singleton_key = 1),
  CONSTRAINT ck_tenant_settings_color CHECK (primary_color IS NULL OR primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT ck_tenant_settings_default_language CHECK (default_language IN ('vi', 'en'))
);
CREATE TRIGGER trg_tenant_settings_updated_at BEFORE UPDATE ON tenant_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- form_categories · MOD-06 — Lĩnh vực mẫu đơn (FR-29)
CREATE TABLE form_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  category_code VARCHAR(30) NOT NULL,
  category_name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  icon VARCHAR(50) NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_form_categories PRIMARY KEY (id),
  CONSTRAINT uq_form_categories_category_code UNIQUE (category_code)
);
CREATE TRIGGER trg_form_categories_updated_at BEFORE UPDATE ON form_categories FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- workflows · MOD-07 — Định nghĩa quy trình — không đánh phiên bản (FR-36)
CREATE TABLE workflows (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  workflow_code VARCHAR(30) NOT NULL,
  workflow_name VARCHAR(200) NOT NULL,
  description VARCHAR(500) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  created_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_workflows PRIMARY KEY (id),
  CONSTRAINT uq_workflows_workflow_code UNIQUE (workflow_code),
  CONSTRAINT ck_workflows_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  CONSTRAINT fk_workflows_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_workflows_created_by ON workflows (created_by);
CREATE TRIGGER trg_workflows_updated_at BEFORE UPDATE ON workflows FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- workflow_steps · MOD-07 — Bước định nghĩa, nối tiếp theo step_order; phân công hai chiều (FR-37, FR-39)
CREATE TABLE workflow_steps (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  workflow_id BIGINT NOT NULL,
  step_order INTEGER NOT NULL,
  step_code VARCHAR(30) NOT NULL,
  step_name VARCHAR(150) NOT NULL,
  step_type VARCHAR(20) NOT NULL,
  approver_type VARCHAR(30) NOT NULL,
  approver_user_id BIGINT NULL,
  approver_role_id BIGINT NULL,
  approver_rank_level INTEGER NULL,
  handling_department_id BIGINT NULL,
  assignment_rule_type VARCHAR(30) NULL,
  last_assigned_user_id BIGINT NULL,
  fallback_user_id BIGINT NULL,
  sla_hours INTEGER NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_workflow_steps PRIMARY KEY (id),
  CONSTRAINT uq_workflow_steps_wf_code UNIQUE (workflow_id, step_code),
  CONSTRAINT uq_workflow_steps_wf_order UNIQUE (workflow_id, step_order),
  CONSTRAINT ck_workflow_steps_order CHECK (step_order >= 1),
  CONSTRAINT ck_workflow_steps_step_type CHECK (step_type IN ('APPROVAL', 'TASK')),
  CONSTRAINT ck_workflow_steps_approver_type CHECK (approver_type IN ('DEPARTMENT_MANAGER', 'RANK_THRESHOLD', 'SPECIFIC_USER', 'SPECIFIC_ROLE', 'DEPARTMENT_POOL')),
  CONSTRAINT ck_workflow_steps_rank CHECK (approver_rank_level IS NULL OR approver_rank_level >= 1),
  CONSTRAINT ck_workflow_steps_assignment_rule_type CHECK (assignment_rule_type IS NULL OR assignment_rule_type IN ('MANUAL', 'ROUND_ROBIN', 'LOAD_BALANCING', 'QUEUE')),
  CONSTRAINT ck_workflow_steps_sla CHECK (sla_hours IS NULL OR sla_hours > 0),
  CONSTRAINT fk_workflow_steps_workflow_id FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_workflow_steps_approver_user_id FOREIGN KEY (approver_user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_workflow_steps_approver_role_id FOREIGN KEY (approver_role_id) REFERENCES roles (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_workflow_steps_handling_department_id FOREIGN KEY (handling_department_id) REFERENCES departments (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_workflow_steps_last_assigned_user_id FOREIGN KEY (last_assigned_user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_workflow_steps_fallback_user_id FOREIGN KEY (fallback_user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_workflow_steps_approver_user_id ON workflow_steps (approver_user_id);
CREATE INDEX ix_workflow_steps_approver_role_id ON workflow_steps (approver_role_id);
CREATE INDEX ix_workflow_steps_handling_department_id ON workflow_steps (handling_department_id);
CREATE INDEX ix_workflow_steps_last_assigned_user_id ON workflow_steps (last_assigned_user_id);
CREATE INDEX ix_workflow_steps_fallback_user_id ON workflow_steps (fallback_user_id);
CREATE TRIGGER trg_workflow_steps_updated_at BEFORE UPDATE ON workflow_steps FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- workflow_step_conditions · MOD-07 — Điều kiện áp dụng bước, có cấu trúc — không chuỗi biểu thức tự do (FR-38)
CREATE TABLE workflow_step_conditions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  step_id BIGINT NOT NULL,
  field_key VARCHAR(50) NOT NULL,
  operator VARCHAR(20) NOT NULL,
  value VARCHAR(255) NOT NULL,
  logic_operator VARCHAR(5) NULL,
  order_index INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_workflow_step_conditions PRIMARY KEY (id),
  CONSTRAINT uq_workflow_step_conditions_step_order UNIQUE (step_id, order_index),
  CONSTRAINT ck_workflow_step_conditions_operator CHECK (operator IN ('EQ', 'NE', 'GT', 'GTE', 'LT', 'LTE', 'CONTAINS', 'IN')),
  CONSTRAINT ck_workflow_step_conditions_logic_operator CHECK (logic_operator IS NULL OR logic_operator IN ('AND', 'OR')),
  CONSTRAINT fk_workflow_step_conditions_step_id FOREIGN KEY (step_id) REFERENCES workflow_steps (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE TRIGGER trg_workflow_step_conditions_updated_at BEFORE UPDATE ON workflow_step_conditions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- form_templates · MOD-06 — Mẫu đơn — mỗi phiên bản là một bản ghi (FR-30, FR-34, FR-35)
CREATE TABLE form_templates (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  form_code VARCHAR(30) NOT NULL,
  form_name VARCHAR(200) NOT NULL,
  description VARCHAR(500) NULL,
  category_id BIGINT NULL,
  form_type VARCHAR(20) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  workflow_id BIGINT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  archived_at TIMESTAMPTZ NULL,
  archive_reason VARCHAR(20) NULL,
  published_form_code VARCHAR(30) GENERATED ALWAYS AS (CASE WHEN status = 'PUBLISHED' THEN form_code END) STORED,
  created_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_form_templates PRIMARY KEY (id),
  CONSTRAINT uq_form_templates_code_version UNIQUE (form_code, version),
  CONSTRAINT uq_form_templates_published UNIQUE (published_form_code),
  CONSTRAINT ck_form_templates_form_type CHECK (form_type IN ('APPROVAL', 'SERVICE')),
  CONSTRAINT ck_form_templates_version CHECK (version >= 1),
  CONSTRAINT ck_form_templates_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  CONSTRAINT ck_form_templates_archive_reason CHECK (archive_reason IS NULL OR archive_reason IN ('WITHDRAWN', 'SUPERSEDED')),
  CONSTRAINT ck_form_templates_archived CHECK ((status = 'ARCHIVED') = (archived_at IS NOT NULL AND archive_reason IS NOT NULL)),
  CONSTRAINT fk_form_templates_category_id FOREIGN KEY (category_id) REFERENCES form_categories (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_form_templates_workflow_id FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_form_templates_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_form_templates_status_category ON form_templates (status, category_id);
CREATE INDEX ix_form_templates_category_id ON form_templates (category_id);
CREATE INDEX ix_form_templates_workflow_id ON form_templates (workflow_id);
CREATE INDEX ix_form_templates_created_by ON form_templates (created_by);
CREATE TRIGGER trg_form_templates_updated_at BEFORE UPDATE ON form_templates FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- form_fields · MOD-06 — Trường của một phiên bản mẫu đơn (FR-31)
CREATE TABLE form_fields (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  form_id BIGINT NOT NULL,
  field_key VARCHAR(50) NOT NULL,
  field_label VARCHAR(200) NOT NULL,
  field_type VARCHAR(20) NOT NULL,
  order_index INTEGER NOT NULL,
  options VARCHAR(1000) NULL,
  default_value VARCHAR(255) NULL,
  placeholder VARCHAR(255) NULL,
  help_text VARCHAR(500) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_form_fields PRIMARY KEY (id),
  CONSTRAINT uq_form_fields_form_key UNIQUE (form_id, field_key),
  CONSTRAINT ck_form_fields_key CHECK (field_key ~ '^[a-z][a-z0-9_]{0,49}$'),
  CONSTRAINT ck_form_fields_field_type CHECK (field_type IN ('TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'CHECKBOX', 'FILE')),
  CONSTRAINT fk_form_fields_form_id FOREIGN KEY (form_id) REFERENCES form_templates (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE TRIGGER trg_form_fields_updated_at BEFORE UPDATE ON form_fields FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- validation_rules · MOD-06 — Ràng buộc của trường — 1–1 với form_fields (FR-32)
CREATE TABLE validation_rules (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  field_id BIGINT NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  min_length INTEGER NULL,
  max_length INTEGER NULL,
  min_value NUMERIC(15,2) NULL,
  max_value NUMERIC(15,2) NULL,
  custom_pattern VARCHAR(255) NULL,
  allowed_extensions VARCHAR(255) NULL,
  max_size_mb INTEGER NULL,
  error_message VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_validation_rules PRIMARY KEY (id),
  CONSTRAINT uq_validation_rules_field_id UNIQUE (field_id),
  CONSTRAINT ck_validation_rules_size CHECK (max_size_mb IS NULL OR max_size_mb > 0),
  CONSTRAINT ck_validation_rules_len CHECK (min_length IS NULL OR max_length IS NULL OR min_length <= max_length),
  CONSTRAINT ck_validation_rules_val CHECK (min_value IS NULL OR max_value IS NULL OR min_value <= max_value),
  CONSTRAINT fk_validation_rules_field_id FOREIGN KEY (field_id) REFERENCES form_fields (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE TRIGGER trg_validation_rules_updated_at BEFORE UPDATE ON validation_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- tickets · MOD-08 — Đơn từ (FR-43 → FR-58)
CREATE TABLE tickets (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_code VARCHAR(50) NULL,
  form_id BIGINT NOT NULL,
  workflow_id BIGINT NULL,
  current_step_id BIGINT NULL,
  creator_user_id BIGINT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
  submission_round INTEGER NOT NULL DEFAULT 1,
  revision_count SMALLINT NOT NULL DEFAULT 0,
  due_date TIMESTAMPTZ NULL,
  version INTEGER NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tickets PRIMARY KEY (id),
  CONSTRAINT uq_tickets_ticket_code UNIQUE (ticket_code),
  CONSTRAINT ck_tickets_status CHECK (status IN ('DRAFT', 'PENDING', 'REVISION_REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RECALLED')),
  CONSTRAINT ck_tickets_priority CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  CONSTRAINT ck_tickets_round CHECK (submission_round >= 1),
  CONSTRAINT ck_tickets_revision CHECK (revision_count BETWEEN 0 AND 3),
  CONSTRAINT ck_tickets_code_when_sent CHECK (status IN ('DRAFT', 'RECALLED') OR ticket_code IS NOT NULL),
  CONSTRAINT ck_tickets_submitted CHECK (status = 'DRAFT' OR submitted_at IS NOT NULL),
  CONSTRAINT fk_tickets_form_id FOREIGN KEY (form_id) REFERENCES form_templates (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_tickets_workflow_id FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_tickets_creator_user_id FOREIGN KEY (creator_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_tickets_creator_status_created ON tickets (creator_user_id, status, created_at);
CREATE INDEX ix_tickets_status_submitted ON tickets (status, submitted_at);
CREATE INDEX ix_tickets_form_id ON tickets (form_id);
CREATE INDEX ix_tickets_workflow_id ON tickets (workflow_id);
CREATE INDEX ix_tickets_current_step_id ON tickets (current_step_id);
CREATE TRIGGER trg_tickets_updated_at BEFORE UPDATE ON tickets FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ticket_steps · MOD-08 — Bước thể hiện của từng đơn — sinh sẵn khi gửi (FR-45)
CREATE TABLE ticket_steps (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_id BIGINT NOT NULL,
  step_no INTEGER NOT NULL,
  workflow_step_id BIGINT NULL,
  step_name VARCHAR(150) NOT NULL,
  step_type VARCHAR(20) NOT NULL,
  assignee_user_id BIGINT NULL,
  delegated_from_user_id BIGINT NULL,
  assigned_by_rule VARCHAR(30) NULL,
  created_from VARCHAR(20) NOT NULL DEFAULT 'RULE',
  created_by_user_id BIGINT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'WAITING',
  due_date TIMESTAMPTZ NULL,
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ticket_steps PRIMARY KEY (id),
  CONSTRAINT uq_ticket_steps_ticket_no UNIQUE (ticket_id, step_no),
  CONSTRAINT ck_ticket_steps_no CHECK (step_no >= 1),
  CONSTRAINT ck_ticket_steps_step_type CHECK (step_type IN ('APPROVAL', 'TASK')),
  CONSTRAINT ck_ticket_steps_assigned_by_rule CHECK (assigned_by_rule IS NULL OR assigned_by_rule IN ('MANUAL', 'ROUND_ROBIN', 'LOAD_BALANCING', 'QUEUE')),
  CONSTRAINT ck_ticket_steps_created_from CHECK (created_from IN ('RULE', 'MANUAL_FORWARD', 'DELEGATION')),
  CONSTRAINT ck_ticket_steps_status CHECK (status IN ('WAITING', 'IN_PROGRESS', 'DONE', 'FORWARDED', 'SKIPPED')),
  CONSTRAINT fk_ticket_steps_ticket_id FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_steps_workflow_step_id FOREIGN KEY (workflow_step_id) REFERENCES workflow_steps (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_steps_assignee_user_id FOREIGN KEY (assignee_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_steps_delegated_from_user_id FOREIGN KEY (delegated_from_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_steps_created_by_user_id FOREIGN KEY (created_by_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_ticket_steps_assignee_status ON ticket_steps (assignee_user_id, status);
CREATE INDEX ix_ticket_steps_assignee_started ON ticket_steps (assignee_user_id, started_at);
CREATE INDEX ix_ticket_steps_status_due ON ticket_steps (status, due_date);
CREATE INDEX ix_ticket_steps_workflow_step_id ON ticket_steps (workflow_step_id);
CREATE INDEX ix_ticket_steps_delegated_from_user_id ON ticket_steps (delegated_from_user_id);
CREATE INDEX ix_ticket_steps_created_by_user_id ON ticket_steps (created_by_user_id);
CREATE TRIGGER trg_ticket_steps_updated_at BEFORE UPDATE ON ticket_steps FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ticket_field_values · MOD-08 — Giá trị người dùng điền (dạng EAV có kiểm soát)
CREATE TABLE ticket_field_values (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_id BIGINT NOT NULL,
  field_id BIGINT NOT NULL,
  field_value TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ticket_field_values PRIMARY KEY (id),
  CONSTRAINT uq_ticket_field_values_ticket_field UNIQUE (ticket_id, field_id),
  CONSTRAINT fk_ticket_field_values_ticket_id FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_field_values_field_id FOREIGN KEY (field_id) REFERENCES form_fields (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_ticket_field_values_field_id ON ticket_field_values (field_id);
CREATE TRIGGER trg_ticket_field_values_updated_at BEFORE UPDATE ON ticket_field_values FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ticket_approval_logs · MOD-08 — Nhật ký phê duyệt — chỉ ghi thêm, giữ vĩnh viễn (FR-49, NFR-17, NFR-38)
CREATE TABLE ticket_approval_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_id BIGINT NOT NULL,
  ticket_step_id BIGINT NULL,
  submission_round INTEGER NOT NULL,
  actor_user_id BIGINT NOT NULL,
  on_behalf_of_user_id BIGINT NULL,
  action VARCHAR(30) NOT NULL,
  comment TEXT NULL,
  action_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ticket_approval_logs PRIMARY KEY (id),
  CONSTRAINT ck_ticket_approval_logs_round CHECK (submission_round >= 1),
  CONSTRAINT ck_ticket_approval_logs_action CHECK (action IN ('SUBMIT', 'RESUBMIT', 'APPROVE', 'REJECT', 'REQUEST_REVISION', 'FORWARD', 'REASSIGN', 'RECALL', 'CANCEL', 'AUTO_ASSIGN', 'CLAIM', 'TRANSFER_REQUEST', 'CANCEL_REQUEST', 'REQUEST_DECLINED', 'RELEASE')),
  CONSTRAINT fk_ticket_approval_logs_ticket_id FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_approval_logs_ticket_step_id FOREIGN KEY (ticket_step_id) REFERENCES ticket_steps (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_approval_logs_actor_user_id FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_approval_logs_on_behalf_of_user_id FOREIGN KEY (on_behalf_of_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_ticket_approval_logs_ticket_date ON ticket_approval_logs (ticket_id, action_date);
CREATE INDEX ix_ticket_approval_logs_actor_date ON ticket_approval_logs (actor_user_id, action_date);
CREATE INDEX ix_ticket_approval_logs_ticket_step_id ON ticket_approval_logs (ticket_step_id);
CREATE INDEX ix_ticket_approval_logs_on_behalf_of_user_id ON ticket_approval_logs (on_behalf_of_user_id);

-- ticket_attachments · MOD-08 — Tệp đính kèm — tải xuống qua API có kiểm quyền (FR-57, ADR-16)
CREATE TABLE ticket_attachments (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_id BIGINT NOT NULL,
  field_id BIGINT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_type VARCHAR(100) NOT NULL,
  file_size BIGINT NOT NULL,
  uploaded_by BIGINT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ticket_attachments PRIMARY KEY (id),
  CONSTRAINT ck_ticket_attachments_size CHECK (file_size >= 0),
  CONSTRAINT fk_ticket_attachments_ticket_id FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_attachments_field_id FOREIGN KEY (field_id) REFERENCES form_fields (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_attachments_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_ticket_attachments_ticket_id ON ticket_attachments (ticket_id);
CREATE INDEX ix_ticket_attachments_field_id ON ticket_attachments (field_id);
CREATE INDEX ix_ticket_attachments_uploaded_by ON ticket_attachments (uploaded_by);

-- approval_delegations · MOD-08 — Uỷ quyền phê duyệt theo khoảng ngày (FR-56)
CREATE TABLE approval_delegations (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  from_user_id BIGINT NOT NULL,
  to_user_id BIGINT NOT NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  reason VARCHAR(500) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_approval_delegations PRIMARY KEY (id),
  CONSTRAINT ck_approval_delegations_dates CHECK (to_date >= from_date),
  CONSTRAINT ck_approval_delegations_not_self CHECK (from_user_id <> to_user_id),
  CONSTRAINT fk_approval_delegations_from_user_id FOREIGN KEY (from_user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_approval_delegations_to_user_id FOREIGN KEY (to_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_approval_delegations_from_active ON approval_delegations (from_user_id, is_active, from_date, to_date);
CREATE INDEX ix_approval_delegations_to_user_id ON approval_delegations (to_user_id);
CREATE TRIGGER trg_approval_delegations_updated_at BEFORE UPDATE ON approval_delegations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- code_sequences · MOD-08 — Bộ đếm sinh mã đơn — khoá bi quan (FR-44, BR-49, 02 §5.6)
CREATE TABLE code_sequences (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  seq_key VARCHAR(50) NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_code_sequences PRIMARY KEY (id),
  CONSTRAINT uq_code_sequences_seq_key UNIQUE (seq_key),
  CONSTRAINT ck_code_sequences_last CHECK (last_number BETWEEN 0 AND 9999)
);
CREATE TRIGGER trg_code_sequences_updated_at BEFORE UPDATE ON code_sequences FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ticket_transfer_requests · MOD-08 — Đề nghị chuyển việc — trưởng đơn vị quyết (FR-55, UC-F10)
CREATE TABLE ticket_transfer_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_step_id BIGINT NOT NULL,
  requester_user_id BIGINT NOT NULL,
  proposed_user_id BIGINT NULL,
  reason VARCHAR(2000) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  decided_by_user_id BIGINT NULL,
  assigned_user_id BIGINT NULL,
  decision_note VARCHAR(2000) NULL,
  decided_at TIMESTAMPTZ NULL,
  pending_step_id BIGINT GENERATED ALWAYS AS (CASE WHEN status = 'PENDING' THEN ticket_step_id END) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ticket_transfer_requests PRIMARY KEY (id),
  CONSTRAINT uq_ticket_transfer_requests_pending UNIQUE (pending_step_id),
  CONSTRAINT ck_ticket_transfer_requests_reason CHECK (CHAR_LENGTH(reason) >= 5),
  CONSTRAINT ck_ticket_transfer_requests_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  CONSTRAINT ck_ticket_transfer_requests_decided CHECK ((status IN ('PENDING', 'CANCELLED')) OR (decided_at IS NOT NULL)),
  CONSTRAINT ck_ticket_transfer_requests_reject_note CHECK (status <> 'REJECTED' OR decision_note IS NOT NULL),
  CONSTRAINT fk_ticket_transfer_requests_ticket_step_id FOREIGN KEY (ticket_step_id) REFERENCES ticket_steps (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_transfer_requests_requester_user_id FOREIGN KEY (requester_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_transfer_requests_proposed_user_id FOREIGN KEY (proposed_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_transfer_requests_decided_by_user_id FOREIGN KEY (decided_by_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_transfer_requests_assigned_user_id FOREIGN KEY (assigned_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_ticket_transfer_requests_status_created ON ticket_transfer_requests (status, created_at);
CREATE INDEX ix_ticket_transfer_requests_requester ON ticket_transfer_requests (requester_user_id, created_at);
CREATE INDEX ix_ticket_transfer_requests_ticket_step_id ON ticket_transfer_requests (ticket_step_id);
CREATE INDEX ix_ticket_transfer_requests_proposed_user_id ON ticket_transfer_requests (proposed_user_id);
CREATE INDEX ix_ticket_transfer_requests_decided_by_user_id ON ticket_transfer_requests (decided_by_user_id);
CREATE INDEX ix_ticket_transfer_requests_assigned_user_id ON ticket_transfer_requests (assigned_user_id);
CREATE TRIGGER trg_ticket_transfer_requests_updated_at BEFORE UPDATE ON ticket_transfer_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ticket_cancel_requests · MOD-08 — Đề nghị huỷ đơn đang xử lý — người giữ đơn quyết (FR-58, BR-54, CH-05)
CREATE TABLE ticket_cancel_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  ticket_id BIGINT NOT NULL,
  requester_user_id BIGINT NOT NULL,
  reason VARCHAR(2000) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  decided_by_user_id BIGINT NULL,
  decision_note VARCHAR(2000) NULL,
  decided_at TIMESTAMPTZ NULL,
  pending_ticket_id BIGINT GENERATED ALWAYS AS (CASE WHEN status = 'PENDING' THEN ticket_id END) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ticket_cancel_requests PRIMARY KEY (id),
  CONSTRAINT uq_ticket_cancel_requests_pending UNIQUE (pending_ticket_id),
  CONSTRAINT ck_ticket_cancel_requests_reason CHECK (CHAR_LENGTH(reason) >= 5),
  CONSTRAINT ck_ticket_cancel_requests_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  CONSTRAINT ck_ticket_cancel_requests_decided CHECK ((status IN ('PENDING', 'CANCELLED')) OR (decided_at IS NOT NULL)),
  CONSTRAINT ck_ticket_cancel_requests_reject_note CHECK (status <> 'REJECTED' OR decision_note IS NOT NULL),
  CONSTRAINT fk_ticket_cancel_requests_ticket_id FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_cancel_requests_requester_user_id FOREIGN KEY (requester_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ticket_cancel_requests_decided_by_user_id FOREIGN KEY (decided_by_user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_ticket_cancel_requests_status_created ON ticket_cancel_requests (status, created_at);
CREATE INDEX ix_ticket_cancel_requests_requester ON ticket_cancel_requests (requester_user_id, created_at);
CREATE INDEX ix_ticket_cancel_requests_ticket_id ON ticket_cancel_requests (ticket_id);
CREATE INDEX ix_ticket_cancel_requests_decided_by_user_id ON ticket_cancel_requests (decided_by_user_id);
CREATE TRIGGER trg_ticket_cancel_requests_updated_at BEFORE UPDATE ON ticket_cancel_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- notifications · MOD-09 — Thông báo trong ứng dụng; cờ gửi lại thư (FR-59, FR-60)
CREATE TABLE notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  user_id BIGINT NOT NULL,
  type VARCHAR(50) NOT NULL,
  ref_code VARCHAR(50) NULL,
  title VARCHAR(200) NOT NULL,
  content VARCHAR(1000) NOT NULL,
  link VARCHAR(500) NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_notifications PRIMARY KEY (id),
  CONSTRAINT uq_notifications_type_ref UNIQUE (type, ref_code),
  CONSTRAINT ck_notifications_type CHECK (type IN ('TICKET_ASSIGNED', 'TICKET_APPROVED', 'TICKET_REJECTED', 'TICKET_REVISION', 'TICKET_OVERDUE', 'DELEGATION_RECEIVED', 'ACCOUNT_CREATED', 'INVOICE_CREATED', 'TRANSFER_REQUESTED', 'CANCEL_REQUESTED', 'REQUEST_DECIDED', 'CONFIG_WARNING', 'TICKET_CANCELLED')),
  CONSTRAINT fk_notifications_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_notifications_user_read_created ON notifications (user_id, is_read, created_at);
CREATE TRIGGER trg_notifications_updated_at BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- tenant_audit_logs · MOD-02 — Nhật ký hoạt động trong tenant — chỉ ghi thêm (FR-77, NFR-17)
CREATE TABLE tenant_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  actor_user_id BIGINT NULL,
  action VARCHAR(50) NOT NULL,
  target_type VARCHAR(50) NULL,
  target_id VARCHAR(50) NULL,
  detail TEXT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tenant_audit_logs PRIMARY KEY (id),
  CONSTRAINT fk_tenant_audit_logs_actor_user_id FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_tenant_audit_logs_created ON tenant_audit_logs (created_at);
CREATE INDEX ix_tenant_audit_logs_actor_created ON tenant_audit_logs (actor_user_id, created_at);
CREATE INDEX ix_tenant_audit_logs_action_created ON tenant_audit_logs (action, created_at);

-- knowledge_documents · MOD-11 — Tài liệu tri thức — tên, phạm vi đọc và tệp đang phục vụ (FR-68, FR-69). Từng tệp và tiến trình xử lý ở knowledge_files
CREATE TABLE knowledge_documents (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  doc_name VARCHAR(255) NOT NULL,
  description VARCHAR(1000) NULL,
  scope_type VARCHAR(20) NOT NULL DEFAULT 'ALL',
  scope_dept_id BIGINT NULL,
  scope_role_id BIGINT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'UPLOADED',
  active_file_id BIGINT NULL,
  chunk_count INTEGER NULL,
  indexed_at TIMESTAMPTZ NULL,
  uploaded_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_documents PRIMARY KEY (id),
  CONSTRAINT ck_knowledge_documents_scope_type CHECK (scope_type IN ('ALL', 'DEPARTMENT', 'ROLE')),
  CONSTRAINT ck_knowledge_documents_status CHECK (status IN ('UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED')),
  CONSTRAINT fk_knowledge_documents_scope_dept_id FOREIGN KEY (scope_dept_id) REFERENCES departments (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_knowledge_documents_scope_role_id FOREIGN KEY (scope_role_id) REFERENCES roles (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_knowledge_documents_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_knowledge_documents_status_created ON knowledge_documents (status, created_at);
CREATE INDEX ix_knowledge_documents_scope_dept_id ON knowledge_documents (scope_dept_id);
CREATE INDEX ix_knowledge_documents_scope_role_id ON knowledge_documents (scope_role_id);
CREATE INDEX ix_knowledge_documents_active_file_id ON knowledge_documents (active_file_id);
CREATE INDEX ix_knowledge_documents_uploaded_by ON knowledge_documents (uploaded_by);
CREATE TRIGGER trg_knowledge_documents_updated_at BEFORE UPDATE ON knowledge_documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- chat_sessions · MOD-11 — Phiên hỏi đáp (FR-71)
CREATE TABLE chat_sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  user_id BIGINT NOT NULL,
  title VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_chat_sessions PRIMARY KEY (id),
  CONSTRAINT fk_chat_sessions_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_chat_sessions_user_updated ON chat_sessions (user_id, updated_at);
CREATE TRIGGER trg_chat_sessions_updated_at BEFORE UPDATE ON chat_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- chat_messages · MOD-11 — Tin nhắn trong phiên (FR-71, FR-72, FR-73)
CREATE TABLE chat_messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  session_id BIGINT NOT NULL,
  sender_type VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  sources JSONB NULL,
  answer_kind VARCHAR(20) NULL,
  message_code VARCHAR(10) NULL,
  reply_to_message_id BIGINT NULL,
  function_called VARCHAR(50) NULL,
  ticket_refs JSONB NULL,
  rating VARCHAR(20) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_chat_messages PRIMARY KEY (id),
  CONSTRAINT ck_chat_messages_sender_type CHECK (sender_type IN ('USER', 'ASSISTANT')),
  CONSTRAINT ck_chat_messages_answer_kind CHECK (answer_kind IS NULL OR answer_kind IN ('SOURCED', 'TICKET_LOOKUP', 'REFUSED', 'GREETING')),
  CONSTRAINT ck_chat_messages_message_code CHECK (message_code IS NULL OR message_code IN ('MSG-123', 'MSG-124')),
  CONSTRAINT ck_chat_messages_function_called CHECK (function_called IS NULL OR function_called IN ('MY_TICKETS', 'TICKET_DETAIL', 'MY_PENDING_STEPS', 'DEPARTMENT_TICKETS')),
  CONSTRAINT ck_chat_messages_rating CHECK (rating IS NULL OR rating IN ('HELPFUL', 'NOT_HELPFUL')),
  CONSTRAINT fk_chat_messages_session_id FOREIGN KEY (session_id) REFERENCES chat_sessions (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_chat_messages_reply_to_message_id FOREIGN KEY (reply_to_message_id) REFERENCES chat_messages (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_chat_messages_session_created ON chat_messages (session_id, created_at);
CREATE INDEX ix_chat_messages_reply_to_message_id ON chat_messages (reply_to_message_id);
CREATE TRIGGER trg_chat_messages_updated_at BEFORE UPDATE ON chat_messages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- knowledge_files · MOD-11 — Một tệp của tài liệu tri thức, kiêm hàng đợi đánh chỉ mục — mỗi lần tải lên hoặc thay tệp một dòng (FR-68, FR-83, FR-86, rag-decisions.md RAD-07)
CREATE TABLE knowledge_files (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  document_id BIGINT NOT NULL,
  generation INTEGER NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  file_type VARCHAR(20) NOT NULL,
  file_size BIGINT NOT NULL,
  page_count INTEGER NULL,
  content_hash CHAR(64) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'UPLOADED',
  current_stage VARCHAR(20) NULL,
  attempt_count SMALLINT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NULL,
  claimed_at TIMESTAMPTZ NULL,
  failure_reason VARCHAR(30) NULL,
  error_detail VARCHAR(1000) NULL,
  index_version VARCHAR(60) NULL,
  chunk_count INTEGER NULL,
  activated_at TIMESTAMPTZ NULL,
  pending_document_id BIGINT GENERATED ALWAYS AS (CASE WHEN status <> 'INDEXED' THEN document_id END) STORED,
  uploaded_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_files PRIMARY KEY (id),
  CONSTRAINT uq_knowledge_files_doc_generation UNIQUE (document_id, generation),
  CONSTRAINT uq_knowledge_files_pending UNIQUE (pending_document_id),
  CONSTRAINT ck_knowledge_files_generation CHECK (generation >= 1),
  CONSTRAINT ck_knowledge_files_file_type CHECK (file_type IN ('PDF', 'DOCX', 'TXT', 'XLSX')),
  CONSTRAINT ck_knowledge_files_size CHECK (file_size >= 0),
  CONSTRAINT ck_knowledge_files_pages CHECK (page_count IS NULL OR page_count BETWEEN 1 AND 300),
  CONSTRAINT ck_knowledge_files_status CHECK (status IN ('UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED')),
  CONSTRAINT ck_knowledge_files_current_stage CHECK (current_stage IS NULL OR current_stage IN ('EXTRACT', 'CHUNK', 'EMBED', 'INDEX', 'ACTIVATE')),
  CONSTRAINT ck_knowledge_files_attempts CHECK (attempt_count BETWEEN 0 AND 3),
  CONSTRAINT ck_knowledge_files_failure_reason CHECK (failure_reason IS NULL OR failure_reason IN ('SCANNED', 'CHUNK_LIMIT', 'RETRY_EXHAUSTED', 'TOO_LARGE', 'UNREADABLE')),
  CONSTRAINT ck_knowledge_files_chunks CHECK (chunk_count IS NULL OR chunk_count >= 0),
  CONSTRAINT fk_knowledge_files_document_id FOREIGN KEY (document_id) REFERENCES knowledge_documents (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_knowledge_files_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX ix_knowledge_files_status_next ON knowledge_files (status, next_attempt_at);
CREATE INDEX ix_knowledge_files_uploaded_by ON knowledge_files (uploaded_by);
CREATE TRIGGER trg_knowledge_files_updated_at BEFORE UPDATE ON knowledge_files FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- knowledge_chunks · MOD-11 — Đoạn tri thức kèm véc-tơ nhúng — kho véc-tơ của tenant nằm ngay trong Tenant DB (03 ADR-13, BR-78)
CREATE TABLE knowledge_chunks (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  file_id BIGINT NOT NULL,
  seq INTEGER NOT NULL,
  section_path VARCHAR(500) NULL,
  page_from INTEGER NULL,
  page_to INTEGER NULL,
  content TEXT NOT NULL,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,
  embedding VECTOR(768) NOT NULL,
  embedding_model VARCHAR(60) NOT NULL,
  search_text TSVECTOR GENERATED ALWAYS AS (to_tsvector('sflow_vi', content)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_chunks PRIMARY KEY (id),
  CONSTRAINT uq_knowledge_chunks_file_seq UNIQUE (file_id, seq),
  CONSTRAINT ck_knowledge_chunks_seq CHECK (seq >= 1),
  CONSTRAINT fk_knowledge_chunks_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_knowledge_chunks_embedding ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ix_knowledge_chunks_search_text ON knowledge_chunks USING gin (search_text);

-- knowledge_index_runs · MOD-11 — Lịch sử từng lần thử đánh chỉ mục một tệp — bảng Lịch sử xử lý SCR-67 (FR-83, BR-99)
CREATE TABLE knowledge_index_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  file_id BIGINT NOT NULL,
  attempt_no SMALLINT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ NULL,
  stopped_stage VARCHAR(20) NULL,
  result VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
  reason VARCHAR(30) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_index_runs PRIMARY KEY (id),
  CONSTRAINT uq_knowledge_index_runs_file_started UNIQUE (file_id, started_at),
  CONSTRAINT ck_knowledge_index_runs_attempt CHECK (attempt_no BETWEEN 1 AND 3),
  CONSTRAINT ck_knowledge_index_runs_stopped_stage CHECK (stopped_stage IS NULL OR stopped_stage IN ('EXTRACT', 'CHUNK', 'EMBED', 'INDEX', 'ACTIVATE')),
  CONSTRAINT ck_knowledge_index_runs_result CHECK (result IN ('RUNNING', 'SUCCESS', 'RETRY', 'FAILED')),
  CONSTRAINT ck_knowledge_index_runs_reason CHECK (reason IS NULL OR reason IN ('SERVICE_BUSY', 'SCANNED', 'CHUNK_LIMIT', 'RETRY_EXHAUSTED', 'TOO_LARGE', 'UNREADABLE')),
  CONSTRAINT fk_knowledge_index_runs_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE CASCADE ON UPDATE RESTRICT
);

-- llm_usage_logs · MOD-11 — Nhật ký mỗi lượt gọi dịch vụ mô hình và dịch vụ nhúng — đo token, độ trễ (FR-85, NFR-60, RAD-11)
CREATE TABLE llm_usage_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  operation VARCHAR(30) NOT NULL,
  model VARCHAR(60) NOT NULL,
  key_source VARCHAR(20) NOT NULL,
  user_id BIGINT NULL,
  chat_message_id BIGINT NULL,
  file_id BIGINT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NULL,
  result VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_llm_usage_logs PRIMARY KEY (id),
  CONSTRAINT ck_llm_usage_logs_operation CHECK (operation IN ('CHAT_ANSWER', 'QUERY_EMBEDDING', 'DOCUMENT_EMBEDDING', 'KEY_TEST')),
  CONSTRAINT ck_llm_usage_logs_key_source CHECK (key_source IN ('PLATFORM_KEY', 'TENANT_KEY')),
  CONSTRAINT ck_llm_usage_logs_in CHECK (input_tokens >= 0),
  CONSTRAINT ck_llm_usage_logs_out CHECK (output_tokens >= 0),
  CONSTRAINT ck_llm_usage_logs_latency CHECK (latency_ms IS NULL OR latency_ms >= 0),
  CONSTRAINT ck_llm_usage_logs_result CHECK (result IN ('SUCCESS', 'FAILED', 'RATE_LIMITED', 'TIMEOUT')),
  CONSTRAINT fk_llm_usage_logs_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_llm_usage_logs_chat_message_id FOREIGN KEY (chat_message_id) REFERENCES chat_messages (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_llm_usage_logs_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_llm_usage_logs_created ON llm_usage_logs (created_at);
CREATE INDEX ix_llm_usage_logs_operation_created ON llm_usage_logs (operation, created_at);
CREATE INDEX ix_llm_usage_logs_user_id ON llm_usage_logs (user_id);
CREATE INDEX ix_llm_usage_logs_chat_message_id ON llm_usage_logs (chat_message_id);
CREATE INDEX ix_llm_usage_logs_file_id ON llm_usage_logs (file_id);

-- Khoá ngoại vòng: tạo sau khi đủ cả hai bảng
ALTER TABLE departments ADD CONSTRAINT fk_departments_manager_id FOREIGN KEY (manager_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE departments ADD CONSTRAINT fk_departments_deputy_manager_id FOREIGN KEY (deputy_manager_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE tickets ADD CONSTRAINT fk_tickets_current_step_id FOREIGN KEY (current_step_id) REFERENCES ticket_steps (id) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE knowledge_documents ADD CONSTRAINT fk_knowledge_documents_active_file_id FOREIGN KEY (active_file_id) REFERENCES knowledge_files (id) ON DELETE SET NULL ON UPDATE RESTRICT;
```

## 11.3. Kết quả chạy thử trên PostgreSQL 18.6

**Môi trường:** ảnh của cụm `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` *(PostgreSQL 18.6, pgvector 0.8.7)*, `timezone=UTC`. Bộ kiểm dựng trên **một** cụm, mỗi tenant một cơ sở dữ liệu và một vai trò riêng — tái hiện ranh giới tài khoản của `ADR-01` với chi phí của một container; hệ thống chạy thật còn tách mỗi tenant ra một cụm riêng (`12` §6.2), nên ca 18 càng chắc chắn. Các bước: cài `vector`, `unaccent` vào `template1` → tạo vai trò `tenant_anphat_app` **không phải siêu người dùng** → `CREATE DATABASE … OWNER` → `REVOKE CONNECT … FROM PUBLIC`. Chạy theo thứ tự: DDL Master → seed Master → **dưới vai trò của tenant**: DDL Tenant → `V2__seed_catalog` → seed demo An Phát. Dựng thêm tenant Minh Long cùng cách để thử cô lập. **Cả năm tệp chạy không một lỗi.**

| Chỉ số đếm từ catalog | Master | Tenant | Tổng | Khớp thiết kế |
|---|---:|---:|---:|:---:|
| Bảng | 10 | 35 | **45** | ✅ |
| Khoá ngoại | 13 | 70 | **83** | ✅ §4.2 |
| CHECK | 38 | 81 | **119** | ✅ |
| UNIQUE *(kể cả UNIQUE một cột)* | 8 | 31 | **39** | ✅ §6 |
| Chỉ mục *(kể cả khoá chính, UNIQUE)* | 35 | 138 | **173** | ✅ §6 |
| Trigger `set_updated_at` | 9 | 25 | **34** | ✅ §3.1 |
| Cột | 141 | 363 | **504** | ✅ |
| Cột `tenant_id` | 6 | **0** | | ✅ `ADR-01` |

*Số đếm theo lần chạy DDL ở trên. Sau lần chạy đó Master DB thêm cột `service_packages.cpu_limit_millicores` cùng một ràng buộc `CHECK` (còn 505 cột, 120 `CHECK`) — chưa chạy lại trên ảnh của cụm.*
| Sau seed | 3 gói · 3 tenant · 1 hoá đơn · `features_json` đọc đủ ba khoá `ai`, `report`, `tickets` | 38 quyền · 38 quyền của `TENANT_ADMIN` · 16 / 7 quyền của *Quản lý* / *Nhân viên* · 16 người dùng · 11 bước quy trình · 1 đơn với 2 bước | | ✅ |

**Phần mở rộng:** vai trò của tenant tự `CREATE EXTENSION unaccent` được, **`CREATE EXTENSION vector` thì không** *(cần siêu người dùng)* — lý do cụm phải cài sẵn vào `template1` (§4.3, §10.2).

**28 ca thử — 21 ca CSDL phải từ chối và 7 ca phải chạy đúng; đạt cả 28:**

| # | Ca thử | Ràng buộc / kết quả kỳ vọng | Quy tắc được bảo vệ |
|---|---|---|---|
| 1 | IPN gọi lặp cùng `txn_ref` | `uq_payment_transactions_txn_ref` | BR-10 |
| 2 | Xoá mẫu đơn đã có đơn tham chiếu | `fk_tickets_form_id` | §4.3 |
| 3 | Đặt `tickets.status = 'DONE'` | `ck_tickets_status` | Miền giá trị |
| 4 | Chèn dòng thứ hai vào `tenant_settings` | `uq_tenant_settings_singleton_key` | CH-15 |
| 5 | Hai phiên bản `PUBLISHED` cùng `form_code` | `uq_form_templates_published` | BR-31 |
| 6 | Cấp tổ chức thứ 6 | `ck_org_levels_order` | BR-20 |
| 7 | `revision_count = 4` | `ck_tickets_revision` | RB-09 |
| 8 | Hai đề nghị huỷ đang chờ cùng một đơn | `uq_ticket_cancel_requests_pending` | MSG-102 |
| 9 | Tự uỷ quyền cho chính mình | `ck_approval_delegations_not_self` | FR-56 |
| 10 | `tenant_code = 'abc; DROP'` | `ck_tenants_code` | BR-01, chống chèn lệnh khi ghép mã vào tên namespace, tên cụm, tên tài khoản |
| 11 | `code_sequences.last_number = 10000` | `ck_code_sequences_last` | BR-49 — 4 chữ số |
| 12 | Xoá vai trò đang được gán | `fk_user_roles_role_id` | BR-25 |
| 13 | Xoá đơn vị còn đơn vị con | `fk_departments_parent_id` | BR-22 |
| 14 | Hai tệp chưa dùng được cùng một tài liệu tri thức | `uq_knowledge_files_pending` | Không xếp chồng hai lần thay tệp |
| 15 | Lần thử thứ 4 | `ck_knowledge_files_attempts` | BR-99 |
| 16 | Véc-tơ 767 chiều | lỗi *"expected 768 dimensions"* | Số chiều cố định (BR-97) |
| 17 | Tài liệu 301 trang | `ck_knowledge_files_pages` | BR-89 |
| 18 | **Vai trò của tenant An Phát mở CSDL của tenant Minh Long** | lỗi *"permission denied for database"* | `ADR-01`, `REVOKE CONNECT` (`12` §6.2) |
| 19 | `system_admins.must_change_password = NULL` | lỗi *"null value in column"* | Cột bắt buộc |
| 20 | `ticket_approval_logs.action = 'UNCLAIM'` | `ck_ticket_approval_logs_action` | Miền giá trị |
| 21 | Xoá bước đang có đề nghị chuyển việc mà chưa xoá đề nghị | `fk_ticket_transfer_requests_ticket_step_id` | §4.3, thu hồi đơn |
| 22 | Xoá tài liệu tri thức có hai đoạn | còn **0** tệp, **0** đoạn | BR-96 |
| 23 | Tìm theo nghĩa có lọc phạm vi, bỏ đoạn gắn cờ, HNSW quét lặp | trả đúng đoạn gần nhất | BR-92, BR-95 |
| 24 | Tìm từ khoá *"nghi phep"* | khớp đoạn *"nghỉ phép"* | §1.4 |
| 25 | Sửa `tenant_settings` | trigger ghi `updated_at` mới | §3.1 |
| 26 | `ticket_approval_logs.action = 'RELEASE'` | được nhận | SCR-58 |
| 27 | Thu hồi: xoá đề nghị rồi xoá bước, trong một giao dịch | còn đúng 1 bước | §4.3 |
| 28 | Đề nghị huỷ **mới** sau khi đề nghị cũ bị từ chối | được nhận — cột sinh chỉ ràng dòng `PENDING` | MSG-102 |

**Tái lập:** `PYTHONIOENCODING=utf-8 python pgtest.py` trong thư mục bộ sinh — dựng container từ ảnh của cụm, chạy toàn bộ các bước trên, in hai bảng này rồi xoá container.

---

**Lịch sử phiên bản:** v1.0 — 07/10/2026 — Phiên bản chốt. · v1.1 — 21/10/2026 — Chuyển sang PostgreSQL 18 theo hạ tầng `12`; thêm phần tri thức và RAG: 4 bảng `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`, `llm_usage_logs`, cột mới của `knowledge_documents`, `chat_messages`, `service_packages`, `tenant_usages`; đo lại chỉ mục và chạy lại DDL trên ảnh của cụm; 29/10/2026 — `knowledge_index_runs.result` bỏ `CANCELLED` (không thao tác nào sinh ra); 15/11/2026 — khớp hệ thống đang chạy: mỗi tenant một cụm riêng (`tenants.db_host` thay `db_name` làm khoá duy nhất, `db_name` luôn là `tenant`), `service_packages.cpu_limit_millicores` và trần RAM áp thật, phần mở rộng tạo bằng `postInitApplicationSQL` của cụm tenant, seed ba gói theo tên và giá đang bán.

*Hết tài liệu DBD-MTA-01 v1.1.*
