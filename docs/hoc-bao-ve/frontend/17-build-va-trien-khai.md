# Chương 17 — Dựng (build) và triển khai

> Ước thời gian học: 45 phút · Mức cần nắm: **trung bình**

## ⚡ Đọc nhanh

- `npm run build` → thư mục `dist/` chỉ gồm tệp tĩnh → **ảnh Docker hai tầng** (Node dựng, nginx phục vụ) → **K3s** → **Traefik** đưa người dùng tới.
- **Chế độ API khoá lúc dựng**: bản production mặc định gọi máy chủ thật; ai đặt chế độ giả cho production thì bản dựng **dừng với lỗi**.
- **nginx**: đường SPA trả `index.html`; `index.html` luôn hỏi lại, tệp có mã băm giữ 7 ngày; tệp `.js` không còn thì trả **404 thật**; đặt luôn năm header bảo mật (CSP, HSTS, `nosniff`…).
- **Cùng một tên miền** `sflow.io.vn`: mọi đường không bắt đầu bằng `/api` về giao diện, `/api/**` về các service → không vướng CORS.
- Cụm chạy trên **laptop** của thành viên backend qua Cloudflare Tunnel — ngân sách 0đ, tắt máy là tắt trang (nói thẳng).

---

## 📘 Kiến thức nền

### Bản dựng tĩnh

Sau `vite build`, thư mục `dist/` chỉ còn `index.html`, các tệp `.js` / `.css` có **mã băm** trong tên (ví dụ `index-3fa9c1.js`), phông, ảnh. Lúc chạy không cần Node — máy chủ tệp tĩnh nào (nginx) cũng phục vụ được.

### Docker nhiều tầng (multi-stage)

Tầng đầu cài công cụ dựng (Node, `node_modules` hàng trăm MB) và dựng; tầng sau chỉ chép **kết quả** sang ảnh nhỏ (nginx). Ảnh chạy thật không chứa mã nguồn, không chứa Node.

> 💡 **Ví dụ đời thường:** xưởng bánh và cửa hàng. Bột, lò nướng ở xưởng (tầng dựng); cửa hàng (tầng chạy) chỉ nhận bánh đã nướng.

### Định tuyến SPA phía máy chủ

Người dùng gõ thẳng `/t/bcphong/tickets/42` → không có tệp nào tên như vậy → máy chủ phải trả `index.html` để React Router trong trình duyệt vẽ đúng màn. Nhưng tệp `.js` không tồn tại thì phải trả **404** thật.

---

## 🔧 Trong SFLOW

### 1. Dockerfile

```dockerfile
FROM node:22.23.4-alpine3.24 AS build      # tầng 1: Node để dựng
WORKDIR /app
COPY package*.json ./
RUN npm ci                                  # cài đúng theo package-lock.json
COPY . .
RUN npm run build                           # tsc -b && vite build (mặc định chế độ http)

FROM nginx:1.30.6-alpine3.24                # tầng 2: chỉ nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
```

| Điểm | Vì sao |
|---|---|
| `COPY package*.json` **trước** `COPY . .` | Chỉ sửa mã thì Docker dùng lại lớp `npm ci` đã có → dựng nhanh |
| Ghim bản vá ảnh gốc (`22.23.4`, `1.30.6`) | Lần dựng nào cũng ra cùng kết quả |
| `.dockerignore` loại `.git`, `node_modules`, `dist`, `.env*` | Tệp `.env` **không vào ảnh** |

📂 Xem code: [Dockerfile](../../../sflow-frontend/Dockerfile) · [.dockerignore](../../../sflow-frontend/.dockerignore)

### 2. Chế độ API khoá lúc dựng

```ts
// vite.config.ts (rút gọn)
const isMockDevServer = command === 'serve' && mode !== 'http';
const defaultMode: ApiMode = isMockDevServer ? 'mock' : 'http';          // build mặc định = http
const apiMode: ApiMode = (env.VITE_API_MODE as ApiMode) || defaultMode;
if (command === 'build' && mode === 'production' && apiMode === 'mock') {
  throw new Error('Bản dựng production không được chạy chế độ mock (VITE_API_MODE=mock).');
}
...
define: { __SFLOW_API_MODE__: JSON.stringify(apiMode) },               // thay hằng vào mã lúc dựng
```

| Lệnh | Chế độ API | Ghi chú |
|---|---|---|
| `npm run dev` | **mock** | Máy chủ giả trong trình duyệt |
| `npm run dev:http` | **http** | Proxy tới địa chỉ backend đặt trong `VITE_DEV_PROXY_TARGET` |
| `npm run build` | **http** | Đặt mock → **lỗi dừng dựng**; plugin chặn mock thay mọi import mock bằng mô-đun rỗng |

