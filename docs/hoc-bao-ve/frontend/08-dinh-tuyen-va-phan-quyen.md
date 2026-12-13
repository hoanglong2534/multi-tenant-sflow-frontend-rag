# Chương 08 — Định tuyến và phân quyền ở giao diện

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **bắt buộc** — luôn nhấn mạnh: *chặn ở giao diện chỉ để trải nghiệm, bảo mật thật nằm ở máy chủ*

## ⚡ Đọc nhanh

- **Ba cây tuyến** không nối nhau: trang công khai · `/admin` (quản trị nền tảng) · `/t/:tenantCode` (doanh nghiệp). Không có đường "đăng nhập thay" doanh nghiệp.
- **`config/screens.ts` là nguồn duy nhất** cho tuyến, menu, liên kết, quyền của mọi màn; dựng địa chỉ bằng `pathOf`, không viết chuỗi rải rác.
- Mỗi màn bọc **ba lớp chặn**: `RequireAuth` (có phiên, đúng doanh nghiệp) → `RequireModule` (gói có bật) → `RequirePermission` (đủ quyền).
- **Một hàm `checkAccess`** dùng chung cho chặn tuyến, lọc menu và nút — theo **mã quyền**, không theo tên vai trò.
- Gõ thẳng địa chỉ → giao diện chặn (trải nghiệm); gọi thẳng API → **máy chủ trả 403** (bảo mật thật).

---

## 📘 Kiến thức nền

### Định tuyến phía trình duyệt

Địa chỉ trên thanh trình duyệt đổi nhưng trang không tải lại; thư viện định tuyến đọc địa chỉ và quyết định vẽ thành phần nào. SFLOW dùng React Router 7 ở **chế độ khai báo**: tuyến viết bằng thẻ `<Routes><Route path=… element=…/></Routes>`.

