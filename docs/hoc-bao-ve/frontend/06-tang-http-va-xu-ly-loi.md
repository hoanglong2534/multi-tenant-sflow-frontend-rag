# Chương 06 — Tầng HTTP và xử lý lỗi

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **bắt buộc** (hội đồng hay hỏi "lỗi 403 / 401 thì người dùng thấy gì")

## ⚡ Đọc nhanh

- Mọi lỗi đi đúng **4 chặng, mỗi chặng một tệp**: chuẩn hoá (`responseInterceptor`) → **quyết** (`errorMapping`, hàm thuần) → **làm** (`errorHandler`) → **hiện** (`notifier`).
- Cả đường HTTP lẫn bộ mock đều ném **cùng một kiểu `AppError`** → mọi nhánh lỗi kiểm được khi chưa có backend.
- Giao diện chỉ hiện **116 câu báo trong kho** — không bao giờ hiện câu kỹ thuật, vết lỗi; lỗi 500 kèm **mã tham chiếu** 8 ký tự.
- Cùng là 403 nhưng phân nhánh theo **mã câu báo**: thiếu quyền (tự nạp lại quyền) · mô-đun ngoài gói · doanh nghiệp bị khoá · tài khoản bị khoá giữa phiên.
- Bộ chặn yêu cầu gắn JWT + ngôn ngữ, nhưng **không gửi JWT tới điểm cuối công khai**.

---

## 📘 Kiến thức nền

### Axios và bộ chặn (interceptor)

Axios là thư viện gửi yêu cầu HTTP. *Bộ chặn* là hàm chạy **trước mỗi yêu cầu** (gắn tiêu đề) hoặc **sau mỗi phản hồi** (chuẩn hoá lỗi) — viết một lần, áp cho mọi lời gọi.

> 💡 **Ví dụ đời thường:** phòng thư của công ty. Mọi thư gửi đi được dán tem công ty (bộ chặn yêu cầu); mọi thư bị trả về được phân loại "sai địa chỉ / người nhận từ chối / bưu điện mất" trước khi tới tay người gửi (bộ chặn phản hồi).

### Khung phản hồi chung (envelope)

Mọi điểm cuối trả một khuôn `{ success, data, meta, error }`. Khi lỗi, `error` có `code` (mã câu báo `MSG-xx`), `message`, `action` (việc nên làm), `fields[]` (lỗi từng ô), `reference` (mã tham chiếu ở lỗi 500).

> 💡 **Ví dụ phản hồi lỗi 400:**
> ```json
> {"success": false, "data": null, "meta": null,
>  "error": {"code": "MSG-58", "message": "Dữ liệu gửi lên chưa hợp lệ ở 1 ô. Sửa các ô được đánh dấu rồi gửi lại.",
>            "fields": [{"key": "email", "message": "Email này đã được dùng cho tài khoản khác."}]}}
> ```

### Hàm thuần (pure function)

Cùng đầu vào → luôn cùng đầu ra, không đụng gì bên ngoài (không điều hướng, không hiển thị). Dễ kiểm thử, đọc như một bảng tra.

---

## 🔧 Trong SFLOW

### 1. Bức tranh tổng thể

```mermaid
flowchart TD
    S["Máy chủ trả 4xx/5xx<br/>hoặc mất mạng"] --> RI["responseInterceptor.ts<br/>chuẩn hoá → AppError"]
    MK["Bộ mock ném AppError"] --> TQ
    RI --> TQ["QueryCache / MutationCache.onError"]
    TQ --> EH["errorHandler.ts — THỰC THI"]
    EH --> EM["errorMapping.ts — QUYẾT ĐỊNH (hàm thuần)"]
    EM --> EH
    EH -->|"thông báo / lỗi từng ô / đếm ngược"| NT["notifier.tsx — HIỂN THỊ"]
    EH -->|"trang trạng thái"| SP["Trang Trạng thái hệ thống<br/>(7 biến thể)"]
    EH -->|"hết phiên"| SE["về trang đăng nhập"]
```

