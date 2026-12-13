# Chương 07 — Đăng nhập và phiên làm việc

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **bắt buộc** (bảo mật và đa doanh nghiệp xoay quanh chương này)

## ⚡ Đọc nhanh

- **JWT chỉ mang danh tính** (`sub`, `tenant`, `exp`) — **không** mang quyền. Quyền lấy từ API `me` mỗi lần mở trang → gỡ quyền có hiệu lực ngay.
- **Một chỗ giữ mã** (`token.ts`) và **một chỗ bắt đầu / kết thúc phiên** (`sessionActions.ts`).
- Đăng nhập mới thì **dọn sạch trước khi ghi mã** — đăng nhập doanh nghiệp B sau A không còn gì của A.
- Kết thúc phiên = **chuyển trang cứng**, nhớ màn đang dở bằng `returnTo` đã kiểm an toàn (chặn link lừa đảo).
- Hết phiên giữa lúc soạn / hiệu chỉnh đơn: nội dung được **cất vào `sessionStorage`** gắn với đúng người — đăng nhập lại thì điền lại.
- Nhiều thẻ: chế độ thật **một trình duyệt một phiên**; thẻ khác đổi mã thì thẻ này tự tải lại.

---

## 📘 Kiến thức nền

### JWT (JSON Web Token)

Chuỗi ba phần `phần-đầu.phần-thân.chữ-ký`, mỗi phần mã hoá base64url. Phần thân chứa *claim*. Máy chủ ký bằng khoá bí mật; ai sửa phần thân thì chữ ký sai. **Ai cũng đọc được phần thân** — nó không được mã hoá, chỉ được ký.

> 💡 **Ví dụ đời thường:** thẻ ra vào toà nhà có in tên và hạn dùng, kèm dấu nổi của bảo vệ. Ai cầm thẻ cũng đọc được tên, nhưng chỉ bảo vệ xác nhận được dấu thật hay giả.

> 💡 **Ví dụ phần thân JWT** của một nhân viên Minh Long (giải base64url ra):
> ```json
> {"sub": "10", "tenant": "minhlong", "iat": 1764380000, "exp": 1764408800}
> ```
> `exp − iat = 28.800` giây = **8 giờ**. Không có danh sách quyền, không có tên, không có vai trò.

**Vì sao không nhúng quyền vào JWT** (quyết định CH-13): nếu quyền nằm trong mã, người bị gỡ quyền vẫn thao tác được tới khi mã hết hạn — **cửa sổ 8 giờ**. Máy chủ tra quyền ở **mỗi yêu cầu** (qua bộ đệm Redis, xoá khi đổi quyền). Không có mã làm mới (refresh token).

### `localStorage`, `sessionStorage`, sự kiện `storage`

- `localStorage`: lưu theo tên miền, **chung mọi thẻ**, còn sau khi tắt trình duyệt.
- `sessionStorage`: lưu **riêng từng thẻ**, mất khi đóng thẻ.
- Sự kiện `storage`: thẻ A ghi `localStorage` → các thẻ khác cùng tên miền nhận được thông báo.

---

## 🔧 Trong SFLOW

### 1. Chỗ duy nhất giữ mã đăng nhập — `token.ts`

| Hàm | Việc |
|---|---|
| `readToken()` / `writeToken()` / `clearToken()` | Đọc / ghi / xoá mã. Chế độ thật: `localStorage['sflow.token']`. **Mock**: mỗi thẻ giữ bản riêng ở `sessionStorage` (để thử nhiều tài khoản cùng lúc) |
| `readTokenClaims(token)` | Giải phần thân, chỉ lấy `sub`, `tenant`, `exp` — **không kiểm chữ ký** |
| `isExpired(claims)` | So `exp` với giờ máy |
| `onTokenChangedElsewhere(handler)` | Nghe sự kiện `storage`: thẻ khác đổi / xoá mã → gọi `handler` |

**Vì sao giải mã mà không kiểm chữ ký?** Giao diện chỉ dùng claim để: (1) biết khu nền tảng hay khu doanh nghiệp mà điều hướng đúng cây; (2) biết `exp` để đưa người dùng về trang đăng nhập **sớm**. Đó là trải nghiệm, **không phải thẩm quyền** — máy chủ kiểm chữ ký và hạn ở mọi yêu cầu.

