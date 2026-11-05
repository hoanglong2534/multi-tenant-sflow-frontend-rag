# DANH MỤC CÔNG NGHỆ FRONTEND

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Danh mục công nghệ frontend (Frontend Technology Catalog) — TEC-MTA-01 |
| **Phiên bản** | v1.0 |
| **Ngày** | 13/10/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Mỗi công nghệ mà mã `sflow-frontend/` thật sự dùng — thư viện, API của trình duyệt, tính năng CSS, công cụ kiểm thử — được ghi một mục gồm: **tên · công dụng · cách dùng trong dự án** (tệp nào, gọi API nào, quy tắc gì). Lý do *chọn* công nghệ vẫn thuộc `03-tech-stack.md`; tài liệu này trả lời *đang dùng nó ở đâu và như thế nào*.
>
> **Hiện có.** Nhóm 1 — Chuyển động (§2 → §4). Nhóm 2 — Dữ liệu, định dạng và tệp (§5), từ lô L01. Nhóm 3 — Kéo thả và sơ đồ (§6), từ lô L05. Nhóm 4 — Biểu đồ (§7), từ lô L11, mở rộng ở lô báo cáo L13. Nhóm 5 — Giao diện đáp ứng (§8), từ lô điện thoại P00. Nhóm khác được thêm khi lô màn hình đưa công nghệ đó vào mã (§9).
>
> **Cách đọc.** Tra nhanh ở bảng tổng hợp §1. Chi tiết từng công nghệ ở §2 → §5. Hiệu ứng `HU-xx` được nói tới ở đây đặc tả trong `motion-language.md`.

---

## MỤC LỤC

