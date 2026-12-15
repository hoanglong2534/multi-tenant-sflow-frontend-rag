# Chương 02 — Nền tảng: React 18, TypeScript strict, Vite

> Ước thời gian học: 2–3 giờ (nếu chưa từng viết React) · Mức cần nắm: **bắt buộc** — mọi chương sau đều dựa vào đây

## ⚡ Đọc nhanh

- Giao diện là **cây thành phần** (component); dữ liệu chảy xuống qua **props**, đổi qua **state** / **hook** — đổi state là React vẽ lại phần liên quan.
- **TypeScript strict + cấm `any`**; mã quyền, mã màn là **kiểu hợp** sinh từ danh sách → gõ sai chính tả bị bắt lúc dựng.
- **Vite**: lúc dev phục vụ từng mô-đun nên cập nhật tức thì; lúc dựng gói bằng Rollup; dự án tự viết **ba plugin** bảo vệ bản dựng (loại mock, loại trang dev, chặn lỗ hổng mở trình soạn thảo).
- Khởi động: `index.html` → `main.tsx` (5 việc theo thứ tự) → `App.tsx` (chỉ bọc các *provider*).
- Thứ lặp lại nằm ở `components/`, `hooks/` dùng chung → 64 trang cư xử thống nhất.

---

## 📘 Kiến thức nền

### 1. Component và props

Component là **một hàm trả về giao diện** (JSX — cú pháp giống HTML viết trong JavaScript). *Props* là tham số truyền vào. Giao diện = cây các component lồng nhau.

> 💡 **Ví dụ đời thường:** khuôn bánh. Khuôn (component) cố định, nhân bánh (props) thay đổi → mỗi lần đổ ra một chiếc bánh khác nhau.

Ví dụ trong SFLOW — `QueryStateView`, khối dùng chung hiện bốn trạng thái của một màn có dữ liệu:

```tsx
// src/components/feedback/QueryStateView.tsx (rút gọn)
interface QueryStateViewProps {
  isLoading: boolean;        // đang tải lần đầu → khung xương
  error?: unknown;           // có lỗi → câu lỗi + nút Thử lại
  isEmpty?: boolean;         // tải xong mà rỗng → trạng thái rỗng
  onRetry?: () => void;      // props có thể là một hàm
  children: ReactNode;       // nội dung thật, hiện khi đã có dữ liệu
}
```

Trang chỉ cần `<QueryStateView isLoading={q.isLoading} error={q.error} …>{bảng}</QueryStateView>` — không trang nào tự vẽ lại khung xương hay câu *"Không tải được dữ liệu"*.

📂 Xem code: [components/feedback/QueryStateView.tsx](../../../sflow-frontend/src/components/feedback/QueryStateView.tsx)

### 2. State và vẽ lại (re-render)

*State* là dữ liệu component **nhớ** giữa các lần vẽ, tạo bằng `useState`. Mỗi lần đặt state, React **gọi lại hàm component** và cập nhật phần DOM thay đổi.

```tsx
// src/features/common/pages/AuditLogPage.tsx (trích)
const [showIp, setShowIp] = useState(false);             // state: bật / tắt cột địa chỉ IP
const defaults = useMemo(() => defaultLogRange(), []);   // chỉ tính một lần khi mở màn
const params = useTableParams(FILTERS, { defaults });    // bộ lọc nằm trên ĐỊA CHỈ TRANG
```

Đáng chú ý: bộ lọc **không** để trong `useState` mà nằm trên địa chỉ trang.

> 💡 **Ví dụ:** lọc Nhật ký từ 01/11 tới 28/11, loại *Đổi quyền* → địa chỉ thành `…/audit-logs?from=2026-11-01&to=2026-11-28&action=PERMISSION_CHANGE`. Tải lại trang hay gửi link cho đồng nghiệp vẫn giữ đúng bộ lọc.

### 3. Hook

Hook là hàm bắt đầu bằng `use…`, chỉ gọi ở đầu component (không trong `if` / vòng lặp).

