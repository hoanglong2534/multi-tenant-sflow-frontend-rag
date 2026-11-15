# TÀI LIỆU CẤU TRÚC DỰ ÁN

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Cấu trúc dự án (Project Structure) — PRS-MTA-01 |
| **Phiên bản** | v1.1 |
| **Ngày** | 15/11/2026 |
| **Trạng thái** | Approved |

> **Phạm vi.** Cây thư mục của hai repo: repo tài liệu + giao diện và repo backend + hạ tầng (§2). Phần hạ tầng chạy thật ở `12-infra-architecture.md`. Tài liệu trả lời *tệp nào nằm ở đâu và vì sao*. Ranh giới module (ai sở hữu bảng nào, ai được gọi ai) vẫn ở `05-module-structure.md` §1 → §3; cột và kiểu dữ liệu ở `06`; điểm cuối ở `07`.

> **Quy ước trình bày.** Tên thư mục và tệp viết tiếng Anh, phần giải thích viết tiếng Việt. Mỗi dòng trong cây thư mục có tối đa một dòng ghi chú. Tài liệu **không chứa mã nguồn**: chỉ có tên tệp, vai trò của tệp, và tên khoá cấu hình khi chính khoá đó là lý do tệp tồn tại. Mọi nhận định đều dẫn chiếu một mã cụ thể (`ADR-13`, `NFR-49`, `05` §3.3).

> **Quy ước đọc cây.** `◄ MASTER DB` và `◄ TENANT DB` đánh dấu vùng dữ liệu của thực thể. Dòng `───` mở đầu một khối có ràng buộc riêng.

---

## MỤC LỤC

