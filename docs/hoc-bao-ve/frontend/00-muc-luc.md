# Bộ tài liệu học bảo vệ — Frontend SFLOW

> Phạm vi: `sflow-frontend/` trên nhánh `devFE`. Số liệu đo từ mã ngày **30/11/2026**. **Mã là nguồn sự thật** — chỗ tài liệu `docs/` lệch mã được ghi ở mục 3.
>
> Đi cùng: [bộ RAG](../rag/00-muc-luc.md) · [Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md) · [**Tóm tắt 1 trang**](00-tom-tat-1-trang.md) (đọc trước khi vào phòng).

## 1. Lộ trình học

Tổng thời gian ước tính: **khoảng 25–28 giờ**, chia 4 chặng. Chương **in đậm** là chương phải nắm chắc.

```mermaid
flowchart LR
    S1["Chặng 1 — Nền (5 giờ)<br/>01 · 02 · 03"] --> S2["Chặng 2 — Kiến trúc lõi (7 giờ)<br/>04 · 05 · 06 · 07 · 08 · 09"]
    S2 --> S3["Chặng 3 — Nghiệp vụ (9 giờ)<br/>10-1 → 10-7 · 11 · Hành trình FE ↔ RAG"]
    S3 --> S4["Chặng 4 — Chất lượng & bảo vệ (6 giờ)<br/>12 → 21"]
```

