# Chương 09 — Đa người thuê (multi-tenant) ở giao diện

> Ước thời gian học: 1 giờ · Mức cần nắm: **bắt buộc** — trọng tâm học thuật của đồ án là cơ chế đa người thuê

## ⚡ Đọc nhanh

- Ranh giới cô lập là **máy chủ và CSDL** (mỗi doanh nghiệp một CSDL). Giao diện chỉ có ba việc: hiện logo / màu đúng doanh nghiệp · gọi đúng nhóm điểm cuối trước đăng nhập · **không bao giờ giữ dữ liệu hai doanh nghiệp cùng lúc**.
- Mã doanh nghiệp trên địa chỉ `/t/:tenantCode` **chỉ để hiển thị**; sau đăng nhập máy chủ chỉ tin claim `tenant` trong JWT, đường dẫn API không còn mã doanh nghiệp.
- **Một hàm duy nhất** đọc mã từ địa chỉ (`useTenantCode`), kiểm định dạng trước khi dùng.
- Màu chủ đạo theo doanh nghiệp đi vào **một token** `colorPrimary` của Ant Design; trang Nhận diện kiểm **độ tương phản WCAG 4,5**.
- **Chín biện pháp** chống lẫn dữ liệu trong trình duyệt — nổi bật: dọn sạch bộ đệm trước khi ghi mã đăng nhập mới.
- Chọn màu chủ đạo có kiểm **tương phản ≥ 4,5**; mô-đun ngoài gói thì ẩn menu và chặn tuyến.

---

## 📘 Kiến thức nền

### Đa người thuê là gì

Một bản cài đặt phục vụ nhiều khách hàng (*tenant*). SFLOW chọn **mỗi doanh nghiệp một CSDL riêng** (database-per-tenant): Master DB giữ danh sách doanh nghiệp và thông số kết nối; mỗi doanh nghiệp một CSDL PostgreSQL riêng; không bảng nào trong CSDL doanh nghiệp có cột `tenant_id`.

> 💡 **Ví dụ đời thường:** toà nhà văn phòng cho thuê. Cùng một toà (mã nguồn), nhưng mỗi công ty một tầng có khoá riêng (CSDL riêng). Biển tên ở sảnh (đường dẫn `/t/minhlong`) chỉ để khách tìm đúng tầng — **thẻ từ** (JWT) mới quyết định bạn vào được tầng nào.

---

## 🔧 Trong SFLOW

### 1. Mã doanh nghiệp trên địa chỉ — chỉ để hiển thị

Khu doanh nghiệp nằm dưới `/t/:tenantCode/...`. **Chỉ một hàm** được đọc mã này:

```ts
// src/hooks/useTenantCode.ts
/** Mã doanh nghiệp hợp lệ: 3–30 ký tự chữ thường, số, gạch ngang; không bắt đầu bằng gạch ngang. */
const TENANT_CODE = /^[a-z0-9][a-z0-9-]{2,29}$/;
const TENANT_PATH = /^\/t\/([^/]+)(?:\/|$)/;

function readTenantCodeFromPath(pathname: string): string | null {
  const raw = TENANT_PATH.exec(pathname)?.[1];
  return raw && TENANT_CODE.test(raw) ? raw : null;     // sai định dạng → null, không đưa chuỗi lạ vào API
}

export function useTenantCode(): string | null {
  return readTenantCodeFromPath(useLocation().pathname);
}
```

| Điểm | Vì sao |
|---|---|
| Kiểm định dạng trước khi dùng | Chuỗi lạ (`../`, ký tự đặc biệt) không bao giờ ghép vào đường dẫn API; `null` thì chuyển "không tìm thấy" mà không gọi API nào |
| Một chỗ đọc | Muốn đổi sang tên miền con (`minhlong.sflow.io.vn`) chỉ sửa **đúng tệp này** (và tiền tố tuyến) |

> 💡 **Ví dụ:** `/t/minhlong/tickets` → `"minhlong"` ✔ · `/t/Minh%20Long/x` → `null` (chữ hoa, khoảng trắng) · `/t/-abc/x` → `null` (bắt đầu bằng gạch ngang) · `/t/ab/x` → `null` (ngắn hơn 3 ký tự).

📂 Xem code: [hooks/useTenantCode.ts](../../../sflow-frontend/src/hooks/useTenantCode.ts)

### 2. Trước và sau đăng nhập — mã doanh nghiệp đi đâu

