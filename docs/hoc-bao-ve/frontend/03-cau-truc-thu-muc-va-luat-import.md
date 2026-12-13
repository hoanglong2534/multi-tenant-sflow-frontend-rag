# Chương 03 — Cấu trúc thư mục theo nghiệp vụ và luật import

> Ước thời gian học: 1 giờ · Mức cần nắm: **bắt buộc** (hội đồng hay hỏi "em tổ chức mã thế nào")

## ⚡ Đọc nhanh

- Mã xếp **theo nghiệp vụ** (feature): 10 thư mục trong `src/features/`, mỗi cái tự có `api/`, `components/`, `pages/`, `types/`. Phần dùng chung tách ở `components/`, `hooks/`, `lib/`, `utils/`.
- **Hướng phụ thuộc một chiều**: dùng chung ← nghiệp vụ ← tuyến. **Cấm** nghiệp vụ import chéo nhau; **cấm** phần dùng chung biết nghiệp vụ.
- Luật do **máy ép** (ESLint `import/no-restricted-paths` + `import/no-cycle`), không dựa lời dặn; `npm run lint` chạy với **0 cảnh báo cho phép**.
- Hai nghiệp vụ cần chung một thứ → **chuyển xuống phần dùng chung** (biểu mẫu động, sơ đồ, danh bạ…).
- ESLint còn ép: **trang không biết mock hay thật**, cấm chèn HTML thô, mọi điều hướng qua một đường.

---

## 📘 Kiến thức nền

### Tổ chức theo nghiệp vụ (kiểu *bulletproof-react*)

Hai cách xếp mã phổ biến:
- **Theo loại tệp**: một `components/` chứa mọi thành phần, một `services/` chứa mọi lời gọi API… Dự án lớn lên thì mỗi thư mục có hàng trăm tệp không liên quan.
- **Theo nghiệp vụ**: mỗi nghiệp vụ một thư mục, bên trong lại chia `api/`, `components/`, `pages/`, `types/`. Sửa "đơn từ" thì chỉ mở `features/ticket/`.

> 💡 **Ví dụ đời thường:** siêu thị xếp hàng theo **gian** (đồ uống, rau củ), không xếp "mọi thứ màu đỏ ở một kệ". Đồ dùng chung (xe đẩy, quầy thu ngân) để ở khu chung.

Đổi lại phải có luật: nếu nghiệp vụ A tuỳ ý import B thì các nghiệp vụ dính chùm, mất lợi ích.

### ESLint

Công cụ đọc mã nguồn và báo vi phạm theo luật đã khai. Dự án chạy `eslint . --max-warnings 0` — **một cảnh báo cũng làm lệnh thất bại**.

---

## 🔧 Trong SFLOW

### 1. Cây thư mục `src/`

```text
src/
├─ main.tsx, App.tsx      Điểm vào và gốc giao diện — chỉ ghép phần dùng chung + tuyến
├─ routes/                Bộ định tuyến, lớp chặn, sổ đăng ký trang (chương 08)
├─ features/              10 nghiệp vụ
│   ├─ auth/              đăng nhập, mật khẩu, hồ sơ cá nhân
│   ├─ platform/          quản trị nền tảng, hoá đơn, trang giới thiệu (lớn nhất — 108 tệp)
│   ├─ organization/      cơ cấu tổ chức, nhân viên, vai trò, nhận diện
│   ├─ form-template/     mẫu đơn, trình dựng kéo thả
│   ├─ workflow/          quy trình duyệt
│   ├─ ticket/            đơn từ, uỷ quyền, hàng đợi chung
│   ├─ report/            bảng điều khiển, báo cáo
│   ├─ assistant/         trợ lý ảo, kho tri thức
│   ├─ common/            nhật ký hoạt động, trang Trạng thái hệ thống
│   └─ notification/      trung tâm thông báo
├─ components/            Thành phần dùng chung (bảng, bộ lọc, sơ đồ, biểu mẫu động, khung trang…)
├─ hooks/                 9 hook dùng chung
├─ lib/                   Hạ tầng: api/, query/, store/, i18n/, theme/, motion/, export/, directory/…
├─ utils/                 Hàm thuần nhỏ: định dạng ngày / số, màu, tệp, chuỗi
├─ types/                 Kiểu dùng chung
├─ config/                Danh mục màn, quyền, mô-đun, câu báo, biến môi trường
├─ locales/vi, locales/en 10 tệp dịch mỗi ngôn ngữ
├─ testing/mocks/         Máy chủ giả (chương 11) — bị loại khỏi bản dựng thật
└─ dev/                   Trang chỉ có khi dev: demo chuyển động, cổng thanh toán giả
```

