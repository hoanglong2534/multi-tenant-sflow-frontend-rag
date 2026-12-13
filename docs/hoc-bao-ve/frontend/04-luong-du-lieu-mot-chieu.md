# Chương 04 — Luồng dữ liệu một chiều và mẫu Cổng – Bộ điều hợp

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **bắt buộc — chương quan trọng nhất về kiến trúc giao diện**

## ⚡ Đọc nhanh

- Mọi lời gọi máy chủ đi đúng **4 tầng một chiều**: **Trang → Hook → Cổng → Bộ điều hợp**. Tầng trên gọi tầng dưới, không bao giờ ngược lại.
- **Cổng** (`xxxApi.ts`) là một `interface`; có **hai bộ điều hợp**: bộ HTTP gọi máy chủ thật, bộ mock chạy máy chủ giả ngay trong trình duyệt.
- Chọn mock hay thật ở **một chỗ duy nhất** — hàm `selectAdapter` đọc biến `VITE_API_MODE`.
- Bản dựng thật **không chứa một dòng mock nào**; ESLint chặn mọi đường tắt (trang gọi thẳng axios, trang đọc mock…).
- Ví dụ xuyên suốt: trang **Nhật ký hoạt động** — `AuditLogPage` → `useAuditLogs` → `auditApi` → `auditHttpApi` / `auditMockApi`.

---

## 📘 Kiến thức nền

### Luồng một chiều

Dữ liệu chỉ chảy theo một hướng qua các tầng; tầng trên gọi tầng dưới, tầng dưới không gọi ngược lên. Lỗi ở đâu thì biết ngay tầng nào chịu trách nhiệm.

> 💡 **Ví dụ đời thường:** gọi món ở nhà hàng. Khách (trang) → bồi bàn (hook) → quầy gọi món (cổng) → bếp thật hoặc bếp tập (bộ điều hợp). Khách không chạy vào bếp; bếp không chạy ra hỏi khách.

### Cổng – Bộ điều hợp (Ports & Adapters, kiến trúc lục giác)

- **Cổng** (port) là một **giao diện** — danh sách hàm cùng kiểu tham số / kết quả.
- **Bộ điều hợp** (adapter) là **một cách hiện thực** cổng đó.
- Phần còn lại của ứng dụng chỉ biết cổng; đổi bộ điều hợp không phải sửa chỗ nào khác.

> 💡 **Ví dụ đời thường:** ổ cắm điện chuẩn hai chấu (cổng). Cắm quạt hay cắm sạc (bộ điều hợp) đều được; ổ cắm không cần biết.

Trong SFLOW mỗi nghiệp vụ có một cổng `xxxApi.ts` với **hai** bộ điều hợp:
- `xxxHttpApi.ts` — gọi máy chủ thật qua Axios;
- `src/testing/mocks/xxxMockApi.ts` — máy chủ giả trong trình duyệt.

**Lợi ích đo được:** giao diện làm song song khi backend chưa xong; e2e chạy không cần backend; demo không cần mạng; bản dựng thật không chứa mock.

---

## 🔧 Trong SFLOW

### 1. Bốn tầng

```mermaid
flowchart TD
    P["① Trang<br/>features/&lt;f&gt;/pages/XxxPage.tsx<br/>vẽ giao diện, không biết API"] --> Q
    Q["② Hook dữ liệu<br/>features/&lt;f&gt;/api/xxxQueries.ts<br/>useQuery / useAppMutation"] --> G
    G["③ Cổng<br/>features/&lt;f&gt;/api/xxxApi.ts<br/>interface + selectAdapter(...)"] -->|"http"| H
    G -->|"mock"| MK
    H["④a Bộ HTTP<br/>xxxHttpApi.ts → lib/api/http.ts → Axios"] --> NET(("/api/..."))
    MK["④b Bộ mock<br/>testing/mocks/xxxMockApi.ts<br/>kiểm quyền, luật nghiệp vụ, dữ liệu giả"]
```

| Tầng | Được biết | Không được biết (ESLint chặn) |
|---|---|---|
| Trang | hook, thành phần dùng chung | axios, `*HttpApi`, `*MockApi`, `@/testing`, biến môi trường |
| Hook | cổng, khoá bộ đệm, `useAppMutation` | đang chạy mock hay http |
| Cổng | hai bộ điều hợp, `selectAdapter` | — |
| Bộ HTTP | `lib/api/http.ts`, bảng đường dẫn | giao diện |
| Bộ mock | `api/` và `types/` của nghiệp vụ, `testing/mocks/*` | trang, thành phần, hook |

> 💡 **Ví dụ ESLint bắt lỗi:** viết `import axios from 'axios'` trong `AuditLogPage.tsx` → `npx eslint .` báo *"'axios' import is restricted from being used…"*, lệnh kiểm đỏ.

