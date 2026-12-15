# Chương 19 — Ngân hàng câu hỏi hội đồng (75 câu)

> **Cách dùng:** đọc câu hỏi, tự trả lời thành tiếng trong 30–60 giây, rồi so với đáp án mẫu. Đáp án mẫu 2–4 câu; chương chi tiết ghi trong ngoặc. Câu đánh ⭐ là câu **phải trả lời trôi**.

## ⭐ 7 câu phải trả lời trôi nhất

| # | Câu | Ý chính một dòng |
|---|---|---|
| 1 | A1 — Kiến trúc frontend là gì? | Theo chức năng, luồng một chiều Trang → Hook → Cổng → Bộ điều hợp |
| 2 | C1 — Phân quyền ở giao diện có an toàn không? | Không phải lớp an toàn; máy chủ trả 403 |
| 3 | D1 — Giao diện biết đang ở doanh nghiệp nào? | Trước đăng nhập: mã trên địa chỉ; sau: claim `tenant` trong JWT |
| 4 | D3 — Đổi doanh nghiệp có lẫn bộ đệm không? | Dọn sạch **trước** khi ghi mã mới; có ca e2e chứng minh |
| 5 | F1 — Kiểm thử bao nhiêu ca? | 511 (238 × 2 + 35), 784 với Firefox |
| 6 | J3 — Điểm yếu lớn nhất? | Chưa unit test / CI · CSP chưa ở cửa vào · màn cấu hình chỉ cho máy tính |
| 7 | K1 — Giao diện gọi backend thế nào? | Một bộ HTTP, cùng tên miền, Traefik chia theo tiền tố |

---

## A. Kiến trúc (10 câu)

**A1. ⭐ Kiến trúc frontend của em là gì?**
> SPA React 18 + TypeScript, tổ chức theo nhóm chức năng (feature), luồng dữ liệu một chiều Trang → Hook → Cổng → Bộ điều hợp (HTTP hoặc giả). Phần dùng chung tách ở `components/`, `hooks/`, `lib/`; ESLint ép hướng phụ thuộc. *(03, 04)*

**A2. "Luồng một chiều" cụ thể là gì? Cho ví dụ.**
> Trang Nhật ký hoạt động `AuditLogPage` gọi hook `useAuditLogs` (`features/common/api/auditQueries.ts`), hook gọi cổng `auditApi`, cổng do `selectAdapter` chọn `auditHttpApi` hoặc `auditMockApi`. Không tầng nào gọi ngược lên. *(04)*

**A3. Ports & Adapters ở frontend để làm gì?**
> Để đổi dữ liệu giả ↔ API thật bằng một biến `VITE_API_MODE` mà không sửa trang nào. Cổng là `interface`, hai bộ điều hợp cùng hiện thực; `lib/api/selectAdapter.ts` là chỗ duy nhất chọn. *(04)*

**A4. Vì sao cấm import chéo giữa các nhóm chức năng?**
> Để các nhóm độc lập, không vòng phụ thuộc, hai người làm hai nhóm ít đụng nhau. Thứ dùng chung chuyển xuống phần dùng chung; luật `import/no-restricted-paths` trong `eslint.config.js` báo lỗi nếu vi phạm. *(03)*

**A5. Danh mục màn hình quản lý thế nào?**
> Một nguồn `src/config/screens.ts`: mỗi mã màn khai tuyến, quyền, mô-đun, menu, có dùng trên điện thoại không. Dựng địa chỉ bằng `pathOf()`; sổ trang `routes/pageRegistry.ts` có kiểu `Record` nên quên đăng ký trang là lỗi biên dịch. *(08)*

**A6. Có bao nhiêu màn hình?**
> `screens.ts` có 65 mục: 63 màn của tài liệu đặc tả (đã gỡ trang *Nâng cấp cấu trúc dữ liệu*; trang chặn lần đăng nhập đầu khai riêng) cộng trang giới thiệu và trang yêu cầu tư vấn. Trong 65 mục có một khung trang, nên là 64 trang thật, thêm trang chặn lần đăng nhập đầu. *(01)*

**A7. Lỗi được xử lý ở đâu?**
> Bốn tầng: `responseInterceptor` chuẩn hoá thành `AppError` → `errorMapping.resolveErrorAction` (hàm thuần) quyết định → `errorHandler` thực thi → `notifier` hiển thị. Trang không viết `try/catch`. *(06)*