| Hook có sẵn | Làm gì |
|---|---|
| `useState` | Nhớ một giá trị, đổi thì vẽ lại |
| `useEffect` | Chạy việc phụ sau khi vẽ (hẹn giờ, nghe sự kiện) và **dọn dẹp** khi đổi |
| `useMemo` | Nhớ kết quả tính, chỉ tính lại khi đầu vào đổi |
| `useRef` | Giữ giá trị không gây vẽ lại |
| `useSyncExternalStore` | Đọc nguồn ngoài React (kích thước màn hình…) |

Hook tự viết = gom vài hook có sẵn thành một việc có tên. Ví dụ:

```ts
// src/hooks/useDebouncedValue.ts — chỉ đổi giá trị khi người dùng ngừng gõ
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  const serialized = JSON.stringify(value);                 // so theo nội dung, không theo tham chiếu
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(JSON.parse(serialized) as T), delayMs);
    return () => window.clearTimeout(timer);                // dọn hẹn giờ cũ khi giá trị đổi tiếp
  }, [serialized, delayMs]);
  return debounced;
}
```

> 💡 **Ví dụ:** gõ "nguyen van" vào ô chọn nhân viên → không gọi máy chủ ở mỗi phím; chỉ khi ngừng gõ 400 ms mới gửi **một** yêu cầu tìm (`UserPicker`).

Thư mục `src/hooks/` có 9 hook dùng chung (`useAppNavigate`, `useDebouncedValue`, `usePermission`, `useTenantCode`, `useViewport`, `useWarnBeforeUnload`…). Luật ESLint `react-hooks` bắt lỗi gọi hook sai chỗ và thiếu phụ thuộc của `useEffect`.

📂 Xem code: [hooks/](../../../sflow-frontend/src/hooks)

### 4. StrictMode

`main.tsx` bọc `<App />` trong `<StrictMode>`. Ở chế độ dev, React cố ý chạy hai lần một số việc (vẽ, `useEffect`) để lộ lỗi do việc phụ không dọn dẹp. Bản dựng thật không chạy hai lần.

### 5. TypeScript strict

TypeScript = JavaScript + **kiểu**. Trình biên dịch `tsc` kiểm kiểu trước khi chạy; lệnh dựng là `tsc -b && vite build` nên **lỗi kiểu không vào được bản dựng**.

| Cờ (`tsconfig.app.json`) | Bắt lỗi gì |
|---|---|
| `"strict": true` | Phải xử lý `null` / `undefined`, không ngầm `any`… |
| `noUnusedLocals`, `noUnusedParameters` | Biến, tham số khai mà không dùng |
| `noFallthroughCasesInSwitch` | Quên `break` / `return` trong `switch` |
| `paths: { "@/*": ["src/*"] }` | Viết `@/lib/api/http` thay vì `../../../lib/api/http` |

Cộng luật ESLint **cấm `any`**.

**Kiểu suy từ dữ liệu** — danh sách 37 quyền vừa là giá trị chạy, vừa sinh ra kiểu:

```ts
// src/config/permissions.ts
export const PERMISSIONS = ['ORG_VIEW', 'ORG_EDIT', /* … 37 mã */ 'BRANDING_EDIT'] as const;
export type PermissionCode = (typeof PERMISSIONS)[number];   // 'ORG_VIEW' | 'ORG_EDIT' | …
```

> 💡 **Ví dụ:** viết `usePermission('ORG_VEIW')` → `tsc` báo *"Argument of type '"ORG_VEIW"' is not assignable to parameter of type 'PermissionCode'"* ngay khi gõ. Cùng kỹ thuật cho mã màn, mã mô-đun.

📂 Xem code: [tsconfig.app.json](../../../sflow-frontend/tsconfig.app.json) · [config/permissions.ts](../../../sflow-frontend/src/config/permissions.ts)

### 6. Vite

Lúc dev Vite phục vụ mã nguồn trực tiếp cho trình duyệt (ES module), sửa tệp là trình duyệt cập nhật ngay (HMR); lúc dựng nó gói và nén mã bằng Rollup.

