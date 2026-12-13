# Chương 05 — Dữ liệu máy chủ và trạng thái trình duyệt: TanStack Query + Zustand

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **bắt buộc** (câu "sao không dùng Redux" gần như chắc chắn bị hỏi)

## ⚡ Đọc nhanh

- Hai loại trạng thái, hai công cụ: **TanStack Query** cho dữ liệu của máy chủ (~90 %), **Zustand** cho phiên và cờ giao diện. Không Redux.
- Một cấu hình chung: **mọi lỗi về một chỗ**, chỉ thử lại lỗi mạng / 5xx một lần, **thao tác ghi không bao giờ tự thử lại**.
- Ba kiểu làm mới: hỏi vòng có điều kiện (kho tri thức 5 s) · hỏi vòng cố định (chuông thông báo 60 s) · tải lại khi quay lại thẻ (đơn, bảng điều khiển).
- `useAppMutation` gom 4 việc của mọi nút ghi: báo thành công, làm mới bộ đệm, đưa lỗi về bộ xử lý chung, **chặn bấm đúp**.
- Đổi phiên là **xoá sạch bộ đệm** → khoá bộ đệm không cần mã doanh nghiệp, không bao giờ lẫn dữ liệu hai doanh nghiệp.

---

## 📘 Kiến thức nền

### Dữ liệu máy chủ khác trạng thái trình duyệt

| | Dữ liệu máy chủ (server state) | Trạng thái trình duyệt (client state) |
|---|---|---|
| Ví dụ trong SFLOW | danh sách đơn, nhật ký, số thông báo chưa đọc | ai đang đăng nhập, tập quyền, menu đang thu gọn |
| Ai là chủ | **máy chủ** — trình duyệt chỉ có bản sao, có thể cũ | **trình duyệt** |
| Phải lo | tải, lỗi, bộ đệm, cũ / mới, làm mới sau khi ghi, gọi trùng | đọc / ghi nhanh, đồng bộ giữa các thành phần |
| Công cụ | **TanStack Query** | **Zustand** |

> 💡 **Ví dụ đời thường:** bảng giá vàng treo ở tiệm (dữ liệu máy chủ) — bạn chép vào sổ, nhưng nó có thể đã đổi; phải biết khi nào nên hỏi lại. Còn "tôi đang cầm túi nào" (trạng thái trình duyệt) thì chỉ mình bạn biết.

### Các khái niệm của TanStack Query

| Khái niệm | Nghĩa |
|---|---|
| **Khoá truy vấn** (query key) | Mảng định danh một mẩu dữ liệu, ví dụ `['audit', 'list', {page: 0}]`. Cùng khoá → dùng chung bộ đệm; tham số đổi → khoá đổi → tải mới |
| **Bộ đệm** (cache) | Kết quả lưu theo khoá; mở lại màn thấy ngay dữ liệu cũ trong lúc tải bản mới |
| **staleTime** | Bao lâu thì coi dữ liệu là *cũ*. Chưa cũ → không gọi lại khi thành phần gắn lại |
| **invalidate** | Đánh dấu khoá là cũ và tải lại — dùng sau khi ghi |
| **refetchInterval** | Tự gọi lại sau mỗi khoảng — hỏi vòng |
| **refetchOnWindowFocus** | Quay lại thẻ trình duyệt thì gọi lại |
| **keepPreviousData** | Đổi trang bảng vẫn giữ trang cũ trên màn trong lúc tải trang mới |

> 💡 **Ví dụ:** mở *Danh sách đơn* → tải trang 1 (khoá `['tickets','list',{page:0}]`). Sang trang 2 → khoá mới, tải mới, trong lúc chờ bảng vẫn hiện trang 1. Quay lại trang 1 trong 30 giây → hiện ngay từ bộ đệm, **không** gọi máy chủ.

---

## 🔧 Trong SFLOW

### 1. Cấu hình chung