```ts
// src/lib/store/token.ts — readTokenClaims (rút gọn)
const parts = token.split('.');
if (parts.length !== 3) return null;
const payload = JSON.parse(decodeBase64Url(parts[1] ?? ''));    // TextDecoder: giải đúng chữ có dấu
const { sub, tenant, exp } = payload as Record<string, unknown>; // bỏ qua mọi claim khác
return { sub: String(sub), tenant: typeof tenant === 'string' ? tenant : null, exp };
```

📂 Xem code: [lib/store/token.ts](../../../sflow-frontend/src/lib/store/token.ts)

### 2. Chỗ duy nhất bắt đầu / kết thúc phiên — `sessionActions.ts`

| Hàm | Gọi khi | Làm gì |
|---|---|---|
| `startSession(token)` | Đăng nhập thành công | **Dọn sạch trước** → ghi mã → nạp `me` → hẹn giờ hết hạn |
| `bootstrapSession()` | Mở trang / tải lại | Còn mã hợp lệ → nạp `me`; hết hạn → về khách |
| `refreshSession()` | Sau đổi mật khẩu, xác nhận dữ liệu cá nhân, gặp 403 bất ngờ | Nạp lại `me` |
| `logout()` | Bấm Đăng xuất | Báo máy chủ (lỗi cũng bỏ qua) → dọn → chuyển trang cứng |
| `expireSession(reason)` | 401, đồng hồ chạm `exp`, bị khoá | Nhớ màn đang dở → **cất nội dung đơn đang điền** → dọn → chuyển trang cứng kèm lý do |

```ts
// src/lib/store/sessionActions.ts
function clearClientState(): void {
  clearExpiryTimer();
  void queryClient.cancelQueries();        // huỷ lời gọi đang chạy
  queryClient.clear();                     // xoá TOÀN BỘ bộ đệm dữ liệu máy chủ
  useSessionStore.getState().reset();      // xoá kho phiên
  useUiStore.getState().reset();           // xoá kho giao diện
}

export async function startSession(token: string): Promise<void> {
  clearClientState();                      // dọn TRƯỚC khi ghi mã mới
  writeToken(token);
  const claims = readTokenClaims(token);
  if (claims?.tenant) await loadTenantSession();   // có claim tenant → khu doanh nghiệp
  else await loadPlatformSession();
  scheduleExpiry();                                // hẹn giờ về đăng nhập đúng lúc exp
}
```

**Chuyển trang cứng** (`window.location.replace`): tải lại trang xoá **mọi** trạng thái trong bộ nhớ JavaScript — mạnh hơn dọn từng phần — và không để bộ chặn tuyến kịp chen một lệnh điều hướng khác vào giữa; `replace` nên nút Quay lại không đưa về trang cần đăng nhập.

📂 Xem code: [lib/store/sessionActions.ts](../../../sflow-frontend/src/lib/store/sessionActions.ts) · [lib/api/navigation.ts](../../../sflow-frontend/src/lib/api/navigation.ts)

### 3. API `me` — danh tính, quyền, gói, nhận diện

Ngay sau khi có mã, giao diện gọi `GET /api/t/me` (khu nền tảng: `GET /api/admin/me`):

> 💡 **Ví dụ phản hồi `me`** (rút gọn):
> ```json
> {"user": {"id": 6, "username": "tp.ns", "fullName": "Trần Thị Bình", "avatarUrl": null, "language": "vi",
>           "departmentId": 6, "positionId": 2},
>  "tenant": {"code": "minhlong", "displayName": "Công ty Minh Long", "logoUrl": "…", "primaryColor": "#C8102E"},
>  "permissions": ["TICKET_CREATE", "TICKET_APPROVE", "KNOWLEDGE_QUERY"],
>  "isTenantAdmin": false, "managedDepartmentIds": [6], "actingFor": [],
>  "modules": {"tickets": true, "report": true, "ai": true},
>  "mustChangePassword": false, "privacyNoticeRequired": false}
> ```