**Vì sao bản 7:** mọi bản 6 bị cảnh báo hai lỗ hổng mức trung bình (chuyển hướng ra ngoài qua dấu `\` trong `<Link>`…), bản vá chỉ có từ 7.18.0. **Vì sao chế độ khai báo** (không dùng loader/action): dữ liệu đã do TanStack Query tải — loader sẽ trùng việc.

### Lớp chặn tuyến (guard)

Một thành phần bọc quanh tuyến: đủ điều kiện thì vẽ con, không thì chuyển sang chỗ khác.

> 💡 **Ví dụ đời thường:** bảo vệ ở cửa từng tầng — tầng 1 kiểm thẻ nhân viên, tầng 5 kiểm thêm có phải phòng kế toán không.

---

## 🔧 Trong SFLOW

### 1. Ba cây tuyến

```mermaid
flowchart TD
    BR["BrowserRouter · AppRouter"]
    BR --> R0["/ → khách: trang giới thiệu · có phiên: trang chủ"]
    BR --> PUB["Trang công khai<br/>đăng nhập, quên mật khẩu, thanh toán, trạng thái"]
    BR --> ADM["/admin → RequireAuth (khu nền tảng)"]
    BR --> TEN["/t/:tenantCode → RequireAuth (khu doanh nghiệp)"]
    BR --> NF["* → không tìm thấy"]
    ADM --> AL["AdminLayout → 15 màn nền tảng + 4 màn dùng chung"]
    TEN --> TFL["lần đăng nhập đầu: đổi mật khẩu · dữ liệu cá nhân"]
    TEN --> TL["TenantLayout → 38 màn doanh nghiệp + 4 màn dùng chung"]
```

- **Không có tuyến nào** dẫn từ khu nền tảng sang khu doanh nghiệp — hệ thống không có chức năng "đăng nhập thay".
- 4 màn dùng chung (đổi mật khẩu, hồ sơ, thông báo, trạng thái hệ thống) khai **một lần**, cả hai cây gắn.

📂 Xem code: [routes/](../../../sflow-frontend/src/routes)

### 2. Nguồn duy nhất — `config/screens.ts`

Mỗi mã màn khai một lần:

```ts
// src/config/screens.ts (trích)
'SCR-38': { routes: [ten('audit-logs')], access: { anyOf: ['AUDIT_VIEW'] }, menu: { tenant: { group: 'system', order: 2 } } },
'SCR-53': {
  routes: [ten('tickets')],
  access: { anyOf: ['TICKET_VIEW_OWN', 'TICKET_VIEW_DEPT', 'TICKET_VIEW_ALL'] },   // có MỘT trong các quyền là vào được
  menu: { tenant: { group: 'tickets', order: 2 } },
  mobile: true,                                                                   // dùng được trên điện thoại
},
'SCR-61': { routes: [ten('knowledge')], access: { anyOf: ['KNOWLEDGE_MANAGE'], module: 'ai' }, … },  // gói phải bật trợ lý
'SCR-66': { routes: [ten('billing')], access: { tenantAdmin: true }, … },                          // chỉ quản trị doanh nghiệp
```

| Trường | Ý nghĩa |
|---|---|
| `routes` | Một màn có thể nhiều tuyến (tạo mới / sửa; bản nền tảng / doanh nghiệp) |
| `access.anyOf` | Có ít nhất một quyền trong danh sách |
| `access.tenantAdmin` | Chỉ vai trò Quản trị doanh nghiệp (Hợp đồng và hoá đơn) |
| `access.module` | Mô-đun gói phải bật: trợ lý (7 màn), báo cáo (1 màn) |
| `menu` | Nhóm + thứ tự trong menu; không có = chỉ tới được từ màn khác |
| `mobile` | Dùng được từ 360 px |

**Dựng địa chỉ bằng `pathOf`:**

```ts
pathOf('SCR-03')                               // → '/forgot-password'           (bản nền tảng)
pathOf('SCR-03', { tenantCode: 'minhlong' })   // → '/t/minhlong/forgot-password' (đủ tham số → chọn tuyến nhiều tham số nhất)
```

- Thiếu tham số → ném lỗi có tên mã màn; mọi giá trị điền vào đều `encodeURIComponent`.
- Trong khu doanh nghiệp, `useTenantScreenPath()` tự điền mã doanh nghiệp: `screenPath('SCR-35')` → `/t/minhlong/users`.
- Chiều ngược lại `screenOfPathname` tìm mã màn từ địa chỉ — để hiệu ứng chuyển màn tải trước mã của màn đích.

> 💡 **Ví dụ vì sao một nguồn:** đổi đường dẫn *Nhật ký hoạt động* từ `audit-logs` sang `activity` → sửa **một dòng**; menu, liên kết ở bảng điều khiển, liên kết từ thông báo, bộ chặn tuyến đều tự theo.

📂 Xem code: [config/screens.ts](../../../sflow-frontend/src/config/screens.ts)

### 3. Sổ trang và tải lười

```ts
// src/routes/pageRegistry.ts (trích)
export const PAGES: Record<Exclude<ScreenCode, 'SCR-08'>, LazyPage> = {
  'SCR-38': lazyPage(() => import('@/features/common/pages/AuditLogPage'), 'AuditLogPage'),
  'SCR-59': lazyPage(() => import('@/features/report/pages/TicketReportPage'), 'TicketReportPage', NS.report),
  ...
};
```

Kiểu `Record<…, LazyPage>` buộc **mọi** mã màn (trừ khung trang) phải có trang — thêm mã vào `screens.ts` mà quên đăng ký trang thì trình biên dịch báo lỗi. `lazyPage` bọc `React.lazy`, thêm `preload()` và tự tải lại khi tệp mã cũ mất sau triển khai (chương 14).

📂 Xem code: [routes/pageRegistry.ts](../../../sflow-frontend/src/routes/pageRegistry.ts) · [routes/lazyPage.ts](../../../sflow-frontend/src/routes/lazyPage.ts)

### 4. Lớp bọc của mỗi màn

```mermaid
flowchart LR
    RA["RequireAuth"] --> LAY["Khung trang"]
    LAY --> RM["RequireModule<br/>gói bật mô-đun?"]
    RM --> RP["RequirePermission<br/>đủ quyền?"]
    RP --> EB["ErrorBoundary"]
    EB --> SU["Suspense<br/>khung xương khi tải mã"]
    SU --> PE["Trang"]
```

```tsx
// src/routes/screenRoutes.tsx — ScreenElement (rút gọn)
let content = <LazyScreen page={PAGES[code]} />;
if (tree === 'tenant' && access) {                      // hai lớp chặn chỉ áp ở khu doanh nghiệp
  if (access.anyOf || access.tenantAdmin) content = <RequirePermission access={access} screen={code}>{content}</RequirePermission>;
  if (access.module) content = <RequireModule module={access.module} screen={code}>{content}</RequireModule>;  // mô-đun bọc NGOÀI quyền
}
```

Quản trị viên nền tảng không dùng phân quyền theo vai trò nên khu `/admin` không bọc `RequirePermission`.

### 5. Ba lớp chặn

**`RequireAuth`** — lớp ngoài cùng, kiểm theo thứ tự:

| Kiểm | Không đạt → |
|---|---|
| Đang khôi phục phiên | Màn chờ toàn trang |
| Mã doanh nghiệp trên địa chỉ sai định dạng | Trang "không tìm thấy" — **không gọi API nào** |
| Có phiên? Đúng khu? **Phiên thuộc đúng doanh nghiệp trên địa chỉ?** | Về trang đăng nhập đúng nơi, kèm `returnTo` |
| Phải đổi mật khẩu | Trang đổi mật khẩu bắt buộc |
| Chưa xác nhận dữ liệu cá nhân | Trang xác nhận |

```tsx
// src/routes/guards/RequireAuth.tsx — điều kiện then chốt
const scopeOk =
  session.status === 'authenticated' &&
  (tree === 'admin' ? session.scope === 'PLATFORM' : session.scope === 'TENANT' && session.tenantCode === urlTenant);
```

> 💡 **Ví dụ:** đang đăng nhập Minh Long, gõ `/t/daiviet/tickets` → `session.tenantCode` (`minhlong`) ≠ `urlTenant` (`daiviet`) → về trang đăng nhập **của Đại Việt**. Phiên Minh Long không được dùng để xem Đại Việt.

**`RequireModule`** — gói tắt mô-đun → trang Trạng thái *mô-đun ngoài gói*.

**`RequirePermission`** — không đủ quyền → trang Trạng thái *không có quyền*, kèm danh sách quyền cần có để trang hiện tên quyền còn thiếu.

📂 Xem code: [routes/guards/](../../../sflow-frontend/src/routes/guards)

### 6. Một hàm kiểm dùng cho ba chỗ — `checkAccess`

```ts
// src/hooks/usePermission.ts
export function checkAccess(access: ScreenAccess | undefined, snapshot: AccessSnapshot): AccessDenial {
  if (!access) return null;
  if (access.module && snapshot.modules && !snapshot.modules[access.module]) return 'module';     // mô-đun trước
  if (access.tenantAdmin && !snapshot.isTenantAdmin) return 'forbidden';
  if (access.anyOf && !access.anyOf.some((code) => snapshot.permissions.includes(code))) return 'forbidden';
  return null;
}

export function usePermission(...codes: PermissionCode[]): boolean {
  const permissions = useSessionStore((s) => s.permissions);
  return codes.some((code) => permissions.includes(code));
}
```

| Chỗ dùng | Cách |
|---|---|
| Chặn tuyến | `RequirePermission` gọi `checkAccess` |
| Menu bên | Dựng mục từ khai báo `menu` của từng màn, chỉ giữ mục `checkAccess(...) === null` — mục không đủ điều kiện **không được vẽ** (không phải làm mờ) |
| Nút trong trang | `usePermission('TICKET_APPROVE')` → ẩn / hiện nút *Duyệt* |

Điều kiện luôn theo **mã quyền**, không theo tên vai trò — vì doanh nghiệp tự tạo vai trò, tên không cố định. Một ngoại lệ có chủ đích: mục *Hợp đồng và hoá đơn* kiểm `isTenantAdmin`.

> 💡 **Ví dụ menu:** nhân viên Ca sáng có quyền `TICKET_CREATE`, `TICKET_VIEW_OWN`, `KNOWLEDGE_QUERY` → menu chỉ có *Tạo đơn, Đơn của tôi, Thông báo, Trợ lý ảo, Lịch sử hỏi đáp*. Nhóm *Tổ chức*, *Cấu hình*, *Hệ thống* biến mất hẳn.

📂 Xem code: [hooks/usePermission.ts](../../../sflow-frontend/src/hooks/usePermission.ts) · [components/layout/menu/](../../../sflow-frontend/src/components/layout/menu)

### 7. Điều hướng đi một đường

ESLint cấm `useNavigate`, `Link`, `NavLink` ngoài 3 chỗ. Trang dùng `useAppNavigate()` hoặc `<TransitionLink>` — cả hai đi qua một hàm chung để có **hiệu ứng chuyển màn** (chương 13). Mã nằm ngoài React (bộ xử lý lỗi) điều hướng qua `navigateTo` của `lib/api/navigation.ts`.

### 8. "Gõ thẳng địa chỉ thì sao?" — câu trả lời ba tầng

```mermaid
sequenceDiagram
    actor U as Nhân viên không có quyền xem nhật ký
    participant FE as Giao diện
    participant BE as org-service
    U->>FE: gõ /t/minhlong/audit-logs
    FE->>FE: RequirePermission: thiếu AUDIT_VIEW
    FE-->>U: trang "Bạn không có quyền truy cập chức năng này"
    U->>BE: (tự gọi bằng curl / Postman) GET /api/audit-logs
    BE->>BE: kiểm JWT + tra quyền của người này
    BE-->>U: 403 — không có quyền
```

1. **Menu** không có mục đó.
2. **Gõ thẳng địa chỉ** → giao diện chuyển sang trang không có quyền. *Đây chỉ là trải nghiệm.*
3. **Gọi thẳng API** bỏ qua giao diện → **máy chủ trả 403**. Đây mới là bảo mật thật.

Bộ mock cũng kiểm quyền ở **mỗi lời gọi**, nên e2e kiểm được nhánh 403.

> 🔗 **Phía backend:** mọi service Java kiểm quyền ở **mỗi điểm cuối**. Tập quyền của người dùng tra từ CSDL doanh nghiệp qua bộ đệm Redis (`PermissionCacheService` ở `auth-service`, thời hạn ngắn, **xoá tường minh** khi đổi vai trò / quyền / chức danh), không đọc từ JWT. Mã doanh nghiệp lấy từ claim `tenant`, không từ địa chỉ trang. Từng có lỗi backend: 8 điểm cuối đọc **không kiểm quyền** — nhân viên đọc được hồ sơ mọi người (BE-77); đã sửa. Đây là ví dụ cho thấy vì sao không được trông vào giao diện. 📂 [PermissionCacheService.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/auth-service/src/main/java/com/doan/sflow/auth/service/PermissionCacheService.java>)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Một danh mục `screens.ts` | Tuyến, menu, liên kết, quyền không bao giờ lệch nhau | Khai tuyến trong router, quyền trong menu, đường dẫn rải rác |
| Kiểu `Record<…, LazyPage>` | Quên đăng ký trang là lỗi biên dịch | Đối tượng thường — quên là trang trắng lúc chạy |
| Ba lớp chặn tách riêng | Mỗi lớp một lý do, ra đúng biến thể trang Trạng thái | Một lớp gộp — khó biết vì sao bị chặn |
| Kiểm theo mã quyền | Doanh nghiệp tự tạo vai trò, tên không cố định | `if (role === 'Trưởng phòng')` |
| Chế độ khai báo | Đủ dùng, dữ liệu đã có TanStack Query | Loader / action — trùng việc |
| Ẩn mục menu, không làm mờ | Không thấy thứ không dùng được | Hiện mờ — gây hỏi "sao không bấm được" |

---

## ❓ Hội đồng có thể hỏi

**1. Phân quyền phía giao diện có an toàn không?**
> Chỉ để trải nghiệm: ẩn menu, ẩn nút, chặn tuyến cho đỡ khó chịu. An toàn thật là máy chủ — mọi điểm cuối kiểm quyền và tra tập quyền ở mỗi yêu cầu. Người tự gọi API vẫn nhận 403.

**2. Thêm một màn mới thì sửa những đâu?**
> Một dòng trong `config/screens.ts` (tuyến, quyền, mô-đun, menu), một dòng trong `routes/pageRegistry.ts`, thêm mã vào danh sách màn của cây, và tên màn hai ngôn ngữ ở tệp dịch. Kiểu `Record` báo lỗi nếu quên đăng ký trang.

**3. Menu ẩn theo cái gì?**
> Theo tập quyền **giao** với mô-đun gói đang bật. Gói không bật trợ lý thì cả nhóm Tri thức và trợ lý ảo biến mất.

**4. Đang đăng nhập doanh nghiệp A, gõ `/t/b/...` thì sao?**
> `RequireAuth` so mã doanh nghiệp của phiên với mã trên địa chỉ; khác thì đưa về trang đăng nhập của B. Phía máy chủ, mã doanh nghiệp lấy từ JWT nên kể cả có gọi được vẫn chỉ ra dữ liệu A.

**5. Vì sao mô-đun được kiểm trước quyền?**
> Để người dùng nhận đúng lý do: gói không có mô-đun thì có quyền cũng không dùng được, nên báo "mô-đun ngoài gói" hữu ích hơn "không có quyền".

**6. Quyền vừa được cấp thêm, bao lâu thì menu hiện mục mới?**
> Ngay khi giao diện nạp lại `me`: mở lại trang, hoặc lần đầu gặp 403 (giao diện tự nạp lại). Phía máy chủ, bộ đệm quyền được xoá tường minh khi đổi quyền nên máy chủ cho phép ngay.

---

## 📂 Nguồn trong code

- Cây tuyến, lớp bọc màn, sổ trang: [routes/](../../../sflow-frontend/src/routes)
- Ba lớp chặn: [routes/guards/](../../../sflow-frontend/src/routes/guards)
- Danh mục màn, `pathOf`: [config/screens.ts](../../../sflow-frontend/src/config/screens.ts)
- Kiểm quyền: [hooks/usePermission.ts](../../../sflow-frontend/src/hooks/usePermission.ts) · menu: [components/layout/menu/](../../../sflow-frontend/src/components/layout/menu)
