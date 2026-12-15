# Chương 12 — Đa ngôn ngữ (i18n)

> Ước thời gian học: 45 phút · Mức cần nắm: **trung bình**

## ⚡ Đọc nhanh

- Giao diện viết **khoá** (`t('list.tabs.mine')`), mỗi ngôn ngữ một bộ tệp JSON khoá → câu. Hai ngôn ngữ: **vi, en**, cùng khoá và cùng tham số.
- **10 tệp mỗi ngôn ngữ** (không gian tên — namespace); chỉ **3 tệp tiếng Việt nạp sẵn** (khung trang, đăng nhập, thông báo), phần còn lại **tải lười cùng mã trang**.
- Bản dịch tải **song song** với mã trang → trang không bao giờ hiện khoá thô.
- Đổi ngôn ngữ **không tải lại trang**; người dùng doanh nghiệp lưu vào **hồ sơ** (thư gửi theo ngôn ngữ người nhận), người khác lưu ở trình duyệt.
- Chỉ dịch **giao diện, thư, câu báo** — **không** dịch nội dung doanh nghiệp tự nhập.

---

## 📘 Kiến thức nền

### i18n (internationalization)

Không viết chữ thẳng trong mã (`<h1>Danh sách đơn</h1>`) mà viết **khoá** (`t('list.tabs.mine')`); mỗi ngôn ngữ một tệp JSON ánh xạ khoá → câu. Đổi ngôn ngữ = đổi tệp đang dùng.

> 💡 **Ví dụ đời thường:** thực đơn song ngữ. Mỗi món có số (khoá); khách chọn tiếng nào thì nhân viên đưa bản thực đơn tiếng đó — món ăn (giao diện) không đổi.

> 💡 **Ví dụ tệp dịch:**
> ```json
> // src/locales/vi/f_ticket.json             // src/locales/en/f_ticket.json
> { "list": { "create": "Tạo đơn mới",          { "list": { "create": "New request",
>             "tabs": { "mine": "Đơn tôi gửi" } } }          "tabs": { "mine": "Sent by me" } } }
> ```
> Mã viết `t('list.tabs.mine')` → tiếng Việt hiện *"Đơn tôi gửi"*, tiếng Anh hiện *"Sent by me"*.

**Không gian tên** (namespace): chia bản dịch thành nhiều tệp theo nhóm để không phải tải tất cả một lúc.

---

## 🔧 Trong SFLOW

### 1. Mười tệp mỗi ngôn ngữ

`common` · `a_platform` · `b_auth` · `c_org` · `d_form` · `e_workflow` · `f_ticket` · `g_notify` · `h_report` · `i_assistant` — tổng 10 tệp tiếng Việt ≈ 211 KB.

| Loại | Tệp | Khi nào tải |
|---|---|---|
| **Nạp sẵn** | `vi/common`, `vi/b_auth`, `vi/g_notify` | Gộp vào bản dựng — khung trang, màn đăng nhập, chuông thông báo cần ngay |
| **Tải lười** | 7 tệp nhóm chức năng tiếng Việt + **toàn bộ** 10 tệp tiếng Anh | Cùng lúc với mã của trang cần tới |

Tên mọi màn (`screens.<mã>`) và câu báo (`msg.<mã>`) nằm ở `common` vì menu và thông báo cần ngay.

📂 Xem code: [locales/](../../../sflow-frontend/src/locales)

### 2. Tải lười bằng `import.meta.glob`

```ts
// src/lib/i18n/i18n.ts (rút gọn)
const LAZY_BUNDLES = import.meta.glob<Record<string, unknown>>(
  ['/src/locales/*/*.json', '!/src/locales/vi/common.json', '!/src/locales/vi/b_auth.json', '!/src/locales/vi/g_notify.json'],
  { import: 'default' },
);

function loadBundle(language: Language, namespace: string): Promise<void> {
  if (i18next.hasResourceBundle(language, namespace)) return Promise.resolve();   // đã có thì thôi
  const pending = pendingLoads.get(`${language}/${namespace}`);
  if (pending) return pending;                                                    // đang tải dở thì chờ chung
  const loader = LAZY_BUNDLES[`/src/locales/${language}/${namespace}.json`];
  const load = loader()
    .then((data) => { i18next.addResourceBundle(language, namespace, data, true, true); })  // cắm vào i18next lúc chạy
    .finally(() => pendingLoads.delete(`${language}/${namespace}`));
  pendingLoads.set(`${language}/${namespace}`, load);
  return load;
}
```