1. [Bảng tổng hợp](#1-bảng-tổng-hợp)
2. [Chuyển động — thư viện và API đang dùng](#2-chuyển-động--thư-viện-và-api-đang-dùng)
3. [Chuyển động — công cụ kiểm thử](#3-chuyển-động--công-cụ-kiểm-thử)
4. [Chuyển động — đã xét, không dùng](#4-chuyển-động--đã-xét-không-dùng)
5. [Dữ liệu, định dạng và tệp](#5-dữ-liệu-định-dạng-và-tệp)
6. [Kéo thả và sơ đồ](#6-kéo-thả-và-sơ-đồ)
7. [Biểu đồ](#7-biểu-đồ)
8. [Giao diện đáp ứng](#8-giao-diện-đáp-ứng)
9. [Đóng gói và chạy với máy chủ thật](#9-đóng-gói-và-chạy-với-máy-chủ-thật)
10. [Cách thêm một công nghệ vào danh mục](#10-cách-thêm-một-công-nghệ-vào-danh-mục)

---

# 1. Bảng tổng hợp

Trạng thái: **Đang dùng** — có trong mã đang chạy · **Đã cài, chờ dùng** — đã cài và dựng khung, chưa thành phần nào gọi · **Không dùng** — đã xét và loại.

| # | Tên | Loại | Công dụng một dòng | Trạng thái |
|---|---|---|---|---|
| 1 | Motion (`motion`) | Thư viện JavaScript | Hoạt cảnh khai báo trong React: vào/ra, sắp xếp lại, đếm số, chuỗi nhiều đoạn | Đang dùng — HU-05 (`animate`, `inView`); HU-07 (`m`, `AnimatePresence`, `layout`); HU-11 (`useAnimate`, dòng thời gian nhiều đoạn) |
| 2 | View Transitions API | API trình duyệt | Chuyển màn mượt giữa hai trạng thái giao diện; một phần tử bay từ chỗ cũ tới chỗ mới | Đang dùng — HU-01, HU-02 |
| 3 | CSS Animations và Transitions | CSS | Hoạt cảnh khai báo bằng `@keyframes` và `transition` | Đang dùng — HU-01, HU-03, HU-04, HU-08, HU-09, HU-10, HU-12 |
| 4 | CSS Scroll-driven Animations | CSS | Gắn hoạt cảnh vào vị trí cuộn, không cần JavaScript | Đang dùng — HU-10 |
| 5 | `backdrop-filter` | CSS | Làm mờ nội dung phía sau một phần tử (kính mờ) | Đang dùng — HU-10 |
| 6 | Media query ưu tiên người dùng | CSS + JS | Đọc cài đặt giảm chuyển động, giảm trong suốt, có chuột thật | Đang dùng — có chuột thật: hiệu ứng rê chuột HU-12 |
| 7 | Biến CSS ghi từ JavaScript | Kỹ thuật | Đưa token chuyển động sang CSS mà không viết số lần hai | Đang dùng |
| 8 | `requestAnimationFrame` | API trình duyệt | Gộp việc theo khung hình | Đang dùng |
| 9 | Token chuyển động của Ant Design | Cấu hình thư viện | Cho modal, dropdown, menu của antd chạy cùng nhịp | Đang dùng |
| 10 | Playwright | Công cụ kiểm thử | Kiểm hành vi chuyển động, giả lập giảm chuyển động, chạy Firefox | Đang dùng |
| 11 | Lighthouse | Công cụ đo | Đo hiệu năng lần tải trang, phát hiện xô lệch bố cục | Dùng khi cần, không cài vào dự án |
| 59 | knip | Công cụ dọn mã | Tìm tệp, export, gói thư viện không ai dùng | Dùng khi cần, không cài vào dự án (§3.3) |
| 60 | jscpd | Công cụ dọn mã | Tìm đoạn mã lặp giữa các tệp | Dùng khi cần, không cài vào dự án (§3.4) |
| 12 | GSAP | Thư viện JavaScript | — | Không dùng |
| 13 | Lenis | Thư viện JavaScript | — | Không dùng |
| 14 | Three.js / OGL (WebGL) | Thư viện JavaScript | — | Không dùng |
| 15 | Hỏi vòng bằng TanStack Query | Cấu hình thư viện | Cập nhật số thông báo chưa đọc mỗi 60 giây, tiến trình khởi tạo doanh nghiệp mỗi giây, không kênh thời gian thực | Đang dùng — chuông SCR-08, SCR-14, SCR-15-M2 |
| 16 | Thành phần dữ liệu của Ant Design | Thư viện React | Bảng phân trang ở máy chủ, chọn ngày và tháng, bảng thả xuống, huy hiệu số, bước, thẻ tab, thanh tiến độ, ô nhập số tiền | Đang dùng — SCR-07, SCR-38, chuông, SCR-11 → 16 |
| 17 | Day.js (`dayjs`) | Thư viện JavaScript | Kiểu ngày của ô chọn ngày antd, tính khoảng 12 tháng | Đang dùng — SCR-38 |
| 18 | `Intl` — định dạng ngày, giờ, số | API trình duyệt | Giờ Việt Nam, "5 phút trước", số và tiền theo ngôn ngữ giao diện | Đang dùng |
| 19 | Blob và `URL.createObjectURL` | API trình duyệt | Lưu tệp xuất từ máy chủ về máy người dùng | Đang dùng — xuất tệp SCR-38 |
| 20 | CSS `color-mix()` | CSS | Pha loãng màu chủ đạo của tenant làm nền nhạt | Đang dùng — dòng thông báo chưa đọc |
| 21 | jsPDF (`jspdf`) + html2canvas | Thư viện JavaScript | Sinh tệp PDF, PNG ngay ở trình duyệt từ một khối giao diện | Đang dùng — tải hoá đơn PDF ở SCR-19, 20, 66; xuất sơ đồ tổ chức PNG, PDF nhiều trang ở SCR-31 |
| 22 | Clipboard API (`navigator.clipboard`) | API trình duyệt | Ghi một chuỗi vào bộ nhớ tạm của hệ điều hành | Đang dùng — sao chép liên kết thanh toán ở SCR-18 |
| 23 | `File`, `FormData` | API trình duyệt | Giữ tệp người dùng chọn và gửi lên máy chủ dạng `multipart/form-data` | Đang dùng — tệp bản sao ở SCR-23, logo ở SCR-37 |
| 24 | Web Crypto (`crypto.getRandomValues`, `crypto.randomUUID`) | API trình duyệt | Số ngẫu nhiên an toàn: sinh mật khẩu ban đầu, mã định danh | Đang dùng — SCR-25; mock dùng sinh mã lần nâng cấp |
| 25 | `performance.now()` | API trình duyệt | Đo thời gian chính xác tới phần nghìn giây | Đang dùng — thời gian chạy phép thử SCR-28 |
| 26 | `FileReader`, `Image`, `DOMParser` | API trình duyệt | Đọc kích thước ảnh và nội dung ảnh trước khi tải lên; làm sạch tệp SVG | Đang dùng — logo SCR-37 |
| 27 | Độ tương phản màu theo WCAG | Công thức, không thư viện | Đo màu chủ đạo có đọc được với chữ trắng không | Đang dùng — SCR-37 |
| 28 | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`) | Thư viện React | Kéo thả sắp xếp lại danh sách, có hỗ trợ bàn phím; kéo một mục từ danh sách này thả vào danh sách khác | Đang dùng — đổi thứ tự cấp SCR-30, bước SCR-46, lĩnh vực SCR-39; kéo kiểu trường vào bố cục và đổi thứ tự trường SCR-42 |
| 29 | Kéo thả của antd Tree (HTML Drag and Drop) | Thư viện React + API trình duyệt | Kéo một nút cây thả lên nút khác | Đang dùng — đổi đơn vị cha SCR-31 |
| 30 | Sơ đồ cây vẽ bằng HTML + SVG | Kỹ thuật, không thư viện | Xếp chỗ và vẽ sơ đồ cây trên–xuống để xuất ảnh | Đang dùng — xuất sơ đồ tổ chức SCR-31 |
| 31 | dagre | Thư viện JavaScript | Xếp chỗ đồ thị có hướng | Không dùng — đã gỡ khỏi `package.json` (§6.6) |
| 32 | Sơ đồ dòng chảy dọc vẽ bằng HTML + SVG | Kỹ thuật, không thư viện | Vẽ sơ đồ quy trình tự sinh: ô bước, hình thoi điều kiện, đường vòng bỏ qua bước | Đang dùng — SCR-49 |
| 33 | Pointer Events (`setPointerCapture`) | API trình duyệt | Kéo khung nhìn sơ đồ bằng chuột, bút, cảm ứng chung một đường xử lý | Đang dùng — thu phóng, kéo sơ đồ SCR-49 |
| 34 | React Flow (`@xyflow/react`) | Thư viện React | Canvas sơ đồ có thu phóng, kéo, bản đồ thu nhỏ | Không dùng — đã gỡ khỏi `package.json` (§6.6) |
| 35 | Biểu mẫu động dựng từ cấu hình (antd `Form` + bộ kiểm tự viết) | Kỹ thuật, không thư viện | Dựng ô nhập và luật kiểm từ danh sách trường do quản trị doanh nghiệp tự khai | Đang dùng — xem trước mẫu đơn SCR-43, khối thử ở SCR-42, soạn đơn SCR-52 |
| 36 | IndexedDB | API trình duyệt | Kho dữ liệu lớn trong trình duyệt — giữ nội dung tệp đính kèm của dữ liệu mock | Đang dùng — chỉ chế độ mock (tệp đính kèm SCR-52, 54) |
| 37 | Phím tắt bàn phím toàn cục (`keydown`) | API trình duyệt | Ctrl+K / ⌘K đưa con trỏ vào ô tìm mã đơn ở thanh trên | Đang dùng — thanh trên khu doanh nghiệp |
| 38 | Nhận diện loại tệp theo nội dung (`Blob.arrayBuffer`, `TextDecoder`) | API trình duyệt | Xác định tệp là PDF, DOCX, XLSX hay chữ thuần theo byte đầu tệp, không theo đuôi; đếm trang PDF | Đang dùng — tải tài liệu tri thức SCR-62 |
| 39 | Tiến trình tải lên (`onUploadProgress` của Axios) | Cấu hình thư viện | Phần trăm đã gửi của từng tệp trong lúc tải lên | Đang dùng — SCR-62 |
| 40 | Recharts (`recharts`) | Thư viện React | Biểu đồ cột, đường, tròn khai báo bằng thành phần React, vẽ SVG | Đang dùng — lượt hỏi theo ngày SCR-69; doanh thu theo tháng, doanh nghiệp theo gói SCR-10, 26; tăng trưởng bốn chuỗi SCR-27 |
| 41 | Tải theo lô bằng TanStack Query (`useInfiniteQuery`) | Cấu hình thư viện | Tải 50 tin nhắn gần nhất, cuộn lên thì tải lô cũ hơn | Đang dùng — SCR-64 |
| 42 | Mở PDF đúng trang (`window.open` + Blob URL + `#page=`) | API trình duyệt | Mở tệp gốc ở thẻ mới, nhảy tới trang chứa đoạn được trích | Đang dùng — popup nguồn SCR-64-M1 |
| 43 | `KeyboardEvent.isComposing` | API trình duyệt | Enter để gửi nhưng không gửi khi bộ gõ tiếng Việt đang ghép chữ | Đang dùng — ô nhập câu hỏi SCR-64 |
| 44 | Hiển thị định dạng cơ bản tự dựng | Kỹ thuật, không thư viện | Đậm, danh sách, bảng, dấu trích dẫn, mã đơn trong câu trả lời — dựng thành phần React, không chèn HTML | Đang dùng — SCR-64 |
| 45 | react-markdown, marked | Thư viện JavaScript | — | Không dùng (§5.22) |
| 46 | Biểu đồ thanh ngang dựng bằng HTML | Kỹ thuật, không thư viện | Danh sách thanh ngang bấm được bằng chuột và bàn phím — mỗi dòng là một nút thật | Đang dùng — theo đơn vị, theo lĩnh vực SCR-59; phân bố thời gian xử lý SCR-60 |
| 47 | Bảng màu biểu đồ kiểm phân biệt màu | Kỹ thuật, không thư viện | Bốn màu chuỗi theo thứ tự cố định, đã kiểm người mù màu vẫn phân biệt được | Đang dùng — mọi biểu đồ nhiều chuỗi, biểu đồ tròn |
| 48 | React Router 7 (`react-router`) — chế độ khai báo | Thư viện React | Ánh xạ địa chỉ trang sang màn, đọc tham số trên địa chỉ, chuyển hướng | Đang dùng — mọi màn |
| 49 | Intersection Observer (qua `inView` của Motion) | API trình duyệt | Biết khi nào một phần tử lọt vào khung nhìn, không cần nghe sự kiện cuộn | Đang dùng — HU-05 số đếm |
| 50 | Hàm tính trong CSS (`calc()`, `min()`) + biến CSS đặt theo phần tử | CSS | Tính độ trễ lệch nhịp của từng từ ngay trong CSS, có trần tổng | Đang dùng — HU-04 tiêu đề tách từ; HU-12 khoảng nhấc thẻ |
| 51 | Web Animations API (`Element.animate`) | API trình duyệt | Chạy một hoạt cảnh khung hình từ JavaScript, không cần lớp CSS | Đang dùng — HU-12 ô nhập lỗi rung; HU-06 hiện lệch nhịp; nhãn trường bay từ bảng chọn sang mẫu đơn ở demo trang giới thiệu (§5.33) |
| 52 | `MutationObserver` | API trình duyệt | Báo khi thuộc tính, nút con của DOM đổi — ở đây là lớp trạng thái lỗi của ô antd | Đang dùng — HU-12 ô nhập lỗi rung; bộ kiểm e2e tầng 2 |
| 53 | Bộ chọn `:focus-visible`, `:has()` | CSS | Chỉ vẽ vòng focus khi đi bằng bàn phím; thẻ phản hồi khi một phần tử bên trong nó đang được focus | Đang dùng — HU-12 thẻ, liên kết |
| 54 | Ngữ cảnh xếp chồng (`isolation: isolate` + `z-index` âm) | Kỹ thuật CSS | Đặt lớp màu, lớp bóng của phần giả `::before`/`::after` nằm dưới chữ mà không cần thẻ bọc | Đang dùng — HU-12 thẻ nhấc lên |
| 55 | Vẽ nét SVG (`pathLength`, `stroke-dasharray`, `stroke-dashoffset`) | SVG + CSS | Đường SVG tự vẽ dần từ đầu tới cuối | Đang dùng — HU-08 hình minh hoạ đăng nhập, dấu tích thành công, trạng thái rỗng, sơ đồ quy trình SCR-49 |
| 56 | Hoạt cảnh `clip-path: inset()` | CSS | Hé lộ một khối sau khung cắt mà không đổi bố cục | Đang dùng — HU-09 hình minh hoạ đăng nhập, logo xem trước SCR-37 |
| 57 | `React.lazy` + `Suspense` cho một thành phần | Thư viện React | Tải mã của một thành phần khi nó hiện lần đầu, trong lúc tải hiện bản tĩnh | Đang dùng — danh sách thông báo trong bảng thả xuống của chuông (giữ Motion ngoài gói tải đầu) |
| 58 | Plugin Vite chặn địa chỉ của máy chủ dev (`configureServer`) | Cấu hình công cụ dựng | Từ chối `/__open-in-editor` của máy chủ dev — đường chạm lỗ hổng chạy lệnh của gói `launch-editor` | Đang dùng — `vite.config.ts` |
| 59 | `window.matchMedia` + `useSyncExternalStore` | API trình duyệt + React | Biết khổ màn đang xem (điện thoại, hẹp hơn khổ máy tính) và vẽ lại ngay khi xoay máy hay kéo cửa sổ | Đang dùng — `hooks/useViewport.ts` |
| 60 | Token `controlHeight` của antd theo khổ màn | Cấu hình thư viện | Nút, ô nhập, nút chuyển trang cao 44 px trên điện thoại để chạm bằng ngón tay; khối kết quả (`Result`) thu nhỏ tiêu đề, biểu tượng | Đang dùng — `lib/theme/tenantTheme.ts` |
| 61 | Ngăn kéo antd (`Drawer`) cho điện thoại | Thư viện React | Gom phần không vừa màn hẹp vào ngăn kéo: bộ lọc (trượt lên), ô tìm mã đơn (trượt xuống), bảng thông báo (toàn bề rộng) | Đang dùng — `FilterBar`, `TopBar`, `NotificationBell` |
| 62 | Đơn vị `dvh` | Tính năng CSS | Chiều cao theo khung nhìn thật của điện thoại (không tính thanh địa chỉ đang hiện) | Đang dùng — ngăn kéo bộ lọc, popup toàn màn, trang hỏi đáp cao trọn màn (SCR-64) |
| 63 | Giả lập điện thoại của Playwright | Công cụ kiểm thử | Chạy ca kiểm ở khổ điện thoại, chạm bằng `tap()`, đổi khổ 360 / 390 / 768 px giữa ca | Đang dùng — project `edge-phone`, `e2e/mobile/` |
| 64 | Cột bảng antd theo khổ màn (`responsive`, `showHeader`, `tableLayout`) | Thư viện React | Ẩn cột phụ trên điện thoại; danh sách đổi thành một cột thẻ, ẩn tiêu đề cột; bảng cố định bề rộng để chữ cắt "…" không đẩy bảng tràn màn | Đang dùng — tệp đính kèm SCR-54, danh sách đơn SCR-53, lịch sử hỏi đáp SCR-68 |
| 65 | Thanh nút neo đáy (`position: fixed` + `env(safe-area-inset-bottom)` + `ResizeObserver`) | CSS + API trình duyệt | Nút gửi đơn, duyệt đơn luôn ở mép dưới màn điện thoại; chừa vạch an toàn của máy có tai thỏ; chừa chỗ cuối trang đúng bằng chiều cao thanh | Đang dùng — `components/page/PhoneStickyBar.tsx` (SCR-52, 54, 55) |
| 66 | Popup antd phủ trọn màn (`width`, `style`, `styles` của `Modal`) | Thư viện React | Popup xử lý đơn trên điện thoại chiếm cả màn, thân popup tự cuộn | Đang dùng — `components/modal/usePhoneModalProps.ts` |
| 67 | Ô chọn cách sắp xếp thay tiêu đề cột | Thư viện React (`Select`) | Sắp danh sách khi bảng ẩn tiêu đề cột trên điện thoại | Đang dùng — `components/data-table/PhoneSortSelect.tsx` (SCR-53) |
| 68 | Lưới antd theo mốc khổ màn (`Col xs / sm / md / lg`) | Thư viện React | Thẻ số, khối danh sách tự xếp lại theo bề rộng màn: hai thẻ một hàng trên điện thoại, đủ hàng trên máy tính | Đang dùng — bảng điều khiển doanh nghiệp SCR-29 |
| 69 | Cuộn để tải thêm (`IntersectionObserver` + `useInfiniteQuery`) | API trình duyệt + thư viện | Danh sách trên điện thoại tự tải lô kế khi cuộn gần cuối, thay thanh phân trang | Đang dùng — `hooks/useLoadMoreOnScroll.ts`, lịch sử hỏi đáp SCR-68 |
| 70 | Phân trang gọn của antd (`Pagination simple`) | Thư viện React | Trên điện thoại thanh phân trang thu còn "‹ 2 / 9 ›" để vừa một hàng với nút 44 px | Đang dùng — `ServerTable`, thông báo SCR-07, đề nghị SCR-56, hàng đợi SCR-58 |
| 71 | Bảng cuộn trong khung (`scroll.x: 'max-content'` của `Table`) | Thư viện React | Hẹp hơn 1280 px, bảng nhiều cột tự cuộn ngang trong khung thay vì kéo cả trang cuộn ngang | Đang dùng — `components/data-table/ServerTable.tsx` |
| 72 | Nạp bản dịch theo ngôn ngữ (`import.meta.glob` + `addResourceBundle` của i18next) | Cấu hình công cụ dựng + thư viện | Bản dịch tiếng Anh tách thành khối riêng, chỉ tải khi có người chọn tiếng Anh — gói tải đầu nhẹ đi | Đang dùng — `lib/i18n/i18n.ts`, `lib/i18n/languageSync.ts` |
| 76 | write-excel-file, read-excel-file | Thư viện JavaScript | Dựng tệp `.xlsx` thật ở trình duyệt (tiêu đề đậm, cố định, cột rộng theo nội dung); mock đọc `.xlsx` tải lên | Đang dùng — `lib/export/xlsx.ts`, mock xuất tệp, nhập nhân viên (§5.26) |
| 77 | Menu antd nhiều dòng (CSS ghi đè) | CSS | Mục menu thanh bên tên dài xuống dòng thay vì bị cắt "…" | Đang dùng — `lib/theme/layout.css`, `Sidebar.tsx` (§5.27) |
| 78 | `sessionStorage` + sự kiện `storage` — mỗi thẻ một phiên ở chế độ mock | API trình duyệt | Mở nhiều thẻ trong cùng cửa sổ, mỗi thẻ đăng nhập một tài khoản, dùng chung dữ liệu giả; thẻ khác ghi thì thẻ này biết dữ liệu đã cũ | Đang dùng — `lib/store/token.ts`, `testing/mocks/db.ts`, `testing/mocks/debugProbe.ts` (§5.28) |
| 80 | Ô bẫy chống máy gửi tự động + `Element.scrollIntoView` | Kỹ thuật + API trình duyệt | Form công khai không cần CAPTCHA vẫn lọc phần lớn máy gửi tự động; nút trên trang giới thiệu cuộn mượt tới bảng giá, form | Đang dùng — trang giới thiệu `features/platform/pages/LandingPage.tsx`, `components/landing/ContactRequestForm.tsx` (§5.30) |
| 81 | Tự tải lại trang khi tệp mã cũ mất sau deploy (`navigator.onLine`, `sessionStorage`, `location.reload`) | API trình duyệt | Người đang mở thẻ cũ bấm sang màn chưa từng mở sau khi có bản mới thì trang tự tải lại một lần thay vì kẹt ở "Không tải được dữ liệu" | Đang dùng — `utils/route/chunkLoadError.ts`, `routes/lazyPage.ts`, `components/feedback/ErrorBoundary.tsx` (§5.31) |
| 82 | `IntersectionObserver` gọi trực tiếp + Page Visibility API (`document.visibilityState`) | API trình duyệt | Demo trên trang giới thiệu chỉ tự chạy khi đang trên màn và thẻ trình duyệt đang mở; thanh nút nổi trên điện thoại ẩn khi phần mở đầu hoặc form tư vấn đang hiện | Đang dùng — `landing/demo/useDemoPlayer.ts`, `landing/MobileCtaBar.tsx` (§5.32) |
| 83 | Demo sản phẩm dựng bằng React + CSS (kịch bản theo nhịp, hình bay bằng `Element.animate`, biểu đồ HTML/SVG) | Kỹ thuật | Sáu cảnh mô phỏng sản phẩm tự chạy, bấm được, không gọi máy chủ, không nạp thêm thư viện | Đang dùng — `features/platform/components/landing/demo/` (§5.33) |
| 84 | Luôn gửi lời gọi khi mất mạng (`networkMode: 'always'` của TanStack Query) | Cấu hình thư viện | Mất mạng thì báo lỗi ngay thay vì nút quay mãi rồi tự gửi khi có mạng lại | Đang dùng — `lib/query/queryClient.ts` (§5.34) |
| 79 | Tải lại khi quay lại thẻ (`refetchOnWindowFocus: 'always'` của TanStack Query) | Cấu hình thư viện | Danh sách đơn, chi tiết đơn, việc chờ, đề nghị, danh mục mẫu đơn tải lại ngay khi người dùng quay lại thẻ hoặc cửa sổ | Đang dùng — `REFRESH_ON_RETURN` ở `lib/query/queryClient.ts` (§5.29) |
| 73 | Docker hai tầng (`node:22-alpine` → `nginx:stable-alpine`) | Công cụ | Ảnh chạy thật của giao diện cho cụm K3s | Đang dùng — `Dockerfile`, `.dockerignore` (§9.1) |
| 74 | nginx `try_files` cho ứng dụng một trang | Cấu hình máy chủ web | Địa chỉ sâu vẫn ra ứng dụng; đệm tệp tĩnh 7 ngày, `index.html` không đệm | Đang dùng — `nginx.conf` (§9.2) |
| 75 | Chế độ chạy của Vite (`vite --mode http`) | Cấu hình công cụ dựng | Máy chủ dev gọi máy chủ thật qua proxy | Đang dùng — `npm run dev:http`, `vite.config.ts` (§9.3) |

---

# 2. Chuyển động — thư viện và API đang dùng

## 2.1. Motion

| | |
|---|---|
| **Tên gói** | `motion` 13.4.4 — tên cũ Framer Motion. `package.json` mục `overrides` ghim gói con: `framer-motion` 13.4.4, `motion-dom` 13.4.4, `motion-utils` 13.3.0 |
| **Giấy phép** | MIT, miễn phí |
| **Công dụng** | Hoạt cảnh khai báo cho React: phần tử xuất hiện và biến mất (`AnimatePresence`), tự hoạt cảnh khi bố cục đổi (`layout`, `layoutId`), hoạt cảnh theo thời gian cho số và phần tử (`animate`), lệch nhịp (`stagger`), vẽ nét SVG (`pathLength`). Tự bỏ phần dịch chuyển khi người xem bật giảm chuyển động |
| **Cách dùng trong dự án** | Chỉ thư mục `src/components/motion/` được import thư viện này (ESLint chặn mọi chỗ khác). Mọi thành phần dùng Motion bọc trong `<MotionScope>` (`components/motion/MotionScope.tsx`), gồm hai lớp: `LazyMotion` tải lười bộ tính năng `domMax` (`lib/motion/core/features.ts`) và `MotionConfig` đặt giảm chuyển động + nhịp mặc định `ui`. Bên trong dùng `m.div`, `m.span`…, không dùng `motion.div` (ESLint chặn) |
| **API đang gọi** | **Bản cho DOM** (`import { animate, inView } from 'motion'`) ở `components/motion/CountUp.tsx` (HU-05): `animate(0, value, { duration, ease, onUpdate, onComplete })` chạy một giá trị số từ 0 lên giá trị thật, mỗi khung hình gọi `onUpdate` để vẽ lại số đã định dạng; trả bộ điều khiển có `.stop()` (gọi trong hàm dọn của `useLayoutEffect`). `inView(element, callback)` gọi `callback` khi phần tử lọt vào khung nhìn, trả hàm thôi theo dõi. Bản cho DOM không đọc `MotionConfig` nên `CountUp` không bọc `MotionScope` — tự đọc `useReducedMotion()`, thời lượng `motionSeconds('reveal')`, đường cong `motionEase.out`. **Phần React** ở `components/motion/AnimatedList.tsx` (HU-07, bọc `MotionScope`): `AnimatePresence initial={false} mode="popLayout"` quanh các `m.div` — mục mới `initial={{ opacity: 0, y: 8 }}` → `animate={{ opacity: 1, y: 0 }}`, mục bị bớt `exit={{ opacity: 0 }}` (chế độ `popLayout` tách mục đang mờ đi khỏi dòng chảy để mục còn lại trượt ngay), `layout="position"` cho mục còn lại trượt về chỗ mới (chỉ dời vị trí, không co giãn — chữ không méo; khung hội thoại dùng `layout={false}`). **`useAnimate`** ở `components/motion/StepSequence.tsx` (HU-11): `const [scope, animate] = useAnimate()` — `animate([[bộ chọn, khung, { duration, ease, at }], …])` chạy một **chuỗi** nhiều đoạn trên các phần tử bên trong `scope` theo một dòng thời gian (`at: '<'` = bắt đầu cùng lúc đoạn trước); trả bộ điều khiển, đổi bước thì `stop()`. Áp tức thì bằng `animate(bộ chọn, khung, { duration: 0 })`. `useAnimate` không cần `LazyMotion` và không đọc `MotionConfig` — `StepSequence` tự đọc giảm chuyển động |
| **Gói** | Thư viện chỉ vào các khối tải lười của màn có ô số, danh sách tự sắp xếp, hoạt cảnh theo bước — không vào khối tải đầu và không vào màn đăng nhập. Chuông thông báo nằm trong khung ứng dụng (khối tải đầu) nên nạp danh sách tự sắp xếp qua `LazyAnimatedList` (§2.18). Đo 21/10/2026: khối chính 347,7 kB gzip (trước tầng 3, 4: 346,8 kB) |
| **Không dùng** | `stagger()` của Motion cho HU-06 — Web Animations API làm được với vài dòng (§2.12) mà không kéo thư viện vào màn chỉ cần lệch nhịp; `pathLength` của Motion cho HU-08 — vẽ nét bằng CSS (§2.16) để màn đăng nhập không nạp Motion |
| **Lưu ý** | Bọc cả ứng dụng bằng Motion từng làm gói tải đầu nặng thêm 16,8 kB gzip — đã bỏ (`motion-language.md` §8). `complete()` của bộ điều khiển ghi giá trị cuối một nhịp sau — gọi sau khi đã áp lại trạng thái thì bị đè; dừng bằng `stop()` (`motion-language.md` §8) |
| **Tài liệu** | https://motion.dev/docs |

## 2.2. View Transitions API

| | |
|---|---|
| **Loại** | API của trình duyệt, không cần cài |
| **Công dụng** | Trình duyệt chụp giao diện cũ, cho mã cập nhật giao diện, rồi tự hoạt cảnh từ ảnh cũ sang giao diện mới. Phần tử mang `view-transition-name` được hoạt cảnh riêng |
| **Hỗ trợ** | Chrome/Edge 111+, Safari 18+, Firefox 144+. Không hỗ trợ thì cập nhật diễn ra ngay, không hoạt cảnh |
| **Cách dùng trong dự án** | HU-01 chuyển màn. `lib/motion/core/viewTransition.ts` gọi `document.startViewTransition()` trong `navigateWithTransition()`; hàm này được `useAppNavigate()` (`hooks/useAppNavigate.ts`) và `<TransitionLink>` (`components/motion/TransitionLink.tsx`) gọi. Ba tên trong `lib/motion/motion.css`: `root` (cả trang), `sflow-content` (vùng nội dung), `sflow-topbar` (thanh trên đứng yên). Hoạt cảnh viết ở `::view-transition-old(...)`, `::view-transition-new(...)`, `::view-transition-group(...)`. Trong lúc chạy, `<html>` mang `data-vt-active` |
| **Vì sao không dùng sẵn của React Router** | `<Link viewTransition>` của React Router (6 và 7) chỉ chạy với data router; dự án dùng `BrowserRouter` khai báo, nên tự gọi API |
| **Không dùng khi** | Bật giảm chuyển động · tab đang ẩn · chỉ đổi tham số trên cùng màn · nút Quay lại/Tiếp · chuyển hướng `<Navigate>` |
| **Phần tử chung (HU-02)** | `navigateWithTransition(go, to, { sharedElement })`: ngay trước `startViewTransition` gán `style.viewTransitionName = 'sflow-shared'` cho phần tử vừa bấm (ảnh màn cũ chụp nó riêng); trong hàm cập nhật gỡ tên ở phần tử cũ, chờ màn mới gắn và chờ phần tử `[data-shared-target]` xuất hiện (tối đa 600 ms — màn chi tiết hiện tiêu đề sau khi nạp dữ liệu), rồi gắn `data-vt-shared` lên `<html>`; luật `:root[data-vt-shared] [data-shared-target] { view-transition-name: sflow-shared }` đặt cùng tên cho đích — trình duyệt cho nó bay từ chỗ cũ tới chỗ mới trong nhịp `page`. Nguồn: `<TransitionLink shared>` hoặc `navigate(to, { sharedElement })`. Hai phần tử cùng tên trong một ảnh chụp thì trình duyệt bỏ cả lần chuyển cảnh — nên gỡ tên ở phần tử cũ trước khi màn mới vẽ |
| **Lưu ý** | Trong lúc hàm cập nhật đang chạy, trình duyệt tạm dừng vẽ: `requestAnimationFrame` không chạy — vòng chờ đích viết bằng `setTimeout` (§2.8) |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API |

## 2.3. CSS Animations và Transitions

| | |
|---|---|
| **Loại** | Tính năng CSS chuẩn |
| **Công dụng** | `@keyframes` + `animation` cho hoạt cảnh tự chạy; `transition` cho chuyển đổi giữa hai trạng thái. Chạy trên luồng hiển thị, không tốn JavaScript |
| **Cách dùng trong dự án** | Tất cả ở `lib/motion/motion.css`, thời lượng lấy từ biến `--motion-*`. Năm khung hình dùng chung: `sflow-rise-in` (trồi lên 8 px và rõ dần), `sflow-fade-in`, `sflow-fade-out`, `sflow-show`, `sflow-hide` |
| **Nơi dùng** | Hiệu ứng vào dự phòng của màn (`.sflow-page-enter`, do `components/motion/PageEnter.tsx` gắn và gỡ khi nhận sự kiện `animationend`) · hoạt cảnh của View Transitions · màn chờ (`.sflow-boot`, `.sflow-boot-brand`, `.sflow-boot-progress`) · thanh trên khi trình duyệt chưa có scroll-driven · tiêu đề tách từ (`.sflow-split-mask`, `.sflow-split-word`, `.sflow-split-play`, khung hình `sflow-split-rise`: mỗi từ trượt lên 110 % chiều cao từ sau mặt nạ `overflow: hidden`, do `components/motion/SplitText.tsx` gắn và gỡ lớp chạy khi từ cuối nhận `animationend`) · chỉ báo "đang soạn câu trả lời" ở trang hỏi đáp (`.sflow-typing-dot`, khung hình `sflow-typing-blink`: ba chấm sáng lần lượt, chỉ đổi `opacity`, nhịp `--motion-ui` × 4, lệch `--motion-micro`; giảm chuyển động thì đứng yên) · vi tương tác HU-12 (`transition` của `.sflow-lift` — thẻ nhấc lên, lớp `::before` trượt vào bằng `scaleX`, lớp `::after` mang bóng hiện dần; `.sflow-btn-arrow` mũi tên dịch; `.sflow-link-underline::after` gạch chân `scaleX(0 → 1)`; `.sflow-press:active > *` phần bên trong nút (biểu tượng, tên) thu `scale(0.92)`, khung nút đứng yên; khung hình `sflow-pop` cho biểu tượng của `.ant-alert-success`) · vẽ nét HU-08 (khung hình `sflow-draw`, §2.16) · hé lộ HU-09 (khung hình `sflow-clip-in`, `sflow-clip-drift`, §2.17) · dòng thời gian của đơn (`.sflow-timeline-draw`: đường dọc `.ant-timeline-item-tail` giãn `scaleY(0 → 1)` từ trên xuống, chấm `.ant-timeline-item-head` chạy `sflow-pop`, mục thứ n trễ theo biến `--sflow-draw-index`) |
| **Quy tắc** | Dùng `animation-fill-mode: backwards`, không `both` — `both` để lại `transform` vĩnh viễn. Chỉ animate `transform`, `opacity`, `clip-path`. Phương án giảm chuyển động viết bằng bộ chọn `:root[data-motion='reduce']` |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_animations |

## 2.4. CSS Scroll-driven Animations

| | |
|---|---|
| **Loại** | Tính năng CSS mới |
| **Công dụng** | Cho hoạt cảnh chạy theo vị trí cuộn thay cho thời gian: `animation-timeline: scroll()`, đoạn cuộn tác dụng `animation-range`. Không cần lắng nghe sự kiện cuộn |
| **Hỗ trợ** | Có trên Chromium. Firefox bản chính thức chưa bật mặc định (13/10/2026) → luôn bọc `@supports` |
| **Cách dùng trong dự án** | HU-10 thanh trên: hai lớp nền `::before`, `::after` của `.sflow-topbar` đổi `opacity` theo `scroll(root block)`, `animation-range: 0 48px`. Trình duyệt chưa có thì `useScrolledFlag()` (`lib/motion/core/scrollFlag.ts`) gắn `data-scrolled` khi cuộn quá 4 px, CSS chuyển bằng `transition`. `supportsScrollTimeline()` dùng `CSS.supports('animation-timeline: scroll()')` để chọn đường |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations |

## 2.5. `backdrop-filter`

| | |
|---|---|
| **Loại** | Thuộc tính CSS |
| **Công dụng** | Áp bộ lọc (làm mờ, tăng bão hoà) cho phần nội dung nằm *phía sau* một phần tử — hiệu ứng kính mờ |
| **Cách dùng trong dự án** | HU-10: `.sflow-topbar { backdrop-filter: blur(12px) saturate(1.4) }` ở `motion.css`, tĩnh, không animate. Lớp phủ đặc che kín khi chưa cuộn |
| **Lưu ý** | Phải đặt **trên chính thanh trên**. Đặt ở `::after` bên trong phần tử có `z-index` thì không làm mờ được nội dung trang (đã thử trên Edge 13/10/2026). Tạo khối chứa cho phần tử `position: fixed` bên trong — popup antd gắn ra `body` nên không bị ảnh hưởng |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter |

## 2.6. Media query ưu tiên người dùng

| | |
|---|---|
| **Loại** | Media query CSS, đọc trong JavaScript bằng `window.matchMedia` |
| **Công dụng** | Biết cài đặt của người xem để đổi hành vi |
| **Cách dùng trong dự án** | `lib/motion/core/preferences.ts` là chỗ **duy nhất** đọc ba truy vấn, cập nhật ngay khi người dùng đổi cài đặt (sự kiện `change`), rồi ghi `data-motion="full\|reduce"` lên `<html>` cho CSS. React đọc qua `useMotionPreferences()` / `useReducedMotion()` (`useSyncExternalStore`) |

| Truy vấn | Dùng để |
|---|---|
| `(prefers-reduced-motion: reduce)` | Bỏ View Transitions; màn mới chỉ mờ dần; antd `token.motion = false`; Motion `reducedMotion="always"` |
| `(hover: hover) and (pointer: fine)` | Chỉ bật hiệu ứng hover khi có chuột thật: mọi luật `:hover` của HU-12 nằm trong `@media` này ở `motion.css` — màn cảm ứng không bị kẹt trạng thái rê |
| `(prefers-reduced-transparency: reduce)` | Viết thẳng trong `motion.css`: bỏ kính mờ ở thanh trên, giữ bóng |

Trang demo ghi đè tạm được: `setReducedMotionOverride()`, `setMotionTimeScale()`.

## 2.7. Biến CSS ghi từ JavaScript

| | |
|---|---|
| **Loại** | Kỹ thuật dùng CSS Custom Properties + `element.style.setProperty()` |
| **Công dụng** | Một nguồn token trong TypeScript, CSS đọc lại qua `var(--...)` — không viết con số hai lần |
| **Cách dùng trong dự án** | `lib/motion/core/cssVariables.ts` ghi `--motion-micro\|ui\|reveal\|page`, `--motion-ease-out\|in-out`, `--motion-distance-enter\|micro`, `--motion-stagger-step\|max` từ `lib/motion/tokens.ts` (có nhân hệ số chậm của trang demo). `lib/theme/cssVariables.ts` ghi `--sflow-surface`, `--sflow-surface-glass`, `--sflow-shadow-raised` từ `lib/theme/tokens.ts`. Cả hai chạy ở `main.tsx` **trước khi gắn React**, để khung hình đầu đã có biến. Màu chủ đạo của doanh nghiệp đổi được lúc chạy nên ghi riêng: `applyAccentCssVariables(theme)` tính token bằng `theme.getDesignToken()` của antd (chính bộ giao diện đang đưa vào `ConfigProvider`) rồi ghi `--sflow-accent` (`colorPrimary`) và `--sflow-accent-soft` (`colorPrimaryBg`); `App.tsx` gọi trong `useLayoutEffect` mỗi khi bộ giao diện đổi. `--motion-distance-lift` (nhấc thẻ 2 px) thêm ở tầng 5 |

## 2.8. `requestAnimationFrame`

| | |
|---|---|
| **Loại** | API của trình duyệt |
| **Công dụng** | Hẹn một việc vào ngay trước khung hình kế tiếp — gộp nhiều sự kiện thành một lần xử lý mỗi khung hình |
| **Cách dùng trong dự án** | `scrollFlag.ts`: gộp sự kiện cuộn (lắng nghe dạng `passive`) thành một lần cập nhật `data-scrolled` mỗi khung hình. `components/layout/useRouteFocus.ts`: sau khi chuyển màn, thử tìm tiêu đề `[data-page-title]` tối đa 30 khung hình (màn tải lười nên tiêu đề có thể chưa có ngay). Cả hai huỷ bằng `cancelAnimationFrame` khi gỡ |
| **Lưu ý** | Không dùng trong hàm cập nhật của View Transition: trong lúc đó trình duyệt tạm dừng vẽ nên khung hình không tới — vòng chờ treo tới khi trình duyệt tự huỷ chuyển cảnh. Vòng chờ phần tử đích của HU-02 vì vậy dùng `setTimeout` 16 ms |

## 2.9. Token chuyển động của Ant Design

| | |
|---|---|
| **Loại** | Cấu hình theme của antd 5.29.3 (`ConfigProvider theme.token`) |
| **Công dụng** | antd tự hoạt cảnh modal, ngăn kéo, dropdown, menu, Collapse. Token quyết định thời lượng và đường cong; `motion: false` tắt hết |
| **Cách dùng trong dự án** | `antdMotionTokens` ở `lib/motion/tokens.ts`: `motionDurationFast` 0,15 s, `motionDurationMid` 0,25 s, `motionDurationSlow` 0,35 s, ba đường cong theo token chung. Ghép vào theme ở `buildTheme()` (`lib/theme/tenantTheme.ts`), cùng `motion: !reducedMotion` do `App.tsx` truyền vào |
| **Lưu ý** | antd Collapse tự animate chiều cao — ngoại lệ được chấp nhận của luật "chỉ animate transform, opacity, clip-path" |
| **Tài liệu** | https://ant.design/docs/react/customize-theme |

## 2.10. Intersection Observer (qua `inView` của Motion)

| | |
|---|---|
| **Loại** | API của trình duyệt; dự án gọi qua hàm `inView` của Motion, không gọi `IntersectionObserver` trực tiếp |
| **Công dụng** | Báo khi một phần tử lọt vào (hoặc rời) khung nhìn mà không phải nghe sự kiện cuộn và tự tính vị trí mỗi lần cuộn |
| **Cách dùng trong dự án** | HU-05 `components/motion/CountUp.tsx`: ô số đang nằm trong khung nhìn ngay lúc gắn thì bắt đầu đếm luôn (kiểm bằng `getBoundingClientRect` trong `useLayoutEffect`, trước lần vẽ đầu — tránh số thật nháy lên rồi về 0); ô ở dưới màn thì `inView(element, …)` chờ tới khi cuộn tới mới đếm, đếm một lần rồi thôi theo dõi |
| **Lưu ý** | Hàm dọn của effect gọi hàm thôi theo dõi mà `inView` trả về, để gỡ màn trước khi cuộn tới không để lại bộ quan sát |
| **Tài liệu** | https://motion.dev/docs/inview · https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API |

## 2.11. Hàm tính trong CSS (`calc()`, `min()`) và biến CSS đặt theo phần tử

| | |
|---|---|
| **Loại** | Tính năng CSS chuẩn |
| **Công dụng** | Tính giá trị ngay trong CSS từ biến; `min()` lấy giá trị nhỏ hơn trong hai giá trị |
| **Cách dùng trong dự án** | HU-04: `SplitText.tsx` đặt biến `--sflow-split-index` (thứ tự của từ, đếm từ 0) trên từng từ qua `style`; `motion.css` tính trễ `min(calc(var(--sflow-split-index) * var(--motion-stagger-step)), var(--motion-stagger-max))` — từ sau trễ hơn từ trước 60 ms, câu dài bao nhiêu thì tổng trễ cũng không quá 500 ms. Nhịp lệch lấy từ token `motionStagger` qua biến CSS (§2.7) |
| **Cách dùng thêm (tầng 3)** | Vẽ nét: mỗi đường SVG mang `--sflow-draw-index` qua `drawIndexStyle(n)` (`lib/motion/core/drawIndex.ts`); `motion.css` tính trễ `calc(var(--sflow-draw-index, 0) * var(--motion-stagger-step) * 2)` — không có trần trong CSS, nơi gắn tự chặn thứ tự (sơ đồ quy trình, dòng thời gian tối đa 6) |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/min |

## 2.12. Web Animations API (`Element.animate`)

| | |
|---|---|
| **Loại** | API của trình duyệt |
| **Công dụng** | Chạy một hoạt cảnh khung hình trên một phần tử ngay từ JavaScript: `element.animate(keyframes, { duration, easing })`. Mỗi lần gọi là một hoạt cảnh mới, nên chạy lại được bao nhiêu lần cũng được mà không phải gỡ rồi gắn lại lớp CSS |
| **Cách dùng trong dự án** | HU-12 `lib/motion/core/fieldErrorShake.ts`: ô nhập vừa có lỗi thì `animate()` năm khung `translateX` (trái, phải, trái nửa, phải nửa, về giữa) — biên độ `motionDistance.micro`, thời lượng `motionMs('ui')`, đường cong `cubicBezier('out')`. Không giữ lại `transform` sau khi chạy xong (mặc định không `fill`) |
| **Cách dùng thêm (tầng 4)** | HU-06 `components/motion/useStaggerReveal.ts`: hook trả `ref` gắn vào khối; lần đầu `ready` đúng thì gọi `animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration, delay: min(i × 60 ms, 500 ms), easing, fill: 'backwards' })` cho từng con (hoặc phần tử khớp bộ chọn — hàng bảng `.ant-table-tbody > tr.ant-table-row`). `fill: 'backwards'` giữ khung đầu trong lúc chờ trễ và không để lại gì sau khi xong. Hàm dọn `cancel()` các hoạt cảnh; còn hoạt cảnh chưa xong thì cho lần gắn sau chạy lại (StrictMode), đã xong thì giữ cờ — nạp lại, phân trang không chạy lại. Giảm chuyển động: chỉ mờ dần cùng lúc |
| **Lưu ý** | Hoạt cảnh tạo bằng `animate()` nằm trong `document.getAnimations()`, nên `waitForMotionSettled()` của bộ kiểm e2e tự chờ nó xong. Nó không phát sự kiện `animationstart` như hoạt cảnh CSS — bộ kiểm đếm số lần rung bằng cách bọc `Element.prototype.animate` |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/API/Element/animate |

## 2.13. `MutationObserver`

| | |
|---|---|
| **Loại** | API của trình duyệt |
| **Công dụng** | Báo khi DOM đổi — thuộc tính, nút con, nội dung chữ — mà không phải hỏi vòng. Với `attributeOldValue: true` còn biết giá trị cũ của thuộc tính |
| **Cách dùng trong dự án** | HU-12 `fieldErrorShake.ts` (`startFieldErrorShake()`, gọi một lần ở `main.tsx`): theo dõi thuộc tính `class` của cả `document.body`. Lớp trạng thái lỗi của ô antd (`ant-input-status-error`, `ant-select-status-error`, `ant-picker-status-error`, `ant-input-number-status-error` và lớp của các lớp bọc) vừa xuất hiện mà giá trị cũ chưa có, ô không chứa `document.activeElement` (không đang gõ) và không nằm trong lớp bọc của một ô khác → ô rung. Lọc nhanh bằng `className.includes('status-error')` trước, vì đa số lần đổi lớp trong trang không liên quan. Bộ kiểm e2e tầng 2 dùng nó để ghi việc từng có ô số đang đếm |
| **Lưu ý** | Phải dò bằng DOM vì antd đổi ô qua lại *đang kiểm* (`ant-input-status-validating`) ↔ *lỗi* sau mỗi phím: một luật CSS theo lớp lỗi sẽ chạy lại hoạt cảnh theo từng phím. Nhấn Enter để gửi thì ô đang có con trỏ không rung (ô đó vẫn là ô đang gõ) |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver |

## 2.14. Bộ chọn `:focus-visible` và `:has()`

| | |
|---|---|
| **Loại** | Bộ chọn CSS |
| **Công dụng** | `:focus-visible` khớp phần tử đang focus **khi trình duyệt thấy nên vẽ vòng focus** — đi bằng bàn phím thì có, bấm chuột thì không. `:has()` chọn phần tử cha theo con của nó |
| **Cách dùng trong dự án** | HU-12 ở `motion.css`: `.sflow-lift:focus-visible`, `.sflow-link-underline:focus-visible` vẽ viền 2 px `--sflow-accent`, cách 2 px; thẻ, mũi tên của nút, gạch chân phản hồi với `:focus-visible` giống như với `:hover`, để người dùng bàn phím thấy cùng phản hồi. `.sflow-lift:has(:focus-visible)` — thẻ mẫu đơn (chỉ nút *Tạo đơn* bên trong nhận focus) nhấc lên khi nút được chọn bằng Tab. Tầng 1 đã dùng `[data-page-title]:focus:not(:focus-visible)` để giấu vòng focus của tiêu đề khi focus do mã đặt |
| **Hỗ trợ** | `:has()` có từ Chrome/Edge 105, Firefox 121, Safari 15.4 |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible · https://developer.mozilla.org/en-US/docs/Web/CSS/:has |

## 2.15. Ngữ cảnh xếp chồng cho lớp dưới chữ

| | |
|---|---|
| **Loại** | Kỹ thuật CSS (`isolation: isolate`, `z-index` âm, `position: absolute` của phần giả) |
| **Công dụng** | Vẽ một lớp màu hay lớp bóng **giữa nền và chữ** của một phần tử mà không thêm thẻ bọc |
| **Cách dùng trong dự án** | HU-12 `.sflow-lift`: phần tử tự tạo ngữ cảnh xếp chồng (`isolation: isolate`); `::before` (nền màu chủ đạo nhạt) và `::after` (bóng) đặt `position: absolute; inset: 0; z-index: -1; border-radius: inherit` — vẽ sau nền của chính phần tử, trước chữ bên trong. Lớp `::before` trượt vào bằng `transform: scaleX(0 → 1)` với `transform-origin: left` |
| **Lưu ý** | Lớp phải gắn trên **chính phần tử mang nền** của thẻ: gắn lên phần tử bọc ngoài thì nền của thẻ bên trong (vẽ sau lớp `z-index` âm) che mất lớp màu — ô mức dùng ở trang mức dùng trợ lý vì vậy chuyển viền, nền lên liên kết bọc ngoài. Gắn trên `Card` của antd được vì nền nằm ngay trên phần tử gốc của `Card` |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/isolation |

## 2.16. Vẽ nét SVG (`pathLength`, `stroke-dasharray`, `stroke-dashoffset`)

| | |
|---|---|
| **Loại** | Thuộc tính SVG + thuộc tính CSS chuẩn |
| **Công dụng** | Đường SVG tự vẽ dần: nét được chia thành một đoạn liền dài bằng cả đường và một khoảng trống cùng độ dài; dời điểm bắt đầu của nét (`stroke-dashoffset`) từ cả đường về 0 là đường hiện dần từ đầu tới cuối |
| **Cách dùng trong dự án** | HU-08. Đường mang thuộc tính `pathLength={1}` (độ dài coi như 1, khỏi đo bằng `getTotalLength()`) và lớp `sflow-draw` (`stroke-dasharray: 1 1`); phần tử cha mang `sflow-draw-play` thì khung hình `sflow-draw` dời `stroke-dashoffset` từ 1 về 0 trong nhịp `reveal`, `backwards`. Lúc không chạy, nét dài 1 phủ kín đường nên hình luôn hiện đủ. Phần tô nền, chữ hiện dần bằng lớp `sflow-draw-fade`. Nơi dùng: `features/auth/components/LoginIllustration.tsx` (10 đường, tô `var(--sflow-accent)` theo doanh nghiệp, chỉ vẽ lần đầu mỗi lần tải trang) · `components/motion/DrawnCheck.tsx` (vòng tròn rồi dấu tích — biểu tượng hộp báo thành công SCR-03, 04 và trang kết quả SCR-14, 20, hộp thử lại khởi tạo) · `components/feedback/EmptyState.tsx` (hình khay trống) · `components/diagram/FlowDiagram.tsx` khi bật `drawEdges` (chỉ bản trên màn SCR-49; bản xuất ảnh, PDF không bật — ảnh chụp giữa chừng sẽ thiếu nét) |
| **Lưu ý** | Ngoại lệ có chủ đích của luật "chỉ animate transform, opacity, clip-path" — chỉ tô lại vài đường SVG nhỏ, không đổi bố cục. Đường đã có nét đứt riêng (đường "bỏ qua bước" của sơ đồ) không vẽ dần được — chỉ hiện dần. `marker-end` (mũi tên) không theo nét đứt nên hiện sẵn ở cuối đường. Giảm chuyển động: cả hình mờ dần (`sflow-draw-play` chạy `sflow-fade-in`) |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/SVG/Attribute/pathLength · https://developer.mozilla.org/en-US/docs/Web/CSS/stroke-dashoffset |

## 2.17. Hoạt cảnh `clip-path: inset()`

| | |
|---|---|
| **Loại** | Thuộc tính CSS chuẩn |
| **Công dụng** | Cắt phần tử theo một hình chữ nhật thu vào từ bốn cạnh; hoạt cảnh từ `inset(100% 0 0 0)` về `inset(0 0 0 0)` là khối hiện ra từ dưới lên mà bố cục không đổi |
| **Cách dùng trong dự án** | HU-09 `components/motion/ClipReveal.tsx` (CSS thuần): khung ngoài chạy `sflow-clip-in` (nhịp `reveal`), khung trong chạy `sflow-clip-drift` — phóng 1,2 → 1 trong một phần tư thời gian rồi trôi lên 4 px và về chỗ, tổng 4 giây (dưới 5 giây, không lặp, không cần nút tạm dừng). Trong lúc chạy khung ngoài `overflow: hidden` để phần đang phóng không tràn. Quyết chạy một lần lúc gắn (`playOnceKey` chỉ chạy lần đầu mỗi lần tải trang); khi hoạt cảnh cuối của chính hai lớp khung xong (`animationend`, bỏ qua sự kiện nổi lên từ hình bên trong) thì gỡ lớp. Nơi dùng: hình minh hoạ ở `AuthShell` · logo trong thẻ đăng nhập thu nhỏ ở khối xem trước SCR-37 (`key` = địa chỉ logo — đổi logo thì chạy lại) |
| **Lưu ý** | `clip-path` cũng tính vào luật "chỉ animate transform, opacity, clip-path". Giảm chuyển động: chỉ mờ dần |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/clip-path |

## 2.18. `React.lazy` + `Suspense` cho một thành phần

| | |
|---|---|
| **Loại** | API của React 18 |
| **Công dụng** | `lazy(() => import('./X'))` tách mã của thành phần ra khối riêng, tải khi nó được vẽ lần đầu; `<Suspense fallback>` hiện phần thay thế trong lúc tải |
| **Cách dùng trong dự án** | `components/motion/LazyAnimatedList.tsx`: bản nạp lười của `AnimatedList` cho chuông thông báo — khung ứng dụng nằm trong khối tải đầu, nhập thẳng `AnimatedList` sẽ kéo Motion vào đó. Phần thay thế là danh sách tĩnh cùng bố cục, nên không có cú nhảy khi thư viện tải xong. `lazy` làm mất tham số kiểu của thành phần chung — ép kiểu một lần ở chữ ký `LazyAnimatedList<T>` |
| **Tài liệu** | https://react.dev/reference/react/lazy |

---

# 3. Chuyển động — công cụ kiểm thử

## 3.1. Playwright

| | |
|---|---|
| **Tên gói** | `@playwright/test` 1.59.1, giấy phép Apache-2.0 |
| **Công dụng** | Chạy trình duyệt thật để kiểm hành trình người dùng đầu–cuối |
| **Cách dùng cho chuyển động** | `playwright.config.ts` có ba project: `edge` · `edge-reduced-motion` (giả lập giảm chuyển động bằng `contextOptions: { reducedMotion: 'reduce' }`, chạy lại toàn bộ ca) · `firefox` (bật bằng `PW_FIREFOX=1`, cần `npx playwright install firefox` một lần). Firefox chạy đường dự phòng của HU-10, Edge không kiểm được đường này |
| **Hàm hỗ trợ** | `waitForMotionSettled()` ở `e2e/fixtures/session.ts` chờ mọi hoạt cảnh theo thời gian kết thúc. Nó dùng `document.getAnimations()` (Web Animations API) và bỏ qua hoạt cảnh theo vị trí cuộn, vì loại đó luôn ở trạng thái đang chạy. Hiệu ứng số đếm chạy bằng JavaScript (không nằm trong `getAnimations()`) nên hàm còn chờ tới khi không còn phần tử nào mang `data-counting` |
| **Ca kiểm** | `e2e/journeys/motion-foundation.spec.ts` — 8 ca của tầng 1; `e2e/journeys/motion-text.spec.ts` — 4 ca của tầng 2: ghi tên hoạt cảnh bắt đầu bằng sự kiện `animationstart` gắn qua `page.addInitScript`, ghi việc từng có ô số đang đếm bằng `MutationObserver`, đo khoảng chừa dấu bằng `getBoundingClientRect` (`motion-language.md` §9); `e2e/journeys/motion-micro.spec.ts` — 5 ca của tầng 5: rê chuột bằng `locator.hover()`, nhấn giữ bằng `page.mouse.down()`, đi bằng `page.keyboard.press('Tab')`, đọc `getComputedStyle(element, '::before')` của phần giả, đếm số lần ô rung bằng cách bọc `Element.prototype.animate` trong `addInitScript`; `e2e/journeys/motion-shape.spec.ts` — 5 ca của tầng 3: đếm hoạt cảnh `sflow-draw`, `sflow-clip-in`, `sflow-tail-draw` qua `animationstart`, đọc `stroke-dashoffset` đã tính của mọi `.sflow-draw` (vẽ xong phải bằng 0), `clip-path` và `transform` sau khi xong; `e2e/journeys/motion-layout.spec.ts` — 5 ca của tầng 4: bọc `document.startViewTransition` để ghi phần tử nguồn đang mang tên `sflow-shared`, theo dõi `data-vt-shared` bằng `MutationObserver` trên **`document`** (script gắn trước khi trang tải chạy lúc chưa có `<html>`), bọc `Element.prototype.animate` để ghi độ trễ lệch nhịp, đọc `transform` hai khung hình sau khi bấm để biết danh sách đang trượt |

## 3.2. Lighthouse

| | |
|---|---|
| **Phiên bản đã dùng** | 13.5.0 (đo màn đăng nhập lúc dựng chuyển động nền) và 12.x (lần rà soát toàn bộ), gọi bằng `npx`, **không cài vào dự án** |
| **Công dụng** | Đo điểm hiệu năng, FCP, LCP, TBT, CLS của một lần tải trang; phát hiện lỗi truy cập |
| **Cách dùng** | Dựng bản production (`npm run build && npx vite preview`), rồi `npx lighthouse@13.5.0 http://localhost:4173/t/bcphong/login --preset=desktop`. Máy chỉ có Edge thì đặt `CHROME_PATH` trỏ tới `msedge.exe`. Không đo trên máy chủ dev — mã chưa nén cho điểm sai |
| **Đo màn sau đăng nhập** | Lighthouse tự mở trình duyệt với hồ sơ trống nên mất phiên (bị đưa về trang đăng nhập). Cách làm: dựng một bản **chế độ mock chỉ để đo** (`VITE_API_MODE=mock npx vite build --mode lighthouse --outDir <thư mục tạm>` — chế độ `production` cấm mock), chạy `vite preview` bản đó; đăng nhập bằng Playwright vào một hồ sơ Edge riêng (`launchPersistentContext`); mở Edge với hồ sơ đó và `--remote-debugging-port=9333`; rồi `npx lighthouse <địa chỉ> --preset=desktop --port=9333 --disable-storage-reset` để Lighthouse nối vào trình duyệt đã đăng nhập và không xoá `localStorage`. Đo khổ điện thoại thì bỏ `--preset=desktop` — cấu hình mặc định của Lighthouse giả lập điện thoại (màn 412 px, mạng 4G chậm, CPU chậm 4 lần). Lần đo đầu của mỗi trình duyệt chậm hơn hẳn (mã chưa được trình duyệt dịch sẵn) — lấy lần thứ hai trở đi. Bản đo xong thì xoá, không đem đi triển khai |
| **Kết quả khổ điện thoại** | Lần rà soát toàn bộ giao diện điện thoại (30/10/2026), lấy lần đo thứ hai: màn đăng nhập doanh nghiệp (bản production) hiệu năng 59–63, trợ năng 100, CLS 0,007, LCP 5,6 giây; danh sách đơn (bản mock-đo, đã đăng nhập) 88 / 97 / CLS 0,001; chi tiết đơn 75–78 / 100 / CLS 0. Hiệu năng thấp ở màn đăng nhập chủ yếu do khối mã chính 343 KiB (gzip) có ~135 KiB chưa dùng lúc mở trang — các tệp ngôn ngữ nạp sẵn. Lỗi console duy nhất là mã 530 khi bản xem trước chuyển yêu cầu API tới máy chủ thật đang tắt |
| **Đã phát hiện** | Màn đầu đi lên từ `opacity: 0` khiến trình duyệt không ghi `first-contentful-paint` (lỗi `NO_FCP`) — đã sửa (`motion-language.md` §8). Màn đăng nhập thiếu vùng `main` (`landmark-one-main`) — đã sửa ở lần rà soát toàn bộ. Đã sửa 02/11/2026: chữ gợi ý trong ô nhập (`#94A3B8`, tương phản 2,56) → token `colorTextPlaceholder` = `#64748B` (4,76); chữ nhãn trạng thái *chờ* và *thành công* (vàng, xanh lục của mẫu Figma trên nền nhạt, tương phản ~2) → token `colorWarningText` = `#B45309`, `colorSuccessText` = `#047857` (≥ 4,8) — nền nhãn, biểu tượng, viền vẫn giữ màu Figma; nút tài khoản và thanh biểu đồ thanh ngang bỏ `aria-label` riêng, tên đọc lấy từ chữ đang hiện (`label-content-name-mismatch` — luật so `aria-label` với **mọi** chữ nhìn thấy trong nút, kể cả chữ cái trong ảnh đại diện đã `aria-hidden`); nút tài khoản thêm chữ ẩn *"— Tài khoản"* (`VisuallyHidden`) để trình đọc màn hình nghe *"{họ tên} — Tài khoản"*. Đo lại bằng axe-core (bộ luật trợ năng của Lighthouse): đăng nhập, bảng điều khiển, danh sách đơn, báo cáo thời gian xử lý ở 1440 px không còn vi phạm. Còn một chỗ của thư viện: danh sách đơn ở khổ điện thoại có thanh tab tràn, nút *thêm tab* của antd `Tabs` nằm trong vùng `role="tablist"` (`aria-required-children`) — không sửa trong mã dự án |
## 3.3. knip — tìm mã không dùng

| | |
|---|---|
| **Tên gói** | `knip` 5.88.1, ISC. Không cài vào dự án — chạy bằng `npx` khi dọn mã |
| **Công dụng** | Dựng đồ thị import từ các điểm vào rồi báo tệp không ai import, `export` không ai dùng ngoài tệp, gói trong `package.json` không ai import |
| **Cách dùng** | Tệp cấu hình tạm (ngoài dự án): `{"entry": ["src/main.tsx", "e2e/**/*.spec.ts", "playwright.config.ts", "vite.config.ts", "eslint.config.js"], "project": ["src/**/*.{ts,tsx,css}", "e2e/**/*.ts"]}` → `npx knip@5.88.1 --config <tệp> --reporter compact`. Đọc được cả import động `import('@/testing/mocks/…')` nên bộ điều hợp mock không bị báo nhầm |
| **Lần dọn 21/10/2026** | Không tệp, không gói thừa. 140 export báo thừa: 6 khai báo chết hẳn đã xoá (một hook tải tệp, một hàm ngôn ngữ ban đầu, hai hàm so phiên bản của mock, hai kiểu, các tên xuất lại không ai dùng); 191 khai báo chỉ dùng trong tệp đã bỏ chữ `export`. Sau đó `tsc` (`noUnusedLocals`) bắt thêm khai báo chỉ còn hàm đã xoá dùng. Chạy lại: sạch |
| **Lưu ý** | knip không thấy phương thức của đối tượng, khoá dịch, lớp CSS — ba thứ đó soát bằng script riêng (phương thức của cổng API gọi qua `xxxApi.tênHàm`, khoá dịch gồm cả tiền tố dựng động `` `a.b.${x}` ``, lớp `sflow-*`, biến CSS ghi từ JavaScript). Lần dọn đó bỏ thêm một khoá dịch và biến `--sflow-layout-bg` |
| **Tài liệu** | https://knip.dev |

## 3.4. jscpd — tìm mã lặp

| | |
|---|---|
| **Tên gói** | `jscpd` 4.0.5, MIT. Không cài vào dự án — chạy bằng `npx` |
| **Công dụng** | Tìm khối mã giống nhau theo chuỗi token giữa các tệp |
| **Cách dùng** | `npx jscpd@4.0.5 src --min-tokens 80 --ignore "**/locales/**" --reporters json --output <thư mục tạm>` |
| **Lần đo 21/10/2026** | 0,29 % (264 / 90 668 dòng, 18 cặp). Cặp lớn nhất (66 dòng) là thanh lọc + bảng của trang danh sách mẫu đơn và danh sách quy trình — đã ráp từ thành phần dùng chung (`FilterBar`, `SearchInput`, `ServerTable`), phần giống là cấu hình nên không tách thêm |
| **Tài liệu** | https://github.com/kucherenko/jscpd |

---

# 4. Chuyển động — đã xét, không dùng

| Tên | Công dụng | Vì sao không dùng |
|---|---|---|
| **GSAP** (kèm ScrollTrigger, SplitText, Flip, DrawSVG) | Bộ hoạt cảnh mạnh nhất cho chuỗi phức tạp theo thời gian và theo cuộn. Miễn phí từ 2025 theo giấy phép riêng của Webflow | Trùng việc với Motion; Motion khớp React hơn ở phần thêm, bớt, sắp xếp lại. Các hiệu ứng cần ScrollTrigger (ghim section, kể chuyện theo cuộn) không có chỗ dùng trong 68 màn |
| **Lenis** | Cuộn mượt toàn trang | Xung đột với con lăn phóng to sơ đồ SCR-31, SCR-49, bảng có thanh cuộn riêng, danh sách thả xuống của antd; mỗi vùng cuộn lồng nhau phải gắn `data-lenis-prevent` |
| **Three.js / OGL** | Biến dạng ảnh bằng WebGL khi hover | Không có ảnh lớn để biến dạng; tốn GPU |

Chi tiết lý do ở `motion-language.md` §2.

---

# 5. Dữ liệu, định dạng và tệp

Nhóm này ra đời ở lô L01 — thông báo (SCR-07, chuông SCR-08) và nhật ký tenant (SCR-38); lô L02 — gói dịch vụ và vòng đời doanh nghiệp (SCR-11 → 16) — và lô L03 — hoá đơn, thanh toán (SCR-17 → 20, 66) — dùng thêm. Đường dẫn tính từ `sflow-frontend/src/`.

## 5.1. Hỏi vòng bằng TanStack Query

| | |
|---|---|
| **Tên gói** | `@tanstack/react-query` 5.104.0 — đã có từ bản nền; mục này ghi cách dùng mới. MIT |
| **Công dụng** | Gọi lại một truy vấn theo chu kỳ (`refetchInterval`); giữ dữ liệu trang cũ trên màn trong lúc tải trang mới (`placeholderData: keepPreviousData`) |
| **Cách dùng trong dự án** | Lô L11: `features/assistant/api/knowledgeQueries.ts` — `useKnowledgeList()` và `useKnowledgeDocument()` hỏi lại mỗi `KNOWLEDGE_REFRESH_MS` = 5 000 ms bằng `refetchInterval` dạng hàm, chỉ khi còn tài liệu chờ hoặc đang xử lý (`02` SCR-61, SCR-67 mục f); bảng không bật vòng quay ở các lần tự làm mới (`loading` chỉ khi `isPlaceholderData`). `lib/notification/notificationQueries.ts`: `useUnreadCount()` hỏi EP-09-02 mỗi `UNREAD_POLL_MS` = 60 000 ms — đúng một dòng cấu hình như `04` §5.3, không WebSocket, không SSE (ADR-11). Lỗi tải để `errorMode: 'silent'`: chuông giữ số cũ (`02` SCR-07 mục f). `useNotificationList()`, `useAuditLogs()` dùng `keepPreviousData` để chuyển trang không nháy khung xương. `features/platform/api/platformQueries.ts`: `useProvisioning()` hỏi EP-03-13 mỗi `PROVISION_POLL_MS` = 1 000 ms bằng `refetchInterval` dạng hàm — chỉ hỏi khi tiến trình còn `PENDING`/`PROVISIONING`, xong hoặc lỗi thì tự dừng (`02` SCR-14 bước 3, SCR-15-M2) |
| **Lưu ý** | TanStack Query mặc định ngừng hỏi vòng khi tab bị ẩn và hỏi lại khi tab hiện — giữ nguyên mặc định đó. Lô báo cáo L13: `features/report/api/reportQueries.ts` đặt `staleTime: 0` cho mọi truy vấn báo cáo (số liệu đổi theo mọi thao tác ở trang khác — mở lại trang là tải lại, không chờ 30 giây mặc định của dự án) và `enabled: false` khi khoảng ngày đang sai (trang hiện lỗi dưới ô, không gọi máy chủ); bảng điều khiển nền tảng tách biểu đồ doanh thu 12 tháng thành truy vấn riêng để khối đó tải, báo lỗi độc lập với các khối khác. **Đổi bộ lọc trên trang báo cáo:** `keepPreviousData` giữ số của bộ lọc cũ trong lúc tải, nên khung khối `features/report/components/ReportBlock.tsx` nhận `isRefreshing` = `isPlaceholderData` của truy vấn và bọc nội dung bằng `Spin` của antd — số cũ mờ đi, không bấm được, khối mang `aria-busy` tới khi số mới về. Không có lớp này thì liên kết trong khối đã mang bộ lọc mới mà con số còn của bộ lọc cũ: bấm lúc đó ra danh sách không khớp số đang thấy (phát hiện 21/10/2026 — chỉ lộ ở bản dựng production vì chạy nhanh hơn bản dev) |
| **Tài liệu** | https://tanstack.com/query/v5/docs/framework/react/reference/useQuery |

## 5.2. Thành phần dữ liệu của Ant Design

| | |
|---|---|
| **Tên gói** | `antd` 5.29.3 — đã có từ bản nền; L01 bắt đầu dùng `Table`, `DatePicker.RangePicker`, `Popover`, `Badge`, `Select` chọn nhiều, `Pagination`; L02 thêm `Steps`, `Tabs`, `Progress`, `DatePicker` (chọn ngày, chọn tháng), `InputNumber` có `formatter`/`parser`, `Segmented`, `Descriptions`, cột bảng ghim (`fixed`); L04 thêm `Upload.Dragger` (chỉ qua `components/upload/FileDropInput.tsx`), `Drawer`, `Collapse`, `Spin fullscreen`, `Radio.Group` dạng nút, sắp xếp bảng theo cột. MIT |
| **Công dụng** | Bảng có phân trang và dòng mở rộng · chọn khoảng ngày · bảng nổi gắn vào một nút · huy hiệu số trên biểu tượng · ô chọn nhiều giá trị |
| **Cách dùng trong dự án** | `Table` chỉ dùng qua `components/data-table/ServerTable.tsx` (phân trang ở máy chủ, chân bảng 20 · 50 · 100, hai câu rỗng tách bạch); trang và bộ lọc nằm trên địa chỉ qua `components/data-table/useTableParams.ts`. `Badge` với `overflowCount={99}` cho ra `99+` (`02` SCR-08 mục d) và `Popover` mở bảng thả xuống — cả hai ở `components/layout/NotificationBell.tsx`. `RangePicker` ở `features/common/pages/AuditLogPage.tsx` chặn chọn khoảng quá 12 tháng bằng `disabledDate`. Lô L02: `Steps` cho ba bước của SCR-14; `Tabs` cho năm tab của SCR-15; `Progress` chỉ dùng qua `components/status/UsageBar.tsx` (từ 90 % đổi màu cảnh báo, quá 100 % báo vượt; màu bình thường là `colorInfo`, không dùng màu chủ đạo đỏ dễ nhầm với "vượt"); `DatePicker` chọn ngày hiệu lực ở SCR-14 (từ hôm nay tới 90 ngày sau, `disabledDate`) và `picker="month"` chọn kỳ thống kê ở SCR-15; `InputNumber` chỉ dùng qua `components/form/MoneyInput.tsx` (số nguyên, dấu phân cách hàng nghìn theo ngôn ngữ giao diện, hậu tố VND) và `features/platform/components/QuotaInput.tsx`; bảng nhiều cột SCR-11, SCR-13 ghim cột thao tác bên phải với `scroll={{ x: 'max-content' }}`. Lô L04: `ServerTable` nhận `onSortChange` — cột có `sorter: true` báo `truong,asc|desc` lên địa chỉ trang, máy chủ sắp (SCR-21); `RangePicker` của nhật ký tách thành `components/data-table/LogRangePicker.tsx` dùng chung SCR-24, SCR-38; `Upload.Dragger` với `beforeUpload` trả `false` để antd không tự tải lên — trang tự gửi khi người dùng bấm (SCR-23); `Spin fullscreen` khoá toàn màn trong lúc phục hồi (`02` SCR-23 mục f); `Drawer` cho biểu mẫu tạo tài khoản SCR-25. Lô L07: `Typography` có `editable` để sửa tên, mô tả quy trình tại chỗ (SCR-46); `Radio.Group` dạng nút cho luật chọn và cách nối VÀ/HOẶC (SCR-47, 48); `Select mode="tags"` nhập nhiều giá trị cho toán tử *thuộc danh sách* (SCR-48); `Slider` chọn mức thu phóng 50–200 % và `Drawer` + `Descriptions` cho bảng thông tin bước trên sơ đồ (SCR-49). Lô L08: `Steps type="navigation"` cho thanh bốn bước soạn mẫu đơn (SCR-41 → 43); `Form.List` cho danh sách lựa chọn của trường; `Select mode="tags"` nhập đuôi tệp cho phép; `Segmented` chọn loại mẫu đơn ở bộ lọc SCR-40 và khung máy tính / điện thoại ở SCR-43; `Empty` cho cột thuộc tính khi chưa chọn trường (SCR-42); `Table` không phân trang cho lịch sử phiên bản (SCR-44) — ô nhập của biểu mẫu động xem §5.14. Lô L09: `Timeline` cho dòng thời gian xử lý đơn (SCR-54, `features/ticket/components/TicketTimeline.tsx`, màu chấm theo trạng thái bước); `Tabs` ba tab chi tiết đơn và bốn tab danh sách đơn (tab nằm trên địa chỉ trang, `?tab=`); `Descriptions bordered` cho nội dung đơn chỉ đọc; `RangePicker` có `presets` *7 ngày · 30 ngày · Tháng này*; `TreeSelect` lọc đơn vị người gửi (chỉ nhánh mình phụ trách ở tab đơn của đơn vị); `Card` xếp lưới `repeat(auto-fill, minmax(260px, 1fr))` cho thẻ mẫu đơn (SCR-51); `Tooltip` mở theo điều kiện (`open`) báo không tìm thấy mã đơn dưới ô tìm. Lô L11: `Upload.Dragger` nhận nhiều tệp qua `components/upload/MultiFileDropInput.tsx` (`multiple`, `showUploadList={false}` — trang tự vẽ dòng tệp; `beforeUpload` gọi cho từng tệp kèm cả lượt nên chỉ trao danh sách ở tệp đầu); `Progress` nhỏ trên từng dòng tệp; `Steps` năm giai đoạn đánh chỉ mục với biểu tượng riêng cho giai đoạn đang chạy và đang chờ thử lại; `Table` có dòng mở rộng (`expandable.expandRowByClick`) để xem toàn văn một đoạn, phân trang 50 đoạn mỗi trang (SCR-67); `Descriptions` dùng `styles={{ label }}` (`labelStyle` đã lỗi thời). Lô L13: ô chọn khoảng thời gian của báo cáo tách thành `components/report/ReportRangePicker.tsx` (`RangePicker` theo ngày hoặc `picker="month"` theo tháng, bốn nút nhanh là `Radio.Group optionType="button"` — nút sáng khi khoảng đang chọn trùng nút, khoảng sai thì ô viền đỏ và câu lỗi ngay dưới, không chặn bằng `disabledDate` để vẫn báo được khoảng dán thẳng trên địa chỉ); `TreeSelect multiple` chọn nhiều đơn vị (báo cáo đơn, danh sách đơn); `Table` sắp ở trình duyệt bằng `sorter` hàm so sánh và `defaultSortOrder` cho bảng báo cáo đã có đủ dòng (không phân trang ở máy chủ); `Tag closable` hiện tháng đang lọc ở bảng hoá đơn chưa thu. Sửa 29/10/2026: mọi `TreeSelect` chọn đơn vị trải `DEPARTMENT_TREE_POPUP` (`components/org/departmentOptions.ts`) — `popupMatchSelectWidth={false}` cho khung xổ xuống rộng theo chữ, ít nhất bằng ô (antd đặt `minWidth` bằng bề rộng ô), cùng `styles={{ popup: { root: { maxWidth: 480 } } }}` để tên quá dài mới xuống dòng; lý do: cây đơn vị tới 5 cấp, mỗi cấp thụt vào, khung bị ép bằng ô lọc ~240 px làm tên gãy nhiều dòng. Lưu ý: tắt khớp bề rộng thì antd tắt danh sách ảo (vẫn ổn với cây đơn vị vài trăm nút) |
| **Lưu ý** | **Không gom antd thành một khối riêng** ở `vite.config.ts`: gom thì mọi thành phần của mọi màn (bảng, lịch) vào gói tải đầu — đo 14/10/2026 khi thêm SCR-38, gói tải đầu tăng 385 → 499 kB gzip; bỏ gom còn 369 kB, phần bảng và lịch chỉ tải khi mở SCR-38. Bản trợ năng của `Select` chỉ dựng vài `role="option"` đầu, nên kiểm thử chọn mục theo thuộc tính `title`. Không đặt giá trị cho ô của `Form` bằng `form.setFieldValue` trong `useEffect` khi ô đó phụ thuộc giá trị khác: ở chế độ phát triển `rc-field-form` báo nhầm *"There may be circular references"* (`rc-util` `isEqual` gặp lại cùng một mảng rỗng). Giá chốt ở SCR-16 vì vậy giữ ngoài `Form` và tính ra từ điều khoản. `addonAfter` của `InputNumber` đã lỗi thời — dùng `suffix` |
| **Tài liệu** | https://ant.design/components/table · https://ant.design/components/date-picker |

## 5.3. Day.js

| | |
|---|---|
| **Tên gói** | `dayjs` 1.11.23 — trước là phụ thuộc gián tiếp của antd, nay ghi thẳng vào `package.json` vì mã gọi trực tiếp. MIT |
| **Công dụng** | Kiểu ngày mà ô chọn ngày của antd 5 nhận và trả; cộng trừ ngày tháng |
| **Cách dùng trong dự án** | `features/common/pages/AuditLogPage.tsx`: đổi giá trị `yyyy-MM-dd` trên địa chỉ thành giá trị của `RangePicker`, kiểm khoảng ≤ 12 tháng (`NFR-42`). `lib/i18n/antdLocale.ts` nạp `dayjs/locale/vi` và đổi ngôn ngữ của dayjs cùng lúc với antd — tên tháng, thứ trong lịch theo ngôn ngữ giao diện |
| **Lưu ý** | Định dạng ngày giờ để hiển thị KHÔNG dùng dayjs mà dùng `utils/format/` (§5.4). Chưa có trong `03` §3.1 — nợ |
| **Tài liệu** | https://day.js.org/docs/en/installation/installation |

## 5.4. `Intl` — định dạng ngày, giờ, số

| | |
|---|---|
| **Loại** | API của trình duyệt (`Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`, `Intl.NumberFormat`), không cần cài |
| **Công dụng** | Định dạng theo vùng: ngày giờ theo múi giờ chỉ định, thời gian tương đối ("5 phút trước", "hôm qua"), số và tiền tệ |
| **Cách dùng trong dự án** | Chỉ qua `utils/format/`: `dateTime.ts` — `formatDateTime` (dạng cố định `dd/MM/yyyy HH:mm[:ss]`, múi giờ `Asia/Ho_Chi_Minh` vì máy chủ trả UTC — `07` §1.6), `formatRelativeTime` (tương đối dưới 7 ngày rồi chuyển sang ngày giờ cụ thể — `02` SCR-07 mục d), `toApiDate` (ngày gửi máy chủ theo giờ Việt Nam); `number.ts` — `formatNumber`, `formatVnd`, `formatBytes`; `locale.ts` — ngôn ngữ giao diện → mã vùng (`vi-VN`, tiếng Anh dùng `en-GB` để vẫn viết ngày trước tháng) |
| **Lưu ý** | Màn hình không tự gọi `toLocaleString` hay `Intl` — luôn qua `utils/format/` để cả hệ thống một dạng |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl |

## 5.5. Blob và `URL.createObjectURL`

| | |
|---|---|
| **Loại** | API của trình duyệt, không cần cài |
| **Công dụng** | Giữ nội dung tệp nhận về trong bộ nhớ và cho trình duyệt lưu nó thành tệp, không mở tab mới |
| **Cách dùng trong dự án** | `lib/api/http.ts` → `http.download()` gọi điểm cuối tệp với `responseType: 'blob'`, lấy tên tệp từ `Content-Disposition` (ưu tiên `filename*` UTF-8 — `07` §1.10). `lib/api/download.ts` → `saveFile()` tạo liên kết tạm, bấm, rồi thu hồi địa chỉ sau 1 giây. Lỗi của điểm cuối tệp là envelope JSON nằm trong Blob — `lib/api/responseInterceptor.ts` đọc ra để vẫn có `MSG-*` đúng. Nút dùng chung: `components/data-table/ExportButton.tsx` |
| **Lưu ý** | Mock xuất tệp `.xlsx` dựng ở trình duyệt (§5.26); máy chủ thật trả xlsx (`07` EP-02-02). Kiểm thử phải chờ tệp tải xong rồi mới đóng trang — Edge đóng cả trình duyệt nếu ngữ cảnh đóng khi tệp còn đang tải |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/URL/createObjectURL_static |

## 5.6. CSS `color-mix()`

| | |
|---|---|
| **Loại** | Hàm màu của CSS, không cần cài |
| **Hỗ trợ** | Chrome/Edge 111+, Firefox 113+, Safari 16.2+ |
| **Công dụng** | Trộn hai màu theo tỉ lệ ngay trong trình duyệt |
| **Cách dùng trong dự án** | `components/notification/NotificationRow.tsx`: nền dòng thông báo chưa đọc = `color-mix(in srgb, colorPrimaryBg 45%, colorBgContainer)` — nền nhạt theo màu của từng tenant (`02` SCR-07 mục c), nhạt hơn ô biểu tượng để ô vẫn nổi |
| **Lưu ý** | Trình duyệt không hỗ trợ thì bỏ nền — dòng chưa đọc vẫn nhận ra nhờ chấm tròn đặc và chữ đậm. Chưa có trong `03` §3.1 — nợ |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/CSS/color_value/color-mix |

## 5.7. jsPDF và html2canvas — xuất PDF ở trình duyệt

| | |
|---|---|
| **Tên gói** | `jspdf` 4.2.1 (MIT) · `html2canvas` 1.4.1 (MIT). Cả hai đã có trong `package.json` từ bản nền; lô L03 là lần đầu mã dùng tới. jsPDF được nâng từ 3.0.4 lên 4.2.1 vì 3.0.4 có lỗ hổng mức nghiêm trọng (`npm audit`) |
| **Công dụng** | html2canvas chụp một khối DOM thành ảnh; jsPDF đặt ảnh đó vào trang A4 và lưu thành tệp PDF — không cần máy chủ sinh PDF (`07` §1.10, `03` §3.1) |
| **Cách dùng trong dự án** | Chỉ qua `lib/export/pdf.ts` → `exportElementToPdf(element, filename)`: **nạp lười** hai thư viện bằng `import()` khi người dùng bấm, nên chúng nằm ở gói riêng, không vào gói tải đầu (đo 14/10/2026: gói tải đầu 373,2 kB gzip, hai thư viện tách ra `jspdf.es.min-*.js`, `html2canvas.esm-*.js`). Khối hoá đơn để chụp là `features/platform/components/InvoicePrintView.tsx` — màu cố định nền trắng, không theo giao diện tối hay màu tenant; nút `InvoicePdfButton.tsx` dựng khối đó ngoài vùng nhìn thấy qua portal, chụp, rồi gỡ đi |
| **Lưu ý** | Chụp ảnh giữ đúng phông và dấu tiếng Việt mà không phải nhúng phông TTF vào jsPDF (phông mặc định của jsPDF không có dấu tiếng Việt); đổi lại chữ trong PDF là ảnh, không chọn chép được. Lỗi khi sinh tệp hiện một dòng chữ cạnh nút. Lô L04 dùng lại cho *Xuất biên bản kiểm chứng* ở SCR-28 (chụp cả vùng bốn khối kèm dòng đầu ghi phạm vi, thời điểm). Lô L05 thêm `exportElementToPng` (ảnh PNG) và `exportElementToPdfPages` (A4 ngang, chia nhiều trang khi sơ đồ lớn) cho xuất sơ đồ tổ chức SCR-31 — chi tiết §6.3; chụp với cửa sổ ảo đủ rộng (`windowWidth`, `windowHeight`) để sơ đồ rộng hơn màn hình vẫn trọn. Lô L07 tách phần nút xuất thành `components/diagram/DiagramExportButton.tsx` dùng chung — sơ đồ tổ chức SCR-31 và sơ đồ quy trình SCR-49 cùng dùng. Lô L09: `exportElementToPdfPages` nhận thêm hướng trang (`'portrait'`) — nút *In đơn* ở SCR-54 (`features/ticket/components/TicketPrintButton.tsx`) dựng bản in nội dung đơn + các bước, đặt sau trang ở lớp `z-index` âm (khối ngoài khung nhìn chụp ra ảnh trắng), chụp thành PDF A4 dọc nhiều trang |
| **Tài liệu** | https://raw.githack.com/MrRio/jsPDF/master/docs/index.html · https://html2canvas.hertzen.com/documentation |

## 5.8. Clipboard API

| | |
|---|---|
| **Loại** | API của trình duyệt (`navigator.clipboard.writeText`), không cần cài |
| **Công dụng** | Ghi một chuỗi vào bộ nhớ tạm, người dùng dán được ở ứng dụng khác |
| **Cách dùng trong dự án** | `features/platform/pages/InvoiceDetailPage.tsx`: nút *Sao chép liên kết thanh toán* lấy liên kết có chữ ký (EP-03-31) rồi ghi vào bộ nhớ tạm, báo MSG-06 (`02` SCR-18 mục e) |
| **Lưu ý** | Chỉ chạy ở ngữ cảnh an toàn (HTTPS hoặc `localhost`) và có thể bị người dùng chặn — khi ghi lỗi, trang hiện liên kết trong hộp thoại kèm nút chép của antd (`Typography.Text copyable`) để tự chép |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Clipboard/writeText |

## 5.9. `File` và `FormData` — tải tệp lên

| | |
|---|---|
| **Loại** | API của trình duyệt, không cần cài |
| **Công dụng** | `File` giữ tệp người dùng chọn (tên, kích thước, nội dung); `FormData` đóng gói tệp thành thân yêu cầu `multipart/form-data` — Axios tự đặt header khi thân là `FormData` |
| **Cách dùng trong dự án** | `components/upload/FileDropInput.tsx` nhận một `File`, kiểm đuôi và dung lượng ngay ở trình duyệt (`.sql`/`.zip`, ≤ 2 GB ở SCR-23) trước khi gửi. `features/platform/api/operationsHttpApi.ts` → `inspectRestore()` gói tệp vào `FormData` phần `file` rồi `http.post` tới EP-03-40. Bộ mock đọc nội dung tệp bằng `File.text()` để lấy mã tenant, thời điểm sao lưu ở dòng đầu. Lô L05: logo ở SCR-37 cũng qua `FileDropInput` (`png`, `jpg`, `jpeg`, `svg`, ≤ 1 MB), `features/organization/api/brandingHttpApi.ts` → `uploadLogo()` gửi `FormData` bằng `http.put` tới EP-05-40 ngay khi chọn tệp. Lô L11: `features/assistant/api/knowledgeHttpApi.ts` → `uploadDocument()` gửi mỗi tệp một yêu cầu riêng, `FormData` gồm phần `file` và phần `meta` là `Blob` JSON (tên, mô tả, phạm vi) tới EP-11-02; `replaceFile()` gửi phần `file` tới EP-11-06. Bộ mock đọc tệp chữ thuần bằng `File.text()` để chia đoạn thật |
| **Lưu ý** | Kiểm ở trình duyệt chỉ để báo sớm (MSG-54) — máy chủ vẫn kiểm lại. Kiểm thử tải tệp lên phải đặt đúng tên tệp: tệp tạm Playwright lưu khi tải về không mang đuôi `.sql` nên bị chặn đúng như tệp sai định dạng |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/FormData |

## 5.10. Web Crypto — số ngẫu nhiên an toàn

| | |
|---|---|
| **Loại** | API của trình duyệt (`crypto.getRandomValues`, `crypto.randomUUID`), không cần cài |
| **Công dụng** | Sinh số ngẫu nhiên đủ mạnh cho mục đích bảo mật — khác `Math.random()` vốn đoán trước được |
| **Cách dùng trong dự án** | `features/platform/components/CreateSystemAdminDrawer.tsx`: nút *Sinh ngẫu nhiên* tạo mật khẩu ban đầu 12 ký tự có cả chữ và số (BR-15), bỏ các ký tự dễ nhầm `l`, `1`, `O`, `0` (`02` SCR-25 mục d). Bộ mock dùng `crypto.randomUUID()` cho mã lần nâng cấp (`run_code`, `06` §3.2.9) |
| **Lưu ý** | Chỉ có ở ngữ cảnh an toàn (HTTPS hoặc `localhost`) |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Crypto/getRandomValues |

## 5.11. `performance.now()` — đo thời gian chạy

| | |
|---|---|
| **Loại** | API của trình duyệt, không cần cài |
| **Công dụng** | Mốc thời gian đơn điệu, chính xác dưới mili giây — không bị ảnh hưởng khi đồng hồ hệ thống đổi |
| **Cách dùng trong dự án** | `features/tenancy/components/useTimedAction.ts`: đo từ lúc bấm tới lúc có kết quả của mỗi phép thử ở SCR-28 (khối ②, ③, ④), hiện *"Thời gian chạy: N ms"* (`02` SCR-28 mục f) |
| **Lưu ý** | Đo cả thời gian mạng của lời gọi — đủ cho mục đích trình diễn, không dùng làm số đo hiệu năng máy chủ |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Performance/now |

## 5.12. `FileReader`, `Image`, `DOMParser` — kiểm và làm sạch ảnh

| | |
|---|---|
| **Loại** | API của trình duyệt, không cần cài |
| **Công dụng** | `Image` nạp từ data URL đọc kích thước điểm ảnh của tệp ảnh (cả SVG có `viewBox`); `FileReader.readAsDataURL` đọc nội dung ảnh thành chuỗi `data:`; `DOMParser` + `XMLSerializer` phân tích tệp SVG để gỡ phần nguy hiểm |
| **Cách dùng trong dự án** | `utils/file/imageFile.ts`: `fileExtension`, `readImageSize`, `readFileAsDataUrl`. Trang Nhận diện doanh nghiệp (`features/organization/pages/BrandingPage.tsx`) kiểm cạnh dài ≤ 1024 px trước khi gửi; quá thì báo MSG-84, không gửi. Bộ mock (`testing/mocks/brandingMockApi.ts`) kiểm lại đuôi, dung lượng, kích thước như máy chủ, và làm sạch SVG: gỡ thẻ `script`, `foreignObject`, `iframe`, `object`, `embed`, mọi thuộc tính `on…` và liên kết `javascript:` |
| **Lưu ý** | Máy chủ thật vẫn phải tự làm sạch SVG (`07` EP-05-40) — kiểm ở trình duyệt chỉ để báo lỗi sớm. Logo ở mock lưu ở khoá `localStorage` riêng từng doanh nghiệp (`testing/mocks/imageStore.ts`, dùng chung với ảnh đại diện) để dữ liệu mock chính không phình. **Không nạp ảnh bằng `URL.createObjectURL` (`blob:`)**: header CSP khuyến nghị ở README frontend chỉ cho ảnh `'self' data:`, nạp `blob:` bị chặn và mọi logo, ảnh đại diện đều bị báo không mở được (phát hiện 21/10/2026 khi chạy e2e trên bản dựng có CSP) |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/FileReader · https://developer.mozilla.org/docs/Web/API/DOMParser |

## 5.13. Độ tương phản màu theo WCAG

| | |
|---|---|
| **Loại** | Công thức của chuẩn trợ năng WCAG 2.x, tự viết, không thư viện |
| **Công dụng** | Tính độ sáng tương đối của màu rồi tỷ lệ tương phản với chữ trắng, từ 1 tới 21 |
| **Cách dùng trong dự án** | `utils/color/contrast.ts`: `contrastWithWhite`, ngưỡng `MIN_READABLE_CONTRAST` = 4.5. SCR-37 hiện cảnh báo khi màu chủ đạo dưới ngưỡng nhưng vẫn cho lưu (`02` SCR-37); bộ mock trả cùng số đo ở `contrastRatio` |
| **Tài liệu** | https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio |

## 5.14. Biểu mẫu động dựng từ cấu hình

| | |
|---|---|
| **Loại** | Kỹ thuật tự viết trên `Form` của antd 5.29.3, không thêm thư viện |
| **Công dụng** | Dựng biểu mẫu từ danh sách trường mà quản trị doanh nghiệp tự khai (7 kiểu trường, nhãn, gợi ý, chú thích, giá trị điền sẵn, ràng buộc, câu lỗi tuỳ biến) — không cần lập trình viên viết màn mới cho từng loại đơn |
| **Cách dùng trong dự án** | Ba lớp: `lib/forms/fieldRules.ts` — hàm thuần, không React: `checkFieldValue` kiểm một giá trị theo kiểu + ràng buộc và trả loại lỗi kèm tham số; `checkFieldDefinition` kiểm cấu hình một trường ở trình dựng; `parseDefaultValue` đọc giá trị điền sẵn. Bộ mock (`testing/mocks/formTemplateMockApi.ts`, `engine/conditionFields.ts`) dùng chung các hàm này nên giao diện và "máy chủ" kiểm cùng một luật. `components/form-renderer/FieldControl.tsx` — ô nhập theo kiểu: `Input`, `Input.TextArea` tự giãn, `InputNumber`, `DatePicker` (chặn ngày ngoài khoảng bằng `disabledDate`), `Select`, `Checkbox` một ô hoặc `Checkbox.Group`, `Upload` với `beforeUpload` trả `false` (chỉ chọn tệp để kiểm đuôi, dung lượng, không tải lên). `components/form-renderer/DynamicForm.tsx` — `Form` dựng từ danh sách trường, mỗi `Form.Item` có một luật `validator` gọi `checkFieldValue`; câu lỗi lấy câu tuỳ biến của trường, trống thì câu mặc định theo ngôn ngữ (`fieldErrorText.ts`, khoá `common:fieldRule.*`). Dùng ở trang xem trước SCR-43 và khối "Thử nhập" của hộp thuộc tính trường SCR-42-M1. Lô L09 dùng ở trang soạn đơn SCR-52: `DynamicForm` nhận thêm `initialValues` (giá trị đơn nháp đè lên giá trị điền sẵn), `renderFileField` (trang tự dựng ô tệp tải lên thật — `features/ticket/components/TicketFileField.tsx`: kiểm đuôi, dung lượng ngay khi chọn, giữ tệp trong trình duyệt, tải lên sau khi lưu nháp), chia khối 10 trường gập mở được khi mẫu đơn quá 15 trường (khối gập chỉ ẩn, ô vẫn trong biểu mẫu). Giá trị chỉ đọc hiện bằng `components/form-renderer/FieldValueView.tsx` (chi tiết đơn, bản in). `form.validateFields()` trả danh sách ô lỗi → trang tự dựng tóm tắt *Còn N trường cần sửa* kèm nút nhảy tới ô (`form.scrollToField`, `form.focusField`) |
| **Lưu ý** | Mốc ngày nhỏ nhất, lớn nhất lưu dạng số `yyyyMMdd` (cột thập phân của tài liệu CSDL). Đổi bộ trường (xem phiên bản khác) thì đặt `key` mới cho biểu mẫu để dựng lại giá trị điền sẵn. Biểu thức định dạng chỉ kiểm được cú pháp ở trình duyệt; giới hạn thời gian khớp để chặn biểu thức gây treo là việc của máy chủ thật |
| **Tài liệu** | https://ant.design/components/form · https://ant.design/components/upload |

## 5.15. IndexedDB — kho tệp của dữ liệu mock

| | |
|---|---|
| **Loại** | API của trình duyệt (`indexedDB.open`, giao dịch, `IDBObjectStore.put/get/delete`), không cần cài |
| **Công dụng** | Lưu dữ liệu lớn (kể cả `Blob`) trong trình duyệt, theo từng khoá, sống qua lần tải lại trang |
| **Cách dùng trong dự án** | **Chỉ chế độ mock** — `testing/mocks/fileStore.ts` (bị loại khỏi bản dựng http). Cơ sở dữ liệu `sflow-mock-files`, một kho `files`: khoá `<mã doanh nghiệp>/<khoá đơn>/<khoá tệp>` → nội dung tệp đính kèm. Vùng dữ liệu mock (localStorage) chỉ giữ thông tin tệp và khoá kho, nên dữ liệu chính và bản sao lưu không phình theo tệp. Tệp của đơn mẫu không có trong kho (khoá `seed:`) — tải về nhận một tệp PDF mẫu dựng sẵn (`testing/mocks/placeholderFile.ts`). Lô L11: tệp tài liệu tri thức lưu ở khoá `<mã doanh nghiệp>/knowledge/<khoá tài liệu>/<thế hệ tệp>` — mỗi lần thay tệp một thế hệ mới, bản cũ bị xoá khi bản mới kích hoạt |
| **Lưu ý** | localStorage chỉ chứa khoảng 5 MB nên không dùng được cho tệp tới 5 MB mỗi tệp. Trình duyệt chặn IndexedDB (cửa sổ ẩn danh…) thì đọc trả rỗng và tải về nhận tệp mẫu thay thế — lỗi không chặn nghiệp vụ. Máy chủ thật lưu tệp ngoài thư mục web, đường dẫn tách theo doanh nghiệp |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/IndexedDB_API |

## 5.16. Phím tắt bàn phím toàn cục

| | |
|---|---|
| **Loại** | Sự kiện `keydown` của `window`, không cần cài |
| **Công dụng** | Ctrl+K (⌘K trên máy Mac) đưa con trỏ vào ô tìm mã đơn ở mọi trang khu doanh nghiệp — như ô tìm trên bản Figma mẫu |
| **Cách dùng trong dự án** | `components/layout/TicketCodeSearch.tsx`: đăng ký trong `useEffect`, gỡ khi thành phần rời trang; chặn hành vi mặc định của trình duyệt (Ctrl+K là ô tìm của thanh địa chỉ). Ô tìm tra đúng mã đơn qua cổng `lib/directory/ticketLookupApi.ts` (dùng lại các danh sách đơn theo quyền, không có điểm cuối riêng) |
| **Lưu ý** | Nhãn `Ctrl K` hiện ở cuối ô cho người dùng biết phím tắt. Không thêm phím tắt nào khác để tránh đụng phím của trình đọc màn hình |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Element/keydown_event |

---

## 5.17. Nhận diện loại tệp theo nội dung

| | |
|---|---|
| **Loại** | API của trình duyệt (`Blob.arrayBuffer`, `TextDecoder` với `fatal` và bảng mã `latin1`), không cần cài |
| **Công dụng** | Đọc byte của tệp để biết loại thật thay vì tin đuôi tệp: PDF bắt đầu bằng `%PDF-`; DOCX, XLSX là tệp nén bắt đầu bằng `PK` và chứa mục `word/document.xml` hoặc `xl/workbook.xml` (tên mục trong tệp nén nằm ở dạng chữ, đọc thẳng được); chữ thuần là UTF-8 hợp lệ, không có byte 0. Đếm trang PDF bằng số đối tượng `/Type /Page`; PDF không có `/Font` coi như bản quét ảnh |
| **Cách dùng trong dự án** | `lib/knowledge/fileRules.ts` — `inspectKnowledgeFile(file, name)` trả loại thật, đuôi thật để báo lỗi, số trang, có lớp chữ hay không, lý do bị loại (`TYPE`, `SIZE`, `EMPTY`, `PAGES`). Trang tải tài liệu (`features/assistant/pages/KnowledgeUploadPage.tsx`) kiểm từng tệp ngay khi chọn và báo trên dòng tệp (MSG-84, MSG-120); bộ mock (`testing/mocks/knowledgeMockApi.ts`) gọi cùng hàm như máy chủ kiểm lại |
| **Lưu ý** | Chỉ để báo lỗi sớm — máy chủ thật kiểm lại bằng thư viện đọc tệp (Apache POI, bộ đọc PDF). Không đếm được số dòng XLSX ở trình duyệt (nội dung nén), giới hạn 10.000 dòng do máy chủ kiểm. Đọc cả tệp vào bộ nhớ (tối đa 20 MB) |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Blob/arrayBuffer · https://developer.mozilla.org/docs/Web/API/TextDecoder |

## 5.18. Tiến trình tải lên

| | |
|---|---|
| **Tên gói** | `axios` — đã có từ bản nền, chỉ dùng trong `lib/api/`; mục này ghi cách dùng mới. MIT |
| **Công dụng** | `onUploadProgress` báo số byte đã gửi trên tổng số byte trong lúc gửi thân yêu cầu |
| **Cách dùng trong dự án** | `features/assistant/api/knowledgeHttpApi.ts` truyền `onUploadProgress` qua tuỳ chọn của `http.post` / `http.put`, đổi thành phần trăm cho trang (kiểu sự kiện khai riêng, không nhập Axios ngoài `lib/api/` — luật ESLint). Thanh tiến trình riêng từng dòng tệp ở SCR-62; tệp lỗi không dừng tệp khác. Bộ mock giả lập các mốc 20 → 100 % |
| **Tài liệu** | https://axios-http.com/docs/req_config |

## 5.19. Tải theo lô bằng TanStack Query

| | |
|---|---|
| **Tên gói** | `@tanstack/react-query` — đã có từ bản nền; mục này ghi cách dùng mới. MIT |
| **Công dụng** | `useInfiniteQuery` giữ nhiều trang của cùng một danh sách trong một khoá truy vấn, tải trang kế bằng `fetchNextPage()`, biết còn trang hay không qua `getNextPageParam` |
| **Cách dùng trong dự án** | `features/assistant/api/chatQueries.ts` — `useChatMessages(sessionId)`: mỗi lô 50 tin (`MESSAGE_BATCH_SIZE`), máy chủ trả mới nhất trước nên lô đầu là các tin gần nhất; trang ghép các lô rồi xếp lại theo khoá tin (`utils/chatThread.ts` → `toExchanges()` ghép câu hỏi với câu trả lời của nó). Cuộn lên gần đỉnh khung hội thoại (dưới 40 px) hoặc bấm *Xem tin nhắn cũ hơn* thì tải lô kế (`AssistantChatPage.tsx`). `useChatSessionFeed` — danh sách phiên của trang lịch sử trên điện thoại, mỗi lô 20 phiên, cuộn tới cuối thì tải lô kế (§8.11) |
| **Lưu ý** | Hỏi trợ lý dùng `useMutation` với `onSettled` làm mới cả nhóm `chat` — cả khi dịch vụ trả lời lỗi (máy chủ đã giữ câu hỏi) và khi câu trả lời về muộn sau lúc người hỏi bấm *Dừng chờ* |
| **Tài liệu** | https://tanstack.com/query/v5/docs/framework/react/guides/infinite-queries |

## 5.20. Mở PDF đúng trang

| | |
|---|---|
| **Loại** | API của trình duyệt (`window.open`, `URL.createObjectURL`, đoạn `#page=N` của trình xem PDF dựng sẵn), không cần cài |
| **Công dụng** | Mở tệp gốc ở thẻ mới và nhảy thẳng tới trang chứa đoạn được trích |
| **Cách dùng trong dự án** | `components/knowledge/SourceModal.tsx` → nút *Mở tài liệu gốc*: với PDF có số trang, mở thẻ trống **ngay trong cú bấm**, tải tệp qua `lib/knowledge/knowledgeSourceApi.ts` (điểm cuối tải tệp gốc), rồi đặt địa chỉ thẻ thành `blob:…#page=N`; thu hồi địa chỉ tạm sau 60 giây. Ngay sau khi mở, đặt `tab.opener = null` để trang trong thẻ mới không với ngược về ứng dụng. Loại tệp khác (DOCX, TXT, XLSX) tải về bằng `saveFile()` (§5.5). Tải lỗi (tài liệu vừa bị xoá, vừa mất quyền) thì đóng thẻ trống và báo MSG-135 |
| **Lưu ý** | Mở thẻ sau khi chờ tải xong thì trình duyệt coi là cửa sổ tự bật và chặn — vì vậy mở trước rồi mới tải. Đoạn `#page=` là quy ước của trình xem PDF của Chromium, Firefox, Safari; trình xem khác có thể bỏ qua và mở trang 1 |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Window/open · https://datatracker.ietf.org/doc/html/rfc8118#section-3 |

## 5.21. `KeyboardEvent.isComposing`

| | |
|---|---|
| **Loại** | Thuộc tính của sự kiện bàn phím, không cần cài |
| **Công dụng** | Cho biết phím vừa bấm thuộc một lượt ghép chữ của bộ gõ (IME) — với bộ gõ tiếng Việt, Enter lúc đó là chốt chữ có dấu chứ không phải gửi |
| **Cách dùng trong dự án** | `features/assistant/components/chat/QuestionComposer.tsx`: Enter gửi câu hỏi, Shift+Enter xuống dòng, `event.nativeEvent.isComposing` đúng thì bỏ qua. Ô nhập tự giãn 1–6 dòng (`Input.TextArea autoSize` của antd); kiểm độ dài 3–2.000 ký tự trước khi gửi, bộ đếm hiện khi còn dưới 200 ký tự |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/KeyboardEvent/isComposing |

## 5.22. Hiển thị định dạng cơ bản tự dựng

| | |
|---|---|
| **Loại** | Kỹ thuật, không thư viện |
| **Công dụng** | Hiện câu trả lời của trợ lý có định dạng cơ bản — đoạn văn, chữ đậm `**…**`, danh sách (dòng bắt đầu `- `), bảng (dòng `| … |`) — mà không chèn HTML từ máy chủ |
| **Cách dùng trong dự án** | `features/assistant/components/chat/AnswerContent.tsx`: `parseBlocks()` chia nội dung theo dòng thành khối; mỗi dòng tách bằng một biểu thức chính quy thành mẩu chữ đậm, dấu trích dẫn `[n]` (thành nút mở popup nguồn), mã đơn có trong `ticketRefs` của câu trả lời (thành liên kết tới trang chi tiết đơn), chữ thường — tất cả dựng thành phần React. Không có ảnh, không có liên kết ra ngoài |
| **Vì sao không dùng thư viện markdown** | `react-markdown`, `marked` hiểu đủ cú pháp markdown (liên kết, ảnh, HTML thô) — rộng hơn mức tài liệu đặc tả cho phép, lại thêm một thư viện vào gói. Câu trả lời của máy chủ chỉ dùng bốn dạng trên nên tự dựng vừa đủ và không có đường chèn mã |
| **Tài liệu** | https://react.dev/reference/react-dom/components/common#dangerously-setting-the-inner-html (lý do tránh chèn HTML) |

## 5.23. React Router 7 — chế độ khai báo

| | |
|---|---|
| **Tên gói** | `react-router` 7.18.4, MIT. Thay `react-router-dom` 6.30 từ lần rà soát toàn bộ (20/10/2026) — bản 7 gộp hai gói làm một, mọi import đổi từ `'react-router-dom'` sang `'react-router'` |
| **Công dụng** | Ánh xạ địa chỉ trang sang thành phần màn, đọc tham số đường dẫn (`useParams`) và tham số truy vấn (`useSearchParams`), chuyển hướng khai báo (`<Navigate>`), khung lồng (`<Outlet>`) |
| **Cách dùng trong dự án** | `routes/index.tsx` dựng `<BrowserRouter>` + `<Routes>`; cây tuyến chia `publicRoutes`, `adminRoutes`, `tenantRoutes`, `sharedRoutes`, `devRoutes`, đường dẫn từng màn lấy từ `config/screens.ts` qua `pathOf()`. Chuyển màn chỉ qua `useAppNavigate()` và `<TransitionLink>` (để có hiệu ứng chuyển màn) — ESLint chặn `useNavigate`, `Link`, `NavLink` của gói này ở mọi chỗ khác. Bộ lọc, trang, sắp xếp của bảng nằm trên địa chỉ trang qua `useSearchParams` (`components/data-table/useTableParams.ts`) |
| **Vì sao lên bản 7** | `npm audit` báo hai lỗ hổng mức trung bình ở mọi bản 6: chuyển hướng ra ngoài qua dấu `\` trong `<Link>`/`useNavigate`, và chèn hàm dựng khi khôi phục lỗi ở chế độ máy chủ dựng trang. Bản vá chỉ có từ 7.18.0 trở lên |
| **Lưu ý** | Vẫn ở **chế độ khai báo**, không chuyển sang data router (`createBrowserRouter`) hay chế độ framework — hiệu ứng chuyển màn tự gọi View Transitions (§2.2). Hai cờ `v7_startTransition`, `v7_relativeSplatPath` đã bật sẵn ở bản 6 nên lên bản 7 không đổi hành vi; prop `future` đã bỏ. Bản 7 cần Node ≥ 20. `03` §3.1 còn ghi bản 6 — nợ |
| **Tài liệu** | https://reactrouter.com/start/declarative/installation · https://reactrouter.com/upgrading/v6 |
## 5.24. Plugin Vite chặn địa chỉ của máy chủ dev

| | |
|---|---|
| **Tên gói** | `vite` 6.4.3 — đã có từ bản nền; mục này ghi cách dùng mới (hook `configureServer` của plugin). MIT |
| **Công dụng** | Gắn một middleware vào máy chủ dev **trước** các middleware có sẵn của Vite, trả 403 cho mọi yêu cầu tới `/__open-in-editor` |
| **Cách dùng trong dự án** | `vite.config.ts` → `blockOpenInEditor()` (`apply: 'serve'` — chỉ khi chạy `npm run dev`, bản dựng không có). Middleware gắn thẳng trong `configureServer` (không trả hàm) nên chạy trước của Vite |
| **Vì sao** | `npm audit` (21/10/2026) báo lỗ hổng mức cao ở Vite ≤ 6.4.3: gói `launch-editor` mà Vite dùng để mở tệp từ lớp báo lỗi có thể bị lợi dụng chạy lệnh tuỳ ý trên Windows (GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw, GHSA-587h-7wmj-h5pm). Một trang web lạ đang mở trên cùng máy chỉ cần gửi yêu cầu tới `localhost:5173/__open-in-editor` là chạm được. Bản vá 6.4.5 phát hành cùng ngày — chưa nâng vì gói vừa phát hành chưa qua thời gian kiểm chứng; chặn đường vào trước. Ứng dụng mất duy nhất nút *mở tệp trong trình soạn thảo* trên lớp báo lỗi của Vite |
| **Lưu ý** | Giữ plugin cả sau khi nâng Vite — tính năng không dùng thì đóng. Kiểm: chạy máy chủ dev rồi gọi `/__open-in-editor?file=src/main.tsx` phải nhận 403. `npm audit` vẫn báo cho tới khi nâng phiên bản (công cụ chỉ nhìn số phiên bản) |
| **Tài liệu** | https://vite.dev/guide/api-plugin#configureserver · https://github.com/advisories/GHSA-698v-4r3x-3vcv |

## 5.25. Nạp bản dịch theo ngôn ngữ — `import.meta.glob` + `addResourceBundle`

| | |
|---|---|
| **Loại** | Tính năng của Vite (`import.meta.glob`) + hàm của i18next (`addResourceBundle`, `hasResourceBundle`) — không thêm gói |
| **Công dụng** | Chỉ tải bản dịch của ngôn ngữ đang dùng. Tiếng Việt (mặc định) gộp sẵn để màn đầu hiện ngay; 10 tệp tiếng Anh thành 10 khối riêng, chỉ tải khi người dùng chọn tiếng Anh hoặc hồ sơ ghi tiếng Anh |
| **Cách dùng trong dự án** | `lib/i18n/i18n.ts`: `import.meta.glob('/src/locales/en/*.json', { import: 'default' })` cho bảng *đường dẫn → hàm tải*; `loadLanguage(lng)` tải đủ 10 không gian tên rồi `addResourceBundle`, gọi trùng thì chờ chung một lần tải, tiếng Việt trả ngay. `lib/i18n/languageSync.ts`: `applyLanguage` (khi nạp phiên) **tải trước rồi mới đổi** — tải hỏng thì giữ tiếng Việt và báo *"Không tải được dữ liệu"*, không chặn đăng nhập; `changeLanguage` (người dùng tự chọn) tải hỏng thì báo lỗi cho người dùng. `lib/store/sessionActions.ts` chờ `applyLanguage` xong mới coi phiên đã nạp — người dùng tiếng Anh không thấy giao diện tiếng Việt chớp qua. Luật ESLint `no-restricted-syntax` cấm gọi `changeLanguage` thẳng trên đối tượng i18next ở chỗ khác |
| **Kết quả đo** | `vite build` 02/11/2026: các tệp tải lúc mở trang (khối chính + khối dùng chung + CSS) **462 → 418 kB gzip** (−45 kB, ~10 %) |
| **Lưu ý** | Đổi thẳng qua i18next khi bản dịch chưa nạp thì màn hiện khoá dịch hoặc rơi về tiếng Việt và **không tự vẽ lại** khi bản dịch về sau (react-i18next mặc định không theo dõi sự kiện thêm bản dịch) — vì vậy mọi lần đổi phải qua `applyLanguage`. Không dùng `Suspense` theo không gian tên: lợi thêm ít mà mọi trang phải có ranh giới chờ |
| **Tài liệu** | https://vite.dev/guide/features#glob-import · https://www.i18next.com/overview/api#addresourcebundle |

## 5.26. write-excel-file, read-excel-file — tệp Excel ở trình duyệt

| | |
|---|---|
| **Loại** | Hai thư viện JavaScript cùng tác giả, MIT: `write-excel-file` 4.1.1 (ghi, kèm `fflate` nén zip), `read-excel-file` 9.3.12 (đọc). Ghim đúng phiên bản trong `package.json` |
| **Công dụng** | Dựng tệp `.xlsx` thật ngay trên trình duyệt thay cho CSV — Excel ở máy vùng Việt Nam tách cột bằng dấu `;` nên CSV dồn mọi thứ vào cột A, số điện thoại mất số 0 đầu. Đọc tệp `.xlsx` người dùng tải lên ở mock |
| **Cách dùng trong dự án** | `lib/export/xlsx.ts` → `toXlsxFile(sheets, filename)`: mỗi bảng một trang tính (tên tiếng Việt, bỏ ký tự Excel cấm, cắt 31 ký tự); dòng tiêu đề in đậm, nền xám nhạt, cố định khi cuộn (`stickyRowsCount: 1`); cột rộng theo chữ dài nhất (8–60 ký tự); số giữ kiểu `Number`, chữ giữ kiểu `String`; chữ dài quá 60 ký tự hoặc có xuống dòng thì cho xuống dòng trong ô. Thư viện nạp lười (`import('write-excel-file/browser')`) nên không vào gói tải đầu. Dùng ở tệp dòng lỗi khi nhập nhân viên (chạy cả với máy chủ thật) và 9 điểm cuối xuất ở mock qua `testing/mocks/xlsx.ts`; báo cáo nhiều khối thành nhiều trang tính (`toSectionedXlsxFile` ở `testing/mocks/reportCommon.ts`) — như tệp của máy chủ. `testing/mocks/userImportMockApi.ts` đọc trang tính đầu bằng `readSheet` của `read-excel-file/browser`, bỏ dòng trống và dòng ghi chú `#` như với CSV. e2e đọc tệp tải về bằng `read-excel-file/node` |
| **Lưu ý** | `toXlsxFile` trả `Promise` (thư viện dựng tệp bất đồng bộ). Excel tự tính chiều cao dòng có ô xuống dòng khi mở tệp. Ngày đang xuất dạng chữ đã định dạng, không phải kiểu ngày của Excel |
| **Tài liệu** | https://gitlab.com/catamphetamine/write-excel-file · https://gitlab.com/catamphetamine/read-excel-file |

## 5.27. Menu antd nhiều dòng — luật CSS ghi đè

| | |
|---|---|
| **Loại** | CSS ghi đè thành phần antd |
| **Công dụng** | Mục menu thanh bên có tên dài xuống dòng thay vì bị cắt "…" (antd giữ mỗi mục một dòng, cao cố định 40 px) |
| **Cách dùng trong dự án** | `lib/theme/layout.css` (nạp ở `main.tsx`), lớp `sflow-sidebar-menu` gắn ở `components/layout/Sidebar.tsx`: mục và tiêu đề nhóm cao theo chữ, tối thiểu 40 px, `white-space: normal`. Tên doanh nghiệp ở đầu thanh bên (`components/brand/TenantLogo.tsx`) dùng `Typography.Paragraph` `ellipsis={{ rows: 3, tooltip }}` — tối đa ba dòng, quá nữa mới cắt kèm chú giải |
| **Lưu ý** | Luật antd bọc lớp băm trong `:where()` nên không cộng độ ưu tiên — bộ chọn hai lớp của mình đủ thắng, không cần `!important`. Đo bằng bộ quét mọi màn: 341 chỗ chữ bị cắt trước khi sửa → 0 |
| **Tài liệu** | https://ant.design/components/menu · https://ant.design/components/typography#ellipsis |

## 5.28. `sessionStorage` và sự kiện `storage` — mỗi thẻ một phiên ở chế độ mock

| | |
|---|---|
| **Loại** | API của trình duyệt (Web Storage), không cần cài |
| **Công dụng** | `localStorage` dùng chung mọi thẻ cùng địa chỉ và còn sau khi đóng trình duyệt; `sessionStorage` riêng từng thẻ, còn qua lần tải lại trang, mất khi đóng thẻ. Sự kiện `storage` báo cho **các thẻ khác** khi một thẻ ghi `localStorage` |
| **Cách dùng trong dự án** | **Chỉ chế độ mock** (để thử nhiều tài khoản cùng lúc trên cùng dữ liệu giả; API thật vẫn một phiên cho cả trình duyệt). `lib/store/token.ts`: mã đăng nhập ghi cả `localStorage` lẫn `sessionStorage` của thẻ; đọc thì ưu tiên mã của thẻ — thẻ mới mở chưa có thì nhận mã đăng nhập gần nhất của trình duyệt rồi giữ làm của mình; đăng xuất ghi dấu "đã đăng xuất" (chuỗi rỗng) vào thẻ để thẻ không tự nhận lại mã của thẻ khác; thôi nghe "thẻ khác đổi tài khoản thì tải lại trang". `testing/mocks/db.ts`: nghe `storage` của khoá dữ liệu mock — bỏ bản đang giữ trong bộ nhớ và phát sự kiện `sflow:mock-db-changed`; `testing/mocks/debugProbe.ts` nghe sự kiện đó, gom 300 ms rồi `queryClient.invalidateQueries({ refetchType: 'none' })` — đánh dấu dữ liệu cũ, **không** tải lại ngay |
| **Lưu ý** | Cửa sổ ẩn danh (InPrivate) và hồ sơ trình duyệt khác có `localStorage` riêng — dữ liệu giả ở đó là một bộ khác hẳn, không thấy thay đổi của cửa sổ thường. Mở thẻ bằng chuột giữa / Ctrl+bấm thì thẻ mới không chép `sessionStorage` mà nhận mã đăng nhập gần nhất. Không tải lại ngay khi thẻ khác ghi vì hộp đang mở sẽ đổi nội dung giữa chừng — máy chủ thật cũng không đẩy thay đổi tới (ca e2e hai thẻ lập hoá đơn phát hiện, 04/11/2026). `storage` không phát khi ghi lại đúng giá trị cũ nên các lượt đọc có ghi lại dữ liệu không gây vòng lặp |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Window/sessionStorage · https://developer.mozilla.org/docs/Web/API/Window/storage_event |

## 5.29. Tải lại khi quay lại thẻ — `refetchOnWindowFocus: 'always'`

| | |
|---|---|
| **Tên gói** | `@tanstack/react-query` — đã có từ bản nền; mục này ghi cách dùng mới. MIT |
| **Công dụng** | Khi thẻ hoặc cửa sổ được chọn lại, tải lại truy vấn đang hiện. `true` chỉ tải khi dữ liệu đã quá thời gian giữ (30 giây ở dự án); `'always'` tải mọi lần |
| **Cách dùng trong dự án** | Mặc định toàn ứng dụng giữ `false` (`lib/query/queryClient.ts`) để màn cấu hình không tải thừa. Hằng `REFRESH_ON_RETURN = { refetchOnWindowFocus: 'always' }` cùng tệp, trải vào các truy vấn người khác hay đổi: danh mục mẫu đơn, danh sách và số đơn theo tab, chi tiết đơn, dòng thời gian, hàng đợi việc chung (`features/ticket/api/ticketQueries.ts`), đề nghị chuyển việc và huỷ đơn (`requestQueries.ts`), bảng điều khiển doanh nghiệp (`features/report/api/reportQueries.ts`). Ví dụ: nhân viên để trang đơn mở, quản lý duyệt ở máy khác, nhân viên quay lại thẻ thấy ngay trạng thái mới — đúng cả máy chủ thật lẫn mock |
| **Lưu ý** | Không phải kênh thời gian thực: thẻ đang mở mà không rời đi thì không tự đổi (thông báo vẫn hỏi vòng 60 giây — §5.1) |
| **Tài liệu** | https://tanstack.com/query/v5/docs/framework/react/guides/window-focus-refetching |

## 5.30. Ô bẫy chống máy gửi tự động và cuộn tới khối

| | |
|---|---|
| **Loại** | Kỹ thuật biểu mẫu (honeypot) + API trình duyệt `Element.scrollIntoView` |
| **Công dụng** | **Ô bẫy:** một ô nhập người thật không thấy; máy gửi tự động điền mọi ô nên điền cả ô này → máy chủ nhận ra và bỏ qua. Không cần dịch vụ CAPTCHA bên ngoài (ngân sách 0đ, không làm khó người thật). **`scrollIntoView({ behavior: 'smooth', block: 'start' })`:** cuộn trang tới một phần tử |
| **Cách dùng trong dự án** | `features/platform/components/landing/ContactRequestForm.tsx`: ô `website` nằm trong thẻ `div aria-hidden` đẩy ra ngoài màn (`position: absolute; left: -10000px`), ô `tabIndex={-1}`, `autoComplete="off"` — người dùng bàn phím, trình đọc màn hình không gặp. Máy chủ (mock `testing/mocks/publicSiteMockApi.ts`) thấy ô có chữ thì **trả như thành công** nhưng không ghi, để máy gửi không biết mà thử cách khác; kèm giới hạn 3 lần gửi / 10 phút. `features/platform/pages/LandingPage.tsx`: nút *Đăng ký tư vấn*, *Xem demo*, *Chọn gói này*, liên kết *Xem demo* ở thẻ tính năng gọi `scrollToSection(id)` — cuộn mượt, hoặc nhảy thẳng (`behavior: 'auto'`) khi người xem bật giảm chuyển động; mỗi phần có `scroll-margin-top: 64px` để tiêu đề không nằm dưới đầu trang dính. Liên kết menu đầu trang, chân trang vẫn là neo `#bang-gia`… (đọc được khi tắt JavaScript) nhưng chặn mặc định rồi gọi cùng hàm |
| **Lưu ý** | Ô bẫy không chặn được kẻ viết riêng công cụ cho trang này — máy chủ thật vẫn phải giới hạn theo địa chỉ IP. `Result` của antd không chuyển thuộc tính `data-*` xuống phần tử — bọc thêm thẻ ngoài khi cần mã kiểm thử. Gọi `form.setFieldValue` khi bấm *Chọn gói này* làm antd in cảnh báo *"There may be circular references"* ở bản dev (hàm so sánh sâu của `rc-util` gặp lại cùng một mảng rỗng dùng chung) — báo nhầm, không ảnh hưởng hành vi |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Element/scrollIntoView · https://developer.mozilla.org/docs/Web/CSS/scroll-margin-top |

## 5.31. Tự tải lại trang khi tệp mã cũ mất sau deploy

| | |
|---|---|
| **Loại** | Kỹ thuật dùng API trình duyệt: `navigator.onLine`, `sessionStorage`, `window.location.reload()`, sự kiện `beforeunload` |
| **Công dụng** | Mỗi trang là một tệp `.js` có mã băm trong tên. Deploy bản mới thì tệp cũ biến mất; ai đang mở thẻ cũ bấm sang màn chưa từng mở sẽ nhận lỗi *"Failed to fetch dynamically imported module"*. `React.lazy` giữ mãi lỗi đó nên vẽ lại không ăn thua — phải tải lại cả trang để trình duyệt nhận danh sách tệp mới |
| **Cách dùng trong dự án** | `utils/route/chunkLoadError.ts`: `isChunkLoadError(error)` nhận ra lỗi tải mô-đun nhập động theo câu báo của Chrome/Edge, Firefox, Safari; `reloadOnceForNewVersion()` tải lại trang **một lần** — đánh dấu khoá `sflow.chunk-reload` ở `sessionStorage` trước khi tải lại, không tải lại khi `navigator.onLine` là `false` (mất mạng thì tải lại chỉ ra trang lỗi của trình duyệt). `routes/lazyPage.ts` gọi hàm này khi tải mã trang hỏng, xoá dấu khi tải thành công (`clearChunkReloadFlag`). `components/feedback/ErrorBoundary.tsx` nhớ lỗi bắt được có phải lỗi tải mã không — nếu có, nút *Thử lại* tải lại cả trang |
| **Lưu ý** | Dấu ở `sessionStorage` chặn vòng lặp vô hạn khi tệp hỏng thật trên máy chủ: lần thứ hai vẫn lỗi thì để trang báo lỗi. Trình duyệt chặn `sessionStorage` thì không tự tải lại. nginx phải trả 404 cho tệp `.js` không còn (§9.2) — trả `index.html` thì trình duyệt báo lỗi khác loại tệp Rời trang (gõ địa chỉ khác, bấm liên kết, tải lại) lúc trang đang tải mô-đun thì Firefox huỷ các lượt tải và báo đúng lỗi tải mô-đun — tự tải lại lúc đó chặn mất trang người dùng muốn mở. Vì vậy mô-đun nghe `beforeunload`, đặt cờ *đang rời trang* trong 5 giây (người dùng huỷ việc rời trang thì cờ tự hết) và không tự tải lại khi cờ bật (phát hiện 05/11/2026 khi kiểm với máy chủ thật; cũng là gốc của các ca e2e Firefox lỗi `NS_BINDING_ABORTED` sau đăng nhập). Gắn `beforeunload` làm Firefox không giữ trang trong bộ đệm quay lại (bfcache) — ứng dụng một trang nên không đáng kể |
| **Tài liệu** | https://react.dev/reference/react/lazy · https://developer.mozilla.org/docs/Web/API/Navigator/onLine · https://developer.mozilla.org/docs/Web/API/Location/reload |

## 5.32. `IntersectionObserver` và Page Visibility API

| | |
|---|---|
| **Loại** | API của trình duyệt, gọi trực tiếp (không qua `inView` của Motion như §2.10) |
| **Công dụng** | `IntersectionObserver` báo khi một phần tử vào / ra khung nhìn và lộ ra bao nhiêu phần trăm. `document.visibilityState` + sự kiện `visibilitychange` cho biết thẻ trình duyệt đang được xem hay bị ẩn sau thẻ khác |
| **Cách dùng trong dự án** | `features/platform/components/landing/demo/useDemoPlayer.ts`: hook `useInView(ref, 0.35)` — demo chỉ tự chạy khi phần demo lộ ra ít nhất 35 % (`DEMO_VISIBLE_RATIO` ở `demoData.ts`); `usePageVisible()` — chuyển sang thẻ khác thì demo dừng, quay lại chạy tiếp. Hai cờ gộp với cờ giảm chuyển động thành `playing`. `landing/MobileCtaBar.tsx`: theo dõi hai phần `#gioi-thieu` (phần mở đầu) và `#lien-he` (form) — một trong hai đang trên màn thì thanh nút nổi ẩn đi, để không trùng nút ở phần mở đầu và không che nút *Gửi yêu cầu* |
| **Lưu ý** | Trình duyệt quá cũ không có `IntersectionObserver` thì demo coi như luôn trên màn (vẫn chạy), thanh nút luôn hiện. Phần demo dựng lại theo tab nên quan sát đặt ở phần tử bọc ngoài cả phần, không đặt trên cảnh |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Intersection_Observer_API · https://developer.mozilla.org/docs/Web/API/Page_Visibility_API |

## 5.33. Demo sản phẩm dựng bằng React + CSS

| | |
|---|---|
| **Loại** | Kỹ thuật — không thêm thư viện |
| **Công dụng** | Phần *Xem SFLOW hoạt động như thế nào* trên trang giới thiệu: sáu cảnh mô phỏng (tạo mẫu đơn, quy trình, duyệt đơn, phân công, trợ lý ảo, báo cáo) trong khung cửa sổ giả, tự chạy, người xem bấm để tự thao tác. Dữ liệu giả nằm trong trang, không đăng nhập, không gọi máy chủ |
| **Cách dùng trong dự án** | Thư mục `features/platform/components/landing/demo/`. **Dữ liệu:** `demoData.ts` giữ cấu trúc và con số (trường, bước, người, đơn, nhịp chạy); mọi chữ hiện ra ở khoá dịch `landing.demo.*` của `a_platform.json` — sửa nội dung demo chỉ sửa hai chỗ này. **Kịch bản:** hook `useSceneTimeline` đếm *nhịp* — mỗi `stepMs` tăng một nhịp khi `playing`, tới nhịp cuối thì báo cảnh xong; cảnh tính trạng thái hiển thị từ số nhịp (nhịp 3 = ba trường đã kéo vào, ba lượt đã duyệt…). Người xem bấm vào cảnh (`onClickCapture` ở `AppWindow.tsx`) thì kịch bản dừng, cảnh chuyển sang trạng thái do người xem điều khiển (ví dụ danh sách quyết định duyệt / từ chối riêng). `useDemoPlayer` chờ 4 giây sau khi cảnh xong rồi sang cảnh kế; *Chạy lại demo* đổi `key` để dựng lại cảnh từ đầu. **Hình bay** (cảnh tạo mẫu đơn): đo vị trí nút kiểu trường và vùng thả bằng `getBoundingClientRect()`, đặt nhãn nổi ở điểm đầu rồi `Element.animate` dịch `transform` tới điểm cuối, xong mới thả trường vào mẫu. **Gõ chữ** (trợ lý): `setTimeout` cắt dần câu trả lời; dấu `[1]` thành nút mở đoạn tài liệu được trích. **Biểu đồ** (báo cáo): cột là `span` cao theo phần trăm trong khung cố định, mọc bằng `transform: scaleY`; vòng tỉ lệ là các `circle` SVG với `stroke-dasharray`; số đếm dùng lại `CountUp`. **Trên điện thoại** thanh tab `Tabs` của antd đổi thành bộ chuyển *‹ 2/6 ›* + chấm tiến trình |
| **Lưu ý** | Giảm chuyển động: không tự chạy, không tự chuyển cảnh, cảnh hiện ngay trạng thái cuối, có nút *Bước trước / Bước tiếp* (`StepControls`). Mọi điểm bấm là `button` thật (đi được bằng Tab), vùng đổi nội dung đặt `aria-live="polite"`, con trỏ giả `aria-hidden`. Không dùng thư viện biểu đồ, kéo thả hay Motion trong demo để khối trang giới thiệu nhẹ (~18 kB gzip mã + 5 kB CSS). `Tabs` dùng `destroyOnHidden` — cảnh nào mở mới dựng, chuyển đi là huỷ |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Element/animate · https://developer.mozilla.org/docs/Web/API/Element/getBoundingClientRect · https://ant.design/components/tabs |

---

## 5.34. Luôn gửi lời gọi khi mất mạng (`networkMode: 'always'` của TanStack Query)

| | |
|---|---|
| **Loại** | Cấu hình thư viện |
| **Công dụng** | Mặc định (`networkMode: 'online'`) TanStack Query **tạm dừng** truy vấn và thao tác ghi khi trình duyệt báo mất mạng: nút lưu quay mãi, trang tải mãi, không có câu báo nào; có mạng lại thì thao tác tạm dừng **tự gửi đi** sau lưng người dùng. Đặt `'always'` thì lời gọi luôn được gửi, mất mạng thành lỗi ngay và đi qua bộ xử lý lỗi chung |
| **Cách dùng trong dự án** | `lib/query/queryClient.ts`: `defaultOptions.queries.networkMode` và `defaultOptions.mutations.networkMode` đều là `'always'`. Lỗi mất mạng do `lib/api/responseInterceptor.ts` chuẩn hoá thành mã theo phương thức: lệnh GET báo "Không tải được dữ liệu", lệnh ghi báo "Hệ thống gặp sự cố nên thao tác chưa được thực hiện" — hộp lỗi tại chỗ của biểu mẫu hiện thẳng mã này |
| **Lưu ý** | Phát hiện 05/11/2026 khi kiểm với máy chủ thật: tạo tài khoản lúc mất mạng thì nút quay mãi, rồi tài khoản vẫn được tạo khi có mạng lại. Truy vấn vẫn thử lại một lần khi mất mạng (cấu hình `retry` sẵn có). Chế độ mock không đi qua mạng nên không đổi |
| **Tài liệu** | https://tanstack.com/query/v5/docs/framework/react/guides/network-mode |

# 6. Kéo thả và sơ đồ

## 6.1. dnd-kit

| | |
|---|---|
| **Tên gói** | `@dnd-kit/core` 6.3.1 · `@dnd-kit/sortable` 10.0.0 · `@dnd-kit/utilities` 3.2.2 — MIT, miễn phí. Đã có trong `03` §3.1 |
| **Công dụng** | Kéo thả cho React, chạy bằng chuột lẫn bàn phím (Space để nhấc, mũi tên để dời, Space để thả); `sortable` lo phần sắp xếp lại danh sách |
| **Cách dùng trong dự án** | `features/organization/components/OrgLevelTable.tsx`: bảng antd có dòng kéo được — `DndContext` + `SortableContext` (`verticalListSortingStrategy`), mỗi dòng dùng `useSortable`, tay kéo ⠿ gắn `setActivatorNodeRef`. Thả xong chỉ báo thứ tự mới lên trang; trang gọi máy chủ và hiện ngay thứ tự vừa kéo, lỗi thì về thứ tự cũ. Có thêm nút lên, xuống cho người không dùng chuột. Lô L07: `features/workflow/components/StepList.tsx` — danh sách thẻ bước (`antd Card`) kéo được ở SCR-46, cùng khuôn `useSortable` + tay kéo + nút lên, xuống; kéo bị khoá trong lúc đang lưu thứ tự (`disabled` của `useSortable`), trang hiện thứ tự tạm cho tới khi máy chủ trả về |
| **Cách dùng ở trình dựng mẫu đơn** | `features/form-template/pages/FormBuilderPage.tsx` có một `DndContext` bọc hai cột: cột kiểu trường (`components/FieldPalette.tsx`, mỗi kiểu dùng `useDraggable` với khoá `palette:<KIỂU>`) và cột bố cục (`components/FieldCanvas.tsx`, `useDroppable` cho cả vùng + `SortableContext` cho các thẻ trường). `onDragEnd` phân biệt: khoá bắt đầu bằng `palette:` → thêm trường mới đúng vị trí thẻ bị thả lên (thả vào vùng trống thì thêm cuối); còn lại → `arrayMove` đổi thứ tự. `PointerSensor` đặt `activationConstraint: { distance: 6 }` để nhấp chuột vẫn là bấm (bấm kiểu trường = thêm vào cuối). Kiểu trường chỉ nhận kéo bằng chuột — chỉ gắn `onPointerDown` của dnd-kit, phím Enter/Space giữ nghĩa bấm; thẻ trường kéo được bằng bàn phím ở tay kéo như các danh sách khác. Thứ tự đổi chỉ nằm trên trình duyệt tới khi bấm *Lưu* — lưu một lần cả bố cục. `features/form-template/components/CategoryList.tsx`: danh sách lĩnh vực SCR-39 cùng khuôn `StepList` (lưu ngay sau mỗi lần thả, hiện thứ tự tạm khi chờ máy chủ) |
| **Lưu ý** | Danh sách lựa chọn của trường (SCR-42-M1) đổi thứ tự bằng nút lên, xuống của `Form.List`, chưa dùng kéo thả |
| **Tài liệu** | https://docs.dndkit.com |

## 6.2. Kéo thả của antd Tree

| | |
|---|---|
| **Loại** | Thành phần `Tree` của antd, chạy trên HTML Drag and Drop của trình duyệt |
| **Cách dùng trong dự án** | `features/organization/components/DepartmentTreeView.tsx`: `draggable` chỉ bật cho người có quyền sửa. Quy tắc riêng: **thả lên đơn vị nào thì làm con đơn vị đó** — đơn vị đích lấy theo phần tử dưới con trỏ (`data-dept-id`), không theo cách antd tự suy "thả vào khe, lùi một bậc" từ khoảng kéo ngang. antd tự chặn thả một nút vào chính nhánh con của nó |
| **Lưu ý** | Kéo thả không có bàn phím — người dùng bàn phím đổi đơn vị cha trong hộp *Sửa đơn vị* |
| **Tài liệu** | https://ant.design/components/tree |

## 6.3. Sơ đồ cây vẽ bằng HTML + SVG

| | |
|---|---|
| **Loại** | Kỹ thuật tự viết, không thư viện |
| **Cách dùng trong dự án** | `components/diagram/layoutTree.ts` xếp chỗ cây trên–xuống: nút cha nằm giữa phía trên các nút con, nhánh không chồng nhau. `components/diagram/TreeDiagram.tsx` vẽ mỗi nút là một ô HTML, đường nối gấp khúc bằng SVG, màu lấy từ `lib/theme/tokens.ts`. SCR-31 (`OrgChartExportButton.tsx`) vẽ sơ đồ ở lớp ẩn sau nội dung trang rồi chụp bằng html2canvas: `exportElementToPng`, `exportElementToPdfPages` ở `lib/export/pdf.ts` |
| **PDF nhiều trang** | A4 ngang; tỷ lệ in không nhỏ hơn 0,2 mm cho mỗi điểm ảnh (chữ 14 px in ra khoảng 8 pt). Sơ đồ rộng hơn thì chia ô theo hàng, cột và báo số trang |
| **Lưu ý** | Khối chụp phải nằm trong khung nhìn — đẩy ra ngoài màn hình thì html2canvas chụp ra ảnh trắng; vì vậy khối nằm ở lớp `z-index` âm. Từ lô L07 phần dựng lớp ẩn, chụp, báo số trang nằm ở `components/diagram/DiagramExportButton.tsx` |

## 6.4. Sơ đồ dòng chảy dọc vẽ bằng HTML + SVG

| | |
|---|---|
| **Loại** | Kỹ thuật tự viết, không thư viện |
| **Công dụng** | Vẽ sơ đồ quy trình tự sinh, chỉ xem: nút *Gửi đơn*, các ô bước nối tiếp, nút *Hoàn tất*; bước có điều kiện thêm một hình thoi phía trên, nhánh *Thoả* đi thẳng xuống ô bước, nhánh *Không thoả → bỏ qua bước N* (nét đứt) vòng sang phải rồi nhập lại ngay dưới ô bước |
| **Cách dùng trong dự án** | `components/diagram/layoutFlow.ts` — hàm thuần tính toạ độ ô, hình thoi, đường nối (một cột, vì bước luôn nối tiếp, không nhánh song song); kích thước khối ở `FLOW_SIZES`. `components/diagram/FlowDiagram.tsx` — ô, nhãn bằng HTML, đường nối và hình thoi bằng SVG, mũi tên là `marker` SVG có khoá riêng mỗi sơ đồ (`useId`) vì trang vẽ hai bản (bản xem và bản ẩn để xuất). Màu cố định từ `lib/theme/tokens.ts` để ảnh xuất giống hệt màn hình. Ô bước là `button` khi trang truyền `onStepClick` — bấm hoặc Enter mở bảng thông tin (SCR-49) |
| **Lưu ý** | Một bản vẽ dùng chung cho màn hình và tệp xuất: không có bước "vẽ lại cho in" nên không lệch nhau. Bố cục chỉ một cột — đủ vì quy trình tối đa 7 bước nối tiếp |

## 6.5. Pointer Events — thu phóng và kéo khung nhìn

| | |
|---|---|
| **Loại** | API của trình duyệt (`pointerdown`, `pointermove`, `pointerup`, `setPointerCapture`), không cần cài |
| **Công dụng** | Một đường xử lý chung cho chuột, bút và cảm ứng; `setPointerCapture` giữ sự kiện cho vùng đang kéo kể cả khi con trỏ ra ngoài vùng |
| **Cách dùng trong dự án** | `components/diagram/ZoomPanViewport.tsx`: kéo nền để di chuyển khung nhìn (bấm vào ô bước thì không kéo — để còn chọn bước), CSS `transform: translate() scale()` với `transform-origin: 0 0`; thanh trượt antd 50–200 %, nút thu nhỏ, phóng to (giữ điểm giữa khung), *Vừa khung* (không phóng quá 100 %). Bàn phím khi vùng xem được chọn: `+` `-` `0`, phím mũi tên. `touch-action: none` để kéo trên màn cảm ứng không cuộn trang |
| **Lưu ý** | Chỉ đổi cách nhìn, không đổi sơ đồ — đúng yêu cầu sơ đồ chỉ xem. Không bắt con lăn chuột để thu phóng, tránh giành con lăn với cuộn trang |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Pointer_events |

## 6.6. Đã xét, không dùng

| Tên | Công dụng | Vì sao không dùng |
|---|---|---|
| **React Flow** (`@xyflow/react` 12.12.0, MIT) | Canvas sơ đồ: thu phóng, kéo, bản đồ thu nhỏ, kéo nút để sửa | Thế mạnh chính (kéo nút sửa sơ đồ) đã loại khỏi phạm vi — sơ đồ quy trình chỉ xem. Xuất ảnh, PDF phải vẽ thêm một bản tĩnh để chụp vì React Flow vẽ trong khung đang thu phóng, ảnh xuất dễ lệch màn hình; trang sơ đồ nặng thêm khoảng 50 kB gzip. Tự vẽ (§6.4) dùng một bản vẽ cho cả màn hình và tệp xuất, cùng cách với sơ đồ tổ chức. Đã gỡ khỏi `package.json` ở lô L07 (người dùng duyệt 17/10/2026). Có trong `03` §3.1 — nợ cập nhật |
| **dagre** (0.8.5, MIT) | Xếp chỗ đồ thị có hướng | Không có kiểu TypeScript đi kèm, kéo theo lodash và graphlib. Sơ đồ tổ chức là cây, sơ đồ quy trình là một cột nối tiếp — cả hai xếp chỗ bằng hàm tự viết ngắn (§6.3, §6.4). Đã gỡ cùng React Flow. Có trong `03` §3.1 — nợ cập nhật |

---

# 7. Biểu đồ

Nhóm này ra đời ở lô L11 — trang Mức dùng trợ lý (SCR-69); các trang báo cáo dùng lại.

## 7.1. Recharts

| | |
|---|---|
| **Tên gói** | `recharts` 2.15.4 — đã cài từ bản nền, lô L11 bắt đầu dùng. MIT |
| **Công dụng** | Vẽ biểu đồ bằng thành phần React (`BarChart`, `Bar`, `XAxis`, `YAxis`, `Tooltip`, `ResponsiveContainer`), xuất SVG |
| **Cách dùng trong dự án** | Chỉ dùng qua `components/chart/`. `DailyBarChart.tsx` — biểu đồ cột theo ngày: màu lấy từ theme antd (`colorInfo`, `colorBorderSecondary`), chú giải khi rê chuột ghi ngày đầy đủ, số định dạng theo ngôn ngữ giao diện; khung bọc có `role="img"` kèm câu tóm tắt cho trình đọc màn hình. Hoạt cảnh vẽ cột của thư viện tắt (`isAnimationActive={false}`) — chuyển động chỉ theo 12 hiệu ứng của tài liệu chuyển động. Lô báo cáo L13 thêm: `SeriesBarChart.tsx` — cột theo nhóm (thường là tháng), một hoặc nhiều chuỗi (`Bar` lặp theo chuỗi, màu theo §7.3), `Legend` chỉ hiện khi từ hai chuỗi; bấm một cụm cột đọc `activePayload` trong `onClick` của `BarChart` để báo nhóm cho trang; nhóm đang chọn làm các cột khác nhạt đi bằng `Cell fillOpacity` (doanh thu theo tháng lọc bảng chưa thu — SCR-26; tháng tăng trưởng mở danh sách doanh nghiệp — SCR-27). `ShareDonutChart.tsx` — `PieChart` + `Pie innerRadius` (tròn rỗng tâm), viền 2 px màu nền tách các phần, kèm bảng số HTML bên cạnh (ô màu · tên · giá trị · phần trăm) là cách đọc chính; quá bốn phần gom phần nhỏ thành *Khác* (SCR-10 doanh nghiệp theo gói, SCR-26 doanh thu theo gói). Chữ trong chú giải và chú thích rê chuột giữ màu chữ thường (`Legend formatter`, `Tooltip itemStyle`), chỉ ô màu mang màu chuỗi |
| **Lưu ý** | Thư viện nằm ở gói riêng của trang dùng nó (`AssistantUsagePage` ≈ 108 kB gzip, đo 18/10/2026), không vào gói tải đầu — chỉ import trong `components/chart/` và các trang nạp lười. `Cell` phải là con **trực tiếp** của `Bar`/`Pie` — Recharts tìm con theo kiểu thành phần, bọc `Cell` trong một thành phần tự viết thì thư viện không thấy. Biểu đồ không bấm được bằng bàn phím, nên mọi thao tác bấm cột đều có đường thay thế: ô chọn tháng ở bảng chưa thu (SCR-26), liên kết tháng trong bảng (SCR-27) |
| **Tài liệu** | https://recharts.org/en-US/api |

## 7.2. Biểu đồ thanh ngang dựng bằng HTML

| | |
|---|---|
| **Loại** | Kỹ thuật, không thư viện — `div` có bề rộng theo phần trăm |
| **Công dụng** | So sánh số lượng giữa các nhóm có tên dài (đơn vị, lĩnh vực, khoảng thời gian); mỗi dòng bấm được để thêm bộ lọc hoặc mở danh sách |
| **Cách dùng trong dự án** | `components/chart/HorizontalBarList.tsx`: mỗi dòng là tên (cắt bớt, rê chuột xem đủ) · thanh dài theo giá trị so với dòng lớn nhất (giá trị lớn hơn 0 luôn thấy được ít nhất 1 %) · con số. Dòng bấm được là `<button>` thật, tên đọc lấy từ chính chữ trong nút (tên + số) — dùng được bằng phím Tab và Enter, trình đọc màn hình đọc đủ, người dùng điều khiển bằng giọng nói gọi đúng chữ đang thấy (không đặt `aria-label` riêng, Lighthouse báo `label-content-name-mismatch` khi tên đọc khác chữ hiện); cả danh sách mang `role="list"`. Quá 10 dòng gom phần còn lại thành *Khác* (không bấm được). Dùng ở SCR-59 (theo đơn vị người gửi, theo lĩnh vực — bấm thêm bộ lọc) và SCR-60 (phân bố bốn khoảng thời gian — bấm mở danh sách đơn đã lọc) |
| **Lưu ý** | Chọn HTML thay vì `BarChart layout="vertical"` của Recharts vì cột của Recharts không nhận focus bàn phím, tên dài trên trục dọc bị cắt cứng, và danh sách tự dựng không kéo thư viện biểu đồ vào gói của hai trang báo cáo đơn |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/Accessibility/ARIA/Roles/list_role |

## 7.3. Bảng màu biểu đồ kiểm phân biệt màu

| | |
|---|---|
| **Loại** | Kỹ thuật, không thư viện — hằng số ở `components/chart/chartPalette.ts` |
| **Công dụng** | Cho các biểu đồ nhiều chuỗi một bộ màu thống nhất, phân biệt được cả với người mù màu đỏ–lục, lam–vàng |
| **Cách dùng trong dự án** | Bốn màu theo thứ tự cố định — xanh dương `#2a78d6` · cam `#eb6834` · xanh ngọc `#1baf7a` · vàng `#eda100`; chuỗi thứ n luôn lấy màu thứ n (`seriesColor(index)`), phần gom *Khác* màu xám `#a3a3a3`. Không dùng màu chủ đạo đỏ của doanh nghiệp hay màu trạng thái (thành công, cảnh báo, lỗi) cho chuỗi số liệu, để không đọc nhầm thành "lỗi", "đạt". Bộ màu đã kiểm bằng công cụ kiểm bảng màu (khoảng cách màu OKLab giữa hai màu liền kề khi mô phỏng ba dạng mù màu ≥ 8, với mắt thường ≥ 15): đạt; hai màu xanh ngọc, vàng tương phản dưới 3:1 với nền trắng nên biểu đồ luôn kèm bảng số hoặc nhãn chữ |
| **Lưu ý** | Thêm chuỗi thứ năm thì không sinh màu mới — gom vào *Khác* hoặc tách biểu đồ. Giao diện chưa có chế độ tối; khi có phải chọn bộ màu riêng cho nền tối và kiểm lại |
| **Tài liệu** | https://www.w3.org/WAI/WCAG21/Understanding/use-of-color.html |

---

# 8. Giao diện đáp ứng

Nhóm này ra đời ở lô P00 — làm các màn dùng hằng ngày chạy được trên điện thoại từ 360 px, các màn chỉ dành cho máy tính hiện dải báo khi cửa sổ hẹp hơn 1280 px. Nguyên tắc: dùng tham số có sẵn của Ant Design trước, chỉ viết CSS riêng khi antd không có.

## 8.1. Khổ màn bằng `matchMedia` + `useSyncExternalStore`

| | |
|---|---|
| **Loại** | API trình duyệt (`window.matchMedia`) + hook React 18 (`useSyncExternalStore`) |
| **Công dụng** | Trả lời "đang xem trên điện thoại không" và "cửa sổ có hẹp hơn khổ máy tính tối thiểu không"; đổi ngay khi người dùng xoay máy hoặc kéo cửa sổ |
| **Cách dùng trong dự án** | `hooks/useViewport.ts` trả `{ isPhone, isBelowDesktop }` — điện thoại là hẹp hơn 768 px (`layoutSize.mobileBreakpoint`), khổ máy tính tối thiểu 1280 px (`layoutSize.desktopMinWidth`), cả hai ở `lib/theme/tokens.ts`. Mọi chỗ đổi bố cục theo khổ màn đọc qua hook này: khung (`ShellLayout`, `AccountMenu`, `PageContainer`, `ActingForBanner`), `FilterBar`, `SectionCard`, `NotificationRow`, `NotificationBell`, theme ở `App.tsx`. Cờ màn dùng cho điện thoại (`mobile: true`) khai một chỗ ở `config/screens.ts`, đọc bằng `isMobileScreen()` |
| **Lưu ý** | Chọn `matchMedia` thay vì `Grid.useBreakpoint()` của antd vì antd chỉ có các mốc 576 / 768 / 992 / 1200 / 1600 (không có 1280), và lần vẽ đầu của `useBreakpoint` trả rỗng — trang sẽ nháy bố cục máy tính rồi mới đổi. `useSyncExternalStore` đọc đồng bộ nên lần vẽ đầu đã đúng khổ. Thanh trên vẫn dùng `useBreakpoint` cho mốc `lg` (ô tìm mã đơn đầy đủ từ 992 px) — mốc đó antd có sẵn |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Window/matchMedia · https://react.dev/reference/react/useSyncExternalStore |

## 8.2. Token antd theo khổ màn — vùng chạm 44 px

| | |
|---|---|
| **Loại** | Cấu hình thư viện — token của `ConfigProvider` |
| **Công dụng** | Mọi nút, ô nhập, ô chọn trên điện thoại cao 44 px (đủ cho ngón tay theo yêu cầu điện thoại của tài liệu yêu cầu) mà không sửa từng trang |
| **Cách dùng trong dự án** | `buildTheme({ isPhone })` ở `lib/theme/tenantTheme.ts` ghi đè `controlHeight` = `layoutSize.touchTargetSize` (44), `controlHeightSM` = 36 khi đang ở điện thoại; `App.tsx` truyền `isPhone` từ `useViewport()`. Trên máy tính giữ 40 / 32 như cũ. `Card` dùng `size="small"` trên điện thoại (lề 12 px) qua `components/page/SectionCard.tsx` để lề trang và lề thẻ không cộng dồn ép hẹp nội dung. Cùng chỗ đó, trên điện thoại token thành phần `Result` đổi `titleFontSize` 24 → 18 px, `iconFontSize` 72 → 56 px (hằng `PHONE_RESULT`) — câu báo dài của trang kết quả thanh toán, trang trạng thái không còn chiếm nửa màn; token thành phần `Pagination` đặt `itemSize`, `itemSizeSM` = 44 (hằng `PHONE_PAGINATION`) — nút chuyển trang mặc định chỉ 32 px (bảng gọn 24 px), không theo `controlHeight`. Nút phụ cỡ nhỏ đặt sát nội dung dùng hook `useCompactButtonSize()` (`hooks/useViewport.ts`): `small` trên máy tính, cỡ thường trên điện thoại — đang gắn ở nút đánh giá, gửi lại, xoá phiên của trợ lý, nút *Đổi ảnh* / *Xoá ảnh* ở hồ sơ; nút *Đánh dấu đã đọc* của dòng thông báo cũng cỡ thường và luôn hiện trên điện thoại (trên máy tính chỉ hiện khi rê chuột hoặc focus — điện thoại không rê chuột được) |
| **Lưu ý** | Đổi khổ màn thì antd đổi chiều cao nút có hiệu ứng chuyển (~0,2 giây) — ca kiểm đo vùng chạm phải chờ kích thước ổn định (`expectTouchTarget` dùng `expect.poll`). Khung xem trước nhận diện SCR-37 có `ConfigProvider` riêng, không truyền `isPhone` — xem trước luôn theo khổ máy tính |
| **Tài liệu** | https://ant.design/docs/react/customize-theme |

## 8.3. Ngăn kéo antd cho điện thoại

| | |
|---|---|
| **Loại** | Thành phần antd `Drawer` |
| **Công dụng** | Gom phần không vừa màn hẹp vào ngăn kéo thay vì xếp dọc chiếm cả màn |
| **Cách dùng trong dự án** | `components/data-table/FilterBar.tsx`: trên điện thoại các ô lọc và nút phụ vào ngăn kéo trượt lên (`placement="bottom"`, `height="auto"`, cao tối đa `85dvh`) sau nút *Bộ lọc* có huy hiệu số bộ lọc đang bật; ô tìm (tham số `search`) và dòng chip "Đang lọc" vẫn ở ngoài; chân ngăn kéo có *Xoá bộ lọc* và *Xem kết quả*. Ô lọc trong ngăn kéo giãn hết bề rộng nhờ lớp `.sflow-filter-drawer-fields` ở `lib/theme/responsive.css`. `components/layout/TopBar.tsx`: dưới 992 px ô tìm mã đơn thu thành nút kính lúp, bấm mở ngăn kéo trên cùng (`placement="top"`); con trỏ đặt vào ô trong `afterOpenChange` (đặt lúc gắn thì hụt vì ngăn kéo còn đang trượt ra; `autoFocus={false}` để ngăn kéo không giành focus); gợi ý phím Ctrl K ẩn. `components/layout/NotificationBell.tsx`: trên điện thoại bảng thông báo mở thành ngăn kéo toàn bề rộng (`width="100%"`) thay cho bảng thả xuống 400 px |
| **Lưu ý** | Ô lọc của các trang đặt bề rộng bằng style nội dòng (đúng cho khổ máy tính) nên luật giãn bề rộng trong ngăn kéo phải dùng `!important` — có chú thích lý do ở tệp CSS |
| **Tài liệu** | https://ant.design/components/drawer |

## 8.4. Đơn vị `dvh`

| | |
|---|---|
| **Loại** | Tính năng CSS (đơn vị chiều cao khung nhìn động) |
| **Công dụng** | `100dvh` bằng chiều cao phần nhìn thấy thật của trình duyệt điện thoại — co giãn theo thanh địa chỉ hiện hay ẩn; `100vh` thì luôn tính như thanh địa chỉ đã ẩn nên phần đáy bị che |
| **Cách dùng trong dự án** | Chiều cao tối đa ngăn kéo bộ lọc `85dvh` (`FilterBar`); chiều cao tối thiểu của popup toàn màn `100dvh` (`usePhoneModalProps`); trang hỏi đáp trên điện thoại (`features/assistant/pages/AssistantChatPage.tsx`) là khối `flex` cột cao `calc(100dvh - 73px)` (thanh trên 72 px + viền 1 px), khung hội thoại `flex: 1` giãn hết phần còn lại — ô nhập luôn ở đáy màn, cả trang không cuộn, chỉ khung hội thoại tự cuộn |
| **Lưu ý** | Chrome, Edge từ 108, Firefox từ 101, Safari từ 15.4 |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/CSS/length#dynamic_viewport_units |

## 8.5. Giả lập điện thoại của Playwright

| | |
|---|---|
| **Loại** | Công cụ kiểm thử — `devices`, `isMobile`, `hasTouch`, `locator.tap()`, `page.setViewportSize()` |
| **Công dụng** | Chạy ca kiểm giao diện điện thoại trên Edge cài sẵn mà không cần máy thật |
| **Cách dùng trong dự án** | `playwright.config.ts`: project `edge-phone` (CI: `chrome-phone`) = `devices['Pixel 7']` đổi khung nhìn 390 × 844, chỉ chạy `e2e/mobile/`; các project máy tính bỏ qua thư mục đó (`testIgnore`). `e2e/fixtures/responsive.ts`: `atPhoneWidths` đổi lần lượt 360 / 390 / 768 px rồi chạy phép kiểm, `expectNoHorizontalScroll` (bề rộng trang ≤ bề rộng khung nhìn), `expectTouchTarget` (cao ≥ 44 px, nút chỉ có biểu tượng thêm rộng ≥ 44 px), `expectPinnedToBottom` (mép dưới thanh nút lệch đáy màn ≤ 2 px), `expectFullScreenDialog` (popup rộng đúng bằng khung nhìn). Ca dùng `tap()` thay `click()` để đi đúng đường chạm. Lần rà soát toàn bộ thêm `expectNoSmallTouchTargets` (quét mọi nút, ô nhập, ô chọn, nút chuyển trang đang hiện: cao ≥ 44 px; ô nhập nằm trong khung bọc thì đo khung bọc; có popup thì chỉ đo trong popup; bỏ qua liên kết trong câu chữ đánh dấu `data-inline-ref` như dấu trích dẫn `[n]`) và bộ `e2e/mobile/p03-sweep.spec.ts` đọc thẳng danh mục màn `config/screens.ts` — đi qua mọi tuyến: màn có cờ điện thoại thì kiểm không cuộn ngang, không dải báo, vùng chạm ở 360 / 390 / 768 px; màn còn lại thì có dải báo ở 390 px, hết dải ở 1280 px. Thêm màn mới vào danh mục là bộ này tự quét. Firefox: project `firefox-phone` (bật bằng `PW_FIREFOX=1`) chạy cùng thư mục ở khổ 390 × 844, `hasTouch` |
| **Lưu ý** | Giả lập dùng nhân Chromium — không thay được Safari trên iPhone (chưa kiểm). Firefox không có `isMobile` — `firefox-phone` chỉ là khổ hẹp + màn chạm, không giả chuỗi nhận diện điện thoại (giao diện chỉ dựa vào bề rộng nên vẫn đúng đường điện thoại) |
| **Tài liệu** | https://playwright.dev/docs/emulation |

## 8.6. Cột bảng antd theo khổ màn — `responsive`, `showHeader`

| | |
|---|---|
| **Loại** | Thuộc tính của thành phần antd `Table` |
| **Công dụng** | `responsive: ['md']` trên một cột: cột chỉ hiện khi màn rộng từ 768 px. `showHeader={false}`: ẩn hàng tiêu đề cột |
| **Cách dùng trong dự án** | Tab tệp đính kèm của chi tiết đơn (`features/ticket/components/TicketContent.tsx`): ba cột *Thuộc trường*, *Người tải*, *Lúc tải* gắn `responsive: ['md']` — điện thoại chỉ còn tên tệp và kích thước. Danh sách đơn (`features/ticket/pages/TicketListPage.tsx`): trên điện thoại `useColumns` trả **một cột** vẽ thẻ ba tầng (mã đơn kèm trạng thái · mẫu đơn, người gửi, thời điểm · bước và người giữ, rồi dòng hạn và nút trên dòng), bảng `size="small"`, `showHeader={false}`. Chân bảng `ServerTable` bỏ ô chọn số dòng mỗi trang trên điện thoại (`showSizeChanger`). Lịch sử hỏi đáp (`features/assistant/pages/ChatHistoryPage.tsx`): trên điện thoại một cột thẻ phiên (tiêu đề, câu hỏi đầu, thời điểm · số câu hỏi · số câu bị chê, nút ⋯); bảng đặt `tableLayout="fixed"` ở cả hai khổ — câu hỏi đầu cắt "…" (`ellipsis`, không xuống dòng) mà bảng tự giãn theo nội dung thì ô bảng rộng ra quá màn (đo được tràn 12 px ở 768 px); bảng cố định thì cột không đặt `width` nhận phần còn lại và chữ cắt trong cột |
| **Lưu ý** | Không dùng `responsive` cho cột thẻ của điện thoại: antd hiện cột khi **một trong** các mốc khớp, mà mốc `sm` khớp mọi màn từ 576 px trở lên (kể cả máy tính) — không có cách nói "chỉ dưới 768 px". Vì vậy danh sách đơn chọn bộ cột bằng `isPhone` của `useViewport()` |
| **Tài liệu** | https://ant.design/components/table#column |

## 8.7. Thanh nút neo đáy — `position: fixed`, `env(safe-area-inset-bottom)`, `ResizeObserver`

| | |
|---|---|
| **Loại** | CSS (`position: fixed`, hàm `env()`) + API trình duyệt (`ResizeObserver`) |
| **Công dụng** | Nút chính của biểu mẫu dài và khối hành động của chi tiết đơn luôn ở mép dưới màn điện thoại, người dùng không phải cuộn tìm nút |
| **Cách dùng trong dự án** | `components/page/PhoneStickyBar.tsx`: trên điện thoại vẽ thanh lớp `.sflow-phone-sticky-bar` (`lib/theme/responsive.css`: `fixed`, đáy màn, nền thẻ, viền và bóng hắt lên, lề đáy `calc(12px + env(safe-area-inset-bottom))`) và một khoảng trống cao đúng bằng thanh ở chỗ đặt thanh — chiều cao đo bằng `ResizeObserver` vì thanh cao thêm khi nút xuống hàng. Trên máy tính chỉ vẽ nội dung. Dùng qua `FormActions stickyOnPhone` (soạn đơn, hiệu chỉnh — nút xoá nháp / huỷ đơn đặt trên thanh để thanh một hàng) và `PhoneTicketActionBar` (chi tiết đơn: hai nút đầu hiện thẳng, còn lại gom vào *Thêm*). Màu viền, bóng là biến CSS `--sflow-border`, `--sflow-shadow-raised-up` ghi từ `lib/theme/tokens.ts` (`lib/theme/cssVariables.ts`) |
| **Lưu ý** | Bản đầu dùng `position: sticky` (không cần khoảng chừa) nhưng trang ngắn hơn màn thì thanh nằm giữa màn — đổi sang `fixed`. `fixed` sẽ neo theo tổ tiên có `transform` thay vì theo màn: đã soát, vùng nội dung chỉ có `transform` trong lúc hiệu ứng chuyển màn chạy, đứng yên thì không. `env(safe-area-inset-bottom)` chỉ có giá trị khác 0 khi trang khai `viewport-fit=cover`; không khai thì bằng 0, không hại gì |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/CSS/env · https://developer.mozilla.org/docs/Web/API/ResizeObserver |

## 8.8. Popup antd phủ trọn màn

| | |
|---|---|
| **Loại** | Tham số của thành phần antd `Modal` (`width`, `centered`, `style`, `styles.content`, `styles.body`) |
| **Công dụng** | Popup trên điện thoại chiếm cả màn: không bo góc, cao tối thiểu `100dvh`, thân popup tự cuộn, hàng nút luôn ở đáy |
| **Cách dùng trong dự án** | Hook `components/modal/usePhoneModalProps.ts` trả bộ tham số khi đang ở điện thoại, đối tượng rỗng trên máy tính; popup trải vào: `<Modal {...phoneModalProps} … />`. Đang gắn ở `ReasonModal` dùng chung (từ chối, yêu cầu hiệu chỉnh, thu hồi, đề nghị huỷ, từ chối đề nghị — và mọi popup lý do ở màn khác), popup duyệt, khung chung của chuyển tiếp / giao việc / xin chuyển việc, popup chấp thuận đề nghị |
| **Lưu ý** | Lề đáy popup cộng `env(safe-area-inset-bottom)` như thanh neo đáy. Hộp xác nhận `modal.confirm` không đổi (ngắn, vừa màn) |
| **Tài liệu** | https://ant.design/components/modal#api |

## 8.9. Ô chọn cách sắp xếp thay tiêu đề cột

| | |
|---|---|
| **Loại** | Thành phần antd `Select` dựng lại thành thành phần dùng chung |
| **Công dụng** | Bảng ẩn tiêu đề cột trên điện thoại thì không bấm tiêu đề để sắp được — ô chọn trong ngăn kéo bộ lọc thay việc đó |
| **Cách dùng trong dự án** | `components/data-table/PhoneSortSelect.tsx`: nhãn *Sắp xếp*, mục đầu *Mặc định* (thứ tự của máy chủ), các mục do trang truyền dạng `truong,asc|desc` — cùng dạng tham số `sort` mà bảng gửi khi bấm tiêu đề cột, nên đọc / ghi chung tham số trên địa chỉ trang qua `useTableParams`. Danh sách đơn đặt ô này đầu ngăn kéo bộ lọc với bốn cách: gửi mới nhất, gửi cũ nhất, ưu tiên cao, hạn gần nhất |
| **Lưu ý** | `Select` của antd không nhận `undefined` làm một mục — *Mặc định* mang giá trị chuỗi rỗng, chọn nó thì xoá tham số `sort` |
| **Tài liệu** | https://ant.design/components/select |

## 8.10. Lưới antd theo mốc khổ màn — `Row`, `Col xs / sm / md / lg`

| | |
|---|---|
| **Loại** | Thành phần antd `Row`, `Col` (lưới 24 cột) |
| **Công dụng** | Mỗi `Col` khai bao nhiêu phần 24 theo từng mốc bề rộng (`xs` < 576, `sm` ≥ 576, `md` ≥ 768, `lg` ≥ 992 px); antd tự chọn mốc lớn nhất đang khớp, ô thừa tự xuống hàng |
| **Cách dùng trong dự án** | Bảng điều khiển doanh nghiệp (`features/report/pages/TenantDashboardPage.tsx`): hàng ba thẻ số `STAT_OF_THREE = { xs: 12, sm: 8 }` (điện thoại nhỏ hai thẻ một hàng, từ 576 px ba thẻ); hàng bốn thẻ khối toàn doanh nghiệp `STAT_OF_FOUR = { xs: 12, md: 6 }`; hai danh sách *Việc chờ tôi xử lý*, *Đơn tôi gửi gần đây* `xs={24} lg={12}` — dưới 992 px xếp dọc (trước đó luôn đặt cạnh nhau, ở 390 px mỗi cột hẹp tới mức chữ gãy từng ký tự). Dòng danh sách (`ListRow`) trên điện thoại cho phần phụ (hạn, thời gian) xuống hàng (`Flex wrap`); ô chọn đơn vị chuyển từ đầu khối vào thân khối, giãn hết bề ngang. Tiêu đề thẻ khối (`components/page/SectionCard.tsx`) trên điện thoại mang lớp `sflow-phone-card` (`lib/theme/responsive.css`) cho tiêu đề xuống dòng thay vì cắt "…" |
| **Lưu ý** | Mốc của `Col` theo bề rộng **cửa sổ**, không theo bề rộng khung nội dung — ở 768 px còn thanh menu bên 240 px nên nội dung chỉ ~460 px; vì vậy hai danh sách đặt cạnh nhau từ `lg`, không từ `md`. antd không có tham số đổi cách cắt tiêu đề thẻ nên phải dùng lớp CSS |
| **Tài liệu** | https://ant.design/components/grid |

## 8.11. Cuộn để tải thêm — `IntersectionObserver` + `useInfiniteQuery`

| | |
|---|---|
| **Loại** | API trình duyệt (`IntersectionObserver`, gọi trực tiếp) + `useInfiniteQuery` của TanStack Query |
| **Công dụng** | Một phần tử mốc cao 1 px đặt cuối danh sách; khi mốc sắp lộ ra trong khung nhìn thì tải lô kế — người dùng điện thoại chỉ việc vuốt, không có thanh phân trang |
| **Cách dùng trong dự án** | Hook `hooks/useLoadMoreOnScroll.ts` nhận `canLoadMore` (còn lô và không có lần tải nào đang chạy, không đang lỗi) và `onLoadMore`, trả `ref` gắn vào mốc; quan sát với `rootMargin` 200 px ở đáy để tải trước khi người dùng chạm cuối. Bộ quan sát được gắn lại mỗi khi `canLoadMore` đổi, nên lô mới về mà mốc vẫn lộ (danh sách ngắn hơn màn) thì tự tải tiếp. Lịch sử hỏi đáp trên điện thoại (`PhoneSessionFeed` ở `ChatHistoryPage.tsx`) dùng `useChatSessionFeed` (`features/assistant/api/chatQueries.ts`, khoá `['chat', 'session-feed', …]`, mỗi lô 20 phiên) — bảng phân trang của máy tính không nạp khi đang ở điện thoại (`useChatSessions(…, enabled)`). Cuối danh sách hiện vòng quay khi đang tải, *Đã hiện hết N phiên* khi hết; lô kế lỗi thì hiện nút *Thử lại* chứ không tự thử liên tục |
| **Lưu ý** | Hàm `onLoadMore` mới nhất giữ trong `ref` để không phải gắn lại bộ quan sát mỗi lần trang vẽ lại. Hỏi, đổi tên, xoá phiên làm mới cả nhóm `chat` nên danh sách cuộn cũng nạp lại theo. Khác §2.10 (gọi qua `inView` của Motion để chạy số đếm): ở đây gọi thẳng API vì không cần Motion |
| **Tài liệu** | https://developer.mozilla.org/docs/Web/API/Intersection_Observer_API · https://tanstack.com/query/v5/docs/framework/react/guides/infinite-queries |

## 8.12. Phân trang gọn — `Pagination simple`

| | |
|---|---|
| **Loại** | Thuộc tính `simple` của thành phần antd `Pagination` (cả `pagination` của `Table`) |
| **Công dụng** | Thanh phân trang chỉ còn nút trang trước, ô số trang hiện tại / tổng số trang và nút trang sau — vừa một hàng ở 360 px dù mỗi nút 44 px |
| **Cách dùng trong dự án** | `components/data-table/ServerTable.tsx` đặt `simple: isPhone` trong `pagination` — mọi bảng phân trang ở máy chủ hưởng chung; ba trang tự đặt `Pagination` cũng truyền `simple={isPhone}`: Trung tâm thông báo, đề nghị chờ quyết định, hàng đợi việc chung. Ô chọn số dòng mỗi trang đã tắt trên điện thoại (§8.6). Trung tâm thông báo còn bỏ câu *Tổng N thông báo* trên điện thoại — câu dài đẩy nút "›" xuống hàng dưới ở 390 px |
| **Lưu ý** | Dãy số trang đầy đủ (trang đầu, ba trang quanh trang hiện tại, trang cuối, hai nút mũi tên) với nút 44 px rộng hơn 400 px — tràn màn 360 px. `showLessItems` chỉ bớt số trang quanh trang hiện tại, vẫn còn bảy ô trở lên (kể cả dấu "…") nên không đủ. Câu tổng (`showTotal`) vẫn hiện bên cạnh |
| **Tài liệu** | https://ant.design/components/pagination#api |

## 8.13. Bảng cuộn trong khung — `scroll={{ x: 'max-content' }}`

| | |
|---|---|
| **Loại** | Thuộc tính `scroll` của thành phần antd `Table` |
| **Công dụng** | Bảng rộng theo nội dung các cột và tự có thanh cuộn ngang trong khung của nó; trang bên ngoài không cuộn ngang, thanh trên, menu, dải báo đứng yên |
| **Cách dùng trong dự án** | `components/data-table/ServerTable.tsx` bật khi cửa sổ hẹp hơn 1280 px (`isBelowDesktop` của `useViewport()`), trừ ba trường hợp: màn dùng cho điện thoại đang ở khổ điện thoại (trang tự dựng bảng thẻ một cột, chữ phải xuống dòng — màn đang mở dò bằng `screenOfPathname` + `isMobileScreen` ở `config/screens.ts`), trang đã tự đặt `scroll`, bảng `tableLayout="fixed"`. Từ 1280 px bảng giữ nguyên như cũ. Đo ở 390 px: 7 màn chỉ dành cho máy tính hết cuộn ngang trang (nhật ký hai khu, tài khoản quản trị, chức danh, vai trò, nhân viên, quy trình); ở 1024 px mọi màn hết cuộn ngang. Danh sách đơn ở 768 px (Firefox đo chữ rộng hơn Edge nên bảng 8 cột tràn ~34 px) cũng nhờ chỗ này |
| **Lưu ý** | Không áp cho bảng thẻ của điện thoại: `max-content` giữ mỗi ô trên một dòng nên thẻ sẽ rộng hơn màn. Bảng antd dùng trực tiếp (không qua `ServerTable`), biểu đồ, khối cố định của màn chỉ dành cho máy tính vẫn có thể làm trang cuộn ngang ở khổ điện thoại — những màn đó đã có dải báo khuyên dùng máy tính |
| **Tài liệu** | https://ant.design/components/table#scroll |

---

# 9. Đóng gói và chạy với máy chủ thật

## 9.1. Docker hai tầng — `node:22-alpine` dựng, `nginx:stable-alpine` phục vụ

| | |
|---|---|
| **Loại** | Ảnh Docker của giao diện (`sflow-web`) |
| **Công dụng** | Dựng `dist/` một lần trong ảnh Node rồi chỉ chép tệp tĩnh sang ảnh nginx gọn (~99 MB) để chạy trong cụm K3s |
| **Cách dùng trong dự án** | `sflow-frontend/Dockerfile`: tầng `build` chép `package*.json`, `npm ci` (lớp ảnh dùng lại khi chỉ sửa mã), chép mã, `npm run build`; tầng chạy chép `nginx.conf` vào `/etc/nginx/conf.d/default.conf` và `dist/` vào `/usr/share/nginx/html`, cổng 80. `npm run build` không truyền mode nên bản dựng gọi máy chủ thật. `sflow-frontend/.dockerignore` chặn `node_modules`, `dist`, báo cáo kiểm thử và mọi `.env*` |
| **Lưu ý** | Hai dòng `FROM` chưa ghim bản vá (`node:22-alpine`, `nginx:stable-alpine`) — lần dựng sau có thể ra ảnh khác. Mã mock không vào ảnh vì Vite chặn ở bản dựng |
| **Tài liệu** | https://docs.docker.com/build/building/multi-stage/ · https://hub.docker.com/_/nginx |

## 9.2. nginx — trả `index.html` cho mọi đường của ứng dụng một trang

| | |
|---|---|
| **Loại** | Cấu hình máy chủ web |
| **Công dụng** | Mở thẳng một địa chỉ sâu (`/t/minhlong/login`) hay tải lại trang vẫn ra ứng dụng; tệp tĩnh có tên băm được đệm lâu, `index.html` luôn lấy bản mới |
| **Cách dùng trong dự án** | `sflow-frontend/nginx.conf`: `location /` dùng `try_files $uri $uri/ /index.html`; `location = /index.html` gắn `Cache-Control: no-cache`; tệp `.js .css .svg .png .jpg .jpeg .webp .woff .woff2` đệm 7 ngày (`immutable`), không có tệp thì 404 thay vì trả `index.html`. Đường `/api` không qua nginx — Traefik của cụm chuyển thẳng tới các service |
| **Lưu ý** | Tệp tĩnh chỉ dùng `add_header Cache-Control` — kèm `expires 7d` sẽ sinh thêm một dòng `Cache-Control` thứ hai (đã bỏ 04/11/2026). Đuôi `.map` không khớp luật tệp tĩnh nên từng rơi xuống `index.html` với mã 200; nay có `location ~* \.map$ { return 404; }` (bản dựng không sinh sourcemap) |
| **Tài liệu** | https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files |

## 9.3. Chế độ chạy của Vite — `vite --mode http`

| | |
|---|---|
| **Loại** | Tuỳ chọn dòng lệnh của Vite |
| **Công dụng** | Chạy máy chủ dev nhưng gọi máy chủ thật thay cho dữ liệu mock |
| **Cách dùng trong dự án** | Lệnh `npm run dev:http` (`package.json`). `vite.config.ts` chọn chế độ API: `VITE_API_MODE` nếu có; không thì `npm run dev` là mock, còn `dev:http` (mode `http`) và bản dựng là http. Lời gọi `/api` được proxy tới `VITE_DEV_PROXY_TARGET`, mặc định `https://sflow.io.vn` |
| **Lưu ý** | Mode `http` cũng nạp tệp `.env.http` nếu có (cách Vite đọc biến theo mode). Tài khoản mẫu chỉ có ở mock |
| **Tài liệu** | https://vite.dev/guide/env-and-mode |

---

# 10. Cách thêm một công nghệ vào danh mục

Khi một lô màn hình đưa vào mã một thư viện, API trình duyệt, tính năng CSS hay công cụ chưa có ở đây:

1. **Bảng tổng hợp §1:** thêm một dòng — tên · loại · công dụng một dòng · trạng thái.
2. **Mục chi tiết** trong nhóm phù hợp. Nhóm chưa có thì tạo nhóm mới, ví dụ *Biểu đồ*, *Sơ đồ*, *Kéo thả*, *Xuất tệp*. Mỗi mục có tối thiểu:

| Dòng | Ghi gì |
|---|---|
| Tên gói / Loại | Tên chính xác, phiên bản ghim, giấy phép |
| Công dụng | Nó làm được gì, bằng lời thường |
| Cách dùng trong dự án | Tệp nào dùng, gọi API nào, bọc qua thành phần dùng chung nào |
| Quy tắc / Lưu ý | Luật ESLint, giới hạn đã đo, cách tắt, phương án dự phòng |
| Tài liệu | Liên kết tài liệu chính thức |

3. Công nghệ chưa có trong `03` §3.1 thì ghi vào phần nợ để cập nhật `03` sau.
4. Công nghệ đã xét mà loại thì ghi vào bảng *đã xét, không dùng* kèm lý do — tránh đề xuất lại.

---

**Lịch sử phiên bản:** v1.0 — 13/10/2026 — Bản nháp đầu: nhóm Chuyển động; 14/10/2026 thêm nhóm Dữ liệu, định dạng và tệp (lô L01), bổ sung cách dùng ở lô L02 (§5.1, §5.2), thêm §5.7 jsPDF + html2canvas, §5.8 Clipboard API ở lô L03; 15/10/2026 thêm §5.9 `File` + `FormData`, §5.10 Web Crypto, §5.11 `performance.now()`, bổ sung cách dùng ở lô L04 (§5.2, §5.7); 16/10/2026 thêm §5.12 đọc và làm sạch ảnh, §5.13 độ tương phản màu, nhóm §6 Kéo thả và sơ đồ (dnd-kit, kéo thả antd Tree, sơ đồ cây tự vẽ, dagre chưa dùng), bổ sung cách dùng ở lô L05 (§5.7, §5.9); 17/10/2026 thêm §6.4 sơ đồ dòng chảy dọc tự vẽ, §6.5 Pointer Events, §6.6 đã xét không dùng (React Flow, dagre — đã gỡ), bổ sung cách dùng ở lô L07 (§5.2, §5.7, §6.1, §6.3), sửa tên kho ảnh mock ở §5.12; 17/10/2026 thêm §5.14 biểu mẫu động dựng từ cấu hình, bổ sung cách dùng ở lô L08 (§5.2, §6.1); 17/10/2026 thêm §5.15 IndexedDB (kho tệp của dữ liệu mock), §5.16 phím tắt bàn phím toàn cục, bổ sung cách dùng ở lô L09 (§5.2, §5.7, §5.14); 18/10/2026 thêm §5.17 nhận diện loại tệp theo nội dung, §5.18 tiến trình tải lên, nhóm §7 Biểu đồ (Recharts), mục cách thêm thành §8, bổ sung cách dùng ở lô L11 (§5.1, §5.2, §5.9, §5.15); 18/10/2026 thêm §5.19 tải theo lô bằng TanStack Query, §5.20 mở PDF đúng trang, §5.21 `KeyboardEvent.isComposing`, §5.22 hiển thị định dạng cơ bản tự dựng (react-markdown, marked đã xét không dùng), bổ sung cách dùng ở lô hỏi đáp (§2.3 chỉ báo đang soạn); 18/10/2026 thêm §7.2 biểu đồ thanh ngang dựng bằng HTML, §7.3 bảng màu biểu đồ, bổ sung cách dùng ở lô báo cáo (§5.1, §5.2, §7.1); 20/10/2026 thêm §5.23 React Router 7 (thay bản 6 ở lần rà soát toàn bộ), sửa §2.2; bổ sung §3.2 cách đo màn sau đăng nhập và kết quả lần rà soát toàn bộ; 20/10/2026 chuyển động tầng 2: Motion đổi sang Đang dùng (`animate`, `inView` bản cho DOM ở HU-05), thêm §2.10 Intersection Observer, §2.11 hàm tính trong CSS, bổ sung tiêu đề tách từ ở §2.3, biến lệch nhịp ở §2.7, ca kiểm tầng 2 ở §3.1; 21/10/2026 chuyển động tầng 5: thêm §2.12 Web Animations API, §2.13 `MutationObserver`, §2.14 `:focus-visible` và `:has()`, §2.15 ngữ cảnh xếp chồng; bổ sung vi tương tác ở §2.3, có chuột thật ở §2.6, màu chủ đạo qua `theme.getDesignToken()` ở §2.7, ca kiểm tầng 5 ở §3.1; 21/10/2026 chuyển động tầng 3, 4: thêm §2.16 vẽ nét SVG, §2.17 hoạt cảnh `clip-path`, §2.18 `React.lazy` cho một thành phần; Motion thêm `m` + `AnimatePresence` + `layout`, `useAnimate` (§2.1); phần tử chung ở §2.2; dòng thời gian, vẽ nét, hé lộ ở §2.3; lưu ý `requestAnimationFrame` trong View Transition ở §2.8; trễ vẽ nét ở §2.11; lệch nhịp bằng Web Animations API ở §2.12; ca kiểm tầng 3, 4 ở §3.1; 21/10/2026 thêm §5.24 plugin Vite chặn địa chỉ mở trình soạn thảo của máy chủ dev, bổ sung `opener = null` ở §5.20; §5.12 đọc kích thước ảnh qua data URL thay `blob:` (hợp CSP); §5.1 làm mờ khối báo cáo trong lúc tải bộ lọc mới (`isPlaceholderData` + `Spin`); thêm §3.3 knip, §3.4 jscpd (đợt dọn mã), bỏ `--sflow-layout-bg` ở §2.7; 29/10/2026 thêm nhóm Giao diện đáp ứng (§8, lô điện thoại P00), dòng 59 → 63 ở §1; mục *Cách thêm* chuyển thành §9; 29/10/2026 thêm §8.6 cột bảng theo khổ màn, §8.7 thanh nút neo đáy, §8.8 popup phủ trọn màn, §8.9 ô chọn cách sắp xếp (lô điện thoại P01), dòng 64 → 67 ở §1, bổ sung §8.4, §8.5; 30/10/2026 thêm §8.10 lưới antd theo mốc khổ màn, §8.11 cuộn để tải thêm (lô điện thoại P02), dòng 68, 69 ở §1, bổ sung §5.19, §8.2, §8.4, §8.6; 30/10/2026 thêm §8.12 phân trang gọn, §8.13 bảng cuộn trong khung (lần rà soát toàn bộ giao diện điện thoại), dòng 70, 71 ở §1, kết quả Lighthouse khổ điện thoại ở §3.2, bổ sung §8.2 (nút chuyển trang 44 px, nút phụ cỡ thường), §8.5 (quét vùng chạm, bộ rà soát theo danh mục màn, `firefox-phone`). 03/11/2026 — Đóng gói và chạy với máy chủ thật: nhóm mới §9 — Docker hai tầng, nginx cho ứng dụng một trang, `vite --mode http`; mục cách thêm đổi thành §10. 04/11/2026 — thêm §5.28 mỗi thẻ một phiên ở chế độ mock (`sessionStorage`, sự kiện `storage`), §5.29 tải lại khi quay lại thẻ; dòng 78, 79 ở §1. 04/11/2026 — thêm §5.30 ô bẫy chống máy gửi tự động, cuộn tới khối (trang giới thiệu); dòng 80 ở §1. 04/11/2026 — thêm §5.31 tự tải lại trang khi tệp mã cũ mất sau deploy (kiểm thử bản deploy); dòng 81 ở §1; sửa lưu ý nginx ở §9.2. 05/11/2026 — trang giới thiệu có demo sản phẩm: thêm §5.32 `IntersectionObserver` gọi trực tiếp và Page Visibility API, §5.33 demo dựng bằng React + CSS; dòng 82, 83 ở §1; bổ sung dòng 51 (Web Animations API) và §5.30 (cuộn nhảy thẳng khi giảm chuyển động). 05/11/2026 — kiểm tích hợp với máy chủ thật: thêm §5.34 `networkMode: 'always'`, dòng 84 ở §1; bổ sung cờ `beforeunload` ở §5.31.

*Hết tài liệu TEC-MTA-01 v1.0.*