| Cấu hình | Tác dụng |
|---|---|
| `server.port: 5173`, `strictPort` | Cổng cố định — Playwright trỏ đúng cổng này |
| `server.proxy['/api']` | Chuyển `/api` tới máy chủ thật (chương 01) |
| `resolve.alias['@']` | `@` = thư mục `src/` |
| `define.__SFLOW_API_MODE__` | Đóng băng chế độ mock / http vào mã lúc dựng |
| `build.sourcemap: false` | Không phát hành bản đồ mã nguồn |
| `manualChunks` | Tách hai khối thư viện để trình duyệt giữ bộ đệm lâu (chương 14) |

**Ba plugin tự viết:**

```ts
// vite.config.ts — thay mọi import bộ mock bằng mô-đun rỗng khi dựng bản thật
function excludeMocks(): Plugin {
  const EMPTY = '\0sflow-mock-excluded';
  return {
    name: 'sflow-exclude-mocks',
    enforce: 'pre',                                    // chạy trước các plugin khác
    resolveId(source) {
      const path = toSlashes(source);                  // Windows dùng "\" — đổi về "/" trước khi so
      if (/MockApi$/.test(path) || path.includes('/testing/mocks')) return EMPTY;
      return null;
    },
    load(id) { return id === EMPTY ? 'export {};' : null; },
  };
}
```

| Plugin | Làm gì |
|---|---|
| `excludeMocks` | Chỉ gắn khi dựng bản thật — mọi import mock thành mô-đun rỗng |
| `excludeDevOnly` | Trang demo chuyển động, cổng thanh toán giả (`@/dev/*`) thành mô-đun rỗng |
| `blockOpenInEditor` | Máy chủ dev trả 403 cho `/__open-in-editor` (lỗ hổng chạy lệnh của gói `launch-editor` trên Windows ở Vite cũ) |

📂 Xem code: [vite.config.ts](../../../sflow-frontend/vite.config.ts)

---