| Trường | Giao diện dùng để |
|---|---|
| `permissions` | Ẩn / hiện menu, nút (chỉ để tiện) |
| `managedDepartmentIds` | Hiện mục *Đơn của đơn vị* cho trưởng đơn vị |
| `actingFor` | Hiện dải "đang xử lý thay …" khi có uỷ quyền |
| `modules` | Ẩn mô-đun ngoài gói |
| `tenant.primaryColor`, `logoUrl` | Đổi màu chủ đạo, logo theo doanh nghiệp (chương 09) |
| `user.language` | Đổi ngôn ngữ giao diện theo lựa chọn đã lưu |
| `mustChangePassword`, `privacyNoticeRequired` | Ép hai trang lần đăng nhập đầu |

> 🔗 **Phía backend:** `auth-service` nhận `POST /api/t/{mã}/auth/login` (một trong bốn điểm cuối *trước đăng nhập* lấy mã doanh nghiệp từ địa chỉ), kiểm mật khẩu trong CSDL của doanh nghiệp đó, rồi ký JWT bằng `JwtService` (HS256, 8 giờ). `GET /api/t/me` cũng ở `auth-service`: đọc mã doanh nghiệp **từ claim**, tra quyền qua bộ đệm Redis (`PermissionCacheService`). Có bộ lọc giới hạn tần suất đăng nhập (`RateLimitFilter`) trả 429 kèm `Retry-After`. 📂 [auth-service/security/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/auth-service/src/main/java/com/doan/sflow/auth/security>)

### 4. Luồng đăng nhập đầy đủ

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant LP as Trang đăng nhập
    participant LF as useLoginFlow
    participant API as auth-service
    participant SA as startSession
    participant PR as điều hướng sau đăng nhập
    U->>LP: mở /t/minhlong/login
    LP->>LP: tải logo, màu của doanh nghiệp
    U->>LP: nhập tên + mật khẩu, bấm Đăng nhập
    LP->>LF: submit(body)
    LF->>API: POST /api/t/minhlong/auth/login (không gửi Authorization)
    alt sai mật khẩu / bị khoá / doanh nghiệp tạm dừng
        API-->>LF: 401/403
        LF-->>LP: báo TẠI FORM
    else 429 bấm quá nhanh
        API-->>LF: MSG-17 + Retry-After
        LF-->>LP: đếm ngược, khoá nút
    else thành công
        API-->>LF: { token }
        LF->>SA: startSession(token)
        SA->>API: GET /api/t/me
        API-->>SA: quyền, gói, nhận diện, cờ lần đầu
        LF->>PR: redirect(returnTo)
        alt phải đổi mật khẩu
            PR-->>U: trang đổi mật khẩu bắt buộc
        else phải xác nhận dữ liệu cá nhân
            PR-->>U: trang thông báo xử lý dữ liệu cá nhân
        else
            PR-->>U: màn đang dở (returnTo an toàn) hoặc trang chủ
        end
    end
```

Điểm đáng nói:
- Lỗi đăng nhập hiện **tại form**, không chuyển trang.
- Bấm quá nhanh → đếm ngược theo `Retry-After`; mã doanh nghiệp không tồn tại → trang "không tìm thấy".
- Lý do trên địa chỉ (`?reason=`) **chỉ nhận** hai mã đã biết (hết phiên, bị khoá) — không hiện chữ lấy từ địa chỉ.
- Đăng nhập xong, biểu mẫu vẫn khoá (nút quay) **cho tới khi rời trang** — xem bẫy ngay dưới.

> ⚠️ **Bẫy đã gặp (30/11/2026):** trang đăng nhập có lớp chặn *"đã đăng nhập thì về bảng điều khiển"* (`<Navigate>`) cho người mở lại trang đăng nhập khi phiên còn. Ngay sau khi chính trang này đăng nhập xong, lớp chặn đó **chen vào** lệnh đưa về màn đang dở: React Router 7 đổi tuyến trong `startTransition` (ưu tiên thấp), còn việc thao tác đăng nhập kết thúc làm trang đăng nhập vẽ lại ngay (ưu tiên cao) → `<Navigate>` về trang chủ thắng. Có hiệu ứng chuyển màn thì lệnh về màn đang dở chạy sau, nên vẫn tới đúng chỗ nhưng **ghé bảng điều khiển một nhịp**; bật *giảm chuyển động* thì người dùng **kẹt ở bảng điều khiển**. Sửa: `useLoginFlow` coi *đã đăng nhập xong* vẫn là đang xử lý (`isPending || isSuccess`) tới khi rời trang. Ca e2e mới ghi mọi lần đổi địa chỉ (`history.pushState` / `replaceState`) để chắc không ghé trang chủ — trước khi sửa trượt 3/3 ở cả hai chế độ.

📂 Xem code: [features/auth/hooks/](../../../sflow-frontend/src/features/auth/hooks)

### 5. Chống chuyển hướng ra trang lạ — `safeReturnTo`

`returnTo` nằm trên địa chỉ, ai cũng sửa được. Kẻ xấu có thể gửi link `…/login?returnTo=https://trang-gia.com` — đăng nhập xong người dùng bị đưa sang trang lừa đảo trông giống hệt SFLOW.

