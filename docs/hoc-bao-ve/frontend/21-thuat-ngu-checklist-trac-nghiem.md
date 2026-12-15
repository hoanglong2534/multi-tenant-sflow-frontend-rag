# Chương 21 — Bảng thuật ngữ, checklist tự kiểm, 20 câu trắc nghiệm

> **Cách dùng:** đọc bảng thuật ngữ khi gặp từ lạ ở các chương khác · làm checklist trước buổi bảo vệ 2–3 ngày, mục nào chưa trả lời được thì mở lại chương ghi bên cạnh · làm 20 câu trắc nghiệm **không nhìn đáp án**, đúng từ 17 câu trở lên là ổn.

## 1. Bảng thuật ngữ

| Thuật ngữ (tiếng Anh) | Tiếng Việt dùng trong tài liệu | Nghĩa ngắn | Chương |
|---|---|---|---|
| SPA — Single Page Application | Ứng dụng trang đơn | Tải một trang, JS tự vẽ lại khi chuyển màn | 01 |
| SSR — Server-Side Rendering | Kết xuất phía máy chủ | Máy chủ dựng HTML mỗi trang (Next.js) — không dùng | 01 |
| Origin, CORS | Nguồn gốc, chia sẻ tài nguyên khác nguồn | Cùng giao thức + tên miền + cổng thì không cần CORS | 01 |
| Multi-tenant, tenant | Đa người thuê, doanh nghiệp thuê | Nhiều doanh nghiệp dùng chung một bản cài | 09 |
| Database-per-tenant | Mỗi doanh nghiệp một CSDL | Ranh giới cô lập là bản thân CSDL | 09, 11 |
| Component, props, state | Thành phần, tham số, trạng thái | Hàm trả giao diện; đầu vào; dữ liệu nhớ giữa các lần vẽ | 02 |
| Hook | Hook | Hàm `use…` dùng tính năng React | 02 |
| Re-render | Vẽ lại | React gọi lại thành phần khi state / props đổi | 02 |
| HMR — Hot Module Replacement | Cập nhật nóng | Sửa mã, trình duyệt cập nhật không tải lại | 02 |
| Debounce | Chờ ngừng gõ | Đợi người dùng ngừng gõ một lúc (400 ms) rồi mới gọi máy chủ | 02 |
| Alias | Bí danh đường dẫn | `@` = `src/` | 02 |
| Linter | Công cụ soát mã | ESLint báo vi phạm luật | 03 |
| Feature-based structure | Tổ chức theo chức năng | Mỗi nghiệp vụ một thư mục | 03 |
| Ports & Adapters | Cổng – bộ điều hợp | Interface + nhiều hiện thực thay được | 04 |
| Proxy (JS) | Đối tượng chắn | `new Proxy` chặn lần đọc thuộc tính | 04 |
| Dynamic import, lazy loading | Nhập động, tải lười | `import()` tải khi cần | 04, 14 |
| Server state / client state | Trạng thái máy chủ / trình duyệt | Bản sao dữ liệu máy chủ / dữ liệu chỉ trình duyệt có | 05 |
| Query key, cache, stale, invalidate | Khoá truy vấn, bộ đệm, cũ, làm mới | Khái niệm của TanStack Query | 05 |
| Polling | Hỏi vòng | Gọi lại định kỳ (`refetchInterval`) | 05 |
| Mutation | Thao tác ghi | POST / PUT / DELETE qua `useMutation` | 05 |
| Interceptor | Bộ chặn | Hàm chạy trước yêu cầu / sau phản hồi | 06 |
| Envelope | Khung phản hồi | `{ success, data, meta, error }` | 06 |
| Pure function | Hàm thuần | Cùng đầu vào → cùng đầu ra, không tác dụng phụ | 06 |
| Error boundary | Ranh giới lỗi | Bắt lỗi vẽ của một vùng | 06 |
| JWT, claim | Mã đăng nhập, thông tin trong mã | `header.payload.signature`; `sub`, `tenant`, `exp` | 07 |
| Refresh token | Mã làm mới | Không có trong SFLOW | 07 |
| Open redirect | Chuyển hướng mở | Lợi dụng `returnTo` đưa sang trang lạ | 07, 15 |
| Route guard | Lớp chặn tuyến | Thành phần chặn tuyến theo điều kiện | 08 |
| RBAC | Phân quyền theo vai trò | Vai trò → quyền; kiểm theo mã quyền | 08 |
| Declarative routing | Định tuyến khai báo | `<Routes><Route/></Routes>` | 08 |
| Design token | Token thiết kế | Giá trị thiết kế có tên | 13 |
| WCAG, contrast ratio | Chuẩn trợ năng web, độ tương phản | ≥ 4,5 cho chữ thường | 09, 13 |
| Schema-driven form | Biểu mẫu dựng từ cấu hình | Sinh ô nhập từ danh sách trường | 10-1 |
| Optimistic locking | Khoá lạc quan | Gửi kèm `version`, xung đột → 409 | 10-4 |
| RAG | Sinh có truy xuất | Tìm đoạn tài liệu rồi để mô hình trả lời có trích dẫn | 10-5 |
| IME, `isComposing` | Bộ gõ, đang ghép chữ | Enter khi đang ghép dấu không phải là gửi | 10-5 |
| Magic bytes / file signature | Chữ ký tệp | Byte đầu nhận ra loại tệp (`%PDF-`, `PK`) | 10-5 |
| IPN — Instant Payment Notification | Thông báo thanh toán | Cổng thanh toán gọi ngầm máy chủ, có chữ ký | 10-6 |
| Honeypot | Ô bẫy | Ô ẩn bắt chương trình tự điền | 10-6, 15 |
| Mock | Giả lập | Máy chủ giả thay máy chủ thật | 11 |
| IndexedDB, localStorage, sessionStorage | Kho trình duyệt | CSDL trình duyệt; kho chung mọi thẻ; kho riêng từng thẻ | 07, 11 |
| i18n, namespace | Đa ngôn ngữ, không gian tên | Khoá → câu theo ngôn ngữ; chia tệp dịch | 12 |
| View Transitions API | API chuyển cảnh | Trình duyệt chụp và chuyển giữa hai trạng thái DOM | 13 |
| `prefers-reduced-motion` | Giảm chuyển động | Cài đặt của hệ điều hành | 13 |
| a11y | Khả năng tiếp cận | Dùng được với bàn phím, trình đọc màn hình | 13 |
| Code splitting, chunk | Chia nhỏ mã, khối | Tách gói theo trang / thư viện | 14 |
| Cache busting | Đổi tên để phá bộ đệm | Tên tệp có mã băm nội dung — nội dung đổi thì tên đổi | 14, 17 |
| XSS | Chèn mã độc phía trình duyệt | Mã lạ chạy trong phiên nạn nhân | 15 |
| CSP | Chính sách nguồn nội dung | Header giới hạn nguồn script / style | 15 |
| CSRF | Giả mạo yêu cầu khác nguồn | Lợi dụng cookie — SFLOW không dùng cookie | 15 |
| Tabnabbing, `opener` | Chiếm thẻ | Trang mới điều khiển trang gốc qua `window.opener` | 15 |
| E2E test | Kiểm thử đầu–cuối | Mở trình duyệt thật, bấm như người dùng | 16 |
| Multi-stage build | Dựng nhiều tầng | Dựng ở ảnh lớn, chạy ở ảnh nhỏ | 17 |
| IngressRoute (Traefik) | Luật định tuyến cửa vào | Chia `/` và `/api/**` | 17 |
| Cloudflare Tunnel | Đường hầm Cloudflare | Máy trong mạng nhà mở kết nối ra Cloudflare để nhận truy cập từ Internet | 17 |

