# Chương 01 — Tổng quan frontend SFLOW

> Ước thời gian học: 45 phút · Mức cần nắm: **bắt buộc** (mở đầu mọi câu trả lời trước hội đồng)

## ⚡ Đọc nhanh

- Giao diện là **ứng dụng trang đơn** (SPA) React 18 + TypeScript, phục vụ tĩnh bằng nginx, **cùng tên miền** với API qua Traefik → không cần cấu hình CORS.
- **Ba cây tuyến**: công khai · quản trị nền tảng `/admin` · khu doanh nghiệp `/t/:tenantCode`.
- **Một danh mục màn duy nhất** `config/screens.ts`: 65 mã màn, mỗi màn khai đường dẫn, quyền, mô-đun gói, menu.
- **Hai chế độ** chạy: *mock* (máy chủ giả trong trình duyệt) và *http* (gọi API thật) — đổi bằng một biến; bản dựng thật **cấm** mock.
- Giao diện **không biết** backend chia mấy service — chỉ biết đường dẫn API.

---

## 📘 Kiến thức nền

### SPA — ứng dụng trang đơn

Trình duyệt tải **một** tệp `index.html` cùng vài tệp JavaScript. Từ đó, mỗi lần bấm sang "trang" khác, JavaScript tự vẽ lại phần nội dung — không xin trang HTML mới từ máy chủ. Dữ liệu xin riêng qua API (JSON).

> 💡 **Ví dụ đời thường:** cuốn sổ bìa rời. Bìa (khung trang, menu) giữ nguyên, bạn chỉ thay ruột (nội dung màn). Muốn số liệu thì gọi điện hỏi kho (API), không mua cả cuốn sổ mới.

Trong SFLOW: tệp gốc `index.html`; điểm vào JavaScript `src/main.tsx`, gắn React vào `#root`; điều hướng do React Router làm trong trình duyệt (chương 08).

**Vì sao không kết xuất phía máy chủ (SSR, Next.js):** toàn hệ thống nằm sau màn đăng nhập, không cần máy tìm kiếm đọc nội dung (SEO). Next.js mạnh ở SSR / SEO nhưng thêm một máy chủ Node phải vận hành mà đồ án không cần (ADR-05).

### Cùng nguồn gốc (same-origin) và CORS

*Origin* = giao thức + tên miền + cổng, ví dụ `https://sflow.io.vn`. Trình duyệt chặn JavaScript của origin A gọi API ở origin B, trừ khi B trả tiêu đề CORS cho phép. **Cùng** origin thì không có chuyện đó.

> 💡 **Ví dụ:** nếu giao diện ở `app.sflow.io.vn` còn API ở `api.sflow.io.vn` → hai origin → máy chủ phải cấu hình CORS (cấu hình lỏng là lỗ hổng). SFLOW để cả hai ở `sflow.io.vn`: giao diện ở `/`, API ở `/api/**` → không cần CORS.

Khi phát triển, máy chủ dev của Vite làm thay Traefik bằng proxy:

```ts
// sflow-frontend/vite.config.ts — khối server
server: {
  port: 5173,
  // Chỉ dùng khi phát triển: cùng origin như Traefik ở cụm, nên KHÔNG cấu hình CORS.
  proxy: { '/api': { target: env.VITE_DEV_PROXY_TARGET || 'https://sflow.io.vn', changeOrigin: true } },
},
```

Thực thể Axios cũng thể hiện điều này: `baseURL: ''` (gọi đường tương đối) và `withCredentials: false` (không gửi cookie).

📂 Xem code: [vite.config.ts](../../../sflow-frontend/vite.config.ts) · [lib/api/client.ts](../../../sflow-frontend/src/lib/api/client.ts)

---

## 🔧 Trong SFLOW

### 1. SFLOW là gì

Nền tảng SaaS **đa người thuê**: nhiều doanh nghiệp cùng dùng một bản cài đặt, nhưng **mỗi doanh nghiệp có cơ sở dữ liệu riêng**. Nghiệp vụ là số hoá đơn từ nội bộ: dựng mẫu đơn, thiết kế quy trình duyệt, gửi và xử lý đơn, báo cáo, cùng trợ lý ảo trả lời câu hỏi từ tài liệu nội bộ (RAG).

### 2. Vị trí của giao diện trong kiến trúc