```ts
// src/utils/url.ts — safeReturnTo (rút gọn)
if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || hasControlChar) return null;
const url = new URL(raw, window.location.origin);
if (url.origin !== window.location.origin) return null;                 // phải cùng tên miền
const root = scope === 'PLATFORM' ? '/admin' : `/t/${tenantCode ?? ''}`;
if (path !== root && !path.startsWith(`${root}/`)) return null;         // phải đúng cây của phiên vừa đăng nhập
if (/\/(login|status|first-login)(\/|$)/.test(path)) return null;       // không quay về trang đăng nhập / trạng thái
return `${path}${url.search}`;
```

> 💡 **Ví dụ:**
> | `returnTo` | Kết quả |
> |---|---|
> | `/t/minhlong/tickets/42` | ✔ về đúng đơn 42 |
> | `https://trang-gia.com` | ✘ không bắt đầu bằng `/` → về trang chủ |
> | `//trang-gia.com` | ✘ `//` là địa chỉ khác tên miền |
> | `/\trang-gia.com` | ✘ có `\` (trình duyệt có thể hiểu thành `//`) |
> | `/t/daiviet/tickets` (đang đăng nhập Minh Long) | ✘ khác cây của phiên |

📂 Xem code: [utils/url.ts](../../../sflow-frontend/src/utils/url.ts)

### 6. Lần đăng nhập đầu

Hai trang chặn **toàn màn** (ngoài khung trang):
- **Đổi mật khẩu bắt buộc** — khu nền tảng cũng có.
- **Thông báo xử lý dữ liệu cá nhân** — chỉ khu doanh nghiệp; xác nhận thì gọi `POST /api/t/profile/privacy-notice-ack`.

Bộ chặn tuyến ép thứ tự: **đổi mật khẩu trước** (máy chủ chặn mọi điểm cuối khác tới khi đổi xong), rồi mới xác nhận dữ liệu cá nhân. Gõ thẳng địa chỉ màn khác cũng bị đẩy về trang chặn.

### 7. Nhiều thẻ trình duyệt

```ts
// src/main.tsx
// Thẻ khác đăng nhập sang doanh nghiệp khác hoặc đăng xuất → nạp lại thẻ này
onTokenChangedElsewhere(() => window.location.reload());
```

| Chế độ | Hành vi |
|---|---|
| **Thật** | Một trình duyệt **một phiên**. Thẻ B đăng nhập doanh nghiệp khác → thẻ A nhận sự kiện `storage` → tải lại với mã mới (hoặc về đăng nhập). Không có lúc nào giao diện doanh nghiệp A gửi mã của B |
| **Mock** | Mỗi thẻ một phiên — để demo nhiều vai trò cùng lúc trên cùng dữ liệu giả |

### 8. Các cách phiên kết thúc

