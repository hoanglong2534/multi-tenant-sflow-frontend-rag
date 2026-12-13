# Chương 10.6 — Quản trị nền tảng: gói, mở doanh nghiệp, hoá đơn, thanh toán, trang giới thiệu

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **trung bình – cao** (vòng đời doanh nghiệp là phần đa người thuê dễ hỏi)

## ⚡ Đọc nhanh

- Khu `/admin` của **nhà vận hành nền tảng** tách biệt khu doanh nghiệp — **không có "đăng nhập thay"**; nhà vận hành chỉ thấy siêu dữ liệu vận hành (trạng thái, hợp đồng, hoá đơn, mức dùng).
- Doanh nghiệp có **7 trạng thái**; nút đổi trạng thái hiện theo trạng thái; xoá dữ liệu chỉ sau **90 ngày** kể từ khi chấm dứt.
- **Khởi tạo doanh nghiệp 3 bước**, bước cuối máy chủ chạy 6 bước con nền; giao diện **hỏi tiến độ mỗi giây**, hiện phần trăm, lỗi thì chạy lại.
- **Thanh toán**: liên kết có chữ ký · chỉ chuyển sang cổng `https:` · trang kết quả **đọc trạng thái từ máy chủ**, không tin tham số trên địa chỉ.
- **Trang giới thiệu** công khai + form tư vấn có **ô bẫy chống bot**; **cổng thanh toán giả** chỉ có khi dev.

---

## 📘 Kiến thức nền

### Gói dịch vụ và hạn mức

Mỗi doanh nghiệp ký một **kỳ hợp đồng** với một **gói** (giá, chu kỳ, mô-đun bật, 7 hạn mức như số người dùng, số đơn mỗi tháng…). Giới hạn CPU / RAM chỉ là **thông số ghi trên hợp đồng**.

### Cổng thanh toán và thông báo ngầm (IPN)

Người dùng được chuyển sang trang của cổng (VNPay), trả tiền, rồi cổng làm **hai việc**: (1) gọi ngầm máy chủ báo kết quả (IPN — Instant Payment Notification, **có chữ ký**); (2) đưa trình duyệt về trang kết quả. Chỉ (1) đáng tin — (2) là địa chỉ ai cũng sửa được.

> 💡 **Ví dụ đời thường:** chuyển khoản xong bạn nói "tôi trả rồi" (tham số trên địa chỉ) — cửa hàng vẫn phải xem sao kê ngân hàng (IPN có chữ ký) mới giao hàng.

---

## 🔧 Trong SFLOW

### 1. Các màn khu quản trị nền tảng

| Trang | Việc |
|---|---|
| Bảng điều khiển nền tảng | Số doanh nghiệp theo trạng thái, doanh thu, cảnh báo |
| Gói dịch vụ | 7 hạn mức, CPU / RAM trên hợp đồng, mô-đun, giá, chu kỳ |
| Danh sách doanh nghiệp | Tab theo nhóm trạng thái, xuất Excel |
| **Khởi tạo doanh nghiệp** | 3 bước |
| Chi tiết doanh nghiệp | 5 tab, nút đổi trạng thái |
| Kỳ hợp đồng | Gia hạn, đổi gói — mỗi lần tạo **kỳ mới**, không ghi đè |
| Hoá đơn | Danh sách, chi tiết, đối soát giao dịch |
| Giám sát hạn mức | 7 hạn mức của mọi doanh nghiệp cạnh mức đã dùng |
| Sao lưu / phục hồi | Một doanh nghiệp — màn nguy hiểm nhất |
| Nhật ký nền tảng · Tài khoản quản trị · Báo cáo doanh thu | |
| Yêu cầu tư vấn | Từ trang giới thiệu; tạo doanh nghiệp từ yêu cầu |

Ngoài khu `/admin`: trang **thanh toán công khai** và **kết quả thanh toán**; trang **Hợp đồng và hoá đơn** của quản trị doanh nghiệp (xem hoá đơn của **chính mình**); **trang giới thiệu** ở `/`.

Quản trị viên nền tảng **không** dùng phân quyền theo vai trò → khu `/admin` không bọc lớp chặn quyền.

📂 Xem code: [features/platform/pages/](../../../sflow-frontend/src/features/platform/pages) · [routes/adminRoutes.tsx](../../../sflow-frontend/src/routes/adminRoutes.tsx)

