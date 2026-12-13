# Chương 11 — Máy chủ giả trong trình duyệt (chế độ mock)

> Ước thời gian học: 1 giờ · Mức cần nắm: **cao** — hội đồng dễ hỏi "dữ liệu demo lấy ở đâu", "mock có lọt vào bản thật không"

## ⚡ Đọc nhanh

- Mock của SFLOW **không phải dữ liệu cứng** mà là **máy chủ giả mô phỏng luật nghiệp vụ**, chạy ngay trong trình duyệt, cắm ở **tầng cổng** (cùng `interface` với bộ HTTP).
- **Mỗi doanh nghiệp một vùng dữ liệu riêng cả trong mock** — đúng ranh giới cô lập của kiến trúc thật.
- **Mỗi lời gọi**: kiểm mã đăng nhập → doanh nghiệp còn hoạt động → người dùng còn hoạt động → mô-đun, quyền → chạy luật nghiệp vụ → ném lỗi đúng dạng máy chủ thật.
- Dữ liệu lưu ở `localStorage` (+ IndexedDB cho tệp), có số phiên bản, đồng bộ giữa các thẻ.
- **Bốn lớp** bảo đảm mock không lọt vào bản dựng thật.

---

## 📘 Kiến thức nền

### Mock là gì

Một bản thay thế đóng vai thứ thật để phần còn lại chạy được khi thứ thật chưa có hoặc không muốn dùng. Ở SFLOW, mock đóng vai **toàn bộ backend**.

> 💡 **Ví dụ đời thường:** diễn tập phòng cháy. Không có lửa thật, nhưng chuông, lối thoát, người hướng dẫn đều làm đúng như thật để mọi người tập.

Ba tầng giả lập từ đơn giản tới mạnh: dữ liệu cứng trong thành phần → chặn ở tầng mạng (Mock Service Worker) → **cắm ở tầng cổng** (chương 04). SFLOW chọn tầng cổng.

---

## 🔧 Trong SFLOW

### 1. Cấu trúc

`src/testing/mocks/` có **39 bộ** `*MockApi.ts`, thư mục `engine/` (26 tệp luật nghiệp vụ), `seed/` (14 tệp dữ liệu mẫu) và các tệp nền.

```mermaid
flowchart TD
    G["Cổng xxxApi (selectAdapter)"] -->|"mock"| MA["xxxMockApi.ts (39 bộ)"]
    MA --> MS["mockServer.ts<br/>độ trễ · lỗi · giới hạn tần suất · kiểm mã"]
    MA --> TC["tenantContext.ts — tenantSession()<br/>(như TenantFilter của máy chủ)"]
    MA --> GD["guard.ts — kiểm mô-đun, quyền"]
    MA --> EN["engine/ — luật nghiệp vụ<br/>phân công, điều kiện, sinh bước, mã đơn, RAG giả…"]
    TC --> DB["db.ts"]
    EN --> DB
    DB --> LS[("localStorage 'sflow.mock.db'")]
    MA --> FS["fileStore.ts"] --> IDB[("IndexedDB — tệp đính kèm")]
    SEED["seed/*.ts"] --> DB
```

📂 Xem code: [testing/mocks/](../../../sflow-frontend/src/testing/mocks)

### 2. Mô hình dữ liệu đúng ranh giới cô lập

`getDb()` trả `{ version, master, tenantDbs }`:
- `master`: chỉ thứ nhà vận hành nền tảng sở hữu (danh sách doanh nghiệp, gói, hoá đơn…);
- `tenantDbs[mã]`: **mỗi doanh nghiệp một vùng dữ liệu riêng**.

Không bản ghi nào trong vùng doanh nghiệp mang mã doanh nghiệp — ranh giới chính là vùng dữ liệu, giống CSDL thật.

> 💡 **Ví dụ:** trong console gõ `__sflowDebug.db()` → thấy `tenantDbs.minhlong.users` và `tenantDbs.daiviet.users` là hai mảng riêng; không có trường `tenantCode` trong từng người dùng.

📂 Xem code: [testing/mocks/model.ts](../../../sflow-frontend/src/testing/mocks/model.ts)

### 3. Lưu trữ

