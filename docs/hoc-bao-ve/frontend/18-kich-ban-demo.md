# Chương 18 — Kịch bản demo trước hội đồng

> Thời lượng đề xuất: **12–15 phút** demo + 5 phút dự phòng · Chạy ở **chế độ máy chủ giả** (`npm run dev`) để không phụ thuộc mạng và cụm máy chủ

## ⚡ Đọc nhanh

- **7 chặng**: trang giới thiệu → đa doanh nghiệp → phân quyền → mẫu đơn + quy trình → gửi và duyệt đơn → trợ lý → quản trị nền tảng.
- Mở sẵn **nhiều thẻ trong cùng một cửa sổ**, mỗi thẻ một tài khoản; các thẻ dùng chung dữ liệu giả nên duyệt ở thẻ này, thẻ kia thấy ngay.
- Chọn 2–3 **tình huống lỗi** để chứng minh phân quyền, cô lập, xử lý lỗi.
- Có sẵn đường lui: đặt lại dữ liệu, video quay trước, sơ đồ để nói tiếp.

---

## 📘 Chuẩn bị (làm trước buổi bảo vệ)

| Việc | Lệnh / thao tác |
|---|---|
| Cài và chạy | `cd sflow-frontend` → `npm ci` → `npm run dev` → mở `http://localhost:5173` |
| Đặt lại dữ liệu giả | `F12` → Console → `__sflowDebug.resetDb()` → tải lại trang |
| Mở sẵn **các thẻ trong cùng một cửa sổ** (không ẩn danh) | Thẻ 1 `admin` ở `hoanglong` · Thẻ 2 `nhanvien` ở `bcphong` · Thẻ 3 `quanly` ở `bcphong` · Thẻ 4 `sysadmin` |
| Phóng to trình duyệt 110–125 % | Hội đồng ngồi xa |
| Tắt thông báo hệ điều hành, bật chế độ không làm phiền | |
| Chuẩn bị video quay sẵn | Xem mục *Dự phòng* |

Mật khẩu mọi tài khoản giả: **`Sflow@2026`** (chỉ đúng ở chế độ giả). Ba doanh nghiệp mẫu:

| Mã | Gói (tên hiện trên màn) | Có gì để xem |
|---|---|---|
| `bcphong` | *Gói Tiêu chuẩn* — **không có trợ lý** | Màu đỏ mặc định; nhiều đơn nhất (~25 đơn đủ trạng thái), uỷ quyền, hàng đợi chung |
| `hoanglong` | *Gói Chuyên nghiệp* | Màu xanh lam; cây tổ chức đủ 5 cấp; kho tri thức 11 tài liệu |
| `congphong` | *Doanh nghiệp* | Màu xanh lục; dùng khoá mô hình riêng |

> README còn ghi tên gói cũ *Cơ bản*, *Nâng cao*; màn hình hiện tên trong bảng trên.

> 💡 **Vì sao nhiều thẻ được:** ở chế độ giả mỗi thẻ giữ phiên riêng (`sessionStorage`) nhưng dùng chung dữ liệu (`localStorage`). Với máy chủ thật, mỗi trình duyệt chỉ một phiên.

📂 Xem code: [e2e/fixtures/accounts.ts](../../../sflow-frontend/e2e/fixtures/accounts.ts) · [testing/mocks/seed/](../../../sflow-frontend/src/testing/mocks/seed)

---

## 🔧 Kịch bản chính

```mermaid
flowchart LR
    A["① Trang giới thiệu<br/>1 phút"] --> B["② Đa doanh nghiệp<br/>2 phút"]
    B --> C["③ Phân quyền<br/>2 phút"]
    C --> D["④ Mẫu đơn + quy trình<br/>3 phút"]
    D --> E["⑤ Gửi và duyệt đơn<br/>3 phút"]
    E --> F["⑥ Trợ lý ảo RAG<br/>2 phút"]
    F --> G["⑦ Quản trị nền tảng<br/>1–2 phút"]
```

### ① Trang giới thiệu — 1 phút

| Thao tác | Câu nói |
|---|---|
| Mở `/` khi chưa đăng nhập | "Đây là cửa vào cho doanh nghiệp chưa dùng dịch vụ: lợi ích, bảng giá các gói, form đăng ký tư vấn. Không có tự đăng ký — nhà vận hành tạo doanh nghiệp." |
| Bấm *Đăng nhập* → nhập mã `bcphong` | "Mỗi doanh nghiệp có đường dẫn riêng `/t/<mã>`. Mã trên địa chỉ chỉ để hiện đúng logo, màu; sau đăng nhập máy chủ chỉ tin mã trong JWT." |