| Tệp | Trách nhiệm | Không làm |
|---|---|---|
| `lib/api/responseInterceptor.ts` | Chuẩn hoá mọi lỗi HTTP thành `AppError` | Không điều hướng, không hiển thị |
| `lib/api/errorMapping.ts` | Quyết định "lỗi này thì làm gì" | Hàm thuần — không đụng gì bên ngoài |
| `lib/api/errorHandler.ts` | Làm theo quyết định | Không tự chọn câu chữ |
| `components/feedback/notifier.tsx` | Chỗ **duy nhất** hiển thị câu báo | Không ai gọi thẳng `message.*`, `notification.*`, `Modal.*` của antd |

📂 Xem code: [lib/api/](../../../sflow-frontend/src/lib/api) · [components/feedback/](../../../sflow-frontend/src/components/feedback)

### 2. Bộ chặn yêu cầu — gắn mã đăng nhập

```ts
// src/lib/api/requestInterceptor.ts
client.interceptors.request.use((config) => {
  config.headers.set('Accept-Language', currentLanguage());        // máy chủ trả câu báo đúng ngôn ngữ
  const token = readToken();
  if (token && !isPublicEndpoint(config.url ?? '')) {               // KHÔNG gửi mã tới điểm cuối công khai
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});
```

Bốn nhóm công khai: trước đăng nhập `/api/t/{code}/auth/`, đăng nhập / quên mật khẩu nền tảng, cổng thanh toán `/api/payment/`, trang giới thiệu `/api/public/`.

> 💡 **Ví dụ vì sao:** người đang đăng nhập doanh nghiệp A mở trang đăng nhập của doanh nghiệp B → nếu gửi kèm JWT của A, máy chủ của B nhận được mã thông báo không thuộc về nó. Không gửi thì không có gì để lộ.

### 3. Bộ chặn phản hồi — chuẩn hoá

```ts
// src/lib/api/responseInterceptor.ts (rút gọn)
const isRead = (error.config?.method ?? 'get').toLowerCase() === 'get';
const fallbackCode = isRead ? 'MSG-50' : 'MSG-59';               // đọc: "Không tải được" · ghi: "Hệ thống gặp sự cố"
if (!error.response) {                                            // mất mạng, hết giờ chờ
  return Promise.reject(new AppError({ status: NETWORK_ERROR_STATUS, code: fallbackCode, endpoint }));
}
const data = await readBody(error.response.data);                 // lỗi của lời gọi tải tệp nằm trong Blob → đọc ra JSON
const body = isEnvelope(data) ? data.error : null;
return Promise.reject(new AppError({
  status,
  code: body?.code ?? (status >= 500 ? 'MSG-59' : fallbackCode),  // proxy trả trang HTML lỗi → mã chung
  serverMessage: body?.message ?? null, fields: body?.fields ?? [],
  reference: body?.reference ?? null,
  retryAfterSec: parseRetryAfter(headers['retry-after']),         // 429: số giây phải chờ
}));
```

| Điểm | Vì sao |
|---|---|
| `status: 0` khi không có phản hồi | Quy ước "mất mạng" — phân biệt với lỗi máy chủ |
| `readBody` đọc Blob | Lời gọi tải tệp nhận Blob; lỗi JSON nằm bên trong phải đọc ra |
| Mã mặc định theo đọc / ghi | Đọc lỗi: *"Không tải được dữ liệu"*; ghi lỗi: *"Hệ thống gặp sự cố"* |
| Không lấy nội dung thô | Proxy trả trang HTML lỗi thì vẫn chỉ hiện câu chung |

Thêm một lớp ở `lib/api/http.ts`: phản hồi 200 mà thân không phải JSON, hay danh sách mà `data` không phải mảng → ném `AppError` 502 → trang hiện "Không tải được dữ liệu" thay vì sập vì gọi `.map` trên `undefined`.

### 4. `AppError` — một kiểu lỗi cho cả hai đường