**A8. Mã ngoài cây React (bộ xử lý lỗi) điều hướng và hiện thông báo thế nào?**
> Qua hai "cầu": `NavigatorBridge` đăng ký hàm `navigate` của React Router vào `lib/api/navigation.ts`; `NotifierBridge` cất thực thể `message` / `notification` / `modal` của antd cho `notifier`. *(06, 08)*

**A9. Thêm một màn mới thì sửa những đâu?**
> Một dòng ở `config/screens.ts`, một dòng ở `routes/pageRegistry.ts`, thêm mã vào danh sách màn của cây (`adminRoutes` / `tenantRoutes`), tên màn hai ngôn ngữ ở `common.json`, rồi trang + hook + cổng theo khuôn. *(08)*

**A10. Frontend có phụ thuộc vào số service backend không?**
> Không. Giao diện chỉ gọi đường dẫn `/api/...` dựng ở `lib/api/paths.ts`; Traefik chia tiếp cho các service theo tiền tố. Đổi cách chia service không phải sửa giao diện. *(01, 17)*

## B. Công nghệ (8 câu)

**B1. Vì sao TypeScript strict?**
> Bắt lỗi lúc dựng: quên `null`, sai kiểu API, sai mã quyền (mã quyền là kiểu hợp sinh từ mảng `PERMISSIONS`). `npm run build` chạy `tsc -b` trước nên lỗi kiểu không vào được bản dựng; ESLint cấm `any`. *(02)*

**B2. TanStack Query giải quyết gì?**
> Quản lý dữ liệu máy chủ: bộ đệm theo khoá, làm mới sau khi ghi, phân trang giữ trang cũ, hỏi vòng, thử lại có chọn lọc. Cấu hình chung ở `lib/query/queryClient.ts`. *(05)*

**B3. `useAppMutation` khác `useMutation` thế nào?**
> Bọc thêm bốn việc chung: báo thành công bằng mã câu báo, làm mới khoá đã khai và chờ xong, đưa lỗi về bộ xử lý chung, chặn gửi trùng khi bấm đúp (`isSameVariables`). *(05)*

**B4. Zustand chứa gì?**
> Chỉ phiên (người dùng, phạm vi, mã doanh nghiệp, tập quyền, mô-đun, nhận diện, ngôn ngữ, cờ lần đầu) và vài cờ giao diện. Không giữ dữ liệu nghiệp vụ, không gọi API, không lưu xuống trình duyệt. *(05)*

**B5. Vì sao dnd-kit?**
> Kéo thả dùng được cả chuột và bàn phím (`KeyboardSensor`), có thông báo cho trình đọc màn hình, viết cho React. Dùng ở trình dựng mẫu đơn, danh sách bước quy trình, danh mục, cấp tổ chức. *(10-1)*

**B6. Vì sao Recharts?**
> Thành phần React khai báo, giấy phép MIT, đủ cho 2 báo cáo và 2 bảng điều khiển; bọc thành 3 thành phần ở `components/chart/`, chỉ nằm trong gói của trang dùng nó. *(10-7)*

**B7. Xuất PDF làm thế nào? Có mất dấu tiếng Việt không?**
> Chụp khối giao diện bằng html2canvas rồi đặt ảnh vào trang A4 của jsPDF; cả hai nạp lười khi bấm. Ảnh giữ đúng phông nên không mất dấu, đổi lại chữ trong PDF là ảnh. Sơ đồ lớn chia nhiều trang. *(10-3)*

**B8. Đa ngôn ngữ làm thế nào? Đổi ngôn ngữ có tải lại trang không?**
> react-i18next, 10 tệp dịch mỗi ngôn ngữ; 3 tệp tiếng Việt nạp sẵn, còn lại tải lười cùng lúc với mã trang. Đổi ngôn ngữ tức thì, lưu vào hồ sơ (người của doanh nghiệp) hoặc trình duyệt. *(12)*

## C. Bảo mật (9 câu)

**C1. ⭐ Phân quyền ở giao diện có an toàn không?**
> Không phải lớp an toàn — chỉ để trải nghiệm. Máy chủ kiểm JWT và tra quyền từ CSDL của doanh nghiệp ở mọi yêu cầu; mọi lớp chặn tuyến trong mã đều ghi rõ điều này. *(08, 15)*

