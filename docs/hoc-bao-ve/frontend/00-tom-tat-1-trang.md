# Tóm tắt 1 trang — Frontend SFLOW

> Đọc lại ngay trước khi vào phòng bảo vệ. Mỗi dòng có chương để mở khi cần.

## 10 ý phải nói

1. **SPA React 18 + TypeScript strict**, tổ chức theo nhóm chức năng; luồng một chiều **Trang → Hook → Cổng → Bộ điều hợp**. (03, 04)
2. **Hai chế độ chạy bằng một biến**: máy chủ giả trong trình duyệt hoặc API thật; `selectAdapter` là chỗ duy nhất chọn, bản production cấm chế độ giả. (04, 11, 17)
3. **Dữ liệu máy chủ ở TanStack Query, phiên ở Zustand** — không Redux; thao tác ghi qua `useAppMutation` chặn bấm đúp. (05)
4. **Lỗi đi một đường**: bộ chặn phản hồi → hàm thuần quyết định → bộ xử lý → hiển thị; trang không viết `try/catch`. (06)
5. **JWT chỉ mang danh tính** (`sub`, `tenant`, `exp`); quyền tra ở máy chủ mỗi yêu cầu → gỡ quyền có hiệu lực ngay. (07)
6. **Một nguồn danh mục màn** `screens.ts` + ba lớp chặn tuyến: đăng nhập → mô-đun trong gói → quyền. Chặn ở giao diện **chỉ để trải nghiệm**, máy chủ trả 403. (08)
7. **Cô lập phía trình duyệt**: mã doanh nghiệp sau đăng nhập lấy từ JWT; đổi doanh nghiệp thì **dọn bộ đệm trước khi ghi mã mới** — có ca e2e chứng minh. (07, 09, 16)
8. **Doanh nghiệp tự tuỳ biến**: logo, màu (kiểm tương phản), mẫu đơn kéo thả có phiên bản, quy trình có điều kiện bỏ qua bước và hai chiều phân công. (09, 10-1, 10-2)
9. **Đơn từ theo máy chủ**: nút hiện theo `allowedActions`, xung đột bằng `version` → 409 → nạp lại; trợ lý hiện trích dẫn `[n]` mở đúng nguồn. (10-4, 10-5)
10. **511 ca e2e** trên trình duyệt thật (thường, giảm chuyển động, điện thoại) và đã chạy với backend thật `sflow.io.vn`. (16)

## 15 con số phải nhớ

| | |
|---|---|
| Danh mục màn | **65** mục (64 trang + 1 khung) + trang chặn lần đăng nhập đầu |
| Popup | **28** |
| Màn dùng trên điện thoại | **21**, từ **360 px** |
| Quyền / câu báo | **37** / **116** |
| Nhóm chức năng | **10** |
| Tệp dịch | **2** ngôn ngữ × **10** tệp; **3** tệp tiếng Việt nạp sẵn |
| Ca e2e | **511** = 238 × 2 + 35; **784** khi thêm Firefox |
| Gói tải đầu | **≈ 383 kB** gzip JS + 36 kB CSS |
| Gom antd một khối (đã đo, bỏ) | 385 → **499 kB** |
| Đo tải đọc (k6, 50 người ảo) | p95 **144 ms**, 0 % lỗi |
| Đo tải ghi (k6, 5 người ảo) | 0 % lỗi, gửi đơn p95 **192–252 ms** |
| Mã đăng nhập sống | **8 giờ**, không có mã làm mới |
| Hỏi vòng | thông báo **60 s** · kho tri thức **5 s** · khởi tạo doanh nghiệp **1 s** (chỉ khi còn việc) |
| Bộ đệm truy vấn | cũ sau **30 s**; thử lại **1 lần** khi mất mạng / lỗi 5xx |
| Tương phản tối thiểu | **4,5** (màu mặc định `#C8102E` đạt 5,88) |

## 5 câu hỏi khó nhất + ý trả lời

| Câu | Ý chính |
|---|---|
| Sửa mã doanh nghiệp trên địa chỉ có xem được dữ liệu người khác? | Không: lớp chặn so mã phiên với địa chỉ; máy chủ lấy doanh nghiệp từ JWT, mở đúng CSDL trong mã. (08, 09) |
| Ẩn nút có phải là phân quyền? | Không: chỉ trải nghiệm; máy chủ kiểm mọi điểm cuối, trả 403; giao diện gặp 403 thì nạp lại quyền. (08) |
| JWT ở `localStorage` có an toàn không? | Không bị CSRF vì gửi bằng header; rủi ro là XSS → cấm HTML thô bằng ESLint, React tự thoát chữ; CSP đặt ở nginx của ảnh giao diện, kiểm trên bản thật không vi phạm. (07, 15) |
| Demo bằng dữ liệu giả thì chứng minh được gì? | Máy chủ giả mô phỏng luật (mật khẩu, quyền, gói, khoá lạc quan, mỗi doanh nghiệp một vùng); giao diện đã chạy với bản thật 181 tuyến × 4 vai. (11, 16) |
| Hai người cùng duyệt một đơn? | Gửi kèm `version`; người sau nhận 409, giao diện nạp lại và báo ai vừa xử lý — không ghi đè. (10-4) |

## 3 điểm yếu + cách trả lời

| Điểm yếu | Thừa nhận → lý do → hướng sửa |
|---|---|
| Chưa có unit test và CI | Ưu tiên e2e vì kiểm cả chuỗi người dùng thấy → logic đã là hàm thuần → thêm Vitest + quy trình CI |
| Cụm máy chủ chạy trên laptop | Ngân sách 0đ, mỗi doanh nghiệp một cụm CSDL → máy cạn tài nguyên: org-service thỉnh thoảng ngừng (BE-106), khởi tạo doanh nghiệp mới hết giờ (BE-127, nghi do thiếu CPU / RAM) → demo bằng máy chủ giả để ổn định; hướng: máy chủ luôn bật |
| Màn cấu hình chỉ cho máy tính | Phạm vi chốt điện thoại mức cơ bản → màn dùng hằng ngày đã chạy trên điện thoại → thêm bố cục hẹp cho màn cấu hình khi cần |

## Một câu kết

> *"Giao diện SFLOW không tự quyết điều gì quan trọng: quyền, thao tác được phép và doanh nghiệp đều do máy chủ nói; phần giao diện bảo đảm hiện đúng, không lẫn dữ liệu giữa doanh nghiệp và có 511 ca kiểm thử chứng minh."*
