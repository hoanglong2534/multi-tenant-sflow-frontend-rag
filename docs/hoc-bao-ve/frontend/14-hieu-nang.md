# Chương 14 — Hiệu năng

> Ước thời gian học: 45 phút · Mức cần nắm: **trung bình** (hay bị hỏi "trang có nặng không")

## ⚡ Đọc nhanh

- Bản dựng có **263 khối** (chunk); **mỗi trang một khối**, tải lười khi mở, **tải trước** khi bấm liên kết.
- **Gói tải đầu ≈ 383 kB gzip** (đo 28/11/2026); thư viện nặng (jsPDF, Recharts, html2canvas) chỉ tải khi dùng.
- Tách khối thư viện ít đổi để trình duyệt giữ bộ đệm lâu; **cố ý không gom antd** một khối (đã đo: gom làm gói đầu 385 → 499 kB).
- **Tự tải lại một lần** khi tệp mã cũ mất sau mỗi lần phát hành bản mới.
- Tầng dữ liệu: bộ đệm 30 s · giữ trang cũ khi phân trang · tải theo lô · trễ khi gõ.

---

## 📘 Kiến thức nền

### Chia nhỏ mã (code splitting)

Thay vì gói cả ứng dụng thành một tệp JavaScript khổng lồ, công cụ dựng tách thành nhiều **khối**. Trình duyệt chỉ tải khối cần cho màn đang mở; mở màn khác mới tải tiếp.

> 💡 **Ví dụ đời thường:** bộ bách khoa nhiều tập. Bạn chỉ mang theo tập đang đọc, không vác cả tủ sách.

Trong React: `const Page = React.lazy(() => import('./Page'))` + `<Suspense fallback={…}>` hiện khung chờ trong lúc tải.

### Bộ đệm trình duyệt và mã băm trong tên tệp

Vite đặt tên tệp kèm mã băm nội dung (`index-ufxgJ1rA.js`). Nội dung đổi → tên đổi → trình duyệt tải bản mới; không đổi → dùng bản trong bộ đệm. Vì vậy tệp tĩnh được phép giữ lâu.

---

## 🔧 Trong SFLOW

### 1. Số đo bản dựng (`npx vite build`, 28/11/2026)

| Chỉ số | Giá trị |
|---|---|
| Số khối JavaScript | **263** |
| Tệp tải đầu | khối chính 840 kB (**271 kB gzip**) + khối React 175 kB (**58 kB gzip**) + khối dữ liệu 165 kB (**55 kB gzip**) + CSS ≈ 36 kB |
| **Tổng JS tải đầu** | **≈ 383 kB gzip** |
| Khối lớn **không** tải đầu | jsPDF 125 kB gzip · Recharts 106 kB gzip · html2canvas 48 kB gzip — chỉ khi dùng |
| Mã mock trong `dist/` | **0** |

Khối chính còn lớn vì chứa lõi antd và phần khung trang dùng ở mọi màn.

> 💡 **Ví dụ cảm nhận:** nhân viên mở trang đăng nhập rồi danh sách đơn → chỉ tải ~383 kB + khối của hai trang đó. Lần đầu bấm *Xuất PDF* sơ đồ tổ chức mới tải thêm jsPDF + html2canvas (~173 kB) — một lần, sau đó trình duyệt giữ trong bộ đệm.

### 2. Mỗi trang một khối

```ts
// src/routes/lazyPage.ts (rút gọn)
export function lazyPage<M extends object>(loader: () => Promise<M>, exportName: keyof M & string,
                                           namespaces: readonly LazyNamespace[] = []): LazyPage {
  let loading: Promise<M> | null = null;
  const load = () => {
    loading ??= Promise.all([loader(), loadNamespaces(namespaces)])  // mã + bản dịch song song, chỉ một lần
      .then(([module]) => { clearChunkReloadFlag(); return module; })
      .catch((error: unknown) => {
        loading = null;                                            // mất mạng thì lần sau thử lại
        if (isChunkLoadError(error)) reloadOnceForNewVersion();    // tệp cũ mất sau phát hành → tải lại trang
        throw error;
      });
    return loading;
  };
  const component = lazy(async () => ({ default: (await load())[exportName] as ComponentType }));
  return Object.assign(component, { preload: load });             // preload() dùng CHUNG lời hứa với React.lazy
}
```