```ts
// src/lib/api/envelope.ts (rút gọn)
export class AppError extends Error {
  readonly status: number;            // mã HTTP; 0 = không có phản hồi
  readonly code: MsgCode | null;      // chỉ giữ mã CÓ trong kho câu báo; mã lạ → null
  readonly endpoint: EndpointCode | null;
  readonly fields: ApiFieldError[];
  readonly reference: string | null;
  readonly retryAfterSec: number | null;
  get isLoginEndpoint(): boolean { … }  // hai điểm cuối đăng nhập: lỗi báo tại form, không chuyển trang
}
```

`message` của `AppError` chỉ phục vụ gỡ lỗi — giao diện **không bao giờ** hiển thị nó. Bộ mock ném lỗi qua `fail()` — **cùng lớp `AppError`**, nên `errorMapping` không phân biệt nguồn.

### 5. Quyết định — `resolveErrorAction`

Bảy loại việc: hết phiên · kết thúc phiên · trang trạng thái · thông báo · lỗi từng ô · đếm ngược · báo tại chỗ.

```ts
// src/lib/api/errorMapping.ts (rút gọn)
if (error.status === NETWORK_ERROR_STATUS) return { type: 'notify', code: fallback, refetch: false };
if (error.status === 429 && code === 'MSG-17') return { type: 'rate-limited', code, seconds: error.retryAfterSec ?? 60 };
if (error.isLoginEndpoint) return { type: 'inline', code };
switch (error.status) {
  case 400: return { type: 'fields', code: error.code ?? 'MSG-58' };
  case 401: return { type: 'session-expired' };
  case 403:
    if (code === 'MSG-31') return { type: 'status-page', kind: 'module', … };
    if (TENANT_STATE_CODES.includes(code)) return { type: 'status-page', kind: 'tenant-locked', … };
    if (code === 'MSG-12') return { type: 'session-ended', code };
    return { type: 'status-page', kind: 'forbidden', code: 'MSG-30', refreshSession: true };
  case 409: return { type: 'notify', code, refetch: true };
  ...
}
```

Điểm tinh tế: phân nhánh theo **cả mã HTTP lẫn mã câu báo**. Cùng là 403 nhưng dẫn tới bốn kết cục khác nhau.

📂 Xem code: [lib/api/errorMapping.ts](../../../sflow-frontend/src/lib/api/errorMapping.ts)

### 6. Bảng: người dùng thấy gì

| Tình huống | HTTP | Người dùng thấy | Hệ thống làm thêm |
|---|---|---|---|
| Mất mạng, máy chủ tắt | 0 | *"Không tải được dữ liệu. Vui lòng thử lại."* (MSG-50) | Đọc: tự thử lại 1 lần |
| Gửi biểu mẫu sai | 400 | Lỗi đỏ **ngay dưới từng ô** | — |
| Sai mật khẩu ở màn đăng nhập | 401 | Báo tại form, không chuyển trang | — |
| Mã đăng nhập hết hạn | 401 | Về trang đăng nhập: *"Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."* (MSG-16) | Dọn sạch phiên, **nhớ màn đang dở** |
| Tài khoản bị khoá giữa phiên | 403 | Về trang đăng nhập kèm lý do (MSG-12) | Dọn phiên |
| Thiếu quyền | 403 | Trang *không có quyền*, nói rõ chức năng và quyền cần có (MSG-30) | **Nạp lại tập quyền** |
| Mô-đun ngoài gói | 403 | Trang *mô-đun ngoài gói* (MSG-31) | — |
| Doanh nghiệp tạm khoá / hết hạn / chấm dứt / chưa tới ngày | 403 | Trang *doanh nghiệp bị khoá* (MSG-13/14/15/18) | — |
| Mở đối tượng không có | 404 (đọc) | Trang *không tìm thấy* (MSG-32) | — |
| Thao tác trên đối tượng đã mất | 404 (ghi) | Thông báo nổi | Làm mới dữ liệu |
| Người khác vừa sửa trước | 409 | Thông báo nổi | **Làm mới mọi truy vấn** |
| Vi phạm luật nghiệp vụ | 422 | Thông báo có nguyên nhân + việc nên làm | — |
| Bấm quá nhanh | 429 | **Đếm ngược** theo `Retry-After` (MSG-17) | — |
| Vượt hạn mức gói | 429 | Trang *vượt hạn mức* | — |
| Lỗi máy chủ | 500 | *"Hệ thống gặp sự cố… báo hỗ trợ kèm mã tham chiếu 3fa9c21b"* (MSG-59) | Đọc: tự thử lại 1 lần |