| Chương | Nội dung | Thời gian | Mức |
|---|---|---|---|
| [01](01-tong-quan.md) | **Tổng quan**: SFLOW, vị trí giao diện, ba cây tuyến, số màn, hai chế độ chạy | 45 phút | **Bắt buộc** |
| [02](02-nen-tang-react-ts-vite.md) | **Nền tảng**: React 18, TypeScript strict, Vite, khởi động | 2–3 giờ | **Bắt buộc** |
| [03](03-cau-truc-thu-muc-va-luat-import.md) | **Cấu trúc thư mục, luật ESLint** | 1 giờ | **Bắt buộc** |
| [04](04-luong-du-lieu-mot-chieu.md) | **Luồng dữ liệu một chiều, Ports & Adapters** — ví dụ trang Nhật ký hoạt động | 1,5 giờ | **Bắt buộc — quan trọng nhất** |
| [05](05-server-state-va-client-state.md) | **TanStack Query + Zustand**, `useAppMutation` | 1,5 giờ | **Bắt buộc** |
| [06](06-tang-http-va-xu-ly-loi.md) | **Tầng HTTP và xử lý lỗi**: mã HTTP → người dùng thấy gì | 1,5 giờ | **Bắt buộc** |
| [07](07-dang-nhap-va-phien.md) | **Đăng nhập và phiên**: JWT, `me`, lần đầu, nhiều thẻ | 1,5 giờ | **Bắt buộc** |
| [08](08-dinh-tuyen-va-phan-quyen.md) | **Định tuyến và phân quyền**: `screens.ts`, ba lớp chặn tuyến, menu | 1,5 giờ | **Bắt buộc** |
| [09](09-multi-tenant-o-giao-dien.md) | **Đa doanh nghiệp ở giao diện**: mã doanh nghiệp, nhận diện, tương phản, mô-đun | 1 giờ | **Bắt buộc** |
| [10-1](10-1-mau-don-keo-tha.md) | Mẫu đơn kéo thả, biểu mẫu động, phiên bản | 1,5 giờ | Cao |
| [10-2](10-2-quy-trinh-duyet-va-so-do.md) | Quy trình duyệt, phân công, sơ đồ SVG `layoutFlow` | 1,5 giờ | Cao |
| [10-3](10-3-so-do-to-chuc.md) | Sơ đồ tổ chức, `layoutTree`, xuất PDF | 1 giờ | Trung bình – cao |
| [10-4](10-4-don-tu.md) | Đơn từ: vòng đời, `allowedActions`, xung đột, uỷ quyền, hàng đợi | 1,5 giờ | Cao |
| [10-5](10-5-tro-ly-ao-va-kho-tri-thuc.md) | Trợ lý ảo, kho tri thức (phía giao diện của RAG) | 2 giờ | Cao |
| [10-6](10-6-quan-tri-nen-tang.md) | Quản trị nền tảng: doanh nghiệp, khởi tạo, hoá đơn, thanh toán, trang giới thiệu | 1,5 giờ | Trung bình – cao |
| [10-7](10-7-bao-cao.md) | Báo cáo, biểu đồ, xuất Excel | 45 phút | Trung bình |
| [11](11-may-chu-gia-trong-trinh-duyet.md) | Máy chủ giả trong trình duyệt | 1 giờ | Cao |
| [Hành trình](../hanh-trinh-fe-rag.md) | **Hành trình FE ↔ RAG**: một câu hỏi, một lần tải tài liệu, lỗi ở chặng nào thấy gì | 45 phút | **Bắt buộc** |
| [12](12-da-ngon-ngu.md) | Đa ngôn ngữ | 45 phút | Trung bình |
| [13](13-giao-dien-chuyen-dong-tro-nang.md) | Giao diện, chuyển động, trợ năng | 1,5 giờ | Trung bình |
| [14](14-hieu-nang.md) | Hiệu năng: gói tải đầu, tải lười, đo tải k6 | 45 phút | Trung bình |
| [15](15-bao-mat-phia-giao-dien.md) | **Bảo mật phía giao diện** | 1 giờ | **Bắt buộc** |
| [16](16-kiem-thu-va-chat-luong.md) | Kiểm thử và chất lượng mã (511 ca e2e) | 1 giờ | Cao |
| [17](17-build-va-trien-khai.md) | Dựng và triển khai (Docker, nginx, Traefik) | 45 phút | Trung bình |
| [18](18-kich-ban-demo.md) | **Kịch bản demo** + tình huống lỗi + dự phòng | 1 giờ tập | **Bắt buộc** |
| [19](19-ngan-hang-cau-hoi.md) | **Ngân hàng 75 câu hỏi** hội đồng (có câu bẫy, "nếu … thì sao", số đo, nối backend) | 2 giờ ôn | **Bắt buộc** |
| [20](20-gioi-han-va-huong-phat-trien.md) | **Giới hạn và hướng phát triển**, cách trả lời điểm yếu | 30 phút | **Bắt buộc** |
| [21](21-thuat-ngu-checklist-trac-nghiem.md) | Thuật ngữ, checklist tự kiểm, 20 câu trắc nghiệm | 1 giờ | Tự kiểm cuối |

**Ôn nước rút (1 ngày trước bảo vệ):**
1. đọc [Tóm tắt 1 trang](00-tom-tat-1-trang.md);
2. đọc khối ⚡ *Đọc nhanh* đầu mọi chương;
3. làm 20 câu trắc nghiệm chương 21 (che đáp án);
4. đọc chương 20;
5. tập demo chương 18 hai lần;
6. ôn 7 câu "phải trôi nhất" + các câu ⭐ của chương 19.

**Mỗi chương** theo khuôn: ⚡ Đọc nhanh (cũng là các ý chính để nói khi thuyết trình) · 📘 Kiến thức nền · 🔧 Trong SFLOW · ⚖️ Vì sao chọn & phương án đã loại · ❓ Hội đồng có thể hỏi · 📂 Nguồn trong code. Các chương demo, giới hạn và ngân hàng câu hỏi có thêm mục 📝 *ý phải nói*.