```ts
// src/lib/query/queryClient.ts (rút gọn)
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error, query) => globalErrorHandler?.(error, { operation: 'read', mode: … }) }),
  mutationCache: new MutationCache({ onError: (error, …, mutation) => globalErrorHandler?.(error, { operation: 'write', … }) }),
  defaultOptions: {
    queries: {
      retry: (failureCount, error) =>
        failureCount < 1 && isAppError(error) && (error.status === 0 || error.status >= 500),
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      networkMode: 'always',
    },
    mutations: { retry: 0, networkMode: 'always' },
  },
});
```

| Quyết định | Vì sao |
|---|---|
| `queryCache` / `mutationCache` `onError` | **Mọi lỗi** đọc và ghi đi về một bộ xử lý — trang không viết `try/catch` (chương 06) |
| `retry` chỉ khi mất mạng (`status 0`) hoặc 5xx, **một lần** | Lỗi 403, 404, 409 thử lại cũng ra cùng kết quả |
| `mutations.retry: 0` | Thao tác ghi không tự thử lại — tránh tạo đơn hai lần |
| `staleTime: 30_000` | Dữ liệu dùng lại 30 giây mà không hỏi máy chủ |
| `networkMode: 'always'` | Mặc định thư viện *tạm dừng* lời gọi khi trình duyệt báo mất mạng → trang quay mãi không báo gì. Luôn gửi thì lỗi mạng đi qua bộ xử lý chung và hiện *"Không tải được dữ liệu"* |

**Ba cách hiển thị lỗi**, khai theo từng truy vấn bằng `meta.errorMode`:

| `errorMode` | Ai hiển thị | Ví dụ |
|---|---|---|
| `global` (mặc định) | Bộ xử lý chung: thông báo nổi hoặc chuyển sang trang trạng thái hệ thống | Phần lớn thao tác ghi |
| `inline` | Trang tự hiện tại chỗ | Nhật ký hoạt động, kho tri thức |
| `silent` | Không hiện gì | Số thông báo chưa đọc (lỗi thì giữ số cũ) |

Kiểu của `meta` được khai cho thư viện bằng *module augmentation*, nên gõ sai `errorMode: 'inlin'` là trình biên dịch TypeScript báo lỗi.

📂 Xem code: [lib/query/queryClient.ts](../../../sflow-frontend/src/lib/query/queryClient.ts)

### 2. Khoá truy vấn — một tệp gom tất cả

```ts
// src/lib/query/queryKeys.ts (trích)
export const queryKeys = {
  notification: {
    all: ['notification'] as const,
    list: (query: object) => ['notification', 'list', query] as const,
    unreadCount: ['notification', 'unread-count'] as const,
  },
  audit: { all: ['audit'] as const, list: (query: object) => ['audit', 'list', query] as const },
  ...
};
```

- `xxx.all` là **tiền tố**: `invalidateQueries({ queryKey: queryKeys.audit.all })` làm mới mọi khoá bắt đầu bằng `['audit']`.
- **Khoá không mang mã doanh nghiệp.** Đăng nhập, đăng xuất, hết phiên (401) đều gọi `queryClient.clear()` — xoá **toàn bộ** bộ đệm — nên không bao giờ có dữ liệu hai doanh nghiệp cùng lúc trong bộ đệm (chương 07).

📂 Xem code: [lib/query/queryKeys.ts](../../../sflow-frontend/src/lib/query/queryKeys.ts)

### 3. Ba kiểu làm mới dữ liệu đang dùng

| Kiểu | Ở đâu | Cách làm |
|---|---|---|
| **a) Hỏi vòng có điều kiện** | Kho tri thức (5 s) · tiến trình khởi tạo doanh nghiệp mới (1 s) | `refetchInterval` là **hàm**: còn việc đang chạy thì trả số mili-giây, xong thì trả `false` để **dừng** |
| **b) Hỏi vòng cố định** | Số thông báo chưa đọc trên chuông (60 s) | `refetchInterval: 60_000`, lỗi thì im lặng giữ số cũ |
| **c) Tải lại khi quay lại thẻ** | Đơn, việc chờ xử lý, bảng điều khiển | `REFRESH_ON_RETURN = { refetchOnWindowFocus: 'always' }` — chỉ dữ liệu người khác hay đổi |

