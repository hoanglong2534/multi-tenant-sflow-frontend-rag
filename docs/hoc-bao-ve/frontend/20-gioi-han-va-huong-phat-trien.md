# Chương 20 — Giới hạn hiện tại và hướng phát triển

> Ước thời gian học: 30 phút · Mức cần nắm: **bắt buộc** — hội đồng gần như chắc chắn hỏi "điểm yếu là gì"

## ⚡ Đọc nhanh

- Giao diện **đã đủ màn** và chạy được cả hai chế độ: máy chủ giả (demo) và **backend thật** `sflow.io.vn`.
- Ba điểm yếu lớn nhất, nói thẳng: **chưa có kiểm thử đơn vị và CI** · **cụm máy chủ chạy trên laptop** (cạn tài nguyên khi thêm doanh nghiệp) · **màn cấu hình chỉ dành cho máy tính**. Header bảo mật **đã đặt** ở nginx từ 29/11/2026 — không còn là điểm yếu.
- Màn **cấu hình** (mẫu đơn, quy trình, báo cáo…) chỉ dành cho máy tính; màn dùng hằng ngày chạy trên điện thoại.
- Khuôn trả lời điểm yếu: **thừa nhận → lý do → đã giảm thiểu thế nào → hướng làm tiếp**.

---

## 🔍 Hai hiểu lầm hay gặp

| Hiểu lầm | Thực tế |
|---|---|
| "Chưa có giao diện điện thoại" | **Sai.** 21 màn đánh dấu dùng được trên điện thoại chạy từ 360 px, có 35 ca kiểm thử riêng. Giới hạn đúng: các màn **cấu hình** chỉ dành cho máy tính — hẹp hơn 1280 px thì hiện dải khuyên dùng máy tính, vẫn dùng được |
| "Chưa nối backend thật" | **Sai.** Mọi nhóm chức năng có bộ gọi HTTP và đã chạy với bản deploy (`npm run dev:http`). Phần còn lại là vài lỗi phía backend, ghi thành danh sách gửi nhóm backend |

📂 Xem code: [src/config/screens.ts](../../../sflow-frontend/src/config/screens.ts) (cờ `mobile: true`) · [e2e/mobile/](../../../sflow-frontend/e2e/mobile)

---

## 🔧 Danh sách giới hạn

### 1. Phụ thuộc backend

> 🔗 **Phía backend (kiểm lại 30/11/2026):** trên bản deploy đã chạy trọn luồng đơn (lập, gửi, duyệt, thực hiện, hiệu chỉnh, thu hồi, chuyển tiếp, uỷ quyền, ghi đè, hàng đợi chung — nhận / trả việc), ô tìm đơn, xuất Excel, sao lưu, header bảo mật (0 vi phạm CSP / 181 tuyến × 4 vai), khôi phục nội dung đơn khi hết phiên, trợ lý (hành trình trọn vẹn: 68/69 phép kiểm API, 18/18 ca giao diện). **Còn mở:**
> - khởi tạo doanh nghiệp mới hết giờ ở bước dựng CSDL — nghi máy chạy cụm cạn CPU / RAM (BE-127);
> - *Quên mật khẩu* không gửi thư (BE-126); thư tài khoản quản trị đầu tiên mất nếu org-service ngừng đúng lúc kích hoạt (BE-125);
> - org-service thỉnh thoảng ngừng trả lời 1–5 phút rồi tự lên lại, kéo trợ lý trả 500 theo (BE-106);
> - hoá đơn *đang xử lý*: chưa trả mốc được thanh toán lại (BE-121), quá 15 phút vẫn không tạo được giao dịch mới (BE-122);
> - bước *hàng đợi chung* / *giao tay* không có hạn xử lý (BE-124); chi tiết đơn trả `previousValues: {}` thay cho `null` (BE-123 — giao diện đã tự chặn);
> - Grafana mở ra Internet (BE-60), mật khẩu quản trị nằm trong repo backend (BE-96).
>
> Danh sách đầy đủ: [docs/qa-backend-issues.md](../../qa-backend-issues.md), [docs/rag-backend-issues.md](../../rag-backend-issues.md).

| Giới hạn | Ảnh hưởng | Hướng phát triển |
|---|---|---|
| Backend do thành viên khác làm, vẫn còn lỗi vận hành ở trên | Demo trên bản thật có thể gặp lúc org-service ngừng ngắn | Demo chính bằng máy chủ giả; bản thật dùng để chứng minh đã nối |
| Máy chủ giả có thể lệch máy chủ thật | Lỗi hợp đồng chỉ lộ khi nối thật | So kiểu tự động với tài liệu OpenAPI của backend |
| Cụm chạy trên laptop (ngân sách 0đ) | Tắt máy là tắt trang; mỗi doanh nghiệp một cụm CSDL nên thêm doanh nghiệp là cạn tài nguyên (BE-127) | Máy chủ luôn bật miễn phí nếu tìm được; trên máy yếu thì một máy CSDL mỗi doanh nghiệp |