### 2. Vòng đời doanh nghiệp

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> PROVISIONING: Khởi tạo
    PROVISIONING --> ACTIVE: 6 bước con xong
    PROVISIONING --> PROVISION_FAILED: lỗi
    PROVISION_FAILED --> PROVISIONING: Chạy lại khởi tạo
    ACTIVE --> SUSPENDED: Tạm khoá
    SUSPENDED --> ACTIVE: Mở khoá
    ACTIVE --> EXPIRED: hết kỳ hợp đồng
    EXPIRED --> ACTIVE: Gia hạn
    ACTIVE --> TERMINATED: Chấm dứt
    SUSPENDED --> TERMINATED: Chấm dứt
    EXPIRED --> TERMINATED: Chấm dứt
    TERMINATED --> [*]: Xoá dữ liệu (sau đủ 90 ngày)
```

| Nút | Hiện khi |
|---|---|
| Gia hạn | Đang hoạt động, hết hạn |
| Tạm khoá | Đang hoạt động |
| Mở khoá | Tạm khoá |
| Chấm dứt | Đang hoạt động, tạm khoá, hết hạn |
| Chạy lại khởi tạo | Khởi tạo lỗi |
| Xoá dữ liệu | Đã chấm dứt — khoá tới khi đủ 90 ngày |

Nhân viên doanh nghiệp tạm khoá / hết hạn / chấm dứt đăng nhập thì gặp trang *doanh nghiệp bị khoá* (chương 06).

### 3. Khởi tạo doanh nghiệp

1. **Thông tin doanh nghiệp** — **mã được kiểm trùng ngay khi rời ô**; trùng thì không sang bước 2.
2. **Gói, ngày hiệu lực, tài khoản quản trị đầu tiên**, điều khoản xử lý dữ liệu cá nhân (phải tích).
3. **Khởi tạo** — máy chủ chạy 6 bước con nền; trang hiện vòng chờ và thanh tiến độ phần trăm, hỏi lại mỗi giây; lỗi thì cho chạy lại.

```ts
// src/features/platform/api/platformQueries.ts
const PROVISION_POLL_MS = 1_000;
refetchInterval: (query) => (isProvisionRunning(query.state.data) ? PROVISION_POLL_MS : false),  // tự dừng khi xong / lỗi
```

```mermaid
sequenceDiagram
    actor SA as Quản trị nền tảng
    participant P as Trang khởi tạo
    participant S as org-service
    SA->>P: bước 1 — mã "acme"
    P->>S: kiểm mã trùng (khi rời ô)
    SA->>P: bước 2 — gói, quản trị đầu tiên, tích điều khoản
    SA->>P: Khởi tạo
    P->>S: POST khởi tạo
    loop mỗi 1 giây, tới khi xong / lỗi
        P->>S: GET tiến độ
        S-->>P: { bước con, % }
    end
    alt lỗi
        P-->>SA: nút Chạy lại
    else xong
        P-->>SA: doanh nghiệp ACTIVE
    end