> 💡 **Ví dụ tình huống bị gỡ quyền:** quản trị gỡ quyền *Xem nhật ký* của Trưởng phòng lúc 10:00. 10:01 Trưởng phòng bấm sang trang 2 của Nhật ký → máy chủ trả 403 → giao diện chuyển sang trang *"Bạn không có quyền truy cập chức năng này. Chức năng yêu cầu quyền Xem nhật ký hoạt động…"* **và** nạp lại `me` → mục *Nhật ký* biến khỏi menu ngay.

Trang Trạng thái hệ thống có 7 biến thể: không có quyền · mô-đun ngoài gói · không tìm thấy · vượt hạn mức · doanh nghiệp bị khoá · đã gỡ · lỗi máy chủ.

> 🔗 **Phía backend:** khung lỗi bốn khoá do `GlobalExceptionHandler` của `libs/common` dựng; `RequestIdFilter` gắn mã tương quan cho mỗi yêu cầu, và lỗi 500 trả `reference` trùng dòng nhật ký máy chủ để người vận hành tra. Câu báo được máy chủ dịch theo `Accept-Language` mà giao diện gửi. Mã 401 / 403 do Spring Security + `TenantFilter` trả trước khi tới controller. 📂 [GlobalExceptionHandler.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/exception/GlobalExceptionHandler.java>)

### 7. Thực thi — `handleGlobalError`

```ts
// src/lib/api/errorHandler.ts (rút gọn)
const action = resolveErrorAction(error, operation);
if (action.type === 'session-expired') { expireSession('MSG-16'); return; }   // việc của PHIÊN luôn xử lý
if (action.type === 'session-ended')   { expireSession('MSG-12'); return; }
if (mode !== 'global') { …; return; }                                         // trang tự hiển thị lỗi
switch (action.type) {
  case 'status-page':
    if (action.refreshSession) void refreshSession().catch(() => undefined);
    goToStatusPage(action.kind, error);        // chi tiết đi bằng state của router, KHÔNG qua URL
    return;
  case 'notify':
    notifier.showError(error, operation);
    if (action.refetch) void queryClient.invalidateQueries();
    return;
}
```

| Điểm | Vì sao |
|---|---|
| Việc của phiên xử lý **trước** `mode` | Trang tự hiện lỗi (`inline`) thì hết phiên vẫn phải về đăng nhập |
| Chi tiết lỗi qua `state` của router | Không ai chèn được chữ lên trang qua địa chỉ (`?msg=…`) |
| Lỗi không phải `AppError` (lỗi lập trình) | Vẫn chỉ hiện câu chung, không lộ chi tiết |

### 8. Hiển thị — `notifier` và `MessageText`

`config/messages.ts` khai **116 mã** câu báo, mỗi mã một *kiểu hiển thị*:

| Kiểu | Cách hiện |
|---|---|
| Thành công | Dòng xanh, tự ẩn sau 4 giây |
| Cảnh báo / lỗi | Hộp thông báo, người dùng tự đóng |
| Chặn | Hộp thoại phải bấm *Đã hiểu* |

`MessageText` ưu tiên câu máy chủ đã dựng; không có thì dịch mẫu câu `msg.<mã>` bằng thành phần `<Trans>` của react-i18next — chữ đậm dựng bằng `<strong>`, **không** chèn HTML thô (chương 15).

`notifier` gọi được **ngoài React** (từ bộ xử lý lỗi) nhờ một thành phần cầu nối đặt trong `<App>` của antd, cất sẵn ba thực thể `message`, `notification`, `modal` có theme.