```mermaid
flowchart LR
    subgraph PRE["Trước đăng nhập"]
        A1["/t/minhlong/login"] --> A2["useTenantCode() = 'minhlong'"]
        A2 --> A3["GET /api/t/minhlong/auth/… (nhận diện)<br/>POST /api/t/minhlong/auth/login"]
    end
    subgraph POST["Sau đăng nhập"]
        B1["JWT { sub, tenant:'minhlong', exp }"] --> B2["GET /api/t/tickets<br/>(KHÔNG có mã doanh nghiệp trên đường dẫn)"]
        B2 --> B3["Máy chủ đọc claim tenant<br/>→ mở CSDL của minhlong"]
    end
    A3 -->|"token"| B1
```

```ts
// src/lib/api/paths.ts (trích)
tenantAuth: (tenantCode, path) => `/api/t/${encodeURIComponent(tenantCode)}/auth${path}`,  // ngoại lệ duy nhất có mã trên đường dẫn
tenant: (path) => `/api/t${path}`,                                                         // sau đăng nhập: máy chủ lấy mã từ JWT
```

Hệ quả: ai sửa địa chỉ trình duyệt thành `/t/khac/...`, mọi lời gọi sau đăng nhập vẫn mang JWT của `minhlong`, máy chủ vẫn mở CSDL của `minhlong`. Phía giao diện, `RequireAuth` còn phát hiện phiên khác doanh nghiệp trên địa chỉ và đưa về trang đăng nhập (chương 08).

> 🔗 **Phía backend:** bộ lọc `TenantFilter` của `libs/common` (dùng chung 5 service Java) làm đúng quy tắc này: chỉ **bốn điểm cuối trước đăng nhập** `/api/t/{mã}/auth/*` lấy mã từ địa chỉ; mọi đường khác lấy từ claim `tenant` của JWT, đặt vào ngữ cảnh doanh nghiệp, chọn bể kết nối tới **cụm PostgreSQL riêng** của doanh nghiệp đó, và **xoá ngữ cảnh trong `finally`** cuối yêu cầu (quên xoá là rò sang yêu cầu kế tiếp — rủi ro số một của kiến trúc). 📂 [tenancy/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/tenancy>)

### 3. Nhận diện theo doanh nghiệp: logo, màu, tên, ngôn ngữ

Hai nguồn nhận diện trong kho phiên:

| Trường | Khi nào có | Từ đâu |
|---|---|---|
| `loginBranding` | Đang mở màn đăng nhập / quên / đặt lại mật khẩu của một doanh nghiệp | Tải nhận diện công khai theo mã trên địa chỉ; rời màn thì về `null` |
| `branding` | Sau đăng nhập | Lấy từ `me.tenant` |

Tách hai trường để **mở trang đăng nhập doanh nghiệp B lúc đang có phiên A không làm bẩn nhận diện của phiên A**. `App.tsx` chọn `loginBranding ?? branding`:

```tsx
// src/App.tsx
const primaryColor = useSessionStore((s) => (s.loginBranding ?? s.branding)?.primaryColor ?? null);
const theme = useMemo(() => buildTheme({ primaryColor, reducedMotion, isPhone }), [primaryColor, reducedMotion, isPhone]);
useLayoutEffect(() => applyAccentCssVariables(theme), [theme]);
<ConfigProvider theme={theme} locale={antdLocaleOf(language)}>
```

`buildTheme` đưa màu doanh nghiệp vào **một** token `colorPrimary` của antd (màu sai dạng `#RRGGBB` → về màu mặc định `#C8102E`). Mọi thành phần antd đổi theo — một lý do chọn Ant Design (ADR-06). CSS tự viết (vòng focus, lớp màu thẻ) đọc biến `--sflow-accent` ghi lên `<html>` từ chính token đó — **không có mã màu viết cứng thứ hai**.

> 💡 **Ví dụ:** Minh Long chọn màu `#0B5FA5` (xanh dương) ở trang Nhận diện → sau khi lưu, nút chính, mục menu đang chọn, vòng focus, đường viền đang chọn của cả khu doanh nghiệp Minh Long chuyển sang xanh dương. Đại Việt vẫn đỏ mặc định.

**Ngôn ngữ:** màn đăng nhập mà người dùng chưa từng chọn ngôn ngữ ở trình duyệt này → dùng ngôn ngữ mặc định của doanh nghiệp. Sau đăng nhập → ngôn ngữ đã lưu của người dùng.

📂 Xem code: [App.tsx](../../../sflow-frontend/src/App.tsx) · [lib/theme/](../../../sflow-frontend/src/lib/theme) · [features/auth/hooks/useLoginBranding.ts](../../../sflow-frontend/src/features/auth/hooks/useLoginBranding.ts)

> 🔗 **Phía backend:** logo, màu, tên hiển thị nằm ở bảng `tenant_settings` **trong CSDL của chính doanh nghiệp** (cấu hình do doanh nghiệp tự quản — quyết định CH-15), không ở Master DB. `org-service` trả qua `/api/orgs/branding` (sau đăng nhập) và điểm cuối nhận diện công khai trước đăng nhập. Từng có lỗi: org-service ngừng ~3 phút ngay sau tải logo (BE-106) — còn theo dõi.

