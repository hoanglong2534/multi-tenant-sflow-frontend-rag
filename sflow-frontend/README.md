# SFLOW Frontend

Giao diện web của **SFLOW**, nền tảng SaaS đa người thuê (multi-tenant) để số hoá quy trình và đơn từ nội bộ doanh nghiệp. Mã nguồn chỉ có một, nhưng mỗi doanh nghiệp (tenant) thấy logo, màu, menu và dữ liệu của riêng mình.

> Tài liệu này chỉ nói về phần frontend trong thư mục `sflow-frontend/`.

---

## Mục lục

1. [Trạng thái hiện tại](#1-trạng-thái-hiện-tại)
2. [Công nghệ](#2-công-nghệ)
3. [Bắt đầu nhanh](#3-bắt-đầu-nhanh)
4. [Lệnh](#4-lệnh)
5. [Biến môi trường](#5-biến-môi-trường)
6. [Cấu trúc thư mục](#6-cấu-trúc-thư-mục)
7. [Kiến trúc](#7-kiến-trúc)
8. [Định tuyến và phân quyền](#8-định-tuyến-và-phân-quyền)
9. [Giao diện và nhận diện theo tenant](#9-giao-diện-và-nhận-diện-theo-tenant)
10. [Đa ngôn ngữ](#10-đa-ngôn-ngữ)
11. [Dữ liệu mock và tài khoản thử](#11-dữ-liệu-mock-và-tài-khoản-thử)
12. [Kiểm thử](#12-kiểm-thử)
13. [Quy ước khi viết mã](#13-quy-ước-khi-viết-mã)
14. [Cách thêm một màn hình mới](#14-cách-thêm-một-màn-hình-mới)
15. [Bảo mật](#15-bảo-mật)
16. [Xử lý sự cố](#16-xử-lý-sự-cố)

---

## 1. Trạng thái hiện tại

| Hạng mục                                                                | Trạng thái                                                                    |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Khung dự án, lớp dữ liệu, xử lý lỗi, phiên, i18n, giao diện theo tenant | ✅ Xong                                                                       |
| Đăng nhập nền tảng và tenant, đăng xuất, hết phiên                      | ✅ Xong                                                                       |
| Quên / đặt lại / đổi mật khẩu, thông báo xử lý dữ liệu cá nhân lần đầu  | ✅ Xong                                                                       |
| Trang trạng thái (không đủ quyền, không tìm thấy, mô-đun ngoài gói…)    | ✅ Xong                                                                       |
| Khung ứng dụng: thanh bên, thanh trên, menu lọc theo quyền              | ✅ Xong                                                                       |
| 61 màn hình nghiệp vụ                                                   | ⏳ **Trang giữ chỗ**: đã có đường dẫn, kiểm quyền, tên màn; chưa có giao diện |
| Kết nối backend thật                                                    | ⏳ Backend chưa có; hiện chạy bằng **dữ liệu mock**                           |

---

## 2. Công nghệ

| Lớp                         | Thư viện                                                         | Phiên bản   |
| --------------------------- | ---------------------------------------------------------------- | ----------- |
| Thư viện giao diện          | React                                                            | 18.3.1      |
| Công cụ dựng                | Vite                                                             | 6.4         |
| Ngôn ngữ                    | TypeScript (strict)                                              | 5.9         |
| Thành phần giao diện        | Ant Design + @ant-design/icons                                   | 5.29 · 5.6  |
| Dữ liệu máy chủ             | TanStack Query                                                   | 5.104       |
| Trạng thái phía trình duyệt | Zustand                                                          | 5.0         |
| Gọi HTTP                    | Axios                                                            | 1.20        |
| Định tuyến                  | React Router (chế độ khai báo)                                   | 6.30        |
| Đa ngôn ngữ                 | i18next + react-i18next                                          | 24.2 · 15.7 |
| Kiểm thử đầu–cuối           | Playwright                                                       | 1.59        |
| Đã cài sẵn cho các màn sau  | dnd-kit · @xyflow/react + dagre · Recharts · html2canvas + jsPDF | —           |

Phông chữ **Inter** được lưu ngay trong dự án (`public/fonts/`, giấy phép OFL), không tải từ máy chủ ngoài.

---

## 3. Bắt đầu nhanh

**Yêu cầu:** Node.js ≥ 20.19 (khuyến nghị 22 LTS) và npm 10.

```bash
cd sflow-frontend
npm ci
npm run dev
```

Mở http://localhost:5173/t/bcphong/login, đăng nhập bằng `admin` / `Sflow@2026`.

Mặc định chế độ dev chạy **dữ liệu mock**, không cần backend. Xem tài khoản thử ở [mục 11](#11-dữ-liệu-mock-và-tài-khoản-thử).

---

## 4. Lệnh

| Lệnh                              | Việc                                                           |
| --------------------------------- | -------------------------------------------------------------- |
| `npm run dev`                     | Máy chủ phát triển ở cổng 5173                                 |
| `npm run build`                   | Kiểm kiểu, rồi dựng bản production vào `dist/` (chế độ `http`) |
| `npm run preview`                 | Chạy thử bản đã dựng ở cổng 4173                               |
| `npm run typecheck`               | Kiểm kiểu TypeScript                                           |
| `npm run lint`                    | ESLint, không cho phép cảnh báo nào                            |
| `npm run format` · `format:check` | Prettier: định dạng lại / chỉ kiểm                             |
| `npm run test:e2e`                | Kiểm thử Playwright                                            |

Trước khi đẩy mã, chạy đủ: `npm run typecheck && npm run lint && npm run build && npm run test:e2e`.

---

## 5. Biến môi trường

Chép `.env.example` thành `.env.local`. Các tệp `.env*` thật **không đưa lên Git**.

> ⚠️ Mọi biến `VITE_*` đều được nhúng vào mã gửi xuống trình duyệt. **Không bao giờ đặt bí mật, khoá API hay mật khẩu thật ở đây.**

| Biến                      | Ý nghĩa                                                             | Mặc định                                        |
| ------------------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| `VITE_API_MODE`           | `mock` = dữ liệu giả · `http` = gọi API thật qua `/api`             | `npm run dev`: `mock` · `npm run build`: `http` |
| `VITE_DEV_PROXY_TARGET`   | Chỉ khi dev: proxy `/api` chuyển tới Traefik của cụm — Traefik chia tiếp cho 8 service | `https://sflow.io.vn`                           |
| `VITE_MOCK_LATENCY_MS`    | Chỉ mock: độ trễ giả lập mỗi lời gọi (ms)                           | `400`                                           |
| `VITE_MOCK_TOKEN_TTL_MIN` | Chỉ mock: hạn của mã đăng nhập giả (phút). Đặt `1` để thử hết phiên | `480`                                           |

**Chuyển sang API thật:** đặt `VITE_API_MODE=http`; `VITE_DEV_PROXY_TARGET` trỏ vào cụm đang chạy backend. Đường dẫn gọi giữ đúng `07` — không phải sửa dòng mã nào.

---

## 6. Cấu trúc thư mục

Bên ngoài chia theo **feature** (mỗi feature ứng với một module backend), bên trong chia theo **vai trò**. Phần dùng chung không được biết feature; feature không được import chéo nhau. ESLint chặn tự động cả hai.

```text
sflow-frontend/
├── e2e/                      kiểm thử Playwright: journeys/ · mobile/ · fixtures/
├── public/fonts/             phông Inter tự lưu + giấy phép OFL
├── index.html
├── vite.config.ts            bí danh @ · proxy /api · loại mã mock khỏi bản dựng http
├── eslint.config.js          luật hướng phụ thuộc + luật bảo mật
├── playwright.config.ts
└── src/
    ├── main.tsx              điểm vào: i18n, bộ xử lý lỗi chung, khôi phục phiên
    ├── App.tsx               ConfigProvider (màu tenant, ngôn ngữ) · QueryClient
    │
    ├── routes/               ── KHAI TUYẾN, không chứa giao diện
    │   ├── index.tsx         ghép nhóm công khai + hai cây admin / tenant
    │   ├── publicRoutes.tsx · adminRoutes.tsx · tenantRoutes.tsx · sharedRoutes.tsx
    │   ├── screenRoutes.tsx  bọc mọi màn: ranh giới lỗi → tải lười → guard
    │   ├── pageRegistry.ts   mã màn → thành phần trang (tải lười)
    │   └── guards/           RequireAuth · RequireModule · RequirePermission
    │
    ├── features/             ── MỘT THƯ MỤC = MỘT MODULE
    │   ├── auth/             đăng nhập, mật khẩu, quyền riêng tư (đã dựng)
    │   ├── common/           trang trạng thái hệ thống, nhật ký tenant
    │   ├── platform/  organization/  form-template/  workflow/
    │   ├── ticket/  notification/  report/  assistant/  tenancy/
    │   └── <feature>/        api/ · components/ · hooks/ · pages/ · types/
    │
    ├── components/           ── DÙNG CHUNG (từ 2 feature trở lên)
    │   ├── layout/           khung ứng dụng, thanh bên, thanh trên, menu
    │   ├── page/             PageContainer · PageHeader · SectionCard
    │   ├── feedback/         MessageText · notifier · QueryStateView · ErrorBoundary …
    │   ├── form/             FormActions · useServerFieldErrors
    │   ├── brand/            BrandMark · TenantLogo
    │   └── data-table/ modal/ status/ upload/ form-renderer/   (giữ chỗ cho lô sau)
    │
    ├── lib/                  ── HẠ TẦNG
    │   ├── api/              Axios, bộ chặn, ánh xạ lỗi, chọn bộ điều hợp, cổng phiên
    │   ├── query/            QueryClient, khoá truy vấn, useAppMutation
    │   ├── store/            token · sessionStore · sessionActions · uiStore
    │   ├── i18n/             cấu hình i18next, đổi ngôn ngữ, locale antd
    │   └── theme/            tokens (màu, chữ, kích thước) · buildTheme theo tenant
    │
    ├── config/               env · danh mục màn hình · 38 quyền · mô-đun · 121 mã thông báo
    ├── hooks/                useTenantCode · usePermission · useModuleEnabled
    ├── types/                kiểu dùng chung (phiên, enum)
    ├── utils/                tiện ích không phụ thuộc nghiệp vụ
    ├── testing/mocks/        MỌI bộ điều hợp mock (xxxMockApi.ts) + dữ liệu giả — không có trong bản dựng production
    └── locales/              vi/ + en/ — 10 tệp mỗi ngôn ngữ
```

Hướng phụ thuộc được phép:

| Từ \ Tới        | Phần dùng chung | Feature khác | Chính feature đó | `routes/` |
| --------------- | --------------- | ------------ | ---------------- | --------- |
| Phần dùng chung | ✅              | ❌           | —                | ❌        |
| `features/<f>/` | ✅              | ❌           | ✅               | ❌        |
| `routes/`       | ✅              | chỉ `pages/` | —                | ✅        |

Ngoại lệ duy nhất: `testing/mocks/` được đọc `api/` (giao diện cổng) và `types/` của feature mà bộ mock giả lập.

---

## 7. Kiến trúc

### 7.1. Luồng dữ liệu một chiều

```text
Trang ──► hook (xxxQueries.ts) ──► cổng dịch vụ (xxxApi.ts)
                                     ├─ HTTP: xxxHttpApi.ts ──► lib/api/http ──► Axios ──► 2 bộ chặn
                                     └─ Mock: testing/mocks/xxxMockApi.ts ──► dữ liệu giả cùng thư mục
```

- Mỗi **cổng dịch vụ** khai một giao diện TypeScript và có **hai bộ điều hợp** cùng giao diện.
- **Chỉ một hàm** quyết định dùng bộ nào: `src/lib/api/selectAdapter.ts`, đọc từ `VITE_API_MODE`.
- Trang chỉ gọi hook, **không biết** mình đang chạy mock hay thật. ESLint cấm trang import Axios, bộ điều hợp, dữ liệu mock và `config/env`.
- Bản dựng `http` thay mọi mã mock bằng mô-đun rỗng. Bản dựng production **từ chối** chạy ở chế độ mock.

### 7.2. Lỗi: một chỗ chuẩn hoá, một chỗ xử lý, một chỗ hiển thị

```text
Phản hồi lỗi ──► responseInterceptor ──► AppError { status, code: MSG-xx, … }
            ──► errorMapping (hàm thuần: lỗi này thì làm gì)
            ──► errorHandler (điều hướng, hết phiên, tải lại dữ liệu)
            ──► notifier / trang trạng thái / báo lỗi dưới ô nhập
```

| HTTP                 | Hành vi                                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400                  | Báo lỗi dưới từng ô (`error.fields`)                                                                                                               |
| 401                  | Xoá phiên → trang đăng nhập kèm "phiên đã hết hạn" → đăng nhập lại thì quay đúng màn đang dở. Riêng điểm cuối đăng nhập: báo sai tài khoản tại chỗ |
| 403                  | Trang trạng thái đúng loại: không đủ quyền · mô-đun ngoài gói · doanh nghiệp bị khoá                                                               |
| 404                  | Trang "không tìm thấy" (khi đọc) · thông báo (khi ghi)                                                                                             |
| 409                  | Thông báo + tải lại dữ liệu                                                                                                                        |
| 422                  | Thông báo, giữ nguyên dữ liệu đang nhập                                                                                                            |
| 429                  | Đếm ngược theo `Retry-After`, hoặc trang vượt hạn mức                                                                                              |
| 503 · 500 · mất mạng | Thông báo chung kèm mã tham chiếu; **không bao giờ** hiện vết lỗi kỹ thuật                                                                         |

Màn hình **không tự viết `try/catch`**. Thao tác ghi dùng `useAppMutation`. Màn nào cần hiện lỗi ngay tại chỗ (đăng nhập, biểu mẫu) thì khai `errorMode: 'inline'`.

### 7.3. Phiên đăng nhập

- Mã đăng nhập (JWT, hạn 8 giờ) lưu ở `localStorage`, khoá `sflow.token`, **chỉ** `lib/store/token.ts` được đọc và ghi.
- Mã đăng nhập **không mang quyền**. Tập quyền, mô-đun gói, nhận diện và ngôn ngữ nạp từ API `me` sau khi đăng nhập và mỗi lần tải lại trang.
- **Không có** mã làm mới. Hết 8 giờ phải đăng nhập lại.
- `lib/store/sessionActions.ts` là chỗ duy nhất bắt đầu và kết thúc phiên:
  - **Đăng nhập:** dọn sạch bộ đệm, nên đăng nhập tenant B sau tenant A không còn gì của A.
  - **Đăng xuất, hết hạn:** tải lại trang cứng để xoá toàn bộ bộ nhớ.
- Lần đăng nhập đầu: **đổi mật khẩu bắt buộc** → **thông báo xử lý dữ liệu cá nhân** → trang chủ.
- Tab khác đổi mã đăng nhập thì tab hiện tại tự tải lại, không để giao diện tenant cũ chạy bằng mã mới.

> Một trình duyệt chỉ giữ **một** phiên, vì mọi đường dẫn chung một origin. Muốn mở nhiều tài khoản cùng lúc thì dùng cửa sổ ẩn danh hoặc hồ sơ trình duyệt khác.

---

## 8. Định tuyến và phân quyền

| Nhóm      | Tiền tố          | Ví dụ                                                                    |
| --------- | ---------------- | ------------------------------------------------------------------------ |
| Công khai | —                | `/login` · `/t/:tenantCode/login` · `/forgot-password` · `/status/:kind` |
| Nền tảng  | `/admin`         | `/admin` · `/admin/tenants` · `/admin/packages`                          |
| Tenant    | `/t/:tenantCode` | `/t/bcphong` · `/t/bcphong/tickets` · `/t/bcphong/org/chart`             |

- **Hai cây không nối nhau:** tài khoản nền tảng không có đường nào sang giao diện tenant, và ngược lại.
- **Danh mục màn hình** ở `src/config/screens.ts` là nguồn duy nhất cho đường dẫn, quyền, mô-đun và mục menu của 68 màn. Đường dẫn dựng bằng `pathOf('SCR-54', { tenantCode, ticketId })`, không viết chuỗi URL tay.
- **Chặn tuyến** ba lớp: `RequireAuth` (đã đăng nhập, đúng phạm vi, đúng tenant) → `RequireModule` (gói có bật mô-đun) → `RequirePermission` (có mã quyền).
- **Menu** lọc theo tập quyền ∩ mô-đun gói. Mục không đủ điều kiện **không hiện**, chứ không phải bị làm mờ.
- **Mã tenant trên địa chỉ** chỉ đọc qua `src/hooks/useTenantCode.ts`. Sau đăng nhập, máy chủ lấy tenant từ mã đăng nhập, không tin địa chỉ.

> ⚠️ Ẩn menu và chặn tuyến ở trình duyệt **chỉ để trải nghiệm**, không phải bảo mật. Máy chủ phải kiểm quyền ở mọi điểm cuối.

---

## 9. Giao diện và nhận diện theo tenant

- Phong cách lấy từ thiết kế Figma mẫu: chữ Inter, thang xám Slate, bo góc 8 px, thanh bên 240 px, thanh trên 72 px.
- **Tệp token duy nhất:** `src/lib/theme/tokens.ts`. Không viết mã màu, cỡ chữ, khoảng cách ở nơi khác; thành phần lấy qua `theme.useToken()`.
- **Màu chủ đạo `#C8102E` chỉ là mặc định của nền tảng.** Mỗi tenant đổi được màu, logo và tên hiển thị; màu đi vào `ConfigProvider.theme.token.colorPrimary` qua `buildTheme()` ở `src/lib/theme/tenantTheme.ts`.
- Màn đăng nhập của tenant đã hiện đúng logo, tên và màu của tenant đó trước khi đăng nhập.
- Bố cục đáp ứng: dưới 768 px menu bên thành ngăn kéo; màn đăng nhập dùng được từ bề rộng 360 px.

---

## 10. Đa ngôn ngữ

- Tiếng Việt và tiếng Anh. Đổi ngôn ngữ áp dụng **ngay**, không tải lại trang, không đăng xuất.
- **Người dùng tenant:** ngôn ngữ lưu vào hồ sơ trên máy chủ. **System Admin và người chưa đăng nhập:** lưu ở trình duyệt.
- 10 không gian tên: `common` + 9 phân hệ (`a_platform` … `i_assistant`), ở `src/locales/{vi,en}/`.
- **121 mã thông báo `MSG-*`** ở `common.json`, khoá `msg.MSG-xx`. **13 thông báo trong ứng dụng** ở `g_notify.json`, khoá theo loại.
- Tên 68 màn hình ở `screens.SCR-xx` trong không gian tên của module chủ.
- **Không viết chữ hiển thị thẳng vào JSX.** Mọi chuỗi qua `t()` hoặc `<Trans>`; thông báo dùng mã `MSG-*`.
- Hai tệp `vi` và `en` cùng tên phải **cùng tập khoá và cùng tham số `{{...}}`**.

---

## 11. Dữ liệu mock và tài khoản thử

Mật khẩu chung: **`Sflow@2026`**. Mật khẩu này chỉ đúng ở chế độ mock.

**Ba doanh nghiệp mẫu**

| Doanh nghiệp               | Đăng nhập            | Gói                        | Số cấp tổ chức | Màu                    |
| -------------------------- | -------------------- | -------------------------- | -------------- | ---------------------- |
| Công ty TNHH BC Phong      | `/t/bcphong/login`   | Cơ bản, không có trợ lý ảo | 3              | Mặc định nền tảng (đỏ) |
| Công ty Cổ phần Hoàng Long | `/t/hoanglong/login` | Nâng cao                   | 5              | Xanh lam               |
| Tập đoàn Công Phong        | `/t/congphong/login` | Doanh nghiệp               | 4              | Xanh lục               |

**Tài khoản**, giống nhau ở cả ba doanh nghiệp:

| Tên đăng nhập  | Dùng để thử                                                      |
| -------------- | ---------------------------------------------------------------- |
| `admin`        | Quản trị doanh nghiệp, đủ 38 quyền                               |
| `quanly`       | Vai trò Quản lý, 15 quyền                                        |
| `nhanvien`     | Vai trò Nhân viên, 6 quyền — menu rút gọn, nhiều trang bị chặn   |
| `moi.vaolam`   | Lần đầu: đổi mật khẩu bắt buộc → thông báo xử lý dữ liệu cá nhân |
| `chua.xacnhan` | Chỉ có bước thông báo xử lý dữ liệu cá nhân                      |
| `bi.khoa`      | Tài khoản bị khoá                                                |

**Nền tảng** (`/login`)

| Tên đăng nhập   | Dùng để thử               |
| --------------- | ------------------------- |
| `sysadmin`      | Quản trị nền tảng         |
| `sa.doimatkhau` | Đổi mật khẩu bắt buộc     |
| `sa.ngung`      | Tài khoản ngừng hoạt động |

**Nhánh lỗi:** đăng nhập bằng `admin` vào các địa chỉ dưới đây.

| Địa chỉ              | Kết quả                                           |
| -------------------- | ------------------------------------------------- |
| `/t/tamkhoa/login`   | Doanh nghiệp tạm khoá (chỉ báo khi mật khẩu đúng) |
| `/t/hethan/login`    | Dịch vụ đã hết hạn                                |
| `/t/chamdut/login`   | Đã chấm dứt dịch vụ                               |
| `/t/sapmo/login`     | Chưa tới ngày bắt đầu                             |
| `/t/matketnoi/login` | Không kết nối được dữ liệu doanh nghiệp           |
| `/t/khongco/login`   | Không tìm thấy                                    |

**Tình huống khác**

- Sai mật khẩu 5 lần liên tiếp thì tài khoản bị khoá tạm 15 phút.
- Tên đăng nhập `qua.nhanh`, hoặc đăng nhập quá 10 lần trong một phút, thì nhận báo thao tác quá nhanh kèm đếm ngược.
- Đặt lại mật khẩu: `/reset-password/mock-valid-token` hợp lệ · `mock-expired-token` hết hạn · `mock-used-token` đã dùng · mã khác không hợp lệ.
- Đặt `VITE_MOCK_TOKEN_TTL_MIN=1` để thử hết phiên sau 1 phút.
- Thanh toán hoá đơn: đăng nhập `admin` của `bcphong` → *Hệ thống › Hợp đồng và hoá đơn* → tab *Hoá đơn* → *Thanh toán*. Trang chuyển sang **cổng thanh toán giả** `/dev/mock-gateway` (chỉ có khi chạy `npm run dev`, không phải VNPay) với năm nút: thành công · thất bại · thành công nhưng gọi ngược chậm 5 giây · gọi ngược sai chữ ký · số tiền lệch.

**Đầu dò gỡ lỗi** (chỉ chế độ mock): trong bảng điều khiển của trình duyệt gõ `__sflowDebug`.

- `queryKeys()` và `cachedData()` xem bộ đệm truy vấn; `session()` xem phiên; `db()` xem dữ liệu mock.
- `resetDb()` đưa dữ liệu mock về ban đầu.
- Dữ liệu mock lưu ở `localStorage['sflow.mock.db']`, nên tải lại trang không mất mật khẩu đã đổi hay bước đã xác nhận.

---

## 12. Kiểm thử

```bash
npm run test:e2e
```

- Playwright tự bật máy chủ dev ở chế độ mock.
- **Trên máy phát triển** chạy bằng Microsoft Edge cài sẵn, không cần tải trình duyệt.
- **Trên CI** chạy thêm Chrome và Firefox, có quay video khi lỗi.

Bộ khói hiện có (`e2e/journeys/auth-session.spec.ts`), 8 ca:

1. Đăng nhập đúng → trang chủ tenant, menu đúng theo gói.
2. Đăng nhập sai báo lỗi tài khoản; trạng thái doanh nghiệp chỉ báo khi mật khẩu đúng.
3. Chặn tuyến khi thiếu quyền và khi mô-đun ngoài gói.
4. Đăng xuất dọn sạch phiên; nút Quay lại không vào lại được.
5. Đăng nhập tenant A rồi tenant B, bộ đệm không còn dữ liệu của A.
6. Lần đăng nhập đầu: đổi mật khẩu → xác nhận quyền riêng tư → trang chủ.
7. Mã doanh nghiệp không tồn tại → trang không tìm thấy.
8. Màn đăng nhập ở bề rộng 360 px không cuộn ngang, nút đủ lớn.

Đặt tệp kiểm thử theo dạng `<hành-trình>.spec.ts` trong `e2e/journeys/`; màn kiểm ở 360 px đặt trong `e2e/mobile/`.

---

## 13. Quy ước khi viết mã

**Đặt tên**

| Loại                               | Quy ước                                                           | Ví dụ                   |
| ---------------------------------- | ----------------------------------------------------------------- | ----------------------- |
| Thư mục feature                    | chữ thường, gạch ngang                                            | `form-template/`        |
| Thành phần, trang                  | PascalCase, xuất có tên                                           | `TicketListPage.tsx`    |
| Trang                              | hậu tố `Page`, một tệp một màn                                    | `TicketComposePage.tsx` |
| Popup có logic riêng               | hậu tố `Modal`, ghi mã `SCR-xx-Mn` ở đầu tệp                      | `ForwardStepModal.tsx`  |
| Tệp không phải thành phần          | camelCase                                                         | `selectAdapter.ts`      |
| Cổng / bộ điều hợp / hook truy vấn | `xxxApi.ts` · `xxxHttpApi.ts` · `xxxMockApi.ts` · `xxxQueries.ts` | `authApi.ts`            |
| Hook                               | tiền tố `use`                                                     | `usePermission.ts`      |
| Kho trạng thái                     | hậu tố `Store`, ở `lib/store/`                                    | `sessionStore.ts`       |
| Khoá dịch                          | `<không gian tên>:<màn>.<thành phần>`                             | `b_auth:login.submit`   |

**Quy tắc**

- **Thứ dùng ở từ 2 feature trở lên** chuyển xuống phần dùng chung. Không chép mã giữa các feature.
- **Đầu mỗi tệp trang** ghi mã màn, FR và điểm cuối API liên quan.
- **Điều kiện hiển thị theo mã quyền**, không theo tên vai trò: `usePermission('TICKET_APPROVE')`.
- **Dữ liệu máy chủ** để ở TanStack Query, không chép vào Zustand.
- **Thông báo** dùng `MessageText` hoặc `useNotify()`. Không gọi thẳng `message`, `notification`, `Modal` của antd.
- **Trạng thái tải, lỗi, rỗng** dùng `QueryStateView`.
- Không dùng `any`, không `console.*`, không chèn HTML thô.

---

## 14. Cách thêm một màn hình mới

Ví dụ: dựng thật màn **SCR-53 Danh sách đơn**.

1. **Danh mục:** kiểm `src/config/screens.ts`, nơi SCR-53 đã có đường dẫn, quyền và mục menu. Màn hoàn toàn mới thì thêm một mục ở đây.
2. **Kiểu dữ liệu:** `features/ticket/types/ticket.ts`.
3. **Cổng dịch vụ:** `features/ticket/api/ticketApi.ts` (giao diện + `selectAdapter`) và `ticketHttpApi.ts` cùng thư mục. Bộ mock `ticketMockApi.ts` đặt ở `src/testing/mocks/`, cạnh dữ liệu giả; cổng nạp nó bằng `import('@/testing/mocks/ticketMockApi')`.
4. **Hook:** `features/ticket/api/ticketQueries.ts`, dùng `useQuery` và `useAppMutation`.
5. **Trang:** thay nội dung giữ chỗ trong `features/ticket/pages/TicketListPage.tsx`. Dùng `PageContainer`, `PageHeader`, `QueryStateView`.
6. **Chữ:** thêm khoá vào `src/locales/vi/f_ticket.json` và `en/f_ticket.json`.
7. **Kiểm thử:** thêm hành trình vào `e2e/journeys/`.

Màn mới chưa có trong danh mục thì thêm một dòng vào `src/routes/pageRegistry.ts`; tuyến, guard và menu tự sinh theo danh mục.

---

## 15. Bảo mật

**Đã có trong mã**

| Biện pháp                                                                               | Ở đâu                                                  |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Mã đăng nhập chỉ một mô-đun đọc/ghi; gửi bằng header `Authorization`, không dùng cookie | `lib/store/token.ts` · `lib/api/requestInterceptor.ts` |
| Không gửi mã đăng nhập tới điểm cuối công khai                                          | `lib/api/paths.ts`                                     |
| Tập quyền lấy từ API, không đọc từ mã đăng nhập                                         | `lib/store/sessionActions.ts`                          |
| Kiểm `returnTo` trước khi điều hướng (chống chuyển hướng mở)                            | `utils/url.ts`                                         |
| Kiểm định dạng mã tenant trước khi đưa vào đường dẫn API                                | `hooks/useTenantCode.ts`                               |
| Dọn sạch bộ đệm khi đổi phiên; tải lại cứng khi đăng xuất                               | `lib/store/sessionActions.ts`                          |
| Cấm chèn HTML thô, `eval`, `console`                                                    | `eslint.config.js`                                     |
| Thông báo lỗi chỉ đi qua mã `MSG-*`, không lộ vết lỗi                                   | `lib/api/errorMapping.ts` · `components/feedback/`     |
| Mã mock không có trong bản dựng production                                              | `vite.config.ts`                                       |

**Phải cấu hình ở cửa vào (Traefik, middleware `headers`)**

Mã đăng nhập đọc được bằng JavaScript, nên các header sau là **bắt buộc**:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
                         font-src 'self'; img-src 'self' data:; connect-src 'self';
                         frame-ancestors 'none'; base-uri 'self'; form-action 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=31536000
```

- `style-src 'unsafe-inline'` là bắt buộc vì Ant Design 5 chèn thẻ `<style>` lúc chạy. Muốn bỏ thì truyền nonce qua `ConfigProvider csp`.
- `Referrer-Policy: no-referrer` vì mã đặt lại mật khẩu nằm trên địa chỉ.
- **Không cấu hình CORS:** Traefik phục vụ bản dựng ở `/` và chuyển tiếp `/api/**` tới các service, cùng origin. Khi dev, proxy của Vite làm việc này.

---

## 16. Xử lý sự cố

| Hiện tượng                                                                         | Cách xử lý                                                                                |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm install` báo `The "file" argument must be of type string` (Windows, Git Bash) | Chạy `export ComSpec='C:\Windows\System32\cmd.exe'` rồi chạy lại                          |
| Playwright báo thiếu `ffmpeg`                                                      | Máy phát triển đã tắt quay video; nếu bật thì chạy `npx playwright install ffmpeg`        |
| Playwright không mở được trình duyệt                                               | Cần Microsoft Edge cài sẵn, hoặc chạy `npx playwright install chromium` rồi đổi `channel` |
| Đăng nhập tài khoản thứ hai thì tab kia bị đăng xuất                               | Đúng thiết kế: một trình duyệt một phiên. Dùng cửa sổ ẩn danh cho tài khoản thứ hai       |
| Dữ liệu mock không như mong đợi                                                    | Gõ `__sflowDebug.resetDb()` trong bảng điều khiển, rồi tải lại trang                      |
| Cổng 5173 đang bận                                                                 | Tắt tiến trình đang chiếm cổng; cổng được cố định để khớp Playwright                      |
| Gói `antd` lớn hơn 900 kB khi dựng                                                 | Đã biết và chấp nhận: antd đã tách riêng khỏi mã ứng dụng                                 |