### 9. Lỗi kết xuất — `ErrorBoundary`

Mỗi tuyến được bọc một `ErrorBoundary`. Một màn lỗi khi vẽ chỉ thay vùng đó bằng *"Không tải được dữ liệu"* + nút *Thử lại*; khung trang và menu vẫn dùng được. Không bao giờ hiện vết lỗi, tên thành phần.

📂 Xem code: [config/messages.ts](../../../sflow-frontend/src/config/messages.ts) · [components/feedback/](../../../sflow-frontend/src/components/feedback)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Một chỗ chuẩn hoá, một chỗ quyết, một chỗ làm, một chỗ hiện | Nhìn lỗi biết ngay tầng nào; đổi cách hiện không chạm logic | `try/catch` rải rác ở từng trang |
| `errorMapping` là hàm thuần | Đọc như bảng tra; kiểm thử không cần trình duyệt | Quyết định lẫn trong mã hiển thị |
| Chỉ hiện câu trong kho 116 mã | Không lộ vết lỗi; luôn có nguyên nhân + việc nên làm | Hiện `error.message` của máy chủ |
| Phân nhánh theo mã câu báo | 403 có bốn nghĩa khác nhau | Chỉ theo HTTP |
| Chi tiết lỗi qua `state` của router | Không cho ai chèn chữ lên trang qua URL | Đặt `?msg=` trên địa chỉ |

---

## ❓ Hội đồng có thể hỏi

**1. Người dùng bị gỡ quyền trong lúc đang dùng thì sao?**
> Lần gọi tiếp theo máy chủ trả 403. Giao diện chuyển sang trang "không có quyền" **và** nạp lại tập quyền qua API `me`, nên menu và bộ chặn tuyến đổi ngay.

**2. Lỗi 500 có lộ vết lỗi ra giao diện không?**
> Không. Bộ chặn chỉ lấy các trường của khung lỗi; mã lạ bị thay bằng câu chung. Người dùng thấy "Hệ thống gặp sự cố…" kèm mã tham chiếu 8 ký tự để báo hỗ trợ.

**3. Sao lỗi đăng nhập không chuyển trang như 401 khác?**
> Ở hai điểm cuối đăng nhập, 401 nghĩa là sai mật khẩu — nên báo ngay tại form.

**4. Lỗi 409 xử lý thế nào?**
> Hiện câu báo của máy chủ và tải lại toàn bộ dữ liệu, để người dùng thấy bản mới nhất trước khi thao tác lại.

**5. Bộ mock có đi qua cùng luồng lỗi không?**
> Có. Bộ mock ném `AppError` cùng lớp với đường HTTP, nên mọi nhánh lỗi — 403, 409, 429 — kiểm được trong e2e mà không cần backend.

**6. Backend trả câu báo tiếng Anh khi người dùng chọn tiếng Việt thì sao?**
> Giao diện gửi `Accept-Language` theo ngôn ngữ đang chọn. Nếu máy chủ không có câu dựng sẵn, `MessageText` dịch theo mã câu báo ở tệp ngôn ngữ của giao diện — mã là thứ hai bên thống nhất, không phải câu chữ.

---

## 📂 Nguồn trong code

- Bộ chặn, khung lỗi, quyết định, thực thi: [lib/api/](../../../sflow-frontend/src/lib/api) (`requestInterceptor.ts`, `responseInterceptor.ts`, `envelope.ts`, `http.ts`, `errorMapping.ts`, `errorHandler.ts`, `paths.ts`)
- Hiển thị: [components/feedback/](../../../sflow-frontend/src/components/feedback) · kho câu báo: [config/messages.ts](../../../sflow-frontend/src/config/messages.ts)
- Lỗi từng ô: [components/form/useServerFieldErrors.ts](../../../sflow-frontend/src/components/form/useServerFieldErrors.ts)
- Mock ném lỗi: [testing/mocks/mockServer.ts](../../../sflow-frontend/src/testing/mocks/mockServer.ts)