`src/config/env.ts` là nơi **duy nhất** đọc biến môi trường phía trình duyệt. Mọi biến `VITE_*` đều lộ ra trình duyệt → **không chứa bí mật**.

> 💡 **Ví dụ:** chạy `VITE_API_MODE=mock npm run build` → Vite dừng ngay với câu *"Bản dựng production không được chạy chế độ mock"*, không sinh ra `dist/`. Không ai vô tình đưa dữ liệu giả lên bản thật được.

📂 Xem code: [vite.config.ts](../../../sflow-frontend/vite.config.ts) · [src/config/env.ts](../../../sflow-frontend/src/config/env.ts)

### 3. `nginx.conf`

```nginx
location / {
    try_files $uri $uri/ /index.html;            # đường không khớp tệp → index.html (SPA)
}
location = /index.html {
    add_header Cache-Control "no-cache";         # luôn hỏi lại → nhận danh sách tệp mới sau khi phát hành
}
location ~* \.map$ {
    return 404;                                   # không phát hành sourcemap
}
location ~* \.(?:js|css|svg|png|jpg|jpeg|webp|woff2?)$ {
    add_header Cache-Control "public, max-age=604800, immutable";   # 7 ngày
    try_files $uri =404;                          # .js không còn → 404 THẬT
}
```

| Loại | Bộ đệm | Vì sao |
|---|---|---|
| `index.html` | `no-cache` | Luôn lấy bản mới để trỏ đúng tệp mã mới |
| `.js`, `.css`, phông, ảnh | 7 ngày, `immutable` | Tên có mã băm — nội dung đổi thì tên đổi |
| `*.map` | 404 | Không phát hành sourcemap |
| Đường SPA | `index.html` | React Router xử lý |

> 💡 **Ví dụ:** thẻ trình duyệt đang mở bản cũ, sau đó nhóm phát hành bản mới. Người dùng bấm sang một màn chưa tải → trình duyệt xin `TicketReportPage-<băm cũ>.js` → nginx trả 404 (tệp cũ đã mất) → giao diện bắt lỗi tải mã và **tự tải lại trang một lần** để nhận bản mới (chương 14). Nếu nginx trả nhầm `index.html` với mã 200, trình duyệt sẽ cố chạy HTML như JavaScript và báo lỗi khó hiểu.

> 🔒 `nginx.conf` còn đặt năm header bảo mật (CSP, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, HSTS) ở khối `server` **và lặp lại trong từng `location` có `add_header` riêng** — nginx không kế thừa `add_header` của khối ngoài khi khối trong tự đặt. Nhóm backend thêm ngày 29/11/2026 (BE-120); ý nghĩa từng chỉ thị ở chương 15.

📂 Xem code: [nginx.conf](../../../sflow-frontend/nginx.conf)

### 4. Trên cụm K3s

> 🔗 **Phía backend:** phần chạy cụm nằm ở repo backend (chỉ đọc).
> - `frontend-deployment.yaml`: Deployment `sflow-frontend`, 1 bản, kiểm sống bằng `GET /login`, tài nguyên 25m CPU / 32 MiB (tối đa 200m / 128 MiB) — vì nginx chỉ phục vụ tệp tĩnh.
> - `frontend-ingress-route.yaml`: luật `Host(sflow.io.vn) && !PathPrefix(/api)`, độ ưu tiên 100 → mọi đường **không** bắt đầu bằng `/api` về giao diện.
> - `backend-ingress-route.yaml`: luật `/api/**` theo tiền tố, ưu tiên cao hơn, dùng biểu thức chính quy để `/api/t/me` không bắt nhầm `/api/t/messages`.
> - `release-frontend.sh`: dựng ảnh từ thư mục `sflow-frontend` của repo này, đẩy lên kho ảnh, `kubectl apply`, chờ bản mới sẵn sàng.
>
> 📂 [infra/apps/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps>)

```mermaid
flowchart LR
    DEV["Máy dev"] -->|"release-frontend.sh:<br/>docker build + push"| REG[("Kho ảnh")]
    REG --> K8S["Deployment sflow-frontend<br/>1 bản · RAM 32→128 MiB"]
    U["Trình duyệt"] -->|"https://sflow.io.vn"| CF["Cloudflare Tunnel"] --> TR["Traefik"]
    TR -->|"không phải /api<br/>ưu tiên 100"| K8S
    TR -->|"/api/** theo tiền tố<br/>ưu tiên cao hơn"| SV["Các service backend"]
```

**Cloudflare Tunnel:** máy chạy cụm không có địa chỉ IP tĩnh, nên chương trình `cloudflared` chủ động mở kết nối **ra** Cloudflare; người dùng vào `sflow.io.vn` đi qua Cloudflare rồi theo đường hầm đó về cụm.