| Điểm | Ý nghĩa |
|---|---|
| `import.meta.glob` | Tính năng của **Vite**: lúc dựng liệt kê mọi tệp khớp mẫu, sinh cho mỗi tệp một hàm `() => import('…')` → mỗi tệp một khối riêng |
| `!…` | Loại ba tệp đã gộp sẵn |
| `pendingLoads` | Hai trang cùng cần một tệp thì chỉ tải một lần |
| `addResourceBundle` | Thêm bản dịch vào i18next lúc chạy |

📂 Xem code: [lib/i18n/i18n.ts](../../../sflow-frontend/src/lib/i18n/i18n.ts)

### 3. Trang tải bản dịch cùng lúc với mã

```ts
// src/routes/pageRegistry.ts (trích)
const NS = {
  ticket: ['f_ticket'],
  // Bảng điều khiển và báo cáo mượn nhãn trạng thái của doanh nghiệp, hoá đơn và đơn từ
  report: ['h_report', 'a_platform', 'f_ticket'],
  …
} as const satisfies Record<string, readonly LazyNamespace[]>;

'SCR-59': lazyPage(() => import('@/features/report/pages/TicketReportPage'), 'TicketReportPage', NS.report),

// src/routes/lazyPage.ts
loading ??= Promise.all([loader(), loadNamespaces(namespaces)])   // mã trang + bản dịch tải SONG SONG
```

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant R as Router
    participant LP as lazyPage
    participant V as Vite (khối riêng)
    participant I as i18next
    U->>R: mở /t/minhlong/reports/tickets
    R->>LP: preload()
    par
        LP->>V: tải mã TicketReportPage
    and
        LP->>V: tải vi/h_report, vi/a_platform, vi/f_ticket
        V-->>I: addResourceBundle(...)
    end
    LP-->>R: cả hai xong → vẽ trang (đã có chữ)