## 🔧 Trong SFLOW — trình tự khởi động

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant H as index.html
    participant M as src/main.tsx
    participant S as sessionActions
    participant A as App.tsx
    B->>H: tải /
    H->>M: <script type="module" src="/src/main.tsx">
    M->>M: ① nạp i18n, CSS chuyển động, CSS bố cục
    M->>M: ② đặt biến CSS theme, đọc tuỳ chọn giảm chuyển động
    M->>M: ③ đăng ký bộ xử lý lỗi chung
    M->>M: ④ nghe thẻ khác đổi mã đăng nhập
    M->>S: ⑤ bootstrapSession() (không chờ)
    M->>A: createRoot(#root).render(<StrictMode><App/></StrictMode>)
    A->>A: QueryClientProvider → ConfigProvider(theme, locale) → AntApp
    S-->>A: phiên sẵn sàng → màn chờ rút đi, màn đầu hiện
```

```tsx
// src/App.tsx (rút gọn)
const theme = useMemo(() => buildTheme({ primaryColor, reducedMotion, isPhone }), [primaryColor, reducedMotion, isPhone]);
return (
  <QueryClientProvider client={queryClient}>                      {/* bộ đệm dữ liệu máy chủ (chương 05) */}
    <ConfigProvider theme={theme} locale={antdLocaleOf(language)}> {/* theme theo doanh nghiệp (chương 09, 13) */}
      <AntApp>
        <NotifierBridge />                                         {/* cầu nối hiện thông báo từ mã ngoài React */}
        <AppRouter />                                              {/* toàn bộ tuyến (chương 08) */}
        <BootSplash />                                             {/* màn chờ khởi động */}
      </AntApp>
    </ConfigProvider>
  </QueryClientProvider>
);
```

Điểm hay để nói: `main.tsx` và `App.tsx` **không import nghiệp vụ nào** — luật ESLint ép (chương 03). Hai tệp này chỉ ghép phần dùng chung và tuyến.

**Phông chữ tự lưu:** `index.html` khai phông Inter (`woff2` trong `public/fonts/`, giấy phép OFL), chia theo `unicode-range` — trang tiếng Việt chỉ tải phần ký tự cần. Không gọi Google Fonts → không phụ thuộc dịch vụ ngoài, và sẵn sàng cho chính sách CSP chỉ cho phép phông cùng tên miền (chương 15).

📂 Xem code: [index.html](../../../sflow-frontend/index.html) · [main.tsx](../../../sflow-frontend/src/main.tsx) · [App.tsx](../../../sflow-frontend/src/App.tsx)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Đã loại |
|---|---|---|
| React 18.3.1 | Phổ biến, hệ sinh thái lớn (antd, TanStack Query) | React 19 — antd 5 chính thức nhắm React 18; rủi ro tương thích được ghi và xử lý bằng ghim phiên bản (RR-10) |
| TypeScript strict, cấm `any` | Bắt lỗi khi dựng, trình soạn thảo gợi ý đúng | JavaScript thuần |
| Vite | Dev nhanh, cấu hình ngắn, plugin dễ viết | Create React App (đã ngừng phát triển), Webpack |
| SPA, không SSR | Không cần SEO | Next.js / Nuxt |

---

## ❓ Hội đồng có thể hỏi

**1. Re-render là gì? Làm sao tránh vẽ lại thừa?**
> Mỗi khi state hoặc props đổi, React gọi lại hàm component và cập nhật phần DOM khác đi. Dự án giảm vẽ thừa bằng cách đọc kho Zustand theo *selector* (chỉ lấy đúng trường cần) kèm `useShallow` khi lấy nhiều trường, và `useMemo` cho phép tính nặng như dựng theme.

**2. Sao dùng TypeScript strict? Có chậm làm không?**
> Có chậm hơn lúc viết, nhưng bắt được lỗi trước khi chạy: sai tên quyền, quên xử lý `null`, gọi sai kiểu API. Lệnh dựng chạy `tsc` trước nên lỗi kiểu không vào được bản dựng.

**3. Vite khác Webpack ở đâu?**
> Lúc dev Vite không gói cả ứng dụng mà phục vụ từng mô-đun, nên khởi động và cập nhật gần như tức thì; lúc dựng dùng Rollup. Dự án tận dụng hệ plugin của Vite để tự viết ba plugin bảo vệ bản dựng.

**4. Làm sao chắc mã giả lập không lọt vào bản thật?**
> Hai lớp: cấu hình Vite ném lỗi nếu dựng bản thật ở chế độ mock; plugin `excludeMocks` thay mọi import mock bằng mô-đun rỗng. Kiểm thêm bằng lệnh tìm chuỗi đặc trưng của mock (mật khẩu mock) trong `dist/` — phải rỗng.

**5. Ứng dụng khởi động thế nào?**
> `index.html` nạp `main.tsx`; tệp này nạp i18n, đặt biến CSS theme, đăng ký bộ xử lý lỗi chung, nghe thẻ khác đổi mã, gọi `bootstrapSession()` khôi phục phiên, rồi gắn `<App/>`. Trong lúc chờ phiên, màn chờ khởi động che màn.

**6. `useEffect` hay bị lỗi gì, dự án tránh thế nào?**
> Quên dọn dẹp (hẹn giờ, nghe sự kiện còn chạy sau khi rời màn) và thiếu phụ thuộc (đọc giá trị cũ). StrictMode chạy hai lần ở dev để lộ lỗi quên dọn; luật ESLint `react-hooks` báo thiếu phụ thuộc. Phần lấy dữ liệu thì không dùng `useEffect` mà dùng TanStack Query.

---

## 📂 Nguồn trong code

- Khởi động: [index.html](../../../sflow-frontend/index.html), [main.tsx](../../../sflow-frontend/src/main.tsx), [App.tsx](../../../sflow-frontend/src/App.tsx)
- Cấu hình dựng, plugin: [vite.config.ts](../../../sflow-frontend/vite.config.ts) · kiểu: [tsconfig.app.json](../../../sflow-frontend/tsconfig.app.json)
- Thành phần, hook dùng chung: [components/](../../../sflow-frontend/src/components), [hooks/](../../../sflow-frontend/src/hooks)
