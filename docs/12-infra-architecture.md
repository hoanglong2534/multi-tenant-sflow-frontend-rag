# TÀI LIỆU KIẾN TRÚC VÀ ĐẶC TẢ TRIỂN KHAI HẠ TẦNG

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Kiến trúc và Đặc tả Triển khai Hạ tầng — INF-MTA-01 |
| **Phiên bản** | v2.1 |
| **Ngày cập nhật** | 03/11/2026 |
| **Trạng thái** | Draft — Phase 1 (Hạ tầng) đã chạy và xác minh trên cụm K3s |

> **Nguồn số liệu.** Namespace, tên service và số liệu RAM lấy trực tiếp từ `kubectl top` và `kubectl get` trên máy thực (13/10/2026).
>
> **Quan hệ với bộ tài liệu.** Tài liệu này là nguồn chân lý về **hạ tầng chạy thật**. Module nào chạy ở service nào và các service nói chuyện với nhau thế nào chốt ở `05` §9; đường dẫn API và luật định tuyến Traefik sinh ở `07` §1.14; lựa chọn công nghệ ở `03`; kiến trúc logic ở `04`.

---

## MỤC LỤC

1. [Phân công vai trò](#1-phân-công-vai-trò)
2. [Nguyên lý kiến trúc hạ tầng cốt lõi](#2-nguyên-lý-kiến-trúc-hạ-tầng-cốt-lõi)
3. [Trạng thái triển khai thực tế](#3-trạng-thái-triển-khai-thực-tế)
4. [Bảng định lượng tài nguyên thực tế](#4-bảng-định-lượng-tài-nguyên-thực-tế)
5. [Sơ đồ kiến trúc tổng thể](#5-sơ-đồ-kiến-trúc-tổng-thể)
6. [Thiết kế chi tiết các khối hạ tầng](#6-thiết-kế-chi-tiết-các-khối-hạ-tầng)
7. [Kiến trúc Backend Microservices (Phase 2)](#7-kiến-trúc-backend-microservices-phase-2)
8. [Cấu trúc thư mục hạ tầng (GitOps Layout)](#8-cấu-trúc-thư-mục-hạ-tầng-gitops-layout)
9. [Lộ trình triển khai](#9-lộ-trình-triển-khai)

---

# 1. PHÂN CÔNG VAI TRÒ

### 1.1. Phân công (Nhóm 2 người)

| Thành viên | Trách nhiệm |
|---|---|
| **Thành viên 1** (Chủ trì Hạ tầng & Backend) | Thiết lập và vận hành toàn bộ cụm K3s, Cloudflare Tunnel, CloudNativePG HA, Redis, Redpanda. Xây dựng 8 microservice Spring Boot 4 (Java 21). |
| **Thành viên 2** (Chủ trì Giao diện & RAG AI) | Xây dựng giao diện React SPA. Phát triển pipeline RAG: xử lý tài liệu, tính toán embedding vector → `pgvector`, gọi mô hình Google Gemini. |

### 1.2. Tổ chức mã nguồn: Dual-repo

| Repository | Nội dung |
|---|---|
| `SaaS-Multi-tenant-SFLOW` | Tài liệu thiết kế hệ thống (`docs/`) — nguồn sự thật chung cho cả 2 thành viên — và giao diện React (`sflow-frontend/`) |
| `multi-tenant-sflow-backend-infra` | Toàn bộ mã nguồn backend và manifest hạ tầng K8s |

Thư mục `docs/` ở repo backend là **bản chép** từ repo tài liệu. Sửa tài liệu ở repo tài liệu trước, rồi chép sang — không sửa hai nơi.

---

# 2. NGUYÊN LÝ KIẾN TRÚC HẠ TẦNG CỐT LÕI

### 2.1. K3s — Kubernetes nhẹ trên máy cá nhân

Thay vì Docker Compose, hệ thống dùng **K3s (Lightweight Kubernetes)** chạy cục bộ trên Linux, giúp mô phỏng chính xác môi trường Production: cân bằng tải Service, self-healing Pod, giám sát tài nguyên.

**Giải pháp chống chập mạng:** Tạo dummy interface `sflow` (`10.200.0.1/24`) cố định, khai báo trong `/etc/rancher/k3s/config.yaml`:
```yaml
node-ip: "10.200.0.1"
flannel-iface: "sflow"
```
→ Cụm K3s không bị mất kết nối khi Wi-Fi thay đổi hoặc máy sleep/wake.

### 2.2. Cloudflare Tunnel — Không cần Port Forwarding hay IP tĩnh

- Một Pod `cloudflared` duy nhất (namespace `default`) duy trì kết nối outbound tới Cloudflare Edge.
- Domain `sflow.io.vn` được Cloudflare định tuyến vào cụm qua tunnel này.
- Cung cấp SSL/TLS tự động và cho phép Webhook (VNPay IPN) gọi ngược về máy dev.
- **Token của tunnel là bí mật** (`NFR-15`): để trong Secret tạo bằng `kubectl create secret`, không ghi vào manifest đưa lên Git. Token đã lộ thì thu hồi trên trang quản trị Cloudflare và cấp lại.

### 2.3. Multi-tenancy: Shared Cluster — Database-per-Tenant

- **Không tạo Pod riêng cho từng tenant** (tránh bùng nổ tài nguyên).
- 1 cụm Backend chung (8 microservices), 1 cụm Database chung (CloudNativePG HA).
- **Mỗi tenant một cơ sở dữ liệu riêng** `tenant_<mã>` trong cùng cụm PostgreSQL, cộng một **Master DB** cho nền tảng (`ADR-01`). Không bảng nào trong Tenant DB có cột `tenant_id` — ranh giới cô lập là chính cơ sở dữ liệu.
- Mỗi yêu cầu: `TenantFilter` (thư viện `libs/common`, chạy trong bảy service Java) lấy `tenant` từ JWT claim, nạp vào `TenantContext`, bộ định tuyến nguồn dữ liệu chọn **bể kết nối của đúng tenant đó**; khối `finally` luôn xoá ngữ cảnh (`04` §4.6). `rag-service` viết bằng Python làm việc tương đương: đọc `tenant` từ JWT, cấp kết nối của đúng tenant cho từng yêu cầu, trả lại trong `finally` (`11` §4.8).
- Mọi service phục vụ tenant cùng mở kết nối tới **cùng một Tenant DB** của tenant đang phục vụ — service không có cơ sở dữ liệu riêng. Ai được ghi bảng nào chốt ở `05` §9.2.

### 2.4. CloudNativePG — HA Database bằng Operator

- K8s không thể quản lý stateful DB với `replicas: 2` thông thường (nguy cơ data corruption).
- **CloudNativePG Operator** thiết lập: 1 Pod Primary (Đọc/Ghi) + 1 Pod Replica (Chỉ đọc/Dự phòng) với Streaming Replication.
- Failover tự động trong vài giây khi Primary gặp sự cố.
- Tích hợp sẵn extension **`pgvector`** phục vụ RAG AI — không cần triển khai thêm Qdrant/Milvus.

### 2.5. Redpanda — Kafka API tương thích, không cần JVM

- Dùng **Redpanda** (C++ binary, không phải Java) thay cho Apache Kafka — tiết kiệm ~400 MB RAM.
- Tương thích 100% Kafka API: mọi Kafka consumer/producer của Spring Boot hoạt động bình thường.
- Dùng cho: **tác động xảy ra sau** giữa các service — gửi thư, phát thông báo trong ứng dụng (`05` §9.4). Nhật ký hoạt động **không** đi qua Redpanda mà ghi thẳng trong cùng giao dịch (`05` §9.2 luật 4).

---

# 3. TRẠNG THÁI TRIỂN KHAI THỰC TẾ

### ✅ Phase 1: Hạ tầng — HOÀN THÀNH (tính đến 13/10/2026)

| Thành phần | Trạng thái | Xác minh |
|---|:---:|---|
| K3s cluster + Node IP cố định `10.200.0.1` | ✅ Running | `kubectl get node` |
| Traefik Ingress Controller | ✅ Running | `kube-system` namespace |
| Cloudflare Tunnel → `sflow.io.vn` | ✅ Running | Truy cập từ Internet thành công |
| CloudNativePG Operator | ✅ Running | `cnpg-system` namespace |
| PostgreSQL 18 HA (Primary + Replica) + pgvector v0.8.6 | ✅ Running | Replication lag: 0s |
| Redis 7 | ✅ Running | `sflow-shared-infra` namespace |
| Redpanda (Kafka API) | ✅ Running | `sflow-shared-infra` namespace, leader bootstrap |
| Metrics Server | ✅ Running | `kubectl top pods -A` hoạt động |

### 🚧 Phase 2: Backend Microservices — ĐANG TRIỂN KHAI

| Thành phần | Trạng thái |
|---|---|
| Monorepo layout (`libs/common`, `services/`) | ✅ Khởi tạo xong |
| `libs/common` (ApiResponse, GlobalExceptionHandler) | ✅ Viết xong — còn 4 điểm phải bổ sung cho khớp `07` (§7.4) |
| `services/auth-service` | 🚧 Đang code |
| `services/org-service` | 🔲 Chưa bắt đầu |
| `services/form-service` | 🔲 Chưa bắt đầu |
| `services/workflow-service` | 🔲 Chưa bắt đầu |
| `services/ticket-service` | 🔲 Chưa bắt đầu |
| `rag-service` — viết bằng Python, mã ở `sflow-rag/` của repo tài liệu (`03` ADR-25) | 🔲 Chưa bắt đầu — khung Java `services/rag-service` hiện có sẽ bỏ |
| `services/platform-service` | 🔲 Chưa tạo |
| `services/notification-service` | 🔲 Chưa tạo |
| `sflow-web` — ảnh phục vụ giao diện React | 🔲 Chưa tạo |
| Monitoring Stack (Prometheus, Loki, Grafana) | 🔲 Kế hoạch Phase 3 |

---

# 4. BẢNG ĐỊNH LƯỢNG TÀI NGUYÊN THỰC TẾ

**Máy chủ dev:** Laptop 16 GB RAM, CPU 8 nhân.

**Số liệu thực đo** (lấy từ `kubectl top pods -A` ngày 13/10/2026):

| Namespace | Pod / Dịch vụ | RAM Thực đo | RAM Limit | Ghi chú |
|---|---|:---:|:---:|---|
| `kube-system` | Traefik Ingress | ~25 MiB | 150 MiB | Điểm vào traffic |
| `kube-system` | CoreDNS | ~21 MiB | 100 MiB | DNS nội bộ cluster |
| `kube-system` | Metrics Server | ~34 MiB | 100 MiB | Cung cấp `kubectl top` |
| `kube-system` | local-path-provisioner | ~11 MiB | 50 MiB | StorageClass PVC |
| `kube-system` | svclb-traefik | ~0 MiB | 20 MiB | DaemonSet LB |
| `cnpg-system` | cnpg-controller-manager | ~34 MiB | 150 MiB | Operator điều phối CloudNativePG |
| `default` | cloudflared | ~20 MiB | 100 MiB | Duy trì Cloudflare Tunnel |
| `sflow-postgres-namespace` | cluster-postgres-1 (Primary) | ~77 MiB | 900 MiB | PostgreSQL 18 + pgvector — Đọc/Ghi |
| `sflow-postgres-namespace` | cluster-postgres-2 (Replica) | ~78 MiB | 900 MiB | PostgreSQL 18 + pgvector — Standby |
| `sflow-shared-infra` | redis | ~3 MiB | 200 MiB | Cache + Rate Limit |
| `sflow-shared-infra` | redpanda | ~129 MiB | 600 MiB | Kafka API message broker |
| **TỔNG CỘNG** | **Toàn bộ cụm K3s** | **~432 MiB** | — | **Chỉ 2.7% RAM máy 16GB!** |

> **Kế hoạch tài nguyên cho Phase 2:** Mỗi microservice Spring Boot được giới hạn `limits: memory: 250Mi`. 7 service Java đồng thời ≈ 1,75 GB, cộng `rag-service` (Python — yêu cầu 256 MiB, giới hạn 512 MiB theo số đo khi đóng gói: rảnh ~98 MiB, đỉnh ~382 MiB khi 6 tệp 19 MB tải lên cùng lúc; manifest nháp ở `sflow-rag/deploy/k8s/`) và `sflow-web` ~50 MiB. Tổng cụm sau Phase 2 ≈ 2,5 GB RAM — an toàn trên máy 16 GB.

---

# 5. SƠ ĐỒ KIẾN TRÚC TỔNG THỂ

```mermaid
flowchart TB
    Client(["Người dùng / Webhook VNPay"])
    Client -->|"HTTPS: sflow.io.vn"| CF["Cloudflare Edge\n(SSL Termination + DDoS Protection)"]

    subgraph Host["MÁY DEV (Ubuntu Linux) — K3s Single-Node Cluster"]
        direction TB

        subgraph NS_Default["Namespace: default"]
            CFTunnel["Pod: cloudflared\n(Outbound Tunnel)"]
        end

        CF --->|"Encrypted Tunnel"| CFTunnel
        CFTunnel -->|"HTTP → 10.200.0.1:80"| Ingress

        subgraph NS_KubeSystem["Namespace: kube-system"]
            Ingress["Traefik Ingress Controller\n(LoadBalancer: 10.200.0.1)"]
        end

        subgraph NS_Services["Namespace: sflow-app  ── Phase 2, chưa deploy"]
            direction LR
            Web["sflow-web :80\n(giao diện React)"]
            AuthSvc["auth-service :8081"]
            OrgSvc["org-service :8082"]
            FormSvc["form-service :8083"]
            WorkflowSvc["workflow-service :8084"]
            TicketSvc["ticket-service :8085"]
            RagSvc["rag-service :8086"]
            PlatformSvc["platform-service :8087"]
            NotifySvc["notification-service :8088"]
        end

        Ingress -->|"/ (mọi đường không phải /api)"| Web
        Ingress -->|"/api/** — theo tiền tố\n(bảng luật ở 07 §1.14)"| NS_Services

        subgraph NS_Infra["Namespace: sflow-shared-infra"]
            Redis[("redis\n:6379\n~3 MiB")]
            Redpanda[("redpanda\nKafka API :9092\n~129 MiB")]
        end

        subgraph NS_DB["Namespace: sflow-postgres-namespace"]
            direction TB
            SvcRW["cluster-postgres-rw :5432"]
            SvcRO["cluster-postgres-ro :5432"]
            PG1[("cluster-postgres-1 — Primary\nMaster DB + tenant_acme, tenant_… \n(mỗi tenant một CSDL) + pgvector")]
            PG2[("cluster-postgres-2\nReplica")]
            PG1 ==Streaming Replication, lag 0s==> PG2
            SvcRW --> PG1
            SvcRO --> PG2
        end

        NS_Services -->|"Đọc/Ghi — bể kết nối theo tenant"| SvcRW
        NS_Services -->|"đệm"| Redis
        NS_Services -->|"sự kiện"| Redpanda
        Redpanda --> NotifySvc
    end
```

---

# 6. THIẾT KẾ CHI TIẾT CÁC KHỐI HẠ TẦNG

### 6.1. Mạng & Định tuyến (Cloudflare Tunnel + Traefik)

**Vấn đề:** Máy dev không có IP tĩnh, ISP dùng CGNAT.

**Giải pháp:**
- Pod `cloudflared` trong `default` namespace duy trì kết nối outbound tới Cloudflare Edge.
- Cloudflare nhận traffic → chuyển qua tunnel về `10.200.0.1:80` (Traefik trên dummy interface `sflow`).

**Ingress hiện tại (test):**
```yaml
host: sflow.io.vn → nginx-deployment-service:80
```

**Ingress Phase 2 (sẽ thêm vào `infra/app/ingressroute.yaml`):**

Giao diện và API **dùng chung một tên miền** `sflow.io.vn`, nên trình duyệt không phải gọi khác nguồn và **không cần cấu hình CORS**.

| Đường dẫn | Service | Ghi chú |
|---|---|---|
| `/api/**`, `/actuator/health` | 8 service backend | **Theo tiền tố đường dẫn của `07`** — bảng tiền tố và luật Traefik đầy đủ **sinh tự động ở `07` §1.14**; chép nguyên văn vào manifest, không viết tay |
| `/` *(mọi đường còn lại)* | `sflow-web:80` | Tệp tĩnh của giao diện React; đường không khớp tệp nào trả `index.html` để định tuyến phía trình duyệt chạy |

Ba điều phải giữ khi viết manifest:

- **Không gắn `/v1` và không đặt tiền tố theo tên service.** Đường dẫn chia theo **bốn nhóm bảo mật** — `/api/admin/**` nền tảng, `/api/t/**` tenant, `/api/t/{code}/auth/*` trước đăng nhập, `/api/payment/**` thanh toán công khai (`07` §1.1) — và giao diện đã gọi đúng các đường này.
- **Luật dùng `PathRegexp`, không dùng `PathPrefix`**: `PathPrefix` khớp theo chuỗi, nên `/api/t/me` sẽ bắt nhầm `/api/t/messages`.
- **Đường `/internal/**` không có luật nào** — đó là đường gọi giữa các service trong cụm (`05` §9.2).

---

### 6.2. Cụm Database HA (CloudNativePG + pgvector)

**Manifest:** `infra/database/cluster-postgres.yaml`

| Thuộc tính | Giá trị |
|---|---|
| Operator | CloudNativePG (namespace `cnpg-system`) |
| Image | `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` |
| Instances | 2 (1 Primary + 1 Replica) |
| Storage | `10Gi` (local-path StorageClass) |
| Database / Owner | Manifest đang khởi tạo `sflow` / `sflow_system_admin`. Tài liệu `06`, `11` gọi Master DB là `sflow_master` — **chốt một tên trước khi viết migration đầu tiên** |
| RAM Request / Limit | 500 MiB / 900 MiB |
| CPU Request / Limit | 200m / 600m |
| Extension | `pgvector` — cụm ghi nhận v0.8.6 lúc dựng; ảnh cùng thẻ tải về ngày 21/10/2026 có v0.8.7 (thẻ ảnh được dựng lại định kỳ). Dùng chỉ mục **HNSW**, không dùng ivfflat (`06` §6) · `unaccent` (có sẵn trong ảnh) cho tìm theo từ khoá. **Cả hai phải cài vào `template1`** — xem bước khởi tạo tenant dưới |
| Replication Lag | 0 giây (streaming replication) |

**Services K8s:**

| Service | DNS | Mục đích |
|---|---|---|
| `cluster-postgres-rw` | `cluster-postgres-rw.sflow-postgres-namespace:5432` | Đọc/Ghi chính |
| `cluster-postgres-ro` | `cluster-postgres-ro.sflow-postgres-namespace:5432` | Chỉ đọc (báo cáo nặng) |
| `cluster-postgres-r` | `cluster-postgres-r.sflow-postgres-namespace:5432` | Round-robin bất kỳ replica |

**Cơ chế Multi-tenant — mỗi tenant một cơ sở dữ liệu:**

- **Khởi tạo tenant** (`FR-02`, do `platform-service` làm):
  0. **Một lần khi dựng cụm:** cài `vector` và `unaccent` vào `template1` qua `bootstrap.initdb.postInitTemplateSQL` của manifest (`CREATE EXTENSION vector; CREATE EXTENSION unaccent;`). `vector` **không** thuộc loại *trusted* — tài khoản của tenant không phải siêu người dùng nên không tự cài được, migration nhánh tenant sẽ lỗi *permission denied*. Cài ở `template1` thì mọi cơ sở dữ liệu tạo sau đều có sẵn. Đã thử trên đúng ảnh của cụm (`06` §11.3).
  1. Kết nối bằng một vai trò quản trị có quyền `CREATEDB` và `CREATEROLE` — vai trò ứng dụng mặc định CloudNativePG tạo ra **không có** hai quyền này.
  2. `CREATE ROLE tenant_<mã>_app LOGIN PASSWORD '…'` — mỗi tenant một tài khoản, chỉ có quyền trên đúng cơ sở dữ liệu của mình.
  3. `CREATE DATABASE tenant_<mã> OWNER tenant_<mã>_app`, rồi **`REVOKE CONNECT ON DATABASE tenant_<mã> FROM PUBLIC`** — PostgreSQL mặc định cho mọi vai trò kết nối vào mọi cơ sở dữ liệu; thiếu lệnh này thì tài khoản của tenant A mở được cơ sở dữ liệu của tenant B.
  4. Chạy Flyway nhánh `db/migration/tenant/` lên cơ sở dữ liệu mới, ghi thông số kết nối (mật khẩu đã mã hoá) vào bảng `tenants` của Master DB.
- **Nâng cấp cấu trúc** (`FR-08`): `platform-service` chạy Flyway nhánh tenant cho từng tenant đã chọn. **Service khác không chạy migration**, chỉ kiểm cấu trúc lúc khởi động (`05` §9.1).
- **Mỗi yêu cầu:** service đọc thông số kết nối của tenant từ Master DB (đệm trên Redis), lấy bể kết nối của tenant đó — tạo lười ở lần đầu, đóng sau 30 phút nhàn rỗi.
- **Sao lưu, phục hồi** (`FR-09`): `pg_dump` / `pg_restore` theo từng cơ sở dữ liệu tenant.

**Bể kết nối — phải chốt trước khi chạy nhiều tenant.** Mỗi service giữ **một bể cho mỗi tenant**. Với 8 service, giới hạn cũ *"3 kết nối mỗi tenant"* (`NFR-05`, `RB-06`) thành tối đa 8 × 3 = 24 kết nối cho mỗi tenant, nên 5 tenant hoạt động cùng lúc đã chạm `max_connections` mặc định 100 của PostgreSQL. Đề xuất:

| Cách | Làm gì |
|---|---|
| Giảm bể | Mỗi service tối đa **1–2 kết nối cho mỗi tenant**; service ít tải (`notification-service`, `form-service`) để 1 |
| Nâng trần | Đặt `postgresql.parameters.max_connections` trong manifest CloudNativePG lên khoảng 300 — mỗi kết nối tốn vài MiB, nên phải cân với giới hạn 900 MiB của Pod |
| Gom kết nối | Bật `Pooler` (PgBouncer) có sẵn của CloudNativePG, chế độ `transaction` — nhiều bể phía ứng dụng dùng chung ít kết nối thật |

Con số chốt ghi lại vào `01` `NFR-05`, `RB-06`.

---

### 6.3. Redis 7 — Cache & Rate Limiting

**Manifest:** `infra/redis/`

| Thuộc tính | Giá trị |
|---|---|
| Image | `redis:7-alpine` |
| Service | `redis-service.sflow-shared-infra:6379` |
| RAM Thực đo | ~3 MiB |

**Chức năng:**
- Cache tập 38 quyền động của user (TTL: 30-60s, evict ngay khi phân quyền thay đổi — `ADR-19`). Đệm dùng chung cho cả bảy service Java: `org-service` xoá khoá là mọi service thấy ngay. `rag-service` không dùng khoá này — nó đệm hồ sơ quyền lấy từ `org-service` trong 30 giây (`05` §9.5).
- Bộ đếm Rate Limiting theo IP và nhóm điểm cuối — chặn Brute Force đăng nhập (`07` §1.8).
- Cache thông số kết nối và trạng thái vòng đời tenant (`ACTIVE`, `READ_ONLY`, `SUSPENDED`…), cache hạn mức gói — `platform-service` xoá khoá khi trạng thái hay gói thay đổi (`05` §9.3).

---

### 6.4. Redpanda — Message Broker (Kafka API)

**Manifest:** `infra/redpanda/`

| Thuộc tính | Giá trị |
|---|---|
| Image | `docker.redpanda.com/redpandadata/redpanda:v24.3.4` |
| Service | `redpanda-service.sflow-shared-infra:9092` |
| RAM Thực đo | ~129 MiB |
| Mode | Single-node, Leader bootstrap |

**Lý do chọn Redpanda thay Apache Kafka:**
- Viết bằng C++ → không cần JVM → tiết kiệm ~400 MiB RAM so với Kafka + Zookeeper.
- Tương thích 100% Kafka API — Spring Kafka hoạt động mà không cần thay đổi code.

**Gotcha quan trọng khi cấu hình Deployment:**
> Phải dùng `args:` thay vì `command:` trong K8s Deployment manifest. Dùng `command:` sẽ override `/entrypoint.sh` của Docker image và chạy thẳng binary C++, dẫn đến lỗi `unrecognised option '--kafka-addr'`.

**Topics:** danh sách chốt ở `05` §9.4 — thêm topic thì ghi vào đó trước.

| Topic | Producer | Consumer |
|---|---|---|
| `notification.requested` | auth-service, org-service, ticket-service, platform-service | notification-service |

---

# 7. KIẾN TRÚC BACKEND MICROSERVICES (PHASE 2)

### 7.1. Cấu trúc Monorepo Backend

```text
multi-tenant-sflow-backend-infra/
├── libs/
│   ├── common/                    # Thư viện dùng chung cho bảy service Java — MOD-02 + định tuyến của MOD-01
│   │   └── src/main/java/com/doan/sflow/
│   │       ├── response/
│   │       │   ├── ApiResponse.java          # Envelope { success, data, meta, error }
│   │       │   ├── PageMeta.java             # Phân trang chuẩn
│   │       │   ├── ApiError.java             # Chuẩn lỗi MSG-*
│   │       │   └── FieldErrorDetail.java     # Chi tiết lỗi validation từng trường
│   │       └── exception/
│   │           ├── BusinessException.java    # RuntimeException gốc của hệ thống
│   │           └── GlobalExceptionHandler.java  # @RestControllerAdvice tập trung
│   └── workflow-assignment/       # Bộ phân công của MOD-07, ticket-service nhúng (05 §9.3)
└── services/
    ├── auth-service/              # Port 8081 — MOD-04 Auth
    ├── org-service/               # Port 8082 — MOD-05 Organization + tra cứu nhật ký tenant
    ├── form-service/              # Port 8083 — MOD-06 FormTemplate
    ├── workflow-service/          # Port 8084 — MOD-07 Workflow
    ├── ticket-service/            # Port 8085 — MOD-08 Ticket + MOD-10 Report phạm vi tenant
    ├── (rag-service)              # Port 8086 — MOD-11 Assistant — Python, mã ở sflow-rag/ của repo tài liệu (11 §4.8)
    ├── platform-service/          # Port 8087 — MOD-03 Platform + cấp phát, nâng cấp tenant (MOD-01)
    └── notification-service/      # Port 8088 — MOD-09 Notification
```

Bảng đầy đủ module → service, bảng sở hữu và FR: `05` §9.1 và §7.1. Danh sách đường dẫn từng service phục vụ: `07` §1.14.

### 7.2. Thông số kỹ thuật chung

| Thuộc tính | Giá trị |
|---|---|
| Java | **21 LTS** (Eclipse Temurin) |
| Framework | Spring Boot **4.1.1** |
| Build | Maven |
| JVM Tuning (khi deploy K8s) | `-XX:MaxRAMPercentage=65.0 -XX:+UseG1GC` |
| RAM Limit per Pod (K8s) | `250 MiB` |
| Lib dùng chung | `com.doan:common:0.0.1-SNAPSHOT` |
| Gói gốc | `com.doan.sflow` |
| `rag-service` | Python **3.13** · FastAPI · phụ thuộc khoá trong `uv.lock` · ảnh `python:3.13-slim` · cổng 8086 (`03` §3.2.1) |

### 7.3. Port Dev Local

| Service | Port Local |
|---|---|
| auth-service | `8081` |
| org-service | `8082` |
| form-service | `8083` |
| workflow-service | `8084` |
| ticket-service | `8085` |
| rag-service | `8086` |
| platform-service | `8087` |
| notification-service | `8088` |

*(Khi chạy local, mỗi service dùng port riêng để tránh xung đột. Khi lên K3s Pod độc lập, Traefik định tuyến theo tiền tố đường dẫn — `07` §1.14.)*

**Giao diện gọi backend khi phát triển:** máy chủ phát triển của Vite chuyển mọi yêu cầu `/api` tới **một** địa chỉ đặt ở biến `VITE_DEV_PROXY_TARGET` — trỏ vào Traefik của cụm (`http://10.200.0.1` trên máy chạy cụm, hoặc `https://sflow.io.vn`). Traefik chia tiếp theo tiền tố, nên giao diện không cần biết cổng của từng service.

### 7.4. Hợp đồng `libs/common` ↔ `07`

`libs/common` là hiện thực khung phản hồi `07` §1.3 của bảy service Java — sửa ở đây là cả bảy cùng đúng. `rag-service` hiện thực cùng khuôn bằng Python (`sflow_rag/common/`) và nối với các service Java qua `rag-service-contract.md`.

**Đã khớp `07`:** bốn khoá `success`, `data`, `meta`, `error` luôn có mặt · `error.code` là mã `MSG-*` · `error.fields[].key` + `message` · `error.reference` 8 ký tự chỉ ở lỗi 500, ghi kèm vào nhật ký · `@Valid` thất bại → 400 `MSG-58` · `BusinessException` mặc định 422 · `PageMeta` đủ năm trường `page`, `size`, `totalElements`, `totalPages`, `sort`.

**Còn phải bổ sung:**

| # | Việc | Căn cứ |
|---|---|---|
| 1 | Thêm trường `error.action` (câu *việc cần làm*), bắt buộc ở 422 và 429; `BusinessException` nhận thêm tham số này | `04` §6.3, `NFR-27` |
| 2 | `error.fields` luôn là mảng (rỗng khi không có lỗi trường) — `@JsonInclude(NON_NULL)` của `ApiError` đang lược mất trường này | `07` §1.3 |
| 3 | Lỗi 500: thao tác đọc trả `MSG-50`, thao tác ghi trả `MSG-59` — hiện luôn `MSG-59` | `07` §1.4 |
| 4 | Bắt 401, 403, 404, 409 (khoá lạc quan), 429 (kèm `Retry-After`) thay vì rơi vào nhánh 500 | `07` §1.4, §1.7, §1.8 |

---

# 8. CẤU TRÚC THƯ MỤC HẠ TẦNG (GITOPS LAYOUT)

```text
multi-tenant-sflow-backend-infra/
├── README.md
├── docs/                          # Bản chép tài liệu từ repo SaaS-Multi-tenant-SFLOW
├── infra/                         # K8s manifests — GitOps source of truth
│   ├── namespace/
│   │   ├── postgres-namespace.yaml   # sflow-postgres-namespace
│   │   ├── shared-infra.yaml         # sflow-shared-infra
│   │   └── build-namespace.sh
│   ├── cloudflare-tunnel.yaml     # Cloudflared Deployment — token lấy từ Secret tạo ngoài Git
│   ├── database/
│   │   ├── cluster-postgres.yaml  # CloudNativePG Cluster CRD (2 instances + pgvector)
│   │   └── build-db.sh
│   ├── redis/
│   │   ├── deployment-redis.yaml
│   │   ├── service-redis.yaml
│   │   └── build-redis.sh
│   ├── redpanda/
│   │   ├── deployment-redpanda.yaml
│   │   ├── service-redpanda.yaml
│   │   └── build-redpanda.sh
│   ├── app/                       # Phase 2: namespace sflow-app, Deployment 8 service + sflow-web, ingressroute.yaml
│   │                              #   rag-service chép từ sflow-rag/deploy/k8s/ của repo tài liệu (một bản sao, ổ local-path)
│   └── test/                      # Manifests kiểm thử nginx (sẽ xóa sau Phase 2)
│       ├── deployment.yaml
│       ├── service.yaml
│       ├── ingress-traefik.yaml
│       └── update.sh
├── libs/
│   ├── common/                    # Maven library — dùng chung cho bảy service Java
│   └── workflow-assignment/       # Bộ phân công của MOD-07
└── services/                      # 8 Business Microservices
    ├── auth-service/
    ├── org-service/
    ├── form-service/
    ├── workflow-service/
    ├── ticket-service/
    ├── (rag-service — mã ở sflow-rag/ của repo tài liệu)
    ├── platform-service/
    └── notification-service/
```

---

# 9. LỘ TRÌNH TRIỂN KHAI

```mermaid
gantt
    title SFLOW — Lộ trình triển khai
    dateFormat  YYYY-MM-DD
    section Phase 1 — Hạ tầng
    K3s + Network cố định (dummy interface)  :done, p1a, 2026-10-10, 1d
    Cloudflare Tunnel → sflow.io.vn          :done, p1b, 2026-10-10, 1d
    CloudNativePG HA + pgvector              :done, p1c, 2026-10-11, 1d
    Redis 7                                  :done, p1d, 2026-10-12, 1d
    Redpanda Kafka API                       :done, p1e, 2026-10-12, 1d
    section Phase 2 — Backend
    libs/common (ApiResponse, Exception)     :done, p2a, 2026-10-13, 1d
    auth-service (JWT, Tenant, Login)        :active, p2b, 2026-10-13, 5d
    platform-service (Tenant, gói, cấp phát) :p2h, after p2b, 5d
    notification-service (Thư, thông báo)    :p2i, after p2b, 3d
    org-service (Nhân sự, Phòng ban)         :p2c, after p2b, 4d
    form-service (Mẫu đơn động)             :p2d, after p2b, 4d
    workflow-service (Quy trình phê duyệt)   :p2e, after p2c, 4d
    ticket-service (Nộp đơn, Duyệt đơn)     :p2f, after p2e, 5d
    rag-service (Vector search, Gemini)      :p2g, after p2d, 4d
    section Phase 3 — Deploy & Quan sát
    Docker build + K8s Deployment            :p3a, after p2f, 3d
    Traefik IngressRoute path routing        :p3b, after p3a, 1d
    Monitoring Prometheus + Loki + Grafana   :p3c, after p3a, 3d
    Swagger UI contract public               :milestone, after p3b, 0d
```

### Trạng thái các Mốc

| Mốc | Mô tả | Trạng thái |
|---|---|:---:|
| **M1** | K3s cluster + Node IP cố định, không phụ thuộc Wi-Fi | ✅ Hoàn thành |
| **M2** | `sflow.io.vn` truy cập được từ Internet qua Cloudflare Tunnel | ✅ Hoàn thành |
| **M3** | PostgreSQL 18 HA + pgvector sẵn sàng (replication lag 0s) | ✅ Hoàn thành |
| **M4** | Redis + Redpanda sẵn sàng trong `sflow-shared-infra` | ✅ Hoàn thành |
| **M5** | `libs/common` hoàn thiện — ApiResponse & BusinessException | ✅ Hoàn thành — còn 4 điểm ở §7.4 |
| **M6** | `auth-service` chạy được, Swagger UI xuất bản | 🚧 Đang làm |
| **M7** | 7 service còn lại code xong đủ API contract | 🔲 Kế hoạch |
| **M8** | Build Docker, deploy 8 Pod + `sflow-web` lên K3s với resource limits | 🔲 Kế hoạch |
| **M9** | Monitoring Stack (Prometheus + Loki + Grafana) hoạt động | 🔲 Kế hoạch |

> **Việc đầu tiên của Phase 2 vẫn là thử nghiệm tạo cơ sở dữ liệu lúc chạy** (`03` §5.1): `platform-service` tạo hai cơ sở dữ liệu tenant qua các bước ở §6.2, chạy Flyway lên cả hai, rồi một service chuyển qua lại giữa hai bể kết nối. Thử nghiệm thất bại thì mô hình cô lập phải đổi — biết ở tuần đầu rẻ hơn nhiều so với biết ở cuối.

---

**Lịch sử phiên bản:** v2.0 — 13/10/2026 — Cập nhật theo trạng thái thực tế cụm K3s. · v2.1 — 15/10/2026 — Đồng bộ với bộ tài liệu: mỗi tenant một cơ sở dữ liệu, định tuyến theo `07` §1.14, thêm `platform-service`, `notification-service`, `sflow-web`; 21/10/2026 — phần mở rộng `vector`, `unaccent` phải cài vào `template1` của cụm; 28/10/2026 — `rag-service` viết bằng Python ở repo tài liệu: §2.3, §3, §4, §6.3, §7.1, §7.2, §7.4, §8. 03/11/2026 — §4 giới hạn RAM `rag-service` theo số đo khi đóng gói (256 / 512 MiB); §8 manifest nháp `sflow-rag/deploy/k8s/`.

*Hết tài liệu INF-MTA-01 v2.1.*