```mermaid
flowchart LR
    U["Người dùng<br/>(trình duyệt)"] -->|"HTTPS sflow.io.vn"| CF["Cloudflare Tunnel"]
    CF --> TR["Traefik<br/>(cổng vào cụm K3s)"]
    TR -->|"/  (mọi đường khác)"| WEB["sflow-frontend<br/>nginx phục vụ dist/"]
    TR -->|"/api/** theo tiền tố"| SV
    subgraph SV["Sáu service"]
        A["auth-service"]
        O["org-service"]
        F["form-service"]
        W["workflow-service"]
        T["ticket-service"]
        R["rag-service (Python)"]
    end
    SV --> DB[("Master DB +<br/>mỗi doanh nghiệp một cụm CSDL")]
```

- **Giao diện** là ảnh `sflow-frontend`: nginx phục vụ thư mục `dist/` đã dựng (chương 17).
- **Backend**: sáu service — năm service Spring Boot + `rag-service` Python.
- Giao diện **không biết** có bao nhiêu service: nó chỉ gọi `/api/...`; Traefik chia tiếp theo tiền tố.

> 🔗 **Phía backend:** bảng luật Traefik (repo backend `infra/apps/backend-ingress-route.yaml`) — giao diện gọi đường nào thì tới service nào:
> | Đường dẫn | Service |
> |---|---|
> | `/api/t/auth/*`, `/api/t/me`, `/api/t/profile`, `/api/t/{mã}/auth/*`, `/api/admin/auth/*` | `auth-service` |
> | `/api/t/users|departments|roles|positions`, `/api/orgs`, `/api/admin/*`, `/api/billing`, `/api/audit-logs`, `/api/public/*` | `org-service` (gánh luôn phần nền tảng) |
> | `/api/t/forms`, `/api/forms` | `form-service` |
> | `/api/t/workflows`, `/api/workflows` | `workflow-service` |
> | `/api/t/tickets`, `/api/tickets`, `/api/notifications`, `/api/reports` | `ticket-service` (gánh luôn thông báo) |
> | `/api/t/ai/*`, `/api/t/knowledge/*` | `rag-service` |
>
> 📂 [backend-ingress-route.yaml](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps/backend-ingress-route.yaml>)

### 3. Các nhóm đường dẫn API

Mọi đường dẫn API dựng ở **một** chỗ — `src/lib/api/paths.ts`:

| Hàm | Đường dẫn | Dùng khi |
|---|---|---|
| `apiPaths.admin` | `/api/admin/...` | Quản trị nền tảng |
| `apiPaths.tenant` | `/api/t/...` | Khu doanh nghiệp — **mã doanh nghiệp lấy từ mã đăng nhập, không từ đường dẫn** |
| `apiPaths.tenantAuth` | `/api/t/{mã}/auth/...` | Trước đăng nhập — ngoại lệ duy nhất có mã doanh nghiệp trên đường dẫn |
| `apiPaths.payment` | `/api/payment/...` | Thanh toán công khai |
| `apiPaths.publicSite` | `/api/public/...` | Trang giới thiệu (bảng giá, đăng ký tư vấn) |

📂 Xem code: [lib/api/paths.ts](../../../sflow-frontend/src/lib/api/paths.ts)

### 4. Các nhóm người dùng → ba cây tuyến

| Nhóm | Ai | Cây tuyến | Ví dụ đường dẫn |
|---|---|---|---|
| Khách | Chưa đăng nhập | công khai | `/`, `/login`, `/t/minhlong/login`, `/pay/:invoiceNo` |
| **Quản trị nền tảng** (SA) | Nhà vận hành SFLOW | `/admin` | `/admin/tenants` |
| **Quản trị doanh nghiệp** (TA) | Quản trị một doanh nghiệp | `/t/:tenantCode` | `/t/minhlong/org/levels` |
| **Người dùng nội bộ** (NDNB) | Nhân viên doanh nghiệp | `/t/:tenantCode` | `/t/minhlong/tickets` |

TA và NDNB dùng chung cây; khác nhau ở **tập quyền** (37 mã quyền) — chương 08.

