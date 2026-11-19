# TÀI LIỆU KIẾN TRÚC VÀ ĐẶC TẢ TRIỂN KHAI HẠ TẦNG

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Kiến trúc và Đặc tả Triển khai Hạ tầng — INF-MTA-01 |
| **Phiên bản** | v3.2 |
| **Ngày** | 19/11/2026 |
| **Trạng thái** | Draft |

> **Nguồn số liệu.** Namespace, tên service, giới hạn tài nguyên lấy từ manifest trong `infra/` của repo backend (`multi-tenant-sflow-backend-infra`, commit `7d6b13f`, 18/11/2026, và `79e032c`, 19/11/2026) và cụm đang chạy `sflow.io.vn`. Số RAM thực đo ở §4 đo bằng `kubectl top` ngày 13/10/2026, chỉ gồm phần hạ tầng nền.
>
> **Quan hệ với bộ tài liệu.** Tài liệu này là nguồn chân lý về **hạ tầng chạy thật**. Module nào chạy ở service nào và các service nói chuyện với nhau thế nào chốt ở `05` §9; đường dẫn API và luật định tuyến Traefik sinh ở `07` §1.14; lựa chọn công nghệ ở `03`; kiến trúc logic ở `04`.

---

## MỤC LỤC

1. [Phân công vai trò](#1-phân-công-vai-trò)
2. [Nguyên lý kiến trúc hạ tầng cốt lõi](#2-nguyên-lý-kiến-trúc-hạ-tầng-cốt-lõi)
3. [Trạng thái triển khai thực tế](#3-trạng-thái-triển-khai-thực-tế)
4. [Bảng định lượng tài nguyên](#4-bảng-định-lượng-tài-nguyên)
5. [Sơ đồ kiến trúc tổng thể](#5-sơ-đồ-kiến-trúc-tổng-thể)
6. [Thiết kế chi tiết các khối hạ tầng](#6-thiết-kế-chi-tiết-các-khối-hạ-tầng)
7. [Kiến trúc backend](#7-kiến-trúc-backend)
8. [Cấu trúc thư mục hạ tầng](#8-cấu-trúc-thư-mục-hạ-tầng)
9. [Các mốc triển khai](#9-các-mốc-triển-khai)

---

# 1. PHÂN CÔNG VAI TRÒ

### 1.1. Phân công (Nhóm 2 người)

| Thành viên | Trách nhiệm |
|---|---|
| **Thành viên 1** (Chủ trì Hạ tầng & Backend) | Thiết lập và vận hành toàn bộ cụm K3s, Cloudflare Tunnel, CloudNativePG, Redis, Redpanda, giám sát nhật ký. Xây dựng năm service Spring Boot 4 (Java 21). |
| **Thành viên 2** (Chủ trì Giao diện & RAG AI) | Xây dựng giao diện React SPA. Phát triển `rag-service`: xử lý tài liệu, tính véc-tơ nhúng → `pgvector`, gọi mô hình Google Gemini. |

### 1.2. Tổ chức mã nguồn: hai repo

| Repository | Nội dung |
|---|---|
| `SaaS-Multi-tenant-SFLOW` | Tài liệu thiết kế hệ thống (`docs/`) — nguồn sự thật chung cho cả 2 thành viên —, giao diện React (`sflow-frontend/`) và `rag-service` viết bằng Python (`sflow-rag/`) |
| `multi-tenant-sflow-backend-infra` | Mã nguồn năm service Java, thư viện `libs/common` và manifest hạ tầng K8s |

Thư mục `docs/` ở repo backend là **bản chép** từ repo tài liệu. Sửa tài liệu ở repo tài liệu trước, rồi chép sang — không sửa hai nơi.

---

# 2. NGUYÊN LÝ KIẾN TRÚC HẠ TẦNG CỐT LÕI

### 2.1. K3s — Kubernetes nhẹ trên máy cá nhân

Thay vì Docker Compose, hệ thống dùng **K3s (Lightweight Kubernetes)** chạy cục bộ trên Linux, giúp mô phỏng chính xác môi trường Production: cân bằng tải Service, tự khởi động lại Pod, giám sát tài nguyên.

**Giải pháp chống chập mạng:** tạo giao diện mạng giả `sflow` (`10.200.0.1/24`) cố định, khai báo trong `/etc/rancher/k3s/config.yaml`:
```yaml
node-ip: "10.200.0.1"
flannel-iface: "sflow"
```
→ Cụm K3s không bị mất kết nối khi Wi-Fi thay đổi hoặc máy ngủ rồi thức.

### 2.2. Cloudflare Tunnel — Không cần mở cổng hay IP tĩnh

- Một Pod `cloudflared` duy nhất (namespace `default`) duy trì kết nối đi ra tới Cloudflare Edge.
- Tên miền `sflow.io.vn` được Cloudflare định tuyến vào cụm qua đường hầm này.
- Cung cấp SSL/TLS tự động và cho phép VNPay gọi ngược (IPN) về cụm.
- **Token của đường hầm là bí mật** (`NFR-15`): để trong Secret tạo bằng `kubectl create secret`, không ghi vào manifest đưa lên Git. Token đã lộ thì thu hồi trên trang quản trị Cloudflare và cấp lại (`infra/rotate-cloudflare-token.sh`).

### 2.3. Đa người thuê: mỗi tenant một cụm cơ sở dữ liệu

- **Master DB** `sflow` nằm ở cụm CloudNativePG nền tảng `cluster-postgres` (namespace `sflow-postgres-namespace`); chỉ giữ danh mục tenant, gói, hoá đơn, vòng đời tenant.
- **Mỗi tenant được cấp namespace `tenant-<mã>`** chứa một `Cluster` CloudNativePG tên `<mã>`: **2 bản** (chính + dự phòng), PVC riêng, Secret `tenant-db-credentials`, các Service `<mã>-rw`, `<mã>-ro`, `<mã>-r`.
- Cơ sở dữ liệu của tenant tên `tenant`, tài khoản ứng dụng `tenant_<mã>_app` là chủ. Tenant không dùng chung Pod PostgreSQL, PVC, cơ sở dữ liệu hay tài khoản với tenant khác — ranh giới cô lập là cả **tài nguyên tính toán và lưu trữ**, không chỉ là tài khoản (`03` ADR-01).
- **Trần tài nguyên của cụm tenant lấy từ gói dịch vụ**: CPU theo `service_packages.cpu_limit_millicores` (tối thiểu 250m), RAM theo `ram_limit_mb` (tối thiểu 256 MiB), dung lượng theo `storage_limit_gb` (khi chạy thử giới hạn tối đa 2 GiB mỗi bản để vừa ổ máy dev) — `01` NFR-05.
- `org-service` là service **duy nhất** được cấp RBAC tạo, xoá namespace, Secret và `Cluster` (`infra/apps/org-service-tenant-cluster-rbac.yaml`). Các service nghiệp vụ chỉ định tuyến kết nối theo `TenantContext`; không tạo cụm, không chạy migration tenant lúc khởi động.
- Mỗi yêu cầu lấy `tenant` từ claim của mã thông báo, nạp vào `TenantContext`; nguồn dữ liệu đọc địa chỉ và mật khẩu đã mã hoá của tenant từ Master DB rồi kết nối thẳng tới `<mã>-rw.tenant-<mã>.svc.cluster.local`. Ngữ cảnh luôn được xoá trong `finally`.
- Mô hình này tốn hai Pod PostgreSQL cho mỗi tenant: máy 8 nhân, 16 GB chạy thử được 3–4 tenant cùng lúc.

### 2.4. CloudNativePG — PostgreSQL có dự phòng bằng Operator

- K8s không quản lý được cơ sở dữ liệu có trạng thái bằng `replicas: 2` thông thường (nguy cơ hỏng dữ liệu).
- **CloudNativePG Operator** dựng mỗi cụm gồm 1 Pod chính (đọc/ghi) + 1 Pod dự phòng (chỉ đọc) với Streaming Replication; tự chuyển sang bản dự phòng trong vài giây khi bản chính hỏng.
- Cùng một operator quản cả cụm nền tảng lẫn cụm của từng tenant — tạo cụm tenant chỉ là gửi một tài nguyên `Cluster` mới.
- Ảnh có sẵn phần mở rộng **`pgvector`** cho kho véc-tơ của trợ lý — không cần triển khai thêm Qdrant hay Milvus.

### 2.5. Redpanda — dựng sẵn cho luồng sự kiện

- **Redpanda** (C++, không cần JVM) tương thích Kafka API, nhẹ hơn Apache Kafka khoảng 400 MB RAM.
- Hiện **chưa luồng nào dùng**: thư đi qua **bảng hàng đợi thư** trong Master DB — service ghi một dòng cùng giao dịch nghiệp vụ, tiến trình nền của `org-service` gửi và thử lại (`05` §9.4); thông báo trong ứng dụng do `ticket-service` ghi thẳng. Nhật ký hoạt động ghi trong cùng giao dịch (`05` §9.2 luật 4).

---

# 3. TRẠNG THÁI TRIỂN KHAI THỰC TẾ

*(Đối chiếu ngày 15/11/2026 với cụm `sflow.io.vn` và repo backend commit `d2936dc`.)*

### 3.1. Hạ tầng nền

| Thành phần | Trạng thái | Xác minh |
|---|---|---|
| K3s một nút + Node IP cố định `10.200.0.1` | Đang chạy | `kubectl get node` |
| Traefik (đi kèm K3s) | Đang chạy | namespace `kube-system` |
| Cloudflare Tunnel → `sflow.io.vn` | Đang chạy | Truy cập được từ Internet |
| CloudNativePG Operator | Đang chạy | namespace `cnpg-system` |
| Cụm PostgreSQL 18 nền tảng (chính + dự phòng) + pgvector | Đang chạy | Master DB `sflow`, độ trễ sao chép 0 giây |
| Redis 7 | Đang chạy | namespace `sflow-shared-infra` |
| Redpanda | Đang chạy, chưa dùng | namespace `sflow-shared-infra` |
| Metrics Server | Đang chạy | `kubectl top pods -A` |
| Promtail + Loki + Grafana | Đang chạy | namespace `sflow-observability`, xem qua `/admin/grafana` (§6.5) |

### 3.2. Ứng dụng

| Thành phần | Trạng thái |
|---|---|
| `libs/common` | Dùng chung cho năm service Java |
| `auth-service`, `org-service`, `form-service`, `workflow-service`, `ticket-service` | Đã triển khai trong namespace `sflow-app`. Các chỗ còn lệch tài liệu theo dõi ở `qa-backend-issues.md` |
| `rag-service` — Python, mã ở `sflow-rag/` của repo tài liệu (`03` ADR-25) | Đã triển khai; manifest ở `sflow-rag/deploy/k8s/`. Việc còn chờ phía backend ở `rag-backend-issues.md` |
| `sflow-frontend` — nginx phục vụ bản dựng React | Đã triển khai |
| Cụm PostgreSQL của từng tenant | `org-service` tạo lúc khởi tạo tenant (§6.2) |

---

# 4. BẢNG ĐỊNH LƯỢNG TÀI NGUYÊN

**Máy chủ dev:** Laptop 16 GB RAM, CPU 8 nhân.

**Hạ tầng nền — số liệu thực đo** (`kubectl top pods -A` ngày 13/10/2026):

| Namespace | Pod / Dịch vụ | RAM thực đo | RAM giới hạn | Ghi chú |
|---|---|:---:|:---:|---|
| `kube-system` | Traefik | ~25 MiB | 150 MiB | Điểm vào traffic |
| `kube-system` | CoreDNS | ~21 MiB | 100 MiB | DNS nội bộ cụm |
| `kube-system` | Metrics Server | ~34 MiB | 100 MiB | Cung cấp `kubectl top` |
| `kube-system` | local-path-provisioner | ~11 MiB | 50 MiB | StorageClass PVC |
| `kube-system` | svclb-traefik | ~0 MiB | 20 MiB | DaemonSet LB |
| `cnpg-system` | cnpg-controller-manager | ~34 MiB | 150 MiB | Operator CloudNativePG |
| `default` | cloudflared | ~20 MiB | 100 MiB | Duy trì Cloudflare Tunnel |
| `sflow-postgres-namespace` | cluster-postgres-1 (chính) | ~77 MiB | 900 MiB | Master DB — đọc/ghi |
| `sflow-postgres-namespace` | cluster-postgres-2 (dự phòng) | ~78 MiB | 900 MiB | Master DB — chờ |
| `sflow-shared-infra` | redis | ~3 MiB | 200 MiB | Đệm + giới hạn tần suất |
| `sflow-shared-infra` | redpanda | ~129 MiB | 600 MiB | Kafka API |
| **Tổng** | **Hạ tầng nền** | **~432 MiB** | — | **Khoảng 2,7% RAM máy 16 GB** |

**Ứng dụng và cụm tenant — giới hạn khai trong manifest:**

| Thành phần | Yêu cầu / Giới hạn | Ghi chú |
|---|---|---|
| Mỗi service Java (× 5) | CPU 100m / 500m · RAM 128 MiB / 512 MiB | `infra/apps/backend-deployments.yaml` |
| `rag-service` | RAM 256 MiB / 512 MiB | Số đo khi đóng gói: rảnh ~98 MiB, đỉnh ~382 MiB khi 6 tệp 19 MB tải lên cùng lúc |
| `sflow-frontend` | RAM 32 MiB / 128 MiB | nginx phục vụ tệp tĩnh |
| Loki · Grafana | RAM 256 / 768 MiB · 192 / 512 MiB | Loki giữ nhật ký 7 ngày |
| **Cụm của một tenant** (× 2 bản) | Theo gói: 250m, 256 MiB (Tiêu chuẩn) · 500m, 512 MiB (Chuyên nghiệp) · 1.000m, 1.024 MiB (Doanh nghiệp) | Yêu cầu = giới hạn; mỗi tenant tốn gấp đôi vì có bản dự phòng |

---

# 5. SƠ ĐỒ KIẾN TRÚC TỔNG THỂ

```mermaid
flowchart TB
    Client(["Người dùng / VNPay gọi ngược"])
    Client -->|"HTTPS: sflow.io.vn"| CF["Cloudflare Edge\n(kết thúc TLS + chống DDoS)"]

    subgraph Host["MÁY DEV (Ubuntu Linux) — cụm K3s một nút"]
        direction TB

        subgraph NS_Default["Namespace: default"]
            CFTunnel["Pod: cloudflared\n(đường hầm đi ra)"]
        end

        CF --->|"đường hầm mã hoá"| CFTunnel
        CFTunnel -->|"HTTP → 10.200.0.1:80"| Ingress

        subgraph NS_KubeSystem["Namespace: kube-system"]
            Ingress["Traefik\n(LoadBalancer: 10.200.0.1)"]
        end

        subgraph NS_Services["Namespace: sflow-app"]
            direction LR
            Web["sflow-frontend :80\n(giao diện React)"]
            AuthSvc["auth-service :8081"]
            OrgSvc["org-service :8082\n(+ phần nền tảng, cấp phát cụm tenant)"]
            FormSvc["form-service :8083"]
            WorkflowSvc["workflow-service :8084"]
            TicketSvc["ticket-service :8085\n(+ thông báo)"]
            RagSvc["rag-service :8086"]
        end

        subgraph NS_Obs["Namespace: sflow-observability"]
            Grafana["Grafana"]
            Loki[("Loki")]
            Promtail["Promtail"]
        end

        Ingress -->|"/ (mọi đường không phải /api)"| Web
        Ingress -->|"/api/** — theo tiền tố\n(bảng luật ở 07 §1.14)"| NS_Services
        Ingress -->|"/admin/grafana"| Grafana
        Promtail -->|"nhật ký mọi Pod"| Loki
        Grafana --> Loki

        subgraph NS_Infra["Namespace: sflow-shared-infra"]
            Redis[("redis :6379")]
            Redpanda[("redpanda :9092\ndựng sẵn, chưa dùng")]
        end

        subgraph NS_DB["Namespace: sflow-postgres-namespace"]
            PG1[("cluster-postgres-1 — chính\nMaster DB sflow")]
            PG2[("cluster-postgres-2 — dự phòng")]
            PG1 ==sao chép, trễ 0 giây==> PG2
        end

        subgraph NS_Tenant["Namespace: tenant-&lt;mã&gt; — mỗi tenant một namespace"]
            TPG1[("&lt;mã&gt;-1 — chính\nCSDL tenant + pgvector")]
            TPG2[("&lt;mã&gt;-2 — dự phòng")]
            TPG1 ==> TPG2
        end

        NS_Services -->|"Master DB"| PG1
        NS_Services -->|"bể kết nối theo tenant\n&lt;mã&gt;-rw"| TPG1
        OrgSvc -.->|"tạo, xoá Cluster\n(RBAC)"| NS_Tenant
        NS_Services -->|"đệm, giới hạn tần suất"| Redis
    end
```

---

# 6. THIẾT KẾ CHI TIẾT CÁC KHỐI HẠ TẦNG

### 6.1. Mạng và định tuyến (Cloudflare Tunnel + Traefik)

**Vấn đề:** máy dev không có IP tĩnh, nhà mạng dùng CGNAT.

**Giải pháp:** Pod `cloudflared` duy trì kết nối đi ra tới Cloudflare Edge; Cloudflare nhận traffic rồi chuyển qua đường hầm về `10.200.0.1:80` (Traefik trên giao diện mạng giả `sflow`).

Giao diện và API **dùng chung một tên miền** `sflow.io.vn`, nên trình duyệt không gọi khác nguồn và **không cần cấu hình CORS**:

| Đường dẫn | Đích | Ghi chú |
|---|---|---|
| `/api/**` | sáu service | **Theo tiền tố đường dẫn của `07`** — bảng tiền tố và luật Traefik **sinh tự động ở `07` §1.14** (`infra/apps/backend-ingress-route.yaml`) |
| `/admin/grafana` | Grafana | Giám sát nhật ký; mục *Giám sát log hệ thống* ở thanh bên quản trị nền tảng mở trang này ở thẻ mới. Tuyến đang chạy trên cụm nhưng manifest đã bỏ khỏi repo backend — xem §6.5 |
| `/` *(mọi đường còn lại)* | `sflow-frontend:80` | Tệp tĩnh của giao diện React; đường không khớp tệp nào trả `index.html` để định tuyến phía trình duyệt chạy |

Ba điều phải giữ khi viết manifest:

- **Không gắn `/v1` và không đặt tiền tố theo tên service.** Đường dẫn chia theo **bốn nhóm bảo mật** — `/api/admin/**` nền tảng, `/api/t/**` tenant, `/api/t/{code}/auth/*` trước đăng nhập, `/api/payment/**` thanh toán công khai (`07` §1.1) — và giao diện đã gọi đúng các đường này.
- **Luật dùng `PathRegexp`, không dùng `PathPrefix`** cho các đường dễ trùng: `PathPrefix` khớp theo chuỗi, nên `/api/t/me` sẽ bắt nhầm `/api/t/messages`.
- **Đường `/internal/**` không có luật nào** — đó là đường gọi giữa các service trong cụm (`05` §9.2).

---

### 6.2. Cơ sở dữ liệu (CloudNativePG + pgvector)

**Cụm nền tảng** — manifest `infra/database/cluster-postgres.yaml`:

| Thuộc tính | Giá trị |
|---|---|
| Operator | CloudNativePG (namespace `cnpg-system`) |
| Ảnh | `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` |
| Số bản | 2 (1 chính + 1 dự phòng) |
| Dung lượng | `10Gi` mỗi bản (StorageClass `local-path`) |
| Cơ sở dữ liệu / chủ | `sflow` / `sflow_system_admin` — Master DB |
| RAM yêu cầu / giới hạn | 500 MiB / 900 MiB |
| CPU yêu cầu / giới hạn | 200m / 600m |
| `max_connections` | 200 |
| Phần mở rộng | `pgvector` (cụm ghi nhận v0.8.6 lúc dựng; ảnh cùng thẻ tải ngày 21/10/2026 có v0.8.7), `unaccent` — cài vào `template1` qua `postInitTemplateSQL` |

**Service K8s của cụm nền tảng:**

| Service | DNS | Mục đích |
|---|---|---|
| `cluster-postgres-rw` | `cluster-postgres-rw.sflow-postgres-namespace:5432` | Đọc/ghi chính |
| `cluster-postgres-ro` | `cluster-postgres-ro.sflow-postgres-namespace:5432` | Chỉ đọc (báo cáo nặng) |
| `cluster-postgres-r` | `cluster-postgres-r.sflow-postgres-namespace:5432` | Luân phiên bất kỳ bản nào |

**Cụm của tenant — vòng đời:**

- **Khởi tạo** (`FR-02`, do `org-service` điều phối — `TenantClusterProvisioner`):
  1. Đọc trần CPU (millicore), RAM, dung lượng từ gói dịch vụ.
  2. Tạo namespace `tenant-<mã>`, Secret `tenant-db-credentials` (mật khẩu sinh ngẫu nhiên), Secret `tenant-db-superuser` (mật khẩu siêu người dùng `postgres`, sinh ngẫu nhiên) và `Cluster` tên `<mã>` gắn nhãn `sflow.io/tenant=<mã>`, hai bản, ảnh `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` như cụm nền tảng, cơ sở dữ liệu `tenant` do `tenant_<mã>_app` làm chủ, yêu cầu = giới hạn tài nguyên theo gói.
  3. **Tạo phần mở rộng `vector`, `unaccent`** trong cơ sở dữ liệu `tenant` bằng `postInitApplicationSQL` của `Cluster` — chạy bằng siêu người dùng ngay sau khi tạo. `vector` không phải phần mở rộng *trusted*, tài khoản của tenant không tự tạo được; thiếu bước này thì `rag-service` không áp được cấu trúc tri thức. Sau khi cụm sẵn sàng, `org-service` nối bằng `postgres` để kiểm `pg_available_extensions` có đủ hai phần mở rộng (ảnh thiếu thì khởi tạo báo lỗi, tenant không lên `ACTIVE`) và chạy lại `CREATE EXTENSION IF NOT EXISTS` — bước này cũng vá cụm tạo trước khi có `postInitApplicationSQL`.
  4. Chờ `status.readyInstances = 2`, ghi địa chỉ `<mã>-rw.tenant-<mã>.svc.cluster.local` và mật khẩu đã mã hoá AES-256-GCM vào `public.tenants` của Master DB.
  5. Chạy Flyway nhánh tenant trên cơ sở dữ liệu `tenant`, nạp danh mục, tạo tài khoản quản trị tenant, chuyển tenant sang `ACTIVE`.
- **Nâng cấp cấu trúc** (`FR-08`): chỉ `org-service` chạy Flyway nhánh tenant cho từng cụm đã cấp. Service khác không chạy migration tenant khi khởi động.
- **Xoá tenant:** sau khi tenant chuyển `TERMINATED` và qua hạn giữ dữ liệu, `org-service` xoá `Cluster` và namespace (kèm Service, Secret, PVC theo chính sách thu hồi); chỉ xoá `Cluster` mang đúng nhãn `sflow.io/tenant=<mã>`. Không ảnh hưởng tenant khác vì không dùng chung Pod.
- **Sao lưu, phục hồi** (`FR-09`): `pg_dump` / `pg_restore` trên cơ sở dữ liệu `tenant` qua địa chỉ `<mã>-rw` của đúng namespace.

**Kết nối:** mỗi service giữ một bể HikariCP cho mỗi tenant (`libs/common` `TenantDatabaseDataSource`), tối đa **2 kết nối**, `minimumIdle = 0` nên mở lười, kết nối nhàn rỗi quá 30 phút bị thu hồi, bể rỗng không dùng quá 60 phút bị đóng hẳn; thông số kết nối của tenant đổi thì bể cũ bị đóng và dựng lại (`01` NFR-05, NFR-06, `02` §2.2.3). Số bể đang mở và số kết nối từng bể xem ở khối `tenantPools` của `/actuator/health`. Năm service Java × 2 = 10 kết nối tới cụm của một tenant, dưới trần `max_connections` của chính cụm đó; tenant khác có cụm và trần riêng.

---

### 6.3. Redis 7 — đệm và giới hạn tần suất

**Manifest:** `infra/redis/`

| Thuộc tính | Giá trị |
|---|---|
| Ảnh | `redis:7-alpine` |
| Service | `redis-service.sflow-shared-infra:6379` |
| RAM thực đo | ~3 MiB |

**Chức năng:**
- Bộ đếm giới hạn tần suất theo IP và nhóm điểm cuối — chặn dò mật khẩu khi đăng nhập (`07` §1.8, `auth-service`).
- Thiết kế đặt thêm ở đây đệm tập quyền của người dùng (TTL 30–60 giây, xoá ngay khi phân quyền thay đổi — `ADR-19`) và đệm thông số, trạng thái, hạn mức gói của tenant (`05` §9.3). Bản đang chạy (`7d6b13f`) của các service Java mới dùng Redis cho giới hạn tần suất; đệm tập quyền nằm trong bộ nhớ từng tiến trình (Caffeine, 60 giây, xoá khi đổi vai trò hay chức danh), đệm thông số tenant chưa chuyển sang Redis.
- Đệm của `rag-service` (khoá tiền tố `rag:`): thông số chạy của tenant 5 phút, hồ sơ quyền 30 giây, bộ đếm trần ngày của trợ lý (`05` §9.5). `org-service` xoá khoá `rag:runtime:<mã>` ngay khi đổi trạng thái hoặc gói của tenant, nên trợ lý nhận thay đổi ở yêu cầu kế tiếp (đo 19/11/2026: dưới 1 giây).

---

### 6.4. Redpanda — môi giới thông điệp (Kafka API)

**Manifest:** `infra/redpanda/`

| Thuộc tính | Giá trị |
|---|---|
| Ảnh | `docker.redpanda.com/redpandadata/redpanda:v24.3.4` |
| Service | `redpanda-service.sflow-shared-infra:9092` |
| RAM thực đo | ~129 MiB |
| Chế độ | Một nút |

**Lý do chọn Redpanda thay Apache Kafka:** viết bằng C++ nên không cần JVM, tiết kiệm khoảng 400 MiB RAM so với Kafka + Zookeeper; tương thích Kafka API nên Spring Kafka dùng được nguyên vẹn.

**Lưu ý khi cấu hình Deployment:** phải dùng `args:` thay vì `command:`. Dùng `command:` sẽ ghi đè `/entrypoint.sh` của ảnh và chạy thẳng tệp nhị phân, dẫn tới lỗi `unrecognised option '--kafka-addr'`.

**Hiện chưa có topic nào được dùng** — việc chạy sau đi qua bảng hàng đợi thư (§2.5). Thêm topic thì ghi vào `05` §9.4 trước rồi mới viết mã.

---

### 6.5. Giám sát nhật ký (Promtail + Loki + Grafana)

**Manifest:** `infra/observability/`, cài bằng `install.sh`.

| Thành phần | Vai trò | Ghi chú |
|---|---|---|
| Promtail | Đọc nhật ký đầu ra chuẩn của mọi Pod trên nút, đẩy sang Loki | DaemonSet |
| Loki | Lưu nhật ký trên PVC `local-path` 10 Gi | Giữ 7 ngày (`retention_period: 168h`) |
| Grafana 11.6.16 | Có sẵn Loki làm nguồn dữ liệu mặc định; cấu hình lưu trên PVC | Mở ở `https://sflow.io.vn/admin/grafana`, đăng nhập `admin` với mật khẩu trong Secret `grafana-admin` |

Mỗi dòng nhật ký của service Java mang `requestId` (mã `X-Request-Id`), nên tra một yêu cầu xuyên nhiều service chỉ cần lọc theo mã này trong Grafana.

**Đường vào Grafana.** Cụm đang chạy vẫn mở tuyến công khai `/admin/grafana` (đo ngày 19/11/2026: `/admin/grafana/api/health` trả 200, Grafana 11.6.16). Repo backend thì đã bỏ tệp `grafana-ingress-route.yaml`, `install.sh` xoá tuyến này và `grafana.yaml` đặt địa chỉ gốc về `http://localhost:3000/` — cài lại bộ giám sát từ repo sẽ làm mất đường vào, chỉ còn xem được bằng `kubectl port-forward` trên máy chạy cụm. Lớp chặn duy nhất hiện nay là trang đăng nhập của Grafana với một tài khoản `admin` dùng chung. Phương án giữ được đường vào cho cả nhóm: đưa lại tuyến vào repo kèm một lớp chặn phía trước (Cloudflare Access gói miễn phí, hoặc middleware `basicAuth` / `ipAllowList` của Traefik) và tạo tài khoản Grafana vai *Viewer* riêng cho từng người xem.

---

# 7. KIẾN TRÚC BACKEND

### 7.1. Cấu trúc repo backend

```text
multi-tenant-sflow-backend-infra/
├── pom.xml                        # Maven gốc gom libs/common và năm service
├── libs/
│   └── common/                    # Thư viện dùng chung cho năm service Java — MOD-02 + định tuyến của MOD-01
│       └── src/main/
│           ├── java/com/doan/sflow/       # response/ (ApiResponse, ApiError, PageMeta), exception/, tenancy/, config/
│           └── resources/db/tenant/       # migration nhánh tenant V1 → V12
└── services/
    ├── auth-service/              # Port 8081 — MOD-04 Auth
    ├── org-service/               # Port 8082 — MOD-05 Organization + MOD-03 Platform + cấp phát cụm tenant (MOD-01) + gửi thư
    ├── form-service/              # Port 8083 — MOD-06 FormTemplate
    ├── workflow-service/          # Port 8084 — MOD-07 Workflow
    └── ticket-service/            # Port 8085 — MOD-08 Ticket + MOD-09 Notification + MOD-10 Report phạm vi tenant
```

`rag-service` (cổng 8086, MOD-11 Assistant) viết bằng Python, mã ở `sflow-rag/` của repo tài liệu (`11` §4.8). Bảng đầy đủ module → service, bảng sở hữu và FR: `05` §9.1 và §7.1. Danh sách đường dẫn từng service phục vụ: `07` §1.14.

### 7.2. Thông số kỹ thuật chung

| Thuộc tính | Giá trị |
|---|---|
| Java | **21 LTS** (Eclipse Temurin) |
| Framework | Spring Boot **4.1.1** |
| Build | Maven |
| Tài nguyên mỗi Pod Java | CPU 100m / 500m · RAM 128 MiB / 512 MiB |
| Lib dùng chung | `com.doan:common:0.0.1-SNAPSHOT` |
| Gói gốc | `com.doan.sflow` |
| `rag-service` | Python **3.13** · FastAPI · phụ thuộc khoá trong `uv.lock` · ảnh `python:3.13-slim` · cổng 8086 (`03` §3.2.1) |

### 7.3. Cổng khi chạy cục bộ

| Service | Cổng |
|---|---|
| auth-service | `8081` |
| org-service | `8082` |
| form-service | `8083` |
| workflow-service | `8084` |
| ticket-service | `8085` |
| rag-service | `8086` |

*(Khi chạy cục bộ, mỗi service dùng cổng riêng để tránh xung đột. Trong cụm, Traefik định tuyến theo tiền tố đường dẫn — `07` §1.14.)*

**Giao diện gọi backend khi phát triển:** máy chủ phát triển của Vite chuyển mọi yêu cầu `/api` — và `/admin/grafana` — tới **một** địa chỉ đặt ở biến `VITE_DEV_PROXY_TARGET`, trỏ vào Traefik của cụm (`http://10.200.0.1` trên máy chạy cụm, hoặc `https://sflow.io.vn`). Traefik chia tiếp theo tiền tố, nên giao diện không cần biết cổng của từng service.

### 7.4. Hợp đồng `libs/common` ↔ `07`

`libs/common` là hiện thực khung phản hồi `07` §1.3 của năm service Java — sửa ở đây là cả năm cùng đúng: bốn khoá `success`, `data`, `meta`, `error` luôn có mặt · `error.code` là mã `MSG-*` · `error.fields` luôn là mảng · `error.reference` ở lỗi 500, ghi kèm vào nhật ký · `X-Request-Id` sinh khi thiếu và trả lại trong phản hồi · `PageMeta` đủ năm trường `page`, `size`, `totalElements`, `totalPages`, `sort`. `rag-service` hiện thực cùng khuôn bằng Python (`sflow_rag/common/`) và nối với các service Java qua `rag-service-contract.md`. Các chỗ phản hồi còn lệch `07` theo dõi ở `qa-backend-issues.md`.

---

# 8. CẤU TRÚC THƯ MỤC HẠ TẦNG

```text
multi-tenant-sflow-backend-infra/infra/
├── namespace/                     # sflow-postgres-namespace, sflow-shared-infra
├── cloudflare-tunnel.yaml         # cloudflared — token lấy từ Secret tạo ngoài Git
├── rotate-cloudflare-token.sh     # thay token đường hầm
├── database/
│   ├── cluster-postgres.yaml      # Cluster nền tảng: 2 bản, Master DB sflow, pgvector + unaccent vào template1
│   ├── bootstrap-app-roles.sh     # tài khoản cơ sở dữ liệu theo service
│   └── reset-all-tenants.sql      # dọn dữ liệu tenant khi dựng lại môi trường thử
├── redis/                         # Deployment + Service redis
├── redpanda/                      # Deployment + Service redpanda
├── observability/                 # Promtail, Loki, Grafana (tuyến /admin/grafana hiện không còn trong repo)
├── apps/
│   ├── namespace.yaml             # sflow-app
│   ├── backend-config.yaml        # biến không bí mật: địa chỉ Master DB, Redis, thư
│   ├── backend-secrets.env.example · backend-mail-secrets.env.example   # mẫu Secret — giá trị thật tạo ngoài Git
│   ├── backend-deployments.yaml   # năm Deployment + Service Java
│   ├── backend-ingress-route.yaml # luật Traefik /api/** — sinh ở 07 §1.14
│   ├── frontend-deployment.yaml · frontend-ingress-route.yaml   # sflow-frontend ở /
│   ├── org-service-tenant-cluster-rbac.yaml   # quyền tạo, xoá namespace, Secret, Cluster của tenant
│   └── build-images.sh · deploy.sh · release.sh · release-frontend.sh · quick-deploy.sh
└── test/                          # manifest nginx thử ban đầu
```

Manifest của `rag-service` nằm ở `sflow-rag/deploy/k8s/` của repo tài liệu (Kustomize: `kubectl apply -k deploy/k8s`), cùng namespace `sflow-app`.

---

# 9. CÁC MỐC TRIỂN KHAI

| Mốc | Mô tả | Trạng thái |
|---|---|---|
| **M1** | Cụm K3s + Node IP cố định, không phụ thuộc Wi-Fi | Hoàn thành |
| **M2** | `sflow.io.vn` truy cập được từ Internet qua Cloudflare Tunnel | Hoàn thành |
| **M3** | PostgreSQL 18 có dự phòng + pgvector sẵn sàng | Hoàn thành |
| **M4** | Redis + Redpanda sẵn sàng trong `sflow-shared-infra` | Hoàn thành |
| **M5** | `libs/common` — khung phản hồi, bắt lỗi, định tuyến tenant | Hoàn thành |
| **M6** | Thăm dò tạo vùng dữ liệu lúc chạy (`03` RR-02) | Hoàn thành — tạo được cụm riêng cho tenant qua API Kubernetes |
| **M7** | Năm service Java đủ điểm cuối theo `07` | Đã triển khai; chỗ còn lệch theo dõi ở `qa-backend-issues.md` |
| **M8** | Dựng ảnh, triển khai năm service + `rag-service` + `sflow-frontend` lên K3s có giới hạn tài nguyên | Hoàn thành |
| **M9** | Giám sát nhật ký (Promtail + Loki + Grafana) | Hoàn thành; số đo chỉ số (Prometheus) chưa làm |

---

**Lịch sử phiên bản:** v2.0 — 13/10/2026 — Cập nhật theo trạng thái thực tế cụm K3s. · v2.1 — 15/10/2026 — Đồng bộ với bộ tài liệu: mỗi tenant một cơ sở dữ liệu, định tuyến theo `07` §1.14, thêm `platform-service`, `notification-service`, `sflow-web`; 21/10/2026 — phần mở rộng `vector`, `unaccent` phải cài vào `template1` của cụm; 28/10/2026 — `rag-service` viết bằng Python ở repo tài liệu; 03/11/2026 — giới hạn RAM `rag-service` theo số đo khi đóng gói. · v3.0 — 11/11/2026 — Mỗi tenant một cụm PostgreSQL riêng do `org-service` tạo (§2.3, §6.2); 15/11/2026 — đối chiếu toàn bộ với repo backend `d2936dc` và cụm đang chạy: sáu service — phần nền tảng ở `org-service`, thông báo ở `ticket-service` —, thư qua bảng hàng đợi, giám sát nhật ký (§6.5), giới hạn tài nguyên từng thành phần (§4), cây `infra/` (§8), các mốc (§9). · v3.1 — 16/11/2026 — Mô tả đệm quyền ở Redis không ghi cứng số quyền (danh mục còn 37 quyền sau khi thu gọn phạm vi). · v3.2 — 19/11/2026 — Theo repo backend `7d6b13f`, `79e032c`: cụm của tenant thêm Secret siêu người dùng, bước kiểm phần mở rộng sau khi cụm sẵn sàng, chỉ xoá cụm đúng nhãn; bể HikariCP mỗi tenant (thu hồi 30 phút, đóng bể 60 phút, khối `tenantPools`); đệm quyền trong tiến trình và xoá đệm thông số chạy của trợ lý khi đổi gói; Grafana 11.6.16 và tình trạng đường vào `/admin/grafana`.

*Hết tài liệu INF-MTA-01 v3.2.*