**Ký hiệu trong bài:**
- `> 💡 Ví dụ:` — tình huống cụ thể, thường là thứ thấy được khi demo.
- `> 🔗 Phía backend:` — service nào ở phía máy chủ nhận yêu cầu và làm gì.
- `📂 Xem code:` — liên kết bấm được tới tệp / thư mục mã (mở trong VS Code).
- Mã tài liệu đặt **sau** lời giải nghĩa, trong ngoặc: *báo "Bạn không có quyền truy cập chức năng này" (MSG-30)* — để tra khi hội đồng hỏi theo mã.
- ⚠️ chưa xác minh hoặc còn mở · ⭐ câu phải trả lời trôi · 🪤 câu bẫy.

## 2. Số liệu chuẩn (tra bảng này, đừng nhớ từ trí nhớ)

| Chỉ số | Giá trị | Cách đo |
|---|---|---|
| Mục trong danh mục màn `src/config/screens.ts` | **65** = 63 màn của tài liệu đặc tả + trang giới thiệu + trang yêu cầu tư vấn; trang chặn lần đăng nhập đầu khai riêng | đếm `'SCR-xx':` |
| Trang đăng ký trong `routes/pageRegistry.ts` | **64** (65 mục trừ một khung trang) | đếm `lazyPage(` theo mã màn |
| Màn khu nền tảng / khu doanh nghiệp / dùng chung | **15** / **38** / **4** | `ADMIN_SCREENS`, `TENANT_SCREENS`, `SHARED_SCREENS` |
| Màn dùng được trên điện thoại | **21** (`mobile: true`) | đếm trong `screens.ts` |
| Mã quyền | **37** | `PERMISSIONS` ở `config/permissions.ts` |
| Mã câu báo | **116** | `config/messages.ts`, `locales/vi/common.json` |
| Nhóm chức năng | **10** | `ls src/features` |
| Cổng API / tệp hook | **31** / **17** | `features/*/api/` |
| Bộ giả / tệp luật `engine/` / tệp `seed/` | **39** / **26** / **14** | `src/testing/mocks/` |
| Ca e2e | **511** mặc định (238 × 2 + 35); **784** khi thêm Firefox | `npx playwright test --list` |
| Tệp e2e | 25 `journeys/` + 5 `mobile/` | `ls e2e` |
| Gói tải đầu | **≈ 383 kB gzip** JS (271 + 58 + 55) + 36 kB CSS; 263 khối (đo 28/11/2026) | `npx vite build` |
| Đo tải với backend thật | Đọc: 50 người ảo, p95 **144 ms**, 0 % lỗi (21/11/2026) · Ghi: 5 người ảo, 0 % lỗi, gửi đơn p95 192–252 ms (28/11/2026) | k6 trên `sflow.io.vn` |
| Phiên bản chính | React 18.3.1 · react-router 7.18.4 · antd 5.29.3 · TanStack Query 5.104.0 · Zustand 5.0.15 · Vite 6.4.5 · TypeScript 5.9.3 · Playwright 1.59.1 | `package.json` |

## 3. Hiểu lầm hay gặp và chỗ tài liệu lệch mã

| # | Có nơi nói | Thực tế trong mã | Chương |
|---|---|---|---|
| 1 | "8 service" | **6 service** (5 Java + `rag-service`), mỗi doanh nghiệp một cụm CSDL | 01 |
| 2 | Tài liệu màn hình còn trang *Nâng cấp cấu trúc dữ liệu*, chưa có trang giới thiệu / yêu cầu tư vấn; tài liệu API chưa có `/api/public/*` | Trang nâng cấp đã gỡ; trang giới thiệu, yêu cầu tư vấn và điểm cuối công khai có trong mã | 01, 10-6 |
| 3 | "Chưa có giao diện điện thoại" | 21 màn chạy từ 360 px, 35 ca e2e điện thoại | 13, 20 |
| 4 | "Chưa nối backend thật" | Bộ HTTP đầy đủ, đã chạy với `sflow.io.vn`; còn vài việc vận hành phía backend | 01, 20 |
| 5 | Sơ đồ tổ chức trên màn có thu phóng, kéo | Màn hình dùng cây antd + bảng; sơ đồ vẽ chỉ cho bản xuất PDF; thu phóng có ở sơ đồ quy trình | 10-3 |
| 6 | Báo cáo xuất Excel và PDF | Báo cáo chỉ xuất Excel (máy chủ dựng tệp); PDF dùng cho hoá đơn, sơ đồ | 10-7 |
| 7 | Giao diện "làm sạch ảnh tải lên" | Giao diện chỉ kiểm loại và kích thước; làm sạch SVG chỉ có trong máy chủ giả | 15 |
| 8 | Máy chủ giả lưu bằng IndexedDB | IndexedDB chỉ giữ tệp đính kèm; dữ liệu giả ở `localStorage`; `sessionStorage` giữ mã đăng nhập mỗi thẻ (chỉ chế độ giả) | 11 |
| 9 | Tài liệu công nghệ ghi e2e "6–8 hành trình lõi" | 238 ca máy tính | 16 |