**C2. JWT lưu ở đâu? Có rủi ro gì?**
> `localStorage` (chỉ `lib/store/token.ts` đọc / ghi), gửi bằng header nên không bị CSRF. Rủi ro là XSS đọc được mã → chống XSS bằng ESLint cấm HTML thô và CSP; CSP đặt ở nginx của ảnh giao diện, kiểm trên bản thật không vi phạm. *(07, 15)*

**C3. JWT có chứa quyền không? Vì sao?**
> Không — chỉ `sub`, `tenant`, `iat`, `exp`. Quyền lấy từ API `me`; nếu nhúng quyền, người bị gỡ quyền vẫn thao tác được tới khi mã hết hạn sau 8 giờ. *(07)*

**C4. Giao diện có kiểm chữ ký JWT không?**
> Không cần: `readTokenClaims` chỉ đọc `tenant` để biết cây điều hướng và `exp` để về đăng nhập sớm. Máy chủ kiểm chữ ký ở mọi yêu cầu. *(07)*

**C5. Chống XSS thế nào?**
> ESLint cấm `dangerouslySetInnerHTML`, `innerHTML`, `eval`…; chữ định dạng dùng `<Trans>` với hai thẻ `b`, `i`; câu trả lời trợ lý tự tách thành thành phần React, không dùng thư viện Markdown; chi tiết lỗi không đi qua địa chỉ. *(15)*