### ② Đa doanh nghiệp — 2 phút

| Thao tác | Câu nói |
|---|---|
| Đăng nhập `admin` ở `bcphong` → bảng điều khiển | "Màu đỏ, logo BC Phong, dữ liệu BC Phong." |
| Đăng xuất → đăng nhập `admin` ở `hoanglong` | "Cùng mã nguồn, cùng tên đăng nhập `admin` nhưng là người khác: màu xanh, logo khác, menu có thêm *Tri thức và trợ lý ảo* vì gói này bật mô-đun trợ lý. Mỗi doanh nghiệp một cơ sở dữ liệu riêng." |
| (Tuỳ chọn) `F12` → `__sflowDebug.cachedData()` | "Khi đổi doanh nghiệp, giao diện xoá toàn bộ bộ đệm trước khi ghi mã đăng nhập mới — không còn dữ liệu của BC Phong trong bộ nhớ. Có ca kiểm thử tự động chứng minh điều này." |

### ③ Phân quyền — 2 phút

| Thao tác | Câu nói |
|---|---|
| Thẻ `nhanvien` ở `bcphong` | "Nhân viên chỉ thấy menu rút gọn: tạo đơn, xem đơn của mình. Menu lọc theo **mã quyền** giao với mô-đun của gói, không theo tên vai trò." |
| Gõ thẳng `/t/bcphong/users` | "Gõ thẳng địa chỉ thì bị chặn — trang báo *'Bạn không có quyền truy cập chức năng này…'* kèm tên quyền còn thiếu. Nhưng đây **chỉ là trải nghiệm**: gọi API thẳng thì máy chủ trả 403." |
| (Tuỳ chọn) Thẻ `admin` → *Vai trò* → gỡ một quyền của *Nhân viên* → quay lại thẻ `nhanvien` bấm một màn | "Quyền tra ở mỗi yêu cầu, không nằm trong mã đăng nhập, nên gỡ quyền có hiệu lực ngay ở lần gọi sau." |

### ④ Mẫu đơn và quy trình — 3 phút

| Thao tác | Câu nói |
|---|---|
| `admin` ở `bcphong` → *Mẫu đơn* → mở một mẫu → *Trình dựng* | "Quản trị doanh nghiệp tự thiết kế mẫu đơn: kéo 7 kiểu trường, đặt ràng buộc và câu lỗi riêng. Kéo bằng chuột hoặc bàn phím." |
| Kéo thêm một trường *Số* → *Xem trước* | "Xem trước dùng đúng thành phần biểu mẫu mà nhân viên sẽ thấy khi gửi đơn." |
| *Lịch sử phiên bản* | "Mẫu đơn có phiên bản: sửa mẫu đang dùng thì sinh bản mới; đơn cũ vẫn mở đúng cấu trúc cũ." |
| *Quy trình* → mở một quy trình → *Sơ đồ* | "Quy trình tối đa 7 bước nối tiếp; rẽ nhánh bằng điều kiện bỏ qua bước — hình thoi, nhánh không thoả là nét đứt vòng qua. Sơ đồ tự sinh, vẽ bằng SVG tự viết; thu phóng, xuất PDF." |
| Mở một bước → khối *Xem trước nhóm ứng viên* | "Hai chiều phân công: cách xác định nhóm và luật chọn trong nhóm. Xem trước cho biết đơn sẽ tới ai mà không phải gửi thử." |

### ⑤ Gửi và duyệt đơn — 3 phút

| Thao tác | Câu nói |
|---|---|
| Thẻ `nhanvien` ở `bcphong` → *Tạo đơn* → chọn mẫu → điền → khối *Đơn sẽ đi qua* | "Khi đang điền, giao diện hỏi máy chủ đơn sẽ qua những bước nào với dữ liệu hiện tại — bước bị bỏ qua hiện mờ." |
| *Gửi đơn* → chi tiết đơn, dòng thời gian | "Mã đơn dạng `<MÃ_MẪU>-<năm tháng>-<4 số>`. Dòng thời gian hiện từng bước, người giữ, hạn." |
| Thẻ `quanly` ở `bcphong` → *Chờ tôi xử lý* → *Duyệt* | "Nút hiện theo danh sách thao tác máy chủ cho phép — giao diện không tự suy quyền." |
| Quay lại thẻ `nhanvien` | "Quay lại thẻ là dữ liệu đơn tự tải mới." |

### ⑥ Trợ lý ảo — 2 phút