```

> 🔗 **Phía backend:** `org-service` (gánh phần nền tảng) chạy 6 bước con: **tạo cụm PostgreSQL riêng** của doanh nghiệp (CloudNativePG, namespace `tenant-<mã>`), tạo tài khoản + `REVOKE CONNECT`, chạy migration CSDL doanh nghiệp, nạp dữ liệu nền (37 quyền, vai trò Quản trị doanh nghiệp), tạo tài khoản quản trị đầu tiên, gửi thư. Đây là một trong **bốn thao tác vòng đời** được phép ghi vào CSDL doanh nghiệp từ phạm vi nền tảng (BR-88). Lần đầu khởi tạo trên cụm đo được ~31 giây. Từng có lỗi: khởi tạo kẹt ở bước nạp dữ liệu nền (BE-111) — đã sửa 28/11. 📂 [org-service/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/org-service>) · [org-service-tenant-cluster-rbac.yaml](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps/org-service-tenant-cluster-rbac.yaml>)

📂 Xem code: [TenantProvisionPage.tsx](../../../sflow-frontend/src/features/platform/pages/TenantProvisionPage.tsx) · [components/ProvisionProgressPanel.tsx](../../../sflow-frontend/src/features/platform/components/ProvisionProgressPanel.tsx)

### 4. Gói, hợp đồng, tài khoản

- **Sửa gói mà giảm hạn mức** làm doanh nghiệp đang dùng bị vượt → phải xem danh sách và tích xác nhận mới lưu được.
- **Xoá gói** chỉ hiện khi không hợp đồng nào tham chiếu.
- **Tài khoản quản trị nền tảng:** không có nút Xoá (chỉ khoá — giữ tham chiếu nhật ký); không khoá được tài khoản đang hoạt động cuối cùng, không tự khoá chính mình.
- **Mật khẩu ban đầu** sinh bằng Web Crypto:

```ts
// src/features/platform/components/CreateSystemAdminDrawer.tsx (rút gọn)
const all = PASSWORD_LETTERS + PASSWORD_DIGITS;        // bỏ ký tự dễ nhầm: l, o, I, O, 0, 1
const random = new Uint32Array(GENERATED_PASSWORD_LENGTH);
crypto.getRandomValues(random);                        // KHÔNG dùng Math.random (đoán được)
// … đảm bảo có ít nhất một chữ và một số
```

- **Sao lưu / phục hồi:** phục hồi ghi đè toàn bộ dữ liệu, không đảo ngược được → đọc phần đầu tệp để kiểm, xác nhận hai bước, đang phục hồi thì khoá toàn màn.

### 5. Hoá đơn và thanh toán

```mermaid
sequenceDiagram
    actor TA as Quản trị doanh nghiệp
    participant M as Thư báo hoá đơn
    participant PP as /pay/:invoiceNo (công khai)
    participant GW as Cổng thanh toán (VNPay sandbox / cổng giả khi dev)
    participant S as Máy chủ
    participant PR as /pay/:invoiceNo/result
    M->>PP: liên kết có chữ ký (exp, sig)
    PP->>S: GET hoá đơn công khai (kiểm chữ ký)
    TA->>PP: chọn ngân hàng → Thanh toán
    PP->>S: tạo giao dịch → paymentUrl
    PP->>PP: chỉ nhận https:
    PP->>GW: chuyển trang
    GW->>S: IPN có chữ ký (gọi ngầm)
    GW->>PR: đưa trình duyệt về
    PR->>S: đọc trạng thái ĐÃ GHI từ IPN
    PR-->>TA: thành công / thất bại / đang đối soát / đã trả trước đó