> 💡 **Ví dụ** một nghiệp vụ tiêu biểu — `features/ticket/`:
> ```text
> features/ticket/
> ├─ api/        ticketApi.ts (cổng) · ticketHttpApi.ts (bộ HTTP) · ticketQueries.ts (hook)
> ├─ components/ TicketTimeline, TicketActionPanel, StepDecisionModals, PathPreviewBox…
> ├─ pages/      TicketListPage, TicketComposePage, TicketDetailPage, SharedQueuePage, DelegationPage…
> ├─ types/      ticket.ts, request.ts   (kiểu dữ liệu — backend phải trả đúng các kiểu này)
> └─ utils/      conflict.ts, ticketForm.ts, ticketTime.ts
> ```
> Bộ mock **không** nằm trong nghiệp vụ mà ở `src/testing/mocks/ticketMockApi.ts` — để plugin Vite loại cả thư mục bằng một quy tắc.

📂 Xem code: [src/](../../../sflow-frontend/src) · [features/ticket/](../../../sflow-frontend/src/features/ticket)

### 2. Hướng phụ thuộc một chiều

```mermaid
flowchart BT
    SH["Phần dùng chung<br/>components · hooks · lib · utils · types · config · locales"]
    F1["features/ticket"]
    F2["features/workflow"]
    R["routes/"]
    M["main.tsx · App.tsx"]
    F1 --> SH
    F2 --> SH
    R -->|"chỉ import pages/"| F1
    R -->|"chỉ import pages/"| F2
    R --> SH
    M --> R
    M --> SH
    F1 -. "❌ cấm" .-> F2
    SH -. "❌ cấm" .-> F1
```

Mũi tên = "được import".

### 3. Luật được ép thế nào — `eslint.config.js`

Luật `import/no-restricted-paths` nhận một mảng **vùng**: tệp ở `target` không được import từ `from`, trừ `except`.

```js
// sflow-frontend/eslint.config.js (trích)
const dependencyZones = [
  // Phần dùng chung không biết nghiệp vụ
  ...SHARED.filter((t) => t !== './src/testing').map((target) => ({ target, from: './src/features' })),
  // Bộ mock chỉ được đọc api/ và types/ của nghiệp vụ
  { target: './src/testing', from: './src/features',
    except: FEATURES.flatMap((f) => [`./${f}/api`, `./${f}/types`]) },
  // Cấm import chéo giữa nghiệp vụ
  ...FEATURES.map((feature) => ({ target: `./src/features/${feature}`, from: './src/features', except: [`./${feature}`] })),
  // Tuyến chỉ được import trang của nghiệp vụ
  { target: './src/routes', from: './src/features', except: FEATURES.map((f) => `./${f}/pages`) },
  // main.tsx, App.tsx không biết nghiệp vụ
  { target: ['./src/main.tsx', './src/App.tsx'], from: './src/features' },
];
```

Thêm `import/no-cycle: 'error'` — **cấm vòng phụ thuộc** (A import B, B import lại A).

> 💡 **Ví dụ ESLint bắt lỗi:** trong `features/ticket/pages/TicketDetailPage.tsx` viết `import { StepList } from '@/features/workflow/components/StepList'` → `npm run lint` báo *"Unexpected path "@/features/workflow/…" imported in restricted zone"*, lệnh đỏ.

📂 Xem code: [eslint.config.js](../../../sflow-frontend/eslint.config.js)

### 4. Hai nghiệp vụ cần chung một thứ thì sao?

Chuyển nó xuống phần dùng chung. Ví dụ có thật trong mã:

| Thứ dùng chung | Ai dùng | Đặt ở |
|---|---|---|
| Biểu mẫu động dựng từ cấu hình | mẫu đơn (xem trước), đơn từ (soạn đơn) | `components/form-renderer/` |
| Sơ đồ cây, sơ đồ dòng chảy | tổ chức (sơ đồ tổ chức), quy trình (sơ đồ quy trình) | `components/diagram/` |
| Danh bạ đơn vị, nhân viên, quy trình | nhiều nghiệp vụ cần chọn người, đơn vị | `lib/directory/` |
| Thông báo | chuông trên thanh trên + trang Trung tâm thông báo | `lib/notification/` |
| Nguồn trích dẫn, quy tắc tệp tri thức | trợ lý, kho tri thức, mock | `lib/knowledge/` |

📂 Xem code: [components/form-renderer/](../../../sflow-frontend/src/components/form-renderer) · [components/diagram/](../../../sflow-frontend/src/components/diagram) · [lib/directory/](../../../sflow-frontend/src/lib/directory)

### 5. Các nhóm luật ESLint khác