📂 Xem code: [eslint.config.js](../../../sflow-frontend/eslint.config.js) · [features/](../../../sflow-frontend/src/features)

### 2. Trái tim: `selectAdapter`

```ts
// src/lib/api/selectAdapter.ts
export function selectAdapter<T extends object>(httpAdapter: T, loadMockAdapter: () => Promise<T>): T {
  if (env.apiMode === 'http') return httpAdapter;

  let pending: Promise<T> | null = null;
  const load = () => (pending ??= loadMockAdapter());

  return new Proxy({} as T, {
    get(_target, property) {
      if (property === 'then') return undefined;
      return async (...args: unknown[]) => {
        const adapter = await load();
        const method = adapter[property as keyof T];
        if (typeof method !== 'function') {
          throw new Error(`Bộ điều hợp mock chưa có phương thức ${String(property)}`);
        }
        return (method as (...callArgs: unknown[]) => unknown).apply(adapter, args);
      };
    },
  });
}
```

| Dòng | Ý nghĩa |
|---|---|
| `if (env.apiMode === 'http') return httpAdapter` | Chế độ thật: trả thẳng bộ HTTP, không có gì thêm |
| `pending ??= loadMockAdapter()` | Chỉ nạp bộ mock **một lần**, ở lần gọi đầu |
| `new Proxy({} as T, { get … })` | Một "vỏ" giả dạng cổng — gọi `auditApi.listAuditLogs(q)` thì `get` chặn lại tên `listAuditLogs` |
| `property === 'then'` → `undefined` | Để ai lỡ `await cổng` không bị nhầm là Promise mà treo |
| `await load()` rồi `.apply(adapter, args)` | Nạp lười bộ mock bằng `import()`, rồi gọi đúng phương thức |
| `throw new Error(...)` | Bộ mock thiếu hàm → báo rõ tên hàm thiếu |

Giải nghĩa thêm:
- **`Proxy`** là tính năng JavaScript cho phép "đứng chắn" mọi lần đọc thuộc tính của một đối tượng.
- **`import()` động** tách bộ mock thành khối riêng; chế độ http không bao giờ tải nó, còn bản dựng http thì plugin `excludeMocks` của Vite biến nó thành mô-đun rỗng.
- `selectAdapter` trả **cùng kiểu `T`**, nên phía gọi không phân biệt được.

📂 Xem code: [lib/api/selectAdapter.ts](../../../sflow-frontend/src/lib/api/selectAdapter.ts) · [vite.config.ts](../../../sflow-frontend/vite.config.ts) (plugin `excludeMocks`)

### 3. Lần theo một ví dụ thật — trang Nhật ký hoạt động

> 💡 **Tình huống:** quản trị doanh nghiệp mở *Nhật ký hoạt động* (`/t/minhlong/audit-logs`), chọn lọc loại thao tác *"Đổi quyền của vai trò"*.

**① Trang** — đọc bộ lọc từ địa chỉ trang, gọi hook:

```tsx
// src/features/common/pages/AuditLogPage.tsx (rút gọn)
const params = useTableParams(FILTERS, { defaults });          // bộ lọc, trang, cỡ trang lấy từ địa chỉ trang
const filter: AuditLogFilter = { from, to, actorUserId: actorId, action: actions };
const logs = useAuditLogs({ ...filter, page: params.page, size: params.size }, rangeValid);
<ExportButton disabled={!rangeValid} onExport={() => exportAuditLogs(filter)} />
```

**② Hook** — bọc TanStack Query:

```ts
// src/features/common/api/auditQueries.ts
export function useAuditLogs(query: AuditLogQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.audit.list(query),        // ['audit', 'list', query] — bộ lọc đổi là khoá đổi
    queryFn: () => auditApi.listAuditLogs(query), // gọi cổng
    enabled,                                      // khoảng ngày sai thì không gọi máy chủ
    placeholderData: keepPreviousData,            // chuyển trang vẫn giữ bảng cũ trong lúc tải
    meta: { errorMode: 'inline' },                // trang tự hiện lỗi tại chỗ (chương 06)
  });
}
```

**③ Cổng** — khai giao diện và chọn bộ điều hợp:

```ts
// src/features/common/api/auditApi.ts
export interface AuditApi {
  listAuditLogs(query: AuditLogQuery): Promise<Page<AuditLogRow>>;
  exportAuditLogs(filter: AuditLogFilter): Promise<DownloadedFile>;
}
export const auditApi = selectAdapter<AuditApi>(
  auditHttpApi,
  () => import('@/testing/mocks/auditMockApi').then((m) => m.auditMockApi),
);
```

**④a Bộ HTTP** — gọi máy chủ:

```ts
// src/features/common/api/auditHttpApi.ts
listAuditLogs: ({ page, size, ...filter }) =>
  http.getPage<AuditLogRow>('EP-02-01', apiPaths.tenantDirect('/audit-logs'), {   // mã điểm cuối để gỡ lỗi
    params: toPageParams({ page, size, sort: ['createdAt,desc'] }, filterParams(filter)),
  }),
```

`http.getPage` gửi qua `apiClient`, bóc khung phản hồi `{ success, data, meta, error }`, chuẩn hoá về `{ items, meta }` và **chịu được ba kiểu backend trả lệch** (bọc hai lớp, `data: null`, thiếu `meta`) — hàm `normalizePage`.

**④b Bộ mock** — mô phỏng hành vi máy chủ:

```ts
// src/testing/mocks/auditMockApi.ts
async listAuditLogs({ page, size, ...filter }) {
  await delay();                                          // giả độ trễ mạng (mặc định 400 ms)
  const { db, user } = tenantSession('EP-02-01');         // kiểm mã đăng nhập, lấy vùng dữ liệu doanh nghiệp
  requirePermission('EP-02-01', db, user, 'AUDIT_VIEW');  // thiếu quyền → ném AppError 403 như máy chủ thật
  const rows = filterRows('EP-02-01', db, filter).map((row) => toRow(db, row));
  return paginate('EP-02-01', rows, { page, size }, {}, null);
},
```

> 💡 **Ví dụ yêu cầu / phản hồi thật:**
> ```text
> GET /api/audit-logs?page=0&size=20&sort=createdAt,desc&action=PERMISSION_CHANGE
> Authorization: Bearer eyJhbGciOiJIUzI1NiJ9…
> Accept-Language: vi
> ```
> ```json
> {"success": true,
>  "data": [{"id": 512, "createdAt": "2026-11-28T02:12:44Z", "actor": {"id": 1, "fullName": "Nguyễn Văn An"},
>            "action": "PERMISSION_CHANGE", "targetType": "ROLE", "targetId": "4", "targetLabel": "Trưởng phòng",
>            "detail": "Thêm quyền AUDIT_VIEW", "ipAddress": "113.161.0.12"}],
>  "meta": {"page": 0, "size": 20, "totalElements": 37, "totalPages": 2}, "error": null}
> ```

> 🔗 **Phía backend:** Traefik đưa `/api/audit-logs` tới **org-service**. Bộ lọc `TenantFilter` của `libs/common` lấy mã doanh nghiệp từ claim `tenant` trong JWT, trỏ kết nối vào **CSDL của doanh nghiệp đó**, rồi controller kiểm quyền `AUDIT_VIEW` (tra qua bộ đệm Redis) và đọc bảng `tenant_audit_logs`. Khung phản hồi bốn khoá dựng bằng `ApiResponse`. 📂 [TenantFilter.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/tenancy/TenantFilter.java>) · [ApiResponse.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/response/ApiResponse.java>)

### 4. Toàn bộ vòng đi – về

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant P as AuditLogPage
    participant Q as useAuditLogs (TanStack Query)
    participant G as auditApi (cổng)
    participant H as auditHttpApi → http.getPage
    participant AX as apiClient + bộ chặn
    participant S as org-service /api/audit-logs
    U->>P: chọn bộ lọc "Đổi quyền của vai trò"
    P->>P: ghi bộ lọc lên địa chỉ trang → vẽ lại
    P->>Q: useAuditLogs({...filter, page, size})
    Q->>Q: khoá ['audit','list',query] chưa có trong bộ đệm
    Q->>G: listAuditLogs(query)
    G->>H: (chế độ http) gọi thẳng
    H->>AX: GET /api/audit-logs?…
    AX->>AX: gắn Authorization, Accept-Language
    AX->>S: HTTPS qua Cloudflare + Traefik
    S-->>AX: 200 { success, data:[…], meta }
    AX-->>H: phản hồi
    H-->>Q: { items, meta }
    Q-->>P: logs.data → bảng vẽ lại
    Note over AX,Q: Nếu lỗi: bộ chặn đổi thành AppError → QueryCache.onError → errorHandler (chương 06)