```ts
// src/features/assistant/api/knowledgeQueries.ts — kiểu a
refetchInterval: (state) =>
  state.state.data && hasBusyDocument(state.state.data.items) ? KNOWLEDGE_REFRESH_MS : false,
```

> 💡 **Ví dụ:** quản trị tải 3 tài liệu → bảng kho tri thức hỏi lại mỗi 5 giây, cột trạng thái chuyển *Đang chờ → Bóc chữ → Nhúng → Đã dùng được*. Tài liệu cuối xong → `hasBusyDocument` trả `false` → **ngừng hỏi**, không tốn lượt gọi nào nữa.

**Thông báo không có WebSocket:** `refetchInterval` 60 giây là **toàn bộ** phần hiện thực thông báo — có chủ đích để giữ hạ tầng đơn giản.

📂 Xem code: [lib/notification/notificationQueries.ts](../../../sflow-frontend/src/lib/notification/notificationQueries.ts) · [features/assistant/api/knowledgeQueries.ts](../../../sflow-frontend/src/features/assistant/api/knowledgeQueries.ts)

### 4. `useAppMutation` — thao tác ghi chuẩn

Bốn việc mọi nút "Lưu" đều cần, gom một chỗ:
1. báo thành công bằng mã câu báo (`successCode`);
2. làm mới các khoá đã khai (`invalidate`) — **chờ làm mới xong** rồi mới trả;
3. lỗi về bộ xử lý chung;
4. **chặn gửi trùng** khi bấm đúp.

```ts
// src/lib/query/useAppMutation.ts (rút gọn)
async onSuccess(data, variables) {
  if (code) notifier.show({ code, params: successParams });                                   // việc 1
  await Promise.all((invalidate ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })));  // việc 2
  await onSuccess?.(data, variables);
},
...
const mutateAsync = useCallback((variables, mutateOptions) => {
  const running = inFlight.current;
  if (running && isSameVariables(running.variables, variables)) return running.promise;      // việc 4
  const promise = baseMutateAsync(variables, mutateOptions).finally(() => { … inFlight.current = null; });
  inFlight.current = { variables, promise };
  return promise;
}, [baseMutateAsync]);
```

| Điểm | Ý nghĩa |
|---|---|
| `inFlight` | Nhớ lần gửi đang chạy |
| `isSameVariables` | So theo tham chiếu, hoặc nội dung JSON khi là dữ liệu thuần; dữ liệu có `File` thì chỉ so tham chiếu |
| Trùng → trả lời hứa cũ | Lần bấm thứ hai **không** gọi API, nhận chung kết quả |
| Khác dữ liệu → chạy song song | Thao tác trên dòng khác vẫn chạy bình thường |

**Vì sao cần dù nút đã có `loading`?** Nút chỉ chuyển sang "đang lưu" **sau một lần vẽ lại** — đủ để cú bấm thứ hai lọt qua.