| Điểm | Vì sao |
|---|---|
| Bọc `React.lazy` | `React.lazy` chỉ nhận xuất mặc định; dự án dùng xuất có tên |
| `loading ??=` | Tải một lần; `preload()` và lúc vẽ dùng chung lời hứa |
| `loading = null` khi lỗi | Mất mạng thì lần sau thử lại được |
| Kèm bản dịch | Trang không bao giờ vẽ khi chưa có chữ (chương 12) |

Mỗi trang được bọc `ErrorBoundary` → `Suspense` với **khung xương** antd trong lúc tải.

📂 Xem code: [routes/lazyPage.ts](../../../sflow-frontend/src/routes/lazyPage.ts) · [routes/screenRoutes.tsx](../../../sflow-frontend/src/routes/screenRoutes.tsx)

### 3. Tải trước khi chuyển màn

Khi bấm liên kết, hàm chuyển màn gọi `preload()` của màn đích và chờ tối đa **400 ms** — ảnh chụp "màn mới" của hiệu ứng chuyển màn là **màn thật**, không phải khung xương (chương 13).

### 4. Tách khối thư viện

```ts
// vite.config.ts
manualChunks: {
  react: ['react', 'react-dom', 'react-router'],
  data: ['@tanstack/react-query', 'axios', 'zustand', 'i18next', 'react-i18next'],
},
```

Thư viện ít đổi nằm khối riêng → phát hành bản mới mà không đổi thư viện thì trình duyệt **giữ nguyên bộ đệm** của hai khối này.

**antd cố ý không gom một khối:** gom thì mọi thành phần antd của mọi màn (bảng, lịch chọn ngày…) đều vào gói tải đầu — **đo được 385 → 499 kB gzip**. Để Rollup tự tách theo chỗ dùng.

📂 Xem code: [vite.config.ts](../../../sflow-frontend/vite.config.ts)

### 5. Thư viện nặng tải lười khi dùng

| Thư viện | Khi nào tải |
|---|---|
| html2canvas, jsPDF | Bấm Xuất PNG / PDF |
| write-excel-file | Bấm xuất Excel ở trình duyệt |
| Motion | Có thành phần chuyển động đầu tiên |
| Recharts | Chỉ trong gói của trang có biểu đồ |
| Bộ mock | Lần gọi API đầu (chỉ chế độ mock) |
| Bản dịch nhóm chức năng, tiếng Anh | Cùng mã trang |

### 6. Tự tải lại khi tệp mã cũ mất sau phát hành

> 💡 **Tình huống:** người dùng mở ứng dụng từ sáng; trưa nhóm phát hành bản mới, tệp `TicketReportPage-abc.js` cũ không còn trên máy chủ; người dùng bấm sang Báo cáo → lỗi *"Failed to fetch dynamically imported module"*. `React.lazy` giữ mãi lỗi đó → trang trắng mãi nếu không xử lý.

```mermaid
flowchart TD
    E["Tải mã trang hỏng"] --> C{"Là lỗi tải khối mã?"}
    C -->|"không"| T["ErrorBoundary hiện 'Không tải được dữ liệu'"]
    C -->|"có"| O{"Mất mạng? Đang rời trang?<br/>Đã tải lại 1 lần?"}
    O -->|"có"| T
    O -->|"không"| R["đánh dấu ở sessionStorage<br/>tải lại trang"]
    R --> OK["tải mã thành công → xoá dấu"]
```

- Chỉ tải lại **một lần** (dấu ở `sessionStorage`) — tệp hỏng thật thì không lặp vô hạn.
- Không tải lại khi mất mạng hoặc đang rời trang (Firefox huỷ tải dở khi rời trang và báo đúng lỗi này — đã gặp khi chạy với máy chủ thật).
- nginx trả **404** cho tệp `.js` không còn — trả `index.html` thì trình duyệt báo lỗi khác loại, không nhận ra được (chương 17).

📂 Xem code: [utils/route/chunkLoadError.ts](../../../sflow-frontend/src/utils/route/chunkLoadError.ts)

### 7. Tầng dữ liệu

| Kỹ thuật | Tác dụng |
|---|---|
| Bộ đệm 30 giây | Mở lại màn trong 30 s không gọi máy chủ |
| Giữ trang cũ khi chuyển trang bảng | Không nháy trắng |
| Hỏi vòng có điều kiện | Chỉ hỏi khi có việc đang chạy |
| Tải theo lô | Tin nhắn trợ lý 50 tin / lô; danh sách trên điện thoại 20 / lô, **cuộn để tải thêm** (mốc cách đáy 200 px) |
| Trễ khi gõ | Xem trước đường đi của đơn chỉ hỏi khi ngừng gõ 400 ms; ô chọn nhân viên 400 ms |
| Phân trang ở máy chủ | Chỉ tải một trang, bộ lọc trên địa chỉ trang |
| Biểu mẫu > 15 trường chia khối gập | Ít ô vẽ một lúc |