```ts
// src/testing/mocks/db.ts (rút gọn)
const DB_VERSION = 19;                     // đổi hình dạng dữ liệu hoặc seed thì TĂNG — trình duyệt tự dựng lại
const STORAGE_KEY = 'sflow.mock.db';

export function getDb(): MockDb {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as MockDb | null;
    cache = parsed && parsed.version === DB_VERSION ? parsed : seed();   // sai phiên bản → dựng lại từ seed
  } catch {
    cache = seed();       // localStorage bị chặn hoặc dữ liệu hỏng — dữ liệu mẫu chỉ sống trong phiên trang này
  }
  return cache;
}
```

| Kho | Chứa | Vì sao |
|---|---|---|
| `localStorage['sflow.mock.db']` | Toàn bộ dữ liệu nghiệp vụ giả (JSON) | Tải lại trang không mất; **chung mọi thẻ** |
| IndexedDB | Nội dung tệp đính kèm | Tệp vài MB vượt sức chứa `localStorage` |
| `localStorage` riêng | Logo, ảnh đại diện | Dữ liệu chính không phình theo ảnh |
| `sessionStorage` | Mã đăng nhập **mỗi thẻ** | Mở nhiều thẻ, mỗi thẻ một tài khoản, cùng dữ liệu giả |

**Hai thẻ cùng ghi:** thẻ khác ghi thì thẻ này bỏ bộ nhớ đệm để lượt đọc kế tiếp lấy bản mới — như hai thẻ cùng gọi một máy chủ. Thiếu bước này, thẻ lưu sau sẽ ghi đè thay đổi của thẻ trước.

### 4. Hành vi máy chủ chung

| Hàm | Mô phỏng |
|---|---|
| `delay()` | Độ trễ mạng ±30 % quanh 400 ms (e2e đặt 30 ms) |
| `fail(...)` | Ném **`AppError` đúng hình dạng** máy chủ thật — lỗi từng ô, giây chờ, mã tham chiếu |
| `enforceRateLimit(...)` | Giới hạn tần suất: đăng nhập 10 / phút, quên mật khẩu 5 / 15 phút, thanh toán 5 / phút, tư vấn 3 / 10 phút → 429 |
| `requireClaims(...)` | Kiểm mã như máy chủ: thiếu / hết hạn → 401; dùng mã khu khác → 403 |

Mã đăng nhập giả có đúng dạng JWT `header.payload.signature` (chữ ký là chuỗi cố định), thân **chỉ mang danh tính** — giao diện xử lý y như mã thật.

### 5. Kiểm phiên và quyền ở mỗi lời gọi

```ts
// src/testing/mocks/tenantContext.ts — tenantSession (rút gọn)
const claims = requireClaims(endpoint, 'TENANT');          // ① mã hợp lệ
const tenant = masterTenantOf(claims.tenant ?? '');
const db = tenantDbOf(claims.tenant ?? '');                 // vùng dữ liệu của ĐÚNG doanh nghiệp trong mã
const user = db?.users.find((u) => String(u.id) === claims.sub);
if (!tenant || !db || !user) fail(endpoint, 401, 'MSG-16');
assertTenantActive(endpoint, tenant);                        // ② doanh nghiệp còn hoạt động
if (user.status !== 'ACTIVE') fail(endpoint, 403, 'MSG-12'); // ③ khoá tài khoản có hiệu lực ngay lượt gọi kế tiếp
return { tenant, db, user };
```

Rồi `guard.ts` kiểm mô-đun (403 *mô-đun ngoài gói*) và quyền (403 *không có quyền*) — **tập quyền tra từ vùng dữ liệu ở mỗi lời gọi**, không từ mã đăng nhập.

> 💡 **Ví dụ demo:** mở hai thẻ — thẻ A quản trị, thẻ B nhân viên. Ở thẻ A gỡ quyền *Xem nhật ký* của vai trò nhân viên → ở thẻ B bấm sang trang 2 của Nhật ký → bị chặn ngay, đúng như máy chủ thật.

📂 Xem code: [testing/mocks/tenantContext.ts](../../../sflow-frontend/src/testing/mocks/tenantContext.ts) · [testing/mocks/guard.ts](../../../sflow-frontend/src/testing/mocks/guard.ts)

