# Chương 16 — Kiểm thử và chất lượng mã

> Ước thời gian học: 1 giờ · Mức cần nắm: **cao** (hội đồng hay hỏi "em kiểm thử thế nào", "bao nhiêu ca")

## ⚡ Đọc nhanh

- Kiểm thử **đầu–cuối** (e2e) bằng **Playwright** trên trình duyệt thật, dữ liệu từ máy chủ giả: **511 ca** (238 ca máy tính × 2 chế độ + 35 ca điện thoại); **784 ca** khi thêm Firefox.
- Ba góc nhìn: máy tính thường · **giảm chuyển động** · **điện thoại** 360 / 390 / 768 px.
- Có ca **chứng minh cô lập phía trình duyệt**: đăng nhập doanh nghiệp A rồi B → bộ đệm không còn dữ liệu của A.
- Kiểm tĩnh mỗi lần: `tsc` strict + ESLint (`--max-warnings 0`). Prettier có cấu hình nhưng **chưa áp lại cho toàn bộ mã** — nói thẳng nếu bị hỏi.
- Đã chạy với **backend thật** `sflow.io.vn`: 181 tuyến × 4 vai trò. **Chưa có** kiểm thử đơn vị và tệp CI — nói thẳng.
- **Chạy trên máy chủ giả**: không cần backend, tạo được mọi nhánh lỗi.

---

## 📘 Kiến thức nền

### Kim tự tháp kiểm thử

| Mức | Kiểm gì | Ví dụ công cụ |
|---|---|---|
| Đơn vị (unit) | Một hàm, một thành phần riêng lẻ | Vitest, Jest |
| Tích hợp | Vài phần ghép lại | Testing Library |
| **Đầu–cuối (e2e)** | Mở trình duyệt thật, bấm như người dùng, kiểm kết quả trên màn | **Playwright**, Cypress |

> 💡 **Ví dụ đời thường:** kiểm từng con ốc (đơn vị) · kiểm cả bánh xe (tích hợp) · **lái thử cả chiếc xe trên đường** (e2e).

### Playwright

Thư viện của Microsoft điều khiển trình duyệt thật (Chromium / Edge, Firefox, WebKit) bằng mã. Tự chờ phần tử xuất hiện, chụp vết (trace) khi lỗi, giả lập điện thoại, giả lập *giảm chuyển động*.

---

## 🔧 Trong SFLOW

### 1. Con số (`npx playwright test --list`, 01/12/2026)

| Project | Thư mục | Số ca |
|---|---|---|
| `edge` | `e2e/journeys/` (25 tệp) | **238** |
| `edge-reduced-motion` | như trên, bật giảm chuyển động | **238** |
| `edge-phone` | `e2e/mobile/` (5 tệp), 390 × 844 + tự đổi 360 / 768 | **35** |
| **Tổng mặc định** | 30 tệp | **511** |
| + `firefox`, `firefox-phone` | | **784** |

Khi chạy trên máy CI (`CI=1`) cấu hình dùng bộ project khác (Chrome, Edge, Firefox, giảm chuyển động, điện thoại), thử lại 1 lần, quay video khi lỗi.

### 2. Cấu hình