> 🔗 **Phía backend:** đo tải bản chạy thật `sflow.io.vn` bằng **k6**: **50 người dùng ảo**, 13 điểm cuối đọc của 6 màn, 6 phút → **p95 144 ms**, 0 % lỗi / ~18.000 yêu cầu (chỉ tiêu < 2 s). Thao tác ghi (5 người ảo gửi đơn + duyệt): **0 % lỗi**, p95 gửi đơn ~250 ms — sau khi backend sửa bể kết nối quá nhỏ làm gửi đồng thời bị 500 (BE-117). Kịch bản k6 chạy ở máy phát triển, không nằm trong repo.

### 8. Lần vẽ đầu

- Phông Inter **tự lưu**, chia theo dải ký tự, `font-display: swap` (chữ hiện ngay bằng phông dự phòng, đổi sang Inter khi tải xong).
- Màn chờ khởi động chỉ hiện sau 300 ms và giữ tối thiểu 400 ms — mạng nhanh thì không thấy nháy.
- Bài học Lighthouse: màn đầu đi lên từ `opacity: 0` khiến trình duyệt không ghi được *lần vẽ nội dung đầu tiên* — lần vẽ đầu phải hiện ngay.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Mỗi trang một khối | 64 trang, mỗi phiên chỉ mở vài trang | Một gói duy nhất |
| Không gom antd | Gom làm gói đầu 385 → 499 kB gzip | Gom antd một khối |
| Tải trước khi bấm | Hiệu ứng chuyển màn chụp màn thật | Chỉ tải khi gắn |
| Tự tải lại một lần | Sửa được lỗi phổ biến sau phát hành mà không lặp vô hạn | Bắt người dùng tự F5 |
| Thư viện xuất tệp nạp lười | ~170 kB gzip chỉ tải khi bấm Xuất | Import tĩnh |

---

## ❓ Hội đồng có thể hỏi

**1. Gói tải đầu nặng bao nhiêu?**
> Khoảng **383 kB** JavaScript nén gzip — khối chính 271 kB, khối React 58 kB, khối dữ liệu 55 kB — cộng 36 kB CSS. Bản dựng có 263 khối; thư viện nặng chỉ tải khi dùng.

**2. Em tối ưu hiệu năng thế nào?**
> Mỗi trang một khối tải lười, tải trước khi bấm; tách thư viện ít đổi để giữ bộ đệm; thư viện xuất tệp, biểu đồ, chuyển động nạp lười; dữ liệu có bộ đệm 30 s, giữ trang cũ khi phân trang, tải theo lô, trễ khi gõ.

**3. Phát hành bản mới thì người đang mở trang cũ có bị lỗi không?**
> Không bị kẹt: khi tải mã một trang hỏng vì tệp cũ đã mất, giao diện tải lại cả trang **một lần** để nhận danh sách tệp mới. Có dấu chống lặp vô hạn, và không tải lại khi mất mạng.

**4. Vì sao không gom hết antd vào một khối?**
> Đã đo: gom làm gói tải đầu tăng 385 → 499 kB gzip vì kéo cả thành phần của những màn chưa mở.

**5. Hệ thống chịu được bao nhiêu người dùng?**
> Đo trên bản chạy thật: 50 người dùng ảo đọc đồng thời, p95 144 ms, 0 % lỗi; thao tác ghi mức nhỏ 0 % lỗi. Chưa đo ở mức ≥ 10 doanh nghiệp hoạt động cùng lúc vì cụm chỉ có một doanh nghiệp thật — nói thẳng là giới hạn của phép đo.

---

## 📂 Nguồn trong code

- Tải lười, tải trước: [routes/lazyPage.ts](../../../sflow-frontend/src/routes/lazyPage.ts), [routes/index.tsx](../../../sflow-frontend/src/routes/index.tsx)
- Tự tải lại: [utils/route/chunkLoadError.ts](../../../sflow-frontend/src/utils/route/chunkLoadError.ts)
- Tách khối: [vite.config.ts](../../../sflow-frontend/vite.config.ts)
- Thư viện nạp lười: [lib/export/](../../../sflow-frontend/src/lib/export), [components/motion/MotionScope.tsx](../../../sflow-frontend/src/components/motion/MotionScope.tsx)
- Tải theo lô, trễ khi gõ: [hooks/](../../../sflow-frontend/src/hooks)