## 2. Checklist tự kiểm — trả lời được hết thì sẵn sàng

**Kiến trúc**
- [ ] Vẽ được bốn tầng Trang → Hook → Cổng → Bộ điều hợp và kể ví dụ trang Nhật ký hoạt động (04).
- [ ] Giải thích `selectAdapter` dùng `Proxy` + `import()` để làm gì (04).
- [ ] Kể được luật ESLint ép hướng phụ thuộc và cấm import chéo nhóm chức năng (03).
- [ ] Nói được `config/screens.ts` là nguồn duy nhất của danh mục màn và cách dùng `pathOf` (08).

**Dữ liệu và lỗi**
- [ ] Phân biệt TanStack Query và Zustand; nói được vì sao không Redux (05).
- [ ] Kể bốn quyết định của `queryClient`: lỗi về một chỗ, thử lại chọn lọc, thao tác ghi không thử lại, luôn gửi kể cả khi trình duyệt báo mất mạng (05).
- [ ] Kể bảng 0 / 400 / 401 / 403 / 404 / 409 / 422 / 429 / 5xx → người dùng thấy gì (06).
- [ ] Giải thích vì sao 403 có bốn kết cục khác nhau (06).

**Phiên, quyền, đa doanh nghiệp**
- [ ] JWT chứa gì, không chứa gì, lưu ở đâu, vì sao không kiểm chữ ký ở giao diện (07).
- [ ] Kể luồng đăng nhập đầy đủ, gồm lần đăng nhập đầu (07).
- [ ] Kể ít nhất 5 trong 9 biện pháp chống lẫn dữ liệu giữa doanh nghiệp (09).
- [ ] Nói chắc: "chặn ở giao diện chỉ để trải nghiệm; máy chủ trả 403" (08).