### 4. Kiểm độ tương phản WCAG khi chọn màu

Chữ trên nút chính là chữ trắng; màu quá nhạt thì khó đọc. Trang Nhận diện tính **tỉ lệ tương phản với chữ trắng** theo công thức WCAG:

```ts
// src/utils/color/contrast.ts (rút gọn)
export const MIN_READABLE_CONTRAST = 4.5;                        // mức AA của WCAG cho chữ thường

function linearChannel(value: number): number {                  // công thức sRGB của WCAG
  const ratio = value / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
}
// độ sáng tương đối = 0,2126·Đỏ + 0,7152·Xanh lá + 0,0722·Xanh dương (mắt nhạy xanh lá nhất)
export function contrastWithWhite(hexColor: string): number | null {
  const luminance = relativeLuminance(hexColor);
  return luminance === null ? null : Math.round(((1 + 0.05) / (luminance + 0.05)) * 100) / 100;
}
```

> 💡 **Ví dụ số:**
> | Màu | Tỉ lệ với chữ trắng | Kết quả |
> |---|---|---|
> | `#C8102E` (đỏ mặc định) | ≈ 5,88 | Đạt |
> | `#0B5FA5` (xanh dương) | ≈ 6,57 | Đạt |
> | `#F5C518` (vàng) | ≈ 1,63 | Hiện cảnh báo *"Màu này khó đọc với chữ trắng (độ tương phản 1.63:1, nên từ 4.5:1 trở lên). Vẫn lưu được."* |

Dưới 4,5 **vẫn lưu được** (có thể là màu thương hiệu bắt buộc) nhưng giao diện nhắc ngay dưới ô màu.

📂 Xem code: [utils/color/contrast.ts](../../../sflow-frontend/src/utils/color/contrast.ts) · [BrandingPage.tsx](../../../sflow-frontend/src/features/organization/pages/BrandingPage.tsx)

### 5. Mô-đun theo gói dịch vụ

Máy chủ trả khối `modules` trong `me`, ví dụ `{"tickets": true, "report": true, "ai": false}`. Ba nơi dùng:

| Nơi | Cách |
|---|---|
| Menu | Mô-đun tắt thì mục biến mất |
| Tuyến | `RequireModule` → trang *"gói dịch vụ không bao gồm mô-đun…"* |
| Thành phần bất kỳ | `useModuleEnabled('ai')`; khu nền tảng luôn `true` |

7 màn khai mô-đun trợ lý, 1 màn mô-đun báo cáo. Mô-đun đơn từ có trong danh sách nhưng chưa dùng để chặn màn nào ở giao diện — máy chủ vẫn chặn bằng 403 nếu gói tắt.

> 💡 **Ví dụ** dữ liệu mẫu: `bcphong` dùng *Gói Tiêu chuẩn* (không có trợ lý) → không thấy nhóm menu *Tri thức và trợ lý ảo*; gõ thẳng `/t/bcphong/assistant` → trang "mô-đun ngoài gói".

📂 Xem code: [config/modules.ts](../../../sflow-frontend/src/config/modules.ts) · [hooks/useModuleEnabled.ts](../../../sflow-frontend/src/hooks/useModuleEnabled.ts)

### 6. Chín biện pháp chống lẫn dữ liệu giữa doanh nghiệp (phía trình duyệt)

| # | Biện pháp | Ở đâu |
|---|---|---|
| 1 | Sau đăng nhập không đặt mã doanh nghiệp lên đường dẫn API | `lib/api/paths.ts` |
| 2 | Không gửi JWT của A tới điểm cuối công khai của B | bộ chặn yêu cầu + `isPublicEndpoint` |
| 3 | Dọn sạch bộ đệm, kho phiên, kho giao diện **trước** khi ghi mã mới | `sessionActions.ts` |
| 4 | Phiên thuộc doanh nghiệp khác với địa chỉ → về đăng nhập | `RequireAuth` |
| 5 | Thẻ khác đổi mã → tải lại thẻ này | `main.tsx` |
| 6 | Kết thúc phiên bằng tải lại trang (xoá bộ nhớ JS) | `navigation.ts` |
| 7 | Nhận diện màn đăng nhập tách khỏi nhận diện phiên | `loginBranding` / `branding` |
| 8 | Khoá bộ đệm không cần mã doanh nghiệp vì bộ đệm bị xoá khi đổi phiên | `queryKeys.ts` |
| 9 | Kiểm định dạng mã doanh nghiệp trước khi dùng | `useTenantCode.ts` |