```mermaid
flowchart TD
    ROOT["/"] -->|"chưa đăng nhập"| LAND["Trang giới thiệu"]
    ROOT -->|"phiên nền tảng"| ADM["/admin — bảng điều khiển nền tảng"]
    ROOT -->|"phiên doanh nghiệp"| TEN["/t/:tenantCode — bảng điều khiển doanh nghiệp"]
    LAND --> L1["/login — đăng nhập quản trị nền tảng"]
    LAND --> L2["/t/:tenantCode/login — đăng nhập doanh nghiệp"]
```

### 5. Bao nhiêu màn hình?

| Nguồn | Con số |
|---|---|
| Danh mục `config/screens.ts` | **65 mã màn** = 63 mã của tài liệu đặc tả + trang giới thiệu + màn yêu cầu tư vấn |
| Trang chặn *thông báo xử lý dữ liệu cá nhân* | khai riêng (không có mục menu) |
| Sổ trang `PAGES` | **64 trang** = 65 mã − khung trang (không phải một trang) |
| Màn dùng được trên điện thoại | **21** mã (từ 360 px); màn khác hẹp hơn 1280 px hiện dải báo "nên dùng máy tính" |
| Popup có nghiệp vụ riêng (theo đặc tả) | 28 — mỗi popup là một `Modal` / `Drawer` trong nghiệp vụ |

> Tài liệu đặc tả còn ghi màn *Nâng cấp cấu trúc dữ liệu* (đã gỡ khỏi mã) và chưa có trang giới thiệu, màn yêu cầu tư vấn. Khi trình bày, theo mã.

📂 Xem code: [config/screens.ts](../../../sflow-frontend/src/config/screens.ts) · [routes/pageRegistry.ts](../../../sflow-frontend/src/routes/pageRegistry.ts)

### 6. Hai chế độ chạy: mock và http

```mermaid
flowchart LR
    P["Trang"] --> H["Hook"] --> G["Cổng xxxApi"]
    G -->|"VITE_API_MODE=http"| HTTP["xxxHttpApi → Axios → /api"]
    G -->|"VITE_API_MODE=mock"| MOCK["testing/mocks/xxxMockApi<br/>máy chủ giả trong trình duyệt"]
```

| | `npm run dev` | `npm run dev:http` | `npm run build` |
|---|---|---|---|
| Chế độ | **mock** | **http** | **http** (bắt buộc) |
| Dữ liệu | Máy chủ giả trong trình duyệt, lưu `localStorage` + IndexedDB | Gọi `/api` qua proxy tới `sflow.io.vn` (hoặc địa chỉ đặt trong biến) | Gọi API cùng tên miền |
| Mã mock trong gói | Có | Có | **Bị loại** bởi plugin `excludeMocks` |

Chế độ được đóng băng vào mã lúc dựng, đọc lại ở **một** chỗ `src/config/env.ts`. Dựng bản thật mà đặt `VITE_API_MODE=mock` thì Vite **ném lỗi dừng dựng**:

```ts
// vite.config.ts
if (command === 'build' && mode === 'production' && apiMode === 'mock') {
  throw new Error('Bản dựng production không được chạy chế độ mock (VITE_API_MODE=mock).');
}
```

> 💡 **Ví dụ dùng khi demo:** mất mạng phòng bảo vệ → chạy `npm run dev`, đăng nhập tài khoản mock (mật khẩu ghi ở README của `sflow-frontend`) → toàn bộ 64 trang vẫn bấm được, kể cả các nhánh lỗi 403, 409.

**Hiện trạng nối backend thật:** bộ HTTP đã có cho mọi nghiệp vụ và **đã chạy với bản thật `sflow.io.vn`**; đã kiểm 181 tuyến × 4 vai trò. Chỗ backend trả sai được ghi danh sách riêng gửi nhóm backend — tới 30/11/2026 phần lớn đã sửa; còn khởi tạo doanh nghiệp mới, thư *Quên mật khẩu* và vài mục vận hành (chương 20). Nói chính xác: *"giao diện hoàn chỉnh, chạy được trên dữ liệu giả và trên API thật"*.

### 7. Ngăn xếp công nghệ