```

Trang dùng chữ của nhóm khác mà quên khai trong `NS` thì hiện **khoá thô** (ví dụ `list.title`) — script kiểm bản dịch soát lỗi này.

📂 Xem code: [routes/pageRegistry.ts](../../../sflow-frontend/src/routes/pageRegistry.ts) · [routes/lazyPage.ts](../../../sflow-frontend/src/routes/lazyPage.ts)

### 4. Đổi ngôn ngữ không tải lại trang

```ts
// src/lib/i18n/languageSync.ts — changeLanguage (rút gọn)
await loadLanguage(language);            // tải bản dịch của mọi không gian tên đã mở TRƯỚC khi đổi
await applyLanguage(language);           // i18n.changeLanguage + <html lang> + kho phiên
if (scope === 'TENANT') {
  try {
    await sessionApi.updateLanguage(language);   // lưu hồ sơ — vì thư gửi theo ngôn ngữ NGƯỜI NHẬN
  } catch (error) {
    await applyLanguage(previous);               // lưu hỏng thì quay về ngôn ngữ cũ
    throw error;
  }
} else {
  writeBrowserLanguage(language);                // quản trị nền tảng, khách: lưu ở trình duyệt
}
```

| Điểm | Vì sao |
|---|---|
| Tải trước khi đổi | Đổi thẳng qua i18next khi tiếng Anh chưa tải → giao diện hiện khoá thô. ESLint **cấm** gọi thẳng `i18next.changeLanguage` ngoài hàm này |
| Lưu hồ sơ (doanh nghiệp) | Thư báo đơn được duyệt gửi theo ngôn ngữ người nhận |
| Lưu hỏng thì quay lại | Giao diện không lệch với hồ sơ |
| antd + dayjs đổi theo | Lịch chọn ngày hiện tên tháng đúng tiếng |
| Gửi `Accept-Language` | Máy chủ trả câu báo đúng ngôn ngữ |

**Ngôn ngữ ban đầu:** người dùng doanh nghiệp → ngôn ngữ trong hồ sơ; quản trị nền tảng và khách → lựa chọn lưu ở trình duyệt; màn đăng nhập doanh nghiệp chưa từng chọn → ngôn ngữ mặc định của doanh nghiệp; cuối cùng tiếng Việt.

> 💡 **Ví dụ:** Trưởng phòng chọn English ở thanh trên → giao diện đổi ngay, không tải lại; máy chủ lưu `language = en`. Nhân viên (dùng tiếng Việt) gửi đơn cho Trưởng phòng → thư báo *"New request waiting for your approval"* bằng tiếng Anh; nhân viên nhận thư *"Đơn của bạn đã được duyệt"* bằng tiếng Việt.

> 🔗 **Phía backend:** `PUT /api/t/profile/language` ở `auth-service` lưu ngôn ngữ vào hồ sơ người dùng (CSDL doanh nghiệp). Thư và thông báo do máy chủ dựng theo ngôn ngữ của **người nhận** (BR-69); câu báo lỗi theo `Accept-Language` của yêu cầu.

📂 Xem code: [lib/i18n/languageSync.ts](../../../sflow-frontend/src/lib/i18n/languageSync.ts) · [lib/i18n/antdLocale.ts](../../../sflow-frontend/src/lib/i18n/antdLocale.ts)

### 5. Chữ có định dạng và bộ định dạng tự viết

- Mẫu câu có `<b>…</b>` dựng bằng `<Trans components={{ b: <strong/>, i: <em/> }}>` — **không** chèn HTML (chương 15).
- Bộ định dạng tự viết `{{tenGoi, goi}}` thêm chữ "Gói" trước tên gói khi tên chưa có: *"Doanh nghiệp"* hiện thành *"Gói Doanh nghiệp"*, còn *"Gói Tiêu chuẩn"* giữ nguyên, không thành *"Gói Gói Tiêu chuẩn"*. Tiếng Anh giữ nguyên tên. 📂 [utils/text/packageName.ts](../../../sflow-frontend/src/utils/text/packageName.ts)

### 6. Kiểm soát chất lượng bản dịch

Script kiểm nội bộ soát: vi / en **cùng khoá và cùng tham số**; khoá dùng trong mã có trong tệp dịch; mỗi nghiệp vụ chỉ dùng không gian tên đã khai. Script này chạy ở máy phát triển, không nằm trong repo.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| react-i18next | Chuẩn phổ biến cho React; chia không gian tên theo phân hệ để hai người sửa song song không đụng nhau | Không có ứng viên đáng kể |
| Chia 10 tệp, nạp sẵn 3 | Gói tải đầu nhẹ; trang chỉ tải chữ nó cần | Một tệp lớn mỗi ngôn ngữ — gói đầu nặng |
| Tải bản dịch song song với mã | Không bao giờ hiện khoá thô | Tải sau khi trang vẽ — nháy khoá thô |
| Lưu ngôn ngữ vào hồ sơ | Thư gửi theo ngôn ngữ người nhận | Chỉ lưu ở trình duyệt |
| Không dịch nội dung doanh nghiệp nhập | Ngoài phạm vi | Dịch tự động |

---

## ❓ Hội đồng có thể hỏi

**1. Đổi ngôn ngữ có phải tải lại trang không?**
> Không. Tải bản dịch còn thiếu rồi đổi; mọi thành phần dùng `useTranslation` tự vẽ lại. Người dùng doanh nghiệp được lưu vào hồ sơ; quản trị nền tảng và khách lưu ở trình duyệt.

**2. Vì sao không tải hết bản dịch một lần?**
> Mười tệp tiếng Việt ~211 KB, cộng tiếng Anh gấp đôi. Chỉ ba tệp khung trang và đăng nhập cần ngay; còn lại tải cùng mã trang.

**3. Câu báo lỗi của máy chủ có theo ngôn ngữ không?**
> Có. Mọi yêu cầu gửi `Accept-Language`; máy chủ trả câu theo ngôn ngữ đó. Không có câu của máy chủ thì giao diện tự dịch theo mã câu báo.

**4. Nội dung đơn người dùng nhập có được dịch không?**
> Không — nằm ngoài phạm vi. i18n chỉ áp cho giao diện, thư và câu báo.

**5. Thêm tiếng Nhật thì làm gì?**
> Thêm thư mục `locales/ja/` 10 tệp cùng khoá, thêm `ja` vào danh sách ngôn ngữ và bộ đổi ngôn ngữ của antd / dayjs; script kiểm sẽ báo khoá còn thiếu. Phía máy chủ thêm bản dịch thư và câu báo.

---

## 📂 Nguồn trong code

- Nạp, đổi ngôn ngữ: [lib/i18n/](../../../sflow-frontend/src/lib/i18n)
- Tệp dịch: [locales/vi/](../../../sflow-frontend/src/locales/vi), [locales/en/](../../../sflow-frontend/src/locales/en)
- Khai không gian tên theo trang: [routes/pageRegistry.ts](../../../sflow-frontend/src/routes/pageRegistry.ts)
- Chữ có định dạng: [components/feedback/MessageText.tsx](../../../sflow-frontend/src/components/feedback/MessageText.tsx)