| Nhóm | Luật | Vì sao |
|---|---|---|
| **Bảo mật** | Cấm `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function` | Không chèn HTML thô → chặn XSS (chương 15) |
| | Cấm `console` | Không lộ chi tiết kỹ thuật ra console |
| **Chống đường tắt** | Chỉ `src/lib/api/**` được import `axios` | Mọi lời gọi qua một chỗ có bộ chặn |
| | Trang và thành phần không được import mock, bộ HTTP, biến môi trường | **Trang không biết mình chạy mock hay thật** |
| **Điều hướng** | Cấm `useNavigate`, `Link`, `NavLink` ngoài 3 chỗ | Mọi chuyển màn qua một hàm để có hiệu ứng chuyển màn đồng nhất |
| **Chuyển động** | Chỉ `components/motion/**` được import thư viện Motion, dùng `m.div` chứ không `motion.div` | Thư viện Motion không lọt vào gói tải đầu (chương 13, 14) |
| **Ngôn ngữ** | Cấm gọi thẳng `i18next.changeLanguage` | Phải qua một hàm để nạp bản dịch trước (chương 12) |
| **TypeScript** | Cấm `any`, tách `import type`, cấm biến không dùng | Kiểu chặt |

Câu chữ trong cấu hình cũng là tài liệu — người vi phạm đọc được ngay cách sửa:

```js
const PAGE_PATTERNS = [
  { group: ['@/testing/*', '@/testing/**'], message: 'Trang không import dữ liệu mock.' },
  { group: ['**/*HttpApi', '**/*MockApi'], message: 'Trang gọi qua hook của xxxQueries.ts, không gọi bộ điều hợp.' },
];
```

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Theo nghiệp vụ | Sửa một nghiệp vụ chỉ mở một thư mục; hai người làm hai nghiệp vụ ít đụng nhau | Theo loại tệp — dễ với dự án nhỏ, rối khi 64 trang |
| Luật do ESLint ép | Lời dặn thì quên; máy thì không | Chỉ ghi trong tài liệu, soát bằng mắt |
| Mock tách khỏi nghiệp vụ | Loại khỏi bản dựng bằng một quy tắc đường dẫn | Mock cạnh `xxxHttpApi.ts` — phải liệt kê từng tệp để loại |
| Cấm import chéo | Nghiệp vụ độc lập, tránh vòng phụ thuộc | Import tự do — nhanh lúc đầu, rối về sau |

---

## ❓ Hội đồng có thể hỏi

**1. Em tổ chức mã nguồn giao diện thế nào?**
> Theo nghiệp vụ: mười thư mục ở `src/features/`, mỗi cái tự có `api/`, `components/`, `pages/`, `types/`. Phần dùng chung tách ở `components/`, `hooks/`, `lib/`, `utils/`. Hướng phụ thuộc một chiều, ép bằng ESLint.

**2. Lỡ một nghiệp vụ cần thành phần của nghiệp vụ khác?**
> ESLint báo lỗi ngay. Cách đúng là chuyển thành phần đó xuống phần dùng chung — ví dụ biểu mẫu động dùng cho cả xem trước mẫu đơn và soạn đơn nằm ở `components/form-renderer/`.

**3. Làm sao bảo đảm trang không gọi thẳng API?**
> Luật ESLint cho tệp trang và thành phần cấm import `axios`, bộ HTTP, mock và biến môi trường. Trang chỉ gọi hook; nhờ vậy trang không biết đang chạy dữ liệu giả hay API thật.

**4. ESLint còn chặn gì về bảo mật?**
> Cấm `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval` và các dạng tương tự, cấm `console`. Chữ có định dạng phải dùng `<Trans components>` của react-i18next.

**5. Có kiểm tra vòng phụ thuộc không?**
> Có — `import/no-cycle`. Ví dụ đã tránh vòng: cấu hình TanStack Query không import bộ xử lý lỗi mà nhận nó qua một hàm đăng ký, gọi ở `main.tsx`.

**6. Cấu trúc này giống backend không?**
> Cùng tinh thần: backend chia theo service / mô-đun nghiệp vụ (org, form, workflow, ticket), phần dùng chung ở `libs/common`. Giao diện chia theo nghiệp vụ tương ứng, phần dùng chung ở `components/`, `lib/` — nên nhìn tên thư mục là đoán được nghiệp vụ nào gọi service nào.

---

## 📂 Nguồn trong code

- Luật: [eslint.config.js](../../../sflow-frontend/eslint.config.js) · script `lint`: [package.json](../../../sflow-frontend/package.json)
- Ví dụ thứ dùng chung: [components/form-renderer/](../../../sflow-frontend/src/components/form-renderer), [components/diagram/](../../../sflow-frontend/src/components/diagram), [lib/directory/](../../../sflow-frontend/src/lib/directory), [lib/notification/](../../../sflow-frontend/src/lib/notification), [lib/knowledge/](../../../sflow-frontend/src/lib/knowledge)