### 7. Bộ mock mô phỏng cô lập thế nào

Bộ mock mô hình *"Master DB + một vùng dữ liệu mỗi doanh nghiệp"*. Mỗi lời gọi lấy vùng dữ liệu từ claim của mã đăng nhập giả — như `TenantFilter` của máy chủ thật. Không có điều kiện `WHERE tenant_id = …` — cô lập do chính ranh giới vùng, giống CSDL thật.

📂 Xem code: [testing/mocks/model.ts](../../../sflow-frontend/src/testing/mocks/model.ts) · [testing/mocks/tenantContext.ts](../../../sflow-frontend/src/testing/mocks/tenantContext.ts)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Đường dẫn `/t/:tenantCode` | Một tên miền, không cần chứng chỉ ký tự đại diện, chạy được trên `localhost` | Tên miền con — đẹp hơn; mã đã chuẩn bị đổi chỉ ở `useTenantCode.ts` |
| Mã doanh nghiệp từ JWT, không từ URL | Sửa URL không vượt được ranh giới | Tin URL — một dòng sửa địa chỉ là sang doanh nghiệp khác |
| Màu qua `colorPrimary` của antd | Mọi thành phần đổi màu cùng lúc | Tự viết biến CSS cho từng thành phần |
| Nhắc tương phản, không chặn | Màu thương hiệu có thể cố định; vẫn được cảnh báo | Chặn lưu màu < 4,5 |

---

## ❓ Hội đồng có thể hỏi

**1. Giao diện biết đang ở doanh nghiệp nào bằng cách nào?**
> Trước đăng nhập: đọc mã trên đường dẫn `/t/:tenantCode`, chỉ để hiện logo, màu và gọi nhóm điểm cuối `/api/t/{mã}/auth/*`. Sau đăng nhập: mã nằm trong claim `tenant` của JWT; máy chủ chỉ tin claim đó.

**2. Người dùng sửa URL sang doanh nghiệp khác có xem được dữ liệu không?**
> Không. Giao diện thấy phiên khác doanh nghiệp trên địa chỉ thì đưa về trang đăng nhập. Máy chủ lấy doanh nghiệp từ JWT, nên vẫn chỉ mở CSDL của doanh nghiệp trong mã đăng nhập.

**3. Đổi màu chủ đạo theo doanh nghiệp làm thế nào?**
> Màu từ phiên đi vào `buildTheme()` thành token `colorPrimary` của antd; mọi thành phần đổi theo. CSS tự viết đọc biến `--sflow-accent` ghi từ cùng token đó.

**4. Doanh nghiệp chọn màu vàng nhạt, chữ trắng không đọc được thì sao?**
> Trang Nhận diện tính tương phản với chữ trắng theo công thức WCAG; dưới 4,5 hiện cảnh báo kèm số đo. Vẫn cho lưu vì có thể là màu thương hiệu bắt buộc.

**5. Gói không có trợ lý thì giao diện làm gì?**
> `modules.ai = false` → ẩn cả nhóm trợ lý, chặn nếu gõ thẳng địa chỉ. Máy chủ vẫn trả 403 nếu gọi thẳng API.

**6. Vì sao giao diện phải lo "không giữ dữ liệu hai doanh nghiệp cùng lúc" nếu máy chủ đã cô lập?**
> Máy chủ chỉ trả dữ liệu đúng doanh nghiệp, nhưng **bộ đệm trình duyệt** có thể còn giữ dữ liệu của phiên trước. Đăng nhập A rồi B trên cùng máy mà không dọn → màn của B có thể thoáng hiện dữ liệu A từ bộ đệm. Vì vậy `startSession` xoá sạch bộ đệm trước khi ghi mã mới.

---

## 📂 Nguồn trong code

- Mã doanh nghiệp trên địa chỉ: [hooks/useTenantCode.ts](../../../sflow-frontend/src/hooks/useTenantCode.ts) · đường dẫn API: [lib/api/paths.ts](../../../sflow-frontend/src/lib/api/paths.ts)
- Nhận diện, màu: [lib/theme/](../../../sflow-frontend/src/lib/theme), [App.tsx](../../../sflow-frontend/src/App.tsx), [features/auth/hooks/useLoginBranding.ts](../../../sflow-frontend/src/features/auth/hooks/useLoginBranding.ts)
- Tương phản: [utils/color/contrast.ts](../../../sflow-frontend/src/utils/color/contrast.ts)
- Mô-đun: [config/modules.ts](../../../sflow-frontend/src/config/modules.ts), [routes/guards/RequireModule.tsx](../../../sflow-frontend/src/routes/guards/RequireModule.tsx)
- Mock cô lập: [testing/mocks/](../../../sflow-frontend/src/testing/mocks)