```ts
// sflow-frontend/playwright.config.ts (rút gọn)
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  workers: 1,                                   // chạy tuần tự: dữ liệu mock dùng chung localStorage
  use: { baseURL: `http://localhost:${PORT}`, locale: 'vi-VN', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev',
    env: { VITE_API_MODE: 'mock', VITE_MOCK_LATENCY_MS: '30' },   // chạy trên MOCK, độ trễ 30 ms
  },
  projects: [
    { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'edge-reduced-motion', use: { …, contextOptions: { reducedMotion: 'reduce' } } },
    { name: 'edge-phone', testMatch: MOBILE_SPECS, use: { ...PHONE, channel: 'msedge' } },   // Pixel 7, 390×844
  ],
});
```

| Điểm | Vì sao |
|---|---|
| `channel: 'msedge'` | Dùng **Edge cài sẵn** trên máy, không tải trình duyệt |
| `workers: 1` | Dữ liệu mock dùng chung `localStorage` — chạy song song sẽ giẫm nhau |
| Giảm chuyển động | Chạy lại **toàn bộ** ca — nội dung phải hiện đủ, không phần tử nào kẹt ở trạng thái ẩn |
| Firefox | Đi đường dự phòng của hiệu ứng thanh trên khi cuộn — Edge không kiểm được đường này |

📂 Xem code: [playwright.config.ts](../../../sflow-frontend/playwright.config.ts)

### 3. Cấu trúc `e2e/`

| Thư mục | Nội dung |
|---|---|
| `journeys/` | 25 tệp hành trình: phiên đăng nhập, từng nhóm màn, trang giới thiệu, chuyển động, soát nghiệp vụ mẫu đơn / quy trình / đơn từ |
| `mobile/` | 5 tệp giao diện điện thoại |
| `fixtures/` | `test` dùng chung (chặn bấm lúc phần tử antd đang mở dần — mục 7), tài khoản mock, hàm đăng nhập, tìm câu báo theo mã, kiểm khổ điện thoại (không cuộn ngang, vùng chạm) |

**Tên ca viết bằng lời** — in nguyên văn trong báo cáo:

```ts
// e2e/journeys/auth-session.spec.ts
test('đăng nhập tenant A rồi tenant B — bộ đệm không còn dữ liệu của A', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  expect((await probe(page)).cached).toContain('"bcphong"');           // đọc bộ đệm qua đầu dò gỡ lỗi

  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.admin);
  const state = await probe(page);
  expect(state.session?.tenantCode).toBe('hoanglong');
  expect(state.cached).not.toContain('bcphong');                       // KHÔNG còn dữ liệu doanh nghiệp trước
  expect(state.cached).not.toContain('BC Phong');
});
```

Ca này **chứng minh cô lập phía trình duyệt** — trọng tâm học thuật của đồ án. Các ca khác cùng tệp: chặn tuyến khi thiếu quyền / mô-đun ngoài gói; đăng xuất dọn phiên và nút Quay lại không vào lại được; lần đăng nhập đầu; mã doanh nghiệp không tồn tại; đổi ngôn ngữ giữ qua tải lại.

**Tìm câu báo theo mã, không theo chữ:** mọi câu báo có thuộc tính `data-msg-code`, nên `msg(page, 'MSG-30')` không vỡ khi đổi câu chữ hay đổi ngôn ngữ.

> 💡 **Ví dụ tên ca khác:** *"Nhân viên không có quyền xem nhật ký: không thấy mục menu; gõ thẳng địa chỉ trang Nhật ký thì bị báo 'Bạn không có quyền truy cập chức năng này'"* — đọc tên là biết yêu cầu nào đã được kiểm.

```mermaid
flowchart LR
    PW["Playwright"] -->|"npm run dev<br/>mock, trễ 30 ms"| V["Vite dev"]
    PW --> E1["edge — 238 ca"]
    PW --> E2["giảm chuyển động — 238 ca"]
    PW --> E3["điện thoại — 35 ca (360 / 390 / 768)"]
    PW -.->|"bật Firefox"| F["firefox + firefox-phone — 273 ca"]
    E1 --> APP["Ứng dụng + máy chủ giả"]
    APP --> DBG["Đầu dò: bộ đệm, phiên, dựng lại dữ liệu, giả lỗi trợ lý"]