> ⚠️ Cụm chạy trên laptop của thành viên backend — máy tắt thì Cloudflare báo lỗi 530 (đường hầm không có đích) và trang không truy cập được. Đây là đánh đổi của ngân sách 0đ.

### 5. Đường đi của một bản phát hành

```mermaid
sequenceDiagram
    participant Dev as Lập trình viên
    participant D as Docker
    participant K as K3s
    participant B as Trình duyệt người dùng
    Dev->>D: docker build (npm ci → tsc -b → vite build → nginx)
    D->>K: push ảnh, kubectl apply, rollout
    K->>K: Pod mới sẵn sàng (/login trả 200) → Pod cũ dừng
    B->>K: GET /index.html (no-cache) → danh sách tệp mới
    B->>K: GET /assets/index-<băm mới>.js (giữ 7 ngày)
    Note over B: Thẻ đang mở bản cũ bấm sang màn chưa tải<br/>→ tệp cũ 404 → tự tải lại một lần (chương 14)
```

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Docker hai tầng, nginx | Ảnh nhỏ, không Node lúc chạy; RAM 32–128 MiB | Chạy `vite preview` trong cụm — không dành cho production |
| Cùng tên miền, Traefik chia đường | Không CORS; một chứng chỉ | Tên miền con riêng cho API |
| Khoá chế độ API lúc dựng | Bản production không thể vô tình chạy dữ liệu giả | Đọc cấu hình lúc chạy |
| `index.html` no-cache, tệp băm giữ lâu | Bản mới có hiệu lực ngay mà vẫn giữ bộ đệm dài | Một kiểu bộ đệm cho mọi tệp |
| Ghim bản ảnh gốc | Dựng lặp lại được | `node:22-alpine` tự trôi bản |
| Cụm K3s tự dựng | Ngân sách 0đ; máy chủ không được ngủ đông vì có bộ định thời chạy trong ứng dụng | Vercel / Render gói miễn phí — ngủ đông khi vắng, loại |

---

## ❓ Hội đồng có thể hỏi

**1. Giao diện được triển khai thế nào?**
> Dựng thành tệp tĩnh bằng Vite trong tầng Node của Dockerfile, chép sang ảnh nginx. Ảnh chạy là Deployment `sflow-frontend` trên K3s; Traefik đưa mọi đường không phải `/api` về nginx, còn `/api/**` về các service — cùng tên miền `sflow.io.vn` qua Cloudflare Tunnel.

**2. Người dùng gõ thẳng `/t/bcphong/tickets/42` thì có lỗi 404 không?**
> Không — `try_files $uri $uri/ /index.html` trả `index.html`, React Router đọc địa chỉ và vẽ đúng màn. Riêng tệp `.js`, `.css` không tồn tại thì trả 404 thật để cơ chế tự tải lại nhận ra.

**3. Sao biết bản production không dùng dữ liệu giả?**
> `vite.config.ts` mặc định chế độ http khi dựng và ném lỗi nếu ai đặt chế độ giả cho production; plugin chặn mock thay mọi import mock bằng mô-đun rỗng. Kiểm bản dựng: không tệp nào trong `dist/` chứa tên miền hay mật khẩu của tài khoản giả.

**4. Phát hành bản mới, người dùng có phải xoá bộ đệm không?**
> Không. `index.html` gửi kèm `no-cache` nên luôn lấy bản mới trỏ tới tệp mã băm mới; tệp mã cũ vẫn giữ bộ đệm 7 ngày vì tên khác nhau. Ai đang mở bản cũ thì tự tải lại một lần khi cần mã mới.

**5. Sao không dùng dịch vụ miễn phí như Vercel cho giao diện?**
> Giao diện thì được, nhưng backend có bộ định thời chạy trong ứng dụng (tự chuyển hết hạn, gửi thư…) nên máy chủ không được ngủ đông — các gói miễn phí đều ngủ khi vắng. Để cùng tên miền, không CORS, giao diện chạy chung cụm với backend.

---

## 📂 Nguồn trong code

- Ảnh và máy chủ tệp: [Dockerfile](../../../sflow-frontend/Dockerfile), [nginx.conf](../../../sflow-frontend/nginx.conf)
- Cấu hình dựng: [vite.config.ts](../../../sflow-frontend/vite.config.ts), [src/config/env.ts](../../../sflow-frontend/src/config/env.ts), [package.json](../../../sflow-frontend/package.json)
- Lệnh và biến môi trường: [README.md](../../../sflow-frontend/README.md)
- Cụm (repo backend, chỉ đọc): [infra/apps/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps>)