## 4. Mục ⚠️ còn mở — và cách trả lời

| # | Còn mở | Trả lời hội đồng thế nào | Chương |
|---|---|---|---|
| 1 | Số **28 popup** lấy từ tài liệu đặc tả — trong mã popup không mang mã riêng nên không đếm tự động được | "Popup dựng theo đúng danh sách của đặc tả; trong mã chúng là thành phần của trang cha" | 01 |
| 2 | Lý do không dùng **Mock Service Worker** là lập luận của nhóm, không có trong danh sách đã xét | "Cắm ở tầng cổng thì gọi hàm thẳng, cùng `interface` nên TypeScript ép khớp; chặn ở tầng mạng phải giả khung HTTP cho từng điểm cuối" | 11 |
| 3 | Lý do không dùng **reCAPTCHA** ở trang yêu cầu tư vấn chưa ghi thành quyết định | "Ô bẫy không làm phiền người thật, không phụ thuộc dịch vụ ngoài, miễn phí; reCAPTCHA phụ thuộc Google" | 10-6 |
| 4 | "Câu trả lời trợ lý hiện một lần, không chạy từng chữ" suy từ thiết kế, chưa có quyết định ghi riêng | "Máy chủ phải hậu kiểm trích dẫn xong mới trả, nên không trả từng chữ được" | 10-5 |
| 5 | So sánh **cookie `HttpOnly`** với JWT ở `localStorage` chưa có ADR | Nói đánh đổi: không CSRF, đổi lại phụ thuộc chống XSS; hướng phát triển là cookie + chống CSRF | 07 |
| 6 | **CSP còn nới `style-src 'unsafe-inline'`** — header bảo mật (CSP, HSTS, `nosniff`…) đã đặt ở `nginx.conf` của ảnh giao diện từ 29/11/2026 (BE-120 hết; kiểm 30/11 trên bản thật: 181 tuyến × 4 vai, 0 vi phạm), nhưng antd 5 chèn `<style>` lúc chạy nên chưa bỏ được nới lỏng này | "Script vẫn chỉ chạy từ chính SFLOW (cộng đoạn đo lượt truy cập Cloudflare tự chèn); bỏ nới style bằng nonce qua `ConfigProvider csp` khi máy chủ sinh nonce cho mỗi lần trả trang" | 15, 17, 20 |
| 7 | Các **script soát nội bộ** (bản dịch, chú thích, so với backend) chạy ở máy phát triển, chưa trong repo | "Có công cụ soát; bước tiếp là đưa vào repo và CI" | 12, 16 |
| 8 | **Repo chưa có CI** dù `playwright.config.ts` có cấu hình CI | Thừa nhận; chạy tay mỗi lần sửa | 16, 20 |
| 9 | Trợ lý ở chế độ giả **không gọi mô hình thật** | "Chất lượng thật đo bằng `rag-service` với Gemini — xem bộ RAG chương 15" | 10-5 |