```

Ba điểm bảo mật:

| Điểm | Cách |
|---|---|
| Trang thanh toán công khai | Chỉ hiện đúng một hoá đơn; sai liên kết thì chỉ báo *"không tìm thấy"*, **không nói hoá đơn có tồn tại hay không**; không menu, không đường vào màn quản trị |
| Chỉ chuyển sang `https:` | `requireHttpsUrl` chặn chuỗi `javascript:` hay địa chỉ lạ nếu phản hồi bị sửa giữa đường |
| Trang kết quả không tin địa chỉ | Kết quả **không bao giờ** quyết theo tham số trên địa chỉ — máy chủ chỉ đọc trạng thái đã ghi khi cổng gọi ngược (đã kiểm chữ ký) |

```ts
// src/features/platform/api/paymentHttpApi.ts — requireHttpsUrl
if (url.protocol !== 'https:') {
  throw new Error(`Địa chỉ cổng thanh toán phải dùng https, đang là "${url.protocol}".`);
}
```

> 💡 **Ví dụ:** IPN về chậm 10 giây sau khi trình duyệt đã về trang kết quả → trang hiện *"Đang đối soát…"* và hỏi lại; IPN tới → *"Thanh toán thành công"*. Người dùng tự gõ `?vnp_ResponseCode=00` vào địa chỉ → trang vẫn hiện trạng thái thật từ máy chủ.

Chi tiết hoá đơn: bảng **mọi** lần thử thanh toán, mở rộng dòng xem nguyên văn phản hồi của cổng; giao dịch nghi vấn được giữ nguyên làm bằng chứng, **không có nút sửa giao dịch**. Tải PDF hoá đơn bằng `exportElementToPdf` (chương 10.3).

**Khách bỏ dở ở cổng** (mở VNPay rồi bấm Quay lại): hoá đơn ở *Đang xử lý* tới khi giao dịch cũ hết hạn (15 phút). Máy chủ trả mốc `retryAt` thì trang thanh toán báo *"Có thể thanh toán lại từ …"*, khoá nút và **tự hỏi lại đúng lúc tới mốc** (`refetchInterval` tính từ `retryAt`); qua mốc thì nhãn đổi thành *"Chờ thanh toán lại"*, quản trị nền tảng thấy nút *Huỷ hoá đơn*. Bấm Quay lại từ cổng, trình duyệt có thể khôi phục nguyên trang từ bộ nhớ đệm (nút còn quay "đang chuyển trang") → nghe sự kiện `pageshow` có `persisted` để dựng lại biểu mẫu và hỏi lại máy chủ. Máy chủ chưa trả `retryAt` thì giữ cách cũ: báo có giao dịch chờ kết quả, khoá nút.

📂 Xem code: [utils/invoiceRetry.ts](../../../sflow-frontend/src/features/platform/utils/invoiceRetry.ts) · [components/InvoiceStatusTag.tsx](../../../sflow-frontend/src/features/platform/components/InvoiceStatusTag.tsx)

> 🔗 **Phía backend:** `org-service` ký liên kết thanh toán, tạo giao dịch VNPay sandbox, **kiểm chữ ký IPN** và ghi trạng thái. Từng có lỗi: trang thanh toán công khai không dùng được vì liên kết không có chữ ký (BE-81), hoá đơn đã huỷ vẫn đánh dấu đã thu được (BE-80), hoá đơn *đang xử lý* (khách mở VNPay rồi bỏ dở) không huỷ được (BE-116) — đều đã sửa. **Còn mở (30/11/2026):** máy chủ chưa trả mốc được thanh toán lại `retryAt` (BE-121); quá 15 phút trang công khai báo trả được nhưng tạo giao dịch mới vẫn bị 409 (BE-122).

📂 Xem code: [InvoicePaymentPage.tsx](../../../sflow-frontend/src/features/platform/pages/InvoicePaymentPage.tsx) · [PaymentResultPage.tsx](../../../sflow-frontend/src/features/platform/pages/PaymentResultPage.tsx) · [api/paymentHttpApi.ts](../../../sflow-frontend/src/features/platform/api/paymentHttpApi.ts)

### 6. Cổng thanh toán giả (chỉ khi dev)

Trang `/dev/mock-gateway` chỉ có khi chạy `npm run dev` ở chế độ mock, thay VNPay sandbox để thử đủ các nhánh: mỗi nút giả lập một kết quả của cổng (thành công, thất bại, IPN về chậm…) — cổng gọi ngược máy chủ giả trước, rồi trình duyệt quay về trang kết quả.

**Hai lớp bảo đảm không lọt bản thật:** tuyến chỉ gắn dưới `import.meta.env.DEV` (bản dựng thay bằng `false`, Rollup bỏ nhánh), và plugin `excludeDevOnly` thay mọi import `@/dev/*` bằng mô-đun rỗng.

📂 Xem code: [dev/payment-gateway/MockGatewayPage.tsx](../../../sflow-frontend/src/dev/payment-gateway/MockGatewayPage.tsx) · [testing/mocks/mockGateway.ts](../../../sflow-frontend/src/testing/mocks/mockGateway.ts)

### 7. Trang giới thiệu và yêu cầu tư vấn

- **Trang giới thiệu** (`/` khi chưa đăng nhập): lợi ích, so sánh trước / sau, **demo sản phẩm tương tác bằng dữ liệu giả**, ba bước sử dụng, bảng giá (lấy từ `/api/public/...`), hỏi đáp, form tư vấn. Nút *Đăng nhập* mở hộp nhập mã doanh nghiệp.
- **Ô bẫy chống bot**:

```tsx
// src/features/platform/components/landing/ContactRequestForm.tsx
{/* Ô bẫy: đẩy ra ngoài màn, không nhận Tab, trình đọc màn hình bỏ qua — người thật không bao giờ điền */}
<div aria-hidden style={{ position: 'absolute', left: -10_000, width: 1, height: 1, overflow: 'hidden' }}>
  <Form.Item name="website" label={t('landing.website')}>
    <Input tabIndex={-1} autoComplete="off" />
  </Form.Item>