**Nghiệp vụ**
- [ ] Demo trình dựng mẫu đơn kéo thả, giải thích phiên bản mẫu đơn (10-1).
- [ ] Giải thích điều kiện bỏ qua bước, hai chiều phân công, thứ tự 4 giai đoạn (10-2).
- [ ] Giải thích thuật toán `layoutFlow` và `layoutTree`; vì sao không dùng React Flow (10-2, 10-3).
- [ ] Giải thích `allowedActions`, khoá lạc quan, nạp lại khi xung đột (10-4).
- [ ] Giải thích `isComposing`, hiện trích dẫn `[n]`, mở PDF đúng trang, kiểm loại tệp theo nội dung (10-5).
- [ ] Kể được **hành trình một câu hỏi** từ nút *Gửi* tới câu trả lời có trích dẫn, và lỗi ở mỗi chặng người dùng thấy gì ([hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md)).
- [ ] Giải thích trang kết quả thanh toán không tin tham số trên địa chỉ (10-6).

**Chất lượng và triển khai**
- [ ] Nói đúng số ca e2e (238 × 2 + 35 = 511; 784 khi thêm Firefox) và cách đếm (16).
- [ ] Nói đúng gói tải đầu (≈ 383 kB gzip) (14).
- [ ] Kể bốn lớp loại dữ liệu giả khỏi bản production (11, 17).
- [ ] Kể đường đi Dockerfile hai tầng → K3s → Traefik, và vì sao `index.html` không giữ bộ đệm (17).
- [ ] Nói thẳng 4 giới hạn: CSP chưa ở cửa vào, chưa unit test, chưa CI, màn cấu hình chỉ cho máy tính (20).
- [ ] Nói được tình trạng nối backend thật: luồng nghiệp vụ chính đã chạy, còn việc vận hành phía backend (20).

## 3. 20 câu trắc nghiệm

**1.** Tệp nào là chỗ **duy nhất** chọn bộ điều hợp giả hay HTTP?
A. `src/config/env.ts` · B. `src/lib/api/selectAdapter.ts` · C. `vite.config.ts` · D. `src/lib/api/client.ts`

**2.** JWT của SFLOW **không** chứa thông tin nào sau đây?
A. `sub` · B. `tenant` · C. `exp` · D. danh sách quyền

**3.** Sau đăng nhập, máy chủ lấy mã doanh nghiệp từ đâu?
A. Đường dẫn `/t/:tenantCode` · B. Claim `tenant` của JWT · C. Header `X-Tenant` · D. `localStorage`

**4.** Hàm nào **quyết định** "lỗi này thì làm gì" và là hàm thuần?
A. `handleGlobalError` · B. `notifier.showError` · C. `resolveErrorAction` · D. `attachResponseInterceptor`

**5.** Máy chủ trả 403 kèm mã câu báo "mô-đun không thuộc gói" (MSG-31), giao diện làm gì?
A. Về trang đăng nhập · B. Trang trạng thái dạng "mô-đun ngoài gói" · C. Báo lỗi dưới ô nhập · D. Tự thử lại

**6.** `queryClient` mặc định thử lại truy vấn khi nào?
A. Mọi lỗi, 3 lần · B. Lỗi 4xx, 1 lần · C. Mất mạng hoặc lỗi 5xx, 1 lần · D. Không bao giờ

**7.** Vì sao `startSession` gọi `clearClientState()` **trước** `writeToken()`?
A. Để tăng tốc · B. Để đăng nhập doanh nghiệp B sau A không còn dữ liệu của A · C. Để làm mới mã · D. Vì ESLint bắt buộc

**8.** Thứ tự ba lớp chặn tuyến ở khu doanh nghiệp (ngoài vào trong):
A. RequirePermission → RequireModule → RequireAuth · B. RequireAuth → RequireModule → RequirePermission · C. RequireModule → RequireAuth → RequirePermission · D. RequireAuth → RequirePermission → RequireModule

**9.** `pathOf('SCR-03', { tenantCode: 'bcphong' })` (trang quên mật khẩu) trả về:
A. `/forgot-password` · B. `/t/bcphong/forgot-password` · C. `/admin/forgot-password` · D. ném lỗi

**10.** Có bao nhiêu tệp dịch tiếng Việt được **gộp sẵn** vào bản dựng?
A. 0 · B. 3 · C. 7 · D. 10