```

📂 Xem code: [e2e/](../../../sflow-frontend/e2e)

### 4. Kiểm tĩnh — chạy mỗi lần

| Lệnh | Công cụ | Bắt gì |
|---|---|---|
| `npm run typecheck` | TypeScript strict | Sai kiểu, quên `null`, sai mã quyền / màn |
| `npm run lint` | ESLint (`--max-warnings 0`) | Hướng phụ thuộc, vòng phụ thuộc, HTML thô, `console`, `any`, luật điều hướng, luật Motion (chương 03) |
| `npm run format:check` | Prettier (nháy đơn, có `;`, 110 cột) | ⚠️ **Chưa sạch:** mã chưa từng được định dạng đồng bộ bằng Prettier — lệnh báo 475 tệp lệch (đo 29/11/2026), chỉ khác cách ngắt dòng, không ảnh hưởng chạy |
| `npm run build` | `tsc -b && vite build` | Lỗi kiểu chặn bản dựng; plugin chặn mock |

Đo trợ năng định kỳ bằng **Lighthouse + axe-core**: màn đăng nhập, bảng điều khiển, danh sách đơn **không vi phạm** (chương 13). Ngoài ra có các script soát nội bộ (bản dịch vi / en cùng khoá, chú thích, so bộ HTTP với controller của backend) chạy ở máy phát triển.

### 5. Kiểm với backend thật

> 🔗 **Phía backend:** bộ HTTP đã chạy với bản thật `sflow.io.vn` (`npm run dev:http`). Các lần kiểm gần nhất (28–30/11/2026) gồm: gọi mọi điểm cuối đọc mà giao diện dùng theo ba vai, mọi thao tác ghi, luồng đơn bốn vai, đi mọi màn bằng trình duyệt bốn vai, đo tải k6 (50 người đọc: p95 144 ms; 5 người ghi: 0 % lỗi). Còn so lời gọi `/api/` của **181 tuyến × 4 vai** giữa bản giao diện trước và sau đợt dọn mã → **giống hệt**, tức dọn mã không đổi hành vi gọi máy chủ. Lỗi tìm ra ghi ở `docs/qa-backend-issues.md` — tới 30/11/2026 phần lớn đã được nhóm backend sửa (kể cả header bảo mật: đi 181 tuyến × 4 vai trên chính bản deploy, 0 vi phạm CSP); còn khởi tạo doanh nghiệp mới hết giờ, thư *Quên mật khẩu*, mốc thanh toán lại của hoá đơn đang xử lý và vài mục vận hành (org-service ngừng ngắn, Grafana công khai, mật khẩu trong repo).

Phía giao diện còn kiểm **chế độ http không backend**: tắt máy chủ, mọi trang phải báo lỗi kết nối đúng, không sập.

### 6. Điều chưa có — nói thẳng

| Chưa có | Bù bằng |
|---|---|
| Kiểm thử đơn vị (Vitest / Jest) | Hàm thuần quan trọng (`resolveErrorAction`, `layoutFlow`, `layoutTree`, `checkFieldValue`, `safeReturnTo`, `detectType`) được phủ gián tiếp qua e2e; đều là hàm thuần nên **dễ thêm** |
| Tệp quy trình CI trong repo | Chạy tay trên máy; cấu hình CI trong `playwright.config.ts` đã sẵn |
| Kiểm tự động trên Safari | Phạm vi chốt: giao diện điện thoại mức cơ bản, không kiểm Safari |
| e2e tự động trên backend thật | Bộ mock mô phỏng luật; kiểm bằng script với bản thật |

### 7. Bốn lỗi chỉ lộ ra khi chạy cả bộ (30/11 → 01/12/2026)

| Lỗi | Vì sao chỉ thấy lúc đó | Gốc | Sửa |
|---|---|---|---|
| Trang báo cáo: bấm nút nhanh "12 tháng" mà nút "Năm nay" vẫn sáng | Bộ chạy vượt nửa đêm sang **01/12** — tháng 12 thì "Năm nay" và "12 tháng" cùng là 01/01 → hôm nay (tháng 1 ba nút đầu trùng; tháng đầu quý "Tháng này" = "Quý này") | Nút sáng được suy ra từ khoảng ngày, lấy nút khớp **đầu tiên** | Ô chọn nhớ nút vừa bấm, ưu tiên nút đó khi trùng khoảng. Ca mới **cố định đồng hồ** (`page.clock.setFixedTime('2026-12-15T09:00:00')`) nên chạy ngày nào cũng bắt được. Đây là **lỗi thật của sản phẩm** do e2e tìm ra |
| Firefox thỉnh thoảng "nuốt" cú bấm nút trong hộp thoại | Chỉ Firefox, khoảng 1/8 lần khi bấm ngay lúc hộp vừa mở | Hộp antd đứng đúng chỗ, đủ cỡ vài khung hình rồi mới thu nhỏ để phóng to dần → Playwright tưởng nút đã đứng yên, nhấn chuột trúng nút, lúc nhả chuột nút đã dời chỗ | `e2e/fixtures/test.ts` — mọi ca nhập `test` từ đây: chèn CSS chặn nhận chuột khi phần tử đang mang lớp `-appear-…` / `-enter-…` của hiệu ứng mở, Playwright thấy phần tử khác đè lên nút nên tự chờ hiệu ứng xong. Đo trên Firefox: mất **19/180** lần → **0/80**. Chỉ cài ở trang chính: đoạn mã cài sẵn chạy cả trong khung ẩn mà thư viện xuất PDF / ảnh dựng để chép trang, và trên Firefox như vậy thì việc xuất kẹt, không ra tệp |
| Gán vai trò hàng loạt: bấm "Gán" thì hộp báo "Chọn ít nhất một vai trò" dù hàm chọn đã chạy xong | Chỉ Firefox, khi máy bận và cú bấm chọn mục trong danh sách thả xuống bị nuốt — hàm chọn có vòng thử lại nhưng không nhận ra | Ô chọn **nhiều giá trị** của antd chép chữ đang gõ để lọc vào một thẻ ẩn (để đo bề rộng ô gõ) → bước kiểm "chữ của cả ô có *Quản lý*" khớp nhầm chữ vừa gõ, vòng thử lại dừng sớm | `expectPicked` ở `e2e/fixtures/tickets.ts`: chỉ kiểm **phần đã chọn** (`.ant-select-selection-item`); cả 7 hàm chọn của bộ e2e dùng chung |
| Bấm "Dùng 4 quy trình gợi ý": quy trình được tạo nhưng hộp báo kết quả không hiện | Máy bận (danh sách nạp lại xong trước khi kết quả kịp báo) | Hộp báo gắn vào `mutate(…, { onSuccess })` của phần *"chưa có quy trình"* — tạo xong danh sách có dữ liệu nên phần đó bị gỡ, TanStack Query bỏ lời gọi lại của thành phần đã gỡ (cùng bẫy với popup lập hoá đơn ở chương 05) | Chờ lời hứa của `mutateAsync` (vẫn trả kết quả dù thành phần đã gỡ); sửa cả nút mẫu đơn gợi ý, thêm ca e2e cho nút đó. **Lỗi thật của sản phẩm** |

> 💡 **Bài học:** (1) ca phụ thuộc ngày giờ phải cố định đồng hồ; (2) ca chập chờn phải đo tới gốc (ghi `mousedown` / `mouseup` rơi vào phần tử nào, hộp đang ở bước nào của hiệu ứng) chứ không chỉ thêm thời gian chờ; (3) bước kiểm trong vòng thử lại phải kiểm đúng **kết quả** (mục đã vào phần đã chọn), không kiểm "chữ có mặt đâu đó" — kiểm lỏng thì vòng thử lại không bao giờ chạy lại.

📂 Xem code: [e2e/fixtures/test.ts](../../../sflow-frontend/e2e/fixtures/test.ts) · [e2e/fixtures/tickets.ts](../../../sflow-frontend/e2e/fixtures/tickets.ts) · [components/report/reportRange.ts](../../../sflow-frontend/src/components/report/reportRange.ts)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| e2e là chính | Kiểm đúng thứ người dùng thấy; một ca phủ cả trang → hook → cổng → mock | Nhiều unit test — không bắt lỗi ghép nối, lỗi chuyển màn |
| Playwright | Một lệnh cài, chạy đa trình duyệt (Chrome / Edge / Firefox), mô phỏng 360 px, ghi video + trace | **Cypress** |
| Chạy trên mock | Không cần backend; tạo được mọi nhánh lỗi; nhanh (trễ 30 ms) | Chạy trên backend thật — chậm, phụ thuộc cụm trên laptop |
| Một worker | Dữ liệu mock dùng chung | Song song nhiều worker |
| Tìm câu báo theo mã | Không vỡ khi đổi chữ, đổi ngôn ngữ | Tìm theo chữ |

---

## ❓ Hội đồng có thể hỏi

**1. Em kiểm thử giao diện thế nào? Bao nhiêu ca?**
> E2e bằng Playwright trên trình duyệt thật, dữ liệu từ máy chủ giả. 238 ca máy tính chạy hai lần (thường và giảm chuyển động) cộng 35 ca điện thoại = **511**; bật Firefox thì **784**. Đếm bằng lệnh `npx playwright test --list`.

**2. Có kiểm chứng cô lập dữ liệu giữa doanh nghiệp ở giao diện không?**
> Có — ca "đăng nhập tenant A rồi tenant B — bộ đệm không còn dữ liệu của A" đọc bộ đệm qua đầu dò gỡ lỗi và khẳng định không còn khoá hay chữ nào của doanh nghiệp trước.

**3. Sao không có unit test?**
> Ưu tiên e2e vì kiểm cả chuỗi người dùng thấy. Logic quan trọng đã tách thành hàm thuần (ánh xạ lỗi, xếp chỗ sơ đồ, luật trường mẫu đơn, kiểm `returnTo`, nhận diện loại tệp) nên thêm unit test là việc tiếp theo dễ làm.

**4. Chất lượng mã được bảo đảm bằng gì?**
> `tsc` strict và ESLint `--max-warnings 0` ép kiến trúc và bảo mật; định kỳ đo Lighthouse / axe về hiệu năng và trợ năng. Prettier có cấu hình nhưng chưa áp cho toàn bộ mã (475 tệp lệch cách ngắt dòng) — việc dọn một lần, không ảnh hưởng chạy.

**5. Kiểm trên điện thoại thế nào?**
> Project điện thoại giả lập Pixel 7 khổ 390 × 844; các ca tự đổi sang 360 và 768 px, kiểm không cuộn ngang, nút đủ 44 px, thanh nút dính đáy, popup phủ trọn màn.

**6. Mock pass mà backend thật lỗi thì sao?**
> Đó là lý do có thêm bước chạy giao diện với bản thật và so tuyến: lỗi backend được phát hiện, ghi thành danh sách, nhóm backend sửa rồi kiểm lại. Kiểu dữ liệu ở `features/*/types/` là hợp đồng giữa hai bên.

**7. Có ca kiểm thử chập chờn (lúc đạt lúc trượt) không? Xử lý thế nào?**
> Có một loại, chỉ trên Firefox: bấm nút trong hộp thoại ngay lúc hộp vừa mở thì đôi khi mất cú bấm. Em không thêm thời gian chờ mà đo tới gốc — ghi lại lúc nhấn và nhả chuột rơi vào đâu — thấy hộp antd đứng yên vài khung hình rồi mới chạy hiệu ứng phóng to, nên nút dời chỗ giữa lúc nhấn và nhả. Sửa một chỗ cho mọi ca: `test` dùng chung chặn nhận chuột khi phần tử đang trong hiệu ứng mở, Playwright tự chờ. Đo lại: 19/180 lần mất → 0/80. Lần soát đó còn lộ một bước kiểm quá lỏng: với ô chọn nhiều giá trị, kiểm "ô có chữ *Quản lý*" khớp cả chữ đang gõ để lọc, nên cú bấm chọn bị nuốt mà vòng thử lại không biết — nay chỉ kiểm phần đã chọn. Cũng nhờ chạy cả bộ qua nửa đêm mà bắt được một lỗi thật theo ngày ở trang báo cáo, nay có ca cố định đồng hồ.

---

## 📂 Nguồn trong code

- Cấu hình: [playwright.config.ts](../../../sflow-frontend/playwright.config.ts) · lệnh: [package.json](../../../sflow-frontend/package.json)
- Ca kiểm thử: [e2e/journeys/](../../../sflow-frontend/e2e/journeys), [e2e/mobile/](../../../sflow-frontend/e2e/mobile), [e2e/fixtures/](../../../sflow-frontend/e2e/fixtures)
- Đầu dò gỡ lỗi: [testing/mocks/debugProbe.ts](../../../sflow-frontend/src/testing/mocks/debugProbe.ts)
