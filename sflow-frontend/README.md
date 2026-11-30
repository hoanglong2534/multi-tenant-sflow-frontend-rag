# SFLOW Frontend

Đây là **giao diện web** của SFLOW, nền tảng giúp doanh nghiệp đưa quy trình giấy tờ nội bộ lên mạng: xin nghỉ phép, đề nghị mua sắm, yêu cầu hỗ trợ… Người dùng tạo đơn, đơn tự chạy qua từng người duyệt, mọi bước đều có dấu vết.

README này chỉ nói về thư mục `sflow-frontend/`. Phần máy chủ (backend) nằm ở repo riêng.

**Đọc theo nhu cầu:**

- Chỉ muốn **biết dự án là gì và đã làm tới đâu** → đọc [Phần A](#phần-a--hiểu-dự-án-trong-10-phút), mục 1 → 2.
- Muốn **mở lên xem thử** → mục [3](#3-chạy-thử-trong-5-phút) và [4](#4-tài-khoản-và-dữ-liệu-mẫu).
- Muốn **sửa hoặc thêm mã** → đọc thêm [Phần B](#phần-b--làm-việc-với-mã-nguồn).

---

## Mục lục

**Phần A — Hiểu dự án trong 10 phút**

1. [SFLOW là gì?](#1-sflow-là-gì)
2. [Frontend đã làm được gì?](#2-frontend-đã-làm-được-gì)
3. [Chạy thử trong 5 phút](#3-chạy-thử-trong-5-phút)
4. [Tài khoản và dữ liệu mẫu](#4-tài-khoản-và-dữ-liệu-mẫu)
5. [Từ ngữ hay gặp](#5-từ-ngữ-hay-gặp)

**Phần B — Làm việc với mã nguồn**

6. [Công nghệ](#6-công-nghệ)
7. [Bản đồ thư mục](#7-bản-đồ-thư-mục)
8. [Một cú bấm đi qua những đâu](#8-một-cú-bấm-đi-qua-những-đâu)
9. [Đường dẫn và phân quyền](#9-đường-dẫn-và-phân-quyền)
10. [Phiên đăng nhập và xử lý lỗi](#10-phiên-đăng-nhập-và-xử-lý-lỗi)
11. [Giao diện, ngôn ngữ, chuyển động](#11-giao-diện-ngôn-ngữ-chuyển-động)
12. [Lệnh và biến môi trường](#12-lệnh-và-biến-môi-trường)
13. [Kiểm thử](#13-kiểm-thử)
14. [Quy ước viết mã và cách thêm một màn](#14-quy-ước-viết-mã-và-cách-thêm-một-màn)
15. [Bảo mật](#15-bảo-mật)
16. [Xử lý sự cố](#16-xử-lý-sự-cố)
17. [Tài liệu liên quan](#17-tài-liệu-liên-quan)

---

# Phần A — Hiểu dự án trong 10 phút

## 1. SFLOW là gì?

### Một phần mềm, nhiều doanh nghiệp dùng chung

SFLOW là phần mềm cho thuê theo kiểu **SaaS**: doanh nghiệp không cài gì, chỉ trả phí và dùng qua trình duyệt. Điểm chính của đồ án là **đa người thuê (multi-tenant)**: chỉ có **một** bộ mã nguồn, nhưng mỗi doanh nghiệp thuê (gọi là **tenant**) có:

- **dữ liệu riêng**, doanh nghiệp này không bao giờ thấy dữ liệu của doanh nghiệp kia;
- **giao diện riêng**: logo, màu chủ đạo, tên hiển thị;
- **cấu hình riêng**: sơ đồ tổ chức, vai trò, mẫu đơn, quy trình duyệt do chính họ tự dựng.

Ví dụ: Công ty BC Phong và Công ty Hoàng Long cùng mở SFLOW. BC Phong thấy màu đỏ, Hoàng Long thấy màu xanh lam. Người của BC Phong tìm đơn thì chỉ ra đơn của BC Phong.

### Ba nhóm người dùng

| Ai                                   | Làm gì trên SFLOW                                                                                       | Vào ở đâu                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **Quản trị nền tảng** (bên cho thuê) | Bán gói dịch vụ, mở tài khoản cho doanh nghiệp, thu tiền, theo dõi, sao lưu                             | `/login` → khu `/admin`      |
| **Quản trị doanh nghiệp**            | Dựng sơ đồ tổ chức, thêm nhân viên, phân quyền, tạo mẫu đơn và quy trình duyệt, nạp tài liệu cho trợ lý | `/t/<mã doanh nghiệp>/login` |
| **Nhân viên trong doanh nghiệp**     | Tạo đơn, theo dõi đơn, duyệt đơn được giao, hỏi trợ lý ảo                                               | `/t/<mã doanh nghiệp>/login` |

Hai khu `/admin` và `/t/<mã>` **tách hẳn nhau**: tài khoản nền tảng không vào được khu doanh nghiệp, và ngược lại.

### Một đơn từ chạy thế nào

```text
Nhân viên chọn mẫu đơn ──► điền và gửi ──► hệ thống tự sinh các bước duyệt theo quy trình
       ──► bước 1: trưởng phòng duyệt ──► bước 2: giám đốc duyệt ──► đơn hoàn tất
                 │
                 └─ có thể: từ chối · yêu cầu sửa lại · chuyển cho người khác · uỷ quyền khi đi vắng
```

Ai duyệt bước nào do quản trị doanh nghiệp cấu hình (theo cây tổ chức, theo vai trò, theo bộ phận…). Bước có điều kiện thì tự bỏ qua khi không thoả, ví dụ _"chỉ cần giám đốc duyệt khi số tiền trên 10 triệu"_.

### Trợ lý ảo

Doanh nghiệp nạp tài liệu nội bộ (quy chế, sổ tay…). Nhân viên hỏi bằng lời thường, trợ lý trả lời **kèm nguồn trích dẫn** `[1]`, `[2]` bấm vào xem được đoạn gốc. Trợ lý chỉ dùng tài liệu mà người hỏi **có quyền đọc**, và tra được đơn từ của chính người hỏi. Kỹ thuật này gọi là **RAG**: tìm đoạn tài liệu liên quan trước, rồi mới đưa cho mô hình ngôn ngữ soạn câu trả lời.

---

## 2. Frontend đã làm được gì?

### Tóm tắt

| Hạng mục | Tình trạng                                                                             |
| -------- | -------------------------------------------------------------------------------------- |
| Màn hình | **Đủ 65/65 màn và 28 popup**                                                           |
| Dữ liệu  | Chạy bằng **dữ liệu mock** (dữ liệu giả ngay trong trình duyệt), chưa nối backend thật |
| Thiết bị | Chỉ làm và kiểm cho **máy tính** (màn từ 1280 px). Giao diện điện thoại để sau         |
| Ngôn ngữ | Tiếng Việt và tiếng Anh, đổi ngay không tải lại trang                                  |
| Kiểm thử | Khoảng 210 ca kiểm thử tự động, chạy trên Edge (cả chế độ giảm chuyển động) và Firefox |

### Theo từng nhóm chức năng

| Nhóm                                                  | Người dùng làm được gì                                                                                                                                                | Tình trạng  |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Đăng nhập và tài khoản**                            | Đăng nhập nền tảng / doanh nghiệp, quên và đặt lại mật khẩu, đổi mật khẩu bắt buộc lần đầu, đồng ý xử lý dữ liệu cá nhân, hồ sơ cá nhân                               | ✅          |
| **Thông báo và nhật ký**                              | Chuông thông báo, trang thông báo, nhật ký thao tác của doanh nghiệp (lọc, xuất tệp)                                                                                  | ✅          |
| **Gói dịch vụ và doanh nghiệp** _(quản trị nền tảng)_ | Tạo gói và hạn mức; mở tài khoản doanh nghiệp, theo dõi khởi tạo, tạm khoá, gia hạn, chấm dứt                                                                         | ✅          |
| **Tài chính** _(quản trị nền tảng)_                   | Hoá đơn, đánh dấu đã thu, nhắc nợ; doanh nghiệp xem hợp đồng, hoá đơn và thanh toán qua cổng giả lập                                                                  | ✅          |
| **Vận hành** _(quản trị nền tảng)_                    | Giám sát mức dùng của từng doanh nghiệp, nâng cấp cấu trúc dữ liệu hàng loạt, sao lưu và phục hồi, nhật ký nền tảng, tài khoản quản trị                               | ✅          |
| **Tổ chức**                                           | Cấp tổ chức (tối đa 5), sơ đồ tổ chức kéo thả và xuất PDF, chức danh, nhận diện thương hiệu (logo, màu)                                                               | ✅          |
| **Nhân sự và phân quyền**                             | Danh sách nhân viên, hồ sơ, nhập hàng loạt từ tệp, khoá / xoá / ẩn danh; vai trò và 37 quyền                                                                          | ✅          |
| **Quy trình duyệt**                                   | Tạo quy trình, các bước, cách chọn người duyệt, điều kiện áp dụng bước, xem sơ đồ                                                                                     | ✅          |
| **Mẫu đơn**                                           | Lĩnh vực, trình dựng mẫu đơn kéo thả 7 kiểu trường, xem trước, xuất bản, lịch sử phiên bản                                                                            | ✅          |
| **Đơn từ**                                            | Chọn mẫu, soạn và gửi đơn, danh sách đơn, chi tiết và dòng thời gian; duyệt, từ chối, yêu cầu hiệu chỉnh, chuyển tiếp, ghi đè người xử lý, uỷ quyền, hàng đợi việc chung | ✅          |
| **Kho tri thức**                                      | Tải tài liệu, phân quyền đọc, theo dõi đánh chỉ mục, xử lý lại, khoá mô hình riêng, mức dùng                                                                          | ✅          |
| **Hỏi đáp trợ lý**                                    | Hỏi đáp có trích dẫn, xem nguồn, lịch sử hỏi đáp, đánh giá câu trả lời; khối _Tài liệu liên quan_ khi soạn đơn và xem đơn                                             | ✅          |
| **Báo cáo và trang chủ**                              | Trang chủ nền tảng, trang chủ doanh nghiệp, báo cáo doanh thu, báo cáo đơn                                                                                           | ✅          |

### Những gì chưa có

- **Chưa nối backend thật.** Mọi dữ liệu là dữ liệu mẫu, lưu trong trình duyệt. Mã gọi API thật đã viết sẵn, chỉ cần bật chế độ `http` khi backend chạy (mục [12](#12-lệnh-và-biến-môi-trường)).
- **Trợ lý ảo ở chế độ mock không gọi mô hình AI thật.** Câu trả lời do một bộ giả lập trong trình duyệt soạn ra: tìm từ khoá trong tài liệu mẫu và tra đơn mẫu. Nó đủ để thử giao diện, không phản ánh chất lượng trả lời thật.
- **Thanh toán** dùng cổng giả lập `/dev/mock-gateway`, không phải VNPay.
- **Tệp Excel ở mock** là tệp `.xlsx` thật dựng ngay trên trình duyệt (tiêu đề in đậm, cố định khi cuộn, cột rộng theo nội dung); máy chủ thật dựng `.xlsx` phía máy chủ.

---

## 3. Chạy thử trong 5 phút

**Cần cài trước:** [Node.js](https://nodejs.org) bản **20.19 trở lên** (khuyến nghị 22 LTS, đã kèm npm). Kiểm bằng `node -v`.

```bash
cd sflow-frontend
npm ci          # cài thư viện, chỉ cần chạy lần đầu hoặc khi package-lock.json đổi
npm run dev     # bật máy chủ phát triển
```

Khi màn hình in ra `Local: http://localhost:5173/` là xong. Mở trình duyệt:

| Muốn xem              | Mở địa chỉ                            | Đăng nhập                 |
| --------------------- | ------------------------------------- | ------------------------- |
| Khu doanh nghiệp      | http://localhost:5173/t/bcphong/login | `admin` / `Sflow@2026`    |
| Khu quản trị nền tảng | http://localhost:5173/login           | `sysadmin` / `Sflow@2026` |

Không cần backend, không cần cơ sở dữ liệu: chế độ phát triển mặc định chạy bằng dữ liệu mock. Muốn tắt máy chủ thì bấm `Ctrl + C` ở cửa sổ dòng lệnh.

> Trên Windows dùng Git Bash mà `npm ci` báo lỗi `The "file" argument must be of type string`: chạy `export ComSpec='C:\Windows\System32\cmd.exe'` rồi chạy lại.

### Dùng API backend thật

Chỉ dùng chế độ này sau khi backend đã deploy và trả API qua `https://sflow.io.vn`:

```bash
npm run dev:http
```

Lệnh này bật `VITE_API_MODE=http`; Vite chuyển các request `/api/...` tới `https://sflow.io.vn` (có thể đổi bằng `VITE_DEV_PROXY_TARGET` trong `.env.local`). Tài khoản mẫu như `admin / Sflow@2026` chỉ tồn tại ở mock, không dùng để đăng nhập backend thật. Muốn quay lại mock, dừng máy chủ rồi chạy `npm run dev`.

---

## 4. Tài khoản và dữ liệu mẫu

Mật khẩu chung cho **mọi** tài khoản: **`Sflow@2026`** (chỉ đúng ở chế độ mock).

### Ba doanh nghiệp mẫu

| Doanh nghiệp               | Địa chỉ đăng nhập    | Gói                                    | Có gì để xem                                                                                                      |
| -------------------------- | -------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Công ty TNHH BC Phong      | `/t/bcphong/login`   | Gói Tiêu chuẩn, **không có trợ lý ảo** | Màu đỏ mặc định. Nhiều dữ liệu đơn từ nhất: quy trình, mẫu đơn, ~25 đơn ở đủ trạng thái, uỷ quyền, hàng đợi chung |
| Công ty Cổ phần Hoàng Long | `/t/hoanglong/login` | Gói Chuyên nghiệp                      | Màu xanh lam, cây tổ chức đủ 5 cấp. Kho tri thức 11 tài liệu, phiên hỏi đáp mẫu, vài đơn mẫu                      |
| Tập đoàn Công Phong        | `/t/congphong/login` | Doanh nghiệp                           | Màu xanh lục. Kho tri thức có khoá mô hình riêng                                                                  |

Tên ba doanh nghiệp này chỉ dùng cho dữ liệu giả của giao diện. Tài liệu yêu cầu, tài liệu CSDL và dịch vụ trợ lý (`sflow-rag`) dùng bộ tên khác cho cùng ba vai trò trình diễn: BC Phong ứng với An Phát (`anphat`), Hoàng Long với Minh Long (`minhlong`), Công Phong với Đại Việt (`daiviet`) — cùng gói, cùng cách dùng.

### Tài khoản trong mỗi doanh nghiệp

Cả ba doanh nghiệp đều có các tài khoản dưới đây. Tên trùng nhau nhưng là người khác nhau, vì dữ liệu mỗi doanh nghiệp tách riêng.

| Tên đăng nhập  | Là ai                          | Thấy gì                                                     |
| -------------- | ------------------------------ | ----------------------------------------------------------- |
| `admin`        | Quản trị doanh nghiệp          | Đủ 37 quyền, thấy mọi menu                                  |
| `quanly`       | Trưởng phòng (vai trò Quản lý) | Duyệt đơn, xem đơn của đơn vị mình                          |
| `nhanvien`     | Nhân viên                      | Menu rút gọn: tạo đơn, xem đơn của mình, hỏi trợ lý         |
| `moi.vaolam`   | Người mới                      | Lần đầu phải đổi mật khẩu, rồi đồng ý xử lý dữ liệu cá nhân |
| `chua.xacnhan` | Người chưa đồng ý điều khoản   | Chỉ gặp bước đồng ý xử lý dữ liệu cá nhân                   |
| `bi.khoa`      | Tài khoản bị khoá              | Không đăng nhập được                                        |

BC Phong có thêm người ở các phòng để quy trình mẫu có người duyệt thật, ví dụ `giamdoc`, `phogiamdoc`, `ketoan.truong`, `cntt01`, `hotro01`, `hotro02`, `nhansu01`.

**Quản trị nền tảng** (`/login`): `sysadmin` (đủ quyền) · `sa.doimatkhau` (phải đổi mật khẩu) · `sa.ngung` (ngừng hoạt động).

### Gợi ý một vòng tham quan

1. **Đa người thuê:** đăng nhập `admin` ở `bcphong`, đăng xuất, rồi đăng nhập `admin` ở `hoanglong`. Màu, logo, menu, dữ liệu đều khác.
2. **Phân quyền:** đăng nhập `nhanvien` ở `bcphong`. Menu ít hơn hẳn; gõ thẳng địa chỉ trang quản trị, ví dụ `/t/bcphong/users`, sẽ bị báo không có quyền.
3. **Đơn từ:** `nhanvien` → _Đơn từ_ → tạo một đơn nghỉ phép. Đăng nhập `quanly` để thấy đơn đó chờ duyệt rồi duyệt.
4. **Cấu hình quy trình:** `admin` ở `bcphong` → _Quy trình_ → mở một quy trình, xem các bước và sơ đồ.
5. **Trợ lý ảo:** đăng nhập `nhanvien` ở `hoanglong` → _Tri thức và trợ lý ảo_ → hỏi về quy chế nghỉ phép, bấm số `[1]` để xem nguồn.
6. **Quản trị nền tảng:** `sysadmin` ở `/login` → _Doanh nghiệp_, _Tài chính_, _Vận hành_.
7. **Khách mới:** chưa đăng nhập mở `/` → trang giới thiệu: bảng giá, ô nhập mã doanh nghiệp, form _Đăng ký tư vấn_. Gửi một yêu cầu, rồi `sysadmin` → _Doanh nghiệp › Yêu cầu tư vấn_ → _Xem_ → _Tạo doanh nghiệp từ yêu cầu này_ (thông tin điền sẵn).

### Thử các tình huống lỗi

Đăng nhập bằng `admin` ở các địa chỉ dưới đây:

| Địa chỉ              | Kết quả                                                |
| -------------------- | ------------------------------------------------------ |
| `/t/tamkhoa/login`   | Doanh nghiệp đang tạm khoá (chỉ báo khi mật khẩu đúng) |
| `/t/hethan/login`    | Dịch vụ đã hết hạn                                     |
| `/t/chamdut/login`   | Đã chấm dứt dịch vụ                                    |
| `/t/sapmo/login`     | Chưa tới ngày bắt đầu                                  |
| `/t/matketnoi/login` | Không kết nối được dữ liệu doanh nghiệp                |
| `/t/khongco/login`   | Không tìm thấy doanh nghiệp                            |

Tình huống khác:

- Sai mật khẩu 5 lần liên tiếp → tài khoản bị khoá tạm 15 phút.
- Tên đăng nhập `qua.nhanh`, hoặc đăng nhập quá 10 lần trong một phút → báo thao tác quá nhanh kèm đếm ngược.
- Đặt lại mật khẩu: `/reset-password/mock-valid-token` hợp lệ · `mock-expired-token` hết hạn · `mock-used-token` đã dùng · mã khác không hợp lệ.
- Hết phiên: đặt `VITE_MOCK_TOKEN_TTL_MIN=1` trong `.env.local` để phiên hết sau 1 phút.
- Thanh toán: `admin` ở `bcphong` → _Hệ thống › Hợp đồng và hoá đơn_ → tab _Hoá đơn_ → _Thanh toán_. Cổng giả lập có năm nút: thành công · thất bại · thành công nhưng báo về chậm 5 giây · sai chữ ký · số tiền lệch.

### Dữ liệu mock lưu ở đâu, làm sao đặt lại

- Dữ liệu mock lưu trong trình duyệt (`localStorage['sflow.mock.db']`), nên tải lại trang không mất những gì đã sửa.
- **Đặt lại về ban đầu:** mở bảng điều khiển của trình duyệt (`F12` → _Console_), gõ `__sflowDebug.resetDb()` rồi tải lại trang.
- Các lệnh gỡ lỗi khác trong `__sflowDebug`: `session()` xem phiên, `db()` xem toàn bộ dữ liệu mock, `queryKeys()` và `cachedData()` xem bộ đệm, `aiFault('DOWN' | 'SLOW' | 'DAILY_CAP' | null)` giả lập trợ lý lỗi, chậm, hết lượt.

> **Thử nhiều tài khoản cùng lúc (chỉ chế độ mock):** mở nhiều **thẻ trong cùng một cửa sổ**, mỗi thẻ đăng nhập một người (ví dụ `admin`, `quanly`, `nhanvien`). Thẻ mới mở ra đang ở tài khoản vừa đăng nhập gần nhất — đăng xuất ở thẻ đó rồi đăng nhập người khác, thẻ cũ không bị ảnh hưởng. Các thẻ dùng chung dữ liệu giả; một thẻ duyệt đơn thì quay sang thẻ kia là thấy trạng thái mới (danh sách đơn, chi tiết đơn, việc chờ, danh mục mẫu đơn tự tải lại; màn khác mở lại là thấy). **Đừng dùng cửa sổ ẩn danh hay hồ sơ trình duyệt khác** — ở đó dữ liệu giả là một bộ riêng, không thấy thay đổi của cửa sổ thường. Với máy chủ thật, mỗi trình duyệt vẫn chỉ một phiên.

---

## 5. Từ ngữ hay gặp

| Từ                        | Nghĩa                                                                                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tenant**                | Một doanh nghiệp thuê SFLOW. _Mã tenant_ là chữ trên địa chỉ, ví dụ `bcphong` trong `/t/bcphong`                                                                                                                           |
| **Nền tảng**              | Phía cho thuê SFLOW, có khu quản trị riêng `/admin`                                                                                                                                                                        |
| **Gói, mô-đun**           | Gói dịch vụ quyết định doanh nghiệp được dùng mô-đun nào (ví dụ _Gói Tiêu chuẩn_ không có trợ lý ảo) và hạn mức bao nhiêu                                                                                                  |
| **Quyền**                 | Một việc cụ thể được phép làm, ví dụ `TICKET_APPROVE` (duyệt đơn). Có 37 quyền, gom vào **vai trò** rồi gán cho người                                                                                                      |
| **Mẫu đơn**               | Khuôn của một loại đơn: gồm trường nào, ràng buộc gì. Có phiên bản; đơn cũ luôn mở đúng phiên bản lúc gửi                                                                                                                  |
| **Quy trình**             | Chuỗi bước duyệt gắn với mẫu đơn. Mỗi bước nói ai duyệt và khi nào bỏ qua                                                                                                                                                  |
| **Mock**                  | Dữ liệu và máy chủ giả chạy ngay trong trình duyệt, để làm giao diện khi chưa có backend                                                                                                                                   |
| **Bộ điều hợp**           | Mỗi nhóm API có hai bản cùng hình dạng: bản `Http` gọi máy chủ thật, bản `Mock` gọi máy chủ giả. Chỉ một chỗ quyết định dùng bản nào                                                                                       |
| **Mã màn `SCR-xx`**       | Mã của từng màn hình trong tài liệu đặc tả. Trong mã nguồn, `src/config/screens.ts` liệt kê 64 mã; trang thông báo xử lý dữ liệu cá nhân ở lần đăng nhập đầu (SCR-72) là trang chặn, khai riêng bằng `PRIVACY_NOTICE_PATH` |
| **Mã thông báo `MSG-xx`** | Mã của từng câu báo cho người dùng. Câu chữ nằm trong tệp ngôn ngữ, khoá `msg.MSG-xx`                                                                                                                                      |

---

# Phần B — Làm việc với mã nguồn

## 6. Công nghệ

| Dùng để                                        | Thư viện                        | Phiên bản   |
| ---------------------------------------------- | ------------------------------- | ----------- |
| Dựng giao diện                                 | React                           | 18.3        |
| Công cụ chạy và đóng gói                       | Vite                            | 6.4         |
| Ngôn ngữ                                       | TypeScript (chế độ nghiêm ngặt) | 5.9         |
| Bộ thành phần giao diện                        | Ant Design + @ant-design/icons  | 5.29 · 5.6  |
| Lấy và lưu đệm dữ liệu máy chủ                 | TanStack Query                  | 5.104       |
| Trạng thái phía trình duyệt (phiên, giao diện) | Zustand                         | 5.0         |
| Gọi HTTP                                       | Axios                           | 1.20        |
| Đường dẫn trang                                | React Router (kiểu khai báo)    | 7.18        |
| Đa ngôn ngữ                                    | i18next + react-i18next         | 24.2 · 15.7 |
| Ngày giờ                                       | Day.js                          | 1.11        |
| Kéo thả                                        | dnd-kit                         | 6.3         |
| Biểu đồ                                        | Recharts                        | 2.15        |
| Xuất PDF                                       | html2canvas + jsPDF             | 1.4 · 4.2   |
| Chuyển động                                    | Motion                          | 13.4        |
| Kiểm thử tự động                               | Playwright                      | 1.59        |
| Kiểm mã                                        | ESLint + Prettier               | 9.39 · 3.9  |

Phông chữ **Inter** lưu ngay trong dự án (`public/fonts/`, giấy phép OFL), không tải từ máy chủ ngoài. Sơ đồ quy trình và sơ đồ tổ chức tự vẽ bằng HTML/SVG, không dùng thư viện sơ đồ. Từng thư viện dùng ở đâu, dùng thế nào ghi chi tiết ở `docs/frontend-technologies.md`.

---

## 7. Bản đồ thư mục

Quy tắc chia: bên ngoài chia theo **chức năng** (`features/`, mỗi thư mục ứng với một module nghiệp vụ), bên trong chia theo **vai trò** (`api/`, `pages/`, `components/`…). Thứ dùng ở hai chức năng trở lên thì đưa xuống phần **dùng chung**.

```text
sflow-frontend/
├── e2e/                        kiểm thử tự động Playwright
│   ├── journeys/               mỗi tệp một nhóm màn
│   └── fixtures/               tài khoản, hàm đăng nhập, tiện ích thao tác antd
├── public/fonts/               phông Inter + giấy phép
├── vite.config.ts              bí danh @ = src · proxy /api · loại mã mock và mã dev khỏi bản dựng
├── eslint.config.js            luật hướng phụ thuộc + luật bảo mật
├── playwright.config.ts
└── src/
    ├── main.tsx                điểm khởi động: ngôn ngữ, bộ xử lý lỗi chung, khôi phục phiên
    ├── App.tsx                 bọc ứng dụng: màu theo tenant, ngôn ngữ antd, bộ đệm truy vấn
    │
    ├── routes/                 KHAI BÁO ĐƯỜNG DẪN, không chứa giao diện
    │   ├── pageRegistry.ts     mã màn → tệp trang (tải lười)
    │   ├── screenRoutes.tsx    bọc mọi màn: bắt lỗi → tải lười → kiểm quyền
    │   └── guards/             RequireAuth · RequireModule · RequirePermission
    │
    ├── features/               MỘT THƯ MỤC = MỘT MODULE NGHIỆP VỤ
    │   ├── auth/               đăng nhập, mật khẩu, hồ sơ cá nhân
    │   ├── common/             trang trạng thái hệ thống, nhật ký doanh nghiệp
    │   ├── notification/       trang thông báo
    │   ├── platform/           gói, doanh nghiệp, hoá đơn, vận hành (khu quản trị nền tảng)
    │   ├── organization/       cấp tổ chức, sơ đồ, chức danh, vai trò, nhân viên, thương hiệu
    │   ├── workflow/           quy trình, bước, điều kiện, sơ đồ
    │   ├── form-template/      lĩnh vực, mẫu đơn, trình dựng, phiên bản
    │   ├── ticket/             tạo, xem, xử lý đơn; uỷ quyền; hàng đợi chung
    │   ├── assistant/          kho tri thức, hỏi đáp trợ lý, mức dùng
    │   ├── report/             trang chủ và báo cáo
    │   └── <feature>/          api/ · components/ · pages/ · types/ · utils/
    │
    ├── components/             THÀNH PHẦN GIAO DIỆN DÙNG CHUNG
    │   ├── layout/             khung ứng dụng: thanh bên, thanh trên, menu
    │   ├── page/ feedback/ form/ modal/ status/ upload/   khung trang, thông báo lỗi, biểu mẫu…
    │   ├── data-table/         bảng có lọc, sắp xếp, phân trang theo địa chỉ trang
    │   ├── form-renderer/      bộ dựng biểu mẫu động từ cấu trúc mẫu đơn
    │   ├── chart/ diagram/ org/   biểu đồ, sơ đồ quy trình, cây tổ chức
    │   ├── knowledge/          popup nguồn trích dẫn, khối tài liệu liên quan
    │   └── brand/ rbac/ user/ notification/ motion/ a11y/ form-category/
    │
    ├── lib/                    HẠ TẦNG, không có giao diện nghiệp vụ
    │   ├── api/                Axios, bộ chặn yêu cầu / phản hồi, ánh xạ lỗi, chọn mock hay thật
    │   ├── query/              bộ đệm truy vấn, khoá truy vấn, useAppMutation
    │   ├── store/              mã đăng nhập, phiên, trạng thái giao diện
    │   ├── i18n/  theme/  motion/   ngôn ngữ, màu và cỡ chữ, chuyển động
    │   └── forms/ knowledge/ export/ directory/ notification/   logic dùng chung nhiều chức năng
    │
    ├── config/                 danh mục 64 màn · 37 quyền · mô-đun · mã thông báo · biến môi trường
    ├── hooks/                  useTenantCode · usePermission · useModuleEnabled …
    ├── types/  utils/          kiểu dùng chung, tiện ích không dính nghiệp vụ
    ├── locales/vi/  en/        chữ hiển thị, mỗi ngôn ngữ 10 tệp
    ├── dev/                    trang chỉ có khi chạy dev: demo chuyển động, cổng thanh toán giả
    └── testing/mocks/          MÁY CHỦ GIẢ: mọi xxxMockApi.ts, dữ liệu mẫu (seed/), luật nghiệp vụ giả lập (engine/)
```

**Ai được import ai** (ESLint tự chặn khi viết sai):

| Từ \ Tới        | Phần dùng chung | Chức năng khác | Chính chức năng đó | `routes/` |
| --------------- | --------------- | -------------- | ------------------ | --------- |
| Phần dùng chung | ✅              | ❌             | —                  | ❌        |
| `features/<f>/` | ✅              | ❌             | ✅                 | ❌        |
| `routes/`       | ✅              | chỉ `pages/`   | —                  | ✅        |

Ngoại lệ duy nhất: `testing/mocks/` được đọc `api/` và `types/` của chức năng mà nó giả lập.

---

## 8. Một cú bấm đi qua những đâu

Mọi dữ liệu đi **một chiều**, nên thấy lỗi là biết nó nằm ở tầng nào. Ví dụ người dùng mở trang _Danh sách đơn_:

```text
TicketListPage.tsx            trang: chỉ vẽ giao diện và gọi hook
   │
   ▼
ticketQueries.ts              hook: useQuery / useAppMutation, quản lý bộ đệm và trạng thái tải
   │
   ▼
ticketApi.ts                  cổng: khai báo các hàm (listTickets, submitTicket…) và chọn bộ điều hợp
   │
   ├── VITE_API_MODE=http ──► ticketHttpApi.ts ──► Axios ──► /api/... ──► máy chủ thật
   └── VITE_API_MODE=mock ──► testing/mocks/ticketMockApi.ts ──► dữ liệu mẫu trong trình duyệt
```

- Hai bộ điều hợp có **cùng hình dạng**, nên trang không biết mình đang chạy mock hay thật.
- **Chỉ một chỗ** chọn bộ điều hợp: `src/lib/api/selectAdapter.ts`.
- Trang **không được** import Axios, bộ điều hợp hay dữ liệu mock (ESLint chặn).
- Bản dựng production thay mọi mã mock bằng mô-đun rỗng, và từ chối chạy nếu bị đặt chế độ mock.

---

## 9. Đường dẫn và phân quyền

| Khu               | Tiền tố          | Ví dụ                                                                    |
| ----------------- | ---------------- | ------------------------------------------------------------------------ |
| Công khai         | —                | `/login` · `/t/:tenantCode/login` · `/forgot-password` · `/status/:kind` |
| Quản trị nền tảng | `/admin`         | `/admin/tenants` · `/admin/packages` · `/admin/invoices`                 |
| Doanh nghiệp      | `/t/:tenantCode` | `/t/bcphong/tickets` · `/t/bcphong/org/chart` · `/t/hoanglong/assistant` |

- **Một nguồn duy nhất:** `src/config/screens.ts` khai báo đường dẫn, quyền cần có, mô-đun và vị trí menu của cả 64 màn. Đường dẫn dựng bằng `pathOf('SCR-54', { tenantCode, ticketId })`, không viết chuỗi tay.
- **Kiểm ba lớp** trước khi vào một màn: `RequireAuth` (đã đăng nhập, đúng khu, đúng doanh nghiệp) → `RequireModule` (gói có mô-đun này) → `RequirePermission` (có mã quyền).
- **Menu** chỉ hiện mục người dùng vừa có quyền vừa được gói cho phép. Mục không đủ điều kiện thì **ẩn**, không làm mờ.
- Nút trong trang hiện theo **mã quyền**, không theo tên vai trò: `usePermission('TICKET_APPROVE')`.
- Mã tenant trên địa chỉ chỉ đọc qua `src/hooks/useTenantCode.ts`. Sau khi đăng nhập, máy chủ lấy doanh nghiệp từ mã đăng nhập, không tin địa chỉ trang.

> ⚠️ Ẩn menu và chặn đường dẫn ở trình duyệt **chỉ giúp trải nghiệm**, không phải lớp bảo mật. Máy chủ phải tự kiểm quyền ở mọi API.

---

## 10. Phiên đăng nhập và xử lý lỗi

### Phiên

- Mã đăng nhập (JWT, hạn 8 giờ) lưu ở `localStorage`, khoá `sflow.token`. **Chỉ** `lib/store/token.ts` được đọc, ghi. Chế độ mock giữ thêm một bản ở `sessionStorage` của từng thẻ để mỗi thẻ đăng nhập một tài khoản.
- Mã đăng nhập **không chứa quyền**. Quyền, mô-đun của gói, thương hiệu và ngôn ngữ nạp từ API `me` sau khi đăng nhập và mỗi lần tải lại trang, nên gỡ quyền có hiệu lực gần như ngay.
- Không có mã làm mới: hết 8 giờ phải đăng nhập lại.
- `lib/store/sessionActions.ts` là chỗ **duy nhất** bắt đầu và kết thúc phiên. Đăng nhập thì dọn sạch bộ đệm (đổi sang doanh nghiệp B không còn sót dữ liệu của A); đăng xuất hay hết phiên thì tải lại trang cứng.
- Lần đăng nhập đầu: đổi mật khẩu bắt buộc → đồng ý xử lý dữ liệu cá nhân → vào ứng dụng.
- Tab khác đổi tài khoản thì tab hiện tại tự tải lại (chế độ mock thì không — mỗi tab một phiên).

### Lỗi: một chỗ chuẩn hoá, một chỗ quyết định, một chỗ hiển thị

```text
Phản hồi lỗi ──► responseInterceptor   chuẩn hoá thành AppError { status, code: MSG-xx, … }
            ──► errorMapping           hàm thuần: lỗi này thì phải làm gì
            ──► errorHandler           điều hướng, kết thúc phiên, tải lại dữ liệu
            ──► notifier / trang trạng thái / chữ đỏ dưới ô nhập
```

| Mã HTTP              | Người dùng thấy gì                                                             |
| -------------------- | ------------------------------------------------------------------------------ |
| 400                  | Chữ đỏ dưới từng ô nhập sai                                                    |
| 401                  | Về trang đăng nhập, báo phiên hết hạn; đăng nhập lại thì quay đúng màn đang dở |
| 403                  | Trang báo đúng lý do: không đủ quyền · mô-đun ngoài gói · doanh nghiệp bị khoá |
| 404                  | Trang "không tìm thấy" khi đọc, thông báo khi ghi                              |
| 409                  | Thông báo dữ liệu vừa bị người khác đổi, rồi tải lại                           |
| 422                  | Thông báo, giữ nguyên những gì đang nhập                                       |
| 429                  | Đếm ngược theo `Retry-After`, hoặc trang vượt hạn mức                          |
| 500 · 503 · mất mạng | Thông báo chung kèm mã tham chiếu; **không bao giờ** lộ chi tiết kỹ thuật      |

Trang **không tự viết `try/catch`**. Thao tác ghi dùng `useAppMutation`; màn cần báo lỗi ngay tại chỗ (đăng nhập, biểu mẫu) khai `errorMode: 'inline'`.

---

## 11. Giao diện, ngôn ngữ, chuyển động

**Giao diện theo doanh nghiệp**

- Phong cách theo bản thiết kế mẫu trên Figma: chữ Inter, thang xám Slate, bo góc 8 px, thanh bên 240 px, thanh trên 72 px.
- Màu, cỡ chữ, khoảng cách chỉ khai ở **một tệp**: `src/lib/theme/tokens.ts`. Thành phần lấy qua `theme.useToken()`, không viết mã màu tay.
- Màu đỏ `#C8102E` chỉ là **mặc định**. Doanh nghiệp đổi màu, logo, tên hiển thị ở trang _Nhận diện thương hiệu_; màu đi vào Ant Design qua `buildTheme()` ở `src/lib/theme/tenantTheme.ts`.
- Màn đăng nhập của doanh nghiệp hiện đúng logo, màu, tên của doanh nghiệp đó ngay cả trước khi đăng nhập.

**Ngôn ngữ**

- Tiếng Việt và tiếng Anh, đổi ngay không tải lại. Người dùng doanh nghiệp: lưu vào hồ sơ trên máy chủ. Quản trị nền tảng và người chưa đăng nhập: lưu ở trình duyệt.
- Chữ nằm ở `src/locales/{vi,en}/`, 10 tệp mỗi ngôn ngữ: `common.json` (chữ chung và mọi mã `MSG-*`) cùng 9 tệp theo phân hệ (`a_platform` … `i_assistant`). Tên của mọi màn (`screens.SCR-xx`) nằm ở `common.json`.
- Gói tải đầu chỉ chứa ba tệp tiếng Việt mà khung trang và màn đăng nhập cần (`common`, `b_auth`, `g_notify`). Các tệp còn lại — và toàn bộ tiếng Anh — tải cùng lúc với trang dùng chúng: mỗi trang khai tệp dịch của mình ở hằng `NS` trong `src/routes/pageRegistry.ts`. Thành phần dùng chung (`components/`, `lib/`, `hooks/`) chỉ dùng ba tệp nạp sẵn.
- **Không viết chữ hiển thị thẳng vào JSX.** Mọi chuỗi qua `t()` hoặc `<Trans>`.
- Tệp `vi` và `en` cùng tên phải có **cùng tập khoá và cùng tham số `{{...}}`**.

**Chuyển động**

- Dùng Motion và CSS, chỉ ở những chỗ có ích (chuyển màn, mở popup…). Người dùng bật _giảm chuyển động_ trong hệ điều hành thì hiệu ứng tự tắt.
- Đã có: chuyển màn, màn chờ khởi động, thanh trên đổi nền khi cuộn, tiêu đề tách từ, số đếm, và vi tương tác — thẻ bấm được nhấc lên khi rê chuột, mũi tên của nút _Đăng nhập_, gạch chân liên kết, vòng focus khi đi bằng bàn phím, ô nhập sai rung khi bấm gửi, biểu tượng hộp báo thành công bật nhẹ; hình vẽ nét (minh hoạ màn đăng nhập, dấu tích thành công, trạng thái rỗng, sơ đồ quy trình, dòng thời gian của đơn), hé lộ bằng khung cắt, tên ở danh sách bay sang tiêu đề trang chi tiết, khối và hàng hiện lệch nhịp, danh sách tự sắp xếp khi lọc thêm bớt.
- Thẻ mới muốn có hiệu ứng rê chuột: thêm `className="sflow-lift"` vào phần tử mang nền của thẻ. Liên kết chữ đứng riêng: `<TransitionLink underline>`. Ô nhập lỗi rung tự áp cho mọi biểu mẫu antd, không cần làm gì. Danh sách → chi tiết: `<TransitionLink shared>` ở danh sách, `data-shared-target` trên tên ở tiêu đề trang chi tiết. Danh sách đổi theo bộ lọc: thay `.map()` bằng `<AnimatedList>`. Khối hiện lệch nhịp: `useStaggerReveal`, bảng: `<ServerTable staggerRows>`.
- Xem thử mọi hiệu ứng ở `/dev/motion` (chỉ có khi chạy dev). Danh sách hiệu ứng và chỗ chỉnh ở `docs/motion-language.md`.

---

## 12. Lệnh và biến môi trường

### Lệnh

| Lệnh                              | Việc                                                          |
| --------------------------------- | ------------------------------------------------------------- |
| `npm run dev`                     | Bật máy chủ phát triển ở cổng 5173 (mặc định chế độ mock)     |
| `npm run build`                   | Kiểm kiểu rồi dựng bản production vào `dist/` (chế độ `http`) |
| `npm run preview`                 | Chạy thử bản đã dựng ở cổng 4173                              |
| `npm run typecheck`               | Kiểm kiểu TypeScript                                          |
| `npm run lint`                    | ESLint, không cho phép cảnh báo nào                           |
| `npm run format` · `format:check` | Prettier: định dạng lại / chỉ kiểm                            |
| `npm run test:e2e`                | Chạy kiểm thử Playwright                                      |

Trước khi đẩy mã: `npm run typecheck && npm run lint && npm run build && npm run test:e2e`.

### Biến môi trường

Chép `.env.example` thành `.env.local` rồi sửa. Tệp `.env*` thật **không đưa lên Git**.

> ⚠️ Mọi biến `VITE_*` đều bị nhúng vào mã gửi xuống trình duyệt. **Không bao giờ đặt bí mật, khoá API hay mật khẩu thật ở đây.**

| Biến                      | Ý nghĩa                                                                                          | Mặc định                    |
| ------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- |
| `VITE_API_MODE`           | `mock` = dữ liệu giả · `http` = gọi API thật qua `/api`                                          | dev: `mock` · build: `http` |
| `VITE_DEV_PROXY_TARGET`   | Chỉ khi dev: proxy `/api` chuyển tới cửa vào của cụm máy chủ (Traefik), từ đó chia cho 8 service | `https://sflow.io.vn`       |
| `VITE_MOCK_LATENCY_MS`    | Chỉ mock: độ trễ giả lập mỗi lời gọi (mili giây)                                                 | `400`                       |
| `VITE_MOCK_TOKEN_TTL_MIN` | Chỉ mock: hạn của mã đăng nhập giả (phút)                                                        | `480`                       |

**Chuyển sang API thật:** đặt `VITE_API_MODE=http` và trỏ `VITE_DEV_PROXY_TARGET` vào cụm đang chạy backend. Đường dẫn API đã theo đúng tài liệu API, không phải sửa dòng mã nào.

---

## 13. Kiểm thử

```bash
npm run test:e2e                                          # toàn bộ, Edge hai lượt (bình thường + giảm chuyển động)
npx playwright test e2e/journeys/l09-tickets.spec.ts      # một tệp
npx playwright test -g "Hành trình xuyên module"          # một ca theo tên
PW_FIREFOX=1 npx playwright test --project=firefox        # chỉ Firefox (cài một lần: npx playwright install firefox)
```

Toàn bộ khoảng 190 ca mỗi lượt, chạy tuần tự một trình duyệt; cả hai lượt Edge mất khoảng một giờ. Chạy cả bộ lâu thì thêm `--global-timeout=7200000` để không treo vô hạn.

- Playwright tự bật máy chủ dev ở chế độ mock. Nếu đang có máy chủ dev chạy sẵn ở cổng 5173 thì nó dùng lại; nên tắt máy chủ của mình trước để kết quả ổn định.
- **Trên máy phát triển** chạy bằng Microsoft Edge cài sẵn, hai lượt: bình thường và giảm chuyển động. Không cần tải trình duyệt.
- **Trên CI** chạy thêm Chrome và Firefox, có quay video khi lỗi.

Các tệp trong `e2e/journeys/`:

| Tệp                      | Kiểm                                                                  |
| ------------------------ | --------------------------------------------------------------------- |
| `auth-session`           | Đăng nhập, đăng xuất, chặn quyền, đổi doanh nghiệp, lần đăng nhập đầu |
| `motion-foundation`      | Chuyển động nền, chế độ giảm chuyển động                              |
| `motion-text`            | Tiêu đề tách từ, số đếm                                               |
| `motion-micro`           | Vi tương tác: thẻ, nút, liên kết, vòng focus, ô lỗi rung, thành công  |
| `motion-shape`           | Vẽ nét, hé lộ bằng khung cắt                                          |
| `motion-layout`          | Phần tử chung, lệch nhịp, danh sách tự sắp xếp, trình diễn theo bước  |
| `l01-notification-audit` | Thông báo, nhật ký doanh nghiệp                                       |
| `l02-packages-tenants`   | Gói dịch vụ, vòng đời doanh nghiệp                                    |
| `l03-billing`            | Hoá đơn, thanh toán                                                   |
| `l04-operations`         | Giám sát, nâng cấp, sao lưu, tài khoản nền tảng                       |
| `l05-organization`       | Cấp tổ chức, sơ đồ, chức danh, thương hiệu                            |
| `l06-users-roles`        | Nhân viên, nhập hàng loạt, vai trò, hồ sơ cá nhân                     |
| `l07-workflows`          | Quy trình, bước, điều kiện, sơ đồ                                     |
| `l08-forms`              | Lĩnh vực, mẫu đơn, trình dựng, phiên bản                              |
| `l09-tickets`            | Tạo và theo dõi đơn                                                   |
| `l10-processing`         | Duyệt, từ chối, hiệu chỉnh, chuyển tiếp, uỷ quyền, hàng đợi           |
| `l11-knowledge`          | Kho tri thức, khoá mô hình, mức dùng                                  |
| `l12-assistant`          | Hỏi đáp trợ lý, lịch sử, tài liệu liên quan                           |
| `l13-reports`            | Bảng điều khiển nền tảng và doanh nghiệp, hai trang báo cáo           |
| `l14-acceptance`         | Nghiệm thu xuyên module: khởi tạo doanh nghiệp mới → tổ chức → quy trình → mẫu đơn → gửi, duyệt đơn → báo cáo; cây tổ chức khác nhau, sửa quy trình khi đơn đang chạy, trợ lý không lộ tài liệu doanh nghiệp khác, bỏ qua câu ra lệnh trong tài liệu, không trích tài liệu đã xoá |

**Đo bản dựng** (không cài vào dự án, chạy khi cần): `npm run build` in kích thước từng khối kèm gzip; Lighthouse khổ máy tính đo trên `npm run preview` (cổng 4173), ví dụ `npx lighthouse http://localhost:4173/login --preset=desktop`. Đo màn sau đăng nhập cần giữ phiên — cách làm ở `docs/frontend-technologies.md` mục Lighthouse.

Tên ca kiểm thử viết bằng lời, đọc là hiểu, ví dụ: _"Nhân viên không có quyền xem nhật ký: không thấy mục menu; gõ thẳng địa chỉ thì bị báo không có quyền"_.

---

## 14. Quy ước viết mã và cách thêm một màn

### Đặt tên

| Loại                               | Quy ước                                                           | Ví dụ                   |
| ---------------------------------- | ----------------------------------------------------------------- | ----------------------- |
| Thư mục chức năng                  | chữ thường, gạch ngang                                            | `form-template/`        |
| Thành phần, trang                  | PascalCase, xuất có tên                                           | `TicketListPage.tsx`    |
| Trang                              | hậu tố `Page`, một tệp một màn                                    | `TicketComposePage.tsx` |
| Popup có logic riêng               | hậu tố `Modal`                                                    | `ForwardStepModal.tsx`  |
| Tệp không phải thành phần          | camelCase                                                         | `selectAdapter.ts`      |
| Cổng · bộ điều hợp · hook truy vấn | `xxxApi.ts` · `xxxHttpApi.ts` · `xxxMockApi.ts` · `xxxQueries.ts` | `ticketApi.ts`          |
| Hook                               | tiền tố `use`                                                     | `usePermission.ts`      |
| Kho trạng thái                     | hậu tố `Store`, ở `lib/store/`                                    | `sessionStore.ts`       |
| Khoá dịch                          | `<tệp ngôn ngữ>:<màn>.<thành phần>`                               | `b_auth:login.submit`   |

### Quy tắc

- **Viết cho người mới đi làm đọc trôi:** mỗi hàm một việc, tên đủ nghĩa, kiểm điều kiện rồi `return` sớm, tách biến trung gian khi một dòng quá dày.
- **Mọi tệp mã mở đầu bằng 1–3 câu chú thích** nói tệp làm gì. Thành phần, hook, hàm và kiểu được `export` có chú thích TSDoc `/** … */` 1–2 câu.
- **Chú thích viết bằng lời, không ghi mã tài liệu** (`SCR-`, `MSG-`, `FR-`…), kể cả chỗ mã làm khác hoặc làm thêm so với tài liệu, để người đọc không phải mở tài liệu mới hiểu. Ngoại lệ: mã là giá trị chạy thật trong code, như `pathOf('SCR-36', …)` hay `'MSG-50'`.
- **Thứ dùng ở hai chức năng trở lên** chuyển xuống phần dùng chung, không chép mã giữa các chức năng.
- **Dữ liệu máy chủ** để ở TanStack Query, không chép sang Zustand.
- **Thông báo** dùng `MessageText` hoặc `useNotify()`; hộp xác nhận dùng `modal.confirm` của antd qua `App.useApp()`.
- **Trạng thái đang tải, lỗi, rỗng** dùng `QueryStateView`.
- Không `any`, không `console.*`, không chèn HTML thô, không nuốt lỗi bằng `catch {}` rỗng.

### Thêm một màn

Lấy màn _Báo cáo đơn_ làm mẫu:

1. **Danh mục:** thêm một mục ở `src/config/screens.ts` (đường dẫn, quyền, mô-đun, mục menu) và một dòng ở `src/routes/pageRegistry.ts`; đường dẫn, kiểm quyền, menu tự sinh.
2. **Kiểu dữ liệu:** `features/report/types/`.
3. **Cổng và bộ HTTP:** `features/report/api/tenantReportApi.ts` + `tenantReportHttpApi.ts`.
4. **Bộ mock:** `src/testing/mocks/tenantReportMockApi.ts`; cổng nạp nó bằng `import('@/testing/mocks/tenantReportMockApi')`.
5. **Hook:** `features/report/api/reportQueries.ts`, dùng `useQuery` hoặc `useAppMutation`.
6. **Trang:** `features/report/pages/TicketReportPage.tsx`, dùng `PageContainer`, `PageHeader`, `QueryStateView`.
7. **Chữ:** thêm khoá vào `src/locales/vi/h_report.json` và `en/h_report.json`. Trang dùng chữ của phân hệ khác thì khai thêm tệp đó ở `NS` của `pageRegistry.ts` — thiếu thì màn hiện nguyên khoá dịch.
8. **Kiểm thử:** thêm tệp vào `e2e/journeys/`.
9. **Công nghệ mới** (thư viện, API trình duyệt) thì ghi vào `docs/frontend-technologies.md`.

---

## 15. Bảo mật

**Đã có trong mã**

| Biện pháp                                                                                 | Ở đâu                                                  |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Mã đăng nhập chỉ một mô-đun đọc / ghi; gửi bằng header `Authorization`, không dùng cookie | `lib/store/token.ts` · `lib/api/requestInterceptor.ts` |
| Không gửi mã đăng nhập tới API công khai                                                  | `lib/api/paths.ts`                                     |
| Quyền lấy từ API, không đọc từ mã đăng nhập                                               | `lib/store/sessionActions.ts`                          |
| Kiểm địa chỉ quay về sau đăng nhập (chống chuyển hướng ra trang lạ)                       | `utils/url.ts`                                         |
| Kiểm định dạng mã tenant trước khi ghép vào đường dẫn API                                 | `hooks/useTenantCode.ts`                               |
| Dọn sạch bộ đệm khi đổi phiên; tải lại cứng khi đăng xuất                                 | `lib/store/sessionActions.ts`                          |
| Cấm chèn HTML thô, `eval`, `console`                                                      | `eslint.config.js`                                     |
| Câu báo lỗi chỉ đi qua mã `MSG-*`, không lộ chi tiết kỹ thuật                             | `lib/api/errorMapping.ts` · `components/feedback/`     |
| Mã mock và trang dev không có trong bản dựng production                                   | `vite.config.ts`                                       |
| Chỉ chuyển sang cổng thanh toán khi địa chỉ là `https:` (chặn `javascript:`, địa chỉ lạ)  | `features/platform/api/paymentHttpApi.ts`              |
| Thẻ mở tệp PDF gốc bị cắt `opener` — trang trong thẻ không với ngược về ứng dụng           | `components/knowledge/SourceModal.tsx`                 |
| Máy chủ dev từ chối `/__open-in-editor` (lỗ hổng chạy lệnh của Vite ≤ 6.4.3 trên Windows) | `vite.config.ts`                                       |

**Header bảo mật — đặt ở `nginx.conf` của ảnh giao diện**

Mã đăng nhập đọc được bằng JavaScript, nên các header sau là **bắt buộc**:

```text
Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com;
                         style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:;
                         connect-src 'self' https://static.cloudflareinsights.com https://cloudflareinsights.com;
                         frame-ancestors 'none'; base-uri 'self'; form-action 'self'
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=31536000
```

- Đặt ở khối `server` **và lặp lại** trong hai `location` có `add_header` riêng (`index.html`, tệp tĩnh): nginx không kế thừa `add_header` của khối ngoài khi khối trong tự đặt. Sửa header thì sửa cả ba chỗ.
- `cloudflareinsights.com`: Cloudflare tự chèn script đo lượt truy cập (`beacon.min.js`) vào trang đi qua nó — không có trong mã giao diện, là nguồn ngoài duy nhất được phép.
- `style-src 'unsafe-inline'` cần vì Ant Design 5 chèn thẻ `<style>` lúc chạy. Muốn bỏ thì truyền nonce qua `ConfigProvider csp` (máy chủ phải sinh nonce cho mỗi lần trả trang).
- `Referrer-Policy: no-referrer` vì mã đặt lại mật khẩu nằm trên địa chỉ trang.
- `img-src` không có `blob:`: mã đọc ảnh (logo, ảnh đại diện) qua data URL — đừng đổi sang `URL.createObjectURL` cho thẻ ảnh. Đi mọi tuyến của bốn vai trò trên bản chạy thật mang đúng header này: không vi phạm nào (đo 30/11/2026).
- **Không cần CORS:** Traefik phục vụ giao diện ở `/` và chuyển `/api/**` tới các service, cùng một origin. Khi dev, proxy của Vite làm việc này.

---

## 16. Xử lý sự cố

| Hiện tượng                                                                    | Cách xử lý                                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm ci` báo `The "file" argument must be of type string` (Windows, Git Bash) | Chạy `export ComSpec='C:\Windows\System32\cmd.exe'` rồi chạy lại                                 |
| `Port 5173 is in use`                                                         | Một máy chủ dev khác đang chạy. Tắt nó đi; cổng cố định để khớp Playwright                       |
| Không thấy menu _Tri thức và trợ lý ảo_                                       | Doanh nghiệp `bcphong` dùng _Gói Tiêu chuẩn_, không có trợ lý. Dùng `hoanglong` hoặc `congphong` |
| Đăng nhập tài khoản thứ hai thì tab kia bị đăng xuất                          | Đúng thiết kế với máy chủ thật: một trình duyệt một phiên. Chế độ mock: mỗi tab một phiên        |
| Cửa sổ ẩn danh không thấy mẫu đơn, đơn vừa tạo ở cửa sổ thường                | Chế độ mock lưu dữ liệu giả trong trình duyệt; ẩn danh là bộ riêng. Dùng tab cùng cửa sổ         |
| Dữ liệu mock lạ, hoặc muốn làm lại từ đầu                                     | `F12` → _Console_ → `__sflowDebug.resetDb()`, rồi tải lại trang                                  |
| Playwright báo thiếu `ffmpeg`                                                 | Máy phát triển đã tắt quay video; nếu bật thì chạy `npx playwright install ffmpeg`               |
| Playwright không mở được trình duyệt                                          | Cần Microsoft Edge cài sẵn, hoặc `npx playwright install chromium` rồi đổi `channel`             |
| Bật `VITE_API_MODE=http` thì mọi trang báo lỗi kết nối                        | Backend chưa chạy hoặc `VITE_DEV_PROXY_TARGET` trỏ sai                                           |

---

## 17. Tài liệu liên quan

Thư mục `docs/` ở gốc repo:

| Tệp                        | Đọc khi cần                                                          |
| -------------------------- | -------------------------------------------------------------------- |
| `01-requirements.md`       | Yêu cầu: hệ thống phải làm gì, quy tắc nghiệp vụ                     |
| `02-specification.md`      | Đặc tả từng màn hình, popup, câu thông báo — **chuẩn cho giao diện** |
| `04-architecture.md`       | Kiến trúc tổng thể, frontend ở §5                                    |
| `07-api-specification.md`  | Danh mục API mà bộ điều hợp HTTP gọi tới                             |
| `11-project-structure.md`  | Cấu trúc thư mục toàn dự án                                          |
| `frontend-technologies.md` | Mỗi thư viện, kỹ thuật frontend dùng ở đâu, dùng thế nào             |
| `motion-language.md`       | Các hiệu ứng chuyển động và chỗ chỉnh                                |
