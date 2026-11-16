# SFLOW

**Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp** — đồ án tốt nghiệp.

SFLOW là nền tảng quản lý quy trình và đơn từ nội bộ, phục vụ **nhiều doanh nghiệp trên cùng một mã nguồn**. Mỗi doanh nghiệp (gọi là *tenant*) tự xây dựng cơ cấu tổ chức, vai trò và quyền hạn, mẫu đơn và quy trình duyệt của riêng mình. Khi nhân viên gửi đơn, hệ thống tự sinh các bước xử lý và phân công người duyệt. Trợ lý ảo trả lời câu hỏi dựa trên tài liệu nội bộ của chính doanh nghiệp đó.

**Trọng tâm học thuật là cơ chế đa người thuê**, không phải nghiệp vụ đơn từ. Mỗi tenant có một cơ sở dữ liệu riêng, và sự cô lập dữ liệu giữa các tenant phải chứng minh được bằng thực nghiệm, không chỉ dừng ở khẳng định.

## Trạng thái

| Hạng mục | Trạng thái |
|---|---|
| Bộ tài liệu phân tích và thiết kế | 🔄 Phiên bản 1.1 bản nháp — bảy tài liệu chính, tài liệu cấu trúc dự án `11` và tài liệu quyết định kiến trúc RAG `rag-decisions.md` đã cập nhật phần trợ lý ảo và chuyển cơ sở dữ liệu sang PostgreSQL, đang chờ duyệt; hai tài liệu sơ đồ ở phiên bản 1.0; tài liệu ngôn ngữ chuyển động `motion-language.md` và danh mục công nghệ frontend `frontend-technologies.md` đang ở bản nháp |
| Mã nguồn ứng dụng | 🔄 Giao diện `sflow-frontend/` đang dựng trên dữ liệu giả. `rag-service` ở `sflow-rag/` đã có khung, chạy với BE giả lập. Backend và hạ tầng ở repo [`multi-tenant-sflow-backend-infra`](https://github.com/hoanglong2534/multi-tenant-sflow-backend-infra): cụm K3s đã chạy, tám service đang dựng (`12` §3) |
| Nhóm thực hiện | 2 thành viên fullstack |
| Ngân sách hạ tầng | **0đ** — chỉ dùng thư viện và dịch vụ miễn phí (`RB-03`) |

## Thứ tự đọc tài liệu

| # | Tài liệu | Nội dung | Dành cho |
|---:|---|---|---|
| 1 | [`01-requirements.md`](docs/01-requirements.md) | 81 yêu cầu chức năng (FR) có tiêu chí Given/When/Then, 98 quy tắc nghiệp vụ (BR), 63 yêu cầu phi chức năng (NFR), ma trận truy vết, 29 quyết định thiết kế kèm lý do | Cả nhóm — đọc đầu tiên |
| 2 | [`diagram-use-case.md`](docs/diagram-use-case.md) | Sơ đồ của 64 use case và 3 sơ đồ hoạt động | Cả nhóm |
| 3 | [`02-specification.md`](docs/02-specification.md) | Phần I: luồng use case, máy trạng thái, 11 thuật toán lõi. Phần II: đặc tả 64 màn hình, 116 thông báo, 9 mẫu thư | Người làm nghiệp vụ và giao diện |
| 4 | [`03-tech-stack.md`](docs/03-tech-stack.md) | Lựa chọn công nghệ, hạ tầng, 29 quyết định kiến trúc (ADR), rủi ro | Người phụ trách hạ tầng |
| 5 | [`04-architecture.md`](docs/04-architecture.md) | Kiến trúc C4, vòng đời một yêu cầu, 11 sơ đồ tuần tự, kiến trúc triển khai | Mọi người viết mã |
| 6 | [`05-module-structure.md`](docs/05-module-structure.md) | 11 module, đồ thị phụ thuộc, thứ tự phát triển | Mọi người viết mã |
| 7 | [`06-database-design.md`](docs/06-database-design.md) | 43 bảng, 75 khoá ngoại, chỉ mục (gồm chỉ mục véc-tơ HNSW), script DDL PostgreSQL 18 đã chạy thử trên ảnh cụm CloudNativePG, số đo `EXPLAIN` | Người làm backend |
| 8 | [`diagram-erd-class.md`](docs/diagram-erd-class.md) | ERD và sơ đồ lớp theo nhóm bảng, sơ đồ lớp của cơ chế đa người thuê | Người làm backend |
| 9 | [`07-api-specification.md`](docs/07-api-specification.md) | 231 điểm cuối API, quy ước chung, mã lỗi, định tuyến tới tám service | Người làm backend và frontend |
| 10 | [`11-project-structure.md`](docs/11-project-structure.md) | Cây thư mục của hai repo, backend tám service, frontend, hạ tầng; bảng *thứ này đặt ở đâu*; quy ước đặt tên — **bản nháp** | Mọi người viết mã — đọc trước khi dựng khung |
| 11 | [`12-infra-architecture.md`](docs/12-infra-architecture.md) | Hạ tầng chạy thật: K3s, CloudNativePG, Redis, Redpanda, Cloudflare Tunnel; số liệu RAM thực đo; cổng và định tuyến của tám service — **bản nháp** | Người phụ trách hạ tầng và backend |
| 12 | [`rag-decisions.md`](docs/rag-decisions.md) | 14 quyết định kiến trúc cho phần RAG của trợ lý ảo: phạm vi, cô lập tầng véc-tơ, mô hình, pipeline đánh chỉ mục, phân quyền truy xuất, chống prompt injection, hạn mức, đánh giá chất lượng — **bản nháp**. Các quyết định đã được đưa vào `01` → `07`; tài liệu giữ lập luận, căn cứ tra cứu và bảng ánh xạ sang mã chính thức | Mọi người làm trợ lý ảo |
| 13 | [`motion-language.md`](docs/motion-language.md) | Ngôn ngữ chuyển động của giao diện: 11 hiệu ứng `HU-xx` và lý do chọn, token thời lượng và đường cong, cách mỗi hiệu ứng chạy, **bảng muốn chỉnh gì thì sửa ở đâu**, quy tắc khi thêm hiệu ứng, bài học đã đo — **bản nháp** | Người làm giao diện |
| 14 | [`frontend-technologies.md`](docs/frontend-technologies.md) | Danh mục công nghệ frontend: mỗi thư viện, API trình duyệt, tính năng CSS, công cụ kiểm thử đang dùng — **tên, công dụng, cách dùng trong dự án**; kèm công nghệ đã xét mà không dùng. Hiện có nhóm chuyển động — **bản nháp** | Người làm giao diện |
| 15 | [`rag-service-contract.md`](docs/rag-service-contract.md) | Hợp đồng tích hợp giữa `rag-service` và các service Java: bí mật dùng chung kèm bộ số kiểm, điểm cuối nội bộ mỗi bên phải làm, yêu cầu với Tenant DB, cách đổi đích khi nối — **bản nháp** | Người làm backend và trợ lý ảo |
| 16 | [`rag-service-technologies.md`](docs/rag-service-technologies.md) | Danh mục công nghệ `rag-service`: tên, công dụng, cách dùng trong dự án của từng thư viện — **bản nháp** | Người làm trợ lý ảo |

Muốn nắm tổng quan trong 15 phút: đọc `01` §1, `04` §1 và hình tổng thể ở `diagram-erd-class.md` §2.10.

## Kiến trúc tóm tắt

- **Mỗi tenant một cơ sở dữ liệu.** Master DB lưu danh sách tenant, thông số kết nối, hợp đồng và hoá đơn. Mỗi tenant có một Tenant DB PostgreSQL riêng, và **không bảng nào trong Tenant DB có cột `tenant_id`** — ranh giới cô lập chính là cơ sở dữ liệu.
- **Định tuyến theo từng yêu cầu.** `TenantFilter` lấy mã tenant từ mã thông báo, nạp vào `TenantContext` và luôn xoá trong khối `finally`. `AbstractRoutingDataSource` chọn đúng bể kết nối của tenant; bể chỉ được tạo khi cần và có trần số kết nối.
- **Phân quyền động.** Vai trò và 37 quyền nằm trong dữ liệu của từng tenant. Mã thông báo chỉ mang danh tính, không mang danh sách quyền.
- **Mẫu đơn có phiên bản, quy trình thì không.** Khi gửi, mỗi đơn được sinh sẵn danh sách bước xử lý của riêng nó, nên việc sửa quy trình không ảnh hưởng tới các đơn đang chạy.
- **Tám service dùng chung Tenant DB.** Mười một module chia vào tám service; mọi service phục vụ tenant A cùng kết nối tới Tenant DB của A, nên ranh giới cô lập vẫn là cơ sở dữ liệu của tenant. Chi tiết ở `04` §1 và `05` §9.

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, Flyway — bảy service; `rag-service` viết bằng Python 3.13 + FastAPI |
| Frontend | React, TypeScript, Vite, Ant Design, TanStack Query, Zustand, react-i18next |
| Cơ sở dữ liệu, bộ đệm, hàng đợi | PostgreSQL 18 (CloudNativePG), Redis 7, Redpanda |
| Trợ lý ảo | Python 3.13, FastAPI, psycopg, pgvector, Google Gemini |
| Thanh toán | VNPay sandbox |
| Kiểm thử | JUnit, pytest, Testcontainers, Playwright, k6, OWASP ZAP |
| Triển khai | K3s, Traefik, Cloudflare Tunnel |

Lý do chọn từng thành phần và các phương án đã loại: `03-tech-stack.md`.

## Cơ sở hạ tầng

Toàn bộ hệ thống chạy trong **một cụm K3s** (Kubernetes nhẹ) do nhóm tự dựng, mở ra Internet qua **Cloudflare Tunnel** tại `sflow.io.vn`. Chi phí vận hành **0đ/tháng**. Chi tiết và trạng thái thực tế ở [`12-infra-architecture.md`](docs/12-infra-architecture.md).

### Mô hình triển khai

```mermaid
flowchart LR
    U(["Người dùng<br/>trình duyệt"]) -->|HTTPS| CF["Cloudflare<br/>sflow.io.vn"]
    VNP["VNPay sandbox"] -->|"báo kết quả thanh toán"| CF
    CF -->|"Cloudflare Tunnel"| TR
    subgraph K3S["Cụm K3s"]
        TR["Traefik<br/>cửa vào duy nhất"] --> WEB["sflow-web<br/>giao diện React"]
        TR -->|"/api/** theo tiền tố"| SVC["8 service<br/>7 Spring Boot + rag-service"]
        SVC --> DB[("PostgreSQL 18<br/>Master DB + Tenant DB<br/>pgvector")]
        SVC --> RD[("Redis")]
        SVC --> RP[("Redpanda")]
    end
    SVC -->|"gửi thư"| MAIL["Gmail SMTP"]
    SVC -->|"trợ lý ảo"| AI["Google Gemini"]
    SVC -->|"sao lưu hằng đêm"| BK["Backblaze B2 /<br/>Google Drive"]
    UR["UptimeRobot"] -->|"kiểm tra 5 phút/lần"| CF
```

| Thành phần | Vai trò |
|---|---|
| **Cloudflare Tunnel** | Kết thúc HTTPS và chuyển yêu cầu vào cụm qua đường hầm đi ra — không cần IP tĩnh hay mở cổng |
| **Traefik** | Cửa vào duy nhất trong cụm: phục vụ giao diện React ở `/`, chuyển `/api/**` tới đúng service theo tiền tố đường dẫn (`07` §1.14). Giao diện và API dùng chung một địa chỉ nên không phải cấu hình CORS |
| **8 service** | `auth`, `org`, `form`, `workflow`, `ticket`, `rag`, `platform`, `notification` — mỗi module của `05` nằm trọn trong một service (`05` §9). Bộ định thời chạy trong service sở hữu bảng: cảnh báo quá hạn, sao lưu, dọn nhật ký, chuyển kỳ hợp đồng |
| **PostgreSQL 18** | CloudNativePG, một bản chính và một bản sao. Một Master DB cho nền tảng và một Tenant DB cho mỗi doanh nghiệp; véc-tơ của trợ lý ảo lưu bằng `pgvector` ngay trong Tenant DB |
| **Redis** | Bộ đệm dùng chung cho tám service: bản ghi tenant, tập quyền, bộ đếm giới hạn tần suất |
| **Redpanda** | Chuyển yêu cầu gửi thư và thông báo tới `notification-service` mà bên gửi không phải chờ |

### Ba điều kiện của máy chủ

1. **Ứng dụng được quyền tạo cơ sở dữ liệu lúc chạy** (`CREATE DATABASE`) — điều kiện bắt buộc của mô hình mỗi tenant một cơ sở dữ liệu. Các dịch vụ cơ sở dữ liệu miễn phí đều không cấp quyền này.
2. **Ổ đĩa bền** — tệp đính kèm và dữ liệu còn nguyên sau mỗi lần triển khai lại.
3. **Không ngủ đông** — VNPay phải gọi ngược được bất kỳ lúc nào, và bộ định thời phải chạy liên tục.

Cụm hiện chạy trên máy cá nhân của nhóm nên điều kiện 3 chỉ thoả khi máy còn bật. Khi cần chạy liên tục, áp nguyên bộ manifest lên một máy ảo miễn phí luôn bật (Oracle Cloud Always Free) — `03` §3.8.2.

### Quy trình đưa mã lên cụm

```
Đẩy mã lên nhánh main trên GitHub
  → GitHub Actions: biên dịch, chạy kiểm thử, quét lỗ hổng thư viện, dựng ảnh của service có thay đổi
  → Đẩy ảnh lên GHCR (kho ảnh của GitHub)
  → Trên máy chạy cụm: cập nhật ảnh cho Deployment tương ứng
```

- Làm việc trên nhánh ngắn (`feat/*`, `fix/*`), gộp vào `main` qua Pull Request và thành viên còn lại duyệt.
- Mỗi giai đoạn của lộ trình được gắn một thẻ phiên bản, từ `v0.1` tới `v1.0`.
- Mật khẩu, khoá bí mật, token đường hầm để trong Secret của cụm và trong GitHub Secrets — không bao giờ ghi vào mã nguồn hay manifest đưa lên Git.

### Vận hành

- **Sao lưu:** mỗi đêm sao lưu riêng từng tenant bằng `pg_dump`, giữ 7 bản gần nhất, đẩy ra kho ngoài (Backblaze B2 hoặc Google Drive).
- **Giám sát:** UptimeRobot gọi `/actuator/health` 5 phút một lần, vừa cảnh báo khi hệ thống ngừng, vừa đo tỷ lệ sẵn sàng. Prometheus, Loki, Grafana trong cụm ở giai đoạn sau.
- **Nhật ký:** mỗi dòng gắn mã tenant, giữ 7 ngày, giới hạn khoảng 500 MB để không làm đầy đĩa.

### Chi phí

| Hạng mục | Dịch vụ | Chi phí |
|---|---|---|
| Máy chạy cụm | Máy cá nhân của nhóm · dự phòng Oracle Cloud Always Free | 0đ |
| Tên miền và HTTPS | `sflow.io.vn` qua Cloudflare | 0đ |
| Mã nguồn, CI/CD, kho ảnh | GitHub, GitHub Actions, GHCR | 0đ |
| Gửi thư | Gmail SMTP (khoảng 500 thư/ngày), dự phòng Brevo | 0đ |
| Thanh toán | VNPay sandbox | 0đ |
| Trợ lý ảo | Google Gemini — gói miễn phí | 0đ |
| Sao lưu | Backblaze B2 (10 GB) hoặc Google Drive | 0đ |
| Giám sát | UptimeRobot | 0đ |
| **Tổng** | | **0đ/tháng** |

## Cấu trúc thư mục

```
docs/
├── 01-requirements.md … 07-api-specification.md   bảy tài liệu chính
├── diagram-erd-class.md · diagram-use-case.md      hai tài liệu sơ đồ
├── 11-project-structure.md · rag-decisions.md      cấu trúc dự án và quyết định RAG — bản nháp
├── 12-infra-architecture.md                       hạ tầng chạy thật — bản nháp
├── motion-language.md                             ngôn ngữ chuyển động của giao diện — bản nháp
├── frontend-technologies.md                       danh mục công nghệ frontend — bản nháp
├── rag-service-contract.md · rag-service-technologies.md   hợp đồng tích hợp và danh mục công nghệ của trợ lý — bản nháp
└── diagrams/          ảnh SVG và PNG của mọi sơ đồ, dùng để chèn vào báo cáo in
sflow-frontend/       giao diện React — hướng dẫn chạy ở README riêng
sflow-rag/            rag-service: kho tri thức và trợ lý hỏi đáp — hướng dẫn chạy ở README riêng
```

Mã backend và manifest hạ tầng nằm ở repo riêng `multi-tenant-sflow-backend-infra` (`11` §2).

## Quy ước mã

Mọi mã được cấp tuần tự và **không tái sử dụng**; mã đã loại để lại khoảng trống trong dãy số.

| Mã | Ý nghĩa | Nơi định nghĩa |
|---|---|---|
| `FR-xx` · `BR-xx` · `NFR-xx` | Yêu cầu chức năng · quy tắc nghiệp vụ · yêu cầu phi chức năng | `01` §5, §6, §7 |
| `UC-Xnn` | Use case, `X` là phân hệ A → I | `01` §10.1 |
| `RAD-xx` | Quyết định kiến trúc RAG | `rag-decisions.md` §4 |
| `HU-xx` | Hiệu ứng chuyển động của giao diện | `motion-language.md` §3 |
| `CH-xx` | Quyết định thiết kế | `01` §11 |
| `SCR-xx` · `SCR-xx-Mn` | Màn hình · popup | `02` §13 |
| `MSG-xx` · `MAIL-xx` · `NOTI-xx` | Thông báo · mẫu thư · thông báo trong ứng dụng | `02` §15, §16 |
| `ADR-xx` · `TD-xx` · `RR-xx` | Quyết định kiến trúc · yếu tố kỹ thuật dẫn dắt lựa chọn công nghệ · rủi ro | `03` |
| `MOD-xx` | Module mã nguồn | `05` §2 |
| `EP-xx-yy` | Điểm cuối API, `xx` là số module | `07` §2 |

Trong tài liệu, dẫn chiếu được viết theo dạng `` `02` §5.3 ``, nghĩa là tài liệu số 02, mục 5.3.