</div>
```

  Máy gửi tự động thường điền mọi ô; ô `website` có chữ thì máy chủ bỏ qua yêu cầu.
- **Yêu cầu tư vấn**: quản trị nền tảng xem, ghi chú, đổi trạng thái, **tạo doanh nghiệp** từ yêu cầu.

> Trang giới thiệu, màn yêu cầu tư vấn và nhóm điểm cuối `/api/public/*` có trong mã nhưng **chưa có** trong tài liệu đặc tả — do giao diện làm thêm.

📂 Xem code: [components/landing/](../../../sflow-frontend/src/features/platform/components/landing) · [pages/LandingPage.tsx](../../../sflow-frontend/src/features/platform/pages/LandingPage.tsx)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Không có "đăng nhập thay" | Tách bạch hai vùng dữ liệu; nhà vận hành không đọc dữ liệu nghiệp vụ | Impersonate — **đã loại khỏi phạm vi** |
| Hỏi vòng 1 giây khi khởi tạo | Đơn giản, tự dừng | Đẩy tiến độ qua WebSocket |
| Kết quả thanh toán đọc từ máy chủ | Địa chỉ trả về sửa được; chỉ IPN có chữ ký đáng tin | Đọc `?vnp_ResponseCode=00` trên địa chỉ |
| Cổng giả trong `src/dev` | Thử mọi nhánh không cần mạng, không lọt bản thật | Luôn dùng VNPay sandbox — cần mạng, khó tạo nhánh lỗi |
| Ô bẫy thay CAPTCHA | Không làm phiền người thật, không dịch vụ ngoài, miễn phí | reCAPTCHA — phụ thuộc Google (lập luận khi được hỏi) |
| Khoá tài khoản thay vì xoá | Giữ tham chiếu từ nhật ký | Xoá cứng |

---

## ❓ Hội đồng có thể hỏi

**1. Làm sao biết thanh toán thành công? Người dùng sửa địa chỉ trang kết quả thì sao?**
> Trang kết quả không đọc tham số trên địa chỉ; nó hỏi máy chủ trạng thái đã ghi khi cổng gọi ngầm (IPN) — lời gọi đó có chữ ký và máy chủ kiểm. Sửa địa chỉ chỉ làm trang hiện đúng trạng thái thật.

**2. Khởi tạo một doanh nghiệp mới diễn ra thế nào?**
> Ba bước: thông tin (kiểm mã trùng khi rời ô), gói và tài khoản quản trị đầu tiên, rồi khởi tạo. Máy chủ chạy 6 bước con nền — trong đó có tạo cụm CSDL riêng; giao diện hỏi tiến độ mỗi giây và hiện phần trăm, lỗi thì có nút chạy lại.

**3. Nhà vận hành nền tảng có xem được đơn của doanh nghiệp không?**
> Không. Khu `/admin` không có tuyến nào sang khu doanh nghiệp, không có chức năng đăng nhập thay. Nhà vận hành chỉ thấy siêu dữ liệu vận hành: trạng thái, hợp đồng, hoá đơn, mức dùng.

**4. Ô bẫy chống bot hoạt động thế nào?**
> Form tư vấn có một ô `website` đẩy ra ngoài màn, ẩn với trình đọc màn hình, không Tab tới — người thật không điền. Bot điền mọi ô nên ô này có chữ; máy chủ bỏ qua yêu cầu đó.

**5. Mật khẩu ban đầu của quản trị viên sinh ra sao?**
> Bằng `crypto.getRandomValues` của Web Crypto — bộ sinh số ngẫu nhiên an toàn, không dùng `Math.random`. 12 ký tự, bỏ ký tự dễ nhầm, chắc chắn có cả chữ và số.

**6. Doanh nghiệp hết hạn hợp đồng giữa ngày thì nhân viên đang dùng có bị đá ra không?**
> Máy chủ tự chuyển doanh nghiệp sang *hết hạn* khi tới ngày (một trong hai lượt ghi siêu dữ liệu vào Master DB được phép từ phiên doanh nghiệp). Lời gọi kế tiếp trả 403 kèm *"Dịch vụ của doanh nghiệp … đã hết hạn ngày …"* → giao diện hiện trang *doanh nghiệp bị khoá*. Gia hạn xong là dùng tiếp ngay.

---

## 📂 Nguồn trong code

- Trang, thành phần nền tảng: [features/platform/](../../../sflow-frontend/src/features/platform)
- Khu `/admin`, tuyến dev: [routes/adminRoutes.tsx](../../../sflow-frontend/src/routes/adminRoutes.tsx), [routes/devRoutes.tsx](../../../sflow-frontend/src/routes/devRoutes.tsx)
- Cổng giả: [dev/payment-gateway/](../../../sflow-frontend/src/dev/payment-gateway)
- Mock khởi tạo, cổng, trang công khai: [testing/mocks/](../../../sflow-frontend/src/testing/mocks)