| Thao tác | Câu nói |
|---|---|
| `nhanvien` ở `hoanglong` → *Tri thức và trợ lý ảo* → hỏi "Quy chế nghỉ phép năm thế nào?" | "Trợ lý trả lời từ tài liệu nội bộ người hỏi **được phép đọc**, có trích dẫn `[n]`. Lọc quyền diễn ra trước khi xếp hạng, ở `rag-service`." |
| Bấm `[1]` | "Mở đúng đoạn nguồn, tô câu được dùng; nút mở PDF gốc nhảy đúng trang." |
| Hỏi câu ngoài tài liệu | "Không có căn cứ thì từ chối, không bịa." |
| (Tuỳ chọn) `admin` ở `hoanglong` → *Kho tri thức* → tải một PDF | "Tệp được kiểm loại theo nội dung, có tiến trình; bảng tự cập nhật trạng thái đánh chỉ mục." |

> Ở chế độ giả, câu trả lời do máy chủ giả sinh (tìm theo từ). Hội đồng hỏi chất lượng thì nói số đo thật của `rag-service` với Gemini: tìm đúng đoạn ở vị trí đầu 96 %, từ chối đúng 100 % câu ngoài tài liệu. Đường đi đầy đủ của một câu hỏi: [hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md#2-hành-trình-một-câu-hỏi).

### ⑦ Quản trị nền tảng — 1–2 phút

| Thao tác | Câu nói |
|---|---|
| Thẻ `sysadmin` (`/login`) → *Doanh nghiệp* | "Nhà vận hành thấy danh sách doanh nghiệp theo trạng thái, gói, hạn mức — **không** có chức năng đăng nhập thay doanh nghiệp." |
| *Khởi tạo doanh nghiệp* → ba bước → xem thanh tiến độ | "Khởi tạo tạo cơ sở dữ liệu riêng cho doanh nghiệp; giao diện hỏi tiến độ định kỳ, hiện vòng chờ và phần trăm." |
| (Tuỳ chọn) *Hoá đơn* → thanh toán qua cổng giả | "Kết quả thanh toán đọc từ thông báo có chữ ký của cổng, không tin tham số trên địa chỉ." |

---

## ⚠️ Tình huống lỗi nên trình diễn (chọn 2–3)

| Tình huống | Cách tạo | Ý muốn chứng minh |
|---|---|---|
| **Thiếu quyền** | `nhanvien` gõ `/t/bcphong/users` | Chặn tuyến theo quyền; máy chủ vẫn là nơi quyết |
| **Mô-đun ngoài gói** | `admin` ở `bcphong` gõ `/t/bcphong/assistant` | Gói không có trợ lý → *"Gói dịch vụ của doanh nghiệp không bao gồm mô-đun …"* |
| **Doanh nghiệp tạm khoá / hết hạn** | `admin` ở `/t/tamkhoa/login`, `/t/hethan/login` | Vòng đời doanh nghiệp; chỉ báo khi mật khẩu đúng |
| **Không tìm thấy doanh nghiệp** | `/t/khongco/login` | Mã doanh nghiệp lạ |
| **Thao tác quá nhanh** | Tên đăng nhập `qua.nhanh` | 429 + đếm ngược |
| **Lần đăng nhập đầu** | `moi.vaolam` | Đổi mật khẩu → đồng ý xử lý dữ liệu cá nhân |
| **Hai người cùng duyệt** | Hai thẻ cùng mở một đơn chờ duyệt, duyệt ở thẻ 1 rồi thẻ 2 | 409 → nạp lại, báo *"Bước này vừa được … duyệt lúc …"* |
| **Trợ lý lỗi** | Console: `__sflowDebug.aiFault('DOWN')` rồi hỏi | Câu báo + nút *Gửi lại*; `aiFault(null)` để tắt |
| **Hết lượt chung trong ngày** | `__sflowDebug.aiFault('DAILY_CAP')` ở `hoanglong` | Dải vàng *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau …"*, khoá ô nhập. `congphong` dùng khoá riêng nên không bị |
| **Hết phiên** | Đặt `VITE_MOCK_TOKEN_TTL_MIN=1` trong `.env.local` trước buổi demo | Về đăng nhập, quay lại đúng màn đang dở; đang soạn đơn thì nội dung được điền lại |
| **Giảm chuyển động** | Bật *Reduce motion* ở hệ điều hành | Tôn trọng cài đặt người dùng |

📂 Xem code: [testing/mocks/debugProbe.ts](../../../sflow-frontend/src/testing/mocks/debugProbe.ts) · [testing/mocks/aiFaults.ts](../../../sflow-frontend/src/testing/mocks/aiFaults.ts)

---

## 🆘 Phương án dự phòng

```mermaid
flowchart TD
    P["Demo trục trặc"] --> Q{"Loại sự cố"}
    Q -->|"dữ liệu giả lạ / đã sửa bậy"| R1["__sflowDebug.resetDb() → F5"]
    Q -->|"cổng 5173 bận"| R2["Tắt máy chủ dev khác, chạy lại npm run dev"]
    Q -->|"một màn trắng / lỗi"| R4["Nút Thử lại của vùng lỗi · F5 · chuyển màn khác"]
    Q -->|"máy demo hỏng"| R5["Video quay sẵn kịch bản + ảnh chụp từng bước"]
    Q -->|"hội đồng muốn xem với backend thật"| R6["npm run dev:http nếu cụm đang chạy;<br/>không thì giải thích cụm chạy trên laptop"]
```

- **Không demo trên backend thật** trừ khi hội đồng yêu cầu — cụm chạy trên laptop của thành viên backend, có thể tắt bất chợt.

> 🔗 **Phía backend — nếu phải demo trên bản thật:** chạy `npm run dev:http` với `VITE_DEV_PROXY_TARGET=https://sflow.io.vn`, đăng nhập doanh nghiệp thật trên cụm (tài khoản do nhóm backend cấp, không ghi vào tài liệu). Kiểm 29/11/2026: luồng đơn từ đầu tới cuối, ô tìm đơn, hàng đợi chung, xuất Excel, sao lưu đều chạy. Lưu ý: org-service thỉnh thoảng ngừng 2–5 phút rồi tự lên — gặp thì chuyển sang chế độ giả và nói tiếp.

- Chuẩn bị **video** quay toàn bộ kịch bản chính và ảnh chụp các màn chính.
- Thuộc câu chuyển: *"Trong lúc chờ, em xin trình bày luồng dữ liệu bằng sơ đồ"* → mở chương 04.

---

## ❓ Hội đồng có thể hỏi trong lúc demo

**1. Dữ liệu này là thật hay giả?**
> Dữ liệu giả từ máy chủ giả chạy trong trình duyệt — nó vẫn kiểm mã đăng nhập, quyền và luật nghiệp vụ như máy chủ thật. Giao diện cũng chạy được với API thật bằng `npm run dev:http`; demo bằng chế độ giả để không phụ thuộc mạng.

**2. Sao tên đăng nhập `admin` ở hai doanh nghiệp lại là hai người khác?**
> Vì mỗi doanh nghiệp một cơ sở dữ liệu riêng; bảng người dùng không có cột doanh nghiệp — trùng tên ở hai CSDL là hai bản ghi khác nhau.

**3. Em gõ địa chỉ cấm thì bị chặn — vậy dùng Postman gọi API có được không?**
> Không. Chặn ở giao diện chỉ để trải nghiệm; máy chủ kiểm quyền ở mọi điểm cuối và trả 403.

**4. Hai thẻ cùng duyệt một đơn thì sao?**
> Mỗi lần duyệt gửi kèm số phiên bản của đơn. Thẻ thứ hai gửi số cũ nên máy chủ trả 409; giao diện nạp lại đơn và báo ai vừa xử lý bước đó, không ghi đè.

---

## 📝 5 ý chính phải nói được trong demo

1. **Cùng mã nguồn, mỗi doanh nghiệp một CSDL** — màu, logo, dữ liệu, gói khác nhau.
2. **Phân quyền theo mã quyền**; giao diện chỉ để trải nghiệm, máy chủ quyết.
3. **Doanh nghiệp tự tuỳ biến** mẫu đơn (kéo thả, phiên bản) và quy trình (điều kiện, phân công).
4. **Đơn chạy đúng quy trình**, có xem trước đường đi, chống xung đột.
5. **Trợ lý RAG** trả lời có trích dẫn, theo quyền đọc tài liệu.

## 📂 Nguồn

- Tài khoản và tình huống thử: [README.md](../../../sflow-frontend/README.md) (mục *Tài khoản và dữ liệu mẫu*)
- Dữ liệu mẫu: [testing/mocks/seed/](../../../sflow-frontend/src/testing/mocks/seed) · tài khoản dùng trong kiểm thử: [e2e/fixtures/accounts.ts](../../../sflow-frontend/e2e/fixtures/accounts.ts)
- Đầu dò gỡ lỗi: [testing/mocks/debugProbe.ts](../../../sflow-frontend/src/testing/mocks/debugProbe.ts)