| Nhóm | Thư viện · phiên bản |
|---|---|
| Lõi | React 18.3.1, TypeScript 5.9.3, Vite 6.4.5 |
| Định tuyến | React Router 7.18.4 (chế độ khai báo) |
| Giao diện | Ant Design 5.29.3 |
| Dữ liệu | TanStack Query 5.104.0, Zustand 5.0.15, Axios 1.20.0 |
| Ngôn ngữ | i18next 24, react-i18next 15 |
| Chuyển động | Motion 13.4.4 |
| Kéo thả | @dnd-kit/core 6, @dnd-kit/sortable 10 |
| Biểu đồ, xuất tệp | Recharts 2.15, jsPDF 4.2, html2canvas 1.4, write-excel-file, read-excel-file |
| Kiểm thử | Playwright 1.59 |

📂 Xem code: [package.json](../../../sflow-frontend/package.json)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Quyết định | Lý do | Đã loại |
|---|---|---|
| SPA tĩnh, phục vụ bằng nginx | Không cần SEO; triển khai chỉ là chép tệp tĩnh | Next.js / SSR: thêm máy chủ Node |
| Cùng tên miền qua Traefik | Không CORS, không cookie → bớt lỗ hổng | Tên miền con `api.sflow.io.vn` + CORS |
| Hai chế độ mock / http | Làm giao diện song song khi backend chưa xong; demo khi mất mạng; e2e không cần backend | Chờ backend xong mới làm giao diện |
| Mock cắm ở tầng cổng | Gọn: không phải giả định dạng HTTP | Mock Service Worker chặn ở tầng mạng — vẫn phải viết lại khung HTTP cho từng điểm cuối (lập luận khi được hỏi, chưa có quyết định ghi riêng) |
| Giao diện không biết số service | Đổi cách chia service không phải sửa giao diện | Gọi thẳng cổng từng service |

---

## ❓ Hội đồng có thể hỏi

**1. Giao diện giao tiếp với backend thế nào?**
> Trình duyệt gọi REST / JSON tới `/api/...` cùng tên miền. Mọi lời gọi đi qua **một** thực thể Axios, có bộ chặn gắn mã đăng nhập và chuẩn hoá lỗi. Traefik chia tiếp tới sáu service theo tiền tố; giao diện không cần biết service nào xử lý.

**2. Sao không cần cấu hình CORS?**
> Vì giao diện và API cùng một origin `sflow.io.vn`: Traefik phục vụ giao diện ở `/` và chuyển `/api/**` vào trong cụm. Khi dev, proxy của Vite đóng vai Traefik.

**3. Chế độ mock là gì, có lọt vào bản thật không?**
> Mock là máy chủ giả chạy trong trình duyệt, cùng giao diện hàm với bộ HTTP. Bản dựng thật bắt buộc chế độ http; plugin `excludeMocks` thay mọi import mock bằng mô-đun rỗng, và cấu hình còn ném lỗi nếu cố dựng bản thật ở chế độ mock. Kiểm bằng lệnh tìm chuỗi đặc trưng của mock trong `dist/` — phải rỗng.

**4. Có bao nhiêu màn hình?**
> 65 mã màn trong danh mục: 63 mã của tài liệu đặc tả cộng trang giới thiệu và màn yêu cầu tư vấn; thêm một trang chặn thông báo dữ liệu cá nhân. 64 trang vì khung trang không phải một trang. 21 màn dùng được trên điện thoại.

**5. Giao diện đã chạy với backend thật chưa?**
> Rồi — `npm run dev:http` gọi bản thật `sflow.io.vn`; đã đi 181 tuyến với 4 vai trò. Giao diện không đổi tên trường để chiều backend; backend trả theo kiểu dữ liệu đã thống nhất ở `features/*/types/`.

**6. Nếu backend đổi cách chia service (ví dụ tách thêm `platform-service`) thì giao diện sửa gì?**
> Không sửa gì: chỉ cần Traefik định tuyến đường cũ tới service mới. Giao diện chỉ biết đường dẫn trong `lib/api/paths.ts`.

---

## 📂 Nguồn trong code

- Cấu hình dựng, proxy, loại mock: [vite.config.ts](../../../sflow-frontend/vite.config.ts) · chế độ: [config/env.ts](../../../sflow-frontend/src/config/env.ts)
- Lớp gọi API: [lib/api/](../../../sflow-frontend/src/lib/api) (`client.ts`, `paths.ts`)
- Danh mục màn, cây tuyến: [config/screens.ts](../../../sflow-frontend/src/config/screens.ts), [routes/](../../../sflow-frontend/src/routes)