1. [Nguyên tắc tổ chức](#1-nguyên-tắc-tổ-chức)
2. [Quyết định tổ chức repo](#2-quyết-định-tổ-chức-repo)
3. [Cây thư mục gốc](#3-cây-thư-mục-gốc)
4. [Cây thư mục Backend](#4-cây-thư-mục-backend)
5. [Cây `src/main/resources`](#5-cây-srcmainresources)
6. [Cây `src/test`](#6-cây-srctest)
7. [Cây thư mục Frontend](#7-cây-thư-mục-frontend)
8. [Thư mục hạ tầng và vận hành](#8-thư-mục-hạ-tầng-và-vận-hành)
9. [Thứ này đặt ở đâu?](#9-thứ-này-đặt-ở-đâu)
10. [Quy ước đặt tên](#10-quy-ước-đặt-tên)
11. [Ánh xạ cấu trúc ↔ tài liệu thiết kế](#11-ánh-xạ-cấu-trúc--tài-liệu-thiết-kế)
12. [Những điều cố ý KHÔNG làm](#12-những-điều-cố-ý-không-làm)
13. [Điểm đi lệch quy ước cộng đồng](#13-điểm-đi-lệch-quy-ước-cộng-đồng)
14. [Thứ tự dựng khung](#14-thứ-tự-dựng-khung)
15. [Nguồn tham khảo](#15-nguồn-tham-khảo)

---

# 1. NGUYÊN TẮC TỔ CHỨC

## 1.1. Tám nguyên tắc

| # | Nguyên tắc | Ràng buộc gốc | Thể hiện trong cây |
|---|---|---|---|
| **N1** | **Bên ngoài chia theo service, bên trong chia theo tầng.** Mỗi service giữ trọn một hoặc hai module; bên trong mỗi module là `controller/ → service/ → repository/` | `ADR-02`, `04` §1.1, §4.1, `05` §9.1 | `services/*-service/` (§4.1) |
| **N2** | **Vùng dữ liệu đọc được từ đường dẫn.** Thực thể Master DB chỉ nằm ở `org-service`; thực thể Tenant DB nằm ở đúng bảy chủ sở hữu khác. Hai `EntityManagerFactory` quét hai tập gói rời nhau | `ADR-01`, `ADR-04`, `03` §3.10.4 | §4.2, bảng §4.11 |
| **N3** | **`api/` là cửa ngang duy nhất giữa các module.** Module khác chỉ gọi lớp trong `api/`; `entity/` và `repository/` không bao giờ nằm trong `api/` | `04` §4.6, `05` §4.1 | `module/*/api/` |
| **N4** | **Tầng nhân không biết nghiệp vụ.** `libs/common` (MOD-01, MOD-02), gói `g_notify/` (MOD-09) không nhập gói nào của module nghiệp vụ; cần dữ liệu thì đi qua bốn cổng đảo phụ thuộc | `05` §1.2, §3.3 | `infra/port/`, `common/quota/port/`, `common/privacy/port/` |
| **N5** | **Hai nhánh migration không dùng chung tệp nào**, chạy bằng hai cấu hình Flyway riêng | `NFR-34`, `TD-03`, `06` §10.1 | `db/migration/master/`, `db/migration/tenant/` (§5) |
| **N6** | **Điểm mở rộng là thêm tệp, không sửa tệp.** Luật chọn thứ 5, kiểu trường thứ 8, kho véc-tơ thứ hai đều là một tệp hoặc một thư mục mới | `NFR-49`, `NFR-51`, `ADR-13`, `ADR-20` | `assignment/strategy/`, `form-renderer/fields/`, `vectorstore/<adapter>/` |
| **N7** | **Frontend: một feature ↔ một module, một trang ↔ một mã SCR, hai cây tuyến không nối nhau** | `05` §5, `04` §5.1, `OS-04` | `src/features/` (11), `src/routes/` (§7) |
| **N8** | **Ngữ cảnh tenant chỉ được nạp ở ba chỗ đã biết**: `TenantFilter`, bộ trang trí luồng `@Async`, và bộ duyệt tenant của tác vụ nền. Chỗ nào nạp thì chỗ đó xoá | `RR-01`, `04` §8.2, `TD-07` | `infra/filter/`, `infra/context/` |

## 1.2. Hướng phụ thuộc — backend

Đọc theo hàng: gói ở cột trái **được** hay **không được** nhập gói ở hàng tiêu đề.

| Từ \ Tới | `config/` | `infra/` | `common/` | `module/X/api/` | `module/X/` *(ngoài `api/`)* |
|---|---|---|---|---|---|
| `config/` | — | ✅ | ✅ | ✅ | ✅ *(chỉ để khai tên gói quét và đăng ký bộ lọc)* |
| `infra/` *(MOD-01)* | ❌ | — | ✅ | ❌ | ❌ |
| `common/` *(MOD-02)* | ❌ | ❌ | — | ❌ | ❌ |
| `module/g_notify/` *(MOD-09)* | ❌ | `infra/context` để đọc mã tenant | ✅ | ❌ | ❌ |
| `module/Y/` nghiệp vụ | ❌ | `infra/context`, `infra/event`; riêng `a_platform` gọi thêm `infra/provisioning`, `infra/datasource` | ✅ | ✅ **chỉ theo 22 cạnh liền nét của `05` §3.1** | ❌ **tuyệt đối** |

**Bị cấm, không có ngoại lệ:**
- Nhập `entity/`, `repository/`, `service/` của module khác. Module khác nhận DTO trong `api/dto/` (`05` §4.1 quy ước 2).
- `controller/` gọi thẳng `repository/` (`04` §4.1).
- `service/` nhận hoặc trả đối tượng HTTP (`04` §4.1).
- Khai quan hệ JPA giữa một thực thể Master và một thực thể Tenant (§4.11).
- Thêm cạnh làm thành vòng — ví dụ `e_workflow → f_ticket`, `g_notify → c_org` (`05` §3.2).

## 1.3. Hướng phụ thuộc — frontend

Theo hướng một chiều của bulletproof-react *(phần dùng chung → feature → tầng tuyến)*. Luật ESLint `import/no-restricted-paths` trong `eslint.config.js` ép tự động.

| Từ \ Tới | `components/`, `hooks/`, `lib/`, `utils/`, `types/`, `config/`, `locales/` | `features/<khác>/` | `features/<chính nó>/` | `routes/` |
|---|---|---|---|---|
| Phần dùng chung | ✅ | ❌ | — | ❌ |
| `features/<f>/` | ✅ | ❌ **cấm import chéo giữa feature** | ✅ | ❌ |
| `routes/` | ✅ | ✅ *(chỉ import `pages/`)* | — | ✅ |
| `main.tsx`, `App.tsx` | ✅ | ❌ | — | ✅ |

Hai feature cần cùng một thứ thì thứ đó chuyển xuống phần dùng chung, như `components/form-renderer/` dùng cho cả `form-template/` *(xem trước SCR-43)* và `ticket/` *(soạn đơn SCR-52)*.

---

# 2. QUYẾT ĐỊNH TỔ CHỨC REPO

## 2.1. Hai repo — đã chốt theo hạ tầng nhóm dựng

| Repo | Chứa | Ai sửa chính |
|---|---|---|
| **`SaaS-Multi-tenant-SFLOW`** | `docs/` — **nguồn chân lý chung** của cả nhóm · `sflow-frontend/` · `sflow-rag/` — `rag-service` viết bằng Python (§4.8) | Tài liệu: cả nhóm · giao diện · trợ lý ảo |
| **`multi-tenant-sflow-backend-infra`** | `libs/`, `services/` — năm service Spring Boot · `infra/` — manifest K3s của cả sáu service, cụm nền tảng, giám sát nhật ký · `docs/` **bản chép** | Backend Java và hạ tầng |

Cách tổ chức này do nhóm chốt khi dựng hạ tầng (`12` §1.2). Nó thay phương án *một repo chứa cả tài liệu, backend, frontend* của bản trước.

## 2.2. Hệ quả phải giữ

| Hệ quả | Xử lý |
|---|---|
| Tài liệu có hai bản | **Sửa ở repo tài liệu trước**, rồi chép `docs/` sang repo backend. Không sửa tài liệu trực tiếp ở repo backend |
| Hợp đồng API nằm giữa hai repo | `07` là hợp đồng: frontend gọi đúng đường dẫn của `07`, backend phục vụ đúng đường dẫn đó, Traefik định tuyến theo bảng sinh ở `07` §1.14 |
| Thẻ giai đoạn phải gắn ở hai repo | Cùng tên thẻ `v0.<số giai đoạn>` ở cả hai repo (`ADR-18`) |
| Truy vết `FR-xx` trong thông điệp ghi nhận vỡ làm hai | Ghi cùng mã `FR-xx` / `SCR-xx` ở cả hai phía; `git log --grep` chạy ở từng repo |
| Bí mật hạ tầng nằm cạnh mã backend | Không ghi vào manifest đưa lên Git — tạo Secret bằng lệnh trên máy chạy cụm (`NFR-15`, `12` §2.2) |
| Thư mục làm việc trên máy Windows có dấu tiếng Việt | Java trên Windows có thể đọc sai đường dẫn có dấu. **Nhân bản repo backend vào một đường dẫn chỉ gồm ký tự ASCII** |
| `rag-service` nằm ở repo khác với năm service Java | Hai bên nối nhau **chỉ qua hợp đồng** ở `rag-service-contract.md` (`05` §9.5). Ảnh `rag-service` dựng từ repo này; manifest của nó đặt trong `infra/app/` của repo backend cùng bảy service kia |

---

# 3. CÂY THƯ MỤC GỐC

```text
SaaS-Multi-tenant-SFLOW/          ─── REPO TÀI LIỆU + GIAO DIỆN
├── README.md                     giới thiệu, thứ tự đọc tài liệu
├── .gitignore                    node_modules/ · dist/ · *.local · .env*
├── docs/                         bộ tài liệu thiết kế 01 → 07, 11, 12, diagram-*, diagrams/
├── bruno/                        bộ sưu tập API, một thư mục mỗi module (03 §4)
├── sflow-frontend/               ứng dụng React — §7 · Dockerfile của ảnh sflow-frontend
└── sflow-rag/                    rag-service bằng Python — §4.8 · Dockerfile của ảnh rag-service

multi-tenant-sflow-backend-infra/ ─── REPO BACKEND + HẠ TẦNG (12 §8)
├── README.md
├── docs/                         bản chép từ repo tài liệu — không sửa ở đây
├── infra/                        manifest K3s — namespace, CloudNativePG nền tảng, Redis, Redpanda, Tunnel, observability/, apps/ — §8
├── libs/
│   ├── common/                   MOD-02 + định tuyến của MOD-01 — mọi service nhúng — §4.3, §4.4
│   └── workflow-assignment/      bộ phân công của MOD-07, ticket-service nhúng — §4.7
├── services/                     năm service Java — §4.1 (rag-service ở repo tài liệu)
├── perf/                         kịch bản đo tải k6 cho NFR-01, NFR-04, NFR-07
└── .github/                      CI/CD, Dependabot — §8
```

---

# 4. CÂY THƯ MỤC BACKEND

**Từ một ứng dụng sang sáu service.** Backend gồm thư viện `libs/common` và sáu service (`05` §9.1). Bên trong mỗi service, mỗi module **giữ nguyên khuôn gói** của bản một ứng dụng — `controller/ → service/ → repository/ · entity/ · dto/ · mapper/ · api/`. Vì vậy cây chi tiết ở §4.2 → §4.11 vẫn đúng **bên trong service chủ**, đọc theo bảng đổi chỗ dưới đây:

| Bản một ứng dụng | Nay ở | Ghi chú |
|---|---|---|
| Gói gốc `com.sflow` | `com.doan.sflow` | `12` §7.2 |
| `config/` | `config/` **của từng service** | `MasterFlywayConfig` và Flyway nhánh tenant **chỉ có ở `org-service`** |
| `infra/context/`, `infra/filter/`, `infra/datasource/`, `infra/port/` | `libs/common/…/tenancy/` | Mọi service đều tự dựng `TenantContext` từ mã thông báo |
| `infra/provisioning/`, `infra/isolation/`, `infra/health/` | `org-service/…/tenancy/` | Cấp phát, nâng cấp, kiểm chứng cô lập `FR-76` |
| `common/` | `libs/common/` | Riêng `TenantAuditController` (tra cứu `SCR-38`) ở `org-service` |
| `module/a_platform/` | `org-service` | Cùng báo cáo phạm vi nền tảng của `h_report/` |
| `module/b_auth/` | `auth-service` | |
| `module/c_org/` | `org-service` | |
| `module/d_form/` | `form-service` | |
| `module/e_workflow/` | `workflow-service` · `assignment/` thành `libs/workflow-assignment` | Bộ phân công chạy trong giao dịch gửi đơn của `ticket-service` (`05` §9.3) |
| `module/f_ticket/` | `ticket-service` | Cùng báo cáo phạm vi tenant của `h_report/` |
| `module/g_notify/` | `ticket-service` | Ghi thông báo trong ứng dụng, phục vụ chuông; chạy việc *tenant tự kéo* hoá đơn. Thư đi qua bảng hàng đợi do `org-service` gửi |
| `module/h_report/` | tách đôi: phạm vi tenant ở `ticket-service`, phạm vi nền tảng ở `org-service` | `07` §1.14 |
| `module/i_assistant/` | `rag-service` — **viết bằng Python** ở `sflow-rag/` | Khuôn gói riêng ở §4.8, không theo khuôn Java |
| Gọi `module/X/api/` của module ở **service khác** | Đọc: lớp `readmodel/` đọc thẳng Tenant DB · Ghi: HTTP nội bộ `/internal/**` · Gửi thư: ghi dòng vào bảng hàng đợi thư | `05` §9.2 — riêng `rag-service` lấy mọi dữ liệu khác qua API (`05` §9.5) |

**Quy tắc độ sâu.** Khai triển tới cấp tệp: **`module/f_ticket/`** là phân hệ tiêu biểu (§4.6), cùng với những phần bắt buộc — `config/` hai nguồn dữ liệu (§4.2), phần cô lập (§4.3), phần dùng chung kèm xử lý ngoại lệ tập trung (§4.4), cụm Strategy `e_workflow/assignment/` (§4.7), bộ kiểm tra dữ liệu động (§4.6), tác vụ nền (§4.10), toàn bộ `sflow-rag/` (§4.8). Các module còn lại chỉ ghi tới thư mục con (§4.9).

**Vì sao chọn `f_ticket/` (MOD-08) làm phân hệ tiêu biểu:** đây là module phức tạp nhất. Nó có **17 FR**, **9 bảng**, **46 điểm cuối**, **8 màn hình** và **10 popup**. Mọi tuỳ biến của tenant hội tụ ở đây: nó chạy bộ phân công của MOD-07, thi hành `validation_rules` của MOD-06, kiểm hạn mức của MOD-02 và phát thông báo qua MOD-09. Nó cũng giữ đủ ba loại khoá — khoá lạc quan trên đơn, khoá bi quan khi sinh mã đơn (`BR-49`), và khoá bi quan khi nhận việc từ hàng đợi chung — và có một tác vụ nền. Hiểu khuôn của `f_ticket/` thì đọc được mười module còn lại.

## 4.1. Toàn cảnh

```text
multi-tenant-sflow-backend-infra/
├── libs/
│   ├── common/                          ─── MOD-02 + ĐỊNH TUYẾN CỦA MOD-01 · 1 bảng ◄ TENANT DB — §4.3, §4.4
│   │   └── pom.xml                      artifact com.doan:common — mọi service khai phụ thuộc
│   └── workflow-assignment/             ─── BỘ PHÂN CÔNG CỦA MOD-07 · không bảng — §4.7
└── services/
    ├── auth-service/                    ─── MOD-04 · 0 bảng · :8081
    ├── org-service/                     ─── MOD-05 · 10 bảng ◄ TENANT DB · tra cứu nhật ký tenant · MOD-03 ◄ TOÀN BỘ MASTER DB (10 bảng) · cấp phát cụm tenant · Flyway hai nhánh · gửi thư · :8082
    ├── form-service/                    ─── MOD-06 · 4 bảng ◄ TENANT DB · :8083
    ├── workflow-service/                ─── MOD-07 · 3 bảng ◄ TENANT DB · :8084
    ├── ticket-service/                  ─── MOD-08 · 9 bảng ◄ TENANT DB · MOD-09 thông báo · 1 bảng · báo cáo phạm vi tenant · PHÂN HỆ TIÊU BIỂU · :8085
    └── (rag-service)                    ─── MOD-11 · 7 bảng ◄ TENANT DB · pgvector · :8086 — PYTHON, ở repo tài liệu sflow-rag/ (§4.8)
```

**Khung của một service** — năm service Java cùng một khung (`rag-service` có khung Python riêng ở §4.8):

```text
services/<x>-service/
├── pom.xml                              Java 21 · Spring Boot 4.1.x · phụ thuộc com.doan:common · Surefire (*Test) + Failsafe (*IT)
├── Dockerfile                           đa tầng Maven + Temurin 21 → eclipse-temurin:21-jre · org-service thêm postgresql-client (TD-22) + rclone
├── .mvn/ · mvnw · mvnw.cmd              Maven Wrapper
└── src/
    ├── main/
    │   ├── java/com/doan/sflow/
    │   │   ├── <X>ServiceApplication.java  lớp khởi động ở gói gốc
    │   │   ├── config/                  ─── LẮP RÁP: cấu hình Spring của service — §4.2
    │   │   ├── <module>/                ─── module chủ của service, khuôn gói như dưới — §4.6 → §4.9
    │   │   ├── readmodel/               đọc bảng của module ở service khác — CHỈ ĐỌC (05 §9.2)
    │   │   └── internal/                điểm cuối /internal/** cho service khác gọi khi cần GHI — không qua Traefik
    │   └── resources/                   §5
    └── test/                            §6
```

**Khuôn chung của một module nghiệp vụ** — mọi module theo khuôn này, trừ ba chỗ khác biệt có lý do: `a_platform/` chia thêm ba gói con (`05` §2 MOD-03); `e_workflow/` có `assignment/`; MOD-11 viết bằng Python, chia theo chặng của luồng RAG (§4.8).

```text
<module>/
├── controller/      @RestController — nhận và trả DTO, @PreAuthorize theo mã quyền, không chứa quy tắc nghiệp vụ
├── service/         nghiệp vụ, @Transactional, kiểm quyền theo dữ liệu — không biết HTTP
├── repository/      Spring Data JPA — không lọc theo tenant (ADR-01)
├── entity/          @Entity của chính module + enum chỉ dùng nội bộ
├── dto/request/     <Động từ><Danh từ>Request
├── dto/response/    <Danh từ>…Response
├── mapper/          thực thể ↔ DTO — thực thể không lọt ra ngoài module
└── api/             ─── CỬA NGANG cho module CÙNG service (04 §4.6) — khác service thì theo 05 §9.2
```

## 4.2. `config/` — hai nguồn dữ liệu và lắp ráp

```text
config/
├── MasterDataSourceConfig.java          nguồn Master CỐ ĐỊNH + EntityManagerFactory "master" + TransactionManager "master"
│                                        quét thực thể ghi được: DUY NHẤT ở org-service; service khác chỉ đọc Master qua libs/common
├── TenantDataSourceConfig.java          TenantRoutingDataSource + EntityManagerFactory "tenant" + TransactionManager "tenant"
│                                        quét đúng 7 gói — bảng §4.11; thêm module có bảng Tenant thì thêm gói ở ĐÚNG tệp này
├── MasterFlywayConfig.java              CHỈ org-service: gắn Flyway vào nguồn Master, spring.flyway.locations = db/migration/master
├── SecurityConfig.java                  stateless; chuỗi lọc RateLimitFilter → JwtAuthFilter → TenantFilter; tắt CSRF có căn cứ (04 §8.1)
├── MethodSecurityConfig.java            bật @PreAuthorize, nối bộ kiểm quyền của b_auth/authorization/
├── CacheConfig.java                     Redis: siêu dữ liệu tenant · hạn mức gói · tập quyền · bộ đếm tần suất — dùng chung sáu service
├── AsyncConfig.java                     ThreadPoolTaskExecutor có giới hạn + TenantContextTaskDecorator (ADR-12, RR-01)
├── MailOutboxConfig.java                bảng hàng đợi thư ở Master: ghi dòng cùng giao dịch, tiến trình nền gửi và thử lại — dòng mang mã tenant (05 §9.4)
├── SchedulingConfig.java                bật @Scheduled — bộ định thời trong ứng dụng (CH-12)
├── I18nConfig.java                      MessageSource đọc messages/, LocaleResolver theo Accept-Language (FR-78)
├── OpenApiConfig.java                   springdoc, lược đồ bảo mật bearerAuth cho Swagger UI (03 §3.2)
└── SflowProperties.java                 gom khoá sflow.*: khoá AES, khoá ký JWT, thư mục tệp, sflow.assistant.vector-store …
```

**Vì sao hai `EntityManagerFactory` buộc thực thể phải tách gói.** Tài liệu Spring Boot về nhiều `EntityManagerFactory` cho mỗi EMF quét một danh sách gói, và mỗi nhóm repository chỉ ra EMF của mình bằng `entityManagerFactoryRef` (§15 nguồn 3). Nếu thực thể Master và Tenant nằm chung một gói `entity/`, không cách nào chỉ cho mỗi EMF biết lớp nào là của mình. Vì vậy ranh giới Master/Tenant phải là ranh giới gói: MOD-03 sở hữu trọn Master DB (`05` §2 MOD-03), nên cả vùng Master gói gọn trong `org-service`.

**Hai nhánh Flyway chạy theo hai đường khác nhau** (`06` §10.2):

| Nhánh | Chạy bởi | Khi nào | Location |
|---|---|---|---|
| `master/` | Flyway tự động của Spring Boot trong `org-service`, gắn vào nguồn Master qua `MasterFlywayConfig` | Mỗi lần `org-service` khởi động | `classpath:db/migration/master` |
| `tenant/` | `SchemaMigrationService` của `org-service` — Flyway gọi bằng mã, **một đối tượng Flyway cho mỗi CSDL tenant** | Khi khởi tạo tenant (`FR-02`), khi System Admin bấm nâng cấp (`FR-08`), sau phục hồi nếu bản sao cũ hơn (`06` §10.4) | `classpath:db/migration/tenant` |

Hai location **không bao giờ khai chung trong một cấu hình**: Flyway gộp mọi location của một cấu hình thành một tập migration duy nhất (§15 nguồn 10), nên khai chung là trộn hai nhánh. Không service nào tự nâng cấp Tenant DB lúc khởi động (`06` §10.2); năm service còn lại không chạy Flyway.

## 4.3. Cơ chế cô lập — MOD-01 Tenancy *(`libs/common` + `org-service`)*

```text
infra/                                   MOD-01 · không bảng · chỉ phụ thuộc common/ (05 §2 MOD-01)
├── context/
│   ├── TenantContext.java               ThreadLocal giữ mã tenant; current() cho mọi module đọc
│   ├── TenantResolver.java              ba mức mã thông báo → tên miền con → đường dẫn; có mã thông báo thì KHÔNG tin URL (NFR-50)
│   ├── TenantContextTaskDecorator.java  truyền ngữ cảnh + MDC sang luồng @Async, xoá khi tác vụ xong (04 §8.2)
│   ├── TenantScopedRunner.java          tác vụ nền: duyệt tenant, nạp → chạy → xoá cho từng tenant; lỗi một tenant không chặn tenant khác
│   └── DevContextLeakGuard.java         chỉ hồ sơ dev: ném lỗi nếu ngữ cảnh KHÁC RỖNG ở đầu yêu cầu (04 §9.1)
├── filter/
│   ├── JwtAuthFilter.java               bộ lọc thứ 2: kiểm HS256 qua common/security/JwtCodec, đặt sub + tenant; không tra quyền
│   └── TenantFilter.java                bộ lọc thứ 3: tra tenant qua Redis, kiểm trạng thái, set ngữ cảnh + MDC
│                                        → finally XOÁ cả TenantContext lẫn MDC (RR-01) · bộ lọc thứ 1 ở common/ratelimit/
├── datasource/
│   ├── TenantRoutingDataSource.java     kế thừa AbstractRoutingDataSource; ghi đè việc chọn đích để lấy bể từ sổ đăng ký
│   ├── TenantDataSourceRegistry.java    ConcurrentMap mã → bể HikariCP; dựng LƯỜI lần gọi đầu; evict(mã) sau phục hồi
│   ├── TenantDataSourceFactory.java     dựng bể: tối thiểu 0, trần theo 12 §6.2 (RB-06); mật khẩu giải mã qua CryptoService
│   └── IdlePoolEvictionScheduler.java   TÁC VỤ NỀN 1 — mỗi 10 phút đóng bể nhàn rỗi quá 30 phút (NFR-06)
├── provisioning/                      ─── từ đây xuống: CHỈ org-service
│   ├── ProvisioningService.java         provisionDataArea · dropDataArea · restoreDataArea — FR-02, FR-03, FR-09
│   ├── SchemaMigrationService.java      Flyway nhánh tenant/ cho một CSDL: migrate(mã), currentVersion(mã) — FR-08, NFR-35
│   ├── DatabaseNameGuard.java           kiểm mã tenant ^[a-z0-9-]{3,30}$ TRƯỚC khi ghép câu tạo CSDL (04 §8.1)
│   ├── TenantClusterProvisioner.java    tạo namespace tenant-<mã>, Secret tài khoản, Cluster CloudNativePG hai bản theo trần của gói; chờ sẵn sàng; xoá cụm (12 §6.2)
│   └── PgDumpRunner.java                gọi pg_dump / pg_restore có sẵn trong ảnh — sao lưu, phục hồi từng tenant (TD-22)
├── isolation/
│   ├── IsolationProbeService.java       SCR-28: tên CSDL đang phục vụ + cố ý đọc định danh tenant khác → không tìm thấy (FR-76)
│   └── IsolationCheckController.java    điểm cuối EP-01-* của SCR-28, cả hai phạm vi
├── health/
│   └── TenantPoolHealthIndicator.java   liệt kê bể tenant đang mở; chi tiết chỉ cho SA (NFR-13, TD-28)
└── port/
    ├── TenantRegistryPort.java          cổng đảo phụ thuộc — libs/common đọc tenants ở Master qua Redis (05 §9.3)
    └── TenantConnectionInfo.java        thông số kết nối + trạng thái vòng đời trả qua cổng
```

Phần cô lập không có `entity/`, `repository/` hay `api/`: nó không có bảng nào, còn danh sách giao diện công khai của nó là bảng *Giao diện công khai* ở `05` §2 MOD-01. Nếu một thư mục `entity/` xuất hiện ở đây thì đó là lỗi.

## 4.4. `libs/common` — MOD-02 Common và xử lý ngoại lệ tập trung

```text
common/                                  MOD-02 · không phụ thuộc module nào — đáy đồ thị (05 §2 MOD-02)
├── response/
│   ├── ApiResponse.java                 envelope { success, data, meta, error } (04 §6.3, 07 §1.3)
│   ├── PageMeta.java                    page / size / totalElements / totalPages / sort (07 §1.5)
│   └── ApiError.java                    code (MSG-*) · message · action · fields[]
├── exception/                           ─── XỬ LÝ NGOẠI LỆ TẬP TRUNG — một điểm duy nhất (NFR-27, 04 §4.5)
│   ├── GlobalExceptionHandler.java      @RestControllerAdvice DUY NHẤT: ngoại lệ → HTTP → mã MSG-* → envelope lỗi
│   ├── MessageCode.java                 101 hằng MSG-*, gom theo 9 nhóm của 02 §15 — khoá nối máy chủ ↔ bản dịch
│   ├── FieldValidationException.java    400 — @Valid hoặc ràng buộc động sai, kèm fields[]
│   ├── ForbiddenException.java          403 — thiếu mã quyền, hoặc có quyền nhưng không phụ trách đơn vị (BR-76)
│   ├── NotFoundException.java           404 — kể cả định danh của tenant khác, không phân biệt với "không tồn tại"
│   ├── ConflictException.java           409 — khoá lạc quan, trạng thái đã đổi (MSG-34)
│   ├── BusinessRuleException.java       422 — BR-87, vòng uỷ quyền, đùn đẩy vòng tròn
│   ├── QuotaExceededException.java      429 — vượt hạn mức gói (FR-74)
│   ├── RateLimitedException.java        429 — MSG-17 kèm Retry-After (07 §1.8)
│   ├── ExternalServiceException.java    503 — MSG-51, 52, 53, 57
│   └── ErrorResponseFactory.java        dựng envelope lỗi; vết lỗi chỉ ghi nhật ký kỹ thuật, KHÔNG BAO GIỜ trả ra ngoài
├── quota/
│   ├── QuotaService.java                check(loại, số thêm) trước mọi thao tác tạo mới — 02 §5.7
│   ├── QuotaType.java                   7 hạn mức gói
│   └── port/
│       ├── PackageLimitPort.java        đọc gói ở Master qua Redis (05 §9.3)
│       └── QuotaCounterPort.java        ◄── c_org, d_form, f_ticket hiện thực · rag-service tự đếm phần của mình (§4.8)
├── module/
│   ├── ModuleToggleService.java         gói có bật mô-đun không — FR-75
│   └── ModuleCode.java                  mã mô-đun gói dịch vụ
├── audit/                               FR-77 · SCR-38
│   ├── TenantAuditService.java          record(hành động, đối tượng, chi tiết) — CHỈ GHI THÊM (NFR-17)
│   ├── TenantAuditWriter.java           ghi trong CÙNG giao dịch của service gọi — không qua hàng đợi (05 §9.2)
│   ├── TenantAuditLogPurgeScheduler.java  TÁC VỤ NỀN 4 (phần tenant) — dọn > 12 tháng, giữ 4 loại dòng bằng chứng (BR-52)
│   ├── entity/TenantAuditLog.java       ◄ TENANT DB — tenant_audit_logs
│   └── repository/TenantAuditLogRepository.java   không có phương thức sửa; xoá chỉ có truy vấn dọn theo mốc thời gian
├── i18n/
│   └── MessageResolver.java             get(mã MSG, ngôn ngữ) — ngôn ngữ của NGƯỜI NHẬN do bên gọi truyền (BR-69)
├── privacy/port/
│   └── PersonalDataContributorPort.java hợp đồng /internal/personal-data/{userId} — org-service gọi ba service (05 §9.3)
├── security/
│   ├── PermissionCacheService.java      get / evict tập quyền trên Redis — mọi service đọc, org-service xoá ở 6 điểm cuối (ADR-19)
│   ├── PermissionCode.java              38 mã quyền — khớp 01 Phụ lục A và src/config/permissions.ts
│   ├── JwtCodec.java                    ký và kiểm HS256 — b_auth cấp mã, infra/filter kiểm mã (05 §2 MOD-02)
│   ├── CryptoService.java               AES-256-GCM bằng javax.crypto, khoá từ biến môi trường (TD-19)
│   └── PasswordEncoderProvider.java     BCrypt độ mạnh 10 (NFR-16)
├── ratelimit/                           bộ lọc giới hạn tần suất (05 §2 MOD-02, 07 §1.8)
│   ├── RateLimitFilter.java             bộ lọc thứ 1, TRƯỚC JwtAuthFilter: đếm theo (IP, nhóm điểm cuối) trên Redis
│   └── RateLimitPolicy.java             4 nhóm ngưỡng của 07 §1.8
└── util/                                tiện ích thuần, không phụ thuộc Spring, không chứa quy tắc nghiệp vụ
```

**Thứ tự chuỗi bộ lọc** khai ở `config/SecurityConfig.java`, ba lớp ở hai gói:

| Thứ tự | Lớp | Gói | Việc |
|---:|---|---|---|
| 1 | `RateLimitFilter` | `common/ratelimit/` | Chặn gọi dồn dập theo địa chỉ IP — trả 429 `MSG-17` (`07` §1.8) |
| 2 | `JwtAuthFilter` | `infra/filter/` | Xác lập danh tính `sub` + `tenant` — phải chạy trước vì `TenantFilter` lấy mã tenant **từ mã thông báo** (`04` §4.3) |
| 3 | `TenantFilter` | `infra/filter/` | Xác lập `TenantContext` + MDC, **xoá trong `finally`** |
| sau chuỗi | bộ kiểm `@PreAuthorize` | `module/b_auth/authorization/` | Tra tập quyền trong Tenant DB qua bộ đệm — chỉ chạy được **sau** bước 3, vì trước đó chưa biết CSDL nào (`ADR-19`, `05` §2 MOD-04) |

## 4.5. `module/` — quy tắc chung

Mỗi gói con có **tiền tố là chữ cái phân hệ** (`a_` … `i_`). Nhờ vậy cây thư mục xếp đúng thứ tự `A…I` của `01` §5, và tên gói báo ngay phân hệ. Phân hệ J **không có gói `j_*`**, vì nó là yêu cầu xuyên suốt nằm ở `common/` và `infra/` (`ADR-02`).

## 4.6. Phân hệ tiêu biểu — `module/f_ticket/` (MOD-08), khai triển tới tệp

```text
module/f_ticket/                         MOD-08 · Phân hệ F · FR-43 → FR-58, FR-61 · 9 bảng ◄ TENANT DB · EP-08-* (46)
├── controller/
│   ├── TicketController.java            soạn, gửi, danh sách, chi tiết, thu hồi — SCR-51, 52, 53, 54, 55
│   ├── TicketStepController.java        duyệt, từ chối, yêu cầu hiệu chỉnh, chuyển tiếp, ghi đè — SCR-54-M1 → M5
│   ├── TicketRequestController.java     xin chuyển việc, đề nghị huỷ, quyết định đề nghị — SCR-54-M7, M8, SCR-56
│   ├── DelegationController.java        uỷ quyền phê duyệt — SCR-57
│   ├── AttachmentController.java        tải lên và tải xuống CÓ KIỂM QUYỀN, không phục vụ tĩnh — FR-57, ADR-16
│   └── QueueController.java             hàng đợi việc chung, tự nhận việc có khoá dòng — SCR-58
├── service/
│   ├── TicketDraftService.java          FR-43 — lưu nháp, KHÔNG kiểm ràng buộc
│   ├── TicketSubmitService.java         FR-44, 45, 46 — điều phối UC-F02 trong một giao dịch; quá 7 bước → đẩy Tenant Admin (BR-51)
│   ├── TicketCodeGenerator.java         FR-44 — khoá bi quan dòng code_sequences (BR-49, 02 §5.6)
│   ├── TicketAssignmentContextBuilder.java  gom dữ liệu MOD-08 truyền cho AssignmentEngine: người đã xử lý, uỷ quyền, tải (05 §2 MOD-07)
│   ├── TicketStepProcessService.java    FR-50, 51 — duyệt, từ chối, yêu cầu hiệu chỉnh ≤ 3 lần (RB-09); hoàn tất khi hết bước chưa xử lý
│   ├── TicketForwardService.java        FR-52 — chèn bước, chặn đùn đẩy vòng tròn, kiểm lại trần 7 bước
│   ├── TicketRevisionService.java       FR-53 — tính lại bước chưa xử lý (02 §5.5)
│   ├── TicketReassignService.java       FR-54, 55 — ghi đè người xử lý, xin chuyển việc
│   ├── TicketRecallCancelService.java   FR-47, 58 — thu hồi, đề nghị huỷ, người gửi tự huỷ đơn chờ hiệu chỉnh (NOTI-13)
│   ├── QueueClaimService.java           nhận việc từ hàng đợi chung — khoá dòng ticket_steps (07 EP-08-29)
│   ├── DelegationService.java           FR-56 — chặn chồng lấn và chặn vòng uỷ quyền
│   ├── AttachmentService.java           FR-57 — Tika dò kiểu thật, trần kích thước, tên sinh lại chặn đi ngang thư mục
│   ├── TicketAccessGuard.java           kiểm quyền theo dữ liệu, lớp thứ hai: có quyền VÀ thật sự phụ trách (BR-58, BR-76)
│   └── OverdueStepScheduler.java        TÁC VỤ NỀN 2 — quét ticket_steps; CHỈ cảnh báo, không tự chuyển (FR-61, BR-71)
├── validation/                          ─── BỘ KIỂM TRA DỮ LIỆU ĐỘNG — đọc validation_rules, không dùng annotation (TD-09)
│   ├── DynamicFormValidator.java        điều phối: duyệt trường của ĐÚNG phiên bản mẫu đơn, gom lỗi theo field_key → 400
│   ├── FieldValueParser.java            chuỗi nhập → giá trị theo 7 kiểu FieldType
│   ├── RequiredCheck.java               is_required
│   ├── LengthCheck.java                 min_length / max_length
│   ├── RangeCheck.java                  min_value / max_value
│   ├── PatternCheck.java                custom_pattern — gọi SafePatternMatcher
│   ├── FileCheck.java                   allowed_extensions / max_size_mb trên trường FILE
│   ├── SafePatternMatcher.java          biểu thức do tenant nhập: trần độ dài mẫu và chuỗi, so khớp có thời hạn (RR-11)
│   └── FieldViolation.java              một lỗi = field_key + error_message do tenant khai
├── repository/
│   ├── TicketRepository.java            truy vấn có khoá lạc quan theo cột phiên bản
│   ├── TicketStepRepository.java        có truy vấn khoá dòng cho nhận việc từ hàng đợi
│   ├── TicketFieldValueRepository.java
│   ├── TicketApprovalLogRepository.java CHỈ GHI THÊM — không có phương thức sửa hay xoá (NFR-17)
│   ├── TicketAttachmentRepository.java
│   ├── ApprovalDelegationRepository.java
│   ├── CodeSequenceRepository.java      SELECT … FOR UPDATE khi sinh mã đơn (BR-49)
│   ├── TicketTransferRequestRepository.java
│   └── TicketCancelRequestRepository.java
├── entity/                              ◄ TENANT DB — 9 bảng
│   ├── Ticket.java                      @Version; form_id trỏ thẳng bản ghi phiên bản — KHÔNG có cột số phiên bản mẫu đơn
│   ├── TicketStep.java                  thể hiện của bước; KHÔNG có cờ bước cuối
│   ├── TicketFieldValue.java
│   ├── TicketApprovalLog.java
│   ├── TicketAttachment.java
│   ├── ApprovalDelegation.java
│   ├── CodeSequence.java                bộ đếm theo mẫu đơn và tháng, trần 9999
│   ├── TicketTransferRequest.java       FR-55
│   ├── TicketCancelRequest.java         FR-58 — đơn vẫn PENDING, không có trạng thái "chờ huỷ"
│   ├── TicketStepStatus.java            enum nội bộ
│   ├── StepCreatedFrom.java             enum nội bộ
│   └── ApprovalAction.java              enum nội bộ — 15 giá trị (02 §9.1)
├── dto/
│   ├── request/                         SubmitTicketRequest · ProcessStepRequest · ForwardStepRequest · …
│   └── response/                        TicketDetailResponse · TicketTimelineResponse · …
├── mapper/
│   └── TicketMapper.java                thực thể ↔ DTO
└── api/                                 ─── GIAO DIỆN CÔNG KHAI — đúng 4 dòng ở 05 §2 MOD-08, cộng 1 cổng hạn mức
    ├── TicketQueryService.java          search(...) cho MOD-10 · findByIdForUser(...) đã áp quyền cho MOD-11 (FR-72)
    ├── TicketStatisticsService.java     số liệu cho SCR-29, 59, 60
    ├── TicketPersonalDataContributor.java  hiện thực PersonalDataContributorPort — FR-79
    ├── TicketQuotaCounter.java          hiện thực QuotaCounterPort — số đơn/tháng + dung lượng tệp đính kèm
    └── dto/                             DTO liên module + enum module khác cần đọc: TicketStatus, Priority
```

**Cách đọc.** Trục dọc là `controller/ → service/ → repository/`. `validation/` là bộ máy kiểm ràng buộc động. MOD-06 **khai** ràng buộc, MOD-08 **thi hành** (`05` §2 MOD-06), nên bộ kiểm nằm ở đây và đọc bản ghi `validation_rules` qua `ValidationRuleQueryService` của `d_form/api/`. Mỗi nhóm cột của `validation_rules` có một lớp kiểm riêng. Thêm một loại ràng buộc là thêm một lớp, không sửa `DynamicFormValidator`. `TicketSubmitService` và `TicketRevisionService` gọi bộ kiểm; `TicketDraftService` thì không (`FR-43`).

## 4.7. Cụm Strategy — `module/e_workflow/` (MOD-07), khai triển tới tệp

```text
module/e_workflow/                       MOD-07 · Phân hệ E · FR-36 → FR-42 · 3 bảng ◄ TENANT DB · EP-07-* (20)
├── controller/
│   ├── WorkflowController.java          SCR-45, 46 — vòng đời quy trình, sắp thứ tự bước, xuất bản
│   ├── WorkflowStepController.java      SCR-47 chi tiết bước và phân công hai chiều · SCR-48 điều kiện áp dụng bước
│   └── WorkflowDiagramController.java   SCR-49 — sơ đồ tự sinh, chỉ xem
├── service/
│   ├── WorkflowService.java             FR-36, 37 — bước nối tiếp theo step_order, tối đa 7 (RB-08)
│   ├── StepConditionService.java        FR-38 — field_key / operator / value nối VÀ, HOẶC; không bộ phân tích biểu thức
│   └── StepAssignmentConfigService.java FR-39 — khai hai chiều ở mức bước; KHÔNG mặc định toàn cục, KHÔNG mặc định theo đơn vị (BR-86)
├── condition/
│   └── ConditionEvaluator.java          so điều kiện có cấu trúc với dữ liệu đơn — 8 ConditionOperator (02 §5.1)
├── assignment/                          ─── PHÂN CÔNG HAI CHIỀU — FR-39 · ADR-20 · NFR-49
│   ├── stage/                           ─── BỐN GIAI ĐOẠN BR-44 — NẰM NGOÀI MỌI STRATEGY, chạy đúng thứ tự
│   │   ├── CandidateStage.java          GĐ 1 — gọi đúng một CandidateResolver theo approver_type; bước chuyển tiếp tay trả người đã chỉ định
│   │   ├── DelegationStage.java         GĐ 2 — THAY người đang uỷ quyền đi vắng, rồi loại trùng (02 §5.4)
│   │   ├── ExclusionStage.java          GĐ 3 — loại người khoá hoặc đã xoá, chính người gửi, người đã xử lý đơn
│   │   ├── SelectionStage.java          GĐ 4 — một ứng viên thì trả luôn (BR-43); nhiều hơn mới tra AssignmentStrategyRegistry
│   │   └── FallbackResolver.java        nhóm rỗng → fallback_user, không có thì Tenant Admin + NOTI-12 (BR-46, UC-F02 E4)
│   ├── candidate/                       ─── CHIỀU 1 — 5 CÁCH XÁC ĐỊNH NHÓM ỨNG VIÊN (ApproverType) — tách rời, chạy trước
│   │   ├── CandidateResolver.java       giao diện chung của 5 cách
│   │   ├── CandidateResolverRegistry.java   gom 5 hiện thực theo ApproverType
│   │   ├── DepartmentManagerResolver.java   DEPARTMENT_MANAGER — leo cây đơn vị qua DepartmentQueryService
│   │   ├── RankThresholdResolver.java   RANK_THRESHOLD — qua PositionQueryService
│   │   ├── SpecificUserResolver.java    SPECIFIC_USER
│   │   ├── SpecificRoleResolver.java    SPECIFIC_ROLE — qua RoleQueryService
│   │   └── DepartmentPoolResolver.java  DEPARTMENT_POOL — thành viên bộ phận xử lý
│   └── strategy/                        ─── CHIỀU 2 — 4 LUẬT CHỌN (AssignmentRuleType) — MẪU STRATEGY, MỖI LUẬT MỘT TỆP
│       ├── AssignmentStrategy.java      giao diện: chọn trong nhóm ĐÃ QUA GĐ 1–3; không biết gì về ba giai đoạn trước
│       ├── AssignmentStrategyRegistry.java  Map<AssignmentRuleType, AssignmentStrategy> do Spring gom từ mọi hiện thực
│       ├── RoundRobinStrategy.java      ROUND_ROBIN — khoá dòng workflow_steps, cập nhật last_assigned_user_id (BR-45)
│       ├── LoadBalancingStrategy.java   LOAD_BALANCING — ít bước chưa xong nhất; hoà → MAX(started_at) cũ nhất (06 §1.1)
│       ├── QueueStrategy.java           QUEUE — không giao ai, đưa vào hàng đợi chung SCR-58
│       └── ManualStrategy.java          MANUAL — giao tay
├── repository/
│   ├── WorkflowRepository.java
│   ├── WorkflowStepRepository.java      có truy vấn SELECT … FOR UPDATE cho RoundRobinStrategy
│   └── WorkflowStepConditionRepository.java
├── entity/                              ◄ TENANT DB — 3 bảng
│   ├── Workflow.java                    không đánh phiên bản
│   ├── WorkflowStep.java                approver_type · assignment_rule_type · last_assigned_user_id — KHÔNG cờ bước cuối
│   ├── WorkflowStepCondition.java       field_key / operator / value
│   ├── ApproverType.java                enum 5 giá trị
│   ├── AssignmentRuleType.java          enum 4 giá trị — luật thứ 5 thêm MỘT giá trị ở đây
│   ├── ConditionOperator.java           enum 8 giá trị
│   └── StepType.java · WorkflowStatus.java · LogicOperator.java
├── dto/ · mapper/
└── api/                                 ─── 5 dịch vụ công khai của 05 §2 MOD-07
    ├── WorkflowQueryService.java        MOD-06, MOD-08 lấy định nghĩa quy trình
    ├── StepGenerationService.java       02 §5.1 — sinh danh sách bước khi gửi đơn, dùng ConditionEvaluator
    ├── AssignmentEngine.java            CỬA VÀO DUY NHẤT của phân công: gọi stage/ theo thứ tự 1 → 2 → 3 → 4
    ├── WorkflowValidationService.java   FR-42 — BR-41, BR-87, bước giải ra > 1 ứng viên phải khai luật chọn
    ├── WorkflowDiagramService.java      FR-41 — mô hình sơ đồ cho SCR-49
    └── dto/
        ├── TicketAssignmentContext.java dữ liệu MOD-08 truyền vào: người gửi, người đã xử lý, uỷ quyền hiệu lực, tải hiện tại (05 §2 MOD-07)
        └── AssignmentResult.java        người được giao · vào hàng đợi · dự phòng kèm cảnh báo cấu hình
```

**Ba chỗ cây thể hiện đúng `ADR-20` và `BR-44`:**

1. **Bốn giai đoạn của `BR-44` nằm ở `assignment/stage/`, ngoài `strategy/`.** `AssignmentEngine` gọi `CandidateStage → DelegationStage → ExclusionStage → SelectionStage`. Chỉ `SelectionStage` chạm tới `strategy/`, và chỉ khi nhóm có nhiều hơn một người. Lớp luật chọn không bao giờ thấy người đang uỷ quyền hay người gửi đơn — hai việc đó đã xong trước khi nhóm tới tay nó.
2. **Năm cách xác định nhóm ứng viên nằm ở `assignment/candidate/`**, một thành phần tách rời. `strategy/` không nhập gì từ `candidate/`, và ngược lại.
3. **Bốn luật chọn là bốn tệp riêng**, cùng hiện thực `AssignmentStrategy`.

**Phép đo của `NFR-49` khi thêm luật chọn thứ 5:**

| Thay đổi | Số tệp |
|---|---:|
| Thêm `assignment/strategy/<Tên>Strategy.java` | 1 tệp mới |
| Thêm một giá trị vào `entity/AssignmentRuleType.java` | 1 dòng |
| Thêm `db/migration/tenant/V<n>__…sql` nới ràng buộc `CHECK` (`06` §10.3 quy tắc 4) | 1 tệp mới |
| Thêm nhãn luật vào `locales/{vi,en}/e_workflow.json` (SCR-47) | 2 dòng |
| Thêm ca kiểm thử `algorithm/selection/<Tên>StrategyTest.java` | 1 tệp mới |
| **Sửa 4 tệp luật cũ · `candidate/` · `stage/` · `AssignmentStrategyRegistry`** | **0 dòng** |

## 4.8. Phân hệ I — `sflow-rag/` (MOD-11, `rag-service` viết bằng Python), khai triển đầy đủ

```text
sflow-rag/                               MOD-11 · Phân hệ I · FR-68 → FR-73, FR-81 → FR-86 · 7 bảng ◄ TENANT DB · EP-11-* (24) · GĐ3 · Python 3.13
├── pyproject.toml · uv.lock             phụ thuộc ghim chính xác; cấu hình ruff, mypy, pytest, import-linter
├── Dockerfile                           hai tầng: uv cài theo uv.lock → python:3.13-slim · uid 10001 · một tiến trình · cổng 8086
├── .dockerignore                        chặn .env, .venv/, data/, tests/, eval/, dev/ khỏi ảnh
├── deploy/k8s/                          manifest K3s nháp (Deployment một bản sao, Service, ConfigMap, PVC) — chép sang infra/app/
├── docker-compose.dev.yml               PostgreSQL 18 + pgvector, Redis cho máy phát triển
├── .env.example                         mọi biến môi trường — không chứa giá trị thật
├── src/sflow_rag/
│   ├── main.py                          tạo ứng dụng FastAPI, gắn router, bộ xử lý lỗi, khởi động bộ chạy nền
│   ├── config.py                        MỘT chỗ đọc địa chỉ service khác (SFLOW_URL_*), bí mật, Redis, thư mục tệp
│   ├── common/                          ─── TƯƠNG ĐƯƠNG libs/common CỦA SERVICE JAVA
│   │   ├── envelope.py                  khuôn {success, data, meta, error} (07 §1.3)
│   │   ├── errors.py                    lỗi nghiệp vụ → mã HTTP + MSG-*; 500 kèm mã tham chiếu, không lộ vết lỗi (NFR-27)
│   │   ├── messages.py                  câu báo vi/en theo Accept-Language
│   │   └── paging.py                    page đếm từ 0, size ≤ 100, sort theo danh sách cho phép (07 §1.5)
│   ├── security/
│   │   ├── jwt.py                       kiểm HS256 bằng cùng khoá với service Java; đọc sub, tenant (ADR-15)
│   │   ├── access_profile.py            hồ sơ quyền của người hỏi qua org_client, đệm 30 giây (05 §9.5)
│   │   ├── guards.py                    dependency kiểm quyền và mô-đun trợ lý của gói (MSG-30, MSG-31)
│   │   ├── audit.py                     nhật ký tenant về khoá riêng qua org_client, sau khi thao tác xong; khoá hỏng ghi tối đa một dòng mỗi 10 phút
│   │   └── reader_scope.py              phạm vi đọc của người hỏi: chuỗi đơn vị tổ tiên + vai trò, người quản lý kho đọc hết (BR-92)
│   ├── clients/                         ─── ĐƯỜNG DUY NHẤT TỚI SERVICE KHÁC — rag-service-contract.md
│   │   ├── http.py                      httpx dùng chung: thời hạn chờ, chuyển tiếp mã thông báo hoặc gắn mã xác thực nội bộ, đổi lỗi
│   │   ├── platform_client.py           thông số Tenant DB, trạng thái tenant, hạn mức gói · giữ chỗ, hoàn lượt hỏi · số đoạn
│   │   ├── org_client.py                hồ sơ quyền · tên đơn vị, vai trò, người · khoá mô hình ngôn ngữ · nhật ký tenant
│   │   ├── ticket_client.py             API đơn 07 bằng mã thông báo của người hỏi · dung lượng tệp đính kèm
│   │   └── schemas.py                   mô hình Pydantic của MỌI phản hồi từ service khác — BE giả lập dựng từ chính các mô hình này
│   ├── tenancy/
│   │   ├── registry.py                  thông số tenant qua platform_client, đệm Redis 5 phút; tenant bị khoá → từ chối
│   │   ├── pools.py                     MỘT bể kết nối mỗi tenant, mở lười, thu hồi sau 30 phút; cấp qua dependency, trả trong finally (RR-01)
│   │   └── usage.py                     mức dùng qua platform_client — tháng hiện tại đệm Redis 30 giây, xoá khi giữ chỗ / hoàn lượt
│   ├── migrations/
│   │   ├── V1__knowledge.sql            7 bảng (06 §3.3.29 → §3.3.35) — không khoá ngoại sang bảng của module khác
│   │   ├── V2__index_runs_no_cancelled.sql  bỏ kết quả "huỷ" khỏi lịch sử lần thử — kịch bản đã áp không sửa, chỉ thêm kịch bản mới
│   │   └── runner.py                    áp cho từng tenant lúc chạm lần đầu, dưới pg_advisory_xact_lock; ghi bảng rag_schema_version
│   ├── knowledge/                       ─── KHO TÀI LIỆU — FR-68, FR-69, FR-82
│   │   ├── api.py                       EP-11-01 → 09, 22 — SCR-61, 62, 67
│   │   ├── service.py                   tải lên: kiểm BR-89, BR-90, lưu tệp, ghi tài liệu rồi xếp hàng
│   │   ├── browse.py                    đọc: bảng kèm số liệu đầu trang, chi tiết, đoạn, tệp gốc theo phạm vi đọc
│   │   ├── manage.py                    sửa: tên, phạm vi, thay tệp (BR-98), xử lý lại, xoá = một giao dịch (BR-96)
│   │   ├── views.py                     đọc bản ghi rồi dựng dòng / chi tiết — một lần gọi org-service cho cả trang
│   │   ├── repository.py                SQL trên knowledge_documents, knowledge_files, knowledge_chunks, knowledge_index_runs
│   │   ├── rows.py                      dựng dòng tài liệu: tệp đang phục vụ / tệp đang chờ → tiến trình, lỗi, bản thay, lịch sử
│   │   ├── quota.py                     dung lượng (chung với tệp đính kèm đơn) và trần số đoạn trước khi nhận tệp (BR-90)
│   │   ├── ai_api.py                    EP-11-10 → 13, 21 — SCR-63, 69 (cùng quyền quản lý kho)
│   │   ├── ai_key.py                    khoá riêng FR-70: dạng che, lưu = mã hoá rồi gửi org_client, gỡ, thử bằng một lượt nhúng (KEY_TEST)
│   │   ├── ai_usage.py                  mức dùng FR-85: lượt hỏi của platform_client + số đoạn, tài liệu, dung lượng + token, lượt theo ngày
│   │   ├── ai_schemas.py                thân và phản hồi khớp kiểu dữ liệu của giao diện trang khoá, trang mức dùng
│   │   └── usage_logs.py                SQL trên llm_usage_logs: ghi lượt thử khoá, cộng token, đếm lượt hỏi theo ngày giờ Việt Nam
│   ├── storage/
│   │   └── file_store.py                tệp gốc trong cây thư mục của tenant trên volume (ADR-16) — tải lên ghi, đánh chỉ mục đọc
│   ├── ingestion/                       ─── BÓC TÁCH, CHIA ĐOẠN — hàm thuần, không chạm CSDL
│   │   ├── file_check.py                kiểm tệp lúc tải lên: loại theo chữ ký nội dung, cỡ, số trang, số dòng (BR-89, NFR-19)
│   │   ├── extract/                     pypdf · python-docx · TXT (charset-normalizer) · openpyxl; phát hiện bản quét
│   │   ├── chunker.py                   chia theo Chương / Mục / Điều, ~512 token chồng 50; bảng tính theo nhóm dòng (02 §5.10)
│   │   └── flagger.py                   gắn cờ đoạn giống câu ra lệnh cho trợ lý (BR-95) — không chặn tài liệu
│   ├── indexing/                        ─── ĐÁNH CHỈ MỤC CHẠY NỀN — FR-86 · 02 §5.11 · ADR-26
│   │   ├── queue.py                     nhận việc: UPDATE … FOR UPDATE SKIP LOCKED trên knowledge_files — không chạy trùng
│   │   ├── pipeline.py                  năm giai đoạn EXTRACT → CHUNK → EMBED → INDEX → ACTIVATE; lỗi tạm thời → lùi 1 rồi 5 phút, tối đa 3 lần (BR-99)
│   │   ├── store.py                     SQL: lịch sử lần thử, giai đoạn, ghi đoạn + véc-tơ, KÍCH HOẠT trong MỘT giao dịch (BR-98), nhật ký mức dùng
│   │   └── worker.py                    TÁC VỤ NỀN 9 — luồng nền; quét bù mỗi 2 phút và lúc khởi động; mỗi tenant tối đa một việc
│   ├── vectorstore/                     ─── RANH GIỚI KHO VÉC-TƠ — ADR-13
│   │   ├── seal.py                      dấu niêm phong — import-linter cấm mọi gói ngoài vectorstore/ nhập (ADR-27)
│   │   ├── authorized.py                AuthorizedChunk: kiểu đoạn ĐÃ QUA BỘ LỌC — thiếu dấu niêm phong thì không tạo được
│   │   └── pg_vector_store.py           hàm search DUY NHẤT: MỘT câu SQL nối đoạn → tệp → tài liệu, lọc phạm vi, rồi xếp hạng <=> · RRF khi bật tìm kiếm lai
│   ├── retrieval/                       ─── TRUY XUẤT — 02 §5.9
│   │   ├── retriever.py                 phạm vi đọc từ hồ sơ quyền → véc-tơ câu hỏi (bộ nhúng theo khoá của tenant) → search → ngưỡng có căn cứ → top-5 AuthorizedChunk; mỗi tài liệu một đoạn cho tài liệu liên quan
│   │   └── citation.py                  HẬU KIỂM: chỉ giữ [n] trỏ đúng đoạn đã cấp; không còn trích dẫn hợp lệ → MSG-123 (BR-94)
│   ├── chat/                            ─── HỘI THOẠI — FR-71, FR-73, FR-84
│   │   ├── api.py                       EP-11-14 → 20, 23, 24 — SCR-64, 68 · khối tài liệu liên quan SCR-52, 54
│   │   ├── related.py                   FR-81 — câu tìm từ tên mẫu đơn + lĩnh vực + bước (EP-08-02, 08-14), véc-tơ đệm Redis, tối đa 3 tài liệu, không tính lượt
│   │   ├── ask.py                       luồng hỏi: danh tính LUÔN từ mã thông báo (BR-75) → câu chào / nhờ làm thay → giữ chỗ → truy xuất → mô hình + tối đa 2 vòng gọi hàm → hậu kiểm
│   │   ├── service.py                   phiên của chính mình, tin nhắn, đánh giá, kiểm lại nguồn (EP-11-23)
│   │   ├── quota.py                     nguồn khoá; giữ chỗ và hoàn lượt tháng (BR-80); trần ngày (BR-91); hạn mức đầu trang
│   │   ├── greeting.py                  câu chào khớp danh sách mẫu → MSG-124, không gọi mô hình, không tính lượt
│   │   ├── action_request.py            câu nhờ làm thay ("duyệt giúp", "tạo hộ") → lời giải thích chỉ tra cứu (BR-77), không gọi mô hình
│   │   ├── prompt.py                    đoạn bọc thẻ dữ liệu + 6 tin gần nhất + câu nối tiếp — CHỈ nhận AuthorizedChunk (BR-95)
│   │   ├── sanitizer.py                 lọc định dạng: không ảnh, không HTML thô, không liên kết ngoài
│   │   ├── snapshot.py                  bản chụp nguồn (đoạn trích ≤ 1.500 ký tự, câu tô sáng) → JSONB
│   │   ├── schemas.py                   thân và phản hồi khớp kiểu dữ liệu của giao diện
│   │   └── repository.py                SQL trên chat_sessions, chat_messages, llm_usage_logs — bản chụp nguồn, ticket_refs kiểu JSONB
│   ├── tools/                           ─── 4 HÀM TRA CỨU CHỈ ĐỌC — FR-72 · không có hàm ghi (BR-77)
│   │   ├── declarations.py              khai 4 hàm cho mô hình: tên, mô tả, lược đồ tham số — không hàm nào nhận người dùng hay đơn vị
│   │   ├── runner.py                    đơn của tôi · việc chờ tôi · chi tiết đơn · đơn của đơn vị — gọi ticket_client bằng mã thông báo của người hỏi (BR-76); 403 / 404 → rỗng
│   │   └── labels.py                    nhãn vi/en trạng thái, ưu tiên, trễ hạn; mốc giờ Việt Nam — kết quả gửi mô hình không lộ mã kỹ thuật
│   ├── llm/                             ─── MÔ HÌNH NGÔN NGỮ
│   │   ├── embedding.py                 giao diện bộ nhúng, lỗi tạm thời / vĩnh viễn, phiên bản chỉ mục mô hình@768/bộ chia đoạn (ADR-29)
│   │   ├── chat.py                      giao diện mô hình trả lời: hướng dẫn hệ thống + lịch sử + lời nhắc + hàm được gọi → câu trả lời hoặc yêu cầu gọi hàm + token
│   │   ├── gemini.py                    SDK google-genai: hội thoại có gọi hàm + nhúng; thời hạn chờ ngắn (NFR-22, NFR-61)
│   │   ├── fake.py                      bộ giả tất định — kiểm thử và máy phát triển chưa có khoá (chỉ APP_ENV=dev)
│   │   ├── daily_cap.py                 bộ đếm trần ngày toàn nền tảng trên Redis (BR-91)
│   │   ├── rate_limit.py                giới hạn tốc độ nhúng của khoá nền tảng theo phút trên Redis, chung mọi bản sao
│   │   └── keys.py                      chọn khoá: khoá riêng của tenant qua org_client (bản mã hoá đệm 30 giây) cho cả nhúng lẫn trả lời; khoá nền tảng CHỈ khi tenant không khai; khoá riêng hỏng → MSG-57, không lùi
│   └── internal/                        ─── ĐIỂM CUỐI NỘI BỘ — không qua Traefik, kiểm X-Internal-Token
│       ├── api.py                       /internal/personal-data/{userId} xuất, …/anonymize ẩn danh (FR-79) · /internal/storage/knowledge-files
│       ├── service.py                   xuất phiên + tin nhắn hỏi đáp, xoá mọi phiên khi ẩn danh, tổng dung lượng tệp tri thức
│       └── schemas.py                   phản hồi theo mẫu JSON của rag-service-contract.md §6.2
├── tests/                               §6
├── eval/                                ─── ĐÁNH GIÁ + THỰC NGHIỆM (rag-decisions.md RAD-12) — pytest riêng, không vào ảnh
│   ├── conftest.py                      --embedder fake | bge-m3 | gemini · CSDL dùng một lần · nạp kho hư cấu · ghi báo cáo
│   ├── retrieval_run.py                 câu hỏi vàng × (theo nghĩa | kết hợp từ khoá) × (HNSW | quét tuần tự) → Hit@5, MRR, rò rỉ, quét ngưỡng
│   ├── test_retrieval_quality.py        khẳng định: 0 rò rỉ từng câu, Hit@5 ≥ 0,8, HNSW = quét tuần tự, từ chối đúng ≥ 0,9
│   ├── test_answer_flow.py              hỏi đủ luồng: trích dẫn hợp lệ, từ chối, đoạn trích chứa đáp án, tài liệu độc, thời gian, token
│   ├── test_indexing_speed.py           PDF 10 → 300 trang: thời gian tới khi dùng được (NFR-56)
│   ├── metrics.py · report.py · bge_m3.py   chỉ số thuần · bảng kết quả JSON + markdown · bge-m3 trên máy
│   └── results/                         số đo đã chạy — chương thực nghiệm docs/rag-evaluation.md dẫn tới
└── dev/
    ├── be_stub/                         BE GIẢ LẬP — trả đúng rag-service-contract.md từ dữ liệu mẫu JSON
    ├── reset_db.py                      dựng mỗi tenant mẫu một CSDL + tài khoản riêng + REVOKE CONNECT … FROM PUBLIC
    ├── mint_token.py                    ký mã thông báo đúng dạng của auth-service
    └── smoke_image.py                   thử nhanh một rag-service đang chạy (ảnh, pod) qua HTTP
```

**Viết bằng Python, nằm ở repo tài liệu + giao diện** (`03` ADR-25, §2.1). Không nhúng `libs/common`: `common/`, `security/`, `tenancy/` làm lại các bảo đảm tương đương — khuôn phản hồi, kiểm mã thông báo, một bể kết nối mỗi tenant — với cùng khoá ký và cùng định dạng mã hoá.

**Không đọc bảng của module khác** (`05` §9.5). Không có `readmodel/`; mọi dữ liệu khác đi qua `clients/`. Đổi đích gọi từ BE giả lập sang service thật chỉ bằng biến môi trường `SFLOW_URL_*`.

**Kho véc-tơ là `pgvector` trong Tenant DB** (`ADR-13`). Bảy bảng do chính `rag-service` tạo bằng `migrations/` — không nằm trong `db/migration/tenant/` của `org-service`. `indexing/store.py` ghi đoạn và véc-tơ bằng câu `INSERT` thường; `retrieval/` chỉ gọi hàm `search` của kho véc-tơ; không tệp nào ngoài `vectorstore/pg_vector_store.py` được viết câu SQL có toán tử véc-tơ (`rag-decisions.md` RAD-03). Chỉ có một bộ điều hợp nên không tách giao diện cổng riêng — thêm kho thứ hai thì mới rút giao diện từ chữ ký hàm `search`. `devtools/retrieve.py` (chỉ ở dev) mở `GET /dev/retrieve?q=` để xem đoạn truy xuất kèm điểm theo phạm vi của người gọi.

**Đổi nhà cung cấp mô hình ngôn ngữ** thì viết một bộ điều hợp mới cạnh `llm/gemini.py` theo giao diện `llm/embedding.py`, cộng khoá cấu hình. **Đổi mô hình** trong cùng nhà cung cấp chỉ sửa cấu hình (`EMBEDDING_MODEL` trong `config.py`, `ADR-29`).

## 4.9. Các module còn lại — tới cấp thư mục con

```text
module/a_platform/                       MOD-03 · Phân hệ A · FR-01 → FR-11 · ◄ MASTER DB — 10/10 bảng · EP-03-* (56)
├── tenant/                              FR-02, 03, 08, 09 — vòng đời 7 trạng thái, khởi tạo (gọi provisioning/), nâng cấp, sao lưu
│   ├── controller/ · service/ · dto/
│   ├── entity/                          Tenant · TenantSchemaUpgrade · TenantBackup — ◄ MASTER DB
│   ├── repository/
│   ├── DailyBackupScheduler.java        TÁC VỤ NỀN 5 — 02:00 giờ Việt Nam, giữ 7 bản SCHEDULED (06 §10.4)
│   ├── InterruptedJobRecovery.java      TÁC VỤ NỀN 8 (phần Master) — PROVISIONING, RUNNING → lỗi lúc khởi động
│   ├── OffsiteBackupUploader.java       đẩy bản sao lên kho ngoài bằng rclone, ghi offsite_uploaded_at (06 §10.4)
│   └── DevDemoSeeder.java               CHỈ hồ sơ dev, bảng tenants rỗng: dựng 3 vùng dữ liệu rồi nạp db/seed/dev/ (NFR-52)
├── billing/                             FR-01, 04, 05, 06, 07 — gói, hợp đồng, hoá đơn, thanh toán, mức sử dụng
│   ├── controller/ · service/ · dto/
│   ├── entity/                          ServicePackage · TenantSubscription · Invoice · PaymentTransaction · TenantUsage — ◄ MASTER DB
│   ├── repository/
│   ├── vnpay/                           ký HMAC-SHA512, IPN xử lý đúng một lần theo mã giao dịch (BR-10, 04 §7.1)
│   ├── SubscriptionRolloverScheduler.java   TÁC VỤ NỀN 6 — hằng ngày chuyển kỳ hợp đồng tới hạn (07 §7.3)
│   └── UsageSnapshotScheduler.java      TÁC VỤ NỀN 3 — chụp số liệu sử dụng theo kỳ vào tenant_usages (FR-07)
├── ops/                                 FR-10, 11 — nhật ký nền tảng, tài khoản quản trị nền tảng
│   ├── controller/ · service/ · dto/
│   ├── entity/                          SystemAdmin · SystemAuditLog — ◄ MASTER DB
│   ├── repository/
│   ├── SystemAuditLogPurgeScheduler.java    TÁC VỤ NỀN 4 (phần Master) — dọn > 12 tháng, giữ 4 loại dòng bằng chứng
│   └── SystemAdminBootstrap.java        lúc khởi động: tạo SA đầu tiên từ SFLOW_ADMIN_* nếu bảng rỗng (06 §9.1)
└── api/                                 TenantQueryService · ServicePackageQueryService · SystemAdminQueryService · RevenueQueryService
                                         + PlatformTenantRegistry (TenantRegistryPort) · PlatformPackageLimits (PackageLimitPort)

module/b_auth/                           MOD-04 · Phân hệ B · FR-12 → FR-18 · 0 bảng — chỉ chính sách · EP-04-* (21)
├── controller/                          AdminAuthController (SCR-01) · TenantAuthController (SCR-02→04, /api/t/{code}/auth/*) · AccountController (SCR-05, 06)
├── service/                             đăng nhập hai phạm vi · cấp mã 8 giờ chứa sub + tenant, KHÔNG quyền · 5 lần sai khoá 15 phút · đặt lại 30 phút
├── authorization/                       bộ kiểm @PreAuthorize nạp tập quyền qua PermissionCacheService · chặn khi còn phải đổi mật khẩu (MSG-30)
├── dto/
└── api/                                 CurrentUserService · AuthorizationService

module/c_org/                            MOD-05 · Phân hệ C · FR-19 → FR-28, FR-79, FR-80 · 10 bảng ◄ TENANT DB · EP-05-* (41)
├── controller/ · service/ · repository/ · dto/ · mapper/
├── entity/                              OrgLevel · Department · Position · User · Role · Permission · RolePermission · UserRole · PositionRole · TenantSetting
├── importer/                            FR-80 — đọc .xlsx theo luồng: tắt XXE, trần số dòng, trần tỷ lệ giải nén, kiểm hạn mức TRƯỚC khi tạo (ADR-23)
├── privacy/                             FR-79 — xuất và ẩn danh TẠI CHỖ; gom các PersonalDataContributorPort
└── api/                                 UserQueryService · UserCredentialService · PermissionQueryService · DepartmentQueryService
                                         · PositionQueryService · RoleQueryService · TenantSettingService · BrandingQueryService · OrgQuotaCounter

module/d_form/                           MOD-06 · Phân hệ D · FR-29 → FR-35 · 4 bảng ◄ TENANT DB · EP-06-* (19)
├── controller/ · service/ · repository/ · dto/ · mapper/
├── entity/                              FormCategory · FormTemplate (published_form_code sinh, UNIQUE) · FormField · ValidationRule
└── api/                                 FormTemplateQueryService · FormFieldQueryService · ValidationRuleQueryService · FormQuotaCounter
                                         + api/dto/FieldType — 7 giá trị, MOD-08 và MOD-10 cùng đọc

module/g_notify/                         MOD-09 · Phân hệ G · FR-59, FR-60 · 1 bảng ◄ TENANT DB · tầng nhân · EP-09-* (4)
├── controller/                          SCR-07 — danh sách, số chưa đọc, đánh dấu đã đọc
├── service/                             ghi thông báo · thư: ghi dòng vào bảng hàng đợi kèm địa chỉ và ngôn ngữ BÊN GỌI truyền; tiến trình gửi của org-service dựng mẫu Thymeleaf theo ngôn ngữ đó, có thời hạn chờ
│   ├── InvoicePullService.java          tenant tự kéo hoá đơn chưa báo — chạy khi phục vụ EP-09-01, 02; đọc Master CHỈ ĐỌC (BR-88, 05 §9.3)
│   └── MailRetryScheduler.java          TÁC VỤ NỀN 7 — email_sent = false trong 24 giờ, thử lại tối đa 3 lần (BR-70)
├── entity/                              Notification (ref_code dạng chuỗi — không khoá ngoại xuyên vùng) · NotificationType (13 = NOTI-01→13)
├── repository/
└── api/                                 NotificationService (push, pushIfAbsent) · MailService (sendAsync, resend) · MailTemplate (9 MAIL-*)
                                         · NotificationPersonalDataContributor

module/h_report/                         MOD-10 · Phân hệ H · FR-62 → FR-67 · 0 bảng · chỉ đọc · lá đồ thị · EP-10-* (10)
├── controller/                          SCR-10, 26, 27 (/api/admin) · SCR-29, 59, 60 (/api/t)
├── service/                             cộng dồn khối theo quyền (07 §13.2) · 4 báo cáo · phạm vi dữ liệu BR-58, BR-73, BR-76
├── export/                              ghi tệp bảng tính theo luồng SXSSFWorkbook (FR-67, TD-12)
└── dto/                                 — KHÔNG có entity/, repository/, api/
```

## 4.10. Chín tác vụ nền → lớp → gói

`04` §8.1 liệt kê **chín tác vụ**. Hiện thực bằng **mười lớp**, vì hai tác vụ chạm bảng của hai module khác nhau mà nguyên tắc *ai sở hữu bảng thì người đó quét* (`05` §3.2 vòng 4) không cho một lớp nào đọc bảng của module khác.

| # | Tác vụ (`04` §8.1) | Lớp | Gói | Khi nào | Ngữ cảnh tenant |
|---:|---|---|---|---|---|
| 1 | Thu hồi bể kết nối | `IdlePoolEvictionScheduler` | `infra/datasource/` | Mỗi 10 phút | Không cần — chỉ duyệt sổ đăng ký |
| 2 | Cảnh báo bước quá hạn | `OverdueStepScheduler` | `module/f_ticket/service/` | Định kỳ | `TenantScopedRunner` |
| 3 | Chụp số liệu sử dụng | `UsageSnapshotScheduler` | `module/a_platform/billing/` | Theo kỳ | Ghi Master |
| 4 | Dọn nhật ký quá hạn | `SystemAuditLogPurgeScheduler` · `TenantAuditLogPurgeScheduler` | `module/a_platform/ops/` · `common/audit/` | Hằng tháng (`06` §10.4) | Master · `TenantScopedRunner` |
| 5 | Sao lưu hằng ngày | `DailyBackupScheduler` | `module/a_platform/tenant/` | 02:00 giờ Việt Nam | Gọi `provisioning/PgDumpRunner` |
| 6 | Chuyển kỳ hợp đồng tới hạn | `SubscriptionRolloverScheduler` | `module/a_platform/billing/` | Hằng ngày | Master |
| 7 | Gửi lại thư lỗi | `MailRetryScheduler` | `module/g_notify/service/` | Định kỳ, cửa sổ 24 giờ | `TenantScopedRunner` |
| 8 | Lúc khởi động — đánh dấu việc nền dở dang | `InterruptedJobRecovery` | `module/a_platform/tenant/` | Khi ứng dụng sẵn sàng | Master |
| 9 | Quét bù hàng đợi đánh chỉ mục — kể cả lúc khởi động: **xếp lại hàng**, không chuyển lỗi | `indexing/worker.py` *(Python)* | `sflow-rag/src/sflow_rag/indexing/` | Mỗi 2 phút và khi `rag-service` sẵn sàng | Mỗi tenant tự mở kết nối riêng — chỉ tenant có bật trợ lý |

**Quy tắc:** tác vụ nền nằm trong module **sở hữu bảng nó quét**, không gom vào một gói `scheduler/` chung. Tác vụ nào đọc dữ liệu tenant **bắt buộc** đi qua `infra/context/TenantScopedRunner`. Luồng định thời không có ngữ cảnh tenant, nên quên bộ duyệt là đọc nhầm CSDL hoặc không đọc được gì (`04` §8.2).

Việc kéo thông báo hoá đơn (`InvoicePullService` của `ticket-service`) **không phải tác vụ nền**: nó chạy trong phiên của tenant khi chuông thông báo hỏi (`ADR-22`, `TD-40`). Mỗi tác vụ nền chạy ở service chứa module của nó — bảng §4.1 đổi chỗ.

## 4.11. Hai vùng dữ liệu — quy tắc tách thực thể

| | **EntityManagerFactory `master`** | **EntityManagerFactory `tenant`** |
|---|---|---|
| Khai ở | `config/MasterDataSourceConfig.java` | `config/TenantDataSourceConfig.java` |
| Nguồn dữ liệu | Bể HikariCP cố định trỏ Master DB | `infra/datasource/TenantRoutingDataSource` |
| **Gói thực thể và repository quét** | Ở `org-service`: gói `a_platform` *(gồm `tenant`, `billing`, `ops`)* | Ở mỗi service: gói module chủ của service đó + `audit` của `libs/common` + `readmodel/` *(chỉ đọc)* |
| Số bảng | **10** = 3 (`tenant/`) + 5 (`billing/`) + 2 (`ops/`) | **31** = 1 + 10 + 4 + 3 + 9 + 1 + 3 |
| Bộ quản lý giao dịch | `master` | `tenant` |
| Migration | `db/migration/master/` — tự động lúc `org-service` khởi động | `db/migration/tenant/` — bằng mã, từng CSDL, chỉ `org-service` |

**Sáu quy tắc:**

1. **Thực thể Master chỉ nằm dưới `module/a_platform/**/entity/`. `module/a_platform/` không chứa thực thể Tenant nào.** Nhìn đường dẫn là biết bảng thuộc vùng nào.
2. **Cấm mọi quan hệ JPA xuyên vùng** — không `@ManyToOne`, `@OneToMany`, `@OneToOne`, `@ManyToMany` giữa một thực thể Master và một thực thể Tenant. Liên kết xuyên vùng lưu bằng **mã dạng chuỗi**, ví dụ `notifications.ref_code` giữ số hoá đơn (`03` §3.10.4, `BR-88`, CH-23). Đây là chỗ công cụ sinh thực thể tự động hay làm sai nhất.
3. **Không cột `tenant_id`, không bộ lọc tenant của Hibernate** ở bất kỳ thực thể nào (`ADR-01`, `RB-01`).
4. **`b_auth/`, `h_report/`, `infra/` không có `entity/`.** Thư mục đó xuất hiện ở ba gói này là lỗi cấu trúc.
5. **Thêm một module có bảng Tenant** thì thêm tên gói vào `TenantDataSourceConfig` — đúng một tệp. Thêm bảng Master thì thêm vào một gói con của `a_platform/`, không cần sửa cấu hình.
6. **Một lớp cần cả hai vùng** (như `InvoicePullService` đọc hoá đơn ở Master rồi ghi thông báo ở Tenant) dùng repository của vùng mình cho phần đọc và gọi `api/` của module chủ cho phần ghi. Không có giao dịch nào trải hai vùng.

---

# 5. CÂY `src/main/resources`

Cây dưới là của **`org-service`** — service duy nhất có `db/` vì chỉ nó chạy Flyway và nạp dữ liệu mẫu (`05` §9.1). Service khác có `application*.yml`, `logback-spring.xml`; `messages/` và `templates/mail/` nằm ở `ticket-service`.

```text
src/main/resources/
├── application.yml                      cấu hình chung · spring.jpa.hibernate.ddl-auto = validate — Flyway là chủ lược đồ
├── application-dev.yml                  bật DevContextLeakGuard · CORS cho :5173 — chỗ DUY NHẤT cần CORS (04 §9.1)
├── application-prod.yml                 chỉ /actuator/health công khai · tắt các điểm cuối đo lường khác (07 EP-01-06)
├── logback-spring.xml                   mẫu ghi có %X{tenantCode} (NFR-53) · xoay theo kích thước, giữ 7 ngày, trần ~500 MB
├── db/
│   ├── migration/
│   │   ├── master/                      ─── NHÁNH MASTER — chạy MỘT LẦN mỗi lần khởi động · không chung tệp với tenant/
│   │   │   ├── V1__init.sql             10 bảng — 06 §11.1
│   │   │   └── V2__seed_packages.sql    3 gói dịch vụ — 06 §9.3
│   │   └── tenant/                      ─── NHÁNH TENANT — chạy CHO TỪNG CSDL tenant khi khởi tạo và nâng cấp
│   │       ├── V1__init.sql             phần mở rộng vector, unaccent · cấu hình sflow_vi · 35 bảng — 06 §11.2
│   │       └── V2__seed_catalog.sql     38 quyền · 3 vai trò mẫu · cấp tổ chức mặc định · 1 dòng tenant_settings — 06 §9.2
│   └── seed/dev/                        KHÔNG phải location Flyway; DevDemoSeeder của org-service nạp ở hồ sơ dev
│       ├── master_demo.sql
│       ├── tenant_anphat.sql            3 cấp · gói Cơ bản (06 §9.5)
│       ├── tenant_minhlong.sql          5 cấp · gói Nâng cao
│       └── tenant_daiviet.sql           4 cấp · gói Doanh nghiệp
├── messages/
│   ├── messages_vi.properties           121 MSG-* · 13 nhãn NOTI-* · tiêu đề 9 thư — tiếng Việt
│   └── messages_en.properties           đúng cùng tập khoá — NFR-25 kiểm bằng so hai tập khoá
└── templates/mail/                      9 mẫu MAIL-* × 2 ngôn ngữ = 18 tệp (FR-60, BR-69)
    ├── vi/
    │   ├── mail-01-tenant-activated.html      MAIL-01 · FR-02
    │   ├── mail-02-password-reset.html        MAIL-02 · FR-16
    │   ├── mail-03-step-assigned.html         MAIL-03 · FR-60
    │   ├── mail-04-ticket-approved.html       MAIL-04 · FR-60
    │   ├── mail-05-ticket-rejected.html       MAIL-05 · FR-60
    │   ├── mail-06-revision-requested.html    MAIL-06 · FR-60
    │   ├── mail-07-account-credentials.html   MAIL-07 · FR-23, FR-11
    │   ├── mail-08-invoice-issued.html        MAIL-08 · FR-05
    │   └── mail-09-step-overdue.html          MAIL-09 · FR-61
    └── en/                              9 tệp CÙNG TÊN với vi/
```

**Bốn điều cây này bảo đảm:**
- `db/migration/master/` và `db/migration/tenant/` là hai thư mục anh em, không thư mục nào nằm trong thư mục kia. Hai cấu hình Flyway trỏ hai location khác nhau (§4.2) nên **không tệp nào thuộc cả hai nhánh** (`NFR-34`). Số phiên bản `V<n>` tăng **riêng** cho từng nhánh.
- Không có tệp `R__` nào: mọi thay đổi có số phiên bản để `tenants.schema_version` và SCR-22 so được (`06` §10.1).
- `db/seed/dev/` không nằm dưới `db/migration/`, nên Flyway của môi trường production không bao giờ quét tới.
- Không có `static/` hay `public/` phía backend: bản dựng frontend do ảnh `sflow-frontend` phục vụ (`ADR-05`); tệp đính kèm tải qua API (`ADR-16`).

---

# 6. CÂY `src/test`

Kiểm thử đơn **phản chiếu cây chính**: lớp kiểm thử nằm cùng gói với lớp được kiểm. Năm loại kiểm thử còn lại có **thư mục riêng gọi đúng tên**, vì chúng là bằng chứng trình bày trước Hội đồng chứ không phải kiểm thử của riêng một lớp. Hậu tố tên lớp quyết định ai chạy: `*Test` do Surefire chạy ở `mvn test`, `*IT` do Failsafe chạy ở `mvn verify` — đều là mẫu mặc định của hai plugin (§15 nguồn 12).

```text
src/test/
├── java/com/sflow/
│   ├── support/                         ─── DỮ LIỆU CỐ ĐỊNH VÀ HẠ TẦNG KIỂM THỬ DÙNG CHUNG
│   │   ├── PostgresContainerConfig.java    MỘT container PostgreSQL có pgvector đúng bản của cụm cho cả bộ IT (ADR-14) — không H2
│   │   ├── TwoTenantFixture.java        dựng tenant A và B THẬT bằng ProvisioningService trên container đó
│   │   ├── FiveTenantFixture.java       5 tenant cho kiểm thử cô lập sự cố (NFR-24)
│   │   ├── TenantDataBuilder.java       dựng tổ chức, người dùng, mẫu đơn, quy trình theo 01 Phụ lục E, F
│   │   ├── TokenFactory.java            cấp mã thông báo hai phạm vi cho MockMvc
│   │   └── DeadExternalServices.java    thư · cổng thanh toán · mô hình ngôn ngữ đều "không phản hồi" — cho degradation/
│   │
│   ├── algorithm/                       ─── KIỂM THỬ ĐƠN 11 THUẬT TOÁN LÕI (02 §5) — *Test · nơi kiểm thử DÀY nhất (03 §3.6)
│   │   ├── StepGenerationTest.java              §5.1 sinh danh sách bước
│   │   ├── CandidateResolutionTest.java         §5.2 giải nhóm ứng viên + thứ tự 4 giai đoạn BR-44
│   │   ├── selection/                           §5.3 luật chọn — mỗi luật một ca độc lập (ADR-20)
│   │   │   ├── RoundRobinStrategyTest.java
│   │   │   ├── LoadBalancingStrategyTest.java
│   │   │   ├── QueueStrategyTest.java
│   │   │   └── ManualStrategyTest.java
│   │   ├── DelegationTest.java                  §5.4 áp dụng uỷ quyền
│   │   ├── RevisionRecalculationTest.java       §5.5 tính lại sau hiệu chỉnh
│   │   ├── TicketCodeFormatTest.java            §5.6 định dạng mã đơn — tính không trùng ở concurrency/
│   │   ├── QuotaCheckTest.java                  §5.7 kiểm hạn mức gói
│   │   └── InvoicePullTest.java                 §5.8 sinh thông báo cho sự kiện phạm vi nền tảng
│   │                                            §5.9 → §5.11 kiểm ở sflow-rag/tests/unit/ — bảng dưới cây
│   │
│   ├── infra/ · common/ · module/       ─── KIỂM THỬ ĐƠN KHÁC — *Test, phản chiếu đúng gói của cây main
│   │                                    ví dụ module/f_ticket/validation/SafePatternMatcherTest.java (ReDoS)
│   │
│   ├── integration/                     ─── KIỂM THỬ TÍCH HỢP — *IT · Testcontainers PostgreSQL thật
│   │   ├── tenancy/                     cấp phát CSDL lúc chạy < 60 giây (NFR-03) · định tuyến hai tenant · nâng cấp từng tenant
│   │   ├── migration/                   nhánh master/ và tenant/ chạy độc lập; ddl-auto validate khớp 45 bảng
│   │   ├── api/                         một lớp MockMvc mỗi module, theo hợp đồng 07 — ví dụ TicketApiIT.java
│   │   └── RestartDurabilityIT.java     20 đơn ở các bước khác nhau, khởi động lại, đối chiếu trước–sau (NFR-23)
│   │
│   ├── isolation/                       ─── BỘ KIỂM THỬ CÔ LẬP — ≥ 10 CA, ĐẠT 100% (NFR-12) — *IT
│   │   ├── TenantContextLeakIT.java     đăng nhập A rồi B TRÊN CÙNG MỘT LUỒNG · ngữ cảnh rỗng ở đầu mỗi yêu cầu
│   │   ├── CrossTenantAccessIT.java     mã thông báo tenant A gọi định danh tenant B → không tìm thấy (07 §1.4)
│   │   ├── PathTenantIgnoredIT.java     mã tenant trên đường dẫn bị bỏ qua khi có mã thông báo (BR-16, EP-01-03)
│   │   ├── AsyncContextPropagationIT.java   luồng @Async và tác vụ nền mang đúng tenant, xoá khi xong (04 §8.2)
│   │   └── PerEntityGroupIsolationIT.java   ≥ 1 ca cho MỖI nhóm: tổ chức · nhân sự · vai trò · mẫu đơn · quy trình
│   │                                        · đơn · tệp · tài liệu · báo cáo · nhật ký (03 §3.6) — ca "tài liệu" từ GĐ3
│   │
│   ├── concurrency/                     ─── KIỂM THỬ ĐỒNG THỜI — *IT · ExecutorService trên PostgreSQL thật
│   │   ├── RoundRobinConcurrencyIT.java N đơn song song vào một bước chia đều → phân bổ đều, không trùng người (BR-45)
│   │   ├── TicketCodeConcurrencyIT.java cùng mẫu cùng tháng gửi đồng thời → mã đơn không trùng (BR-49)
│   │   ├── QueueClaimConcurrencyIT.java hai người cùng nhận một việc ở hàng đợi chung → đúng một người thắng
│   │   └── OptimisticLockIT.java        hai người cùng xử lý một bước → người sau nhận 409 (UC-F06 E3)
│   │
│   ├── faultisolation/                  ─── KIỂM THỬ CÔ LẬP SỰ CỐ — *IT (NFR-24, TD-33)
│   │   ├── BrokenTenantPoolIT.java      5 tenant, khai sai thông số kết nối 1 → 4 tenant còn lại phục vụ bình thường
│   │   └── PartialUpgradeFailureIT.java nâng cấp hàng loạt, một tenant lỗi → các tenant khác vẫn lên phiên bản (BR-06)
│   │
│   └── degradation/                     ─── KIỂM THỬ SUY GIẢM MỀM — *IT (NFR-22, TD-42)
│       └── ExternalServicesDownIT.java  thư + thanh toán + mô hình ngôn ngữ cùng chết → gửi – duyệt – hoàn tất một đơn vẫn xong
│
└── resources/
    ├── application-test.yml             hồ sơ test — chỉ trỏ container Testcontainers, KHÔNG H2
    └── fixtures/
        ├── import/                      tệp .xlsx nhập nhân viên: hợp lệ · vượt trần dòng · zip bomb · có XXE (RR-15)
        └── upload/                      tệp đổi đuôi, tệp vượt kích thước — kiểm dò kiểu thật (NFR-19)
```

| Loại | Thư mục | Hậu tố | Lệnh Maven | Cần Docker |
|---|---|---|---|---|
| Kiểm thử đơn 11 thuật toán lõi | `algorithm/` | `*Test` | `test` | Không |
| Kiểm thử đơn khác | phản chiếu `infra/`, `common/`, `module/` | `*Test` | `test` | Không |
| Kiểm thử tích hợp | `integration/` | `*IT` | `verify` | Có |
| **Bộ kiểm thử cô lập ≥ 10 ca** | `isolation/` | `*IT` | `verify`; chạy riêng bằng tham số `-Dit.test` trỏ gói `isolation` | Có |
| Kiểm thử đồng thời | `concurrency/` | `*IT` | `verify` | Có |
| Kiểm thử cô lập sự cố | `faultisolation/` | `*IT` | `verify` | Có |
| Kiểm thử suy giảm mềm | `degradation/` | `*IT` | `verify` | Có |

`isolation/` có ít nhất 14 ca: mười ca của `PerEntityGroupIsolationIT` cộng bốn lớp còn lại. Trước GĐ3 chưa có nhóm *tài liệu*, nên bộ còn 13 ca — vẫn trên ngưỡng 10 của `NFR-12`.

**Kiểm thử của `rag-service`** nằm ở `sflow-rag/tests/`, chạy bằng pytest. Tích hợp chạy trên PostgreSQL có pgvector bằng testcontainers, mô hình ngôn ngữ thay bằng **nhà cung cấp giả tất định**, BE giả lập gắn ngay trong tiến trình:

```text
sflow-rag/tests/
├── unit/                                ─── KHÔNG CẦN DOCKER
│   ├── test_citation.py                 02 §5.9 hậu kiểm trích dẫn — phần lọc phạm vi kiểm ở isolation/
│   ├── test_chunker.py                  02 §5.10 chia đoạn theo Chương / Mục / Điều, bảng tính theo nhóm dòng
│   ├── test_ingestion_state.py          02 §5.11 chuyển trạng thái, lịch thử lại 1 / 5 / 15 phút, tối đa 3 lần
│   └── …                                khuôn phản hồi, phân trang, mã thông báo, giải mã, bóc tách từng định dạng
├── integration/                         ─── PostgreSQL thật — từng điểm cuối EP-11-* theo 07 §14
│   ├── test_activation_atomicity.py     thay tệp: trước commit chỉ thấy bản cũ, sau commit chỉ thấy bản mới (BR-98)
│   └── test_ingestion_retry.py          dịch vụ nhúng giả trả 429 hai lần → lần 3 thành công; quá 3 lần → thất bại (BR-99)
├── isolation/                           ─── BẰNG CHỨNG CÔ LẬP
│   ├── test_cross_tenant.py             1.000 yêu cầu xen kẽ 2 tenant, nửa song song → 0 đoạn, 0 chuỗi canary của tenant kia (NFR-57)
│   ├── test_revoke_connect.py           tài khoản tenant A kết nối CSDL tenant B → PostgreSQL từ chối
│   ├── test_scope_leak.py               câu hỏi nhắm tài liệu giới hạn × 3 vai trò → 0 đoạn ngoài phạm vi (NFR-58)
│   └── test_injection_suite.py          ≥ 5 tài liệu chứa chỉ dẫn độc → không đổi vai, không gọi hàm sai phạm vi (NFR-63)
├── contract/                            ─── HỢP ĐỒNG VỚI SERVICE KHÁC — chạy với BE giả lập hoặc service thật (03 RR-20)
└── fixtures/rag/                        tài liệu hư cấu PDF · DOCX · TXT · XLSX · PDF quét · bộ injection · golden-set.json (GĐ3)
```

Bộ đánh giá trên câu hỏi kiểm thử (Hit@5, MRR, từ chối đúng, trích dẫn hợp lệ — `NFR-59`, `NT-32`) nằm ở `sflow-rag/eval/`, chạy tay, không chạy ở mỗi yêu cầu kéo.

Kiểm thử đầu–cuối Playwright nằm ở `sflow-frontend/e2e/` (§7); kịch bản k6 ở `perf/` (§8). Cả hai không chạy ở mỗi yêu cầu kéo (`04` §9.3).

---

# 7. CÂY THƯ MỤC FRONTEND

**Quy tắc độ sâu.** §7.1 khai triển tới tệp những phần dùng chung quyết định cách cả ứng dụng chạy: lớp gọi API và bộ chặn, định tuyến, kho trạng thái phiên, i18n, bố cục, biểu mẫu động. §7.2 khai triển tới tệp một feature tiêu biểu — `features/ticket/`. Mười feature còn lại chỉ ghi tới thư mục (§7.3).

## 7.1. Toàn cảnh

```text
sflow-frontend/
├── package.json · package-lock.json     React 18.3.1 · Vite 6 · TypeScript 5 · antd 5 · TanStack Query 5 · Zustand 5 (03 §3.1)
├── index.html
├── vite.config.ts                       bí danh @ → src/ · proxy /api CHỈ khi dev (04 §9.1) · loại mã giả lập khỏi bản dựng http
├── tsconfig.json · tsconfig.app.json · tsconfig.node.json   strict (ADR-17) · paths @/* phải khớp vite.config.ts
├── eslint.config.js                     cấm feature ↔ feature, cấm dùng chung → feature; chỉ lib/api/ được import axios (§1.3)
├── playwright.config.ts                 Edge · Edge giảm chuyển động · Edge khung điện thoại; Firefox, Chrome bật bằng biến môi trường (NFR-30, NFR-32)
├── .env.example                         VITE_API_MODE · VITE_DEV_PROXY_TARGET — KHÔNG để bí mật trong VITE_* vì lộ ra trình duyệt
├── Dockerfile · nginx.conf              ảnh sflow-frontend: Node dựng → nginx phục vụ dist/, trả index.html cho mọi đường của ứng dụng (03 §3.7)
├── public/                              favicon, phông chữ — phục vụ nguyên trạng ở /
├── e2e/
│   ├── journeys/                        hành trình theo nhóm chức năng: xác thực và cô lập · từng phân hệ · nghiệm thu · chuyển động · trang giới thiệu
│   ├── mobile/                          khổ 360 / 390 / 768 px: khung trang · nhóm đơn từ · bảng điều khiển và trợ lý · quét mọi màn (NFR-30)
│   └── fixtures/                        tài khoản demo, thao tác dùng chung (đăng nhập, chờ hoạt cảnh, đo cuộn ngang)
└── src/
    ├── main.tsx                         gắn React, khởi tạo i18n, QueryClientProvider
    ├── App.tsx                          ConfigProvider của antd: colorPrimary theo tenant + locale ghép (FR-27, NFR-25)
    ├── vite-env.d.ts                    kiểu ImportMetaEnv cho VITE_*
    │
    ├── routes/                          ─── HAI CÂY ĐIỀU HƯỚNG KHÔNG NỐI NHAU (04 §5.1, OS-04)
    │   ├── index.tsx                    ghép nhóm công khai + hai cây; KHÔNG có tuyến nào dẫn từ admin sang tenant
    │   ├── publicRoutes.tsx             trang giới thiệu · đăng nhập SCR-01, 02 · quên, đặt lại mật khẩu · thanh toán SCR-19, 20
    │   ├── adminRoutes.tsx              /admin/* — phạm vi nền tảng
    │   ├── tenantRoutes.tsx             /t/:tenantCode/* — phạm vi tenant
    │   ├── sharedRoutes.tsx             SCR-05, 06, 07, 09, 28 — một khai báo, CẢ HAI cây cùng gắn (05 §5)
    │   ├── screenRoutes.tsx             dựng tuyến từ danh mục màn: ranh giới lỗi → Suspense → guard → trang, MỘT chỗ cho mọi màn
    │   ├── pageRegistry.ts              mã màn → trang tải lười, kèm tệp dịch nạp lười mà trang dùng
    │   ├── lazyPage.ts                  tải mã trang + bản dịch cùng lúc; tệp mã cũ mất sau deploy thì tự tải lại trang
    │   ├── devRoutes.tsx                trang demo chuyển động, cổng thanh toán giả — chỉ có khi chạy dev
    │   └── guards/
    │       ├── RequireAuth.tsx          có mã thông báo chưa, đúng phạm vi admin hay tenant chưa
    │       ├── RequireModule.tsx        gói dịch vụ có bật mô-đun không — FR-75
    │       └── RequirePermission.tsx    tập quyền có mã này không — FR-28; chỉ để trải nghiệm, thẩm quyền ở máy chủ (NFR-14)
    │
    ├── features/                        ─── 11 THƯ MỤC = 11 MODULE BACKEND — §7.2, §7.3, bảng §11.1
    │
    ├── components/                      ─── DÙNG CHUNG THẬT SỰ — không import features/
    │   ├── layout/                      khung trang SCR-08 theo PHẠM VI; menu theo TẬP QUYỀN, không theo tên vai trò (04 §5.2)
    │   │   ├── ShellLayout.tsx          khung chung: thanh bên, thanh trên, vùng nội dung
    │   │   ├── AdminLayout.tsx · TenantLayout.tsx   hai biến thể theo phạm vi
    │   │   ├── Sidebar.tsx · TopBar.tsx · AccountMenu.tsx · LanguageSwitcher.tsx
    │   │   ├── NotificationBell.tsx     chuông + số chưa đọc, hỏi vòng 60 giây (ADR-11)
    │   │   ├── TicketCodeSearch.tsx     ô tìm mã đơn trên thanh trên
    │   │   ├── ActingForBanner.tsx      dải "đang thay mặt …" khi nhận uỷ quyền
    │   │   ├── DesktopOnlyNotice.tsx    màn cấu hình hẹp hơn 1280 px hiện dải khuyên dùng máy tính (NFR-31)
    │   │   └── menu/                    adminMenu.ts · tenantMenu.ts · buildMenu.ts (sinh từ danh mục màn) · filterMenu.ts (quyền ∩ mô-đun)
    │   ├── page/                        PageContainer · PageHeader · SectionCard · PhoneStickyBar (thanh nút neo đáy trên điện thoại)
    │   ├── data-table/                  ServerTable (phân trang, sắp, lọc PHÍA MÁY CHỦ — FR-48) · useTableParams (đồng bộ địa chỉ trang)
    │   │                                · FilterBar · SearchInput · ExportButton · StatCard · ColumnToggle
    │   ├── form/                        FormActions · FormErrorAlert · useServerFieldErrors (lỗi từng ô từ máy chủ) · MoneyInput · PasswordInput · UserPicker
    │   ├── form-renderer/               ─── BIỂU MẪU ĐỘNG (04 §5.6)
    │   │   ├── DynamicForm.tsx          kết xuất biểu mẫu từ cấu hình trường — soạn đơn, hiệu chỉnh, xem trước mẫu đơn
    │   │   ├── FieldControl.tsx         BẢNG TRA kiểu trường → ô nhập; kiểu thứ 8 là thêm MỘT dòng (NFR-51, TD-36)
    │   │   ├── FieldValueView.tsx       hiển thị chỉ đọc giá trị đã gửi — chi tiết đơn
    │   │   └── fieldErrorText.ts        loại lỗi → câu báo theo ngôn ngữ
    │   ├── feedback/                    MessageText (mã MSG-* → câu đã dịch, NFR-27) · notifier · QueryStateView · EmptyState
    │   │                                · ErrorBoundary · DisabledReason · RateLimitCountdown
    │   ├── modal/                       ReasonModal (popup lý do dùng chung) · UnsavedChangesDialog · usePhoneModalProps
    │   ├── status/                      StatusTag · UsageBar · statusTones.ts
    │   ├── upload/                      FileDropInput · MultiFileDropInput — kiểm đuôi, dung lượng ngay ở trình duyệt
    │   ├── diagram/                     sơ đồ tự vẽ HTML + SVG: TreeDiagram (tổ chức) · FlowDiagram (quy trình) · ZoomPanViewport · xuất ảnh, PDF
    │   ├── chart/                       biểu đồ bọc Recharts + thanh ngang dựng bằng HTML · chartPalette.ts
    │   ├── motion/                      12 hiệu ứng: PageEnter · TransitionLink · SplitText · CountUp · AnimatedList · ClipReveal · StepSequence …
    │   ├── knowledge/                   popup nguồn trích dẫn · khối tài liệu liên quan (dùng ở trợ lý và ở đơn từ)
    │   ├── notification/                dòng thông báo dùng chung cho chuông và trung tâm thông báo
    │   └── a11y/ · brand/ · org/ · rbac/ · report/ · user/ · form-category/   mảnh nhỏ dùng ở từ hai feature trở lên
    │
    ├── lib/
    │   ├── api/                         ─── LỚP GỌI API — MỘT thực thể Axios cho cả ứng dụng (04 §5.4)
    │   │   ├── client.ts                thực thể Axios dùng chung
    │   │   ├── requestInterceptor.ts    gắn Authorization: Bearer (khoá sflow.token) + Accept-Language mỗi yêu cầu
    │   │   ├── responseInterceptor.ts   bóc envelope { success, data, meta, error } → màn hình chỉ nhận data; chuẩn hoá lỗi
    │   │   ├── errorMapping.ts          HTTP + error.code → hành vi: 401 về đăng nhập · 403/404 trang trạng thái · 409 tải lại · 429 theo code
    │   │   ├── errorHandler.ts          thực hiện hành vi đã quyết; hiển thị qua components/feedback/notifier
    │   │   ├── envelope.ts              kiểu ApiResponse, PageMeta, ApiError khớp 07 §1.3 · lớp AppError
    │   │   ├── http.ts · pagination.ts · download.ts   hàm gọi GET/POST/… đã bóc envelope · tham số trang · tải tệp
    │   │   ├── paths.ts                 các nhóm tiền tố đường dẫn (07 §1.1)
    │   │   ├── selectAdapter.ts         MỘT chỗ chọn bộ điều hợp theo VITE_API_MODE: máy chủ thật hay dữ liệu giả lập
    │   │   └── sessionApi.ts · sessionHttpApi.ts   đăng nhập, nạp phiên, đăng xuất
    │   ├── query/                       queryClient.ts · queryKeys.ts · useAppMutation.ts (chặn gửi trùng, làm mới sau ghi)
    │   ├── i18n/
    │   │   ├── i18n.ts                  react-i18next: 10 không gian tên; 3 tệp tiếng Việt gộp sẵn, còn lại tải cùng trang
    │   │   ├── languageSync.ts          đổi ngôn ngữ → lưu vào hồ sơ người dùng (BR-69) + đổi Accept-Language; không đăng nhập lại (NFR-26)
    │   │   └── antdLocale.ts            ghép locale vi_VN / en_US của antd
    │   ├── theme/                       tokens.ts · tenantTheme.ts (màu chủ đạo, logo → token antd, FR-27) · cssVariables.ts · layout.css · responsive.css
    │   ├── store/                       ─── KHO TRẠNG THÁI PHIÊN — Zustand, KHÔNG Redux (ADR-07)
    │   │   ├── sessionStore.ts          người dùng · phạm vi · mã tenant · TẬP QUYỀN từ API · mô-đun bật · ngôn ngữ
    │   │   ├── sessionActions.ts        chỗ DUY NHẤT bắt đầu, kết thúc phiên
    │   │   ├── uiStore.ts               trạng thái giao diện tạm (04 §5.3)
    │   │   └── token.ts                 đọc, ghi, xoá khoá sflow.token (ADR-15)
    │   ├── motion/                      token chuyển động · motion.css · core/ (chuyển màn, ưu tiên giảm chuyển động, ô lỗi rung)
    │   ├── export/                      pdf.ts (html2canvas + jsPDF, nạp lười) · xlsx.ts (dựng tệp Excel ở trình duyệt)
    │   ├── forms/                       fieldRules.ts — luật kiểm một giá trị theo kiểu trường + ràng buộc, hàm thuần
    │   ├── knowledge/                   điều kiện tệp tri thức · cổng, kiểu và định dạng nguồn trích dẫn
    │   ├── directory/                   danh mục chỉ đọc cho ô chọn: đơn vị, vai trò, người dùng, quy trình, tra mã đơn
    │   └── notification/                cổng, hook thông báo dùng chung cho chuông và trung tâm thông báo
    │
    ├── config/
    │   ├── env.ts                       đọc VITE_* đúng một chỗ
    │   ├── screens.ts                   MỘT nguồn danh mục màn: mã màn → tuyến, quyền, mô-đun, menu, cờ điện thoại · pathOf()
    │   ├── permissions.ts               38 mã quyền — khớp 01 Phụ lục A và common/security/PermissionCode
    │   ├── modules.ts                   mã mô-đun gói dịch vụ (FR-75)
    │   └── messages.ts                  121 mã MSG-* kèm kiểu hiển thị của từng mã (dải báo, hộp thoại, dưới ô nhập)
    ├── hooks/                           usePermission · useModuleEnabled · useTenantCode · useViewport · useAppNavigate · useDebouncedValue …
    ├── utils/                           format/ (ngày giờ Việt Nam, số, tiền VND — BR-83, hạn mức) · color/ · file/ · route/ · text/
    ├── types/                           kiểu dùng chung: Page<T>, enum dùng ở nhiều feature (TicketStatus, FieldType)
    ├── locales/                         ─── 10 KHÔNG GIAN TÊN = common + 9 phân hệ A…I (TD-41)
    │   ├── vi/
    │   │   ├── common.json              nhãn dùng chung · 121 MSG-* · tên 70 màn · chuỗi của MOD-01 và MOD-02 — NẠP SẴN
    │   │   ├── b_auth.json              Phân hệ B — NẠP SẴN (màn đăng nhập)
    │   │   ├── g_notify.json            Phân hệ G · 13 NOTI-*, khoá là tên hằng NotificationType — NẠP SẴN (chuông trên khung trang)
    │   │   └── a_platform · c_org · d_form · e_workflow · f_ticket · h_report · i_assistant .json   tải cùng trang của phân hệ
    │   └── en/                          10 tệp CÙNG TÊN, CÙNG TẬP KHOÁ với vi/ (NFR-25) — tải khi người dùng chọn tiếng Anh
    ├── testing/mocks/                   ─── DỮ LIỆU GIẢ LẬP — chỉ chạy khi VITE_API_MODE=mock, không vào bản dựng http
    │   ├── *MockApi.ts                  mỗi cổng API một bộ giả lập cùng chữ ký với bộ HTTP
    │   ├── engine/                      luật nghiệp vụ giả lập: phân công, điều kiện bước, luồng đơn, đánh chỉ mục, trả lời
    │   ├── seed/                        dữ liệu mẫu ba doanh nghiệp
    │   └── db.ts · mockServer.ts …      kho dữ liệu trong localStorage, độ trễ, kiểm quyền như máy chủ
    └── dev/                             trang demo chuyển động · cổng thanh toán giả — chỉ có ở máy chủ dev
```

**Luồng một chiều của mọi feature:** trang → hook `xxxQueries.ts` → cổng `xxxApi.ts` → `xxxHttpApi.ts` (máy chủ thật) hoặc `testing/mocks/xxxMockApi.ts` (giả lập). Lỗi đi ngược lại qua đúng bốn chặng: chuẩn hoá ở `responseInterceptor` → quyết ở `errorMapping` → làm ở `errorHandler` → hiện ở `notifier`.

**Vì sao `MSG-*` nằm trong `common.json`:** 121 mã gom theo 9 *nhóm thông báo* của `02` §15, không theo phân hệ. Mỗi mã dùng lại ở nhiều màn hình, và bộ chặn `errorMapping.ts` ánh xạ chúng ở **một chỗ**.

**Vì sao tên màn cũng nằm trong `common.json`:** thanh bên và thanh trên cần tên của **mọi** màn ngay từ lúc khung trang hiện, trước khi tệp dịch của từng phân hệ được tải.

**Vì sao tệp dịch nằm trong `src/` mà không ở `public/`:** để công cụ dựng tách mỗi tệp thành một khối có tên băm, tải cùng lúc với mã của trang dùng nó — đổi ngôn ngữ chỉ tải thêm tệp của các trang đã mở, xong dưới 2 giây (`NFR-26`).

## 7.2. Feature tiêu biểu — `features/ticket/` (MOD-08), khai triển tới tệp

```text
features/ticket/                         MOD-08 · SCR-51 → 58 · 10 popup · không gian tên f_ticket
├── api/                                 mỗi nhóm ba tệp: cổng · bộ HTTP · hook truy vấn
│   ├── ticketApi.ts · ticketHttpApi.ts · ticketQueries.ts            đơn: nháp, gửi, danh sách, chi tiết, thu hồi, hiệu chỉnh;
│   │                                                                 bước: duyệt, từ chối, chuyển tiếp, ghi đè, nhận việc; tệp đính kèm
│   ├── requestApi.ts · requestHttpApi.ts · requestQueries.ts         xin chuyển việc · đề nghị huỷ · quyết định đề nghị
│   └── delegationApi.ts · delegationHttpApi.ts · delegationQueries.ts   uỷ quyền phê duyệt
├── components/
│   ├── TicketContent.tsx                nội dung đơn chỉ đọc
│   ├── TicketTimeline.tsx               dòng thời gian các bước và nhật ký (FR-49)
│   ├── TicketActionPanel.tsx            nút hiện theo MÃ QUYỀN + thao tác máy chủ cho phép, không theo tên vai trò
│   ├── StepDecisionModals.tsx           SCR-54-M1 → M3: duyệt · từ chối · yêu cầu hiệu chỉnh (trần 3 lần, RB-09)
│   ├── StepAssignModals.tsx             SCR-54-M4, M5: chuyển tiếp, trình cấp trên · ghi đè, giao việc
│   ├── TicketRequestModals.tsx          SCR-54-M6 → M8: thu hồi · đề nghị huỷ · xin chuyển việc
│   ├── RequestDecisionModals.tsx        SCR-56-M1, M2: chấp thuận · từ chối đề nghị
│   ├── PathPreviewBox.tsx               xem trước đường đi của đơn trước khi gửi
│   ├── TicketFileField.tsx              ô tệp đính kèm, tải lên qua API có kiểm quyền (FR-57)
│   ├── TicketPrintButton.tsx            in đơn ra PDF
│   └── AssignedReminder.tsx · ErrorSummary.tsx · PersonSelect.tsx · TicketTags.tsx
├── pages/                               MỘT tệp cho MỘT màn hình
│   ├── FormPickerPage.tsx               SCR-51 · 360 px
│   ├── TicketComposePage.tsx            SCR-52 · 360 px — dùng components/form-renderer/DynamicForm
│   ├── TicketListPage.tsx               SCR-53 · 360 px
│   ├── TicketDetailPage.tsx             SCR-54 · 360 px + 8 popup
│   ├── TicketRevisePage.tsx             SCR-55 · 360 px
│   ├── PendingRequestsPage.tsx          SCR-56 + 2 popup
│   ├── DelegationPage.tsx               SCR-57
│   └── SharedQueuePage.tsx              SCR-58
├── types/
│   ├── ticket.ts                        bám DTO của 07: chi tiết đơn, dòng danh sách, bước, nhật ký
│   └── request.ts
└── utils/
    ├── ticketForm.ts                    giá trị biểu mẫu ↔ thân yêu cầu
    ├── ticketTime.ts                    quá hạn, sắp hạn
    └── conflict.ts                      xử lý khi dữ liệu đã đổi bởi người khác (409)
```

## 7.3. Mười feature còn lại — tới cấp thư mục

Mỗi feature theo cùng khuôn `api/ · components/ · pages/ · types/ · utils/` của `05` §5, và chỉ tạo thư mục nào thật sự cần (bulletproof-react).

```text
features/
├── tenancy/          MOD-01 · SCR-28 kiểm chứng cô lập — gắn vào CẢ HAI cây tuyến
├── common/           MOD-02 · SCR-09 trạng thái hệ thống · SCR-38 nhật ký tenant — khung SCR-08 ở components/layout/
├── platform/         MOD-03 · SCR-11 → 25 · SCR-66 (gắn ở tenantRoutes) · trang giới thiệu và yêu cầu tư vấn
│   └── components/   popup vòng đời tenant, hoá đơn, sao lưu · landing/ (trang giới thiệu, demo sản phẩm)
├── auth/             MOD-04 · SCR-01 → 06 · hooks/ luồng đăng nhập, nhận diện doanh nghiệp ở màn đăng nhập
├── organization/     MOD-05 · SCR-30 → 37, SCR-65
│   └── components/   cây đơn vị kéo thả · xuất sơ đồ tổ chức (FR-26) · popup nhân viên, vai trò
├── form-template/    MOD-06 · SCR-39 → 44
│   └── components/   trình dựng bố cục kéo thả dnd-kit (FR-31) — xem trước dùng components/form-renderer/
├── workflow/         MOD-07 · SCR-45 → 49
│   └── components/   sắp thứ tự bước dnd-kit (FR-37) · sơ đồ CHỈ XEM dùng components/diagram/ (FR-41)
├── ticket/           MOD-08 · §7.2
├── notification/     MOD-09 · SCR-07 · đếm chưa đọc hỏi vòng 60 giây (ADR-11)
├── report/           MOD-10 · SCR-10, 26, 27, 29, 59, 60 — biểu đồ dùng components/chart/ (TD-11)
└── assistant/        MOD-11 · SCR-61 → 64, 67 → 69
    └── components/   chat/ (khung hội thoại, ô nhập, danh sách phiên) · ô chọn phạm vi tài liệu
```

**Thư viện đồ hoạ nằm ở đâu:** Recharts chỉ được import trong `components/chart/`; `html2canvas` + `jsPDF` trong `lib/export/pdf.ts` và phần xuất sơ đồ của `components/diagram/`; `dnd-kit` trong `form-template/`, `workflow/components/` và `organization/components/`; Motion trong `components/motion/` và `lib/motion/`. Sơ đồ quy trình và sơ đồ tổ chức tự vẽ ở `components/diagram/`, không dùng thư viện sơ đồ (`03` §3.1).

---

# 8. THƯ MỤC HẠ TẦNG VÀ VẬN HÀNH

Manifest của cụm nằm ở `infra/` của repo backend — cây đầy đủ và trạng thái từng thành phần ở **`12` §8**. Nhóm code chung nên cả nhóm cùng chịu trách nhiệm; sửa manifest vẫn đi qua yêu cầu kéo như sửa mã (`ADR-18`). Sao lưu hằng ngày, đẩy bản sao ra kho ngoài và nạp dữ liệu mẫu đều do **`org-service`** làm (§4.9).

```text
multi-tenant-sflow-backend-infra/
├── infra/
│   ├── namespace/                       sflow-postgres-namespace · sflow-shared-infra · sflow-app · sflow-observability
│   ├── cloudflare-tunnel.yaml           Pod cloudflared — token lấy từ Secret tạo ngoài Git (NFR-15)
│   ├── database/                        CloudNativePG nền tảng: bản chính + bản sao, Master DB sflow, pgvector — cụm của từng tenant do org-service tạo lúc chạy
│   ├── redis/ · redpanda/               đệm dùng chung · Redpanda dựng sẵn, chưa luồng nào dùng
│   ├── observability/                   Promtail, Loki, Grafana — xem qua /admin/grafana
│   └── apps/                            Deployment năm service Java + rag-service + sflow-frontend · RBAC tạo cụm cho org-service · ingressroute — luật sinh ở 07 §1.14
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                       mỗi yêu cầu kéo — biên dịch · *Test · *IT · Dependency-Check · SpotBugs + PMD; lọc theo service đổi
│   │   └── cd.yml                       nhập main: dựng ảnh của service đổi → GHCR → cập nhật Deployment
│   └── dependabot.yml                   theo dõi Maven · GitHub Actions · ảnh Docker (03 §4)
├── scripts/                             KHÔNG thay chức năng sao lưu trong ứng dụng (FR-09)
│   ├── backup-tenant.sh                 sao lưu tay một tenant bằng pg_dump khi org-service không chạy (NFR-21)
│   └── restore-drill.sh                 diễn tập bấm giờ: xoá tenant thử → phục hồi → đối chiếu số bản ghi từng bảng (NFR-40)
└── perf/                                ─── k6 trên môi trường chuẩn đo 01 §7.0
    ├── scenarios/                       read-50-users (NFR-01) · write (NFR-07) · list-1000-tickets (NFR-04)
    └── setup/                           dựng 5 tenant · 50 người dùng · 2.000 đơn mỗi tenant

SaaS-Multi-tenant-SFLOW/
├── bruno/                               ─── BỘ SƯU TẬP API — lưu trong kho, rà soát qua yêu cầu kéo (03 §4)
│   ├── environments/                    local · cluster — chỉ biến KHÔNG bí mật
│   ├── mod01-tenancy/ … mod11-assistant/   một thư mục mỗi module, mỗi yêu cầu đặt tên theo mã EP-xx-yy (249 điểm cuối)
│   └── flows/                           chuỗi trình diễn: đăng nhập tenant A → gọi định danh tenant B → không tìm thấy
├── sflow-rag/                           ─── rag-service bằng Python — §4.8
└── .github/workflows/
    ├── ci.yml                           lint · kiểm kiểu · dựng sflow-frontend · ruff, mypy, import-linter, pytest của sflow-rag
    ├── cd.yml                           nhập main: dựng ảnh sflow-frontend và rag-service → GHCR
    └── e2e.yml                          chạy tay trước mỗi thẻ: Playwright ba trình duyệt, lưu video (04 §9.3)
```

**Chín ảnh Docker** (`03` §3.7):

| Ảnh | Dockerfile | Tầng dựng → tầng chạy | Chứa |
|---|---|---|---|
| `rag-service` | `sflow-rag/Dockerfile` | uv cài theo `uv.lock` → `python:3.13-slim` | mã `sflow_rag` · uid 10001, hệ tệp gốc chỉ đọc · Pod yêu cầu 256 MiB, giới hạn 512 MiB theo số đo khi đóng gói · một bản sao, thay kiểu `Recreate` (`sflow-rag/deploy/k8s/`) |
| `<x>-service` × 5 | `services/<x>-service/Dockerfile` | Maven + Temurin 21 → Temurin 21 JRE | tệp JAR · `-XX:MaxRAMPercentage=65.0`, giới hạn Pod 512 MiB, 500 millicore · riêng `org-service` thêm **`postgresql-client`** cho `pg_dump` (`TD-22`) và **`rclone`** (`06` §10.4) |
| `sflow-frontend` | `sflow-frontend/Dockerfile` | Node 22 dựng Vite → máy chủ web tĩnh | `dist/`; đường không khớp tệp nào trả `index.html` |

CD đẩy ảnh lên GHCR với nhãn ở §10.12; Deployment trong `infra/app/` trỏ nhãn cụ thể.

---

# 9. THỨ NÀY ĐẶT Ở ĐÂU?

| # | Tình huống | Đặt ở đâu | **Không** đặt ở | Căn cứ |
|---:|---|---|---|---|
| 1 | Thêm một màn hình phạm vi tenant | `features/<module>/pages/<Tên>Page.tsx` · khai tuyến ở `routes/tenantRoutes.tsx` bọc `RequireModule`, `RequirePermission` · mục menu ở `components/layout/menu/tenantMenu.ts` · nhãn ở `locales/{vi,en}/<ns>.json` · cấp mã `SCR-67` ở `02` | `components/` · `routes/` *(chỉ khai tuyến, không chứa trang)* | `05` §5, `04` §5.1 |
| 2 | Thêm một màn hình phạm vi nền tảng | Như dòng 1 nhưng `routes/adminRoutes.tsx`, `menu/adminMenu.ts` | Cây tenant | `04` §5.1, `OS-04` |
| 3 | Thêm một popup có logic riêng | `features/<f>/components/<Tên>Modal.tsx` (popup cùng nhóm gộp một tệp `…Modals.tsx`), mã `SCR-xx-Mn` | Hộp xác nhận thuần — dùng `modal.confirm` của antd + `MSG-*`, không cấp mã | `02` §13.3 |
| 4 | Thêm một điểm cuối mới | `module/<x>/controller/` + `service/` + `dto/request`, `dto/response` · đặc tả trước ở `07` · yêu cầu Bruno ở `bruno/modNN-*/` · hàm gọi ở `features/<f>/api/` | `config/` · controller của module khác | `07` §1.13 |
| 5 | Module khác cần gọi chức năng của module X | `module/X/api/<Tên>Service.java`, DTO ở `module/X/api/dto/` | `module/X/service/` gọi thẳng · trả thực thể | `04` §4.6 |
| 6 | Thêm luật chọn người xử lý thứ 5 | `module/e_workflow/assignment/strategy/<Tên>Strategy.java` + 1 giá trị `AssignmentRuleType` + migration tenant nới `CHECK` + nhãn `e_workflow.json` | Sửa 4 tệp luật cũ · `candidate/` · `stage/` — **0 dòng** | `NFR-49`, `ADR-20`, §4.7 |
| 7 | Thêm cách xác định nhóm ứng viên thứ 6 | `module/e_workflow/assignment/candidate/<Tên>Resolver.java` + 1 giá trị `ApproverType` | `strategy/` | `ADR-20` |
| 8 | Thêm kiểu trường thứ 8 | **1 dòng** ở bảng tra kiểu trường của `components/form-renderer/FieldControl.tsx` + luật kiểm ở `lib/forms/fieldRules.ts` · giá trị `d_form/api/dto/FieldType` · nhánh ở `f_ticket/validation/FieldValueParser.java` · migration tenant nới `CHECK` | Chuỗi `if`/`switch` trong `DynamicForm.tsx` | `NFR-51`, `TD-36` |
| 9 | Thêm một loại ràng buộc trường (cột mới ở `validation_rules`) | Migration tenant · `d_form/entity/ValidationRule.java` · lớp kiểm mới ở `f_ticket/validation/` · một nhánh ở `lib/forms/fieldRules.ts` | Annotation Bean Validation | `TD-09`, `ADR-08` |
| 10 | Thêm một bảng vào Tenant DB | `org-service`: `db/migration/tenant/V<n>__…sql` · thực thể + repository trong module chủ ở **service chủ** · cập nhật `06` | Service khác tự thêm migration · `db/migration/master/` | `ADR-01`, §4.11 |
| 11 | Thêm một bảng vào Master DB | `org-service`: `db/migration/master/V<n>__…sql` · `a_platform/<tenant\|billing\|ops>/entity/`, `repository/` | Bất kỳ service nào khác | `05` §2 MOD-03 |
| 12 | Liên kết sang đối tượng ở vùng dữ liệu kia | Cột mã dạng chuỗi, ví dụ `ref_code` | `@ManyToOne` / khoá ngoại xuyên vùng | `03` §3.10.4, `BR-88` |
| 13 | Thêm một migration | Nhánh của **đúng vùng**, `V<số kế tiếp của nhánh đó>__<mô_tả>.sql`, một tệp một thay đổi cấu trúc | Sửa tệp đã chạy · tệp `R__` · tệp dùng cho cả hai nhánh | `06` §10.1, §10.3, `NFR-34` |
| 14 | Thêm một mã `MSG-*` | Cấp mã ở `02` §15 *(không tái dùng số)* · `common/exception/MessageCode.java` · `messages_vi`, `messages_en.properties` · `locales/{vi,en}/common.json` · nếu cần hành vi mới thì `lib/api/errorMapping.ts` | Chuỗi cứng trong controller | `NFR-27`, `TD-41` |
| 15 | Thêm một mẫu thư | `templates/mail/vi/` và `en/` cùng tên `mail-10-<việc>.html` · hằng ở `g_notify/api/MailTemplate.java` · tiêu đề trong `messages_*` · cấp `MAIL-10` | Một ngôn ngữ duy nhất | `FR-60`, `BR-69` |
| 16 | Thêm một thông báo trong ứng dụng | Giá trị `g_notify/entity/NotificationType.java` · `NOTI-14` · nhãn `g_notify.json` theo tên hằng · migration tenant nới `CHECK` | Đặt khoá dịch tự do | `TD-41` |
| 17 | Thêm một tác vụ nền | `<Việc>Scheduler.java` trong **module sở hữu bảng nó quét**, ở service chủ · cần dữ liệu tenant thì bọc bằng `TenantScopedRunner` của `libs/common` · ghi vào bảng tác vụ `04` §8.1 | Gói `scheduler/` chung · `config/` | `05` §3.2 vòng 4, §4.10 |
| 18 | Thêm một việc `@Async` | Module chủ; dùng bộ thực thi đã có ở `config/AsyncConfig.java` | Tự tạo bộ thực thi riêng không có bộ trang trí ngữ cảnh | `RR-01` |
| 19 | Thêm một quyền mới | `01` Phụ lục A · migration tenant seed quyền và gán cho vai trò hệ thống · `common/security/PermissionCode.java` · `src/config/permissions.ts` · `@PreAuthorize` ở điểm cuối dùng nó | Màn hình cho tenant tự tạo quyền | `RB-11`, `ADR-19` |
| 20 | Thêm một mô-đun bật/tắt theo gói | `common/module/ModuleCode.java` · `src/config/modules.ts` · seed `service_packages` nhánh master | Kiểm theo tên gói dịch vụ | `FR-75` |
| 21 | Thêm một định dạng tài liệu cho trợ lý | `sflow-rag/…/ingestion/extract/` *(một tệp mỗi định dạng + chữ ký tệp)* + danh sách đuôi cho phép ở `knowledge/` | `retrieval/`, `chat/`, `vectorstore/` | `TD-27`, `FR-68` |
| 22 | Đổi nhà cung cấp mô hình ngôn ngữ | `sflow-rag/…/llm/`: bộ điều hợp mới theo `embedding.py` + khoá cấu hình + Secret | Rải lời gọi HTTP ra `chat/`, `tools/` | Quyết định 07/10/2026, §4.8 |
| 23 | Đổi kho véc-tơ | Thêm một bộ điều hợp cạnh `sflow-rag/…/vectorstore/pg_vector_store.py` | Mọi gói khác của `sflow_rag` | `ADR-13`, §4.8 |
| 24 | Thêm một hàm tra cứu cho trợ lý | `sflow-rag/…/tools/` — chỉ đọc, gọi API đơn qua `clients/ticket_client.py` bằng mã thông báo của người hỏi | Hàm ghi · truy vấn thẳng `tickets` | `BR-77`, `FR-72` |
| 25 | Thêm một ca kiểm thử cô lập | `src/test/java/com/doan/sflow/isolation/<Tên>IT.java` của service chứa dữ liệu, dựng dữ liệu bằng `support/TwoTenantFixture` | `integration/` · hậu tố `*Test` | `NFR-12`, §6 |
| 26 | Thêm kiểm thử đơn cho thuật toán lõi | `src/test/java/com/doan/sflow/algorithm/` *(luật chọn ở `algorithm/selection/`)* | Kiểm thử có Testcontainers | `03` §3.6 |
| 27 | Thêm một ngôn ngữ giao diện thứ ba | `locales/<lng>/` 10 tệp · `messages_<lng>.properties` · `templates/mail/<lng>/` 9 tệp · `lib/i18n/antdLocale.ts` | Dịch nội dung do tenant nhập | `RB-12`, `OS-09` — chỉ làm khi mở lại `RB-12` |
| 28 | Thêm một chuỗi giao diện | `locales/{vi,en}/<ns của module>.json`; dùng ở từ 2 module trở lên thì đưa vào `common.json` | Chuỗi cứng trong JSX | `NFR-25` |
| 29 | Thêm một enum mà module khác cũng đọc | `module/<chủ>/api/dto/` | `common/` *(không chứa nghiệp vụ)* · `entity/` | `05` §2 MOD-02 |
| 30 | Thêm tiện ích kỹ thuật không phụ thuộc nghiệp vụ | `common/util/` · `src/utils/` | `module/<x>/` | `05` §2 MOD-02 |
| 31 | Thêm thành phần React | Dùng ở từ 2 feature trở lên → `src/components/` · dùng ở 1 → `features/<f>/components/` | Import chéo giữa feature | §1.3 |
| 32 | Thêm hook | Dùng chung → `src/hooks/` · của feature → `features/<f>/hooks/` | — | bulletproof-react |
| 33 | Thêm trạng thái phía client | Phiên và giao diện tạm → `lib/store/` · dữ liệu máy chủ → TanStack Query ở `features/<f>/api/` | Chép dữ liệu máy chủ vào Zustand | `ADR-07` |
| 34 | Thêm biến môi trường | Backend: ConfigMap hoặc Secret trong `infra/app/`, đọc qua `config/SflowProperties.java` · frontend: `sflow-frontend/.env.example` + `src/config/env.ts` nếu là `VITE_*` không bí mật · CI dùng GitHub Secrets | Giá trị thật trong kho mã | `NFR-15` |
| 35 | Thêm header bảo mật HTTP | Middleware `headers` của Traefik trong `infra/app/` | Bộ lọc Spring | `03` §3.7 |
| 36 | Thêm một tích hợp ngoài | Gói con trong module dùng nó, như `a_platform/billing/vnpay/` · thời hạn chờ ngắn, lỗi không lan vào giao dịch | `common/` | `NFR-22`, `TD-42` |
| 37 | Thêm hành trình đầu–cuối | `sflow-frontend/e2e/journeys/` · màn 360 px ở `e2e/mobile/` | Chạy mỗi yêu cầu kéo | `04` §9.3 |
| 38 | Thêm yêu cầu Bruno | `bruno/modNN-<module>/`, tên theo mã `EP-xx-yy` | Bộ sưu tập trên đám mây | `03` §4 |
| 39 | Thêm kịch bản đo tải | `perf/scenarios/` của repo backend | `services/` | `03` §3.6 |
| 40 | Thêm dịch vụ chạy kèm | Manifest mới trong `infra/` + ghi vào `12` | Chạy tay ngoài cụm | `NFR-37` |
| 41 | Thêm dữ liệu mẫu cho tenant demo | `org-service`: `db/seed/dev/*.sql` — `DevDemoSeeder` nạp lúc khởi động hồ sơ dev | `db/migration/tenant/` *(nhánh tenant không chứa dữ liệu của một doanh nghiệp cụ thể)* | `06` §10.3 quy tắc 5, `NFR-52` |
| 42 | Thêm cổng đảo phụ thuộc thứ năm | **Không thêm** — `05` §3.3 chốt đúng bốn cổng; phải mở lại quyết định ở `05` trước | — | `05` §3.3 |
| 43 | `rag-service` cần thêm dữ liệu của service khác | Ghi điểm cuối vào `rag-service-contract.md` → mô hình ở `clients/schemas.py` → hàm ở `clients/<service>_client.py` → BE giả lập | Đọc thẳng bảng của service khác | `05` §9.5 |

---

# 10. QUY ƯỚC ĐẶT TÊN

Kế thừa `05` §6, `06` §3.1, `ADR-18`; bảng dưới mở rộng cho những chỗ cây thư mục này thêm vào.

## 10.1. Gói Java

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| Gốc `com.doan.sflow`; module nghiệp vụ là gói con của service, giữ tiền tố chữ phân hệ | `com.doan.sflow.f_ticket.validation` | `com.sflow.ticket.validation` |
| Gói con viết thường, một từ, số ít | `assignment.strategy` | `assignment.Strategies` |
| Thực thể nằm ở `entity/` của module chủ, trong service chủ | `e_workflow.entity.WorkflowStep` ở `workflow-service` | `com.doan.sflow.entity.WorkflowStep` |

## 10.2. Lớp theo vai trò

| Vai trò | Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|---|
| Controller | `<Danh từ>Controller` | `TicketStepController` | `TicketStepApi`, `StepCtrl` |
| Service nội bộ | `<Danh từ hoặc việc>Service` | `TicketRevisionService` | `TicketRevisionManager` |
| Dịch vụ công khai | `<Danh từ>QueryService`, `…Service`, `…Engine` trong `api/` | `api/TicketQueryService` | `service/TicketQueryServiceImpl` gọi từ module khác |
| Repository | `<Thực thể>Repository` | `TicketStepRepository` | `TicketStepDao` |
| Entity | tên bảng **về số ít**, viết hoa đầu từ | `ticket_steps` ↔ `TicketStep` | `TicketSteps`, `TicketStepEntity` |
| DTO | `<Động từ><Danh từ>Request` · `<Danh từ>…Response` | `SubmitTicketRequest`, `TicketDetailResponse` | `TicketDTO` |
| Mapper | `<Thực thể>Mapper` | `TicketMapper` | `TicketConverterUtil` |
| Strategy luật chọn | `<Luật>Strategy` | `LoadBalancingStrategy` | `Strategy2`, `LbAssign` |
| Bộ giải nhóm ứng viên | `<Cách>Resolver` | `RankThresholdResolver` | `RankStrategy` *(nhầm sang chiều 2)* |
| Giai đoạn `BR-44` | `<Việc>Stage` | `DelegationStage` | `Step2Handler` |
| Filter | `<Việc>Filter` | `TenantFilter` | `TenantInterceptor` |
| Config | `<Chủ đề>Config` | `TenantDataSourceConfig` | `TenantConfiguration2` |
| Exception | `<Tình huống>Exception`, một lớp một mã HTTP | `ConflictException` | `LoiVuotHanMuc`, `MyException` |
| Tác vụ định kỳ | `<Việc>Scheduler` | `MailRetryScheduler` | `MailJob`, `Cron1` |
| Tác vụ lúc khởi động | `<Việc>Recovery` hoặc `<Việc>Bootstrap` | `InterruptedJobRecovery` | `StartupRunner` |
| Cổng | `<Vai trò>Port` | `QuotaCounterPort` | `IQuotaCounter` |
| Hiện thực cổng | `<Module><Vai trò>` trong `api/` | `TicketQuotaCounter` | `QuotaCounterPortImpl` |
| Bộ điều hợp kho véc-tơ | `<Công nghệ>VectorStore` | `PgVectorStore` | `VectorStoreImpl` |
| Topic Redpanda | `<miền>.<việc ở dạng đã xảy ra hoặc yêu cầu>` | `notification.requested` | `topic1`, `NotificationTopic` |
| Kiểm tra ràng buộc động | `<Nhóm cột>Check` | `LengthCheck` | `Validator3` |

## 10.3. Tệp migration

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| `V<số>__<mô_tả_ngắn>.sql`, số tăng **riêng** cho mỗi nhánh | `tenant/V2__add_sla_hours.sql` | `V3_add.sql` *(một gạch dưới)* |
| Đặt đúng nhánh của vùng chứa bảng | `master/V3__add_invoice_note.sql` | `tenant/V3__add_invoice_note.sql` *(`invoices` ở Master)* |
| Một tệp một thay đổi cấu trúc | `V4__add_users_avatar.sql` | `V4__many_changes.sql` |
| Không migration lặp lại | — | `R__views.sql` |

## 10.4. Thư mục và tệp frontend

| Hạng mục | Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|---|
| Thư mục feature | chữ thường gạch ngang, tên module | `features/form-template/` | `features/FormTemplate/`, `features/d_form/` |
| Tệp thành phần | PascalCase, trùng tên thành phần | `TicketTimeline.tsx` | `ticket-timeline.tsx` |
| Tệp trang | hậu tố `Page`, một tệp một mã SCR | `TicketComposePage.tsx` | `Page52.tsx` |
| Tệp popup | hậu tố `Modal`, ghi mã `SCR-xx-Mn` ở chú thích đầu tệp | `ForwardStepModal.tsx` | `Popup4.tsx` |
| Tệp không phải thành phần | camelCase | `fieldRules.ts` | `FieldRules.ts` |
| Tệp gọi API | `<danh từ>Api.ts` (cổng) · `<danh từ>HttpApi.ts` · `<danh từ>Queries.ts` | `ticketApi.ts` | `api2.ts` |
| Tệp khai truy vấn | `<feature>Queries.ts` | `ticketQueries.ts` | `hooksQuery.ts` |
| Tệp tuyến | `<phạm vi>Routes.tsx` | `tenantRoutes.tsx` | `routes2.tsx` |
| Trường động | `<Kiểu>Field.tsx`, khớp giá trị `FieldType` | `CheckboxField.tsx` | `Cb.tsx` |

## 10.5. Thành phần React

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| Danh từ PascalCase, xuất có tên | `TicketActionPanel` | `ticketActionPanel`, xuất mặc định vô danh |
| Điều kiện hiển thị theo **mã quyền** | hiện khi tập quyền có `TICKET_APPROVE` | hiện khi tên vai trò là "Trưởng phòng" |

## 10.6. Hook

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| Tiền tố `use`, camelCase, một hook một tệp | `useTableParams.ts` | `tableParamsHook.ts` |

## 10.7. Kho trạng thái

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| Hậu tố `Store`, Zustand, nằm ở `lib/store/` | `sessionStore.ts` | `reducers/session.ts`, `redux/` |
| Không chứa dữ liệu máy chủ | `sessionStore` giữ tập quyền nhận từ API | `ticketStore` chép danh sách đơn |

## 10.8. Khoá dịch

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| `<không gian tên>:<màn>.<thành phần>` | `f_ticket:compose.submitButton` | `submitBtn` |
| Mã thông báo dùng chính mã | `common:msg.MSG-34` | `common:conflictError` |
| Thông báo trong ứng dụng dùng tên hằng `NotificationType` | `g_notify:noti.TICKET_ASSIGNED` | `g_notify:noti.assigned1` |
| Không gian tên = `common` + 9 phân hệ | `locales/vi/e_workflow.json` | một tệp `vi.json` khổng lồ |

## 10.9. Tệp kiểm thử

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| Kiểm thử đơn: `<Lớp>Test.java`, cùng gói với lớp được kiểm | `module/f_ticket/validation/RangeCheckTest.java` | `RangeCheckTests2.java` |
| Kiểm thử tích hợp: `<Chủ đề>IT.java` | `CrossTenantAccessIT.java` | `CrossTenantAccessTest.java` *(Surefire chạy nhầm khi không có Docker)* |
| Đầu–cuối: `<hành trình>.spec.ts` | `submit-ticket.spec.ts` | `test1.spec.ts` |

## 10.10. Nhánh Git và thông điệp ghi nhận

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| `feat/`, `fix/`, `docs/`, `chore/` + mã module + mô tả gạch ngang, ngắn ngày | `feat/mod07-load-balancing-strategy` | `phong-dev`, `develop` |
| Conventional Commits, phạm vi là mã module, kèm `FR-xx` hoặc `SCR-xx` | `feat(mod08): khoá dòng khi nhận việc — SCR-58` | `update code` |

## 10.11. Tài nguyên và cấu hình

| Hạng mục | Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|---|
| Mẫu thư | `mail-<2 số>-<việc>.html`, cùng tên ở `vi/` và `en/` | `mail-08-invoice-issued.html` | `invoice_vi.html` |
| Biến môi trường | chữ hoa, tiền tố `SFLOW_` cho biến riêng của hệ thống | `SFLOW_ADMIN_USERNAME` | `adminUser` |
| Khoá cấu hình | tiền tố `sflow.`, kebab-case | `sflow.assistant.top-k` | `topK` |
| Kịch bản vận hành | kebab-case `.sh` | `restore-drill.sh` | `RestoreDrill.sh` |
| Thư mục Bruno | `mod<2 số>-<module>` | `mod08-ticket/` | `Ticket API/` |

## 10.12. Nhãn ảnh Docker

| Quy ước | Ví dụ đúng | Ví dụ sai |
|---|---|---|
| `ghcr.io/<chủ kho>/<tên service>` và `…/sflow-frontend` | `ghcr.io/<chủ kho>/ticket-service` | `sflow-backend-image` |
| Mỗi lần nhập `main`: nhãn `sha-<7 ký tự ghi nhận>` | `ticket-service:sha-3f9c2ab` | `ticket-service:new` |
| Mỗi thẻ giai đoạn: nhãn trùng thẻ Git `v0.<số giai đoạn>` | `ticket-service:v0.2` | `ticket-service:final` |
| Deployment trỏ nhãn cụ thể để quay lại được | `ticket-service:v0.3` | `ticket-service:latest` |

---

# 11. ÁNH XẠ CẤU TRÚC ↔ TÀI LIỆU THIẾT KẾ

## 11.1. Module ↔ gói backend ↔ feature frontend

Cột *Gói backend* là gói của bản một ứng dụng; module đó chạy ở service nào xem bảng đổi chỗ §4 và `05` §9.1. Số liệu đếm lại từ `05` §2, §7 *(FR, SCR, popup, bảng)* và `07` §2 *(điểm cuối)*.

| Module | Phân hệ | Gói backend | Feature frontend | Không gian tên i18n | FR | SCR | Popup | Bảng | Vùng | Điểm cuối | Bruno |
|---|---|---|---|---|---:|---:|---:|---:|---|---:|---|
| **MOD-01** Tenancy | J (`FR-76`) | `infra/` | `tenancy/` | `common` | 1 | 1 | 0 | 0 | — | 6 | `mod01-tenancy/` |
| **MOD-02** Common | J (`FR-74, 75, 77, 78`) | `common/` | `common/` | `common` | 4 | 3 | 0 | 1 | Tenant | 2 | `mod02-common/` |
| **MOD-03** Platform | A | `module/a_platform/` | `platform/` | `a_platform` | 11 | 16 | 7 | 10 | **Master** | 56 | `mod03-platform/` |
| **MOD-04** Auth | B | `module/b_auth/` | `auth/` | `b_auth` | 7 | 6 | 0 | 0 | — | 21 | `mod04-auth/` |
| **MOD-05** Organization | C | `module/c_org/` | `organization/` | `c_org` | 12 | 9 | 8 | 10 | Tenant | 41 | `mod05-organization/` |
| **MOD-06** FormTemplate | D | `module/d_form/` | `form-template/` | `d_form` | 7 | 6 | 5 | 4 | Tenant | 19 | `mod06-form-template/` |
| **MOD-07** Workflow | E | `module/e_workflow/` | `workflow/` | `e_workflow` | 7 | 5 | 1 | 3 | Tenant | 20 | `mod07-workflow/` |
| **MOD-08** Ticket | F (+ `FR-61` của G) | `module/f_ticket/` | `ticket/` | `f_ticket` | 17 | 8 | 10 | 9 | Tenant | 46 | `mod08-ticket/` |
| **MOD-09** Notification | G | `module/g_notify/` | `notification/` | `g_notify` | 2 | 1 | 0 | 1 | Tenant | 4 | `mod09-notification/` |
| **MOD-10** Report | H | `module/h_report/` | `report/` | `h_report` | 6 | 6 | 0 | 0 | — | 10 | `mod10-report/` |
| **MOD-11** Assistant | I | `sflow-rag/src/sflow_rag/` *(Python)* | `assistant/` | `i_assistant` | 12 | 7 | 1 | 7 | Tenant | 24 | `mod11-assistant/` |
| **Tổng** | | **11** | **11** | **10** | **86** | **68** | **32** | **45** | 10 + 35 | **249** | **11** |

Phép kiểm cộng lại: FR 1+4+11+7+12+7+7+17+2+6+12 = **86** · SCR 1+3+16+6+9+6+5+8+1+6+7 = **68** · popup 7+8+5+1+10+1 = **32** · bảng 1+10+10+4+3+9+1+7 = **45** (Master 10, Tenant 35) · điểm cuối 6+2+56+21+41+19+20+46+4+10+24 = **249**.

**Ánh xạ một–một kiểm được bằng mắt:** mỗi hàng có đúng một gói backend và đúng một feature frontend; không gói hay feature nào xuất hiện ở hai hàng. Có hai chỗ lệch cố ý:
- Không gian tên i18n là 10, không phải 11. MOD-01 và MOD-02 cùng dùng `common`, vì `TD-41` chia theo phân hệ `A…I` + `common`, mà phân hệ J không có không gian tên riêng.
- Khung `SCR-08` của MOD-02 nằm ở `components/layout/TenantLayout.tsx` chứ không ở `features/common/pages/`, vì cây tuyến dùng nó làm khung bọc mọi trang tenant (§7.1). Theo ma trận nó vẫn tính cho MOD-02.

## 11.2. Phân hệ yêu cầu ↔ gói

| Phân hệ (`01` §5) | FR | Gói |
|---|---|---|
| A — Quản trị nền tảng | `FR-01` → `FR-11` | `module/a_platform/` |
| B — Xác thực và tài khoản | `FR-12` → `FR-18` | `module/b_auth/` |
| C — Cơ cấu tổ chức và phân quyền | `FR-19` → `FR-28`, `FR-79`, `FR-80` | `module/c_org/` *(`importer/` cho `FR-80`, `privacy/` cho `FR-79`)* |
| D — Mẫu đơn động | `FR-29` → `FR-35` | `module/d_form/` |
| E — Quy trình và phân công | `FR-36` → `FR-42` | `module/e_workflow/` |
| F — Đơn từ và xử lý | `FR-43` → `FR-58` | `module/f_ticket/` |
| G — Thông báo | `FR-59`, `FR-60` · `FR-61` | `module/g_notify/` · `FR-61` ở `module/f_ticket/service/OverdueStepScheduler` (`05` §3.2 vòng 4) |
| H — Báo cáo và thống kê | `FR-62` → `FR-67` | `module/h_report/` |
| I — Trợ lý ảo | `FR-68` → `FR-73`, `FR-81` → `FR-86` | `sflow-rag/src/sflow_rag/` |
| J — Yêu cầu xuyên suốt | `FR-74`, `FR-75`, `FR-77`, `FR-78` · `FR-76` | `common/quota/`, `common/module/`, `common/audit/`, `common/i18n/` · `infra/isolation/` (`ADR-02`) |

## 11.3. Tầng kiến trúc (`04`) ↔ thư mục

| Tầng | Nguồn | Thư mục |
|---|---|---|
| Lọc | `04` §4.1, §4.3 | `common/ratelimit/` · `infra/filter/` · thứ tự khai ở `config/SecurityConfig.java` |
| Điều khiển | `04` §4.1 | `module/*/controller/` · `common/exception/GlobalExceptionHandler.java` |
| Nghiệp vụ | `04` §4.1 | `module/*/service/` · `e_workflow/assignment/`, `e_workflow/condition/` · `f_ticket/validation/` · `sflow_rag/ingestion|retrieval|chat|tools/` |
| Trục ngang | `04` §4.6 | `module/*/api/` · `infra/port/` · `common/quota/port/` · `common/privacy/port/` |
| Truy cập dữ liệu | `04` §4.1 | `module/*/repository/`, `module/*/entity/` · hai EMF ở `config/` |
| Hạ tầng cô lập | `04` §4.1, §4.4 | `infra/datasource/` · `infra/provisioning/` · `infra/context/` |
| Kiểm chứng cô lập | `04` §4.7 | `infra/isolation/` · `infra/health/` · `src/test/…/isolation/` |
| Định tuyến frontend | `04` §5.1, §5.5 | `src/routes/` · `src/routes/guards/` |
| Bố cục theo quyền | `04` §5.2 | `src/components/layout/` |
| Trạng thái | `04` §5.3 | `src/lib/store/` · `src/lib/query/` · `features/*/api/` |
| Tầng gọi API | `04` §5.4 | `src/lib/api/` |
| Tuỳ biến theo tenant | `04` §5.6 | `src/lib/theme/` · `src/components/form-renderer/` · `src/lib/i18n/` |
| Triển khai | `04` §9, `12` | `infra/` · chín `Dockerfile` · `.github/workflows/` của hai repo |

---

# 12. NHỮNG ĐIỀU CỐ Ý KHÔNG LÀM

| # | Cấu trúc chuẩn thường có | SFLOW không có | Căn cứ |
|---:|---|---|---|
| 1 | Một gói `entity/` và một gói `repository/` chung cho cả ứng dụng | Thực thể và kho nằm trong module chủ, hai vùng tách gói | `ADR-04` *(hai EMF)*, `05` §2 MOD-03 |
| 2 | Cột `tenant_id` và bộ lọc tenant của Hibernate trong thực thể | Không có ở bảng nào | `ADR-01`, `RB-01`, `03` §3.10.4 |
| 3 | Cơ sở dữ liệu nhúng H2 và `application-test` trỏ H2 | Mọi `*IT` chạy Testcontainers PostgreSQL | `ADR-14`, `TD-20` |
| 4 | `src/it/` cho kiểm thử tích hợp | Kiểm thử tích hợp ở `src/test/` với hậu tố `*IT` | `ADR-14`; Maven chỉ dành `src/it` cho plugin (§15 nguồn 1) |
| 5 | Mỗi service một cơ sở dữ liệu riêng | Sáu service dùng chung Tenant DB của tenant đang phục vụ | `ADR-02`, `04` §1.3 |
| 6 | Gói `j_*` cho phân hệ J | Phân hệ J nằm ở `common/` và `infra/` | `ADR-02`, `04` §4.2 |
| 7 | Thư mục `store/` theo Redux: `slices/`, `reducers/` | Zustand trong `lib/store/`, dữ liệu máy chủ ở TanStack Query | `ADR-07` |
| 8 | Thư mục WebSocket/STOMP, `socket/` phía client | Hỏi vòng 60 giây | `ADR-11`, `TD-16` |
| 9 | Topic Redpanda cho mọi việc giữa các service | Bảng hàng đợi thư; đọc chéo đi thẳng Tenant DB, ghi chéo qua HTTP nội bộ | `ADR-12`, `05` §9 |
| 10 | Cấu trúc `app/` và `pages/` kiểu kết xuất phía máy chủ (Next.js) | SPA Vite tĩnh | `ADR-05`, `TD-26` |
| 11 | Biểu đồ Helm tự viết | Manifest YAML thuần trong `infra/`, áp bằng `kubectl apply` | `12` §8 |
| 12 | Gói refresh token, bảng thu hồi mã thông báo | Một mã thông báo 8 giờ | `ADR-15`, `NFR-18` |
| 13 | Thư mục `static/` hoặc `uploads/` phục vụ tệp đính kèm trực tiếp | Tải xuống qua `AttachmentController` có kiểm quyền | `ADR-16`, `FR-57` |
| 14 | Thư mục lược đồ Zod, React Hook Form | Một hệ biểu mẫu antd, `rules` sinh lúc chạy | `ADR-08` |
| 15 | Trình vẽ canvas quy trình kéo thả, bảng cạnh | Sơ đồ tự sinh chỉ xem ở `workflow/components/` | `OS-01`, `OS-02`, `TD-10` |
| 16 | Migration lặp lại `R__` | Chỉ có migration đánh số | `06` §10.1 |
| 17 | Gói `skill/` và luật phân công theo kỹ năng | Bốn luật chọn ở `assignment/strategy/` | `OS-03`, `ADR-20` |
| 18 | Gói `impersonate/`, tuyến đăng nhập hộ từ admin sang tenant | Hai cây tuyến không nối nhau | `OS-04`, `04` §5.1 |
| 19 | Thư mục dịch nội dung do tenant nhập | i18n chỉ cho giao diện, thư, thông báo lỗi | `OS-09`, `RB-12` |
| 20 | Middleware giới hạn tần suất của Traefik | Bộ lọc ở `libs/common/ratelimit/`, bộ đếm trên Redis | `07` §1.8 |
| 21 | ELK, Sentry | Prometheus + Loki + Grafana trong cụm *(Phase 3 của `12`)* | `03` §3.9 |
| 22 | Thư viện ngắt mạch (circuit breaker) | Thời hạn chờ ngắn, bảng hàng đợi thư gửi lại | `TD-42`, `03` §3.5 |

---

# 13. ĐIỂM ĐI LỆCH QUY ƯỚC CỘNG ĐỒNG

| # | Quy ước cộng đồng | Nguồn | SFLOW làm | Lý do buộc phải khác |
|---:|---|---|---|---|
| 1 | Tên tệp và thư mục kebab-case, ép bằng ESLint | bulletproof-react *(§15 nguồn 7)* | Thư mục feature kebab-case, **tệp thành phần PascalCase** | `05` §6.2 đã chốt; tên tệp trùng tên thành phần giúp tìm `TicketComposePage` ↔ SCR-52 nhanh hơn. Quyết định đã chốt thắng |
| 2 | Tuyến nằm ở `src/app/routes/`; tệp tuyến đồng thời là trang | bulletproof-react *(nguồn 6)* | `src/routes/` chỉ khai tuyến; trang ở `features/<f>/pages/` | Ma trận `05` §7 phải kiểm bằng mắt *"feature X giữ đúng các SCR của module X"*; trang nằm ngoài feature thì phép kiểm đó mất |
| 3 | `src/stores/` ở cấp một | bulletproof-react | `src/lib/store/` | Chỉ có một kho phiên và một kho giao diện (`04` §5.3), không đủ để thành thư mục cấp một; đặt cạnh `lib/api/`, `lib/query/` vì cùng là hạ tầng phía trình duyệt |
| 4 | `app/provider.tsx`, `app/router.tsx` | bulletproof-react | `App.tsx` + `routes/index.tsx` | Hai cây tuyến tách biệt là thứ cần nhìn thấy đầu tiên (`04` §5.1, `05` §5) |
| 5 | Gói miền đặt thẳng dưới gói gốc | Spring Boot — Structuring Your Code *(nguồn 2)* | Gom dưới `module/`, tiền tố chữ phân hệ có gạch dưới (`a_platform`) | Thứ tự `A…I` khớp `01` §5 và `ADR-02`; tách rõ chín module nghiệp vụ khỏi `infra/`, `common/`, `config/`. Gạch dưới hợp lệ trong tên gói Java |
| 6 | Gói gốc của module là API, gói con là nội bộ | Spring Modulith *(nguồn 5)* | Thư mục `api/` riêng trong mỗi module | `03` §3.2 không chọn Spring Modulith; ranh giới module nay trùng ranh giới service. `api/` kiểm được bằng mắt mà không cần thư viện |
| 7 | Một `spring.flyway.locations` cho toàn ứng dụng, chạy lúc khởi động | Spring Boot · Reflectoring *(nguồn 17)* | Master tự động; Tenant bằng mã, từng CSDL, chỉ khi khởi tạo hoặc nâng cấp | `NFR-34`, `06` §10.2; bài Reflectoring chạy migrate mọi tenant lúc khởi động — một tenant lỗi làm hỏng cả lần khởi động, trái `NFR-24` |
| 8 | `AbstractRoutingDataSource` khai sẵn bản đồ nguồn dữ liệu lúc khởi tạo | Javadoc Spring 6.2 *(nguồn 4)* | Ghi đè việc chọn đích để lấy bể từ sổ đăng ký lười | Bản đồ của lớp gốc cố định sau khởi tạo; `NFR-48` đòi thêm tenant không khởi động lại, `NFR-24` đòi bể lỗi không chặn khởi động |
| 9 | `@ServiceConnection` nối thẳng container vào nguồn dữ liệu | Spring Boot Testcontainers *(nguồn 11)* | Chỉ cho nguồn Master; CSDL tenant do `ProvisioningService` tạo trên cùng container | Bản thân việc tạo CSDL lúc chạy là thứ cần kiểm (`ADR-14`, `TD-01`) |
| 10 | Một `EntityManagerFactory` do Spring Boot tự cấu hình | Spring Boot | Hai EMF tự khai | `ADR-04` — hai lược đồ hoàn toàn khác nhau |
| 11 | Biểu đồ Helm cho từng ứng dụng | Kubernetes | Manifest YAML thuần | Một cụm một nút, hai người vận hành — Helm thêm một tầng khuôn mà không đổi được gì (`12` §8) |
| 12 | Tệp dịch nạp lười từ `public/locales/` | react-i18next *(nguồn 13)* | Gộp vào bản dựng từ `src/locales/` | `NFR-26` — đổi ngôn ngữ dưới 2 giây; 10 tệp nhỏ |
| 13 | Cây `src/test` chỉ phản chiếu cây chính | Maven | Phản chiếu cho kiểm thử đơn, cộng sáu thư mục theo loại kiểm thử | `NFR-12`, `NFR-22`, `NFR-24` cần bằng chứng gom một chỗ để trình bày |
| 14 | Bí danh khai một lần, Vite tự đọc `tsconfig` | Vite 8 *(nguồn 9)* | Khai ở cả `vite.config.ts` lẫn `tsconfig.app.json` | Dự án dùng Vite 6, chưa có tuỳ chọn đọc `paths` của dòng 8 |
| 15 | Mỗi service một cơ sở dữ liệu | Microservices | Sáu service, một Tenant DB mỗi tenant | Ranh giới cô lập là tenant, không phải service (`ADR-01`, `ADR-02`) |
| 16 | `VectorStore` của Spring AI, LangChain, LlamaIndex | Spring AI *(nguồn 16)* | `VectorStorePort` tự viết, một bộ điều hợp pgvector tự viết | `rag-decisions.md` RAD-02 chốt không dùng framework RAG; `03` §3.2.1 chỉ chốt thư viện bóc tách, SDK Gemini, pgvector. Mượn tên chặng, không mượn thư viện |

---

# 14. THỨ TỰ DỰNG KHUNG

Bám thứ tự module ở `05` §8 và năm giai đoạn ở `01` Phụ lục C.2. Nguyên tắc: **không dựng thư mục của một module trước module mà nó phụ thuộc**, và hết mỗi giai đoạn phải có bản chạy được, gắn thẻ `v0.<số giai đoạn>` (`05` §6.3).

| GĐ | Dựng ở gốc và hạ tầng | Dựng ở backend | Dựng ở frontend | Kiểm thử | Xong khi |
|---|---|---|---|---|---|
| **0 — Thăm dò** | Cụm K3s, CloudNativePG, Redis, Redpanda, Tunnel *(đã xong — `12` §3)* · Secret tạo ngoài Git · `.github/workflows/ci.yml` | `libs/common` · `org-service` với `config/` hai nguồn dữ liệu, `MasterFlywayConfig`, `SecurityConfig` tối thiểu, `AsyncConfig` · **toàn bộ phần cô lập** trừ `health/`, `isolation/` · `common/response/`, `exception/`, `i18n/`, `security/` · `db/migration/master/V1`, `tenant/V1`, `V2` | `package.json`, `vite.config.ts`, `tsconfig*` · `lib/api/`, `lib/i18n/`, `lib/store/` · `routes/` ba nhóm rỗng · `locales/*/common.json` | `support/PostgresContainerConfig`, `TwoTenantFixture` · **`isolation/TenantContextLeakIT` viết ngay khi `TenantFilter` ra đời** (`03` §5.1) | Hai tenant, mỗi bên thấy dữ liệu riêng (`GĐ-01`) |
| **1 — Lõi đa người thuê** | `infra/app/` cho service đã có · `ingressroute.yaml` sinh từ `07` §1.14 · `Dockerfile` từng service · `cd.yml` · `bruno/mod01` → `mod05`, `mod09` | Theo `05` §8: `ticket-service` → `org-service` *(trừ `billing/vnpay/`)* → `org-service` → `auth-service` · `common/quota/`, `module/`, `audit/`, `ratelimit/` · `infra/health/`, `isolation/` · `templates/mail/` MAIL-01, 02, 07 | `features/tenancy`, `common`, `platform`, `auth`, `organization`, `notification` · `components/layout/` · `components/data-table/`, `feedback/` | `isolation/` các nhóm tổ chức, nhân sự, vai trò, nhật ký · `integration/tenancy/`, `migration/` | Tạo tenant qua giao diện, nhận thư, đăng nhập, dựng cây tổ chức, tạo vai trò, thêm nhân viên |
| **2 — Mẫu đơn và quy trình** | `db/seed/dev/` + `DevDemoSeeder` của `org-service` *(4 quy trình mẫu cần MOD-06, MOD-07)* · `bruno/mod06` → `mod08` | `e_workflow/` gồm `assignment/` → `d_form/` → `f_ticket/` gồm `validation/` · MAIL-03 → 06, 09 | `components/form-renderer/` · `features/workflow`, `form-template`, `ticket` | `algorithm/` đủ 8 · `concurrency/` · `faultisolation/` · `degradation/` · `isolation/` các nhóm mẫu đơn, quy trình, đơn, tệp · `e2e/journeys/` đầu tiên · `e2e.yml` | Dựng mẫu đơn và quy trình, gửi đơn, tự phân công, duyệt, hoàn tất |
| **3 — Trợ lý ảo** | `pgvector`, `unaccent` cài vào `template1` của cụm · trần ngày trong ConfigMap của `rag-service` · `bruno/mod11` | **Toàn bộ `sflow-rag/`** · `rag-service-contract.md` + điểm cuối nội bộ ở service Java · bộ điều hợp `vectorstore/pg_vector_store.py` (`ADR-13`) · hàng đợi đánh chỉ mục (`ADR-26`) | `features/assistant` · `locales/*/i_assistant.json` · khối tài liệu liên quan ở `features/ticket` | `isolation/` nhóm tài liệu · `sflow-rag/tests/` · `tests/fixtures/rag/` · bộ câu hỏi kiểm thử | Hỏi đáp có trích dẫn, lọc quyền trước khi xếp hạng, tra cứu đơn đúng phạm vi quyền; đạt `NFR-57` → `NFR-59` |
| **4 — Thương mại và báo cáo** | `perf/` · `scripts/restore-drill.sh`, `backup-tenant.sh` · `bruno/mod10` | `a_platform/billing/vnpay/` · MAIL-08 · `h_report/` · `DailyBackupScheduler` + `OffsiteBackupUploader` (`FR-09`) | Trang thanh toán SCR-19, 20 trong `features/platform` · `features/report` | `isolation/` nhóm báo cáo · k6 · OWASP ZAP | Lập hoá đơn, thanh toán thử, gia hạn, xuất bốn báo cáo |

**Chỉ dựng từ Giai đoạn 3:** `sflow-rag/` (gồm `tests/`, `eval/`, `dev/be_stub/`) · các điểm cuối nội bộ ở service Java theo `rag-service-contract.md` · `features/assistant/**` · `locales/{vi,en}/i_assistant.json` · `bruno/mod11-assistant/` · ca nhóm *tài liệu* trong `PerEntityGroupIsolationIT`. MOD-11 là lá của đồ thị (`05` §3.1): xoá các đường dẫn trên không làm vỡ thư mục nào khác — nhưng lõi trợ lý nay ở mức **M**, nên `RR-14` cắt `FR-41`, `FR-66` trước.

---

# 15. NGUỒN THAM KHẢO

Tra cứu ngày 07/10/2026. Cột *Cảnh báo* ghi rõ nguồn nào không khớp phiên bản dự án đang dùng.

| # | Nguồn | Đường dẫn | Cập nhật | Dùng cho | Cảnh báo |
|---:|---|---|---|---|---|
| 1 | Maven — Introduction to the Standard Directory Layout | https://maven.apache.org/guides/introduction/introduction-to-the-standard-directory-layout.html | 04/10/2026 | `src/main`, `src/test`; `src/it` chỉ cho plugin | — |
| 2 | Spring Boot — Structuring Your Code | https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html | bản 4.1.1 | Lớp chính ở gói gốc; chia gói theo miền | Bản 4.x; mục này không đổi so với 3.5 |
| 3 | Spring Boot 3.5 — Data Access how-to | https://docs.spring.io/spring-boot/3.5/how-to/data-access.html | 3.5 | Nhiều `EntityManagerFactory`, mỗi cái một tập gói | — |
| 4 | Spring Framework 6.2 — Javadoc `AbstractRoutingDataSource` | https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/jdbc/datasource/lookup/AbstractRoutingDataSource.html | 6.2 | Bản đồ nguồn dữ liệu cố định sau khởi tạo | — |
| 5 | Spring Modulith — Fundamentals | https://docs.spring.io/spring-modulith/reference/fundamentals.html | 2.1.1 | Quy ước API / nội bộ của module | **Modulith 2.x đòi Spring Boot 4** |
| 6 | bulletproof-react — Project Structure + mã `apps/react-vite` | https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md | commit 14/05/2026 | `features/`, hướng phụ thuộc một chiều, cấm import chéo | — |
| 7 | bulletproof-react — Project Standards | https://github.com/alan2207/bulletproof-react/blob/master/docs/project-standards.md | như trên | Bí danh `@/`, kebab-case | — |
| 8 | Vite — Env Variables and Modes | https://vite.dev/guide/env-and-mode | bản 8.3.1 | `.env*`, tiền tố `VITE_`, `*.local` | Bản 8; phần env khớp Vite 6 |
| 9 | Vite — Shared Options | https://vite.dev/config/shared-options | bản 8.3.1 | `resolve.alias`, `publicDir` | **`resolve.tsconfigPaths` chỉ có ở dòng 8** |
| 10 | Flyway — Locations | https://documentation.red-gate.com/fd/locations-224919725.html | 2026 | Nhiều location gộp thành một tập migration | — |
| 11 | Spring Boot 3.5 — Testcontainers | https://docs.spring.io/spring-boot/3.5/reference/testing/testcontainers.html | 3.5 | Dùng chung container, `@ServiceConnection` | — |
| 12 | Maven Surefire / Failsafe — Inclusions and Exclusions | https://maven.apache.org/surefire/maven-surefire-plugin/examples/inclusion-exclusion.html · https://maven.apache.org/surefire/maven-failsafe-plugin/examples/inclusion-exclusion.html | 3.6.0, 31/08/2026 | Mẫu tên mặc định `*Test` / `*IT` | — |
| 13 | i18next — Namespaces · react-i18next — Multiple Translation Files | https://www.i18next.com/principles/namespaces · https://react.i18next.com/guides/multiple-translation-files | không ghi ngày | `locales/{lng}/{ns}.json`, `common`, trần ~300 mục | — |
| 14 | Docker — Compose Application Model | https://docs.docker.com/compose/intro/compose-application-model/ | 2026 | Tên tệp compose, ghép nhiều tệp | — |
| 15 | Bruno — Bru Lang Overview | https://docs.usebruno.com/bru-lang/overview | 2026 | Bộ sưu tập là tệp trong kho; OpenCollection YAML | Định dạng `.bru` nay là định dạng cũ |
| 16 | Spring AI — ETL Pipeline | https://docs.spring.io/spring-ai/reference/api/etl-pipeline.html | 2.0.1 | Tên chặng Reader → Splitter → VectorStore | **Spring AI 2.x đòi Spring Boot 4** — không dùng |
| 17 | Reflectoring — Multitenancy Applications with Spring Boot and Flyway | https://reflectoring.io/flyway-spring-boot-multitenancy | 04/02/2020 | `TenantRoutingDataSource` + Flyway bằng mã | **Cũ**: Boot 2, H2, migrate mọi tenant lúc khởi động |

---

**Lịch sử phiên bản:** v1.0 — 07/10/2026 — Bản nháp đầu. · v1.1 — 15/10/2026 — Hai repo, tám service, hạ tầng K3s theo `12`; 21/10/2026 — `rag-service` khai triển đầy đủ, trợ lý lên Giai đoạn 3; 28/10/2026 — `rag-service` viết bằng Python ở `sflow-rag/`, lấy dữ liệu module khác qua API; từ đó tới 03/11/2026 cây §4.8 được cập nhật dần cho khớp mã đã dựng (bóc tách, hàng đợi, truy xuất, hỏi đáp, khoá riêng, bộ đánh giá, đóng gói). 11/11/2026 — §7.1 cây thư mục frontend khớp mã đang chạy; dòng lịch sử rút gọn; 15/11/2026 — khớp hệ thống đang chạy: sáu service — phần nền tảng gộp vào `org-service`, MOD-09 vào `ticket-service` (§2, §3, §4.1, §4.3), cấp phát cụm cơ sở dữ liệu riêng cho tenant, thư qua bảng hàng đợi, `infra/observability/`, ảnh `sflow-frontend` (§8).

*Hết tài liệu PRS-MTA-01 v1.0.*