**11.** Kéo thả trong trình dựng mẫu đơn dùng được bằng bàn phím nhờ:
A. HTML5 Drag and Drop · B. `KeyboardSensor` của dnd-kit · C. antd `Tree` · D. Motion

**12.** Trong sơ đồ quy trình, đường nét đứt vòng sang phải nghĩa là:
A. Nhánh song song · B. Bước bị bỏ qua khi điều kiện không thoả · C. Lỗi cấu hình · D. Uỷ quyền

**13.** Thứ tự 4 giai đoạn phân công đúng là:
A. Loại trừ → giải nhóm → thay uỷ quyền → luật chọn · B. Giải nhóm → loại trừ → thay uỷ quyền → luật chọn · C. Giải nhóm → thay uỷ quyền → loại trừ → luật chọn · D. Luật chọn → giải nhóm → loại trừ → thay uỷ quyền

**14.** Trang chi tiết đơn quyết định hiện nút *Duyệt* dựa vào:
A. Tên vai trò trong phiên · B. `allowedActions` máy chủ trả · C. Chỉ một mã quyền duyệt đơn · D. Trạng thái đơn tự suy

**15.** `event.nativeEvent.isComposing` trong ô nhập câu hỏi để:
A. Chặn câu hỏi quá dài · B. Không gửi khi Enter đang chốt chữ của bộ gõ tiếng Việt · C. Bật chế độ nhiều dòng · D. Kiểm trích dẫn

**16.** Giao diện nhận ra tệp DOCX theo nội dung bằng:
A. Đuôi `.docx` · B. Byte đầu `%PDF-` · C. Chữ ký `PK` + mục `word/document.xml` · D. Kiểu MIME trình duyệt báo

**17.** Trang kết quả thanh toán xác định thành công / thất bại dựa vào:
A. Tham số `?vnp_ResponseCode` trên địa chỉ · B. Trạng thái máy chủ ghi từ thông báo ngầm có chữ ký · C. `localStorage` · D. Mã hoá đơn

**18.** Số ca e2e chạy mặc định trên máy phát triển (đếm 30/11/2026):
A. 238 · B. 273 · C. 511 · D. 784

**19.** Plugin nào thay mọi import bộ giả bằng mô-đun rỗng khi dựng bản http?
A. `excludeDevOnly` · B. `blockOpenInEditor` · C. `excludeMocks` · D. `@vitejs/plugin-react`

**20.** Điều nào **chưa** có ở thời điểm 30/11/2026?
A. Giao diện điện thoại cho màn dùng hằng ngày · B. Bộ điều hợp HTTP · C. Kiểm thử đơn vị (Vitest) · D. Header CSP trên bản chạy thật

### Đáp án

| Câu | Đáp án | Giải thích ngắn (chương) |
|---|---|---|
| 1 | B | `selectAdapter` là chỗ duy nhất đọc chế độ API (04) |
| 2 | D | JWT chỉ mang danh tính; quyền tra ở máy chủ mỗi yêu cầu (07) |
| 3 | B | Mã trên địa chỉ chỉ để hiển thị và kiểm khớp (09) |
| 4 | C | `errorMapping.ts` — nhận lỗi, trả hành động, không tác dụng phụ (06) |
| 5 | B | `kind: 'module'` (06) |
| 6 | C | Lỗi 4xx là kết luận, không thử lại (05) |
| 7 | B | Dọn bộ đệm trước khi ghi mã mới (07) |
| 8 | B | Đăng nhập → mô-đun trong gói → quyền (08) |
| 9 | B | Có `tenantCode` → biến thể doanh nghiệp (08) |
| 10 | B | `common`, `b_auth`, `g_notify` (12) |
| 11 | B | Cảm biến bàn phím của dnd-kit (10-1) |
| 12 | B | `layoutFlow.ts`, nét đứt = nhánh bỏ qua (10-2) |
| 13 | C | Thay uỷ quyền **trước** loại trừ, nếu không uỷ quyền không bao giờ có hiệu lực (10-2) |
| 14 | B | Máy chủ trả danh sách thao tác được phép (10-4) |
| 15 | B | Bộ gõ tiếng Việt dùng Enter để chốt chữ (10-5) |
| 16 | C | `lib/knowledge/fileRules.ts` (10-5) |
| 17 | B | Không tin địa chỉ — người dùng sửa được (10-6) |
| 18 | C | 238 × 2 + 35 (16) |
| 19 | C | `vite.config.ts` (11, 17) |
| 20 | C | Chưa có kiểm thử đơn vị — nhóm ưu tiên e2e; CSP đã đặt ở nginx từ 29/11 (15, 16, 20) |