**C6. Chống chuyển hướng mở sau đăng nhập?**
> `safeReturnTo` (`utils/url.ts`) chỉ nhận đường dẫn tương đối cùng nguồn, trong đúng khu của phiên, không có `\`, không ký tự điều khiển, không phải trang đăng nhập / trạng thái. *(07)*

**C7. Đang đăng nhập A mở trang đăng nhập B, mã của A có bị gửi sang không?**
> Không. `isPublicEndpoint` (`lib/api/paths.ts`) nhận ra các điểm cuối công khai và bộ chặn yêu cầu không gắn `Authorization` cho chúng. *(06, 09)*

**C8. Kết quả thanh toán có thể bị giả mạo bằng sửa địa chỉ không?**
> Không. Trang kết quả hỏi máy chủ trạng thái đã ghi từ thông báo ngầm có chữ ký của cổng; giao diện chỉ chuyển sang cổng khi địa chỉ là `https:` (`requireHttpsUrl`). *(10-6)*

**C9. Lỗi máy chủ có lộ thông tin kỹ thuật không?**
> Không. Chỉ hiện câu trong kho 116 mã hoặc câu máy chủ đã dựng; mã lạ thay bằng câu chung; lỗi 500 kèm mã tham chiếu 8 ký tự; cấm `console`; vùng bắt lỗi không hiện vết lỗi. *(06, 15)*

## D. Đa doanh nghiệp (7 câu)

**D1. ⭐ Giao diện biết đang ở doanh nghiệp nào bằng cách nào?**
> Trước đăng nhập: mã trên đường dẫn `/t/:tenantCode`, đọc duy nhất ở `hooks/useTenantCode.ts`, chỉ để hiện nhận diện và gọi nhóm `/api/t/{code}/auth/*`. Sau đăng nhập: claim `tenant` của JWT; đường dẫn API không còn mã doanh nghiệp. *(09)*

**D2. Sửa địa chỉ sang doanh nghiệp khác có xem được dữ liệu không?**
> Không. `RequireAuth` so mã phiên với mã trên địa chỉ, khác thì về đăng nhập; máy chủ lấy doanh nghiệp từ JWT nên vẫn mở CSDL của doanh nghiệp trong mã. *(08, 09)*

**D3. ⭐ Đổi doanh nghiệp có lẫn dữ liệu trong bộ đệm không?**
> Không. `startSession` gọi `clearClientState()` **trước** khi ghi mã mới — huỷ lời gọi, xoá bộ đệm, xoá kho phiên và giao diện. Có ca e2e kiểm bộ đệm không còn dữ liệu doanh nghiệp trước. *(07, 16)*

**D4. Hai thẻ, thẻ B đăng nhập doanh nghiệp khác thì thẻ A thế nào?**
> Với API thật: thẻ A nhận sự kiện `storage` và tải lại (`onTokenChangedElsewhere` ở `main.tsx`) — không lúc nào giao diện A gửi mã của B. *(07)*

**D5. Tuỳ biến theo doanh nghiệp gồm những gì ở giao diện?**
> Logo, màu chủ đạo (qua `colorPrimary` của antd), tên hiển thị, ngôn ngữ mặc định, mô-đun theo gói, mẫu đơn, quy trình, phạm vi tài liệu tri thức, khoá mô hình riêng. *(09, 10-x)*

**D6. Doanh nghiệp chọn màu khó đọc thì sao?**
> Trang Nhận diện tính tương phản theo chuẩn WCAG với chữ trắng (`utils/color/contrast.ts`), dưới 4,5 thì cảnh báo, vẫn cho lưu. *(09)*

**D7. Bộ giả có mô phỏng cô lập không?**
> Có: một vùng dữ liệu nền tảng + một vùng dữ liệu mỗi doanh nghiệp, bản ghi không mang mã doanh nghiệp; `tenantSession()` lấy vùng theo claim trong mã — giống bộ lọc doanh nghiệp phía máy chủ. *(11)*

## E. Hiệu năng (5 câu)

**E1. Gói tải đầu nặng bao nhiêu?**
> Đo 28/11/2026: ≈ 383 kB JS gzip (khối chính 271, React 58, khối dữ liệu 55) + 36 kB CSS; 263 khối, thư viện nặng chỉ tải khi dùng. *(14)*

**E2. Tối ưu những gì?**
> Mỗi trang một khối tải lười + tải trước khi rê chuột; tách khối thư viện ít đổi; nạp lười jsPDF, html2canvas, Excel, Motion, bản dịch; bộ đệm 30 s, giữ trang cũ khi phân trang, tải theo lô, chờ ngừng gõ. *(14)*

**E3. Phát hành bản mới, người đang mở trang cũ có bị lỗi không?**
> Tệp mã cũ mất thì `lazyPage` gọi `reloadOnceForNewVersion()` tải lại trang một lần; có dấu chống lặp, không tải lại khi mất mạng; nginx trả 404 thật cho `.js` thiếu. *(14, 17)*

**E4. Vì sao không gom antd thành một khối?**
> Đã đo: gom làm gói tải đầu tăng 385 → 499 kB gzip. Để Rollup tự tách theo chỗ dùng. *(14)*

**E5. Thông báo có thời gian thực không? Có tốn tài nguyên không?**
> Hỏi lại số chưa đọc mỗi 60 giây (`refetchInterval`); kho tri thức hỏi mỗi 5 giây và tiến độ khởi tạo doanh nghiệp mỗi 1 giây **chỉ khi** còn việc đang chạy, xong thì dừng. *(05)*

## F. Kiểm thử (5 câu)

**F1. ⭐ Kiểm thử bao nhiêu ca?**
> Playwright: 238 ca máy tính × 2 (thường, giảm chuyển động) + 35 ca điện thoại = 511 ca; bật Firefox thì 784. Đếm bằng `npx playwright test --list` ngày 01/12/2026. *(16)*

**F2. Kiểm thử chạy trên dữ liệu gì?**
> Máy chủ giả trong trình duyệt (cấu hình Playwright đặt `VITE_API_MODE=mock`, trễ 30 ms) — không cần backend, tạo được mọi nhánh lỗi. *(16, 11)*

**F3. Có unit test không?**
> Chưa. Ưu tiên e2e; logic quan trọng đã là hàm thuần (`resolveErrorAction`, `layoutFlow`, `layoutTree`, `checkFieldValue`, `safeReturnTo`, `detectType`) nên thêm unit test là bước kế tiếp dễ làm. *(16, 20)*

**F4. Có kiểm trợ năng, hiệu năng không?**
> Có, đo định kỳ bằng Lighthouse + axe-core: màn đăng nhập, bảng điều khiển, danh sách đơn không vi phạm trợ năng. Hiệu năng dưới tải đo bằng k6 với backend thật. *(13, 14)*

**F5. Tìm câu báo trong e2e thế nào để không vỡ khi đổi chữ?**
> Mọi câu báo có thuộc tính `data-msg-code`; hàm `msg(page, 'MSG-30')` (`e2e/fixtures/ui.ts`) tìm theo mã. *(16)*

## G. "Vì sao không dùng X?" (8 câu)

**G1. Vì sao không Redux?**
> 90 % trạng thái là dữ liệu máy chủ — đã có TanStack Query; phần còn lại Zustand làm trong hai tệp nhỏ. Redux Toolkit bị loại vì thừa (ADR-07). *(05)*

**G2. Vì sao không Next.js?**
> Toàn hệ thống nằm sau đăng nhập, không cần SEO → không cần kết xuất phía máy chủ (ADR-05). SPA tĩnh phục vụ bằng nginx, không phải vận hành máy chủ Node. *(01, 02)*

**G3. Vì sao không MUI?**
> antd có sẵn `Tree`, `Transfer`, `Table`, `Steps` khớp yêu cầu, và `colorPrimary` chính là cơ chế đổi màu theo doanh nghiệp; MUI phải tự dựng Tree, Transfer — thêm 1–2 tuần công (ADR-06). *(13)*

**G4. Vì sao không React Flow cho sơ đồ?**
> Đã thử rồi gỡ: thế mạnh kéo nút sửa sơ đồ đã loại khỏi phạm vi; xuất ảnh phải vẽ thêm bản tĩnh; dagre không có kiểu TS, kéo theo lodash; nặng thêm ~50 kB gzip. Sơ đồ một cột nên `layoutFlow` tự viết là đủ. *(10-2)*

**G5. Vì sao không GSAP / Lenis?**
> GSAP trùng việc với Motion, giấy phép riêng; Lenis cuộn mượt xung đột với vùng cuộn lồng nhau (sơ đồ phóng to, bảng, danh sách thả xuống của antd). *(13)*

**G6. Vì sao không thư viện Markdown cho câu trả lời trợ lý?**
> `react-markdown`, `marked` hiểu cả liên kết, ảnh, HTML thô — rộng hơn cần và mở đường chèn mã; câu trả lời chỉ dùng 4 dạng nên tự dựng vừa đủ. *(10-5)*

**G7. Vì sao không Cypress?**
> Playwright một lệnh cài, chạy nhiều trình duyệt (Chrome / Edge / Firefox), mô phỏng khổ 360 px, ghi video + vết chạy. *(16)*

**G8. Vì sao không WebSocket cho thông báo?**
> Hỏi lại mỗi 60 giây đủ cho nhu cầu, không bắt máy chủ giữ kết nối; `refetchInterval` là toàn bộ phần hiện thực thông báo ở giao diện. *(05)*

## H. 🪤 Câu bẫy (7 câu)

**H1. Ẩn nút là đủ chặn quyền rồi phải không?**
> Không. Ẩn nút, chặn tuyến chỉ để người dùng không bấm vào chỗ không làm được. Lớp an toàn là máy chủ: mỗi yêu cầu kiểm JWT, tra quyền từ CSDL doanh nghiệp (có bộ đệm Redis ngắn hạn, xoá ngay khi đổi quyền), thiếu thì trả 403. *(08, 06)*

**H2. Mã đăng nhập lưu ở `localStorage` thì dễ bị CSRF?**
> Ngược lại. CSRF lợi dụng việc trình duyệt **tự gửi cookie** kèm yêu cầu từ trang lạ. SFLOW gửi mã bằng header `Authorization` do mã JavaScript gắn, trang lạ không gắn được → không CSRF. Rủi ro thật của `localStorage` là XSS — chặn bằng luật cấm HTML thô, React tự thoát chữ. *(07, 15)*

**H3. Máy chủ giả là dữ liệu cứng, demo đâu chứng minh được gì?**
> Máy chủ giả không phải danh sách dữ liệu cứng: nó kiểm mật khẩu, khoá tài khoản sau 5 lần sai, quyền, mô-đun theo gói, khoá lạc quan, vòng đời doanh nghiệp, và mỗi doanh nghiệp một vùng dữ liệu riêng. Ngoài ra giao diện đã chạy với backend thật — 181 tuyến × 4 vai. *(11, 16)*

**H4. Giao diện đã kiểm loại tệp thì máy chủ khỏi kiểm?**
> Không. Giao diện kiểm (chữ ký nội dung, ≤ 20 MB, PDF ≤ 300 trang, ≤ 10 tệp mỗi lần) chỉ để báo sớm, đỡ tải lên vô ích. `rag-service` kiểm lại toàn bộ — vì ai cũng gọi thẳng API được. *(10-5, 15)*

**H5. Trình duyệt gọi Gemini trực tiếp à? Khoá AI để ở đâu?**
> Không. Giao diện chỉ gọi `POST /api/t/ai/sessions/{id}/messages`; Traefik đưa sang `rag-service` — nơi duy nhất gọi Gemini. Khoá chung của nền tảng nằm trong Secret của cụm; khoá riêng của doanh nghiệp lưu mã hoá trong CSDL doanh nghiệp. Trình duyệt chỉ gửi khoá đi một lần, đọc lại chỉ thấy dạng che (`maskedKey`). *(10-5, [hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md))*

**H6. Câu báo lỗi do giao diện tự đặt nên có thể lệch máy chủ?**
> Câu báo đi theo mã. Máy chủ trả mã kèm câu đã dựng theo ngôn ngữ người dùng (header `Accept-Language`); giao diện **ưu tiên câu máy chủ**, chỉ dựng câu từ kho 116 mã khi máy chủ không gửi. Mã lạ thay bằng câu chung *"Không tải được dữ liệu. Vui lòng thử lại."* *(06, 12)*

**H7. Đổi sang tiếng Anh thì nội dung đơn, mẫu đơn cũng dịch?**
> Không. Đa ngôn ngữ chỉ cho giao diện, thư và câu báo; nội dung doanh nghiệp tự nhập (tên mẫu đơn, nội dung đơn, tài liệu) giữ nguyên — dịch nội dung nằm ngoài phạm vi. *(12)*

## I. "Nếu … thì sao?" (6 câu)

**I1. Nếu mất mạng lúc đang bấm *Gửi đơn*?**
> Lời gọi không có phản hồi → giao diện báo thao tác chưa được thực hiện, nút bấm lại được, dữ liệu đang điền vẫn còn trên biểu mẫu. Thao tác ghi **không tự thử lại** để tránh gửi đơn hai lần; truy vấn đọc thì thử lại một lần. *(05, 06)*

**I2. Nếu mã đăng nhập hết hạn khi đang làm dở?**
> Máy chủ trả 401 → giao diện kết thúc phiên ở **một chỗ** (`sessionActions.ts`), chuyển cứng về trang đăng nhập kèm địa chỉ đang mở; đăng nhập lại thì về đúng màn đó (đã qua `safeReturnTo`). Giao diện còn đọc `exp` để về đăng nhập sớm, không đợi lần gọi lỗi. *(07)*

**I3. Nếu quản trị gỡ quyền của nhân viên đang mở trang?**
> Lần gọi kế tiếp, máy chủ trả 403 thiếu quyền → giao diện tự nạp lại tập quyền, menu ẩn mục mất quyền, trang hiện *"Bạn không có quyền truy cập chức năng này…"*. Không cần đăng xuất, vì quyền không nằm trong mã đăng nhập. *(06, 08)*

**I4. Nếu doanh nghiệp bị tạm khoá khi nhân viên đang dùng?**
> Máy chủ trả 403 kèm mã trạng thái doanh nghiệp (tạm khoá, hết hạn, chấm dứt…) → giao diện chuyển sang trang trạng thái *"Doanh nghiệp … đang tạm khoá…"*, không cho thao tác tiếp. *(06, 09)*

**I5. Nếu hai người cùng duyệt một đơn?**
> Mỗi lần duyệt gửi kèm `version` của đơn. Người sau gửi số cũ → máy chủ trả 409 → giao diện nạp lại đơn, báo *"Bước này vừa được [tên] duyệt lúc …"*, không ghi đè. *(10-4)*

**I6. Nếu tải tệp 30 MB lên kho tri thức?**
> Giao diện chặn ngay trước khi gửi: mỗi tệp tối đa 20 MB, mỗi lần tối đa 10 tệp và tổng 100 MB, PDF tối đa 300 trang; tệp đổi đuôi (ví dụ `.exe` đổi thành `.pdf`) bị loại vì kiểm chữ ký nội dung. Máy chủ vẫn kiểm lại. *(10-5)*

## J. Số đo và giới hạn (4 câu)

**J1. Bao nhiêu màn, popup, quyền, câu báo?**
> 65 mục danh mục màn (64 trang + 1 khung trang) và trang chặn lần đăng nhập đầu, 28 popup, 37 quyền, 116 mã câu báo, 2 ngôn ngữ × 10 tệp dịch. *(01, 08, 12)*

**J2. Dưới tải, dữ liệu về giao diện nhanh cỡ nào?**
> Đo bằng k6 trên `sflow.io.vn`: 50 người dùng ảo gọi 13 điểm cuối đọc của 6 màn — p95 **144 ms**, 0 % lỗi trên khoảng 18.000 yêu cầu (21/11/2026). Thao tác ghi với 5 người ảo: 0 % lỗi, gửi đơn p95 192–252 ms (28/11/2026). *(14)*

**J3. ⭐ Điểm yếu lớn nhất của phần giao diện?**
> Ba điểm: chưa có kiểm thử đơn vị và CI; cụm máy chủ chạy trên laptop (thêm doanh nghiệp mới đang hết giờ, nghi do cạn tài nguyên); màn cấu hình chỉ dành cho máy tính. Cả ba đều có hướng làm rõ — logic đã là hàm thuần, cần máy chủ luôn bật, bố cục điện thoại có sẵn khuôn. Header bảo mật từng là điểm yếu, nay đã đặt ở nginx (29/11/2026). *(20)*

**J4. Ứng dụng chạy trên những trình duyệt nào?**
> Kiểm tự động trên Edge (nhân Chromium) và Firefox; cấu hình CI có thêm Chrome. Safari chưa kiểm — phạm vi đã chốt là giao diện điện thoại mức cơ bản. *(16, 20)*

## K. Nối backend và trợ lý (6 câu)

**K1. ⭐ Giao diện gọi backend thế nào?**
> Một bộ `axios` dùng chung; mọi đường dẫn `/api/...` dựng ở `lib/api/paths.ts`; bộ chặn yêu cầu gắn `Authorization: Bearer <mã>` (trừ điểm cuối công khai) và `Accept-Language`. Cùng tên miền nên không có CORS; Traefik chia theo tiền tố cho 5 service Java và `rag-service`. *(01, 04, 06)*

**K2. Backend trả thiếu hoặc sai tên trường thì sao?**
> Kiểu dữ liệu ở `features/*/types/` là hợp đồng; nhóm thống nhất backend đổi phản hồi theo kiểu này, giao diện không đổi tên trường. Chỗ lệch tìm được khi chạy với bản thật ghi thành lỗi gửi nhóm backend — ví dụ dòng *hàng đợi chung* thiếu mã đơn làm nút *Nhận việc* gọi sai đơn, backend đã sửa 29/11/2026. *(20)*

**K3. Máy chủ trả lỗi theo khuôn nào?**
> Mọi service trả `{ success, data, meta, error }`; khi lỗi, `error` có `code` (mã câu báo), `message`, `fields[]` (lỗi từng ô), `reference` (mã tham chiếu ở lỗi 500). Ở backend Java khuôn này do thư viện chung `libs/common` bảo đảm; `rag-service` làm cùng khuôn. *(06)*

**K4. Giao diện nói chuyện với `rag-service` khác gì với các service Java?**
> Không khác: cùng tên miền, cùng mã đăng nhập, cùng khuôn phản hồi. Traefik đưa `/api/t/ai/**` và `/api/t/knowledge/**` sang `rag-service`; service này tự kiểm JWT rồi gọi API của backend Java bằng chính mã của người hỏi để lấy quyền. *([hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md))*

**K5. Tải tài liệu lên, giao diện biết khi nào đánh chỉ mục xong?**
> Trạng thái tài liệu đi *Đã tải lên → Đang xử lý → Đã đánh chỉ mục* (hoặc *Lỗi*). Trang kho tri thức hỏi lại mỗi 5 giây **chỉ khi** còn tài liệu đang xử lý, xong thì dừng; chi tiết tài liệu hiện từng giai đoạn: bóc tách → chia đoạn → nhúng → ghi chỉ mục → kích hoạt. *(10-5)*

**K6. Gemini hết hạn mức trong ngày, người dùng thấy gì?**
> `rag-service` báo hết lượt chung kèm giờ mở lại; giao diện hiện dải vàng *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau [giờ]. Lượt hỏi trong tháng của doanh nghiệp không bị trừ."* và khoá ô nhập. Doanh nghiệp dùng khoá riêng không tính vào lượt chung này. *(10-5, [hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md))*

---

## 📂 Nguồn

Mỗi đáp án dẫn chương chi tiết trong ngoặc; tệp mã liệt kê ở mục *📂 Nguồn trong code* của chương đó.