> ⚠️ **Bẫy đã gặp (29/11/2026):** vì `useAppMutation` **chờ làm mới xong** mới trả, hàm truyền riêng vào `mutate(…, { onSuccess })` có thể **không bao giờ chạy** — TanStack Query bỏ các hàm truyền kèm lần gọi khi thành phần gọi đã bị gỡ. Ca thật: popup *Lập hoá đơn* lập được hoá đơn nhưng không đóng, không báo — danh sách kỳ nạp lại không còn kỳ vừa lập nên biểu mẫu (nơi gọi `mutate`) bị gỡ trước khi kết quả về. Sửa: đặt `useCreateInvoice` ở chính popup (còn sống tới khi đóng) và giữ nguyên danh sách kỳ lúc bấm (`frozenEligible`) tới khi popup đóng hẳn. Lỗi bị che khi chạy e2e (máy chủ giả trễ 30 ms), chỉ lộ khi tăng độ trễ lên 400 ms. 📂 [CreateInvoiceModal.tsx](../../../sflow-frontend/src/features/platform/components/CreateInvoiceModal.tsx)
>
> **Gặp lại (01/12/2026):** nút *Dùng 4 quy trình gợi ý* / *Dùng 3 mẫu đơn gợi ý* nằm trong phần *"chưa có…"* của danh sách — tạo xong danh sách có dữ liệu nên phần đó bị gỡ, hộp báo kết quả không hiện khi máy chậm. Cách sửa thứ hai, gọn hơn khi không cần giữ thành phần: `mutateAsync().then(báo kết quả).catch(() => undefined)` — lời hứa vẫn trả kết quả dù thành phần đã gỡ, còn `modal` lấy từ `App.useApp()` thuộc gốc ứng dụng nên vẫn mở được. 📂 [WorkflowListPage.tsx](../../../sflow-frontend/src/features/workflow/pages/WorkflowListPage.tsx) · [FormListPage.tsx](../../../sflow-frontend/src/features/form-template/pages/FormListPage.tsx)

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant B as Nút Lưu
    participant M as useAppMutation
    participant API as Cổng xxxApi
    U->>B: bấm lần 1
    B->>M: mutate({id:5, name:"A"})
    M->>API: gọi
    U->>B: bấm lần 2 (trước khi nút kịp "đang lưu")
    B->>M: mutate({id:5, name:"A"})
    M-->>B: trùng → trả lại lời hứa cũ, KHÔNG gọi API
    API-->>M: thành công
    M->>M: báo thành công · làm mới khoá · onSuccess
```

📂 Xem code: [lib/query/useAppMutation.ts](../../../sflow-frontend/src/lib/query/useAppMutation.ts)

> 🔗 **Phía backend:** dù giao diện chặn bấm đúp, máy chủ vẫn là lớp bảo vệ cuối: sinh mã đơn qua bảng `code_sequences` có khoá; sửa trên bản đã cũ thì trả **409** và giao diện làm mới mọi truy vấn (chương 06). Từng có lỗi phía backend: gửi đơn đồng thời bị 500 sau 10 s vì bể kết nối quá nhỏ (BE-117) — đã sửa, đo tải k6 sau sửa 0 % lỗi.

### 5. Zustand — hai kho phía trình duyệt

Zustand: một hàm `create()` trả về một **hook** đọc kho. Thành phần đọc bằng *selector* — chỉ vẽ lại khi đúng phần mình đọc thay đổi.

**`useSessionStore`** — phiên đăng nhập:

| Trường | Nghĩa |
|---|---|
| `status` | `unknown` (đang kiểm lúc mở trang) · `anonymous` · `authenticated` |
| `scope`, `tenantCode` | Khu nền tảng hay khu doanh nghiệp; mã doanh nghiệp |
| `user` | id, tên đăng nhập, họ tên, ảnh |
| `permissions`, `isTenantAdmin` | **Tập quyền nhận từ API `me`** (không lấy từ mã đăng nhập) |
| `managedDepartmentIds`, `actingFor` | Đơn vị đang quản lý; uỷ quyền đang có hiệu lực |
| `modules` | Mô-đun bật theo gói: đơn từ, báo cáo, trợ lý |
| `branding` | Logo, màu của doanh nghiệp |
| `mustChangePassword`, `privacyNoticeRequired` | Cờ của lần đăng nhập đầu |

Hai luật:
- **Không** giữ dữ liệu nghiệp vụ (thuộc TanStack Query), **không** gọi API — việc đó ở `sessionActions.ts`. Các hàm ghi kho chỉ `sessionActions.ts` gọi.
- **Không lưu xuống trình duyệt**: tải lại trang thì nạp lại tập quyền từ máy chủ.

**`useUiStore`** — thanh bên thu gọn, menu điện thoại mở, dải báo "dùng máy tính" đã tắt. Cũng bị dọn khi kết thúc phiên.

```tsx
// Đọc nhiều trường, so nông để tránh vẽ lại thừa
const session = useSessionStore(useShallow((s) => ({ status: s.status, scope: s.scope, tenantCode: s.tenantCode })));
// Ngoài React (bộ xử lý lỗi): đọc tức thời
const { scope, tenantCode } = useSessionStore.getState();
```

```mermaid
flowchart LR
    subgraph TQ["TanStack Query — dữ liệu máy chủ"]
        C[("Bộ đệm theo khoá")]
    end
    subgraph ZS["Zustand — trạng thái trình duyệt"]
        S[("sessionStore")]
        UI[("uiStore")]
    end
    SA["sessionActions.ts"] -->|"tải me"| C
    SA -->|"ghi phiên / reset"| S
    SA -->|"reset"| UI
    SA -->|"queryClient.clear()"| C
    P["Trang"] -->|"hook"| C
    P -->|"selector"| S