```mermaid
flowchart TD
    A["Bấm Đăng xuất"] --> L["logout()"]
    B["Máy chủ trả 401"] --> E["expireSession: hết phiên"]
    C["Đồng hồ chạm exp"] --> E
    D["403 — tài khoản bị khoá"] --> E2["expireSession: bị khoá"]
    F["Thẻ khác đổi / xoá mã"] --> R["tải lại thẻ"]
    L --> END["xoá mã + dọn bộ đệm + dọn kho"]
    E --> END
    E2 --> END
    END --> HR["chuyển trang cứng về đăng nhập đúng khu<br/>(mã doanh nghiệp lấy từ PHIÊN, không từ URL)"]
    R --> BS["bootstrapSession() với mã mới"]
```

Đồng hồ hết hạn dùng `setTimeout` với trần ~24,8 ngày (giới hạn của `setTimeout`) — mã 8 giờ nằm xa dưới trần.

### 9. Hết phiên giữa lúc soạn đơn — không mất nội dung

Trang **soạn đơn** và trang **hiệu chỉnh đơn** đăng ký một hàm chụp nội dung đang điền. Khi phiên hết hạn, `expireSession` gọi `rescueDrafts` **trước khi dọn**: chụp nội dung, cất vào `sessionStorage` (khoá `sflow.draft.<trang>`), gắn với **người đang đăng nhập** (`phạm vi:mã doanh nghiệp:mã người dùng`). Đăng nhập lại đúng người → quay về đúng màn nhờ `returnTo`, trang điền lại và báo *"Đã khôi phục nội dung bạn đang điền trước khi phiên đăng nhập hết hạn. Tệp đính kèm chưa lưu cần chọn lại."*

| Tình huống | Bản cất |
|---|---|
| Đúng người đăng nhập lại trên thẻ đó | Trang điền lại, xoá bản cất sau khi đã gắn |
| Người khác đăng nhập trên thẻ đó | `startSession` xoá bản cất không thuộc người mới |
| Tự bấm Đăng xuất | Xoá hết — chủ động rời đi thì không giữ |
| Đóng thẻ, hoặc quá 1 ngày | Mất — `sessionStorage` chỉ sống theo thẻ; bản cũ hơn 1 ngày bị bỏ |
| Tệp đính kèm chưa lưu | Không cất — đối tượng `File` không chuyển thành JSON để cất được |

```ts
// src/lib/store/sessionActions.ts — expireSession (rút gọn)
const returnTo = currentLocation();
rescueDrafts(draftOwnerOf(session));   // cất TRƯỚC khi dọn phiên
endSession();
hardRedirect(`${loginPathFor(scope, tenantCode)}?${query.toString()}`);
```

Trang đọc bản cất trong hàm khởi tạo của `useState`, còn **xoá trong `useEffect`** — chế độ StrictMode của React gọi hàm khởi tạo hai lần, xoá ngay lần đầu thì lần sau đọc ra rỗng.

> 🔗 **Phía backend:** thử trên bản thật ngày 30/11/2026: gửi đơn kèm mã đăng nhập sai chữ ký → máy chủ trả 401 → về trang đăng nhập → đăng nhập lại thì nội dung được điền lại (soạn đơn, người khác đăng nhập, hiệu chỉnh — 15/15 phép kiểm đạt).

📂 Xem code: [lib/store/draftRescue.ts](../../../sflow-frontend/src/lib/store/draftRescue.ts) · [hooks/useDraftRescue.ts](../../../sflow-frontend/src/hooks/useDraftRescue.ts)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Đánh đổi / phương án khác |
|---|---|---|
| JWT trong `localStorage`, gửi bằng header | Không dùng cookie → không có tấn công giả mạo yêu cầu (CSRF); đơn giản với SPA cùng tên miền | JavaScript đọc được mã → **phải** chặn XSS kỹ (chương 15). Cookie `HttpOnly` chống được đánh cắp mã qua XSS nhưng phải xử lý CSRF — việc so sánh này chưa có quyết định ghi riêng |
| JWT chỉ mang danh tính | Gỡ quyền có hiệu lực ngay | Phải gọi `me` mỗi lần mở trang |
| Không có mã làm mới | Đơn giản; 8 giờ đủ một ca làm việc | Hết hạn giữa ca phải đăng nhập lại (được nhớ màn đang dở) |
| Dọn sạch trước khi ghi mã mới | Không bao giờ lẫn dữ liệu hai doanh nghiệp | Mất bộ đệm khi đăng nhập lại — chấp nhận |
| Chuyển trang cứng khi kết thúc phiên | Xoá sạch bộ nhớ, tránh tranh chấp điều hướng | Chậm hơn chuyển mềm một chút |