### 6. Luật nghiệp vụ — `engine/`

Luật tách thành hàm thuần dùng chung giữa nhiều bộ mock (và giữa "xem trước" và "chạy thật"):

| Nhóm | Luật |
|---|---|
| Phân công | 4 giai đoạn, uỷ quyền (chương 10.2) |
| Điều kiện | Đánh giá điều kiện áp dụng bước |
| Đơn từ | Gửi, sinh bước, duyệt, chuyển tiếp, nhận việc, mã đơn, hạn mức đơn / tháng, phạm vi xem (chương 10.4) |
| Mẫu đơn, quy trình | Phiên bản, điều kiện xuất bản |
| RAG giả | Đánh chỉ mục qua giai đoạn, chia đoạn, tìm theo từ, lọc theo phạm vi, câu trả lời kèm `[n]` |

Một số luật **dùng chung với giao diện** vì đặt ở `src/lib/`: kiểm trường mẫu đơn, kiểm tệp tri thức → giao diện và máy chủ giả báo **cùng một lỗi** cho cùng một dữ liệu.

📂 Xem code: [testing/mocks/engine/](../../../sflow-frontend/src/testing/mocks/engine)

### 7. Dữ liệu mẫu

14 tệp theo mô-đun (doanh nghiệp, gói, hoá đơn, mẫu đơn, quy trình, đơn, thông báo, nhật ký, tri thức, phiên trò chuyện…). Đơn mẫu được dựng bằng **chính các hàm** của `engine/` — dữ liệu mẫu luôn hợp luật. Tài khoản mẫu và mật khẩu chung (chỉ đúng ở mock) ghi ở README của `sflow-frontend`.

📂 Xem code: [testing/mocks/seed/](../../../sflow-frontend/src/testing/mocks/seed) · [README.md](../../../sflow-frontend/README.md)

### 8. Đầu dò gỡ lỗi

Chỉ nạp ở chế độ mock. Gõ `__sflowDebug` trong console:

| Hàm | Dùng |
|---|---|
| `queryKeys()`, `cachedData()` | Playwright kiểm: đăng nhập doanh nghiệp B sau A thì bộ đệm **không còn** khoá nào của A |
| `session()` | Trạng thái phiên (không đưa mã thông báo ra) |
| `db()`, `resetDb()` | Xem / dựng lại dữ liệu giả từ đầu |
| `aiFault('DOWN' \| 'SLOW' \| 'DAILY_CAP' \| null)` | Giả lỗi trợ lý: không trả lời, trả lời chậm, **nền tảng hết lượt chung trong ngày** |

### 9. Bản thật loại mock bằng cách nào

```mermaid
flowchart LR
    A["npm run build"] --> B{"VITE_API_MODE = mock?"}
    B -->|"có"| X["dừng dựng — báo lỗi"]
    B -->|"không (http)"| C["plugin excludeMocks:<br/>mọi import mock → 'export {};'"]
    C --> D["selectAdapter trả thẳng bộ HTTP"]
    D --> F["dist/ không có dữ liệu mock, mật khẩu mock"]
```

Bốn lớp:
1. Vite ném lỗi nếu dựng bản thật ở chế độ mock.
2. Plugin `excludeMocks` thay mọi import mock bằng mô-đun rỗng.
3. `selectAdapter` ở chế độ http không bao giờ nạp bộ mock.
4. ESLint cấm trang, thành phần import mock.

Kiểm tay: tìm chuỗi đặc trưng của mock (mật khẩu mock, khoá `sflow.mock`) trong `dist/` — phải rỗng.

### 10. Vì sao làm mock

1. **Làm song song**: giao diện hoàn thành 64 trang trong khi backend còn đang dựng.
2. **Kiểm thử đầu–cuối không cần backend**: mọi nhánh lỗi (403, 409, 429, khoá giữa phiên) tạo được theo ý.
3. **Demo không phụ thuộc mạng và máy chủ** (cụm chạy trên laptop của thành viên backend).
4. **Đặc tả chạy được**: luật nghiệp vụ viết thành mã là cách kiểm tài liệu có tự mâu thuẫn không.