```

📂 Xem code: [lib/store/](../../../sflow-frontend/src/lib/store)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Đã loại |
|---|---|---|
| TanStack Query cho dữ liệu máy chủ | Bộ đệm, làm mới, phân trang, hỏi vòng có sẵn | Tự viết `useEffect` + `useState` mỗi trang |
| Zustand cho phiên và giao diện | ~30 dòng cho một kho, không cần Provider, đọc được ngoài React | **Redux Toolkit** — thừa: không có trạng thái trình duyệt phức tạp nào biện minh cho lượng mã khuôn mẫu |
| Hỏi vòng thay thời gian thực | Đơn giản, máy chủ không phải giữ kết nối; trễ 60 s chấp nhận được cho thông báo | WebSocket / SSE |
| Phiên không lưu xuống `localStorage` | Tải lại là nạp quyền mới nhất | Lưu tập quyền — người bị gỡ quyền vẫn thấy menu cũ |
| `useAppMutation` bọc chung | Mỗi nút không lặp 4 việc | Mỗi trang tự `useMutation` |

---

## ❓ Hội đồng có thể hỏi

**1. Sao không dùng Redux?**
> Vì ~90 % trạng thái là dữ liệu máy chủ, đã có TanStack Query lo bộ đệm và làm mới. Phần còn lại chỉ là phiên và vài cờ giao diện — Zustand làm trong hai tệp nhỏ. Redux Toolkit thêm nhiều mã khuôn mẫu mà không giải quyết thêm vấn đề gì.

**2. Người khác sửa đơn trong lúc tôi đang xem thì sao?**
> Ba lớp: dữ liệu coi là cũ sau 30 giây; đơn và bảng điều khiển tải lại khi quay lại thẻ; nếu vẫn ghi trên bản cũ, máy chủ trả 409 và giao diện làm mới toàn bộ truy vấn.

**3. Thông báo có thời gian thực không?**
> Không — hỏi vòng 60 giây. Có chủ đích để giữ hạ tầng đơn giản; kho tri thức và khởi tạo doanh nghiệp hỏi nhanh hơn và tự dừng khi xong.

**4. Bấm "Lưu" hai lần có tạo hai bản ghi không?**
> Không. `useAppMutation` nhớ lần gửi đang chạy; lần thứ hai cùng dữ liệu nhận lại chính lời hứa đó, không gọi API. Thao tác ghi cũng không bao giờ tự thử lại.

**5. Đổi doanh nghiệp thì bộ đệm có lẫn dữ liệu không?**
> Không. Bắt đầu phiên mới, đăng xuất và hết phiên đều xoá **toàn bộ** bộ đệm, nên khoá không cần chứa mã doanh nghiệp.

**6. Quyền lưu ở đâu?**
> Trong kho phiên, nhận từ API `me` mỗi lần mở trang; không lưu xuống trình duyệt, không đọc từ mã đăng nhập. Đó chỉ để ẩn / hiện nút cho tiện — quyền thật do máy chủ kiểm.

---

## 📂 Nguồn trong code

- Cấu hình, khoá, thao tác ghi: [lib/query/](../../../sflow-frontend/src/lib/query) (`queryClient.ts`, `queryKeys.ts`, `useAppMutation.ts`)
- Kho phiên, giao diện: [lib/store/](../../../sflow-frontend/src/lib/store)
- Hỏi vòng: [knowledgeQueries.ts](../../../sflow-frontend/src/features/assistant/api/knowledgeQueries.ts), [notificationQueries.ts](../../../sflow-frontend/src/lib/notification/notificationQueries.ts)