---

## ❓ Hội đồng có thể hỏi

**1. Lưu JWT ở `localStorage` có an toàn không?**
> Rủi ro là XSS: nếu kẻ xấu chạy được JavaScript trên trang thì đọc được mã. Giảm bằng: ESLint cấm mọi cách chèn HTML thô và `eval`, không render HTML từ dữ liệu, mã hết hạn sau 8 giờ. Lớp thứ hai là CSP — đặt ở `nginx.conf` của ảnh giao diện từ 29/11/2026, kiểm trên bản thật không vi phạm, nên script lạ chèn vào trang không chạy được. Đổi lại không dùng cookie nên không có CSRF.

**2. Giao diện có kiểm chữ ký JWT không?**
> Không, và không cần. Chỉ đọc `tenant` để biết điều hướng cây nào và `exp` để về đăng nhập sớm. Máy chủ kiểm chữ ký và hạn ở mọi yêu cầu; sửa mã ở trình duyệt chỉ làm máy chủ trả 401.

**3. Quyền của người dùng lấy từ đâu?**
> Từ API `me`, gọi ngay sau đăng nhập và mỗi lần tải lại trang. Mã đăng nhập không chứa quyền. Gặp 403 bất ngờ thì nạp lại `me`.

**4. Đăng nhập doanh nghiệp A rồi sang doanh nghiệp B thì sao?**
> `startSession` dọn sạch trước khi ghi mã mới: huỷ lời gọi, xoá toàn bộ bộ đệm, xoá kho phiên và kho giao diện. Nếu đăng nhập B ở thẻ khác, thẻ đang mở A nhận sự kiện `storage` và tải lại.

**5. Chống link độc `?returnTo=` dẫn ra trang lừa đảo thế nào?**
> `safeReturnTo` chỉ nhận đường dẫn bắt đầu bằng một dấu `/`, không có `\` hay ký tự điều khiển, cùng tên miền, nằm trong đúng cây của phiên và không phải trang đăng nhập / trạng thái. Không đạt thì về trang chủ.

**6. Lần đăng nhập đầu bắt buộc làm gì?**
> Đổi mật khẩu rồi xác nhận thông báo xử lý dữ liệu cá nhân, đúng thứ tự. Bộ chặn tuyến đọc hai cờ từ phiên và đẩy mọi đường dẫn khác về trang chặn.

**7. Đang soạn đơn dở mà hết phiên thì sao?**
> Giao diện nhớ địa chỉ màn đang dở vào `returnTo`, **cất nội dung đơn đang soạn / đang hiệu chỉnh** vào `sessionStorage` gắn với đúng người, rồi về trang đăng nhập với câu *"Phiên làm việc đã hết hạn…"*. Đăng nhập lại đúng người thì quay về đúng màn và nội dung được điền lại (trừ tệp đính kèm chưa lưu); người khác đăng nhập hay tự đăng xuất thì bản cất bị xoá. Xem mục 9.

---

## 📂 Nguồn trong code

- Mã đăng nhập, phiên: [lib/store/](../../../sflow-frontend/src/lib/store) (`token.ts`, `sessionActions.ts`, `sessionStore.ts`)
- API `me`: [lib/api/sessionHttpApi.ts](../../../sflow-frontend/src/lib/api/sessionHttpApi.ts) · kiểu: [types/session.ts](../../../sflow-frontend/src/types/session.ts)
- Luồng đăng nhập: [features/auth/](../../../sflow-frontend/src/features/auth)
- `returnTo` an toàn: [utils/url.ts](../../../sflow-frontend/src/utils/url.ts)
- Lần đăng nhập đầu: [routes/guards/RequireAuth.tsx](../../../sflow-frontend/src/routes/guards/RequireAuth.tsx)
- Nghe thẻ khác: [main.tsx](../../../sflow-frontend/src/main.tsx)