**Đánh đổi:** phải giữ mock khớp máy chủ thật. Khi nối thật, mọi chỗ máy chủ trả khác kiểu đã thống nhất được ghi thành danh sách lỗi gửi nhóm backend; giao diện giữ kiểu dữ liệu ở `features/*/types/` làm chuẩn.

> 🔗 **Phía backend:** bộ mock mô phỏng đúng các lớp của service Java: kiểm mã như `TenantFilter`, tra quyền như bộ đệm quyền, ném lỗi như `GlobalExceptionHandler`. Đã đối chiếu bộ HTTP của giao diện với controller của 5 service bằng script so đường dẫn và tên trường, và chạy giao diện trên `sflow.io.vn` qua 181 tuyến × 4 vai trò — các chỗ lệch được ghi ở `docs/qa-backend-issues.md`.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Mock ở tầng cổng | Gọi hàm thẳng, không phải dựng lại HTTP; cùng `interface` nên TypeScript ép khớp | Mock Service Worker chặn ở tầng mạng — phải giả khung HTTP cho từng điểm cuối |
| Mô phỏng luật, không chỉ dữ liệu | e2e kiểm được nhánh lỗi; demo thật hơn | Dữ liệu cứng |
| `localStorage` + IndexedDB | Tải lại không mất; tệp lớn vào IndexedDB | Chỉ trong bộ nhớ — tải lại mất hết |
| Số phiên bản dữ liệu | Đổi seed không làm hỏng dữ liệu cũ trong trình duyệt | Bắt người dùng tự xoá |
| Mỗi thẻ một phiên (chỉ mock) | Demo nhiều vai trò cùng lúc | Một phiên — phải dùng nhiều trình duyệt |

---

## ❓ Hội đồng có thể hỏi

**1. Dữ liệu em demo lấy ở đâu?**
> Từ máy chủ giả chạy trong trình duyệt, lưu ở `localStorage` và IndexedDB. Không phải dữ liệu cứng: mỗi lời gọi kiểm mã đăng nhập, kiểm quyền, kiểm luật nghiệp vụ và ném lỗi đúng dạng máy chủ thật. Giao diện cũng chạy được với API thật bằng `npm run dev:http`.

**2. Mock có cô lập dữ liệu giữa các doanh nghiệp không?**
> Có — mô hình là Master + một vùng dữ liệu mỗi doanh nghiệp, bản ghi trong vùng không mang mã doanh nghiệp. `tenantSession()` lấy vùng theo claim của mã đăng nhập, giống máy chủ.

**3. Làm sao chắc mock không vào bản thật?**
> Bốn lớp: Vite dừng dựng nếu bản thật chạy mock; plugin biến mọi import mock thành mô-đun rỗng; `selectAdapter` ở chế độ http không gọi bộ mock; ESLint cấm trang import mock. Kiểm thêm bằng tìm mật khẩu mock trong `dist/`.

**4. Mock khác máy chủ thật thì sao?**
> Đó là rủi ro. Khi chạy với bản thật, mọi chỗ máy chủ trả khác kiểu được ghi thành danh sách lỗi gửi nhóm backend; giao diện giữ kiểu dữ liệu làm chuẩn.

**5. Vì sao mỗi thẻ một phiên chỉ ở mock?**
> Để demo cùng lúc quản trị và nhân viên trên cùng dữ liệu giả. Với API thật, một trình duyệt một phiên, thẻ khác đổi mã thì thẻ này tự tải lại — an toàn hơn.

---

## 📂 Nguồn trong code

- Bộ mock, mô hình, lưu trữ, kiểm phiên: [testing/mocks/](../../../sflow-frontend/src/testing/mocks)
- Luật nghiệp vụ, dữ liệu mẫu: [testing/mocks/engine/](../../../sflow-frontend/src/testing/mocks/engine), [testing/mocks/seed/](../../../sflow-frontend/src/testing/mocks/seed)
- Chọn bộ điều hợp, loại mock khi dựng: [lib/api/selectAdapter.ts](../../../sflow-frontend/src/lib/api/selectAdapter.ts), [vite.config.ts](../../../sflow-frontend/vite.config.ts)
- Cấu hình e2e chạy mock: [playwright.config.ts](../../../sflow-frontend/playwright.config.ts)