> 💡 **Ví dụ đã xảy ra:** lần kiểm 28/11/2026 phát hiện dòng *hàng đợi chung* thiếu mã đơn, nên nút *Nhận việc* gọi sai đơn. Giao diện **không đổi tên trường cho khớp** — kiểu dữ liệu ở `features/*/types/` là chuẩn, backend sửa phản hồi theo (29/11 đã hết).

### 2. Bảo mật

| Giới hạn | Ảnh hưởng | Hướng phát triển |
|---|---|---|
| CSP còn nới `style-src 'unsafe-inline'` (header bảo mật đã đặt ở nginx từ 29/11/2026 — BE-120 hết) | Lọt XSS thì style lạ vẫn áp được, script lạ thì không | Cấp nonce cho style của antd (`ConfigProvider csp`) — cần máy chủ sinh nonce mỗi lần trả trang |
| Mã đăng nhập (JWT) ở `localStorage`, không có mã làm mới | Nếu lọt XSS thì đọc được mã; hết 8 giờ phải đăng nhập lại | Cookie `HttpOnly` + chống CSRF, hoặc mã ngắn hạn + làm mới |
| Làm sạch ảnh SVG tải lên chỉ có ở máy chủ giả | Phụ thuộc máy chủ thật làm sạch | Máy chủ làm sạch, hoặc chỉ nhận PNG / JPG |

### 3. Kiểm thử và quy trình

| Giới hạn | Hướng phát triển |
|---|---|
| **Chưa có kiểm thử đơn vị** | Vitest cho các hàm thuần: ánh xạ lỗi `resolveErrorAction`, xếp chỗ sơ đồ `layoutFlow` / `layoutTree`, luật trường `checkFieldValue`, kiểm địa chỉ quay về `safeReturnTo`, nhận diện loại tệp `detectType`, tính tương phản `contrastWithWhite` |
| **Chưa có tệp CI trong repo** | Thêm quy trình chạy kiểm kiểu, lint, dựng, e2e; cấu hình CI trong `playwright.config.ts` đã sẵn |
| Chưa kiểm Safari | Phạm vi đã chốt: điện thoại mức cơ bản; thêm project WebKit khi cần |
| e2e chạy tuần tự, toàn bộ hơn một giờ | Tách dữ liệu giả theo từng ca để chạy song song |
| Định dạng Prettier chưa đồng bộ — `npm run format:check` báo 475 tệp lệch cách ngắt dòng (không ảnh hưởng chạy) | Chạy `npm run format` một lần trong một commit riêng rồi đưa lệnh kiểm vào CI |
| Vài script soát (bản dịch, chú thích, so với backend) chạy ở máy phát triển, chưa nằm trong repo | Đưa vào repo để người khác chạy lại được |

### 4. Tính năng và trải nghiệm

| Giới hạn | Lý do | Hướng phát triển |
|---|---|---|
| Màn cấu hình chỉ dành cho máy tính | Phạm vi chốt: giao diện điện thoại mức cơ bản | Thêm bố cục điện thoại khi có nhu cầu |
| Thông báo hỏi lại mỗi 60 giây, không thời gian thực | Giữ hạ tầng đơn giản | SSE hoặc WebSocket |
| PDF xuất ra là ảnh, không bôi chọn chữ được | Giữ dấu tiếng Việt mà không phải nhúng phông | Nhúng phông Unicode vào jsPDF |
| Câu trả lời trợ lý hiện một lần, không chạy từng chữ | Máy chủ phải kiểm trích dẫn xong mới trả | Trả từng đoạn sau khi kiểm |
| Trợ lý ở máy chủ giả chỉ tìm theo từ | Máy chủ giả không gọi mô hình thật | Dùng `rag-service` thật (đã đo bằng Gemini) |
| Gói tải đầu ≈ 383 kB gzip | Lõi antd + khung ứng dụng | Tách thêm theo trang nếu cần |

### 5. Tài liệu đặc tả chưa cập nhật theo mã

Mã đang chạy là bản đúng nhất; vài chỗ tài liệu chưa theo kịp:

| Chỗ lệch | Ở đâu |
|---|---|
| Tài liệu màn hình còn trang *Nâng cấp cấu trúc dữ liệu* (đã gỡ khỏi mã); chưa có trang giới thiệu và trang yêu cầu tư vấn | `docs/02-specification.md` |
| Tài liệu API chưa có các điểm cuối công khai của trang giới thiệu (`/api/public/*`) | `docs/07-api-specification.md` |
| Tài liệu công nghệ ghi phạm vi e2e "6–8 hành trình lõi" — thực tế 238 ca máy tính | `docs/03-tech-stack.md` |

---

## 🗣️ Khuôn trả lời khi bị hỏi điểm yếu

> **Thừa nhận → Lý do → Đã giảm thiểu thế nào → Hướng làm tiếp.** Không đổ lỗi, không nói "chưa kịp" chung chung.

**"Em chưa có unit test à?"**
> Đúng, giao diện chưa có unit test. Nhóm ưu tiên kiểm thử đầu–cuối vì nó kiểm cả chuỗi người dùng thấy — 511 ca trên Edge, gồm chế độ giảm chuyển động và khổ điện thoại. Các logic quan trọng đã tách thành hàm thuần như ánh xạ lỗi, xếp chỗ sơ đồ, kiểm địa chỉ quay về, nên bước tiếp theo là thêm Vitest cho các hàm đó.

**"CSP của em đâu?"**
> CSP đặt ở `nginx.conf` của ảnh giao diện — nhóm backend thêm ngày 29/11/2026 theo đúng nội dung đã thiết kế trong README, cộng nguồn đo lượt truy cập Cloudflare tự chèn. Ngày 30/11 em đi 181 tuyến × 4 vai trên chính bản deploy: không vi phạm nào. Còn nới `style-src 'unsafe-inline'` vì antd chèn style lúc chạy; script lạ vẫn không chạy được. Trong mã, lớp chống XSS chính vẫn là ESLint cấm mọi cách chèn HTML thô và React tự thoát chữ.

**"Sao demo bằng dữ liệu giả?"**
> Cụm máy chủ chạy trên laptop nên có thể tắt bất chợt; demo bằng máy chủ giả để ổn định. Máy chủ giả không phải dữ liệu cứng: nó kiểm mã đăng nhập, quyền, luật nghiệp vụ như máy chủ thật. Giao diện đã chạy với bản deploy thật bằng `npm run dev:http` — em có thể mở cho thầy cô xem.

**"Giao diện điện thoại thì sao?"**
> 21 màn — các màn dùng hằng ngày như đăng nhập, gửi đơn, duyệt đơn, trợ lý, bảng điều khiển, cùng trang giới thiệu và trang thanh toán — chạy từ 360 px và có 35 ca e2e điện thoại. Các màn cấu hình như dựng mẫu đơn, quy trình chỉ dành cho máy tính; hẹp hơn 1280 px thì hiện dải khuyên dùng máy tính nhưng vẫn dùng được.

**"Backend còn lỗi thì phần giao diện có chắc đúng không?"**
> Kiểu dữ liệu ở `features/*/types/` là hợp đồng; lỗi tìm được khi chạy với bản thật được ghi thành danh sách có mã, nhóm backend sửa rồi kiểm lại. Đợt kiểm 30/11 các lỗi của luồng đơn đã hết; còn mở là khởi tạo doanh nghiệp mới trên cụm laptop, thư *Quên mật khẩu*, mốc thanh toán lại của hoá đơn và vài việc vận hành như Grafana công khai.

---

## 📝 5 ý chính để nói

1. Giao diện **hoàn chỉnh**, chạy được cả máy chủ giả lẫn API thật; điểm nghẽn là **việc vận hành phía backend** và **cụm trên laptop**.
2. **Header bảo mật đã đặt** ở nginx của ảnh giao diện (29/11/2026), 0 vi phạm trên bản thật — chỉ còn nới style nội tuyến.
3. **Chưa unit test, chưa CI** — logic đã là hàm thuần, dễ bổ sung.
4. **Màn cấu hình chỉ cho máy tính**; màn dùng hằng ngày chạy trên điện thoại.
5. Chỗ **tài liệu chưa theo kịp mã** đều đã liệt kê; mã là bản đúng nhất.

## 📂 Nguồn

- Danh sách lỗi gửi backend: [docs/qa-backend-issues.md](../../qa-backend-issues.md), [docs/rag-backend-issues.md](../../rag-backend-issues.md)
- Header bảo mật: thiết kế ở [README.md](../../../sflow-frontend/README.md), đặt ở [nginx.conf](../../../sflow-frontend/nginx.conf)
- Kiểm thử: [playwright.config.ts](../../../sflow-frontend/playwright.config.ts), [e2e/mobile/](../../../sflow-frontend/e2e/mobile)
- Cửa vào (repo backend, chỉ đọc): [infra/apps/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps>)