```

### 5. Chiều ghi: `useAppMutation`

Thao tác ghi đi đúng bốn tầng ấy, chỉ khác tầng hook dùng `useAppMutation` (chương 05):

```ts
// mẫu chung trong các tệp xxxQueries.ts
useAppMutation({
  mutationFn: (input) => xxxApi.update(input),   // gọi cổng
  successCode: 'MSG-xx',                         // câu báo thành công
  invalidate: [queryKeys.xxx.all],               // làm mới bộ đệm liên quan
});
```

### 6. Khuôn cho mọi nghiệp vụ

Trong `features/*/api/` có **31 cổng** `xxxApi.ts`, cổng nào cũng có `xxxHttpApi.ts` đi kèm và một bộ mock ở `src/testing/mocks/`. Có **17 tệp** `xxxQueries.ts` — một tệp hook có thể phục vụ vài cổng cùng nghiệp vụ. Cổng dùng chung nhiều nghiệp vụ nằm ở `src/lib/` (danh bạ người dùng, thông báo, phiên) và cũng theo khuôn này.

📂 Xem code: [lib/api/](../../../sflow-frontend/src/lib/api) · [testing/mocks/](../../../sflow-frontend/src/testing/mocks)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Cổng + hai bộ điều hợp | Đổi mock ↔ thật ở **một chỗ** | Gọi `axios` thẳng trong trang + chặn mạng để giả lập |
| `selectAdapter` một chỗ | Không tệp nào khác phải hỏi đang chạy chế độ nào | Mỗi cổng tự `if (mock) … else …` — lặp 30+ lần |
| Nạp mock bằng `import()` | Chế độ http không tải mã mock; bản dựng loại hẳn | Import tĩnh — mock luôn nằm trong gói |
| Hook bọc TanStack Query | Trang không viết `try/catch`, không tự giữ bộ đệm | `useEffect` + `useState` tự gọi API mỗi trang |
| Mã điểm cuối `EP-xx-yy` đi kèm lời gọi | Lỗi biết từ điểm cuối nào; nhận ra điểm cuối đăng nhập để báo lỗi tại chỗ | Chỉ có URL — khó nhóm |

Phía máy chủ **không** áp Cổng – Bộ điều hợp cho mọi thứ; còn ở giao diện, mẫu này áp cho **mọi** lời gọi API vì nhu cầu đổi mock ↔ thật là thật và thường xuyên.

---

## ❓ Hội đồng có thể hỏi

**1. Vẽ luồng dữ liệu một màn hình của em.**
> Trang gọi hook trong `xxxQueries.ts`; hook dùng TanStack Query gọi cổng `xxxApi`; cổng do `selectAdapter` chọn bộ HTTP hoặc bộ mock. Bộ HTTP đi qua `lib/api/http.ts` → `apiClient` có bộ chặn. Kết quả về bộ đệm của TanStack Query, trang vẽ lại. Ví dụ: `AuditLogPage` → `useAuditLogs` → `auditApi` → `auditHttpApi`.

**2. Cổng – Bộ điều hợp ở đây cụ thể là gì?**
> Cổng là `interface AuditApi` khai hai hàm. Hai bộ điều hợp `auditHttpApi` và `auditMockApi` cùng hiện thực interface đó; TypeScript ép hai bộ khớp nhau. `selectAdapter` chọn một trong hai theo biến môi trường.

**3. `Proxy` trong `selectAdapter` để làm gì?**
> Trả về ngay một đối tượng "giả dạng" cổng mà chưa phải tải mã mock. Lần gọi đầu mới `import()` bộ mock, các lần sau dùng lại. Dòng `property === 'then'` để đối tượng không bị nhầm là Promise.

**4. Sao không gọi API trong `useEffect`?**
> Phải tự lo trạng thái tải, lỗi, huỷ khi rời trang, bộ đệm, chống gọi trùng, làm mới sau khi ghi. TanStack Query làm sẵn tất cả; dự án chỉ bọc thêm cấu hình chung.

**5. Bộ mock có giống máy chủ thật không, hay chỉ trả dữ liệu cứng?**
> Mô phỏng hành vi: kiểm mã đăng nhập, kiểm quyền (→ 403), kiểm dữ liệu (400), phân trang, và ném đúng kiểu `AppError` như đường HTTP. Nhờ vậy mọi nhánh lỗi của giao diện chạy được khi chưa có backend.

**6. Lỡ backend đổi khuôn phản hồi thì sửa ở đâu?**
> Chỉ ở tầng bộ HTTP (`xxxHttpApi.ts` hoặc `lib/api/http.ts` cho lỗi chung) — trang, hook không đổi. `normalizePage` đã chịu sẵn ba kiểu lệch hay gặp của backend.

---

## 📂 Nguồn trong code

- Chọn bộ điều hợp, lớp HTTP: [lib/api/selectAdapter.ts](../../../sflow-frontend/src/lib/api/selectAdapter.ts), [lib/api/http.ts](../../../sflow-frontend/src/lib/api/http.ts)
- Ví dụ Nhật ký hoạt động: [features/common/pages/AuditLogPage.tsx](../../../sflow-frontend/src/features/common/pages/AuditLogPage.tsx), [features/common/api/](../../../sflow-frontend/src/features/common/api)
- Bộ mock: [testing/mocks/auditMockApi.ts](../../../sflow-frontend/src/testing/mocks/auditMockApi.ts)
- Khoá bộ đệm: [lib/query/queryKeys.ts](../../../sflow-frontend/src/lib/query/queryKeys.ts)
