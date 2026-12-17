# Lỗi backend phát hiện khi kiểm thử tích hợp

| | |
|---|---|
| **Tên tài liệu** | Lỗi backend phát hiện khi kiểm thử tích hợp frontend ↔ backend `sflow.io.vn` |
| **Phiên bản** | v1.28 |
| **Ngày** | 17/12/2026 |
| **Trạng thái** | Draft — gửi nhóm backend |

**Cập nhật triển khai 29/11/2026:** BE-17, BE-108, BE-118, BE-119 đã sửa trong commit backend `8a0c771`, BE-120 trong commit frontend `fad7690` (bổ sung CSP Cloudflare Insights trong bản `sflow-frontend:2026.11.29.prod3`). Toàn bộ reactor `mvn test` đạt (ticket-service 28/28); các ca hồi quy chạy lại được trên PostgreSQL. Đã deploy: `org-service:2026.11.29.befix1`, `ticket-service:2026.11.29.befix1`, `sflow-frontend:2026.11.29.prod3`; các service khác giữ nguyên (`auth`/`form`/`workflow` `2026.11.27.befix2`, `rag-service` `2026.11.26.befix1`). Sau rollout: mọi pod `Ready`, `https://sflow.io.vn/`, `/login`, `/api/t/ptit/auth/login-info` đều `200` (< 1s), đăng nhập nền tảng và doanh nghiệp thành công, trình duyệt không lỗi console hay yêu cầu thất bại. Xem chi tiết từng mục ở phần 3.

**Việc cần sửa sau đợt kiểm 30/11/2026:** mười mục — BE-127, BE-126, BE-125, BE-106, BE-122, BE-124, BE-121, BE-123, BE-128 và dọn dữ liệu kiểm thử — gom ở [§2.1.15](#2115-việc-backend-cần-sửa-sau-đợt-kiểm-30112026), xếp theo thứ tự nên làm, kèm chỗ sửa trong mã và cách kiểm lại.

## Mục lục

1. [Phạm vi và môi trường](#1-phạm-vi-và-môi-trường)
2. [Tóm tắt](#2-tóm-tắt)
3. [Chi tiết từng lỗi](#3-chi-tiết-từng-lỗi)
4. [Phần frontend đã xử lý](#4-phần-frontend-đã-xử-lý)
5. [Dữ liệu kiểm thử cần dọn](#5-dữ-liệu-kiểm-thử-cần-dọn)
6. [Cách kiểm lại sau khi sửa](#6-cách-kiểm-lại-sau-khi-sửa)

---

## 1. Phạm vi và môi trường

Tài liệu gom kết quả của mười một đợt kiểm thử.

| | Đợt 1 — 04/11/2026 | Đợt 2 — 05/11/2026 | Đợt 3 — 06/11/2026 | Đợt 4 — 15/11/2026 |
|---|---|---|---|---|
| **Frontend** | Bản deploy `https://sflow.io.vn`, dựng 03/11/2026 11:43 (gói `index-Y32AGfYy.js`) | Mã mới nhất của nhánh frontend (`bf3bf23` cùng các bản sửa ở mục 4), chạy ở máy bằng `npm run dev:http`. Máy chủ dev chuyển tiếp `/api` tới `https://sflow.io.vn`, nên gọi đúng backend và CSDL thật | Như đợt 2, từ commit `9f03628` cùng các bản sửa ở mục 4.3 | Như đợt 3, mã frontend mới nhất ở máy (`npm run dev:http`) |
| **Backend** | `multi-tenant-sflow-backend-infra`, nhánh `master`, commit `c712d1d` | Như đợt 1 — nhánh `master` trên GitHub vẫn ở `c712d1d` | Bản đang chạy trên `sflow.io.vn`; mã nguồn đọc ở nhánh `main` (đổi tên từ `master`), commit `f9dee1e` | Bản đang chạy trên `sflow.io.vn`; mã nguồn đọc ở nhánh `main`, commit `d2936dc` (13/11/2026) |
| **Cách kiểm** | Playwright trên Edge. Mở 31 màn của khu quản trị nền tảng, F5 ở từng màn, chạy các thao tác chính | Như đợt 1, cộng thêm: gọi thẳng từng điểm cuối để so tên trường với kiểu frontend, thử từng bộ lọc, giả lập lỗi 500 / 403 / mất mạng trong trình duyệt | Khu doanh nghiệp `bcphong`: mở 41 màn, F5 từng màn; so tên trường của 54 điểm cuối đọc với kiểu frontend; thử các thao tác tạo mới bằng bản ghi `QA_TEST_`; giả lập lỗi trong trình duyệt | Kiểm lại cả 48 lỗi: gọi thẳng điểm cuối, so trường của 54 điểm cuối đọc khu doanh nghiệp và 26 điểm cuối phía nền tảng với kiểu frontend; mở 33 màn nền tảng và 40 màn doanh nghiệp, F5 từng màn — không màn nào sập, lỗi tải chỉ ở các màn của BE-17, BE-52; thao tác ghi đầy đủ bằng bản ghi `QA_TEST_` (khởi tạo một doanh nghiệp QA, gói, kỳ hợp đồng, hoá đơn, sao lưu, tài khoản quản trị, tổ chức, nhân viên, quy trình, uỷ quyền) rồi dọn; đọc mã để chỉ nguyên nhân |

- **Đợt 5 — 19/11/2026:** backend `main` commit `7d6b13f` (18/11/2026) cùng `79e032c` (19/11/2026, đọc trên GitHub), bản deploy chạy ảnh `2026.11.19.1`; frontend mới nhất ở máy (`npm run dev:http`). Kiểm lại các mục nhóm backend tự đóng ngày 19/11: gọi thẳng điểm cuối, so trường 23 điểm cuối đọc phía nền tảng và 54 điểm cuối đọc khu doanh nghiệp với kiểu frontend, mở 50 màn doanh nghiệp `ptit` (có đơn `TK-2026-000001` do nhóm backend tạo ngày 18/11) và F5 từng màn, tạm bật trợ lý cho gói *Tiêu chuẩn* để thử kho tri thức rồi trả lại. Tài khoản: `system_admin`; quản trị `ptit_admin` của `ptit` sau lần khởi tạo lại. Cùng ngày, **kiểm theo vai trò**: dựng trong `ptit` một đơn vị, hai chức danh (vai trò mặc định `MANAGER`, `STAFF`), ba nhân viên `QA_TEST_` (Trưởng phòng; Nhân viên gửi đơn; Nhân viên xử lý — cả hai nhân viên chỉ có quyền qua chức danh), một quy trình hai bước (Trưởng phòng duyệt → nhân viên thực hiện, chia đều) và một mẫu đơn; gửi ba đơn, thử duyệt, uỷ quyền, ghi đè người xử lý, yêu cầu hiệu chỉnh → gửi lại → từ chối, thu hồi; mở 23 màn bằng từng vai qua giao diện (`npm run dev:http`); gọi các điểm cuối đọc bằng tài khoản nhân viên để soát quyền.
- **Đợt 6 — 21/11/2026:** backend `main` commit `d6c591c` (20/11/2026, đọc trên GitHub), bản deploy đang chạy; frontend mới nhất ở máy (`npm run dev:http`). Kiểm lại **toàn bộ** BE-01 → BE-78, không dựa vào trạng thái đã ghi: soát tĩnh 244 lời gọi của giao diện (219 tới service Java khớp controller và luật Traefik); gọi thật đủ 108 điểm cuối đọc với khoá thật và so trường với kiểu frontend; mọi thao tác ghi phía nền tảng và phía doanh nghiệp trên dữ liệu `QA_TEST_`; luồng đơn theo bốn vai (quản trị doanh nghiệp, Trưởng phòng, hai nhân viên — quyền nhận qua chức danh): gửi, duyệt, yêu cầu hiệu chỉnh, gửi lại, từ chối, thu hồi, tự huỷ, uỷ quyền, ghi đè người xử lý, chuyển tiếp, tệp đính kèm; mở mọi tuyến của 65 màn với bốn vai (quản trị nền tảng, quản trị doanh nghiệp, Trưởng phòng, nhân viên) và xem ảnh. Không làm: khởi tạo doanh nghiệp mới (dựng cả một cụm CSDL trên máy chạy cụm), phục hồi và nâng cấp cấu trúc trên `ptit`. Cụm ngắt từ 05:32 tới 08:08 UTC; sau khi bật lại, quét lại 108 điểm cuối đọc cho kết quả y hệt.
- **Đợt 7 — 23/11/2026:** backend `main` commit `6d83ae1` (22/11/2026; bốn commit sau `d6c591c`: `d89ba06` migration V15, V16 và lỗi 401, `69c3a9d` xác thực / tổ chức / mẫu đơn, `40725d1` đơn / quy trình / uỷ quyền / nhật ký, `6d83ae1` thư); bản deploy đã chạy mã này (`GET /api/admin/schema/versions` báo đích `16`, `ptit` ở `16`). Hai bước: (1) đọc toàn bộ thay đổi của bốn commit và đối chiếu với từng lỗi còn mở; (2) gọi thật trên `ptit` bằng dữ liệu `QA_TEST_` — hai đơn vị, ba chức danh, ba vai trò, năm nhân viên (Trưởng phòng, Phó phòng, ba nhân viên; quyền qua chức danh), ba quy trình, ba mẫu đơn — và phía nền tảng; trợ lý hỏi thật (gói *Chuyên nghiệp* của `ptit` có trợ lý). Nhánh `long/refactor-jpa` (đổi JDBC sang JPA, chưa gộp) không soát. Luồng duyệt / từ chối / chuyển tiếp / dòng thời gian **không chạy được trên bản deploy** vì không mẫu đơn mới nào xuất bản được (BE-98) và mọi lần gửi đơn trả 500 (BE-97) — các mục đó ghi theo đọc mã.
- **Đợt 8 — 25/11/2026:** bản deploy đang chạy có hành vi của nhánh `master` — đợt chuyển truy vấn sang JPA ngày 23–24/11, mới nhất `912ad4c`; nhánh `main` vẫn ở `6d83ae1`. Nhận ra nhờ phản hồi chi tiết gói (BE-101) và đánh dấu đã đọc thông báo (BE-103) khớp đúng mã `master`. Frontend mới nhất ở máy (`npm run dev:http`). Soát tĩnh 241 lời gọi của giao diện với controller và luật Traefik của `master` (216 khớp, 25 tới trợ lý, 0 thiếu); quét mọi điểm cuối đọc bằng quản trị nền tảng, quản trị doanh nghiệp, trưởng phòng, nhân viên; chạy lại mọi thao tác ghi phía nền tảng và doanh nghiệp; vòng đời đơn đủ bốn vai (gửi, duyệt hai bước, hiệu chỉnh, từ chối, thu hồi, chuyển tiếp, uỷ quyền, ghi đè, hàng đợi, tệp đính kèm); trợ lý; đi mọi màn bằng trình duyệt với bốn vai; khởi tạo một doanh nghiệp QA thật qua giao diện (`qa-test-2103`) để xem tiến trình khởi tạo với máy chủ thật.
- **Đợt 9 — 26/11/2026:** bản deploy chạy mã nhánh `master` tới `0253628` / `1d4bd3f` (năm commit sau `912ad4c`: `284b9ca` tệp tải lên và bộ bắt lỗi chung, `99f37b1` mẫu đơn / quy trình, `0253628` đơn từ, `1d4bd3f` tổ chức / thanh toán / khởi tạo, `1f5c63e` migration V19); nhận ra nhờ bước sau của đơn chưa giao người lúc gửi (BE-74) và chi tiết gói đủ mô-đun (BE-101). Frontend mới nhất ở máy (`npm run dev:http`). Gọi lại mọi lỗi còn mở và quét hồi quy mọi điểm cuối đọc bằng quản trị nền tảng, quản trị doanh nghiệp, trưởng phòng, nhân viên; chạy lại mọi thao tác ghi phía nền tảng và doanh nghiệp; vòng đời đơn đủ bốn vai trên dữ liệu `QA_TEST_` mới (hai mẫu đơn chung một quy trình, hàng đợi chung, uỷ quyền, ghi đè, chuyển tiếp, tệp); thử ô tìm ở năm danh sách đơn; trang thanh toán công khai; trợ lý; đi mọi màn bằng trình duyệt với bốn vai; khởi tạo một doanh nghiệp QA thật (`qa-test-2316`, người dùng cho phép) rồi chấm dứt; đo tải ghi mức nhỏ bằng k6.
- **Đợt 10 — 28/11/2026:** bản deploy chạy các ảnh dựng ngày 27/11 (`auth`, `form`, `workflow`, `ticket` `2026.11.27.befix2`, `org` `2026.11.27.befix4`; `rag-service` giữ `2026.11.26.befix1` — theo ghi chú deploy 27/11 của nhóm backend); mã nguồn đọc ở nhánh `master` `24c7812` (ba commit sau `1f5c63e`: `6fe8f92`, `af436fa`, `24c7812`). Frontend mới nhất ở máy (`npm run dev:http`). Gọi lại mọi lỗi nhóm backend báo đã sửa 27/11 và các lỗi còn mở; luồng đơn bốn vai trên dữ liệu `QA_TEST_` mới; quét mọi điểm cuối đọc bằng ba vai; chạy lại mọi thao tác ghi phía nền tảng và phía doanh nghiệp; khởi tạo một doanh nghiệp QA rồi chấm dứt; đo tải ghi k6 hai lượt; đi mọi màn bằng trình duyệt bốn vai (cả bản giao diện trước và sau đợt dọn mã để so lời gọi API). Người dùng cho phép: khởi tạo một doanh nghiệp QA, đo tải ghi mức nhỏ, tạo / xoá sao lưu, đơn vị, chức danh thử.
- **Đợt 11 — 30/11/2026:** bản deploy khi cụm bật lại; mã backend `master` `5a22e8a` (không đổi so với `8a0c771` ngoài bảng Grafana). Buổi sáng: giao diện nhánh `devFE` ở máy (`vite --mode http`, nối bản deploy) — hành trình trọn vẹn của trợ lý, hàng đợi chung trên giao diện, khôi phục nội dung khi hết phiên, khởi tạo một doanh nghiệp QA (`qa-test-1103`, người dùng cho phép) để thử hoá đơn bỏ dở ở cổng VNPay, đi mọi màn 4 vai trên bản giao diện đang deploy để soát CSP. Buổi chiều, sau khi nhóm backend dựng lại ảnh giao diện và `rag-service`: chạy lại toàn bộ trên chính bản deploy với dữ liệu QA mới.
- **Tài khoản kiểm:** `system_admin` (quản trị nền tảng) ở đợt 1, 2, 4; `admin` — quản trị doanh nghiệp `bcphong` (gói *Doanh nghiệp*, đủ 39 quyền) ở đợt 3. Đợt 4 dùng doanh nghiệp `ptit` (gói *Tiêu chuẩn*) với ba vai: `ptit_admin` (quản trị doanh nghiệp), `long` (trưởng phòng, vai trò `MANAGER`), `phong` (nhân viên, vai trò `STAFF` qua chức danh), cộng hai nhân viên QA tạo trong đợt. `bcphong` không còn sau lần dựng lại dữ liệu.
- **Ghi nhận trong lúc kiểm:** lỗi console, request 4xx/5xx, request gửi trùng, request chậm hơn 2 giây.
- **Đường dẫn tệp và số dòng của backend** ở BE-01 → BE-36 tính theo commit `c712d1d`; ở BE-37 → BE-48 tính theo commit `f9dee1e`; ở BE-49 → BE-64 và các dòng *Kiểm lại 15/11/2026* tính theo commit `d2936dc`.
- **Khu doanh nghiệp (`/t/<mã>/…`)** chưa kiểm được ở đợt 1, 2 vì BE-01; đợt 3 kiểm được sau khi BE-01 đã sửa. Doanh nghiệp `bcphong` mới khởi tạo, chỉ có đơn vị gốc và tài khoản `admin`, chưa có mẫu đơn, quy trình, đơn nào — và mọi thao tác tạo mới đều hỏng (BE-37, BE-38) — nên các luồng đơn từ, xử lý đơn, báo cáo, tri thức chưa kiểm được với dữ liệu thật.
- **Quy ước phân loại:**
  - **BE**: lỗi logic hoặc bảo mật ở backend.
  - **Hợp đồng**: phản hồi khác kiểu dữ liệu đã thống nhất. Theo quyết định ngày 03/11/2026, kiểu chuẩn là kiểu frontend ở `sflow-frontend/src/features/*/types/`, và backend đổi phản hồi theo kiểu đó.
  - **Cần xác nhận**: chưa đủ căn cứ để chắc là lỗi; mục đó nêu rõ giả định.

## 2. Tóm tắt

### 2.1. Số lỗi theo mức độ và phân hệ

| Mức độ | Quản trị nền tảng | Khu doanh nghiệp | Chung | Tổng |
|---|---:|---:|---:|---:|
| Critical | 1 | 9 | 0 | **10** |
| High | 17 | 25 | 2 | **44** |
| Medium | 14 | 21 | 9 | **44** |
| Low | 11 | 10 | 5 | **26** |
| Info | 0 | 1 | 3 | **4** |
| **Tổng** | **43** | **66** | **19** | **128** |

Đếm mọi mã đã cấp BE-01 → BE-128, kể cả mã đã hết hoặc bỏ.

**Bảng lịch sử sau kiểm lại 15/11/2026** (backend `d2936dc`; không phản ánh các thay đổi mã nguồn sau mốc này):

| Trạng thái | Số lỗi | Mã |
|---|---:|---|
| Đã hết | 28 | BE-01 → BE-05, BE-07, BE-09, BE-12, BE-13, BE-15, BE-19 → BE-22, BE-27, BE-29, BE-33, BE-34, BE-37 → BE-44, BE-46, BE-47 |
| Chuyển sang tài liệu RBE | 1 | BE-48 (nay là RBE-20) |
| Còn một phần | 11 | BE-06, BE-08, BE-10, BE-11, BE-17, BE-18, BE-25, BE-26, BE-28, BE-36, BE-45 |
| Vẫn còn | 2 | BE-23, BE-32 |
| Cần xác nhận | 1 | BE-30 |
| Chưa kiểm lại | 4 | BE-14, BE-16, BE-31, BE-35 |
| Mới | 11 | BE-49 → BE-52, BE-54 → BE-60 |
| Mới — thu gọn phạm vi (16/11) | 4 | BE-61 → BE-64 |
| Bỏ — chức năng đã gỡ khỏi đặc tả (16/11) | 2 | BE-24, BE-53 |
| **Còn mở** | **33** | 11 + 2 + 1 + 4 + 11 + 4 |

Đợt 2 thêm 13 lỗi (BE-17 → BE-29) và 7 việc tồn đọng giao backend từ trước, trước đây chưa ghi vào tài liệu (BE-30 → BE-36). Cả 16 lỗi của đợt 1 kiểm lại ngày 05/11/2026 đều **vẫn còn**. Đợt 3 (06/11/2026) kiểm khu doanh nghiệp: **BE-01 đã hết**; BE-08 (lệch kiểu chung chung) tách thành các lỗi cụ thể theo màn; thêm 12 lỗi BE-37 → BE-48. Việc riêng để nối trợ lý và kho tri thức ở `docs/rag-backend-issues.md` (RBE-01 → RBE-18), không lặp lại ở đây. Đợt 4 (15/11/2026) kiểm lại cả 48 lỗi với backend `d2936dc`: 28 lỗi đã hết, BE-48 chuyển hẳn sang tài liệu RBE, thêm 10 lỗi BE-49 → BE-58. Chặn lớn nhất còn lại: thêm bước vào quy trình luôn lỗi (BE-50) nên chưa tạo được mẫu đơn và đơn nào; kiểm quyền bỏ qua vai trò theo chức danh (BE-49); bốn điểm cuối khu doanh nghiệp trả 500 (BE-52). Cùng ngày, đối chiếu tài liệu với mã backend thêm BE-59 (kết nối không có bể) và BE-60 (Grafana mở ra tên miền công khai).

### 2.1.1. Rà soát mã nguồn ngày 17/11/2026

Đây là đối chiếu mã nguồn hiện tại, không thay thế kiểm thử luồng nghiệp vụ trên doanh nghiệp có dữ liệu. Bộ kiểm thử toàn bộ của backend đạt trên máy làm việc của nhóm backend. Ngày 17/11/2026, theo yêu cầu xoá doanh nghiệp kiểm thử, hai cụm `tenant-ptit` và `tenant-qa-test-1236` đã bị xoá; cụm Master và các service vẫn chạy. Bản ghi doanh nghiệp trong Master không bị xoá, nên cần cập nhật backend và gọi `reset-provision` có xác nhận mã doanh nghiệp để tạo lại CSDL trắng cho doanh nghiệp cần dùng. Chưa thể xác nhận luồng mẫu đơn → quy trình → đơn và RAG trên dữ liệu thật cho tới khi khởi tạo lại.

### 2.1.2. Kiểm thử nghiệp vụ trực tiếp ngày 18/11/2026

Doanh nghiệp `ptit` đã được khởi tạo lại. Tạo riêng tài khoản QA `e2e_admin_20261118` (TENANT_ADMIN) và `e2e_staff_20261118` (STAFF); cả hai đã khoá sau kiểm thử. Dữ liệu QA còn được giữ để bảo toàn lịch sử: lĩnh vực, quy trình, bước, mẫu đơn và đơn đều id `1`.

- **Mẫu đơn → quy trình → đơn:** tạo mẫu đơn ở trạng thái chưa gắn quy trình, thêm trường, xuất bản mẫu đơn; gắn mẫu đơn vào quy trình nháp, xuất bản quy trình. Cố tạo mẫu đơn gắn quy trình còn nháp bị từ chối đúng quy tắc (`422 MSG-81`).
- **Gửi và duyệt đơn:** lần gửi đầu trả `500 MSG-59` do siêu dữ liệu `assigned_by_rule=null` được kiểm tra bằng `Set.of(...).contains(null)`. Đã sửa cách xử lý giá trị rỗng, thêm kiểm thử hồi quy và triển khai riêng `ticket-service` ảnh `2026.11.18.1`. Chạy lại thành công: đơn `TK-2026-000001` được tạo, chuyển `DRAFT → PENDING`, gán đúng quản trị viên làm người duyệt, rồi chuyển `APPROVED`; dòng thời gian có một mốc.
- **Kết quả phạm vi:** luồng tạo lĩnh vực → mẫu đơn → quy trình → đơn → duyệt đã kiểm trực tiếp trên bản deploy. Đây không phải xác nhận tất cả 64 mục lịch sử trong bảng lỗi đã hết; các mục chưa kiểm vẫn giữ trạng thái riêng.
- **Gói doanh nghiệp:** sau phép thử tạm thời với gói bật AI, `ptit` đã được trả về gói *Tiêu chuẩn* bằng API kỳ hợp đồng; không sửa trực tiếp CSDL. Hai tài khoản QA ở trạng thái LOCKED. Không xoá đơn đã duyệt.

| Nhóm | Trạng thái mã nguồn hiện tại |
|---|---|
| Đã có sửa trong mã nguồn; cần kiểm tra trên doanh nghiệp sau khi khởi tạo lại | BE-06, BE-10, BE-11, BE-14, BE-17, BE-18, BE-23, BE-25, BE-26, BE-28, BE-36, BE-45, BE-49, BE-51 → BE-59 |
| Đã kiểm trên bản deploy ngày 18/11/2026 | BE-50 (thêm bước, xuất bản mẫu đơn/quy trình, tạo và duyệt đơn); BE-65 (gửi đơn khi siêu dữ liệu null) |
| Chưa đủ bằng chứng để đóng toàn bộ hợp đồng | BE-08 |
| Không phải lỗi mã nguồn hiện hành hoặc ngoài phạm vi backend | BE-16, BE-31, BE-32, BE-35 |
| Đã được duyệt và sửa mã nguồn; migration phá huỷ dữ liệu chưa chạy trên bản deploy | BE-61 → BE-64 |
| Chưa xử lý theo yêu cầu của chủ repo | BE-30 (chủ repo yêu cầu để nguyên việc thu hồi/đổi token; vẫn còn rủi ro) |

BE-31 đối chiếu schema với `docs/06-database-design.md`, tài liệu DDL nguyên khối cũ *(nhận định của nhóm backend — xem phản hồi ở §2.1.3)*; kiến trúc hiện tại là mỗi doanh nghiệp một CSDL và schema doanh nghiệp trong `libs/common/src/main/resources/db/tenant/`, vì vậy không được đổi schema để khớp tài liệu cũ nếu chưa có đặc tả mới. BE-32 cũng cần đánh giá theo đường dẫn frontend/API và luật Traefik hiện hành, không tự thêm bí danh cho các đường tài liệu cũ không được FE sử dụng.

### 2.1.3. Kiểm lại ngày 19/11/2026

Phía frontend tự kiểm lại các mục nhóm backend đóng ở *Cập nhật 19/11/2026* (cuối tài liệu). Mục chỉ nhóm backend kiểm được (cần tài khoản nhân viên, ghi đè trạng thái doanh nghiệp, xoá bằng SQL) ghi *BE kiểm* và tin theo bằng chứng của nhóm backend.

| Trạng thái sau 19/11 | Số lỗi | Mã |
|---|---:|---|
| Đã hết — frontend kiểm lại đạt | 12 | BE-36, BE-45, BE-51, BE-52, BE-54, BE-57, BE-61 → BE-64, BE-50, BE-65 |
| Đã hết — theo bằng chứng của nhóm backend | 5 | BE-49, BE-55, BE-56, BE-58, BE-59 |
| Mở lại | 3 | BE-06 (danh sách sao lưu nay 500), BE-08 (bốn điểm cuối mẫu đơn / đơn còn lệch kiểu — tách thành BE-67, BE-68), BE-60 (bản deploy và repo khác nhau) |
| Còn một phần | 3 | BE-10, BE-17, BE-18 |
| Chưa kiểm lại đợt này | 10 | BE-11, BE-14, BE-16, BE-23, BE-25, BE-26, BE-28, BE-31, BE-32, BE-35 |
| Cần xác nhận | 1 | BE-30 |
| Mới | 7 | BE-66 → BE-72 |
| Mới — kiểm theo vai trò | 6 | BE-73 → BE-78 |

**Phản hồi về nhận định BE-31, BE-32 ở §2.1.2.** `docs/06-database-design.md` **không** phải tài liệu nguyên khối cũ: bản hiện hành viết theo mỗi doanh nghiệp một CSDL PostgreSQL 18 (đồng bộ với hệ thống thật ngày 15/11/2026, thu gọn phạm vi ngày 16/11/2026) và là đặc tả bảng của Tenant DB mà frontend, trợ lý dựa vào. Đối chiếu ngày 19/11/2026 ghi ở BE-31. Với BE-32, đồng ý không thêm bí danh đường: mọi lời gọi của frontend đều có luật Traefik và controller (kiểm lại 19/11: 219/219 lời gọi khớp), phần còn lại là chốt đường chính thức trong tài liệu API.

### 2.1.4. Kiểm lại ngày 21/11/2026

Backend `d6c591c`, bản deploy. Mỗi mục được gọi lại bằng điểm cuối thật, kể cả mục đã ghi *đã hết*.

| Trạng thái sau 21/11 | Số lỗi | Mã |
|---|---:|---|
| Đã hết — kiểm lại đạt | 37 | BE-01, BE-04, BE-05, BE-09, BE-12, BE-15, BE-19 → BE-22, BE-27, BE-29, BE-36, BE-37 → BE-47, BE-49 → BE-52, BE-54, BE-56 → BE-58, BE-61 → BE-65 |
| Đã hết — giữ kết quả cũ, không kiểm lại đợt này | 6 | BE-02, BE-03 *(cần khởi tạo doanh nghiệp mới)*, BE-13, BE-33, BE-34, BE-59 *(chỉ nhóm backend kiểm được)* |
| Đạt phần gọi được | 2 | BE-25 *(trừ sao lưu — BE-06)*, BE-26 *(`mailSent: true`; không xem được hộp thư `example.com`)* |
| Còn hoặc còn một phần | 18 | BE-06, BE-10, BE-11, BE-17, BE-18, BE-28, BE-55, BE-66 → BE-70, BE-72 → BE-77 |
| Phần 1 hết, phần 2 còn | 1 | BE-78 |
| Không kiểm được | 3 | BE-07, BE-23 *(sao lưu hỏng — BE-06)*, BE-14 *(không có doanh nghiệp khởi tạo lỗi)* |
| Không tái hiện | 1 | BE-71 *(35/35 lần đăng nhập trả 200, cả sau khi cụm khởi động lại)* |
| Repo đã khớp bản deploy, chưa có lớp chặn | 1 | BE-60 |
| Chờ quyết định / không đổi | 4 | BE-31 *(quyết định 19/11)*, BE-32 *(`d6c591c` không chạm Traefik)*, BE-35 *(frontend đã ghim, chờ dựng ảnh)*, BE-30 *(cần xác nhận — thêm BE-96)* |
| Không kiểm / tách / bỏ | 5 | BE-16, BE-08 *(tách thành BE-67, BE-68)*, BE-48 *(chuyển RBE-20)*, BE-24, BE-53 |
| **Mới** | **18** | **BE-79 → BE-96** |

Nặng nhất trong lỗi mới: doanh nghiệp đã chấm dứt mở lại được (BE-79); hoá đơn đã huỷ vẫn đánh dấu đã thu và gia hạn kỳ (BE-80); trang thanh toán công khai không dùng được (BE-81); chuyển tiếp bước trả 500 (BE-82); quy trình nhận quá 7 bước (BE-83); nhập nhân viên hàng loạt hỏng (BE-84); mật khẩu thật nằm trong repo (BE-96).

### 2.1.5. Kiểm lại ngày 23/11/2026

Backend `6d83ae1`, bản deploy. Mỗi mục được đọc mã và gọi lại bằng điểm cuối thật khi gọi được. Lỗi nhỏ, giao diện tự chịu được, ghi ở hàng *Bỏ qua* — không đòi backend sửa.

| Trạng thái sau 23/11 | Số lỗi | Mã |
|---|---:|---|
| Đã hết — kiểm trên bản deploy đạt | 17 | BE-28, BE-67, BE-70, BE-72, BE-77, BE-78, BE-79, BE-83, BE-84, BE-85, BE-86, BE-89 *(phần gọi được)*, BE-93, BE-94, BE-95; BE-75 *(phần uỷ quyền — phần trả bước, ghi đè chờ kiểm)*; BE-68 *(kiểm điều kiện xuất bản, kiểm quy trình, tham chiếu trường — lịch sử phiên bản, dòng thời gian chờ kiểm)* |
| Đã sửa trong mã — **chưa kiểm được** vì không gửi được đơn (BE-97, BE-98) hoặc không lập được hoá đơn (BE-81) | 5 | BE-66, BE-69, BE-80, BE-82, BE-91 |
| Còn hoặc lỗi mới trong chính bản sửa | 8 | BE-73 *(một quy trình chỉ gắn một mẫu đơn; sửa bản đã xuất bản kèm quy trình trả 409)*, BE-74 *(giao người cho mọi bước ngay lúc gửi)*, BE-76 *(thông báo lúc gửi ghi "đang là nháp", mã `#id`)*, BE-81 *(ký liên kết bằng khoá rỗng → 500; lập hoá đơn cũng 500)*, BE-87 + BE-88 *(tệp trên 1 MB trả 500)*, BE-90 *(mọi lần duyệt ghi thành yêu cầu hiệu chỉnh)*, BE-92 *(xuất dữ liệu cá nhân 500)* |
| Không đổi | 12 | BE-06 *(danh sách sao lưu 500)*, BE-07, BE-23 *(không kiểm được — BE-06)*, BE-10 *(0/50 dòng có `targetType`)*, BE-17 *(`userCount` 8 / `null` / 16)*, BE-18 *(lọc gói bị bỏ qua, hết 500)*, BE-30, BE-31, BE-32, BE-35, BE-60, BE-96 *(tệp mật khẩu còn ở gốc repo)* |
| Bỏ qua — nhỏ, giao diện chịu được | 3 | BE-11 *(nhân viên trùng tên `400` không kèm ô)*, BE-14, BE-55 *(doanh nghiệp đã chấm dứt báo 404 — backend chủ ý)* |
| **Mới** | **4** | **BE-97** gửi đơn luôn 500 · **BE-98** mẫu đơn mới không xuất bản được · **BE-99** bước đầu không giải được người xử lý → đơn treo · **BE-100** xoá vai trò / chức danh / đơn vị gỡ dữ liệu của người đang bị khoá |

Chặn lớn nhất: **BE-97** và **BE-98** — doanh nghiệp không tạo được mẫu đơn mới, và mọi mẫu đơn có quy trình giải ra người xử lý đều không gửi được đơn. Toàn bộ nghiệp vụ đơn từ dừng ở bước gửi.

Nhỏ, ghi để biết, không đòi sửa (đọc mã): xuất bản lần đầu ghi phiên bản 2 trong lịch sử phiên bản (mẫu đơn tạo mới đặt `current_version = 1` rồi xuất bản cộng 1 — `FormService.java:307`); phép kiểm hạn mức mẫu đơn xuất bản luôn đạt; ghi đè người xử lý đòi `TICKET_APPROVE` cả với bước thực hiện; dòng thời gian gắn mọi dòng vào lượt gửi hiện tại; chia đều mất con trỏ khi giải lại người ở bước sau (truy vấn định nghĩa bước không lấy `id`); huỷ đơn đang chờ hiệu chỉnh không ghi `completedAt`; danh sách mẫu đơn cho nhân viên thường gồm cả bản nháp; bảng điều khiển cảnh báo "thiếu luật chọn" cho bước *Trưởng đơn vị duyệt* (luôn giải ra một người).

### 2.1.6. Kiểm lại ngày 25/11/2026

Bản deploy có hành vi của nhánh `master` (đợt chuyển JPA, `912ad4c`). Mỗi mục được gọi lại bằng điểm cuối thật; nguyên nhân đọc ở mã `master`.

| Trạng thái sau 25/11 | Số lỗi | Mã |
|---|---:|---|
| Mới hết — trước còn mở hoặc chưa kiểm được | 10 | BE-66 *(mã đơn `QA-TEST-1909-202611-0001`, tăng đúng thứ tự)*, BE-68 *(lịch sử phiên bản, dòng thời gian đúng kiểu)*, BE-69, BE-82 *(ứng viên chuyển tiếp, chuyển tiếp chạy)*, BE-91, BE-97 *(gửi đơn)*, BE-98 *(xuất bản mẫu đơn mới)*, BE-99 *(bước không người giao quản trị doanh nghiệp, ghi đè được)*, BE-100 *(người bị khoá vẫn tính là đang giữ)*, BE-80 *(đánh dấu đã thu hoá đơn đã huỷ `409`)* |
| Giữ đạt — kiểm lại vẫn đúng | 10 | BE-28, BE-67, BE-77, BE-79, BE-85, BE-86, BE-89, BE-93, BE-94, BE-95 |
| Còn | 13 | BE-06 *(danh sách sao lưu 500, tạo sao lưu 503)*, BE-10, BE-17 *(`userCount` danh sách 1 · chi tiết 22 · mức dùng 22; thực có 6 nhân viên chưa ẩn danh)*, BE-73, BE-74, BE-75 *(huỷ uỷ quyền chưa trả bước)*, BE-76, BE-81 *(lập hoá đơn 500 **nhưng hoá đơn vẫn được ghi**)*, BE-87, BE-88, BE-90, BE-92, BE-96 |
| Lỗi lại | 2 | BE-84 — xem trước bằng chính tệp mẫu lúc đọc được lúc không, tuỳ lần org-service khởi động · BE-78 — chức danh, vai trò, đơn vị chỉ còn người đã ẩn danh lại không xoá được |
| **Mới** | **11** | **BE-101** chi tiết gói trả sai mô-đun, thiếu `isActive` · **BE-102** doanh nghiệp đã chấm dứt vẫn lập được kỳ hợp đồng · **BE-103** "không tìm thấy" trả 200 `{}` hoặc 500 sau đợt chuyển JPA · **BE-104** lưu trữ mẫu đơn không kèm lý do 500 · **BE-105** báo cáo đơn thiếu `categoryId` · **BE-106** org-service ngừng trả lời khoảng 2 phút *(thông tin)* · **BE-107** `allowedActions` thiếu thu hồi, trả lại hàng đợi · **BE-108** danh sách đơn kèm ô tìm kiếm luôn 500 · **BE-109** mẫu đơn sửa rồi xuất bản lại biến khỏi danh mục tạo đơn · **BE-110** sửa đơn vị nhận mã, tên rỗng và bỏ đơn vị cha · **BE-111** khởi tạo doanh nghiệp mới kẹt ở bước nạp dữ liệu nền |

Nặng nhất: **BE-111** — doanh nghiệp mới khởi tạo kẹt mãi ở bước nạp dữ liệu nền, không xong, không lỗi, không chạy lại được; **BE-108** — ô tìm ở mọi danh sách đơn, ô tìm mã đơn trên thanh trên và trợ lý tra đơn theo mã đều hỏng; **BE-109** — sửa rồi xuất bản lại một mẫu đơn là mẫu đó biến khỏi danh mục tạo đơn, không ai tạo được đơn từ mẫu đó nữa; **BE-101** — bấm *Lưu* ở trang *Sửa gói* sẽ tắt báo cáo và trợ lý của gói thật. Giao diện (bản 25/11) đã chặn: trang *Sửa gói* báo không tải được dữ liệu khi phản hồi thiếu `isActive`. Luồng đơn từ nay chạy trọn (BE-97, BE-98 hết); phần còn lại chủ yếu là hiển thị sai (BE-74, BE-76, BE-90) và nút không hiện (BE-107).

Ghi để biết, không đòi sửa: đăng nhập nền tảng chậm hơn đợt 21/11 (400–700 ms so với 200–300 ms); dùng lại mã đăng nhập sau khi đăng xuất vẫn được — đúng thiết kế (mã còn hiệu lực tới hết 8 giờ, tài liệu API ghi rõ); `GET /api/t/positions/{id}` trả 500 với mọi chức danh — giao diện không gọi điểm cuối này; danh sách `GET /api/t/departments` chỉ trả đơn vị gốc.

### 2.1.7. Xử lý lỗi đợt 25/11/2026 trong mã nguồn — local, chưa deploy

Các bảng ở §2.1.6, §2.2 và §2.3 **vẫn phản ánh bản deploy `912ad4c`**; chưa mục nào được đổi thành "Đã hết" vì chưa có bản mới trên `sflow.io.vn`. Sau khi đọc lại đợt kiểm hôm nay, nhóm backend đã sửa trong working tree của nhánh `master`: **24 trong 25 mã còn mở** (tất cả trừ BE-96). Các thay đổi **chưa commit, chưa dựng ảnh, chưa deploy**; phải QA kiểm lại trên bản deploy trước khi đóng.

| Nhóm sửa | Mã đã sửa trong mã | Tóm tắt thay đổi |
|---|---|---|
| `org-service` | BE-06, BE-10, BE-17, BE-78, BE-81, BE-84, BE-92, BE-101, BE-102, BE-103 *(phần master/org)*, BE-110, BE-111 | Migration `V19` cho cột sao lưu; đọc `detail` dạng chuỗi JSON; thống nhất cách đếm người dùng; gói dữ liệu null khi xuất; sửa alias chi tiết gói; chặn kỳ hợp đồng của doanh nghiệp đã chấm dứt; 404 `MSG-32` thay vì `200 {}`; kiểm tra đơn vị; giới hạn thời gian các bước khởi tạo; giao dịch ghi hoá đơn/ký liên kết/gửi thư là một khối |
| `form-service` + `workflow-service` + `libs/common` | BE-73, BE-103 *(phần common/form/workflow)*, BE-104 | Bỏ ràng buộc một mẫu đơn – một quy trình, lấy `form_templates.workflow_id` làm liên kết chuẩn; tiện ích `QueryResultSupport.firstRow()` xử lý cả `Map` rỗng; lưu lịch sử lưu trữ không chèn `reason: null` |
| Multipart dùng chung | BE-87, BE-88 *(trần chung)* | Trần multipart mặc định 10 MB cho mọi service, vẫn cho phép cấu hình ghi đè; vượt trần trả `400 MSG-84` thay vì 500 |
| `ticket-service` | BE-74, BE-75, BE-76, BE-90, BE-103 *(phần ticket)*, BE-105, BE-107, BE-108, BE-109, BE-88 *(tệp đính kèm)* | Bước sau chỉ nhận người/SLA khi tới lượt; huỷ uỷ quyền trả về người uỷ quyền; thông báo ghi mã đơn thật; chuẩn hoá `APPROVE`; đưa `categoryId` vào báo cáo; `allowedActions` khớp thao tác; tìm `q` trên mã/id/tiêu đề JSON; danh mục mẫu đơn theo `f.workflow.id`; kiểm kích thước/đuôi tệp theo cấu hình |
| Hạ tầng | BE-81, BE-111 | Thêm biến cấu hình đường dẫn thanh toán công khai, URL VNPay sandbox và hai biến Secret tuỳ chọn vào ConfigMap/Deployment/`.env.example`; thêm hai biến giới hạn thời gian khởi tạo (mặc định 60 giây/bước, 30 giây nạp dữ liệu) |

**Kiểm thử:** `mvn -q test` toàn reactor (5 service Java + `libs/common`) **đạt**. Trong lúc chạy toàn bộ có một ca BE-108 ban đầu trống vì biểu thức tìm trong JSON đã bị bỏ; đã dùng `concat(t.data,'')` để tìm tiêu đề mà không ép `jsonb → varchar` trực tiếp trên PostgreSQL, chạy lại toàn reactor thành công.

**Không đổi / chờ xử lý thêm:**

- **BE-96:** giữ nguyên `THONG_TIN_DANG_NHAP.md` theo quyết định của chủ dự án; không xoá tệp, không sửa `.gitignore`, không xoay mật khẩu, không rewrite lịch sử Git.
- **BE-106:** ghi nhận là thông tin (org-service ngừng trả lời ~2 phút); chưa có sửa riêng, cần quan sát trên bản deploy sau khi giới hạn thời gian BE-111 có hiệu lực.
- Các mục cũ khác (BE-18, BE-30, BE-31, BE-32, BE-35, BE-60, …) không nằm trong đợt sửa này; giữ trạng thái đã ghi.
- **Trước khi deploy:** apply migration org-service `V19__backup_creator_and_schema_version.sql` (Flyway ghi theo từng service, V18 của auth-service không áp dụng ở đây); đặt khoá thật `SFLOW_PAYMENT_VNPAY_SECRET`/`SFLOW_PAYMENT_VNPAY_TMN_CODE` trong Secret `sflow-backend-secrets` (giá trị mặc định trong mã chỉ dùng được cho dev); project RAG commit `10ea21f` chưa nằm trong ảnh deploy.

Chi tiết những gì cần bấm lại trên bản deploy mới ghi ở mục *Ghi chú xử lý 25/11/2026* cuối tài liệu.

*Các sửa trên đã lên bản deploy — kết quả kiểm lại trên `sflow.io.vn` ở §2.1.8; §2.2, §2.3 đã cập nhật theo đợt kiểm đó.*

### 2.1.8. Kiểm lại ngày 26/11/2026

Bản deploy chạy mã nhánh `master` tới `1d4bd3f`. Mỗi mục được gọi lại bằng điểm cuối thật; nguyên nhân đọc ở mã `master` `1f5c63e`.

| Trạng thái sau 26/11 | Số lỗi | Mã |
|---|---:|---|
| Mới hết | 19 | BE-10 *(mọi thao tác trên doanh nghiệp, gói, hoá đơn, quản trị có `targetType`)*, BE-14 *(lý do lỗi khởi tạo không còn dấu chấm cuối)*, BE-73 *(hai mẫu đơn chung một quy trình cùng xuất bản, cùng hiện ở danh mục tạo đơn)*, BE-74 *(bước sau `WAITING`, chưa có người tới lượt)*, BE-75 *(huỷ uỷ quyền trả bước về người uỷ quyền)*, BE-76 *(thông báo nêu mã đơn, đường dẫn `/tickets/<id>`)*, BE-81 *(lập hoá đơn, liên kết có chữ ký, trang công khai, tạo giao dịch VNPay)*, BE-84 *(tệp mẫu đọc được cả sau khi org-service khởi động lại)*, BE-87, BE-88 *(tệp 1,5 MB: ảnh nhận, PDF vượt cỡ trường `400 MSG-84`)*, BE-90 *(dòng thời gian đúng gửi, duyệt, hiệu chỉnh, gửi lại, từ chối, thu hồi, chuyển tiếp, ghi đè)*, BE-92 *(xuất dữ liệu cá nhân `200`, có khối trợ lý)*, BE-101, BE-102, BE-104, BE-105, BE-107 *(phần kiểm được — thu hồi, gửi lại)*, BE-109, BE-110 |
| Giữ đạt — kiểm lại vẫn đúng | 16 | BE-26, BE-28, BE-66 → BE-69, BE-71, BE-77, BE-79, BE-80, BE-82, BE-83, BE-85, BE-86, BE-89 |
| Còn | 10 | BE-06 *(danh sách sao lưu 500, tạo sao lưu 503)*, BE-17 *(`userCount` danh sách 0, tìm theo mã 27, chi tiết `null`; thực có 6 nhân viên)*, BE-18 *(lọc mức dùng theo gói, trạng thái bị bỏ qua)*, BE-78, BE-96, BE-103 *(phần lớn hết; còn chi tiết chức danh `GET /api/t/positions/{id}` 500 với cả id có thật)*, BE-106 *(lặp lại ba lần trong đợt)*, BE-108 *(nguyên nhân mới)*, BE-111 *(hết kẹt; nạp dữ liệu nền nay lỗi ngay)*, BE-60 |
| Không kiểm được | 4 | BE-02, BE-03 *(khởi tạo dừng trước bước tạo quản trị — BE-111)*, BE-07, BE-23 *(BE-06)* |
| Chờ quyết định / không đổi | 4 | BE-30, BE-31, BE-32, BE-35 |
| **Mới** | **6** | **BE-112** người giữ bước *thực hiện* bấm *Hoàn thành* bị `403` · **BE-113** bước đầu dùng hàng đợi chung / giao tay bị giao thẳng cho quản trị · **BE-114** xuất danh sách đơn trả JSON, không phải tệp Excel · **BE-115** người có quyền ghi đè không thấy nút ghi đè / giao tay · **BE-116** hoá đơn *Đang xử lý* không huỷ được khi khách bỏ dở thanh toán · **BE-117** gửi đơn đồng thời tự khoá bể kết nối — 500 sau 10 giây |

Nặng nhất: **BE-117** — chỉ 5 người cùng gửi, duyệt đơn là khoảng một phần tư lần gửi trả `500` sau đúng 10 hoặc 20 giây (đo tải ghi bên dưới; nguyên nhân ở mục); **BE-111** — doanh nghiệp mới vẫn không khởi tạo được (nay báo lỗi sau khoảng 1 phút thay vì kẹt; nguyên nhân chỉ rõ ở mục); **BE-112** — mọi bước loại *thực hiện* giao cho người chỉ có quyền xử lý (vai *Nhân viên*) không hoàn tất được, đơn dừng ở bước đó; **BE-113** — luật hàng đợi chung và giao tay không dùng được ở bước đầu; **BE-115** — quản trị doanh nghiệp không ghi đè người xử lý hay giao tay được từ giao diện (chỉ gọi thẳng API mới được); **BE-108** — ô tìm ở mọi danh sách đơn, ô tìm mã đơn và trợ lý tra đơn theo mã vẫn hỏng.

**Đi mọi màn bằng trình duyệt** (giao diện mới nhất ở máy, nối bản deploy): quản trị nền tảng 31 tuyến; quản trị doanh nghiệp, trưởng phòng, nhân viên mỗi vai 50 tuyến. Không trang nào sập, không lỗi trang; màn báo lỗi chỉ là màn bị chặn đúng quyền, mẫu đơn đã lưu trữ, trang thanh toán mở không kèm chữ ký. Năm màn rơi đúng lúc org-service ngừng (BE-106) được mở lại và đạt.

**Đo tải ghi mức nhỏ (k6, người dùng cho phép):** 5 người dùng ảo trong 2 phút, mỗi lượt nhân viên lập nháp, gửi đơn, quản trị duyệt; chạy hai lượt (163 lượt, 110 đơn đi trọn tới *Đã duyệt*). Trung vị: lập nháp 115–151 ms, gửi 171–173 ms, duyệt 119–171 ms. p95: lập nháp 10,0 s, gửi 10,2 s, duyệt 9,6–9,8 s; 50/160 lần gửi lỗi `500` sau 10 hoặc 20 giây — chỉ tiêu gửi đơn p95 < 3 giây **không đạt** (BE-117). Lượt đo đọc ngày 21/11 (50 người dùng, p95 144 ms) vẫn giữ.

**Trợ lý:** xem `docs/rag-backend-issues.md` — RBE-16 hết; RBE-21 còn vì BE-108; thêm RBE-26 (dựng lại ảnh `rag-service`).

### 2.1.9. Xử lý và deploy 27/11/2026 — chờ QA kiểm lại

Ngày 27/11/2026 nhóm backend đối chiếu lại các mục còn mở của đợt 26/11, sửa trong repo `multi-tenant-sflow-backend-infra` nhánh `master` (ba commit local `6fe8f92`, `af436fa`, `24c7812`; **chưa push**), chạy test rồi dựng và deploy ảnh. Các bảng ở §2.1.8, §2.2 và §2.3 vẫn phản ánh kết quả kiểm ngày 26/11; phần dưới ghi trạng thái **đã sửa + đã deploy, chưa có kết quả QA kiểm lại trên môi trường thật**. Không đổi đường dẫn API, `operationId` hay chạm `.github/`.

**Kiểm thử:** `mvn -q test` toàn reactor (năm service Java + `libs/common`) **115 tests, 0 failure, 0 error, 5 skipped**. Sau bản vá BE-06 chạy riêng org-service + `common`: **57 tests, 0 failure, 0 error, 5 skipped**; truy vấn HQL **152/0**.

| Service / thành phần | Mã đã sửa | Nội dung đã deploy |
|---|---|---|
| `org-service` — `2026.11.27.befix4` | BE-06, BE-17, BE-18, BE-78, BE-103, BE-111, BE-116 | Chạy riêng `V19__backup_creator_and_schema_version.sql` khi `SPRING_FLYWAY_ENABLED=false` (history `flyway_schema_history_org`, bật bằng `SFLOW_ORG_MASTER_MIGRATION_ENABLED`); migration chạy bằng credential owner `sflow_auth_app` vì `tenant_backups` thuộc owner này. `userCount` dùng cùng một định nghĩa ở danh sách và chi tiết, không đếm người `INACTIVE` / `ANONYMIZED`; lọc `packageId` / `status` ở giám sát mức dùng; `anonymizeUser()` ghi `ANONYMIZED` và `V17` backfill các bản ghi cũ; thêm `GET /api/t/positions/{id}` (`ep_05_12_detail`); gắn association `role` khi seed `RolePermission`; dùng chung mốc 900 giây cho trang thanh toán công khai và luồng huỷ / đối soát của admin |
| `ticket-service` — `2026.11.27.befix2` | BE-108, BE-112, BE-113, BE-114, BE-115, BE-117 | Ô tìm `q` dùng `function('concat', t.data, '')` để sinh SQL `concat(...)` trên PostgreSQL thay vì toán tử `||` / ép `jsonb → varchar`; bước *thực hiện* nhận cả `INFO` lẫn `TASK`; chiến lược `QUEUE` / `MANUAL` giữ bước chưa giao người; `ep_08_13` trả tệp `don-tu.xlsx` (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) theo đúng tab và bộ lọc; `REASSIGN` không còn phụ thuộc vào việc người gọi đang giữ bước; bỏ `REQUIRES_NEW`, chèn `code_sequences` nếu chưa có ngay trong transaction hiện tại (không đổi kích thước bể 2 kết nối) |
| `auth-service`, `form-service`, `workflow-service` — `2026.11.27.befix2` | — | Dựng lại từ cùng mốc code; không đổi hành vi trong đợt này |
| `rag-service`, `sflow-frontend` | — | Giữ nguyên ảnh đang chạy: `hoanglong2534/sflow-rag-service:2026.11.26.befix1`, `hoanglong2534/sflow-frontend:2026.11.25.prod1` |

**Deploy và kiểm cụm:** rollout thành công, năm pod backend **Ready, 0 restart**. Ảnh `org-service` `befix3` từng fail vì `sflow_org_app` không phải chủ bảng `tenant_backups` (`ERROR: must be owner of table tenant_backups`); đã thay bằng `befix4` chạy migration bằng `sflow_auth_app` và cấp `GRANT` ghi bảng `flyway_schema_history_org` cho role này. Truy vấn sau deploy: tenant migration `V17` applied **2/2 active tenants**; master `flyway_schema_history_org` có `19:true`; `public.tenant_backups` có `created_by_admin_id` và `schema_version`.

**Cần QA kiểm lại trước khi đóng:** BE-06 *(danh sách / tạo sao lưu)*, BE-17, BE-18, BE-78, BE-103 *(chi tiết chức danh)*, BE-111 *(khởi tạo doanh nghiệp mới)*, BE-116 *(huỷ hoá đơn `PROCESSING` đã quá 900 giây)*; BE-108, BE-112, BE-113, BE-114, BE-115, BE-117 *(kể cả chạy lại đo tải ghi 5 người dùng để xác nhận p95 gửi đơn)*. Với BE-108 phải thử lại bằng PostgreSQL trên bản deploy, vì test chỉ chạy trên H2. BE-07 và BE-23 nay có thể kiểm lại được vì danh sách / tạo sao lưu đã có migration. BE-106 vẫn cần nhật ký và sự kiện của pod trước khi đổi infra; BE-30, BE-60, BE-96 giữ nguyên theo quyết định đã ghi; RBE-21 hết chặn phía backend nhưng cần hỏi lại trợ lý, RBE-26 vẫn đợi dựng lại ảnh — xem `docs/rag-backend-issues.md`.

### 2.1.10. Kiểm lại ngày 28/11/2026

Bản deploy chạy các ảnh dựng ngày 27/11 (§2.1.9). Mỗi mục được gọi lại bằng điểm cuối thật; nguyên nhân đọc ở mã `master` `24c7812`.

| Trạng thái sau 28/11 | Số lỗi | Mã |
|---|---:|---|
| Mới hết | 15 | BE-06 *(tạo sao lưu `200 SUCCESS`, danh sách đúng kiểu, tải tệp ZIP 142.599 byte, xem trước phục hồi)*, BE-07, BE-18 *(mức dùng lọc theo gói, trạng thái)*, BE-23 *(tệp sao lưu là ZIP, xem trước phục hồi `supported: true`)*, BE-78 *(xoá được 10 chức danh, 4 vai trò, 5 đơn vị còn sót đợt 5, 8, 9; người bị khoá vẫn chặn đúng)*, BE-103 *(chi tiết chức danh `200`, id giả `404 MSG-32`)*, BE-111 *(khởi tạo trọn sáu bước — xem mục)*, BE-112, BE-113, BE-114 *(tệp `.xlsx` thật ở cả năm phạm vi)*, BE-115, BE-116, BE-117 *(k6: 0 % lỗi, p95 gửi đơn 192 / 252 ms)*, BE-02, BE-03 *(doanh nghiệp mới có quản trị đầu tiên, trạng thái `ACTIVE` khớp tiến trình)* |
| Giữ đạt — kiểm lại vẫn đúng | 12 | BE-11, BE-77 *(nhân viên đọc 11 điểm cuối quản trị đều `403`)*, BE-83, BE-84, BE-85, BE-86, BE-87, BE-88, BE-90, BE-94, BE-104, BE-110 |
| Còn | 6 | BE-17 *(bộ lọc, sắp xếp, tìm đã đúng; `userCount` ở danh sách sai — xem mục)*, BE-108 *(năm danh sách và xuất danh sách kèm `q` vẫn `500`)*, BE-106 *(một lần khoảng 3 phút, ngay sau tải logo)*, BE-107 *(phần nhận việc — do BE-119)*, BE-60, BE-96 |
| Chờ quyết định / không đổi | 4 | BE-30, BE-31, BE-32, BE-35 |
| **Mới** | **3** | **BE-118** dòng *hàng đợi chung* thiếu trường giao diện cần — nút *Nhận việc* trên giao diện gọi sai đơn · **BE-119** người trong nhóm hàng đợi mở chi tiết đơn bị `404` trước khi nhận việc · **BE-120** cửa vào không đặt header bảo mật cho trang giao diện |

Nặng nhất: **BE-108** — ô tìm ở mọi danh sách đơn, ô tìm mã đơn trên thanh trên, xuất danh sách kèm ô tìm và trợ lý tra đơn theo mã vẫn hỏng; bản sửa 27/11 chỉ được kiểm trên H2. **BE-118**, **BE-119** — *hàng đợi chung* không dùng được từ giao diện: danh sách hiện đơn nhưng không nhận việc được, mở đơn ra báo không tìm thấy. **BE-17** — cột số người dùng ở danh sách doanh nghiệp ghi cùng một số cho mọi dòng.

**Khởi tạo doanh nghiệp (BE-111, người dùng cho phép):** `qa-test-1816` (id 13) qua giao diện. Lần đầu dừng ở bước 1 `CREATE_DATABASE timed out after 60s`; bấm *Chạy lại* thì cả sáu bước xong sau 31 giây, doanh nghiệp `ACTIVE`, `schemaVersion` 17, trang đăng nhập của doanh nghiệp mới trả đúng tên. Lần đầu hết giờ có lẽ vì dựng cụm CSDL mới trên máy chạy cụm mất hơn 60 giây — chạy lại tiếp tục được nên coi là đạt; nên nới hạn giờ riêng cho bước 1 hoặc báo rõ "đang dựng CSDL, chạy lại sau ít phút". Đã chấm dứt.

**Đi mọi màn bằng trình duyệt (28/11/2026, giao diện nhánh `devFE` sau dọn mã so với bản trước dọn `e0d3cd8`, chạy tuần tự trên Edge):** quản trị nền tảng 31 tuyến, quản trị doanh nghiệp 50, trưởng phòng QA 50, nhân viên QA 50. Lời gọi `/api/`, trang đích, câu báo hiện ra **giống hệt nhau ở cả 181 tuyến** giữa hai bản giao diện. Không có lỗi console ngoài hai chỗ cố ý: liên kết thanh toán thiếu chữ ký `404` và trang tạo đơn của mẫu đơn 6 đã bị gỡ khỏi danh mục `404 GET /api/t/tickets/form-catalog/6`. Trong suốt lượt đi màn (khoảng 80 phút) không service nào ngừng.

**Đo tải ghi mức nhỏ (k6, người dùng cho phép):** cùng kịch bản đợt 9 — 5 người dùng ảo trong 2 phút, nhân viên lập nháp, gửi đơn, quản trị duyệt; hai lượt (218 và 210 lượt, 428 đơn đi trọn tới *Đã duyệt*). **0 % lỗi** (656 và 632 yêu cầu). Gửi đơn: trung vị 107 / 156 ms, p95 **192 / 252 ms** (chỉ tiêu < 3 giây — **đạt**). Lập nháp p95 192 / 398 ms; duyệt p95 175 / 221 ms. BE-117 hết.

**Trợ lý:** xem `docs/rag-backend-issues.md` — RBE-24 giữ đạt; RBE-21 còn vì BE-108; RBE-26 còn (phản hồi `500` của trợ lý vẫn không kèm `X-Request-Id`).

### 2.1.11. Kiểm lại ngày 29/11/2026

Bản deploy chạy commit `8a0c771` của nhánh `master` (*fix: BE-17, BE-108, BE-118, BE-119*). Bốn mục được gọi lại bằng điểm cuối thật, dùng ba tài khoản QA mới trong `ptit` (trưởng phòng phòng A, nhân viên phòng A, nhân viên phòng B) và hai đơn của mẫu `QATESTNP0939`; 38/41 phép kiểm đạt, ba phép trượt là phép kiểm viết sai (xem BE-17).

| Trạng thái sau 29/11 | Số lỗi | Mã |
|---|---:|---|
| Mới hết | 4 | BE-17 *(mỗi doanh nghiệp một số người dùng riêng, khớp chi tiết, ở cả ba kiểu sắp xếp)*, BE-108 *(năm danh sách và xuất danh sách kèm `q` đều `200`)*, BE-118 *(dòng hàng đợi đủ 14 trường, nhận việc từ dòng được)*, BE-119 *(người trong nhóm mở đơn trước khi nhận, có `CLAIM`)* |
| Còn | 4 | BE-106, BE-107 *(phần nhận việc — nay hết theo BE-119, chờ kiểm trên giao diện)*, BE-60, BE-96 |

Ghi nhận thêm: lần đầu đăng nhập quản trị nền tảng trong đợt trả `500 MSG-59`, ba lần gọi lại ngay sau đều `200` — một lần, không lặp lại (cùng dạng ngừng ngắn của BE-106).

### 2.1.12. Rà soát mã nguồn ngày 29/11/2026 (ghi trước bản vá `8a0c771`; kết quả kiểm sau vá ở §2.1.11)

Chỉ đối chiếu Git/mã nguồn ở máy kiểm; **không** thay kết quả kiểm trên bản deploy ở §2.1.10, §2.2 và §2.3.

- Repo `multi-tenant-sflow-backend-infra`: nhánh prod `master` vẫn ở `24c7812` (27/11/2026 17:49 +07), `origin/master` ở máy kiểm cũng ở `24c7812`. Không có commit nào sau bản kiểm 28/11; working tree chỉ có thư mục `.github/` chưa được theo dõi, không chạm mã service. Nhánh `long/refactor-jpa` vẫn `d18e994`, chưa gộp. Máy kiểm không `fetch`/`ls-remote` được GitHub private (thiếu credential), nên cần nhóm backend xác nhận lại trạng thái remote; kết luận dưới đây dựa trên refs local.
- Vì không có bản vá mới, các mã đang **Còn** ở §2.1.10 vẫn chưa được fix: **BE-17, BE-108, BE-106, BE-118, BE-119, BE-60, BE-96**. Nhóm **Chờ quyết định / không đổi** (BE-30, BE-31, BE-32, BE-35) giữ nguyên theo quyết định đã ghi; các mã đã hết ngày 28/11 không đổi.
- Đối chiếu trực tiếp mã: `TicketApplicationService.searchFilter()` (`services/ticket-service/.../TicketApplicationService.java:2584-2592`) vẫn dùng `lower(function('concat', t.data, '')) like …` — đây là bản chỉ đạt trên H2, vẫn trả `500` trên PostgreSQL theo kết quả 28/11 (BE-108). `OrganizationService.listTenants()` vẫn gán `userCount` cho từng dòng trong vòng lặp (`services/org-service/.../OrganizationService.java:786`) — chưa có sửa cho phần danh sách sai (BE-17). Không có thay đổi nào ở luồng *hàng đợi chung* hay chi tiết đơn để xử lý BE-118 / BE-119. `nginx.conf` của giao diện vẫn chưa đặt các header bảo mật (BE-120).
- Đã báo nhóm backend ngày 29/11: cần bản vá/deploy mới (kèm kiểm lại trên PostgreSQL và bản deploy thật) trước khi đóng các mã trên. Chưa mã nào được chuyển trạng thái.

### 2.1.13. Kiểm lại ngày 30/11/2026

Bản deploy chạy các ảnh ghi ở đầu tài liệu (sau đợt 29/11); nhánh `master` có thêm `5a22e8a` (bảng Grafana, không chạm service). Kiểm bằng giao diện nhánh `devFE` chạy ở máy (chế độ http, nối bản deploy) và bằng chính bản giao diện đang deploy; dùng ba tài khoản QA `qa_test_*_0939` trong `ptit` và một doanh nghiệp QA mới.

| Trạng thái sau 30/11 | Số lỗi | Mã |
|---|---:|---|
| Mới hết | 2 | BE-107 *(trên giao diện: người trong nhóm mở chi tiết đơn đang ở hàng đợi thấy *Nhận việc*, nhận xong thấy *Hoàn tất* và *Trả việc về hàng đợi*; nhận từ trang Hàng đợi chung mở đúng đơn)*, BE-120 *(đủ năm header; đi mọi màn 4 vai trên bản giao diện đang deploy, 0 vi phạm CSP)* |
| Còn | 5 | BE-121 *(ba điểm cuối hoá đơn chưa có `retryAt`)*, BE-122 *(xem dưới)*, BE-106 *(không gặp lần nào trong đợt)*, BE-60, BE-96 |
| **Mới** | **2** | **BE-123** chi tiết đơn trả `previousValues: {}` thay cho `null` với đơn mới nộp một vòng — giao diện gắn "Đã đổi" lên mọi ô · **BE-124** bước hàng đợi chung / giao tay không bao giờ có hạn xử lý |

**Hoá đơn đang xử lý (BE-121, BE-122 — người dùng cho phép khởi tạo một doanh nghiệp QA):** `qa-test-1103` (id 14) khởi tạo qua giao diện, sáu bước xong sau 65 giây, `ACTIVE` (BE-111 giữ đạt). Quản trị nền tảng lập hoá đơn `INV-202611307FC1C007` (id 10, 1.000.000 VND) bằng popup *Lập hoá đơn* — popup báo đã lập và tự đóng. Mở liên kết thanh toán trên trình duyệt chưa đăng nhập → *Tiến hành thanh toán* → sang `sandbox.vnpayment.vn` → bấm Quay lại không trả: hoá đơn `PROCESSING`; danh sách hoá đơn, chi tiết quản trị và trang thanh toán công khai đều **không có** `retryAt` (BE-121 còn), trang công khai `payable: false` — giao diện giữ cách cũ: báo "Hoá đơn đang có một giao dịch chờ kết quả. Vui lòng thử lại sau ít phút." và khoá nút. Thử lại: sau 965 giây trang công khai báo `payable: true`, nút *Tiến hành thanh toán* mở lại; bấm thì `POST /api/payment/invoices/{số}/create-url` trả `409 MSG-34` — đúng như đọc mã: khách bỏ dở ở cổng không tự trả lại được. Dọn: quản trị nền tảng huỷ hoá đơn qua API `200` (BE-116 giữ đạt; trang chi tiết không hiện nút huỷ vì thiếu `retryAt` — giao diện chỉ mở nút khi biết đã qua mốc); doanh nghiệp đã chấm dứt.

**Đi mọi màn trên bản giao diện đang deploy (BE-120):** quản trị nền tảng 31, quản trị doanh nghiệp 50, trưởng phòng QA 50, nhân viên QA 50 tuyến — tổng 181 tuyến, **0 vi phạm CSP** trong lỗi console. Thêm ca dễ vướng nhất: mở tệp gốc PDF từ nguồn trích dẫn của trợ lý ở thẻ mới địa chỉ `blob:` — PDF hiện đúng trang 1/3, không lỗi console.

**Hết phiên đăng nhập:** mã đăng nhập sai chữ ký gửi kèm `POST /api/t/tickets` nhận `401` đúng khuôn; giao diện chuyển về trang đăng nhập, đăng nhập lại thì điền lại nội dung đơn đang soạn / đang hiệu chỉnh (giao diện ở máy nối bản deploy).

**Trợ lý:** xem `docs/rag-backend-issues.md` — RBE-21 hết (tra đơn theo mã đúng cả ba vai); RBE-26 còn.

### 2.1.14. Kiểm lại chiều 30/11/2026 — sau khi dựng lại giao diện và `rag-service`

Nhóm backend dựng lại ảnh giao diện và `rag-service`; mã backend không đổi (nhánh `master` vẫn `5a22e8a`). Gói giao diện đang chạy trên `sflow.io.vn` đã có đủ bốn bản sửa gần nhất của giao diện (khôi phục nội dung đơn khi hết phiên, mốc thanh toán lại, nhãn "Đã đổi", popup lập hoá đơn) — đối chiếu trực tiếp trong mã đã đóng gói. Lần này mọi phép kiểm chạy trên **chính bản giao diện đang deploy**, với bộ dữ liệu QA mới `…1444` trong `ptit`.

| Phần | Kết quả |
|---|---|
| Trợ lý — hành trình trọn vẹn qua API | 68/69 phép kiểm đạt. Phép trượt: quản trị hỏi mã trong tài liệu chỉ dành cho vai quản trị bị từ chối một lần; hỏi lại cùng câu thì lúc có nguồn, lúc từ chối — dao động của mô hình (câu trả lời thiếu trích dẫn bị thay bằng lời từ chối), không phải lỗi quyền: hai câu khác về cùng tài liệu đều trả lời có nguồn, nhân viên thử bốn cách lấy mã đều bị chặn |
| Trợ lý — giao diện | 18/18 ca: hỏi đáp có trích dẫn, mở nguồn, mở tệp gốc PDF ở thẻ mới, đánh giá, lịch sử phiên, tài liệu liên quan ở trang soạn đơn và chi tiết đơn, tra đơn của đơn vị, bảng kho, tải lên, sửa tên, xoá, trang khoá mô hình, trang mức dùng |
| Hàng đợi chung (BE-107) | Nhận việc từ trang Hàng đợi chung và từ chi tiết đơn, trả việc — đạt; đơn mới nộp một vòng không còn nhãn "Đã đổi" (BE-123 đã chặn ở giao diện) |
| Khôi phục nội dung khi hết phiên | Soạn đơn, người khác đăng nhập, hiệu chỉnh — 15/15 phép kiểm đạt |
| Header bảo mật (BE-120) | Đủ năm header; đi 181 tuyến × 4 vai, **0 vi phạm CSP** |
| Hồi quy phía backend (BE-17, 108, 118, 119) | Như 29/11 — 38/41, ba phép trượt là phép kiểm viết sai (xem BE-17) |

**BE-106 lặp lại hai lần trong buổi:** khoảng 14:49 → 14:51 và 15:25 → 15:26 (giờ Việt Nam) org-service trả `503` (`no available server` ở lần hai) — trang nhân viên, cây đơn vị, bảng điều khiển và trang thanh toán của quản trị nền tảng không tải được; trợ lý trả `500` cho mọi câu hỏi và trang kho tri thức vì `rag-service` phải hỏi org-service hồ sơ quyền của người dùng. Lúc ngừng chỉ có lưu lượng kiểm thử thường (đi màn tuần tự, dọn dữ liệu qua API).

### 2.1.15. Việc backend cần sửa sau đợt kiểm 30/11/2026

Gom mọi việc phía backend phát hiện hoặc xác nhận lại trên bản deploy ngày 30/11/2026 (§2.1.13, §2.1.14), xếp theo thứ tự nên làm. Số dòng tính theo nhánh `master` `5a22e8a`. Chi tiết, bằng chứng từng mục ở phần 3.

| Thứ tự | Mã | Mức | Việc cần sửa | Sửa ở đâu | Cách kiểm lại |
|---:|---|---|---|---|---|
| 1 | **BE-127** | High | Khởi tạo doanh nghiệp mới không qua được bước dựng CSDL. Xác nhận bằng `kubectl describe pod` ở `tenant-bcphongl2`; gỡ ngay bằng cách xoá cụm của năm doanh nghiệp kiểm thử đã chấm dứt rồi chạy lại khởi tạo; lâu dài: một máy CSDL mỗi doanh nghiệp trên laptop, nâng hạn giờ bước 1 | `TenantClusterProvisioner.java:46-51`, `:80-86`, `:209-226`; `OrganizationService.java:3313-3321`; `application.yaml:64` | *Chạy lại khởi tạo* `bcphongl2` qua cả sáu bước; khởi tạo thêm một doanh nghiệp mới không hết giờ |
| 2 | **BE-126** | High | Gửi thư đặt lại mật khẩu sau khi lưu mã (hiện chỉ lưu mã băm, không gửi gì) — cả doanh nghiệp lẫn quản trị nền tảng. Trước mắt cứu `bcphong` bằng một dòng SQL trên Master DB theo hướng dẫn ở BE-126 | `AuthService.java:451-458`, `:516-529` | Bấm *Quên mật khẩu* bằng thư của một tài khoản có thật → nhận thư trong vài phút, đường dẫn mở được trang đặt lại |
| 3 | **BE-125** | High | Thư tài khoản quản trị đầu tiên phải được ghi vào hàng đợi **trước** khi doanh nghiệp chuyển `ACTIVE` (hoặc cùng giao dịch tạo quản trị); bước 6 đang `RUNNING` quá hạn thì chuyển `FAILED` khi service khởi động lại; thêm thao tác *Gửi lại thư tài khoản* cho quản trị nền tảng (sinh mật khẩu tạm mới, bắt đổi lần đầu). Riêng `bcphong` (id 15): bước 6 đang kẹt, thư chưa từng gửi — *Quên mật khẩu* cũng không cứu được (BE-126), cứu bằng SQL ở BE-126 | `OrganizationService.java:3097-3105` (khởi tạo), `:3375` (chạy lại chỉ nhận `PROVISION_FAILED`) | Khởi tạo một doanh nghiệp, tắt org-service ngay khi bước 5 xong: khởi động lại thì bước 6 về `FAILED` hoặc thư vẫn ở hàng đợi; nút gửi lại tạo thư mới |
| 4 | **BE-106** | Info → nên nâng | org-service tự ngừng 1–3 phút, lặp ở mọi đợt (25, 26, 28/11; hai lần ngày 30/11: 14:49 → 14:51, 15:25 → 15:26). Mỗi lần kéo theo trợ lý trả `500` (phải hỏi org-service hồ sơ quyền) và là nguyên nhân trực tiếp của BE-125. Cần `kubectl describe pod` / `kubectl logs --previous` quanh các mốc trên để biết bị hết bộ nhớ, kiểm tra sống không đạt hay khởi động lại | Cấu hình pod org-service (giới hạn bộ nhớ, `livenessProbe`), nhật ký pod | Đi mọi màn 4 vai và khởi tạo một doanh nghiệp liền nhau mà org-service không ngừng lần nào |
| 5 | **BE-122** | Medium | Cho tạo giao dịch mới với hoá đơn `PROCESSING` đã quá 900 giây — cùng điều kiện `processingTimedOut(id)` mà trang thanh toán công khai đang dùng để báo `payable: true` | `OrganizationService.createPaymentUrl` (đang chỉ nhận `PENDING`, `FAILED`) | Mở liên kết thanh toán → *Tiến hành thanh toán* → quay lại không trả → sau 15 phút bấm lại phải sang VNPay (30/11 vẫn `409 MSG-34` sau 965 giây) |
| 6 | **BE-124** | Medium | Bước luật *hàng đợi chung* và *giao tay* phải có hạn = lúc vào bước + `slaHours`, như bước có người nhận ngay; nhận / trả việc không đổi hạn | `TicketApplicationService.java:195`, `:207` (sinh bước đầu), `:1917` (chuyển sang bước sau), `:687-688` (`claim`) | Đơn vào hàng đợi có `dueDate` ở dòng hàng đợi và chi tiết đơn; quá hạn thì `overdue` khác `null` và ô *Chỉ hiện sắp quá hạn* lọc được |
| 7 | **BE-121** | Medium | Trả `retryAt` (ISO 8601 = lúc tạo giao dịch gần nhất + 900 giây khi `PROCESSING`, `null` ở trạng thái khác) ở năm điểm cuối hoá đơn. Giao diện đã sẵn sàng: có trường này thì báo giờ được thanh toán lại, tự mở nút khi tới giờ, quản trị nền tảng thấy nút huỷ khi đã quá mốc | `GET /api/payment/invoices/{invoiceNo}`, `GET /api/billing/invoices`, `GET /api/billing/invoices/{invoiceNo}`, `GET /api/admin/invoices`, `GET /api/admin/invoices/{id}` | Ngay sau khi bỏ dở ở cổng, năm điểm cuối có `retryAt` đúng mốc |
| 8 | **BE-123** | Low | `previousValues` trả `null` khi đơn chưa có vòng nộp trước (`submissionRound <= 1`) thay cho `{}`. Giao diện đã tự chặn nên người dùng không còn thấy sai, nhưng phản hồi vẫn lệch kiểu đã thống nhất | `TicketApplicationService.java:2357-2364` (`addFrontendDetail`), `:2383` (`decodeJson(null)` trả `Map.of()`) | `GET /api/t/tickets/{id}` của đơn mới gửi trả `"previousValues": null` |
| 9 | **BE-128** | Low | *Đánh dấu đã thu* hoá đơn `PROCESSING` bị từ chối `409 MSG-34` trong 900 giây kể từ lần thử thanh toán cuối — đặc tả cho đối soát ngay (đúng ca cổng gọi về sai chữ ký, số tiền lệch). Bỏ mốc 900 giây cho *Đánh dấu đã thu*, **giữ** cho *Huỷ* | `OrganizationService.java:1669-1671` (`staleProcessing` trong `invoiceStatus`), `MasterJpaQueryText.java:177-182` (`Q_1669` — điều kiện `PROCESSING` và không có giao dịch trong 900 giây) | Khách bấm thanh toán rồi cổng gọi về sai chữ ký → trong 15 phút `POST /api/admin/invoices/{id}/mark-paid` kèm ghi chú trả `200`, hoá đơn `PAID`; *Huỷ* trong 15 phút vẫn `409` |
| 10 | Dọn dữ liệu | — | Xoá dữ liệu kiểm thử đợt 11 và 11b (§5): cụm CSDL và bản ghi doanh nghiệp `qa-test-1103` (id 14, đã chấm dứt) cùng kỳ, hoá đơn id 10, giao dịch VNPay sandbox; trong `ptit`: mẫu đơn id 41 → 44, quy trình id 30 → 33 (đang lưu trữ), đơn `QATESTNP0939-…`, `QATESTHD0939-…`, `QATESTNP1444-…`, `QATESTHD1444-…`, sáu nhân viên đã ẩn danh `deleted-36` → `deleted-41` | SQL trên Master DB và Tenant DB `ptit` | Không còn bản ghi `QA_TEST_` / `QATEST` / `qa-test-1103` |

**Đã sửa ngày 01/12/2026, chờ kiểm lại trên bản deploy** (nhánh `master`, nhánh `main` của giao diện):
`5366a7e` BE-123, BE-124 · `a325963`, `5a1410d` BE-126 · `8157ef5` BE-121, BE-122, BE-125, BE-127, BE-128 · `7509686` cấu hình BE-127.
BE-106 mới xử lý một phần: bước khởi tạo đã có hạn riêng và ghi rõ pod `Pending`, chưa xử lý nguyên nhân org-service tự ngừng.

Đã hết trong ngày, không cần làm thêm: BE-107 (nhận / trả việc trên giao diện), BE-120 (header bảo mật, 0 vi phạm CSP / 181 tuyến), RBE-21 (trợ lý tra đơn theo mã), RBE-26 (ảnh `rag-service` dựng lại). Còn từ trước, giữ theo quyết định đã ghi: BE-30, BE-60, BE-96.

### 2.2. Khu doanh nghiệp — số lỗi theo nhóm màn

Ảnh chụp lỗi **còn mở** sau kiểm lại 30/11/2026. Một lỗi chạm nhiều nhóm màn thì đếm ở mỗi nhóm.

| Nhóm màn (Doanh nghiệp > …) | Critical | High | Medium | Low | Mã lỗi còn |
|---|---:|---:|---:|---:|---|
| Đăng nhập, hồ sơ cá nhân | 0 | 0 | 0 | 0 | — |
| Bảng điều khiển, thông báo | 0 | 0 | 0 | 0 | — |
| Tổ chức — cấp, đơn vị, chức danh, vai trò, nhân viên | 0 | 0 | 0 | 0 | — |
| Mẫu đơn | 0 | 0 | 0 | 0 | — |
| Quy trình | 0 | 0 | 0 | 0 | — |
| Đơn từ — tạo, danh sách, chi tiết | 0 | 0 | 0 | 1 | BE-123 *(dấu "Đã đổi" — giao diện đã chặn)* |
| Xử lý đơn — hàng đợi, uỷ quyền, ghi đè, chuyển tiếp | 0 | 0 | 1 | 0 | BE-124 *(bước hàng đợi chung / giao tay không có hạn)* |
| Báo cáo | 0 | 0 | 0 | 0 | — |
| Hệ thống — nhật ký, thương hiệu, gói dịch vụ và hoá đơn | 0 | 0 | 0 | 0 | BE-106 *(org-service ngừng ngay sau tải logo — mức thông tin)* |
| Tri thức và trợ lý | — | — | — | — | RBE-26 ở `docs/rag-backend-issues.md` |

Ngoài ra BE-31 (bảng Tenant DB lệch tài liệu CSDL) chạm nhiều nhóm, chưa đếm ở trên. Kiểm theo vai trò cùng ngày: phần hiển thị theo quyền ở giao diện khớp tập quyền của từng vai (Trưởng phòng bị chặn ở vai trò, nhật ký, thương hiệu, gói dịch vụ; nhân viên bị chặn ở uỷ quyền, báo cáo, nhân viên, quy trình) — lỗi nằm ở phía API (BE-77).

Bảng trên là ảnh chụp sau kiểm lại 30/11 (§2.1.13): BE-17, BE-108, BE-118, BE-119 hết từ 29/11; BE-107, BE-120 hết 30/11.

### 2.3. Danh sách lỗi

| Mã | Mức độ | Loại | Phân hệ | Nội dung | Kiểm lại |
|---|---|---|---|---|---|
| BE-01 | Critical | BE | Doanh nghiệp | Mọi điểm cuối trước đăng nhập của doanh nghiệp trả 401, không ai đăng nhập được | **Đã hết** (06/11) |
| BE-02 | Critical | BE | Nền tảng | Khởi tạo doanh nghiệp không tạo tài khoản quản trị đầu tiên, không gửi thư | **Đã hết** (15/11) · **Hết (28/11)** — doanh nghiệp mới `qa-test-1816` có quản trị đầu tiên, trang đăng nhập riêng chạy |
| BE-03 | High | BE | Nền tảng | Danh sách ghi doanh nghiệp *Đang hoạt động* trong khi tiến trình khởi tạo báo lỗi; ngày hiệu lực, hết hạn rỗng | **Đã hết** (15/11) · **Hết (28/11)** — trạng thái `ACTIVE` khớp tiến trình sáu bước `DONE` |
| BE-04 | High | Hợp đồng | Nền tảng | Chi tiết doanh nghiệp trả một dòng SQL phẳng, không theo kiểu `TenantDetail` | **Đã hết** (21/11 kiểm lại) |
| BE-05 | High | Hợp đồng | Nền tảng | Danh sách kỳ hợp đồng không theo kiểu `Subscription` | **Đã hết** (21/11 kiểm lại) |
| BE-06 | High | Hợp đồng | Nền tảng | Danh sách bản sao lưu bọc hai lớp, tên trường snake_case, thiếu `startedAt` | Còn (26/11) — danh sách sao lưu 500, tạo sao lưu 503; migration V19 (`1f5c63e`) có lẽ chưa chạy trên bản deploy · **Đã deploy 27/11** (`org-service` `befix4`) — V19 applied `19:true`, hai cột có trong `tenant_backups`; chờ QA kiểm lại · **Hết (28/11)** — tạo sao lưu `200 SUCCESS`, danh sách đúng kiểu, tải tệp ZIP, xem trước phục hồi |
| BE-07 | High | BE | Nền tảng | Danh sách bản sao lưu trả kèm toàn bộ nội dung tệp sao lưu | Không kiểm được (26/11) — danh sách sao lưu 500 · **Hết (28/11)** — danh sách sao lưu không kèm nội dung tệp; tải tệp qua điểm cuối riêng |
| BE-08 | High | Hợp đồng | Doanh nghiệp | Phản hồi của khu doanh nghiệp lệch kiểu ở phần lớn phân hệ | **Mở lại** (19/11) — tách thành BE-67, BE-68 |
| BE-09 | Medium | BE | Nền tảng | Tham số sai dạng gây lỗi 500 thay vì 400 hoặc 404 | **Đã hết** (15/11) |
| BE-10 | Medium | BE | Nền tảng | Nhật ký nền tảng thiếu thao tác | **Đã hết** (26/11) — mọi dòng thao tác trên doanh nghiệp, gói, hoá đơn, quản trị có `targetType` |
| BE-11 | Low | Hợp đồng | Nền tảng | Lỗi "đã tồn tại" dùng mã chung `MSG-61`, không kèm ô lỗi, không kèm tham số | Bỏ qua (23/11) — phía doanh nghiệp nhân viên trùng tên `400` không kèm ô; giao diện hiện câu của máy chủ |
| BE-12 | Low | BE | Nền tảng | Tìm doanh nghiệp phân biệt dấu ("Phòng" không khớp "Phong") | **Đã hết** (21/11 kiểm lại) |
| BE-13 | Low | BE | Nền tảng | Dữ liệu mẫu có hoá đơn thanh toán trước ngày lập | **Đã hết** (15/11) |
| BE-14 | Low | Hợp đồng | Nền tảng | Lý do khởi tạo lỗi kết thúc bằng dấu chấm | **Đã hết** (26/11) — lý do lỗi khởi tạo không còn dấu chấm cuối |
| BE-15 | Info | BE | Chung | Vẫn một CSDL `sflow` chung, mỗi doanh nghiệp một schema; bể kết nối dùng chung `shared-schema-pool` | **Đã hết** (15/11) |
| BE-16 | Info | Triển khai | Chung | Bản frontend trên deploy cũ hơn nhánh hiện tại | Không kiểm |
| BE-17 | High | BE | Nền tảng | Danh sách doanh nghiệp bỏ qua mọi bộ lọc trừ ô tìm, bỏ qua sắp xếp, không trả số người dùng | Còn (26/11) — `userCount` danh sách 0, tìm theo mã 27, chi tiết `null`; thực có 6 nhân viên chưa ẩn danh · **Đã deploy 27/11** — cùng định nghĩa đếm cho danh sách và chi tiết, bỏ `INACTIVE` / `ANONYMIZED`; chờ QA kiểm lại · **Còn một phần (28/11)** — lọc trạng thái, gói, sắp xếp, tìm đã đúng; chi tiết `userCount` đúng; danh sách ghi `userCount` của doanh nghiệp đầu tiên đọc được cho mọi dòng · **Đã hết (29/11)** — `ptit` 6 người (4 đang hoạt động + 2 bị khoá; người đã ẩn danh không tính), `zte` 1, `qa-test-1816` 1, doanh nghiệp không còn CSDL `null`; danh sách khớp chi tiết ở `tenantCode,asc|desc`, `createdAt,desc` |
| BE-18 | High | BE | Nền tảng | Danh sách hoá đơn, giám sát mức dùng bỏ qua bộ lọc; nhật ký lọc theo doanh nghiệp trả 500 | Còn (26/11) — lọc mức dùng theo gói, theo trạng thái đều bị bỏ qua · **Đã deploy 27/11** — đọc và áp `packageId` / `status`; chờ QA kiểm lại · **Hết (28/11)** — mức dùng lọc theo gói, trạng thái đúng; hoá đơn lọc trạng thái đúng |
| BE-19 | High | BE | Nền tảng | Đổi mật khẩu sai mật khẩu hiện tại trả 401 — người dùng bị đăng xuất | **Đã hết** (15/11) |
| BE-20 | High | BE | Nền tảng | Tạo kỳ hợp đồng luôn trả 500 | **Đã hết** (15/11) |
| BE-21 | Medium | BE | Nền tảng | Xoá dữ liệu doanh nghiệp chấm dứt chưa đủ 90 ngày trả 500 thay vì 422 `MSG-65` | **Đã hết** (15/11) |
| BE-22 | Medium | BE | Nền tảng | Quy tắc mật khẩu của backend chặt hơn tài liệu | **Đã hết** (15/11) |
| BE-23 | Medium | BE | Nền tảng | Tệp bản sao lưu là `.json`, không dùng để phục hồi được | Không kiểm được (26/11) — tạo sao lưu 503 · **Hết (28/11)** — tệp sao lưu là ZIP, xem trước phục hồi `supported: true` |
| BE-24 | Medium | BE | Nền tảng | Báo cáo tăng trưởng sai số doanh nghiệp đang hoạt động và số chấm dứt | **Bỏ** (16/11) — chức năng đã gỡ |
| BE-25 | Medium | Hợp đồng | Nền tảng | Thêm 5 điểm cuối phía nền tảng lệch kiểu frontend | Đạt phần gọi được (21/11) — trừ sao lưu |
| BE-26 | Medium | BE | Nền tảng | Không gửi được thư thông tin tài khoản quản trị | Đạt phần gọi được (21/11) |
| BE-27 | Medium | BE | Nền tảng | Chưa có điểm cuối trang giới thiệu và yêu cầu tư vấn | **Đã hết** (15/11) |
| BE-28 | Low | BE | Chung | Câu báo lỗi tiếng Anh, thiếu khuôn phản hồi, sai mã khi thiếu mã đăng nhập | **Đã hết** (23/11) — mã thông báo hỏng trả 401 kèm `MSG-16` ở cả hai phía |
| BE-29 | Low | BE | Nền tảng | Tệp xuất báo cáo dùng tên trường thô làm tiêu đề cột | **Đã hết** (15/11) |
| BE-30 | High | Bảo mật | Chung | Token Cloudflare Tunnel còn trong lịch sử Git — cần xác nhận đã thu hồi | Cần xác nhận — xem thêm BE-96 |
| BE-31 | High | Hợp đồng | Doanh nghiệp | Bảng của Tenant DB lệch tài liệu CSDL (tổ chức, vai trò, quy trình, mẫu đơn, đơn từ) | Chờ backend (quyết định 19/11) |
| BE-32 | Medium | Triển khai | Chung | Thiếu luật Traefik cho 11 nhóm đường của tài liệu API | Không đổi (21/11) |
| BE-33 | Medium | Hợp đồng | Chung | `libs/common` còn thiếu 4 điểm so với tài liệu API | **Đã hết** (15/11) |
| BE-34 | Low | BE | Chung | Tệp Excel backend xuất ra chưa định dạng cột, tiêu đề | **Đã hết** (15/11) |
| BE-35 | Low | Triển khai | Chung | Ảnh frontend dựng từ thẻ ảnh gốc trôi (`node:22-alpine`, `nginx:stable-alpine`) | Frontend đã ghim — chờ dựng ảnh từ nhánh mới |
| BE-36 | Low | BE | Nền tảng | Ba điểm nhỏ: lọc nhật ký khoảng ngược, nâng cấp cấu trúc `meta: null`, xuất mức sử dụng chậm | **Đã hết** (19/11) |
| BE-37 | Critical | BE | Doanh nghiệp | Tạo cấp tổ chức, đơn vị, quy trình (và theo mã nguồn: vai trò, nhân viên, chức danh) trả 500 — đọc khoá sinh tự động sai cách trên PostgreSQL | **Đã hết** (15/11) |
| BE-38 | Critical | BE | Doanh nghiệp | CSDL doanh nghiệp ở phiên bản 7, mã cần V8 — mọi điểm cuối mẫu đơn trả 500; màn nâng cấp báo đích 6 | **Đã hết** (15/11) |
| BE-39 | High | BE · Hợp đồng | Doanh nghiệp | Danh sách vai trò trả thân JSON hỏng 412 KB (mảng PostgreSQL) với mã 200; lệch kiểu `RoleRow` | **Đã hết** (15/11) |
| BE-40 | High | Hợp đồng | Doanh nghiệp | Chức danh: danh sách bọc `{positions}`, tạo mới đòi `name`, thiếu mã / thứ bậc / đơn vị / vai trò mặc định | **Đã hết** (15/11) |
| BE-41 | High | BE | Doanh nghiệp | Danh sách nhân viên luôn 500 — tham số `null` không ép kiểu | **Đã hết** (15/11) |
| BE-42 | High | Hợp đồng | Doanh nghiệp | Danh mục quyền trả mã phẳng, không theo nhóm, không tên | **Đã hết** (15/11) |
| BE-43 | High | BE | Doanh nghiệp | Gói dịch vụ có sẵn chỉ có khoá `ai` — báo cáo bị chặn ở gói *Doanh nghiệp* | **Đã hết** (15/11) |
| BE-44 | High | BE | Doanh nghiệp | "Đơn liên quan tới tôi" luôn 500 — `SELECT DISTINCT` với `ORDER BY` cột ngoài danh sách | **Đã hết** (15/11) |
| BE-45 | Medium | Hợp đồng | Doanh nghiệp | Danh sách bọc trong đối tượng: danh mục mẫu đơn, đề nghị, uỷ quyền, kỳ hợp đồng / hoá đơn phía doanh nghiệp, `meta` rỗng | **Đã hết** (19/11) |
| BE-46 | Medium | Hợp đồng | Doanh nghiệp | Bảng điều khiển, báo cáo đơn, báo cáo thời gian xử lý lệch kiểu | **Đã hết** (15/11) |
| BE-47 | Low | Hợp đồng | Doanh nghiệp | Hồ sơ cá nhân thiếu giới tính, ngày sinh, ảnh, đơn vị, chức danh, vai trò | **Đã hết** (15/11) |
| BE-48 | Info | Triển khai | Doanh nghiệp | Kho tri thức, trợ lý trả 500 — vẫn đi vào `rag-service` Java (đã ghi ở RBE) | Chuyển RBE (15/11) |
| BE-49 | High | BE | Doanh nghiệp | Kiểm quyền bỏ qua vai trò mặc định của chức danh — nhân viên chỉ có vai trò qua chức danh không có quyền nào | **Đã hết** (21/11 frontend kiểm) |
| BE-50 | Critical | BE | Doanh nghiệp | Thêm bước vào quy trình luôn 500 (`assignment_value` thiếu ép `jsonb`) — không xuất bản được quy trình, không có mẫu đơn, đơn | **Đã hết** (18/11) |
| BE-51 | High | BE | Nền tảng | Ngày hiệu lực, gói lấy theo kỳ hợp đồng mới tạo, kể cả kỳ chưa tới | **Đã hết** (19/11) |
| BE-52 | High | BE | Doanh nghiệp | Danh mục mẫu đơn, thương hiệu, gói và hoá đơn phía doanh nghiệp trả 500 | **Đã hết** (19/11) |
| BE-53 | Medium | BE | Chung | Trang kiểm chứng cô lập còn so theo schema — báo không khớp; dò thử, bể kết nối trả 500 | **Bỏ** (16/11) — chức năng đã gỡ |
| BE-54 | Medium | BE | Chung | Không chặn trùng mã đơn vị, mã doanh nghiệp | **Đã hết** (21/11 kiểm lại) |
| BE-55 | Medium | BE | Doanh nghiệp | Đăng nhập doanh nghiệp tạm khoá / hết hạn báo "Không tìm thấy tổ chức" thay vì `MSG-13` / `MSG-14` | Bỏ qua (23/11) — backend chủ ý coi doanh nghiệp đã chấm dứt là không tồn tại |
| BE-56 | Low | Hợp đồng | Nền tảng | Tạo tài khoản quản trị nền tảng trả phẳng, thiếu khối `admin` | **Đã hết** (19/11 — BE kiểm) |
| BE-57 | Medium | Hợp đồng | Doanh nghiệp | Nhật ký doanh nghiệp trả `detail` dạng đối tượng JDBC, thiếu người làm và đối tượng | **Đã hết** (19/11) |
| BE-58 | Low | BE | Doanh nghiệp | Ẩn danh nhân viên không kết thúc uỷ quyền, vẫn tính vào số người giữ chức danh | **Đã hết** (21/11 frontend kiểm) |
| BE-59 | Medium | BE | Chung | Kết nối tới CSDL doanh nghiệp không có bể — mỗi truy vấn mở một kết nối mới | **Đã hết** (19/11 — BE kiểm) |
| BE-60 | Medium | BE | Chung | Grafana mở ra tên miền công khai, dùng chung một tài khoản `admin` | Không đổi (26/11) — `/admin/grafana/api/health` vẫn trả 200 từ Internet |
| BE-61 | Low | Đặc tả đổi | Doanh nghiệp | Gỡ đề nghị huỷ đơn và xin chuyển việc: 9 điểm cuối, hai bảng, `pendingRequests`, khối `requests` của bảng điều khiển | **Đã hết** (19/11) |
| BE-62 | Low | Đặc tả đổi | Doanh nghiệp | Gỡ báo cáo thời gian xử lý và bộ lọc danh sách đơn chỉ trang đó dùng | **Đã hết** (19/11) |
| BE-63 | Low | Đặc tả đổi | Chung | Gỡ kiểm chứng cô lập (5 điểm cuối) và báo cáo tăng trưởng doanh nghiệp (2 điểm cuối) ở `org-service` | **Đã hết** (19/11) |
| BE-64 | Low | Đặc tả đổi | Chung | Bỏ quyền `TICKET_CANCEL` (còn 37 quyền) và hai nhóm đường thừa trong luật Traefik | **Đã hết** (19/11) |
| BE-65 | Critical | BE | Doanh nghiệp | Gửi đơn trả 500 khi siêu dữ liệu bước `assigned_by_rule` là null | **Đã hết** (18/11) |
| BE-66 | Medium | Hợp đồng | Doanh nghiệp | Mã đơn sinh dạng `TK-<năm>-<6 chữ số>` theo khoá đơn, không theo `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>` — trợ lý không tra được đơn theo mã | **Đã hết** (25/11) — mã `QA-TEST-1909-202611-0001`, tăng đúng thứ tự |
| BE-67 | High | BE | Doanh nghiệp | *Hàng đợi việc chung* luôn trả 500 | **Đã hết** (23/11) |
| BE-68 | High | Hợp đồng | Doanh nghiệp | Lịch sử phiên bản mẫu đơn, hai phép kiểm mẫu đơn, dòng thời gian của đơn lệch kiểu — trang lịch sử phiên bản báo lỗi tải | **Đã hết** (25/11) — lịch sử phiên bản, dòng thời gian đúng kiểu |
| BE-69 | Medium | BE | Doanh nghiệp | Đơn đã duyệt có `completedAt` rỗng; quy trình đếm đơn đã duyệt là *đang chạy* | **Đã hết** (25/11) |
| BE-70 | Medium | BE | Nền tảng | Kỳ hợp đồng của doanh nghiệp lặp dòng khi kỳ có hai hoá đơn; số thứ tự kỳ là khoá | **Đã hết** (23/11) |
| BE-71 | Medium | BE | Nền tảng | Đăng nhập quản trị nền tảng thỉnh thoảng trả `500 MSG-59` | Không tái hiện (26/11) — 15/15 lần 200 |
| BE-72 | Low | BE | Nền tảng | Phiên bản cấu trúc đích (`13`) thấp hơn phiên bản doanh nghiệp đang chạy (`14`) | **Đã hết** (23/11) — đích `16` |
| BE-73 | Critical | BE · Hợp đồng | Doanh nghiệp | Từ giao diện không dựng được mẫu đơn + quy trình chạy được: quy trình chỉ xuất bản khi đã trỏ mẫu đơn (trường giao diện không gửi), mẫu đơn chỉ gắn quy trình đã xuất bản và không sửa được sau khi xuất bản | **Đã hết** (26/11) — hai mẫu đơn chung một quy trình; sửa mẫu đơn đang dùng sinh bản nháp, xuất bản lại được |
| BE-74 | Critical | BE | Doanh nghiệp | Bước sau giao cho chính người gửi và tự đánh dấu xong ngay lúc gửi — bước thực hiện bị bỏ qua | **Đã hết** (26/11) — bước sau `WAITING`, giao người khi tới lượt |
| BE-75 | High | BE | Doanh nghiệp | Uỷ quyền nhận người không đủ quyền → đơn kẹt; `allowedActions` báo duyệt được nhưng thao tác 403; quản trị doanh nghiệp không ghi đè được người xử lý | **Đã hết** (26/11) — huỷ uỷ quyền trả bước về người uỷ quyền |
| BE-76 | Medium | BE · Hợp đồng | Doanh nghiệp | Thông báo: đường dẫn theo mã đơn nên bấm vào báo không tìm thấy; nội dung dùng mã trạng thái thô, không nêu mã đơn | **Đã hết** (26/11) — thông báo nêu mã đơn, đường dẫn mở đúng đơn |
| BE-77 | High | Bảo mật | Doanh nghiệp | Tám điểm cuối đọc không kiểm quyền — nhân viên thường đọc được hồ sơ mọi nhân viên, vai trò, quyền, chức danh, quy trình, uỷ quyền | **Đã hết** (23/11) |
| BE-78 | Low | BE | Doanh nghiệp | Người từng được giao bước thấy đơn ở danh sách *liên quan* nhưng mở ra 404; chức danh, đơn vị chỉ còn người đã ẩn danh không xoá được | Còn (26/11) — đơn vị, chức danh, vai trò chỉ còn người đã ẩn danh vẫn `409` / `422` · **Đã deploy 27/11** — `anonymizeUser()` ghi `ANONYMIZED`, `V17` backfill applied 2/2 tenant; chờ QA kiểm lại · **Hết (28/11)** — xoá được 10 chức danh, 4 vai trò, 5 đơn vị còn sót đợt 5, 8, 9; người bị khoá vẫn chặn đúng |
| BE-79 | High | BE | Nền tảng | Doanh nghiệp đã chấm dứt chuyển lại được về *Đang hoạt động* | **Đã hết** (23/11) — `409 MSG-34` |
| BE-80 | High | BE | Nền tảng | Hoá đơn đã huỷ vẫn đánh dấu đã thu được, kỳ hợp đồng được gia hạn theo | **Đã hết** (25/11) — đánh dấu đã thu hoá đơn đã huỷ `409` |
| BE-81 | High | BE · Hợp đồng | Nền tảng | Trang thanh toán công khai không dùng được: liên kết không có chữ ký, tạo giao dịch đòi đăng nhập | **Đã hết** (26/11) — trang công khai đúng chữ ký `200`, sai / thiếu / hết hạn `404`; tạo giao dịch VNPay chạy |
| BE-82 | High | BE | Doanh nghiệp | Chuyển tiếp bước luôn trả 500 | **Đã hết** (25/11) — chuyển tiếp chạy |
| BE-83 | High | BE | Doanh nghiệp | Quy trình nhận quá 7 bước | **Đã hết** (23/11) — bước 8 trả `422 MSG-90` |
| BE-84 | High | BE · Hợp đồng | Doanh nghiệp | Nhập nhân viên hàng loạt hỏng: tệp mẫu là JSON, xem trước trả 500 | **Đã hết** (26/11) — tệp mẫu đọc được nhiều lần, cả sau khi org-service khởi động lại |
| BE-85 | Medium | BE | Doanh nghiệp | Tạo vai trò, chức danh, quy trình trùng mã trả 500 | **Đã hết** (23/11) — `409 MSG-61` kèm ô |
| BE-86 | Medium | BE | Doanh nghiệp | Vai trò nhận mã quyền không tồn tại | **Đã hết** (23/11) — `400 MSG-58` kèm ô |
| BE-87 | Medium | BE | Doanh nghiệp | Tải ảnh đại diện luôn trả 500 | **Đã hết** (26/11) — ảnh 1,5 MB `200`, tệp chữ `400 MSG-84` |
| BE-88 | Medium | BE | Doanh nghiệp | Tệp đính kèm vượt cỡ trả 500 thay vì 400 `MSG-84` | **Đã hết** (26/11) — PDF 1,5 MB vượt cỡ trường 1 MB `400 MSG-84` |
| BE-89 | Medium | BE | Doanh nghiệp | Nhật ký doanh nghiệp thiếu phần lớn thao tác | Phần lớn hết (23/11) — có đăng nhập, tổ chức, vai trò, quyền, mẫu đơn, quy trình |
| BE-90 | Medium | BE · Hợp đồng | Doanh nghiệp | Dòng thời gian của đơn thiếu các sự kiện gửi, thu hồi, hiệu chỉnh, từ chối | **Đã hết** (26/11) — dòng thời gian đủ sự kiện |
| BE-91 | Low | BE | Doanh nghiệp | `allowedActions` lặp `APPROVE`; đơn đã thu hồi báo `RESUBMIT` nhưng thao tác 409 | **Đã hết** (25/11) |
| BE-92 | Medium | BE | Doanh nghiệp | Xuất dữ liệu cá nhân chỉ có hồ sơ | **Đã hết** (26/11) — `200`, có khối trợ lý |
| BE-93 | Low | BE | Doanh nghiệp | Bảng điều khiển luôn báo chưa xuất bản quy trình | **Đã hết** (23/11) |
| BE-94 | Low | BE | Doanh nghiệp | Hồ sơ nhận ngày sinh tương lai; vài câu báo lỗi nêu sai đối tượng | **Đã hết** (23/11) — ngày sinh tương lai `400` |
| BE-95 | Low | BE | Nền tảng | Danh sách hoá đơn lọc theo doanh nghiệp: số tổng vẫn tính mọi doanh nghiệp | **Đã hết** (23/11) |
| BE-96 | Medium | Bảo mật | Chung | Mật khẩu thật của ba tài khoản quản trị nằm trong `THONG_TIN_DANG_NHAP.md` của repo | Còn (26/11) — tệp vẫn ở gốc nhánh `master` |
| BE-97 | Critical | BE | Doanh nghiệp | Gửi đơn luôn trả 500 — câu SQL kiểm người đủ điều kiện thiếu `FROM` | **Đã hết** (25/11) |
| BE-98 | Critical | BE | Doanh nghiệp | Mẫu đơn mới không xuất bản được — phép kiểm đọc trạng thái quy trình đã bị xoá khỏi kết quả | **Đã hết** (25/11) |
| BE-99 | Medium | BE | Doanh nghiệp | Bước đầu không giải được người xử lý → đơn treo không người giữ, quản trị không ghi đè được | **Đã hết** (25/11) — bước không người giao quản trị doanh nghiệp, ghi đè được |
| BE-100 | Medium | BE | Doanh nghiệp | Xoá vai trò / chức danh / đơn vị coi người bị khoá như đã nghỉ — gỡ dữ liệu của họ | **Đã hết** (25/11) — người bị khoá vẫn tính là đang giữ |
| BE-101 | High | Hợp đồng | Nền tảng | Chi tiết gói trả sai mô-đun (báo cáo, trợ lý luôn tắt) và thiếu `isActive` — lưu trang *Sửa gói* sẽ tắt mô-đun của gói thật | **Đã hết** (26/11) — chi tiết gói khớp danh sách |
| BE-102 | Medium | BE | Nền tảng | Doanh nghiệp đã chấm dứt vẫn lập được kỳ hợp đồng mới | **Đã hết** (26/11) — gia hạn doanh nghiệp đã chấm dứt `409 MSG-34` |
| BE-103 | Medium | BE | Chung | Sau đợt chuyển JPA, "không tìm thấy" trả `200 {}` hoặc 500 thay vì 404 | Phần lớn hết (26/11) — còn `GET /api/t/positions/{id}` 500 với mọi id · **Đã deploy 27/11** — bổ sung đường dẫn cũ, giữ `operationId` `ep_05_12_detail`; chờ QA kiểm lại · **Hết (28/11)** — chi tiết chức danh có thật `200`, mọi id giả `404 MSG-32` |
| BE-104 | Medium | BE | Doanh nghiệp | Lưu trữ mẫu đơn không kèm lý do trả 500 | **Đã hết** (26/11) |
| BE-105 | Low | Hợp đồng | Doanh nghiệp | Báo cáo đơn: lựa chọn mẫu đơn thiếu `categoryId` | **Đã hết** (26/11) |
| BE-106 | Info | Triển khai | Chung | org-service ngừng trả lời khoảng 2 phút, tự lên lại | Lặp lại (26/11) — ba lần trong đợt, mỗi lần 2–5 phút · Không đổi 27/11 — cần nhật ký / sự kiện pod để kết luận · **Lặp lại (28/11)** — một lần khoảng 3 phút, ngay sau `PUT /api/orgs/branding/logo`; đợt 26/11 cũng ngừng đúng ở bước thương hiệu · **Lặp lại (30/11)** — hai lần, khoảng 2 phút và 1 phút, kéo trợ lý `500` theo |
| BE-107 | Medium | BE · Hợp đồng | Doanh nghiệp | `allowedActions` thiếu thu hồi, trả lại hàng đợi; cho *Gửi lại* cả người không gửi đơn | Phần kiểm được hết (26/11) — thu hồi, gửi lại đúng; nhận việc / trả lại chưa kiểm được (BE-113) · **Còn một phần (28/11)** — sau khi nhận việc thấy *Trả lại*; trước khi nhận, người trong nhóm không mở được đơn nên không thấy *Nhận việc* (BE-119) · **Đã hết (30/11)** — trên giao diện: chi tiết đơn ở hàng đợi có *Nhận việc*, nhận xong có *Hoàn tất*, *Trả việc về hàng đợi* |
| BE-108 | High | BE | Doanh nghiệp | Mọi danh sách đơn kèm ô tìm kiếm (`q`) trả 500 — ô tìm ở trang danh sách, ô tìm mã đơn, trợ lý tra đơn theo mã đều hỏng | Còn (26/11) — nguyên nhân mới: `concat` cột `jsonb` với chuỗi rỗng · **Đã deploy 27/11** (`ticket-service` `befix2`) — dùng `function('concat', t.data, '')`; test H2 đạt, cần QA thử lại trên PostgreSQL · **Còn (28/11)** — năm danh sách kèm `q` và xuất danh sách kèm `q` vẫn `500`; bản sửa chỉ kiểm trên H2 · **Đã hết (29/11)** — `/tickets`, `/mine`, `/assigned`, `/related`, `/department` kèm `q` là mã đơn, chữ, số id đều `200` đúng đơn, `q` không khớp `200` rỗng; xuất danh sách kèm `q` trả tệp Excel |
| BE-109 | High | BE | Doanh nghiệp | Mẫu đơn sửa rồi xuất bản lại (phiên bản mới) biến khỏi danh mục tạo đơn; chi tiết danh mục `404` | **Đã hết** (26/11) — mẫu đơn xuất bản lại vẫn ở danh mục tạo đơn |
| BE-110 | Medium | BE | Doanh nghiệp | Sửa đơn vị nhận mã, tên rỗng (lưu chữ `"null"`) và bỏ đơn vị cha — sinh thêm một đơn vị gốc | **Đã hết** (26/11) — thân thiếu / tên rỗng / bỏ đơn vị cha `400 MSG-58` kèm ô |
| BE-111 | High | BE | Nền tảng | Khởi tạo doanh nghiệp mới kẹt ở bước nạp dữ liệu nền — quá 9 phút vẫn `RUNNING`, không lỗi, không chạy lại được | Còn (26/11) — hết kẹt (lỗi sau 64 giây, chạy lại được) nhưng nạp dữ liệu nền lỗi `RolePermission` · **Đã deploy 27/11** — seed `RolePermission` gắn association `role`; chờ QA khởi tạo lại doanh nghiệp thử · **Hết (28/11)** — khởi tạo trọn sáu bước; lần đầu bước tạo CSDL hết giờ 60 giây, chạy lại xong sau 31 giây |
| BE-112 | High | BE | Doanh nghiệp | Người giữ bước *thực hiện* chỉ có quyền xử lý (vai *Nhân viên*) bấm *Hoàn thành* bị `403` "Thiếu quyền TICKET_APPROVE" — đơn dừng ở bước đó | Mới (26/11) · **Đã deploy 27/11** — bước `INFO` được coi là `TASK`; chờ QA kiểm lại · **Hết (28/11)** — nhân viên giữ bước thực hiện hoàn tất được, đơn `APPROVED` |
| BE-113 | High | BE | Doanh nghiệp | Bước đầu dùng luật hàng đợi chung hoặc giao tay bị giao thẳng cho quản trị doanh nghiệp, không vào hàng đợi | Mới (26/11) · **Đã deploy 27/11** — `QUEUE` / `MANUAL` giữ bước chưa giao; chờ QA kiểm lại · **Hết (28/11)** — bước đầu hàng đợi chung chưa giao ai |
| BE-114 | Medium | BE · Hợp đồng | Doanh nghiệp | Xuất danh sách đơn trả JSON thay vì tệp Excel, bỏ qua thẻ đang xem và bộ lọc | Mới (26/11) · **Đã deploy 27/11** — `ep_08_13` trả `don-tu.xlsx` theo tab và bộ lọc, giữ nguyên đường dẫn; chờ QA kiểm lại · **Hết (28/11)** — tệp `.xlsx` thật ở cả năm phạm vi, kèm lọc trạng thái, sắp xếp; kèm `q` thì `500` (BE-108) |
| BE-115 | High | BE · Hợp đồng | Doanh nghiệp | `allowedActions` chỉ có `REASSIGN` cho người đang giữ bước — quản trị không thấy nút ghi đè người xử lý / giao tay | Mới (26/11) · **Đã deploy 27/11** — `REASSIGN` không còn phụ thuộc vào người giữ bước; chờ QA kiểm lại · **Hết (28/11)** — quản trị thấy `REASSIGN` ở bước chưa có người giữ; ứng viên giao tay `200` |
| BE-116 | Low | BE | Nền tảng | Hoá đơn *Đang xử lý* (khách mở VNPay rồi bỏ dở) không huỷ, không đánh dấu đã thu được, kể cả sau khi giao dịch hết hạn | Mới (26/11) · **Đã deploy 27/11** — mốc 900 giây dùng chung cho trang công khai và admin; chờ QA kiểm lại · **Hết (28/11)** — huỷ được hoá đơn 8 đang kẹt `PROCESSING` |
| BE-117 | High | BE | Doanh nghiệp | Gửi đơn đồng thời tự khoá bể kết nối CSDL doanh nghiệp (2 kết nối) — khoảng 25 % lần gửi trả `500` sau 10–20 giây với 5 người dùng | Mới (26/11) · **Đã deploy 27/11** — bỏ `REQUIRES_NEW`, chèn bản ghi chuỗi mã trong transaction hiện tại; cần chạy lại đo tải ghi · **Hết (28/11)** — k6 hai lượt 5 người dùng × 2 phút: 0 % lỗi, p95 gửi đơn 192 / 252 ms |
| BE-118 | High | BE · Hợp đồng | Doanh nghiệp | Dòng *hàng đợi chung* chỉ có sáu trường, thiếu `ticketId`, `version`, `formName`, `creator`… — nút *Nhận việc* trên giao diện gọi sai đơn | Mới (28/11) · **Đã hết (29/11)** — dòng đủ `ticketId`, `version`, `formName`, `creator`, `priority`… và `meta.filters`; nhận việc bằng `ticketId` + `version` của dòng `200` |
| BE-119 | High | BE | Doanh nghiệp | Người trong nhóm hàng đợi mở chi tiết đơn bị `404` trước khi nhận việc | Mới (28/11) · **Đã hết (29/11)** — người trong nhóm mở chi tiết trước khi nhận `200`, `allowedActions` có `CLAIM`; trả lại hàng đợi vẫn mở được |
| BE-120 | Medium | Triển khai · Bảo mật | Chung | Cửa vào không đặt header bảo mật cho trang giao diện (không CSP, HSTS, `nosniff`) | Mới (28/11) · **Đã hết (30/11)** — đủ header; 181 tuyến 4 vai trên bản deploy, 0 vi phạm CSP |
| BE-121 | Medium | Hợp đồng | Nền tảng | Hoá đơn *Đang xử lý* thiếu mốc được thanh toán lại (`retryAt`) — giao diện không báo được khách phải chờ tới mấy giờ, không phân biệt được giao dịch còn chờ với giao dịch đã hết hạn | Mới (29/11) · **Còn (30/11, bản deploy)** — danh sách, chi tiết quản trị, trang công khai đều thiếu trường |
| BE-122 | Medium | BE | Nền tảng | Hoá đơn *Đang xử lý* quá 900 giây: trang thanh toán công khai báo trả được nhưng tạo giao dịch bị từ chối `409` — khách bỏ dở ở cổng không bao giờ trả lại được | Mới (29/11) — đọc mã, chưa kiểm trên bản deploy · **Còn (30/11, bản deploy)** — quá 900 giây trang công khai báo `payable: true`, bấm *Tiến hành thanh toán* bị `409 MSG-34` |
| BE-123 | Low | Hợp đồng | Doanh nghiệp | Chi tiết đơn trả `previousValues: {}` thay cho `null` khi đơn mới nộp một vòng — mọi ô hiện "Đã đổi" | Mới (30/11) — giao diện đã chặn ở phía mình |
| BE-124 | Medium | BE | Doanh nghiệp | Bước hàng đợi chung / giao tay không có hạn xử lý — không bao giờ quá hạn, lọc *sắp quá hạn* luôn rỗng | Mới (30/11) |
| BE-125 | High | BE | Nền tảng | Thư tài khoản quản trị đầu tiên mất hẳn khi org-service ngừng ngay sau bước khởi tạo cuối — mật khẩu ban đầu chỉ nằm trong bộ nhớ, không gửi lại được, bước *Kích hoạt* kẹt "đang chạy" | Mới (30/11) — gặp thật ở doanh nghiệp `bcphong` |
| BE-126 | High | BE | Chung | *Quên mật khẩu* không bao giờ gửi thư — chỉ lưu mã băm của mã đặt lại, mã gốc bị bỏ; áp cho cả doanh nghiệp lẫn quản trị nền tảng | Mới (30/11) — người quản trị `bcphong` bấm nhiều lần, không thư nào |
| BE-127 | High | Triển khai · BE | Nền tảng | Khởi tạo doanh nghiệp mới hỏng ở bước dựng CSDL (`CREATE_DATABASE timed out after 60s`), chạy lại nhiều lần vẫn hỏng — nhiều khả năng máy chạy cụm hết CPU / RAM để giữ chỗ cho cụm CSDL mới | Mới (30/11) — doanh nghiệp `bcphongl2` |
| BE-128 | Low | BE | Nền tảng | *Đánh dấu đã thu* hoá đơn *Đang xử lý* bị chặn 15 phút kể từ lần thử thanh toán cuối — đặc tả cho đối soát ngay khi cổng gọi về sai chữ ký hoặc số tiền lệch | Mới (30/11) — đọc mã `master` `fcebbc8`, chưa tái hiện trên bản deploy |
| BE-129 | Medium | Hợp đồng | Nền tảng | Kiểm tệp phục hồi không trả số liệu so sánh (`fileSummary`, `currentSummary`) — popup xác nhận phục hồi không hiện được số người dùng, đơn, tài liệu sắp bị ghi đè; `schemaVersion` trong tệp là `V17` trong khi danh sách bản sao trả `17`; loại bản sao `FULL` ngoài ba giá trị giao diện biết | Mới (17/12) — gặp thật trên bản deploy khi phục hồi `ptit`; giao diện đã chặn vỡ trang ở phía mình |
| BE-130 | High | BE | Nền tảng | Tạo kỳ hợp đồng khi đổi gói không theo kỳ đang chạy — nâng gói giữa kỳ thành kỳ mới đủ 12 tháng (trả tiền chênh lệch của số ngày còn lại mà được cả năm), hạ gói áp dụng ngay thay vì từ kỳ kế tiếp, gói đổi ngay lúc tạo kỳ thay vì khi thu tiền, kỳ cũ thành *Hết hạn* thay vì *Đã huỷ*, không chặn chồng lấn với kỳ đã gia hạn trước | Mới (17/12) — đọc mã `origin/main` `3aee689`; giao diện đã sửa phần xem trước ở `4073933`, chưa tái hiện trên bản deploy |
| BE-131 | Low | BE | Nền tảng | Gia hạn: kỳ mới bắt đầu đúng ngày kết thúc của kỳ trước (trùng một ngày) thay vì ngày hôm sau — ngày bắt đầu sớm hơn bản xem trước của giao diện một ngày | Mới (17/12) — đọc mã `origin/main` `3aee689` |

## 3. Chi tiết từng lỗi

### BE-01 — Không đăng nhập được vào doanh nghiệp nào · Critical

- **Tái hiện:** mở `https://sflow.io.vn/t/phong/login`, nhập tài khoản bất kỳ, bấm *Đăng nhập*.
- **Kỳ vọng:**
  - `GET /api/t/{mã}/auth/login-info` trả 200 cùng logo, tên doanh nghiệp, hoặc 404 `MSG-32` khi mã không tồn tại.
  - `POST /api/t/{mã}/auth/login` trả 200, hoặc 401 `MSG-10` khi sai mật khẩu.
- **Thực tế:** cả hai điểm cuối đều trả 401 `MSG-16` "Cần đăng nhập hoặc mã thông báo không hợp lệ", với mọi mã doanh nghiệp (`phong`, `bcphong`, `qa-test-2254`, `khongtontai`).

  ```text
  GET https://sflow.io.vn/api/t/phong/auth/login-info
  → 401 {"success":false,"data":null,"meta":null,"error":{"code":"MSG-16","message":"Cần đăng nhập hoặc mã thông báo không hợp lệ"}}
  ```

- **Nguyên nhân:** `libs/common/src/main/java/com/doan/sflow/config/TenantSecurityConfiguration.java:76-83`. Các luật cho qua không cần đăng nhập viết `/api/t/*/login-info`, `/api/t/*/login`, `/api/t/*/forgot-password`, `/api/t/*/reset-password/**`, **thiếu đoạn `/auth/`**. Đường dẫn thật trong `AuthContractController` là `/api/t/{tenantCode}/auth/...`.
- **Đề xuất:**

  ```java
  .requestMatchers(HttpMethod.GET, "/api/t/*/auth/login-info").permitAll()
  .requestMatchers(HttpMethod.POST,
      "/api/t/*/auth/login",
      "/api/t/*/auth/forgot-password",
      "/api/t/*/auth/reset-password/**").permitAll()
  ```

  Sau khi sửa, mã doanh nghiệp không tồn tại phải trả **404 `MSG-32`**. Frontend dựa vào mã này để hiện trang "không tìm thấy doanh nghiệp".
- **Kiểm lại 06/11/2026:** **đã hết** — `GET /api/t/bcphong/auth/login-info` trả 200, đăng nhập bằng tài khoản quản trị doanh nghiệp được.

### BE-02 — Khởi tạo không tạo tài khoản quản trị đầu tiên · Critical

- **Tái hiện:** quản trị nền tảng → *Khởi tạo doanh nghiệp* → điền đủ ba bước → *Xác nhận khởi tạo*.
- **Kỳ vọng:**
  - Sáu bước đều xong.
  - Có tài khoản quản trị doanh nghiệp theo `adminUsername`, `adminFullName`, `adminEmail`.
  - Có thư kích hoạt gửi tới `adminEmail`.
  - Kỳ hợp đồng đầu tiên bắt đầu từ `effectiveDate`.
- **Thực tế:** bước 5 thất bại.

  ```text
  GET /api/admin/tenants/7/provisioning
  → {"status":"PROVISION_FAILED", "steps":[… {"no":5,"name":"CREATE_ADMIN","state":"FAILED"} …],
     "error":"CREATE_ADMIN: Backend chưa tạo tài khoản quản trị tenant đầu tiên."}
  ```

  Không có thư nào được gửi. Ở cả danh sách lẫn chi tiết, `effectiveDate` và `expireDate` đều là `null`.
- **Nguyên nhân:** `OrganizationService.createTenant()` (`services/org-service/.../OrganizationService.java:1871-1920`) chỉ ghi `public.tenants` rồi chạy migration cấu trúc. Hàm bỏ qua `adminUsername`, `adminFullName`, `adminEmail`, `effectiveDate`. Migration tenant `V1` → `V6` cũng không chèn người dùng nào.
- **Đề xuất:**
  - Thêm bước tạo người dùng quản trị trong CSDL của doanh nghiệp: gán vai trò quản trị hệ thống, `must_change_password = true`, mật khẩu ngẫu nhiên.
  - Gửi thư kích hoạt.
  - Tạo kỳ hợp đồng đầu tiên từ `effectiveDate` và số tháng của gói.
  - Hoàn thiện cả nhánh *Chạy lại khởi tạo* cho bước này.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — khởi tạo `qa-test-1236` đủ 6 bước `DONE` trong khoảng 80 giây; tài khoản `qa_admin` được tạo; `credentialEmail.status = SENT`; kỳ đầu `2026-11-15` → `2027-11-15`.


### BE-03 — Trạng thái doanh nghiệp không khớp tiến trình · High

- **Thực tế:** doanh nghiệp `qa-test-2254` có trạng thái `ACTIVE` trong `GET /api/admin/tenants`, nhưng `GET /api/admin/tenants/7/provisioning` báo `PROVISION_FAILED`. `provisionError` ở danh sách cũng là `null`.
- **Nguyên nhân:** `createTenant()` chèn thẳng `status = 'ACTIVE'` trước khi các bước chạy.
- **Đề xuất:**
  - Ghi `PROVISIONING` khi bắt đầu.
  - Bước cuối xong thì chuyển `ACTIVE`; có bước lỗi thì chuyển `PROVISION_FAILED` và lưu lý do vào `provisionError`.
  - Doanh nghiệp chưa khởi tạo xong không được đăng nhập.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — trạng thái đi `PROVISIONING` → `ACTIVE` đúng tiến trình, ngày hiệu lực và hết hạn có ở cả danh sách lẫn chi tiết. Sau khi gia hạn thì danh sách lại hiện ngày của kỳ tương lai — ghi riêng ở BE-51.


### BE-04 — Chi tiết doanh nghiệp không theo kiểu `TenantDetail` · High · Hợp đồng

- **Điểm cuối:** `GET /api/admin/tenants/{id}` (EP-03-11).
- **Thực tế:** `OrganizationService.tenantDetail()` (`OrganizationService.java:396`) trả nguyên một dòng `select t.*, p.package_code, p.package_name …`: tên trường snake_case, không có các khối lồng.
- **Hậu quả:** trang Chi tiết doanh nghiệp (cả 5 tab) không dùng được. Nút *Gia hạn* và trang Hợp đồng cũng không dùng được.
- **Kiểu frontend cần** (`sflow-frontend/src/features/platform/types/tenant.ts:238`):

  ```jsonc
  {
    "info": {
      "id": 7, "tenantCode": "qa-test-2254", "tenantName": "…", "status": "ACTIVE",
      "provisionError": null,
      "package": { "id": 4, "packageName": "Tiêu chuẩn" },
      "createdAt": "2026-11-04T16:00:46Z", "effectiveDate": "2026-11-04", "expireDate": "2027-11-03",
      "terminatedAt": null,
      "taxCode": null, "adminEmail": "…", "phone": null, "address": null, "defaultLanguage": "vi"
    },
    "connection": { "host": "…", "port": 5432, "dbName": "…", "dbUser": "…", "schemaVersion": "6", "latestSchemaVersion": "6" },
    "subscriptions": [ /* tối đa 5 kỳ gần nhất, kiểu Subscription — xem BE-05 */ ],
    "invoices": [ { "id": 1, "invoiceNo": "…", "amount": 1500000, "issueDate": "2026-11-04", "dueDate": "2026-11-18", "status": "UNPAID" } ],
    "usage": { "periodMonth": "2026-11", "updatedAt": null, "metrics": null },
    "dataSummary": { "userCount": 0, "ticketCount": 0, "documentCount": 0 }
  }
  ```

  `PUT /api/admin/tenants/{id}` (EP-03-12) và `PATCH /api/admin/tenants/{id}/status` (EP-03-16) trả khối `info` ở trên.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `GET /api/admin/tenants/{id}` trả đủ khối `info`, `connection`, `subscriptions`, `invoices`, `usage`, `dataSummary`; so trường với kiểu `TenantDetail` không còn thiếu.


### BE-05 — Kỳ hợp đồng không theo kiểu `Subscription` · High · Hợp đồng

- **Điểm cuối:** `GET`, `POST /api/admin/tenants/{id}/subscriptions` (EP-03-20, EP-03-21). Mã ở `OrganizationService.tenantSubscriptions()` (`:538`) và `createSubscription()` (`:548`).
- **Kiểu cần** (`tenant.ts:186`):

  ```jsonc
  { "id": 1, "no": 1, "package": { "id": 4, "packageName": "Tiêu chuẩn" },
    "startDate": "2026-11-04", "endDate": "2027-11-03", "price": 1500000,
    "status": "ACTIVE", "note": null,
    "invoice": { "id": 1, "invoiceNo": "HD-202611-0001", "status": "UNPAID" } }
  ```

  Danh sách trả theo khuôn trang chuẩn: `data` là mảng, `meta` ở ngoài cùng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — danh sách kỳ hợp đồng theo kiểu `Subscription` (`no`, `package{}`, `startDate`, `endDate`, `status`, `invoice`). Danh sách trả `meta: null`; trang Hợp đồng vẫn hiện đúng.


### BE-06 — Danh sách bản sao lưu lệch kiểu · High · Hợp đồng

- **Điểm cuối:** `GET /api/admin/tenants/{id}/backups` (EP-03-37), mã ở `OrganizationService.backups()` (`:1073`); `POST …/backups` (EP-03-38), mã ở `backup()` (`:816`).
- **Thực tế:** `data` là `{ "data": [ … ] }` (bọc hai lớp). Mỗi dòng có `tenant_id`, `file_key`, `created_at`, `backup_type`, `file_name`, `file_size_bytes`, nhưng không có `startedAt`, `schemaVersion`, `createdBy`.
- **Kiểu cần** (`sflow-frontend/src/features/platform/types/operations.ts:131`):

  ```jsonc
  { "id": 1, "backupType": "FULL", "status": "SUCCESS", "fileName": "tenant-7-….json.gz",
    "fileSizeBytes": 823, "schemaVersion": "6", "startedAt": "2026-11-04T16:12:55Z",
    "createdBy": { "id": 1, "fullName": "System Admin" } }
  ```
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — danh sách đã một lớp, camelCase, có `startedAt`; còn `meta: null`. `POST /api/admin/tenants/{id}/backups` (EP-03-38) vẫn trả hàng SQL snake_case (`tenant_id`, `backup_type`, `file_name`, `file_size_bytes`, `created_at`) thay vì kiểu `BackupRow`.
- **Rà soát mã nguồn 17/11/2026:** đã đổi danh sách sang `data` một lớp, camelCase, phân trang có `meta`, `schemaVersion`, `startedAt`, `createdBy`; API tạo bản sao lưu cũng trả `BackupRow`. Migration `V18` thêm siêu dữ liệu người tạo và phiên bản schema. Cần xác minh Flyway áp dụng migration trên đúng Master DB và kiểm API sau khi triển khai.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **mở lại** — `GET /api/admin/tenants/{id}/backups?page=0&size=20` trả `500 MSG-50` ở cả `ptit` (id 7, mã tham chiếu `2df3c399-42cc-40d5-9265-35c9b7d12785`) lẫn `qa-test-1236` (id 8, `a8fe417e-0382-4a3e-9334-79ac7cb6a06e`, `d91cad6b-aecb-413b-8ed8-d7d6be30d5ca`). Trang *Sao lưu* và tab sao lưu của chi tiết doanh nghiệp báo "Không tải được dữ liệu". Nghi do migration `V18` (cột người tạo, phiên bản cấu trúc của bản sao lưu) chưa chạy trên Master DB đang dùng — câu chọn đọc cột chưa có. Nhóm backend tra nhật ký theo mã tham chiếu.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — `GET /api/admin/tenants/7/backups` vẫn `500 MSG-50`; `POST /api/admin/tenants/7/backups` trả `503 MSG-51` "Không tạo được bản sao lưu" (thử lại sau khi cụm khởi động lại, vẫn vậy). Toàn bộ sao lưu, tải tệp, xem trước phục hồi không dùng được; trang *Sao lưu* và tab sao lưu của chi tiết doanh nghiệp không có dữ liệu.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn** — `GET /api/admin/tenants/7/backups` vẫn `500 MSG-50` (mã tham chiếu `db85d1de-1316-48c5-8ebb-21033bdc8909`). Bốn commit mới không chạm phần sao lưu.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** danh sách sao lưu `ptit` vẫn `500`; tạo sao lưu `503 MSG-51` "Không tạo được bản sao lưu".
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn** — `GET /api/admin/tenants/7/backups` `500 MSG-50`; `POST /api/admin/tenants/7/backups` `503 MSG-51` "Không tạo được bản sao lưu". Commit `1f5c63e` (22:52 ngày 26/11) thêm migration `V19__backup_creator_and_schema_version.sql` cho đúng lỗi này (org-service có lịch sử Flyway riêng, thiếu hai cột `created_by_admin_id`, `schema_version` của `tenant_backups`) — nhiều khả năng chưa chạy trên bản deploy.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `SPRING_FLYWAY_ENABLED=false` trong cụm nên thêm runner Flyway riêng của org-service, bật bằng `SFLOW_ORG_MASTER_MIGRATION_ENABLED=true`; `tenant_backups` thuộc owner `sflow_auth_app` nên migration chạy bằng credential owner đó (`SFLOW_ORG_MASTER_MIGRATION_USERNAME` / `...PASSWORD` lấy từ `SFLOW_AUTH_DB_PASSWORD`), đồng thời cấp quyền ghi `flyway_schema_history_org`. Ảnh `befix3` fail đúng vì `must be owner of table tenant_backups`; ảnh `befix4` rollout xong. Truy vấn DB: `org:19:true`, hai cột `created_by_admin_id`, `schema_version` đã có. Chưa gọi lại `GET/POST …/backups` trên bản deploy.
- **Kiểm lại 28/11/2026:** **hết** — `POST /api/admin/tenants/7/backups` `200` (`status: SUCCESS`, `fileSizeBytes` 142.599, `schemaVersion` 17, `createdBy`); danh sách đúng kiểu, có `startedAt`; tải tệp `200` (ZIP); xem trước phục hồi từ bản này `200 {supported: true, requiresConfirmation: true}`.

### BE-07 — Danh sách bản sao lưu trả kèm nội dung tệp · High

- **Thực tế:** mỗi dòng của `GET /api/admin/tenants/{id}/backups` có `file_content` (base64 của toàn bộ bản sao lưu) và `checksum_sha256`. Dữ liệu doanh nghiệp đi kèm cả khi chỉ cần xem danh sách. Phản hồi phình theo kích thước bản sao lưu.
- **Đề xuất:** bỏ `file_content` khỏi truy vấn danh sách. Nội dung chỉ tải qua điểm cuối tải xuống (`backupFile()`, `:864`).
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — danh sách bản sao lưu không còn nội dung tệp.


### BE-08 — Phản hồi của khu doanh nghiệp lệch kiểu · High · Hợp đồng

- **Bằng chứng:** đối chiếu tên trường phản hồi của backend `c712d1d` với kiểu frontend. Số điểm cuối lệch so với tổng số điểm cuối của từng phân hệ:

  | Phân hệ | Điểm cuối lệch / tổng |
  |---|---|
  | Đơn từ | 27 / 27 |
  | Mẫu đơn | 17 / 17 |
  | Quy trình | 15 / 17 |
  | Tổ chức | 22 / 30 |
  | Báo cáo | 5 / 6 |

  Lỗi thường gặp: trả hàng SQL `snake_case` (`ticket_code`, `submitter_id`), thiếu đối tượng lồng (`form`, `creator`, `department`, `position`, `roles`), khác mô hình dữ liệu.
- **Đề xuất:**
  - Đổi phản hồi theo kiểu ở `sflow-frontend/src/features/<phân hệ>/types/`.
  - Ưu tiên chi tiết đơn `GET /api/t/tickets/{id}` (EP-08-14, kiểu `TicketDetail` ở `ticket/types/ticket.ts:374`) và các danh sách đơn.
  - Khu này chỉ kiểm thật được sau khi sửa BE-01.
- **Kiểm lại 06/11/2026:** khớp kiểu frontend ở `/me`, cây đơn vị, cấp tổ chức, danh sách đơn vị (trừ `meta`). Thông báo, các danh sách đơn, danh sách quy trình, hàng đợi đã đúng khuôn ngoài (mảng + `meta`) nhưng **chưa so được tên trường** vì danh sách rỗng. Phần còn lệch ghi cụ thể theo màn ở BE-39 → BE-47; các màn mẫu đơn, chi tiết đơn, chi tiết quy trình chưa so được vì không tạo được dữ liệu (BE-37, BE-38).
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — so 54 điểm cuối đọc của khu doanh nghiệp `ptit` với kiểu frontend: các danh sách, `/me`, hồ sơ, vai trò, chức danh, nhân viên, quyền, báo cáo đã khớp. Còn lệch ở BE-45, BE-52, BE-57. Chi tiết mẫu đơn, quy trình, đơn **chưa so được** vì không tạo được quy trình (BE-50).
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `GET /api/t/forms` và `GET /api/t/forms/2` trên `ptit` trả đúng `FormRow`/`FormDetail`: khối lồng `category {id, categoryName, icon}`, `workflow {id, workflowName, stepCount, status}`, `createdBy {id, name}`, cùng `version`, `publishedVersion`, `publishedId`, `hasDraft`, `fieldCount`, `versionCount`, `ticketCount`, `runningTicketCount`, `latestVersionId`, `ticketCountOfCode`; mỗi trường có `placeholder`, `helpText`, `defaultValue`, `validation` đã giải JSON. Phân trang 0-based khớp `toPageParams` của frontend. Danh sách nhiều `categoryId` và `0` = chưa phân loại đã có trong mã nguồn; chưa tạo thêm mẫu đơn thứ hai để kiểm tổ hợp nhiều lĩnh vực.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **mở lại** — danh sách, chi tiết mẫu đơn, danh mục mẫu đơn, chi tiết đơn đã đúng kiểu. Còn lệch ở năm điểm cuối, nay ghi thành mục riêng: hàng đợi việc chung trả 500 (BE-67); lịch sử phiên bản mẫu đơn, kiểm quy trình của mẫu đơn, kiểm điều kiện xuất bản, dòng thời gian của đơn (BE-68). Phụ: `category.icon` trả `null` ở danh sách mẫu đơn và danh mục mẫu đơn khi lĩnh vực chưa chọn biểu tượng — giao diện chịu được, nhưng kiểu frontend ghi chuỗi bắt buộc; nên trả biểu tượng mặc định.

### BE-09 — Mã đối tượng sai dạng gây lỗi 500 · Medium

- **Tái hiện:** `GET /api/admin/tenants/NaN`.
- **Thực tế:** 500 `MSG-59`, mã tham chiếu `A74A9C33`, vì `Long.parseLong(id)` ném lỗi không được bắt.
- **Đề xuất:** trả 400 `MSG-58` hoặc 404 `MSG-32`, áp cho mọi `@PathVariable` dạng số. Frontend đã thôi gửi request khi mã sai dạng, nhưng backend vẫn cần tự chặn.
- **Kiểm lại 05/11/2026:** vẫn còn. Thêm trường hợp tham số ngày sai dạng: `GET /api/reports/admin/dashboard?period=MONTH&from=2026-11&to=2026-11` (tháng thay vì ngày) trả 500 thay vì 400 `MSG-58`.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `tenants/abc`, `invoices/abc`, `?page=-1&size=abc`, ngày `2026-13-45`, tháng `2026-99` đều trả `400 MSG-58` câu tiếng Việt; id không tồn tại trả `404 MSG-32`.


### BE-10 — Nhật ký nền tảng thiếu thao tác · Medium

- **Tái hiện:** tạm khoá rồi mở khoá doanh nghiệp `qa-test-2254`; tạo gói `QA_TEST_PKG_2300` rồi ngừng bán.
- **Thực tế:** `GET /api/admin/audit-logs` chỉ có `TENANT_CREATE` và `LOGOUT`.
- **Đề xuất:** gọi `platformAudit(...)` ở `setTenantStatus()` (`:461`, `TENANT_SUSPEND` / `TENANT_RESUME` / `TENANT_TERMINATE`), `createServicePackage()`, `updateServicePackage()` (`:1959`) và chỗ ngừng bán gói.
- **Kiểm lại 05/11/2026:** vẫn còn. Nhật ký ngày 05/11 chỉ có `TENANT_CREATE`, `LOGOUT`, `SYSTEM_ADMIN_CREATE`, `SYSTEM_ADMIN_STATUS`, `SYSTEM_ADMIN_RESET_PASSWORD`. Ngoài các thao tác trên còn thiếu: đăng nhập và đăng nhập sai (`LOGIN`, `LOGIN_FAILED`), chấm dứt doanh nghiệp, sửa gói.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — nay có `LOGIN`, `TENANT_CREATE`, `TENANT_SUSPEND`, `TENANT_TERMINATE`, `SERVICE_PACKAGE_CREATE`, `SERVICE_PACKAGE_UPDATE`, `SYSTEM_ADMIN_CREATE`, `SYSTEM_ADMIN_RESET_PASSWORD`. Còn thiếu: ngừng / mở bán gói, tạo kỳ hợp đồng, lập / huỷ / đánh dấu đã thu hoá đơn, tạo sao lưu, khoá tài khoản quản trị. Mọi dòng có `tenant`, `targetType`, `targetId` là `null`, kể cả dòng thao tác trên một doanh nghiệp — trang nhật ký không mở được đối tượng bị tác động.
- **Rà soát mã nguồn 17/11/2026:** mã nguồn hiện đã ghi nhật ký cho tạo/cập nhật gói, trạng thái doanh nghiệp, tạo kỳ, tạo/cập nhật hoá đơn, bản sao lưu/phục hồi và khoá/mở khoá admin; hàm nhật ký cũng làm giàu `targetId`, `targetType`, `tenantId`. BE-10 vẫn mở cho tới khi kiểm lại các loại sự kiện, bộ lọc và liên kết đối tượng qua API/UI sau khi triển khai.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **còn một phần** — 100 dòng nhật ký nền tảng mới nhất có thêm `LOGIN_FAILED`, `TENANT_UPDATE`, `TENANT_DATA_DELETE`, `ADMIN_CREATE`; chỉ 2/100 dòng có `tenant`, **0/100** dòng có `targetType` (đa số là `LOGIN`, nhưng cả `TENANT_TERMINATE`, `SERVICE_PACKAGE_UPDATE` cũng chưa có đối tượng). Lọc `tenantId=8` trả 200 nhưng rỗng dù doanh nghiệp 8 có dòng khởi tạo, chấm dứt.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn một phần** — 100 dòng mới nhất có thêm `PACKAGE_CREATE`, `PACKAGE_UPDATE`, `INVOICE_CREATE`, `INVOICE_CANCEL`, `PAYMENT_RECONCILE`, `TENANT_RESUME`, `ADMIN_LOCK`, `SECURITY_ALERT`; nhưng **0/100** dòng có `targetType` / `targetId` ở cấp đầu — đối tượng nằm trong chuỗi `detail` (ví dụ `{"targetId":"3","targetType":"INVOICE"}`), giao diện không đọc được để dẫn sang đối tượng; 7/100 dòng có `tenant`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn một phần** — 0/50 dòng nhật ký nền tảng mới nhất có `targetType` ở cấp đầu, 6/50 có `tenant`; lọc `tenantId=8` đã ra đúng các dòng của doanh nghiệp 8. Mã đọc nhật ký không đổi.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** 0/50 dòng nhật ký nền tảng có `targetType` ở cấp đầu.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — 100 dòng nhật ký nền tảng gần nhất: mọi thao tác trên doanh nghiệp, gói, hoá đơn, quản trị (`TENANT_*`, `PACKAGE_*`, `INVOICE_*`, `ADMIN_*`) đều có `targetType`, `targetId`; chỉ đăng nhập, đăng xuất, cảnh báo bảo mật không có đối tượng — đúng.

### BE-11 — Lỗi "đã tồn tại" thiếu ô và tham số · Low · Hợp đồng

- **Thực tế:** tạo doanh nghiệp trùng mã trả 409 `MSG-61` "Mã doanh nghiệp đã tồn tại". Tạo gói trùng mã trả 409 `MSG-61` "Mã gói đã tồn tại". Cả hai không có `fields`, không có tham số. Câu `MSG-61` có chỗ điền `{giaTri}` nên khi frontend tự điền mẫu câu thì thành "Giá trị {{giaTri}} đã tồn tại".
- **Đề xuất:**
  - Mã doanh nghiệp trùng dùng `MSG-63`, đúng tài liệu API.
  - Kèm `fields: [{ "key": "tenantCode", "message": "…" }]` (gói: `packageCode`).
- **Ghi chú:** frontend nay đã nhận cả `MSG-61` lẫn `MSG-63` và hiện câu của máy chủ, nên mục này không còn chặn người dùng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — gói trùng mã trả đúng `409 MSG-63` kèm ô `packageCode`. Tài khoản quản trị trùng tên trả `400 MSG-61` không kèm ô lỗi (kỳ vọng 409 có `fields`). Đơn vị, doanh nghiệp trùng mã không bị chặn — BE-54.
- **Rà soát mã nguồn 17/11/2026:** tạo tài khoản quản trị trùng tên/thư hiện trả `409 MSG-61` và đưa lỗi vào đúng ô `username` / `email`; mã doanh nghiệp và đơn vị trùng cũng được chặn ở mã nguồn. Cần xác minh phản hồi trên DB sau khi triển khai.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn một phần** — phía nền tảng đã đúng (gói trùng `409 MSG-63` kèm ô `packageCode`; quản trị trùng `409 MSG-61` kèm ô `username`; đơn vị trùng `409` kèm ô `deptCode`, kể cả khác hoa thường). Phía doanh nghiệp: nhân viên trùng `400 MSG-61` không ô; lĩnh vực trùng `409 MSG-61` không ô; mẫu đơn trùng `400 MSG-86` không ô; vai trò / chức danh / quy trình trùng trả 500 — BE-85.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** phía doanh nghiệp, nhân viên trùng tên đăng nhập vẫn `400 MSG-61` không kèm ô (vai trò, chức danh, quy trình trùng nay `409` kèm ô — BE-85). **Bỏ qua**: giao diện hiện câu của máy chủ, không chặn người dùng.

### BE-12 — Tìm doanh nghiệp phân biệt dấu · Low

- **Thực tế:** `q=Phòng` không ra doanh nghiệp "Phong"; `q=phong` thì ra.
- **Đề xuất:** so sánh bằng `lower(unaccent(…))`.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `q=kiem thu` và `q=kiểm thử` cùng ra `qa-test-1236`; `q=ptit corp` ra `PTIT CORP`.


### BE-13 — Dữ liệu mẫu có hoá đơn thanh toán trước ngày lập · Low

- **Thực tế:** hoá đơn `SEED-HITEX-2026-01` lập ngày 31/10/2026 nhưng mốc thanh toán là 15/08/2026. Báo cáo doanh thu vì thế tính khoản này vào tháng 8.
- **Đề xuất:** sửa dữ liệu mẫu.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — dữ liệu mẫu đã dựng lại, không còn hoá đơn mẫu; migration `V15__fix_seeded_invoice_paid_before_issue.sql` sửa dữ liệu cũ.


### BE-14 — Lý do khởi tạo lỗi có dấu chấm cuối · Low · Hợp đồng

- **Thực tế:** `error` = `"CREATE_ADMIN: Backend chưa tạo tài khoản quản trị tenant đầu tiên."`. Câu báo của frontend đã thêm dấu chấm sau chỗ điền, nên hiện thành "…đầu tiên..".
- **Ghi chú:** frontend nay tự bỏ dấu chấm cuối. Backend nên trả lý do không có dấu chấm cuối.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **chưa kiểm lại** — đợt này không có lần khởi tạo nào lỗi.


### BE-15 — Bể kết nối dùng chung · Info

- **Thực tế:** màn *Kiểm chứng cô lập* hiện một dòng `shared-schema-pool` cho mọi doanh nghiệp. Như vậy cụm vẫn chạy schema dùng chung, chưa phải mỗi doanh nghiệp một CSDL.
- **Ghi chú:** đây là việc đã giao trước đó (đổi `CREATE SCHEMA` / `search_path` sang `CREATE DATABASE` + `REVOKE CONNECT … FROM PUBLIC`).
- **Kiểm lại 05/11/2026:** vẫn còn. *Thử kết nối* doanh nghiệp `qa-test-1502` trả `database = sflow`, `schema = tenant_qa-test-1502` — vẫn một CSDL chung, mỗi doanh nghiệp một schema.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — mỗi doanh nghiệp một cụm PostgreSQL riêng (`ptit-rw.tenant-ptit.svc.cluster.local`, CSDL `tenant`, tài khoản `tenant_ptit_app`). Trang kiểm chứng cô lập chưa theo mô hình mới — BE-53.


### BE-16 — Bản frontend trên deploy đã cũ · Info

- **Thực tế:** `/admin/contact-requests` trả trang "không tìm thấy". Bản deploy dựng ngày 03/11, chưa có trang giới thiệu, yêu cầu tư vấn và các bản sửa ở mục 4.
- **Đề xuất:** dựng lại ảnh `sflow-frontend` từ nhánh frontend mới nhất. Tệp `nginx.conf` của frontend đã được sửa (xem mục 4), cần dựng lại ảnh mới có hiệu lực.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **không kiểm** — đợt này chạy frontend ở máy; bản deploy dựng ngày 11/11/2026 (`index-Da3XIZDW.js`).


### BE-17 — Danh sách doanh nghiệp bỏ qua bộ lọc và sắp xếp · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Danh sách doanh nghiệp (các tab *Cần xử lý*, *Đang hoạt động*, *Tạm khoá*…, ô lọc gói, hết hạn), báo cáo tăng trưởng (bấm một tháng mở danh sách lọc theo tháng tạo).
- **Mức độ:** High
- **Endpoint:** `GET /api/admin/tenants` (EP-03-08)
- **Request:** `?status=SUSPENDED` · `?status=PROVISION_FAILED&status=EXPIRED` · `?packageId=5` · `?expireBefore=2027-12-31` · `?createdFrom=2026-11&createdTo=2026-11` · `?sort=tenantCode,asc`
- **Response thực tế:** 200, mọi trường hợp đều trả đủ 9 doanh nghiệp theo cùng thứ tự (mới tạo trước). Riêng `q` có tác dụng. Mọi dòng `userCount = null`.
- **Kỳ vọng:**
  - Lọc theo `status` (lặp được), `packageId` (lặp được), `expireBefore`, `createdFrom` / `createdTo`.
  - Sắp theo `sort`. Không truyền `sort` thì doanh nghiệp cần can thiệp lên trước: khởi tạo lỗi → hết hạn → vượt hạn mức → sắp hết hạn → mới tạo.
  - `userCount` là số người dùng hiện tại.
- **Các bước tái hiện:**
  1. Đăng nhập quản trị nền tảng, mở *Danh sách doanh nghiệp*.
  2. Bấm tab *Tạm khoá*: bảng vẫn hiện cả doanh nghiệp đang hoạt động. Số trên sáu tab đều bằng nhau.
- **Nguyên nhân:** `OrganizationService.tenants()` (`services/org-service/.../OrganizationService.java`) chỉ đọc `q`; câu SQL cố định `order by t.created_at desc`.
- **Ảnh hưởng tới FE:** tab theo nhóm trạng thái, bộ lọc gói / hết hạn và đường dẫn từ báo cáo tăng trưởng không thu hẹp được danh sách. Cột *Người dùng* luôn hiện "—". Tệp *Xuất Excel* (dựng ở trình duyệt từ chính điểm cuối này) cũng chứa đủ mọi doanh nghiệp.
- **Ghi chú:** frontend gửi đúng tham số theo tài liệu API, không lọc tạm ở trình duyệt. Backend sửa xong thì các tab tự đúng. Đề xuất thêm `meta.summary.statusCounts` để trang khỏi gọi 6 lần lấy số trên tab (không bắt buộc).
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — `sort=tenantName,asc|desc`, `packageId`, `status=ACTIVE`, `status=SUSPENDED` đã đúng. Còn:
  - `status=TERMINATED` và `status` lặp (`ACTIVE&…&TERMINATED`) trả `400 "Bộ lọc doanh nghiệp không hợp lệ"`. Nguyên nhân: danh sách cho phép ở `OrganizationService.java:915` có `DELETED` mà thiếu `TERMINATED` — CSDL lưu `DELETED`, API trả `TERMINATED`, bộ lọc không đổi ngược lại. Hậu quả trên giao diện: tab *Đã chấm dứt* báo "Không tải được dữ liệu"; trang *Sao lưu* không tải được danh sách doanh nghiệp để chọn (gọi `status=ACTIVE&status=SUSPENDED&status=EXPIRED&status=TERMINATED`).
  - `userCount` vẫn `0` cho `ptit` (có 4 người dùng); `schemaVersion` ở danh sách vẫn `null` (chi tiết trả `"12"`).
  - Cùng gốc: bảng điều khiển nền tảng `byStatus.TERMINATED = 0` dù có doanh nghiệp vừa chấm dứt; `GET /api/admin/schema/versions` trả `tenantStatus: "DELETED"`.
- **Rà soát mã nguồn 17/11/2026:** lọc và tổng hợp trạng thái đã quy đổi `DELETED` sang `TERMINATED`; danh sách trả `schemaVersion` và đếm người dùng theo doanh nghiệp. Khi không truy cập được DB doanh nghiệp, lỗi được ghi nhật ký và số lượng không còn giả thành `0`; cần kiểm các giá trị trên môi trường có doanh nghiệp DB.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **còn một phần** — lọc `status` lặp (cả `TERMINATED`), lọc `packageId`, `sort=tenantName,desc` đều đúng. `userCount` vẫn **`null`** ở cả danh sách lẫn chi tiết của `ptit` (giám sát mức dùng cùng lúc đếm được 3 người) — CSDL của `ptit` truy cập được, nên không phải trường hợp "không vào được DB doanh nghiệp".
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn một phần** — lọc trạng thái (nhiều giá trị), lọc gói, sắp xếp tên, tìm không dấu đều đúng. `userCount` của `ptit` là `3`; cùng lúc bảng điều khiển doanh nghiệp ghi `users.used: 6`, mức dùng nền tảng ghi `maxUsers.used: 11`, danh sách nhân viên đang hoạt động chỉ có 1 người — ba con số đếm theo ba cách khác nhau. Kỳ vọng: một định nghĩa duy nhất (nhân viên chưa xoá, chưa ẩn danh) dùng ở cả ba chỗ.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn một phần** — `ptit`: danh sách doanh nghiệp ghi `userCount: 8`, chi tiết (`info.userCount`) `null`, giám sát mức dùng `maxUsers.used: 16` (đếm cả nhân viên đã ẩn danh).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** `ptit`: danh sách doanh nghiệp `userCount: 1`, chi tiết `dataSummary.userCount: 22`, mức dùng `maxUsers.used: 22`, danh sách nhân viên `totalElements: 6`. Mức dùng đếm cả 16 tài khoản đã ẩn danh — hạn mức người dùng bị tính phồng.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn** — danh sách không lọc trả `userCount: 0` cho mọi doanh nghiệp; tìm `q=ptit` trả `27`; chi tiết `info.userCount: null`; mức dùng ghi `27`. `ptit` thực có 6 nhân viên chưa ẩn danh (`GET /api/t/users` `totalElements: 6`) — con số 27 tính cả người đã ẩn danh.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `tenantUserCount()` dùng `scalar(...)` để lỗi định tuyến trả `null` thay vì bị `count()` đổi thành `0`, chi tiết doanh nghiệp gọi chung hàm này; `Q_24`, `Q_78`, `Q_86` đều loại `ANONYMIZED` lẫn `INACTIVE`.
- **Kiểm lại 28/11/2026:** **còn một phần** — lọc trạng thái (một và nhiều giá trị), lọc gói, sắp xếp, ô tìm đều đúng; chi tiết `ptit` ghi `userCount` 8 (đúng). **Danh sách** ghi cùng một số cho mọi dòng, theo doanh nghiệp đầu tiên đọc được của trang: sắp `tenantCode,asc` → `flc` `null` (CSDL không còn), mọi dòng sau `8` (của `ptit`); sắp `tenantCode,desc` lọc `ACTIVE` → `zte` 1, `ptit` 1. **Nguyên nhân có lẽ:** `tenants()` gọi `tenantUserCount()` cho từng dòng trong cùng một giao dịch (`OrganizationService.java:786`); đổi `TenantContext` giữa chừng không đổi kết nối đã gắn vào giao dịch, nên mọi lần đếm sau chạy trên CSDL của lần đầu. **Đề xuất:** đếm từng doanh nghiệp ngoài giao dịch đang mở (`Propagation.NOT_SUPPORTED` hoặc lấy kết nối riêng theo mã doanh nghiệp), thêm ca kiểm hai doanh nghiệp có số người khác nhau.
- **Kiểm lại 29/11/2026 (`8a0c771`):** **hết** — mỗi dòng của danh sách có số riêng: `ptit` 6, `zte` 1, `qa-test-1816` 1, `qa-test-2103` 0, `qa-test-2316` 0, `flc` và `qa-test-1236` `null` (CSDL không còn); giống nhau ở `sort=tenantCode,asc`, `tenantCode,desc`, `createdAt,desc` và khớp `info.userCount` ở chi tiết. Số 6 của `ptit` gồm 4 người đang hoạt động và 2 tài khoản bị khoá (`e2e_admin_20261118`, `e2e_staff_20261118`) — người bị khoá vẫn chiếm chỗ trong hạn mức, 31 người đã ẩn danh không tính.
- **Cập nhật 29/11/2026 (đã sửa, đã deploy):** `tenantUserCount()` chạy trong `TransactionTemplate` `PROPAGATION_NOT_SUPPORTED` và chủ động unbind/rebind `EntityManagerHolder` của OSIV (Spring 7 không treo holder này khi `JpaTransactionManager.doSuspend()`) — ngăn giao dịch ngoài giữ kết nối của doanh nghiệp đầu tiên. Ca hồi quy trên PostgreSQL (`sflow-jpa-probe-pg`) đạt. Trên bản deploy `org-service:2026.11.29.befix1`, `GET /api/admin/tenants?page=0&size=30` trả số người khác nhau theo từng dòng: `ptit` 6, `zte` 1, `qa-test-1816` 1, `flc` `null`.

### BE-18 — Danh sách hoá đơn, giám sát bỏ qua bộ lọc; nhật ký lọc theo doanh nghiệp lỗi 500 · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Hoá đơn; Giám sát tài nguyên; Nhật ký nền tảng.
- **Mức độ:** High
- **Endpoint:** `GET /api/admin/invoices` (EP-03-24) · `GET /api/admin/usages` (EP-03-32) · `GET /api/admin/audit-logs` (EP-03-42)
- **Request:**
  - Hoá đơn: `?status=PENDING&status=FAILED`, `?tenantId=7`, `?q=HD`, `?overdueOnly=true`, `?from=2026-11-01&to=2026-11-30`
  - Giám sát: `?month=2026-11&q=phong`
  - Nhật ký: `?from=2026-10-01&to=2026-11-05&tenantId=7`
- **Response thực tế:**
  - Hoá đơn: 200, mọi trường hợp đều trả cả 3 hoá đơn đã thanh toán (lọc *chờ thanh toán* vẫn ra hoá đơn đã thanh toán).
  - Giám sát: 200, trả đủ 9 doanh nghiệp.
  - Nhật ký: **500** `MSG-59`.
- **Kỳ vọng:** mỗi bộ lọc trong tài liệu API thu hẹp kết quả; lọc nhật ký theo doanh nghiệp trả 200.
- **Các bước tái hiện:**
  1. Mở *Hoá đơn*, chọn trạng thái *Chờ thanh toán*: bảng vẫn hiện hoá đơn *Đã thanh toán*.
  2. Mở *Nhật ký nền tảng*, chọn một doanh nghiệp: bảng báo "Không tải được dữ liệu".
- **Ảnh hưởng tới FE:** bộ lọc trên ba màn không có tác dụng; lọc nhật ký theo doanh nghiệp làm hỏng bảng. 4 thẻ tổng hợp trên trang hoá đơn hiện "—" vì `meta.summary` rỗng.
- **Ghi chú:** riêng bộ lọc *Đang bán / Ngừng bán* của trang gói dịch vụ chạy đúng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — hoá đơn lọc đúng theo `status`, `tenantId`, có `meta.summary`; giám sát lọc đúng theo `q`. Nhật ký lọc theo doanh nghiệp `?tenantId=8` vẫn trả `500 MSG-50` (mã tham chiếu `0dd188c1-2d22-4d01-97e8-95963b91b35c`).
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **còn một phần** — hoá đơn lọc `status`, `tenantId` đúng; nhật ký lọc doanh nghiệp không còn 500. Giám sát mức dùng `GET /api/admin/usages?month=2026-11&packageId=5` vẫn trả `ptit` (gói 4) — bỏ qua `packageId`.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn, nặng hơn** — `GET /api/admin/usages?month=2026-11&packageId=5` và `…&status=TERMINATED` trả `500 MSG-50` (trước đây bỏ qua lọc, nay lỗi hẳn). Lọc hoá đơn theo trạng thái, lọc nhật ký theo doanh nghiệp đúng.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn một phần** — lọc mức dùng theo trạng thái, theo gói hết 500, nhưng `?packageId=4` vẫn trả `ptit` đang ở gói 5 (bộ lọc gói bị bỏ qua).
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn** — `GET /api/admin/usages?month=2026-11&packageId=4` vẫn trả `ptit` (gói 5), `zte` (gói 6); `status=TERMINATED` trả hai doanh nghiệp đang hoạt động.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `usages()` đọc và áp `packageId` / `status` như `tenants()` (`TERMINATED` → `DELETED` theo cách lưu trong master); chạy lại hai câu trên phải trả đúng tập doanh nghiệp.
- **Kiểm lại 28/11/2026:** **hết** — `usages?packageId=5` chỉ `ptit`, `packageId=4` rỗng, `status=ACTIVE` đủ hai doanh nghiệp đang chạy; hoá đơn lọc `CANCELLED` đúng; nhật ký lọc theo doanh nghiệp `200`.

### BE-19 — Đổi mật khẩu sai mật khẩu hiện tại trả 401, người dùng bị đăng xuất · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Đổi mật khẩu.
- **Mức độ:** High
- **Endpoint:** `POST /api/admin/auth/change-password` (EP-04-06)
- **Request:** `{ "currentPassword": "<sai>", "newPassword": "<mật khẩu hợp lệ>", "confirmPassword": "<như trên>" }`
- **Response thực tế:** `401 {"error":{"code":"MSG-10","message":"Mật khẩu hiện tại không đúng"}}`
- **Kỳ vọng:** `400 MSG-27` (tài liệu API EP-04-06), không tiết lộ mật khẩu đúng.
- **Các bước tái hiện:**
  1. Đăng nhập, mở *Đổi mật khẩu*.
  2. Nhập sai mật khẩu hiện tại, bấm *Đổi mật khẩu*.
  3. Trang chuyển về đăng nhập, báo "Phiên làm việc đã hết hạn".
- **Ảnh hưởng tới FE:** theo tài liệu API, mọi 401 ngoài điểm cuối đăng nhập nghĩa là mã đăng nhập hết hiệu lực, nên frontend xoá phiên. Người dùng gõ nhầm mật khẩu cũ là mất phiên, không thấy câu "mật khẩu hiện tại không đúng".
- **Ghi chú:** frontend không tự chữa được mà không phá quy tắc 401 chung. Cần kiểm luôn điểm cuối đổi mật khẩu phía doanh nghiệp (EP-04-14) khi BE-01 được sửa.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — mật khẩu hiện tại sai trả `400 MSG-27` "Mật khẩu hiện tại không đúng", phiên vẫn còn.


### BE-20 — Tạo kỳ hợp đồng luôn trả 500 · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Hợp đồng, gia hạn và đổi gói.
- **Mức độ:** High
- **Endpoint:** `POST /api/admin/tenants/{id}/subscriptions` (EP-03-21)
- **Request:**
  - `{ "kind": "RENEW", "cycles": 1, "price": 1300000, "note": "QA_TEST_" }`
  - `{ "kind": "CHANGE_PACKAGE", "packageId": 4, "cycles": 1, "price": 1500000 }`
- **Response thực tế:** cả hai trả `500 MSG-59`, danh sách kỳ vẫn rỗng.
- **Kỳ vọng:** 201 cùng kỳ mới theo kiểu `Subscription` (BE-05).
- **Các bước tái hiện:**
  1. Gọi lời gọi trên cho doanh nghiệp `qa-test-1502` (id 9).
  2. Gọi `GET /api/admin/tenants/9/subscriptions`: vẫn rỗng.
- **Nguyên nhân:** `OrganizationService.createSubscription()` (`:548`):
  - luôn đọc `packageId`, mà gia hạn không gửi trường này nên `Long.parseLong("null")` lỗi;
  - đọc thời hạn bằng `pkg.get("duration_months")`, trong khi `packageById()` trả khoá `durationMonths`, nên ra `null`;
  - bỏ qua `kind`, `cycles`, `price` (lấy giá bảng giá, không theo giá chốt người dùng nhập).
- **Ảnh hưởng tới FE:** không gia hạn, không đổi gói được. Không có kỳ hợp đồng thì không lập được hoá đơn, nên các thao tác *Lập hoá đơn*, *Huỷ*, *Đánh dấu đã thu* chưa kiểm được trên dữ liệu QA.
- **Ghi chú:** trang Hợp đồng còn bị chặn bởi BE-04 (tải chi tiết doanh nghiệp lỗi khuôn), nên lời gọi trên được gửi thẳng, đúng thân frontend dựng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — tạo kỳ `RENEW` và `CHANGE_PACKAGE` trả 201; lập hoá đơn, huỷ, đánh dấu đã thu đều chạy, đánh dấu đã thu trả `newExpireDate`. Ngày của kỳ tương lai hiện sai chỗ — BE-51.


### BE-21 — Xoá dữ liệu trước hạn 90 ngày trả 500 · Medium

- **Phân hệ / Màn hình:** Quản trị nền tảng > Danh sách doanh nghiệp (menu ⋯ *Xoá dữ liệu*) và Chi tiết doanh nghiệp.
- **Mức độ:** Medium
- **Endpoint:** `DELETE /api/admin/tenants/{id}/data` (EP-03-17)
- **Request:** `{ "reason": "QA_TEST_ thử xoá trước 90 ngày", "confirmCode": "qa-test-1502" }` cho doanh nghiệp vừa chấm dứt.
- **Response thực tế:** `500 MSG-59`, mã tham chiếu `EDA08772`.
- **Kỳ vọng:** `422 MSG-65` kèm ngày sớm nhất được xoá. Dữ liệu không bị đụng tới.
- **Các bước tái hiện:**
  1. Chấm dứt doanh nghiệp QA từ menu ⋯ của dòng.
  2. Gọi lời gọi trên.
- **Ảnh hưởng tới FE:** giao diện tự khoá nút khi chưa đủ 90 ngày nên người dùng thường không gặp. Gọi thẳng thì lỗi 500 thay vì câu báo rõ.
- **Ghi chú:** **Cần xác nhận** backend có kiểm 90 ngày không — sau lỗi 500, trạng thái CSDL của doanh nghiệp chưa được kiểm.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — xoá dữ liệu doanh nghiệp vừa chấm dứt trả `422 MSG-65` kèm `action`.


### BE-22 — Quy tắc mật khẩu của backend chặt hơn tài liệu · Medium

- **Phân hệ / Màn hình:** Quản trị nền tảng > Tài khoản quản trị nền tảng > *Tạo tài khoản*.
- **Mức độ:** Medium
- **Endpoint:** `POST /api/admin/system-admins` (EP-03-45)
- **Request:** mật khẩu ban đầu 12 ký tự gồm chữ và số do nút *Sinh ngẫu nhiên* tạo.
- **Response thực tế:** `400 {"code":"MSG-25","message":"Mật khẩu phải dài ít nhất 12 ký tự và có chữ hoa, chữ thường, số, ký tự đặc biệt"}`
- **Kỳ vọng:** theo BR-15: từ **8** ký tự, có ít nhất một chữ cái và một chữ số. Mật khẩu sinh ngẫu nhiên phải được nhận.
- **Các bước tái hiện:**
  1. Mở *Tạo tài khoản*, điền tên, họ tên, thư, bấm *Sinh ngẫu nhiên*.
  2. Bấm *Tạo tài khoản*: bị từ chối.
- **Ảnh hưởng tới FE:** nút *Sinh ngẫu nhiên* và gợi ý dưới ô ("Từ 8 ký tự, có cả chữ và số") theo tài liệu, nên người dùng làm theo vẫn bị từ chối.
- **Ghi chú:** muốn giữ quy tắc chặt thì phải sửa tài liệu yêu cầu (BR-15) trước, frontend đổi theo. Cần kiểm cùng quy tắc ở đặt lại mật khẩu, đổi mật khẩu, tạo nhân viên.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — quy tắc nay là "ít nhất 8 ký tự, gồm chữ cái và chữ số"; `abc12345` được nhận, `ab1` bị chặn `MSG-25`.


### BE-23 — Tệp bản sao lưu là `.json`, không dùng để phục hồi được · Medium

- **Phân hệ / Màn hình:** Quản trị nền tảng > Sao lưu và phục hồi.
- **Mức độ:** Medium
- **Endpoint:** `GET /api/admin/backups/{id}/file` (EP-03-39) · `POST /api/admin/tenants/{id}/restore/inspect` (EP-03-40)
- **Request:** tải tệp bản sao vừa tạo cho `qa-test-1502`, rồi chọn chính tệp đó ở ô *Tệp bản sao* của khối Phục hồi.
- **Response thực tế:** tệp tải về tên `tenant-backup.json`. Ô phục hồi báo "Tệp bản sao không đúng định dạng. Chỉ chấp nhận tệp .sql hoặc .zip do Hệ thống xuất ra"; nút *Phục hồi* khoá.
- **Kỳ vọng:** tài liệu API: bản sao là `.sql.gz` của `pg_dump`. Tệp hệ thống xuất ra phải phục hồi được.
- **Các bước tái hiện:**
  1. Chọn doanh nghiệp QA, bấm *Sao lưu ngay*.
  2. Bấm *Tải lại* ở dòng vừa tạo.
  3. Chọn tệp đó ở khối Phục hồi.
- **Ảnh hưởng tới FE:** không phục hồi được từ chính bản sao hệ thống xuất ra. Dòng lịch sử thiếu loại, thời điểm, kích thước (BE-06) — frontend nay hiện "—" thay vì chữ máy.
- **Ghi chú:** **Cần xác nhận** định dạng backend định nhận ở EP-03-41. Nếu giữ JSON thì hai bên thống nhất lại, frontend mới đổi ô chọn tệp.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **vẫn còn** — tệp sao lưu là `.zip` chứa `tenant-snapshot.json`. Phục hồi `qa-test-1236` từ chính bản vừa tạo (`source: BACKUP`, `backupId: 1`): xem trước trả `supported: true`, nhưng phục hồi trả `422 MSG-55` "Tệp phục hồi không tồn tại hoặc đã hết hạn".
- **Rà soát mã nguồn 17/11/2026:** điểm cuối phục hồi từ `BACKUP` đã đọc đúng `backupId` theo doanh nghiệp; khi áp bản chụp, giao dịch bắt đầu sau khi đã đặt `TenantContext` để không giữ nhầm kết nối Master DB. Bản chụp không có bảng hợp lệ hoặc chứa tên bảng không thuộc doanh nghiệp bị từ chối, và thao tác truncate/insert được hoàn tác nếu có lỗi. Chưa có PostgreSQL đầu cuối để xác nhận khôi phục từ bản sao thật.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **không kiểm được** — tạo sao lưu trả 503 (BE-06), chưa có tệp để xem định dạng.

### BE-24 — Báo cáo tăng trưởng sai số doanh nghiệp · Medium · Cần xác nhận

- **Phân hệ / Màn hình:** Quản trị nền tảng > Báo cáo tăng trưởng tenant.
- **Mức độ:** Medium
- **Endpoint:** `GET /api/reports/admin/growth` (EP-10-04)
- **Request:** `?from=2025-12-01&to=2026-11-05`
- **Response thực tế:** tháng 11/2026: `newCount = 5`, `terminatedCount = 0`, `activeAtEnd = 3`.
- **Kỳ vọng:**
  - `activeAtEnd` = số doanh nghiệp đang hoạt động cuối tháng. Lúc kiểm có 7 doanh nghiệp `ACTIVE`; bảng điều khiển cùng lúc cũng báo 7.
  - `terminatedCount` = 1, vì `qa-test-1502` chấm dứt trong ngày.
- **Các bước tái hiện:**
  1. Chấm dứt một doanh nghiệp.
  2. Mở báo cáo tăng trưởng: dòng tháng hiện tại vẫn 0 chấm dứt, 3 đang hoạt động.
- **Ảnh hưởng tới FE:** số trên báo cáo và trên bảng điều khiển không khớp nhau.
- **Ghi chú:** **Cần xác nhận** — giả định backend đang đếm theo kỳ hợp đồng còn hiệu lực (chỉ `hitex`, `apus`, `gem` có kỳ), không theo trạng thái doanh nghiệp. Cách đếm chuẩn ở tài liệu API EP-10-04 và tài liệu đặc tả màn báo cáo tăng trưởng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — báo cáo tăng trưởng tháng 11 đúng với dữ liệu (`newCount 2`, `terminatedCount 1`, `activeAtEnd 1`). Bảng điều khiển nền tảng cùng lúc ghi `byStatus.TERMINATED = 0` — cùng gốc `DELETED` / `TERMINATED` ở BE-17.
- **Thu gọn phạm vi 16/11/2026:** **bỏ** — màn báo cáo tăng trưởng doanh nghiệp và EP-10-04, EP-10-05 đã gỡ khỏi đặc tả; điểm cuối phía backend xoá theo BE-63. Chỗ `byStatus.TERMINATED` của bảng điều khiển vẫn theo dõi ở BE-17.


### BE-25 — Thêm 5 điểm cuối phía nền tảng lệch kiểu frontend · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Quản trị nền tảng > Khởi tạo doanh nghiệp, Chi tiết doanh nghiệp (tab Mức dùng), Hợp đồng, Thông báo.
- **Mức độ:** Medium
- **Endpoint và lệch:**

  | Endpoint | Thực tế | Kiểu frontend cần |
  |---|---|---|
  | `POST /api/admin/tenants` (EP-03-10) | Một dòng SQL thô `{ id, code, display_name, package_id, … }` | `{ id, tenantCode, status }` (`TenantCreateResult`) |
  | `GET /api/admin/tenants/{id}/usage` (EP-03-19) | `{ users, departments, forms, tickets, tenantId, tenantCode, period }` | `{ periodMonth, updatedAt, metrics }` |
  | `GET /api/admin/tenants/{id}/package-fit` (EP-03-22) | `{ users: { used, limit, fits }, …, fits }` | `{ fits, exceeded: [ { limit, used, newLimit } ] }` |
  | `GET /api/admin/tenants/code-availability` (EP-03-09) | `{ code, available }` | thêm `reason` (`null` khi dùng được) |
  | `GET /api/admin/notifications` (EP-03-49) | `meta: null` | `meta` phân trang như mọi danh sách |

- **Request:** các lời gọi đọc thông thường, ví dụ `GET /api/admin/tenants/8/usage?month=2026-11`.
- **Kỳ vọng:** theo kiểu ở `sflow-frontend/src/features/platform/types/` (`tenant.ts`, `operations.ts`).
- **Các bước tái hiện:** gọi các điểm cuối trên bằng mã đăng nhập quản trị nền tảng.
- **Ảnh hưởng tới FE:** màn khởi tạo vẫn chạy được (frontend đọc tiến trình riêng); tab mức dùng, popup độ vừa gói không hiện được số.
- **Ghi chú:** bổ sung cho BE-04 → BE-06. Đối chiếu bằng cách so trường của phản hồi thật với kiểu frontend.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — EP-03-10, EP-03-19, EP-03-22, EP-03-49 đã khớp. `code-availability` còn thiếu `reason` khi mã dùng được (kỳ vọng `reason: null`); khi trùng hoặc sai dạng đã có `TAKEN`, `INVALID_FORMAT`.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **đạt phần gọi được** — mọi điểm cuối đọc phía nền tảng so trường đạt, trừ danh sách sao lưu (BE-06).

### BE-26 — Không gửi được thư thông tin tài khoản · Medium · Cần xác nhận

- **Phân hệ / Màn hình:** Quản trị nền tảng > Tài khoản quản trị nền tảng (*Tạo tài khoản*, *Đặt lại mật khẩu*).
- **Mức độ:** Medium
- **Endpoint:** `POST /api/admin/system-admins` (EP-03-45) · `POST /api/admin/system-admins/{id}/reset-password` (EP-03-48)
- **Request:** tạo `qa_test_1513` với thư `qa_test_1513@example.com`; đặt lại mật khẩu cho tài khoản đó.
- **Response thực tế:** 200 / 201 nhưng `mailSent = false`; giao diện hiện `MSG-52` "Thao tác đã hoàn tất nhưng không gửi được thư thông báo".
- **Kỳ vọng:** thư `MAIL-07` được gửi (hoặc xếp hàng gửi) tới địa chỉ khai báo.
- **Các bước tái hiện:** tạo một tài khoản quản trị QA bằng thư `@example.com`.
- **Ảnh hưởng tới FE:** người được tạo tài khoản không nhận được mật khẩu ban đầu.
- **Ghi chú:** **Cần xác nhận** — có thể do dịch vụ thư chưa cấu hình trên cụm, hoặc do địa chỉ `@example.com` không nhận thư. Cần thử với một hộp thư thật của nhóm.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — thư khởi tạo doanh nghiệp đã gửi (`SENT`), tạo / đặt lại mật khẩu nhân viên trả `mailSent: true`. Tạo và đặt lại mật khẩu tài khoản quản trị nền tảng vẫn `mailSent: false`; lập hoá đơn và *Gửi lại thư* trả `mailSent: false`, `mailTo: ""` dù doanh nghiệp có `adminEmail`.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **đạt phần gọi được** — tạo quản trị nền tảng, tạo nhân viên, đặt lại mật khẩu, lập hoá đơn, gửi lại thư hoá đơn đều trả `mailSent: true`; hộp thư `example.com` không xem được nên chưa xác nhận thư tới nơi.

### BE-27 — Chưa có điểm cuối trang giới thiệu và yêu cầu tư vấn · Medium

- **Phân hệ / Màn hình:** Trang giới thiệu (khách chưa đăng nhập: bảng giá, form *Đăng ký tư vấn*); Quản trị nền tảng > Yêu cầu tư vấn.
- **Mức độ:** Medium
- **Endpoint:** `GET /api/public/packages` (EP-03-57) · `POST /api/public/contact-requests` (EP-03-58) · `GET /api/admin/contact-requests` (EP-03-59) · `GET`, `PUT /api/admin/contact-requests/{id}` (EP-03-60, 61)
- **Request:** mở trang gốc khi chưa đăng nhập; gửi form tư vấn `QA_TEST_`; mở trang Yêu cầu tư vấn.
- **Response thực tế:**
  - `/api/public/*`: 404 trang HTML của nginx (Traefik không có luật cho đường này).
  - `/api/admin/contact-requests`: `500 MSG-59`.
- **Kỳ vọng:** frontend đã dựng đủ màn theo thiết kế dưới đây (kiểu ở `sflow-frontend/src/features/platform/types/contactRequest.ts`). Tài liệu API chưa có năm điểm cuối này — cần bổ sung khi backend làm.
  - **Bảng `contact_requests` ở Master DB:** `id` · `company_name` (2–255 ký tự) · `contact_name` (2–100) · `email` (≤ 100, lưu chữ thường) · `phone` (số Việt Nam, lưu chuỗi khách gõ) · `package_id` (gói đang bán, có thể `null`) · `expected_users` (1–100.000, có thể `null`) · `message` (≤ 1.000, có thể `null`) · `status` (`NEW` / `CONTACTED` / `CONVERTED` / `REJECTED`, mặc định `NEW`) · `note` (ghi chú của quản trị, ≤ 1.000) · `tenant_id` (doanh nghiệp tạo từ yêu cầu, chỉ có khi `CONVERTED`) · `created_at`, `updated_at`.
  - **`GET /api/public/packages` (EP-03-57), không cần mã đăng nhập:** mảng gói đang bán, sắp theo giá tăng dần: `id`, `packageCode`, `packageName`, `description`, `features { tickets, report, ai }`, `price`, `durationMonths` và 7 hạn mức. Không trả số liệu nội bộ (số hợp đồng, số doanh nghiệp đang dùng).
  - **`POST /api/public/contact-requests` (EP-03-58), không cần mã đăng nhập:** thân `{ companyName, contactName, email, phone, packageId, expectedUsers, message, website }`. `website` là ô bẫy, người thật để trống: có chữ thì trả thành công nhưng **không ghi**. Sai ô → `400 MSG-58` kèm `fields`. Giới hạn **3 lần / 10 phút / địa chỉ IP** → `429 MSG-17` kèm `Retry-After`. Thành công → `201`.
  - **`GET /api/admin/contact-requests` (EP-03-59):** phân trang, `q` (tìm trên công ty, người liên hệ, thư, điện thoại), `status`; mới nhất trước. Mỗi dòng: `id`, `companyName`, `contactName`, `email`, `phone`, `package { id, name }` hoặc `null`, `expectedUsers`, `message`, `status`, `note`, `tenant { id, code, name }` hoặc `null`, `createdAt`, `updatedAt`.
  - **`GET /api/admin/contact-requests/{id}` (EP-03-60):** một dòng như trên; không có → `404 MSG-32`.
  - **`PUT /api/admin/contact-requests/{id}` (EP-03-61):** thân `{ status, note, tenantId? }`. `tenantId` phải là doanh nghiệp có thật, chỉ đi cùng `CONVERTED`; đổi sang trạng thái khác thì xoá `tenant_id`. Trả dòng sau khi sửa.
  - **Định tuyến:** Traefik cho `/api/public/**` vào service chứa bảng trên, không qua bộ lọc mã đăng nhập.
- **Các bước tái hiện:**
  1. Mở `/` khi chưa đăng nhập: khối bảng giá báo "Chưa tải được bảng giá".
  2. Gửi form tư vấn: báo lỗi hệ thống.
- **Ảnh hưởng tới FE:** trang giới thiệu chỉ còn phần nội dung tĩnh; khách không gửi được yêu cầu. Giao diện đã báo lỗi rõ, không sập.
- **Ghi chú:** là việc mới giao, ghi vào đây để theo dõi.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `GET /api/public/packages` trả bảng giá; `POST /api/public/contact-requests` trả 201, yêu cầu hiện ở trang quản trị và đổi trạng thái được.


### BE-28 — Câu báo lỗi tiếng Anh, thiếu khuôn phản hồi, sai mã · Low

- **Phân hệ / Màn hình:** Chung — mọi biểu mẫu và mọi màn của khu doanh nghiệp.
- **Mức độ:** Low
- **Endpoint và thực tế:**
  - `POST /api/admin/auth/login` với thân `{}` → `fields[].message` = `"must not be blank"` (tiếng Anh, câu mặc định của Bean Validation).
  - Mọi `GET /api/t/...` không kèm mã đăng nhập → `403 {"code":"MSG-30","message":"Tenant context is missing or invalid"}`.
  - `GET /api/admin/me` với mã đăng nhập hỏng → 401 **thân rỗng**, không theo khuôn `{ success, data, meta, error }`.
- **Kỳ vọng:**
  - Câu lỗi từng ô bằng tiếng Việt theo ngôn ngữ người dùng.
  - Thiếu mã đăng nhập → `401 MSG-16` (tài liệu API §1.4).
  - Mọi lỗi theo khuôn phản hồi chung.
- **Các bước tái hiện:** gọi các lời gọi trên.
- **Ảnh hưởng tới FE:** câu `"must not be blank"` hiện nguyên dưới ô nếu frontend không tự kiểm trước. Mã 403 làm frontend báo "không có quyền" thay vì đưa về trang đăng nhập.
- **Ghi chú:** cùng gốc với BE-33 (`libs/common` thiếu 4 điểm so với tài liệu API).
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — lỗi kiểm dữ liệu có câu tiếng Việt (`"Không được để trống"`); thiếu mã đăng nhập trả `401 MSG-16`. Còn: `GET /api/admin/me` với mã đăng nhập hỏng vẫn trả 401 **thân rỗng**.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn một phần** — mã thông báo hỏng trả `401` thân rỗng (không theo khuôn `{success, error}`); thiếu mã thông báo trả đúng `401 MSG-16`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — `GET /api/t/me`, `GET /api/admin/me` với `Bearer abc` trả `401 MSG-16` kèm thân lỗi đầy đủ (`d89ba06` thêm bộ xử lý lỗi xác thực).

### BE-29 — Tệp xuất báo cáo dùng tên trường thô làm tiêu đề · Low

- **Phân hệ / Màn hình:** Quản trị nền tảng > Báo cáo doanh thu, Báo cáo tăng trưởng (*Xuất tệp*).
- **Mức độ:** Low
- **Endpoint:** `GET /api/reports/admin/revenue/export` (EP-10-03) · `GET /api/reports/admin/growth/export` (EP-10-05)
- **Request:** khoảng mặc định 12 tháng.
- **Response thực tế:**
  - `revenue.xlsx` một trang tính, tiêu đề `packageName | amount | count`.
  - `tang-truong.xlsx` tiêu đề `month | newCount | expiredCount | …`.
- **Kỳ vọng:**
  - Tiêu đề cột tiếng Việt như trên màn.
  - Báo cáo doanh thu đủ các khối của màn (theo tháng, theo gói, hoá đơn chưa thu), mỗi khối một trang tính.
- **Các bước tái hiện:** bấm *Xuất tệp* trên hai màn báo cáo.
- **Ảnh hưởng tới FE:** người nhận tệp không đọc được tiêu đề cột.
- **Ghi chú:** cùng nhóm với BE-34 (`XlsxWorkbookWriter` chưa định dạng cột). Ba tệp *hoá đơn*, *mức sử dụng*, *nhật ký* tải được, chưa soát nội dung.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — tệp xuất hoá đơn, tăng trưởng, doanh thu có tiêu đề cột tiếng Việt (`Mã hóa đơn`, `Doanh nghiệp`, `Tháng`, …).


### BE-30 — Token Cloudflare Tunnel còn trong lịch sử Git · High · Cần xác nhận

- **Phân hệ / Màn hình:** Chung — hạ tầng (`infra/cloudflare-tunnel.yaml` của repo backend).
- **Mức độ:** High (bảo mật)
- **Endpoint:** — (không phải điểm cuối)
- **Request:** —
- **Thực tế:** tệp hiện tại đã đọc token từ Secret (`secretKeyRef`, biến `TUNNEL_TOKEN`). Nhưng một commit cũ trong lịch sử Git của repo backend vẫn chứa **token thật dạng chuỗi**. Ai có quyền đọc repo cũng lấy được token đó và dựng đường hầm thay cho `sflow.io.vn`.
- **Kỳ vọng:** token cũ đã bị thu hồi trên Cloudflare (Zero Trust → Networks → Tunnels → đường hầm của `sflow.io.vn` → tạo token mới), token mới chỉ nằm trong Secret tạo ngoài Git.
- **Các bước tái hiện:** `git log -p --all -- infra/cloudflare-tunnel.yaml` trong repo backend, tìm chuỗi bắt đầu bằng `eyJ`.
- **Ảnh hưởng tới FE:** không trực tiếp; ảnh hưởng toàn bộ hệ thống nếu token bị dùng.
- **Ghi chú:** **Cần xác nhận** token cũ đã được thu hồi chưa. Đã thu hồi thì đóng mục này. Không cần xoá lịch sử Git nếu token đã vô hiệu. Tài liệu không chép token.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **vẫn cần xác nhận** — manifest hiện đọc token từ Secret `tunnel-token` và có `infra/rotate-cloudflare-token.sh`, nhưng token cũ vẫn nằm trong commit `a5d692b`, `1cfcd9e`. Nhóm backend báo lại token đó đã thu hồi chưa.
- **Cập nhật 17/11/2026:** chủ repo yêu cầu hoãn thu hồi/đổi token vì repo riêng tư. Mục này vẫn chưa được khắc phục/xác nhận; quyền đọc repo hoặc bản sao lịch sử Git vẫn có thể làm lộ thông tin đăng nhập, nên nên thu hồi và thay token khi có thể.


### BE-31 — Bảng của Tenant DB lệch tài liệu CSDL · High · Hợp đồng

- **Phân hệ / Màn hình:** Khu doanh nghiệp — tổ chức, vai trò, quy trình, mẫu đơn, đơn từ.
- **Mức độ:** High
- **Endpoint:** — (nằm ở `libs/common/src/main/resources/db/tenant/V1__tenant_schema.sql` → `V6__…`)
- **Request:** —
- **Thực tế, so với tài liệu CSDL (`docs/06-database-design.md` §3):**

  | Bảng | Backend đang có | Tài liệu CSDL |
  |---|---|---|
  | `departments` | `name`, `code`, `manager_user_id`, `deputy_manager_user_id`, `level` (số) và `level_id` | `dept_code`, `dept_name`, `manager_id`, `deputy_manager_id`, `level_id` |
  | `positions` | `name`, `rank_level`, không có mã, không gắn đơn vị | `position_code`, `position_name`, `rank_level`, `department_id` |
  | `roles` | `name` | `role_code`, `role_name` |
  | `permissions` | **không có bảng** | 38 quyền seed sẵn (`perm_code`, `perm_name`, `module`) |
  | `role_permissions` | `permission_code` (chuỗi) | `permission_id` khoá ngoại tới `permissions` |
  | `position_roles` | **không có bảng** | vai trò mặc định theo chức danh |
  | `form_categories` | dạng cây (`name`, `parent_id`) | phẳng: `category_code`, `category_name`, `icon`, `order_index` |
  | `form_templates` | một dòng mỗi mã + bảng `form_versions` riêng | mỗi phiên bản một dòng (`version`, `status`, `published_form_code`), không có `form_versions` |
  | `workflows` | `name`, `form_id`, trạng thái `ACTIVE` / `INACTIVE` | `workflow_code`, `workflow_name`, trạng thái `DRAFT` / `PUBLISHED` / `ARCHIVED`; mẫu đơn trỏ tới quy trình chứ không ngược lại |
  | `workflow_steps` | `assignment_type` 5 giá trị (`ROLE`, `USER`, `DEPARTMENT_HEAD`, `DIRECT_MANAGER`, `SUBMITTER_DEPT_HEAD`) + `assignment_value` JSONB | hai chiều tách riêng: `approver_type` (5 giá trị) + `assignment_rule_type` (`MANUAL`, `ROUND_ROBIN`, `LOAD_BALANCING`, `QUEUE`), `last_assigned_user_id`, `fallback_user_id`, `sla_hours` |
  | `tickets` | `submitter_id`, `form_version_id`, giá trị trường trong cột `data` JSONB | `creator_user_id`, `form_id` (trỏ thẳng phiên bản), giá trị trường ở bảng `ticket_field_values` |
  | `ticket_steps` | `status` mặc định `PENDING`, `step_order` | `status` 5 giá trị `WAITING`, `IN_PROGRESS`, `DONE`, `FORWARDED`, `SKIPPED`; `step_no`, `step_name`, `step_type`, `assigned_by_rule`, `created_from`, `due_date` |
  | Bảng phụ của đơn | `delegations`, `transfer_requests`, `cancel_requests` | `approval_delegations`, `ticket_transfer_requests`, `ticket_cancel_requests`; thêm `ticket_approval_logs`, `code_sequences`, `validation_rules`, `workflow_step_conditions`, `tenant_settings` |

- **Kỳ vọng:** cấu trúc theo tài liệu CSDL, hoặc ít nhất phản hồi API theo kiểu frontend (BE-08) dù bảng đặt tên khác.
- **Các bước tái hiện:** so `V1__tenant_schema.sql` (và các tệp `ALTER TABLE` ở `V2`, `V3`) với tài liệu CSDL §3.
- **Ảnh hưởng tới FE:** đây là gốc của BE-08 — phản hồi phần lớn khu doanh nghiệp lệch kiểu frontend. Bất biến thiết kế bị mất theo: phân công hai chiều, phiên bản mẫu đơn, trạng thái bước.
- **Ghi chú:** phần bảng tri thức đã nêu ở `docs/rag-backend-issues.md` RBE-03, không lặp lại ở đây. Nhóm có thể chọn giữ tên cột hiện tại nếu phản hồi API vẫn đúng kiểu frontend — khi đó cần ghi quyết định vào tài liệu CSDL.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **chưa soát lại bảng** — migration tenant nay tới `V12`, có `position_roles`, `tenant_settings`; phản hồi API đã theo kiểu frontend nên ảnh hưởng tới giao diện giảm. Soát lại khi có dữ liệu mẫu đơn và đơn (cần BE-50).
- **Đánh giá lại 17/11/2026:** mục này dựa trên `docs/06-database-design.md` — DDL nguyên khối cũ, không phải nguồn chuẩn cho kiến trúc hiện tại. Không được thay schema doanh nghiệp hiện hành để khớp tài liệu đó; cần đặc tả mỗi doanh nghiệp một CSDL được cập nhật trước khi kết luận còn sai lệch.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **chưa hết, cần chốt** — so tên bảng, tên cột của migration doanh nghiệp `V1` → `V14` (`libs/common/src/main/resources/db/tenant/`) với tài liệu CSDL (bỏ 7 bảng tri thức do `rag-service` sở hữu): thiếu `approval_delegations` (backend dùng `delegations`), `code_sequences` (gốc của BE-66), `ticket_approval_logs` (backend có `ticket_submission_history`), `ticket_field_values` (backend gộp vào `tickets.data` JSONB), `workflow_step_conditions` (backend gộp vào `workflow_steps.conditions`), `validation_rules`, `permissions` (danh mục quyền nằm trong mã); thêm `form_versions`, `bulk_import_jobs`. Cột lệch tên ở hầu hết bảng (`dept_name` ↔ `name`, `manager_id` ↔ `manager_user_id`, `step_no` ↔ `step_order`…). Lệch chạm **bất biến thiết kế** chứ không chỉ tên: `tickets` thiếu `current_step_id`, `workflow_id`, `due_date`; `workflow_steps` thiếu `last_assigned_user_id` (luật chia đều phải khoá dòng và ghi người nhận gần nhất); mẫu đơn đánh phiên bản bằng bảng `form_versions` + `current_version` thay vì mỗi phiên bản một dòng `form_templates` có `published_form_code`. Phản hồi API đã theo kiểu frontend nên giao diện chạy.
- **Nhóm chốt 19/11/2026:** tài liệu CSDL là chuẩn cho các **bất biến** — backend sửa năm điểm: mẫu đơn mỗi phiên bản một dòng (`form_templates.version`, cột sinh `published_form_code` + UNIQUE, thay cho `form_versions` + `current_version`); **mẫu đơn trỏ quy trình** (`form_templates.workflow_id`, thay cho `workflows.form_id` — gốc của BE-73); bảng `code_sequences` để sinh mã đơn (gốc của BE-66); `tickets.current_step_id`; `workflow_steps.last_assigned_user_id` cập nhật trong `SELECT … FOR UPDATE` cho luật chia đều. Chỗ chỉ khác tên cột giữ nguyên ở backend; tài liệu CSDL §1.5 có bảng tên đối chiếu.

### BE-32 — Thiếu luật Traefik cho 11 nhóm đường của tài liệu API · Medium

- **Phân hệ / Màn hình:** Chung — định tuyến (`infra/apps/backend-ingress-route.yaml`).
- **Mức độ:** Medium
- **Endpoint:** 11 nhóm đường bên dưới.
- **Request:** gọi đường theo tài liệu API, ví dụ `GET /api/t/audit-logs`.
- **Thực tế:** Traefik không có luật cho các đường này nên chúng không tới được service nào. Từ 03/11/2026 frontend tạm gọi theo đường hiện có của backend:

  | Nhóm | Tài liệu API | Frontend đang gọi tạm |
  |---|---|---|
  | Kiểm chứng cô lập | `/api/t/system/isolation-check`, `/probe`, `/api/t/{mã}/system/isolation-check` | `/api/tenancy/isolation-check`, `/probe`, `/api/tenancy/{mã}/isolation-check` |
  | Nhật ký doanh nghiệp | `/api/t/audit-logs`, `/export` | `/api/audit-logs`, `/export` |
  | Gói và hoá đơn phía doanh nghiệp | `/api/t/billing/…` | `/api/billing/subscriptions`, `/invoices`, `/invoices/{số}` |
  | Cấp tổ chức | `/api/t/org-levels…` | `/api/orgs/levels…` |
  | Cây đơn vị, chuyển đơn vị cha | `/api/t/departments/tree`, `/api/t/departments/{id}/parent` | `/api/orgs/departments/tree`, `/api/orgs/departments/{id}/parent` |
  | Nhận diện thương hiệu | `/api/t/branding`, `/logo` | `/api/orgs/branding`, `/api/orgs/branding/logo` |
  | Lĩnh vực mẫu đơn | `/api/t/form-categories…` | `/api/t/forms/categories…` |
  | Đề nghị chuyển việc, huỷ | `/api/t/transfer-requests…`, `/api/t/cancel-requests…` | `/api/t/tickets/transfer-requests…`, `/api/t/tickets/cancel-requests…` |
  | Uỷ quyền | `/api/t/delegations…` | `/api/t/tickets/delegations…` |
  | Báo cáo nền tảng | `/api/admin/dashboard`, `/api/admin/reports/revenue`, `/growth` (+ `/export`) | `/api/reports/admin/dashboard`, `/revenue`, `/growth` (+ `/export`) |
  | Báo cáo doanh nghiệp | `/api/t/dashboard`, `/api/t/reports/…` | `/api/reports/dashboard`, `/api/reports/tickets…`, `/api/reports/processing-time…` |

- **Kỳ vọng:** Traefik nhận đường theo tài liệu API §1.14 và viết lại sang đường của service (hoặc service đổi đường cho khớp). Luật sinh tự động ở tài liệu API §1.14.
- **Các bước tái hiện:** `curl -i https://sflow.io.vn/api/t/audit-logs` (kèm mã đăng nhập doanh nghiệp) — không tới service.
- **Ảnh hưởng tới FE:** frontend chạy được nhờ gọi đường tạm, nhưng lệch tài liệu API. Đường tạm gom ở một chỗ (`sflow-frontend/src/lib/api/paths.ts`); thêm luật xong thì frontend đổi về đường tài liệu.
- **Ghi chú:** báo nhóm frontend khi thêm luật để đổi cùng lúc.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **vẫn còn** — các đường theo tài liệu API (`/api/t/audit-logs`, `/api/t/org-levels`, `/api/t/branding`, `/api/t/dashboard`, `/api/t/form-categories`, `/api/t/billing/…`, `/api/t/system/isolation-check`) trả 404 của nginx. Frontend vẫn chạy đủ bằng đường tạm: 237/237 lời gọi có luật Traefik và controller khớp phương thức.
- **Đánh giá lại 17/11/2026:** cần đối chiếu các đường dẫn hiện FE thực sự gọi với controller và `infra/apps/backend-ingress-route.yaml`. Việc thêm tuyến bí danh chỉ để khớp tài liệu API cũ có thể tạo bề mặt API không dùng tới; chưa coi là lỗi hiện hành nếu các đường frontend đang gọi được định tuyến đúng.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** đồng ý với đánh giá của nhóm backend — 219/219 lời gọi của frontend có luật Traefik và controller. Không thêm bí danh. Mục chỉ còn việc chốt đường chính thức trong tài liệu API.

### BE-33 — `libs/common` còn thiếu 4 điểm so với tài liệu API · Medium

- **Phân hệ / Màn hình:** Chung — khuôn phản hồi của cả bảy service Java.
- **Mức độ:** Medium
- **Endpoint:** mọi điểm cuối.
- **Request:** —
- **Thực tế và kỳ vọng** (chi tiết ở `docs/12-infra-architecture.md` §7.4):
  1. Thiếu `error.action` (câu *việc cần làm*), bắt buộc ở lỗi 422 và 429. `BusinessException` cần nhận thêm tham số này.
  2. `error.fields` phải luôn là mảng (rỗng khi không có lỗi trường). `@JsonInclude(NON_NULL)` của `ApiError` đang lược mất trường.
  3. Lỗi 500: thao tác đọc trả `MSG-50`, thao tác ghi trả `MSG-59`. Hiện luôn `MSG-59`.
  4. Bắt 401, 403, 404, 409 (khoá lạc quan), 429 (kèm tiêu đề `Retry-After`) thay vì rơi vào nhánh 500. Kèm theo đó: lỗi kiểm dữ liệu có câu tiếng Việt, thiếu mã đăng nhập trả `401 MSG-16` (BE-28).
- **Các bước tái hiện:** xem BE-28.
- **Ảnh hưởng tới FE:** frontend đã tự bù phần lớn (`fields` vắng coi như mảng rỗng, chọn câu theo đọc / ghi), nhưng không có `error.action` thì hộp lỗi thiếu hướng dẫn *làm gì tiếp*.
- **Ghi chú:** sửa ở `libs/common` là cả bảy service cùng đúng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `error.action` có ở lỗi 422; `fields` luôn là mảng; 500 khi đọc trả `MSG-50`, khi ghi trả `MSG-59`; 401, 403, 404 theo khuôn chung. Chưa thử 409 khoá lạc quan và 429.


### BE-34 — Tệp Excel backend xuất ra chưa định dạng · Low

- **Phân hệ / Màn hình:** Chung — mọi nút *Xuất tệp* (hoá đơn, mức sử dụng, nhật ký, báo cáo).
- **Mức độ:** Low
- **Endpoint:** các điểm cuối `…/export`; mã chung ở `libs/common/src/main/java/com/doan/sflow/export/XlsxWorkbookWriter.java`.
- **Request:** bấm *Xuất tệp* trên một màn bất kỳ.
- **Thực tế:** `XlsxWorkbookWriter` chỉ ghi chữ và số: không đặt độ rộng cột, không in đậm, không cố định dòng tiêu đề. Mở trong Excel thì cột hẹp, chữ dài bị che, số lớn thành `####`.
- **Kỳ vọng:** cột rộng theo nội dung (kẹp trong khoảng hợp lý), dòng tiêu đề in đậm có nền, cố định khi cuộn; tiêu đề cột bằng tiếng Việt (BE-29).
- **Các bước tái hiện:** mở tệp `hoa-don.xlsx` vừa tải.
- **Ảnh hưởng tới FE:** không; ảnh hưởng người đọc tệp.
- **Ghi chú:** frontend dựng tệp ở trình duyệt có đủ ba việc trên — `sflow-frontend/src/lib/export/xlsx.ts` dùng làm mẫu (thư viện `write-excel-file`; phía Java dùng `SXSSFWorkbook.setColumnWidth`, `CellStyle` có `Font` đậm, `Sheet.createFreezePane(0, 1)`).
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — tệp xuất có độ rộng cột, cố định dòng tiêu đề, bảng kiểu dáng riêng.


### BE-35 — Ảnh frontend dựng từ thẻ ảnh gốc trôi · Low

- **Phân hệ / Màn hình:** Chung — triển khai (`sflow-frontend/Dockerfile`, do nhóm backend dựng và đẩy ảnh).
- **Mức độ:** Low
- **Endpoint:** —
- **Request:** —
- **Thực tế:** hai dòng `FROM node:22-alpine` và `FROM nginx:stable-alpine` dùng thẻ trôi — mỗi lần dựng có thể ra bản Node / nginx khác nhau.
- **Kỳ vọng:** ghim đúng bản vá (ví dụ `node:22.x.y-alpine3.zz`, `nginx:1.x.y-alpine`), nâng bản có chủ đích.
- **Các bước tái hiện:** —
- **Ảnh hưởng tới FE:** bản dựng không lặp lại được; lỗi chỉ có ở một bản Node / nginx khó tìm.
- **Ghi chú:** phần `nginx.conf` (hai tiêu đề `Cache-Control`, tệp `.map`) frontend đã tự sửa. Ngày 10/11/2026 frontend cũng đã ghim hai dòng `FROM` thành `node:22.23.4-alpine3.24` và `nginx:1.30.6-alpine3.24` — nhóm backend chỉ cần lấy `Dockerfile` mới rồi dựng lại ảnh.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **chưa kiểm lại** — bản ghim thẻ ảnh gốc của frontend chưa lên nhánh.


### BE-36 — Ba điểm nhỏ phía nền tảng · Low

- **Phân hệ / Màn hình:** Quản trị nền tảng > Nhật ký nền tảng; Nâng cấp cấu trúc; Giám sát tài nguyên.
- **Mức độ:** Low
- **Endpoint và thực tế:**
  1. `GET /api/admin/audit-logs?from=2026-11-05&to=2026-10-01` (từ ngày sau đến ngày) → 200 danh sách rỗng. Kỳ vọng: 400 `MSG-58` ô `from` / `to`. Giao diện tự chặn khoảng ngày ngược nên người dùng thường không gặp.
  2. `GET /api/admin/schema/upgrades` (EP-03-36) → `meta: null`. Kỳ vọng: `meta` như mọi danh sách, hoặc tài liệu API ghi rõ điểm cuối này không phân trang.
  3. `GET /api/admin/usages/export?month=2026-11` mất hơn 2 giây với 9 doanh nghiệp. Cần xác nhận khi số doanh nghiệp lớn hơn.
- **Request:** như trên.
- **Kỳ vọng:** như từng điểm.
- **Các bước tái hiện:** gọi các lời gọi trên bằng mã đăng nhập quản trị nền tảng.
- **Ảnh hưởng tới FE:** nhỏ.
- **Ghi chú:** —
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — (1) khoảng ngày ngược trả `400 MSG-58`; (2) `schema/upgrades` có `meta`. (3) **Xuất mức sử dụng nay luôn trả `400 "Tham số phân trang không hợp lệ"`**, có tham số hay không: `usageExport()` gọi `usages(actor, 0, 10000, …)` mà `usages()` chặn `size > 100` (`OrganizationService.java`). Tiêu đề cột còn chữ *Ticket* (`Ticket kỳ này`, `Giới hạn ticket`) — giao diện dùng chữ *đơn*.
- **Rà soát mã nguồn 17/11/2026:** xuất mức sử dụng hiện thu thập theo trang hợp lệ tối đa 100 dòng, dừng theo tổng số trang; tiêu đề đã dùng “Đơn”. Bộ lọc ngày ngược và siêu dữ liệu cũng đã được xử lý trong mã nguồn.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — khoảng ngày ngược trả `400 MSG-58` "Ngày bắt đầu không được sau ngày kết thúc"; `GET /api/admin/usages/export?month=2026-11` trả tệp Excel.

### BE-37 — Tạo mới ở khu doanh nghiệp trả 500 vì đọc khoá sinh tự động sai cách · Critical

- **Phân hệ / Màn hình:** Doanh nghiệp > Tổ chức > Cấu hình cấp tổ chức (*Thêm cấp*), Sơ đồ tổ chức (*Thêm đơn vị*); Quy trình > *Tạo quy trình*. Theo mã nguồn, cùng lỗi ở *Tạo vai trò*, *Thêm nhân viên*, *Thêm chức danh* (chưa thử được qua giao diện — xem BE-40, BE-42).
- **Mức độ:** Critical
- **Endpoint:** `POST /api/orgs/levels` (EP-05-02) · `POST /api/t/departments` (EP-05-08) · `POST /api/t/workflows` (EP-07-03); theo mã nguồn còn `POST /api/t/roles` (EP-05-18), `POST /api/t/users`, `POST /api/t/positions` (EP-05-13)
- **Request:**
  - Cấp: `{ "levelName": "QA_TEST_Cap", "description": null }`
  - Đơn vị: `{ "deptCode": "QATEST01", "deptName": "QA_TEST_Phong", "description": null, "levelId": 1, "parentId": 1, "managerId": null, "deputyManagerId": null }`
  - Quy trình: `{ "workflowCode": "QA_TEST_QT_0644", "workflowName": "QA_TEST_Quy trinh 0644", "description": null }`
- **Response thực tế:** cả ba trả `500 {"error":{"code":"MSG-59","reference":"…"}}` — mã tham chiếu để tra nhật ký: cấp `1bbd79b5-a480-4a70-a2f9-fedd44cc7ea6`, đơn vị `e2a61128-eed0-4abd-9d5e-bc623859f92e`, quy trình `b0897029-46c7-4bef-b3eb-cd1e51d614a2`. Tải lại trang: không bản ghi nào được tạo (giao dịch đã quay lui).
- **Kỳ vọng:** 201 kèm bản ghi vừa tạo theo tài liệu API.
- **Các bước tái hiện:**
  1. Đăng nhập `/t/bcphong` bằng tài khoản quản trị doanh nghiệp.
  2. Mở *Cấu hình cấp tổ chức*, bấm *Thêm cấp*, nhập tên, bấm *Lưu* → "Đã xảy ra lỗi hệ thống".
- **Nguyên nhân (đọc mã `f9dee1e`):** các hàm `createOrgLevel`, `createDepartment`, `createPosition`, `createRole`, `createUser` (`services/org-service/.../OrganizationService.java`) và `create` (`services/workflow-service/.../WorkflowService.java`) gọi `prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)` rồi `keyHolder.getKey()`. Với PostgreSQL, trình điều khiển JDBC trả **mọi cột** của dòng vừa chèn, nên `getKey()` ném `InvalidDataAccessApiUsageException` ("multiple keys"). `FormService.create` làm đúng: `prepareStatement(sql, new String[] {"id"})`.
- **Đề xuất:** đổi 6 chỗ sang `new String[] {"id"}` (hoặc `keyHolder.getKeys().get("id")`), thêm kiểm thử Testcontainers PostgreSQL cho từng điểm cuối tạo mới.
- **Ảnh hưởng tới FE:** không tạo được cấp, đơn vị, chức danh, vai trò, nhân viên, quy trình — doanh nghiệp mới khởi tạo không thiết lập được gì, kéo theo không có mẫu đơn, đơn từ để kiểm các màn còn lại. Frontend hiện đúng câu lỗi chung kèm mã tham chiếu.
- **Ghi chú:** frontend gửi đúng thân theo tài liệu API, không cần sửa.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — tạo cấp tổ chức, đơn vị, chức danh, vai trò, nhân viên, lĩnh vực, quy trình trong `ptit` đều trả 200 / 201. Thêm **bước** vào quy trình vẫn lỗi — ghi riêng ở BE-50.


### BE-38 — CSDL doanh nghiệp chưa chạy migration V8, mọi điểm cuối mẫu đơn trả 500 · Critical

- **Phân hệ / Màn hình:** Doanh nghiệp > Mẫu đơn > Lĩnh vực, Danh sách mẫu đơn, Tạo mẫu đơn, Chi tiết mẫu đơn; Quản trị nền tảng > Nâng cấp cấu trúc.
- **Mức độ:** Critical
- **Endpoint:** `GET /api/t/forms/categories` (EP-06-01) · `POST /api/t/forms/categories` (EP-06-02) · `GET /api/t/forms` (EP-06-06) · `GET /api/t/forms/{id}` (EP-06-07) · `POST /api/t/forms` (EP-06-08) · `GET /api/admin/schema/versions` (EP-03-34)
- **Request:** `GET /api/t/forms?page=0&size=20&status=DRAFT&status=PUBLISHED`; `POST /api/t/forms` `{ "formCode": "QATEST0644", "formName": "QA_TEST_Mau don 0644", "description": null, "categoryId": null, "formType": "APPROVAL", "workflowId": null }`; `GET /api/t/forms/999999`
- **Response thực tế:**
  - Mọi lời gọi mẫu đơn: `500 MSG-59` (kể cả `forms/999999`, đáng lẽ 404).
  - `GET /api/admin/schema/versions` → `{"targetVersion":"6","tenants":[{"tenantCode":"ptit","schemaVersion":"7"},{"tenantCode":"bcphong","schemaVersion":"7"}]}`.
- **Kỳ vọng:** CSDL doanh nghiệp ở phiên bản migration mới nhất mà mã đang chạy cần; `targetVersion` bằng số migration lớn nhất (8). Mẫu đơn không tồn tại trả 404 `MSG-32`.
- **Các bước tái hiện:**
  1. Đăng nhập `/t/bcphong`, mở *Mẫu đơn* > *Danh sách mẫu đơn* → "Không tải được dữ liệu".
  2. Mở *Lĩnh vực* → như trên; bấm *Thêm lĩnh vực*, lưu → "Đã xảy ra lỗi hệ thống".
- **Nguyên nhân (đọc mã `f9dee1e`):** `FormService.list`, `categories`, `create`, `createCategory` đọc / ghi `form_templates.form_type`, `form_categories.category_code` — hai cột chỉ có từ `libs/common/.../db/tenant/V8__form_template_contract.sql` (commit `f9dee1e`). Hai CSDL doanh nghiệp mới ở phiên bản 7; màn nâng cấp cấu trúc lại báo phiên bản đích 6 nên không đề xuất nâng cấp.
- **Đề xuất:** chạy V8 cho mọi doanh nghiệp đang có; sửa cách tính `targetVersion` (lấy số migration lớn nhất trong `db/tenant/`); khởi tạo doanh nghiệp mới chạy đủ migration.
- **Ảnh hưởng tới FE:** toàn bộ phân hệ mẫu đơn không dùng được; trang *Tạo đơn* không có mẫu đơn nào. Frontend hiện "Không tải được dữ liệu" kèm mã tham chiếu, không sập.
- **Ghi chú:** nhóm frontend không tự bấm nâng cấp cấu trúc vì sẽ ghi vào CSDL doanh nghiệp thật — nhóm backend hoặc người phụ trách tự chạy.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `schema/versions` báo đích `12`, mọi doanh nghiệp `12`; danh sách mẫu đơn, lĩnh vực mở được; `GET /api/t/forms/999999` trả `404 MSG-32`.


### BE-39 — Danh sách vai trò trả JSON hỏng (mảng PostgreSQL) và lệch kiểu · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Tổ chức > Danh sách vai trò; ô chọn vai trò ở các trang khác.
- **Mức độ:** High
- **Endpoint:** `GET /api/t/roles` (EP-05-16)
- **Request:** `?page=0&size=20`
- **Response thực tế:** mã **200** nhưng thân dài **412.800 byte** không đọc được thành JSON: `{"success":true,"data":{"roles":[{"id":2,"name":"MANAGER","description":"Quản lý","is_system":false,"permissions":{"array":[…],…` lồng `}}}}…` hàng nghìn tầng, rồi nối thêm một khung lỗi `{"success":false,…,"error":{"code":"MSG-59","reference":"3952f727-8cce-4184-b609-e6d097241fc8"}}`.
- **Kỳ vọng:** `data` là **mảng** dòng theo kiểu `RoleRow` (`sflow-frontend/src/features/organization/types/rbac.ts`): `id`, `roleCode`, `roleName`, `isSystem`, `permissionCount`, `holderCount`, `description`, `createdAt`; `meta` phân trang.
- **Các bước tái hiện:** mở *Danh sách vai trò*.
- **Nguyên nhân:** cột quyền đọc bằng `array_agg` trả về `java.sql.Array` (`PgArray`); Jackson tuần tự hoá đối tượng này theo getter nên đi vòng vô tận tới khi lỗi, giữa chừng đã ghi phần đầu thân với mã 200.
- **Đề xuất:** đổi `PgArray` sang `List<String>` (`rs.getArray(...).getArray()`) hoặc dùng `array_to_json`/`json_agg` trong SQL; trả đúng kiểu `RoleRow`. Nên thêm kiểm thử tuần tự hoá cho mọi truy vấn có cột mảng.
- **Ảnh hưởng tới FE:** trước khi sửa phía frontend, trang hiện "Chưa có vai trò nào" (Axios không đọc được JSON thì trả chuỗi, không báo lỗi). Nay trang báo "Không tải được dữ liệu".
- **Ghi chú:** lỗi cùng loại có thể có ở mọi truy vấn trả cột kiểu mảng — nên soát cả các điểm cuối khác.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `GET /api/t/roles` trả JSON hợp lệ, đúng kiểu `RoleRow`.


### BE-40 — Chức danh: danh sách bọc đối tượng, tạo mới đòi `name`, thiếu mã / thứ bậc · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Tổ chức > Danh mục chức danh; ô chọn chức danh ở hồ sơ nhân viên.
- **Mức độ:** High
- **Endpoint:** `GET /api/t/positions` (EP-05-12) · `POST /api/t/positions` (EP-05-13)
- **Request:** `GET ?page=0&size=20`; `POST { "positionCode": "QATESTCD", "positionName": "QA_TEST_Chuc danh", "rankLevel": 5, "departmentId": null, "description": null, "defaultRoleIds": [] }`
- **Response thực tế:** `GET` → `{"data":{"positions":[]},"meta":null}`; `POST` → `400 {"error":{"code":"MSG-58","message":"Thiếu trường bắt buộc: name"}}`.
- **Kỳ vọng:** `GET` trả mảng phân trang theo kiểu `PositionRow`; `POST` nhận thân theo tài liệu API (mã, tên, thứ bậc 1–99, đơn vị áp dụng, vai trò mặc định).
- **Các bước tái hiện:** mở *Danh mục chức danh*, bấm *Thêm chức danh*, điền mã, tên, thứ bậc, bấm *Lưu*.
- **Nguyên nhân:** `createPosition` chỉ chèn `name, description` — bảng `positions` của backend chưa có mã, thứ bậc, đơn vị, vai trò mặc định (đã nêu ở BE-31). Sau khi đổi tên trường còn gặp BE-37.
- **Ảnh hưởng tới FE:** không tạo được chức danh → không thêm được nhân viên (ô chức danh bắt buộc), không dùng được cách giao việc theo cấp bậc. Trang nay báo "Không tải được dữ liệu" khi danh sách sai khuôn (trước đó hiện "Chưa có chức danh nào" sai sự thật).
- **Ghi chú:** —
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — danh sách chức danh là mảng có `positionCode`, `rankLevel`, `department`, `defaultRoles`; tạo mới bằng `positionCode` / `positionName` / `defaultRoleIds` trả 200.


### BE-41 — Danh sách nhân viên luôn trả 500 · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Tổ chức > Danh sách nhân viên; ô chọn người ở uỷ quyền, trưởng đơn vị.
- **Mức độ:** High
- **Endpoint:** `GET /api/t/users` (EP-05-22)
- **Request:** `?page=0&size=20&status=ACTIVE` (mặc định của trang) và cả `?page=0&size=20` không bộ lọc.
- **Response thực tế:** `500 MSG-59`, ví dụ mã tham chiếu `16d30e54-a0ea-49b5-9081-f07d909d3376`, `9c2bafc8-f8d7-43ca-9473-c7d511109720`.
- **Kỳ vọng:** 200 danh sách nhân viên theo kiểu `UserRow`.
- **Các bước tái hiện:** mở *Danh sách nhân viên*.
- **Nguyên nhân (đọc mã `f9dee1e`):** `OrganizationService.pagedUsers` viết `(? is null or u.status=?) and (? is null or u.department_id=?) and (? is null or …)` — tham số `null` không có kiểu nên PostgreSQL báo *could not determine data type of parameter*. Các truy vấn khác đã ép kiểu (`?::text is null`, `?::bigint is null`).
- **Đề xuất:** ép kiểu từng tham số như `FormService.list`.
- **Ảnh hưởng tới FE:** không xem, không lọc, không xuất được danh sách nhân viên.
- **Ghi chú:** —
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — danh sách nhân viên trả 200 đủ trường.


### BE-42 — Danh mục quyền trả danh sách mã phẳng, không theo nhóm · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Tổ chức > Tạo / sửa vai trò.
- **Mức độ:** High
- **Endpoint:** `GET /api/t/permissions` (EP-05-21)
- **Request:** —
- **Response thực tế:** `{"data":{"permissions":["ASSIGNMENT_RULE_EDIT","AUDIT_VIEW",…]}}` — 39 mã, không nhóm, không tên.
- **Kỳ vọng:** mảng nhóm theo kiểu `PermissionGroupData`: `[{ "group": "ORGANIZATION", "permissions": [{ "code": "ORG_VIEW", "name": "Xem cơ cấu tổ chức" }, …] }, …]`, đúng 38 quyền của tài liệu yêu cầu (Phụ lục A). Mã `TENANT_ADMIN` không thuộc 38 quyền.
- **Các bước tái hiện:** mở *Danh sách vai trò* > *Tạo vai trò*.
- **Ảnh hưởng tới FE:** trước khi sửa phía frontend, trang *Tạo vai trò* **sập** (`(catalog ?? []).map is not a function`). Nay trang báo "Không tải được dữ liệu" — vẫn không tạo, sửa được vai trò.
- **Ghi chú:** —
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — danh mục quyền theo nhóm, có `code`, `name`; `description` đang rỗng.


### BE-43 — Gói dịch vụ có sẵn không bật mô-đun báo cáo · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Báo cáo đơn từ, Báo cáo thời gian xử lý (menu *Báo cáo* không hiện).
- **Mức độ:** High
- **Endpoint:** `GET /api/t/me` (EP-04-15) · `GET /api/admin/packages` (EP-03-01)
- **Request:** —
- **Response thực tế:** `/me` của `bcphong` (gói *Doanh nghiệp* `ENTERPRISE`) → `"modules":{"ai":true,"tickets":true,"report":false}`. Gói `ENTERPRISE`, `PROFESSIONAL`, `STANDARD`, `SEED-*` đều có `"features":{"ai":true}` — thiếu khoá `report` và `tickets`.
- **Kỳ vọng:** khoá tính năng của gói đủ ba mô-đun `tickets`, `report`, `ai` theo tài liệu CSDL; gói *Doanh nghiệp* bật cả ba.
- **Các bước tái hiện:** đăng nhập `/t/bcphong`, gõ `/t/bcphong/reports/tickets` → trang "Chức năng nằm ngoài gói dịch vụ".
- **Ảnh hưởng tới FE:** hai trang báo cáo bị chặn đúng theo `modules` mà backend trả. Frontend không tự bật.
- **Ghi chú:** sửa dữ liệu gói (hoặc dữ liệu mẫu khởi tạo); quản trị nền tảng cũng bật được ở *Sửa gói dịch vụ* — nhóm kiểm thử không tự sửa vì là gói thật.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — gói *Tiêu chuẩn* có `modules.report = true`; hai trang báo cáo mở được.


### BE-44 — "Đơn liên quan tới tôi" luôn trả 500 · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Đơn từ > Danh sách đơn (tab *Liên quan tới tôi* và số trên tab); ô tìm mã đơn trên thanh trên với người không có quyền xem mọi đơn.
- **Mức độ:** High
- **Endpoint:** `GET /api/t/tickets/related` (EP-08-11)
- **Request:** `?page=0&size=1` (đếm số trên tab), `?page=0&size=20`
- **Response thực tế:** `500 MSG-59` (mã tham chiếu `54acdbb7-a549-46de-a2c2-babdf65f3ca2`).
- **Kỳ vọng:** 200 danh sách đơn người gọi đã gửi hoặc từng xử lý.
- **Các bước tái hiện:** mở *Danh sách đơn*.
- **Nguyên nhân (đọc mã `f9dee1e`):** `TicketApplicationService.related` dùng `select distinct t.id, … order by t.created_at desc` — PostgreSQL không cho `ORDER BY` cột không nằm trong danh sách `SELECT DISTINCT`.
- **Đề xuất:** thêm `t.created_at` vào danh sách chọn, hoặc đổi `distinct` sang `exists` trong `where`.
- **Ảnh hưởng tới FE:** số trên tab *Liên quan tới tôi* không có, tab báo "Không tải được dữ liệu".
- **Ảnh hưởng thêm:** trợ lý (`rag-service`) dò điểm cuối này khi nhân viên hỏi chi tiết một mã đơn — xem RBE-19 ở `docs/rag-backend-issues.md`.
- **Ghi chú:** —
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `GET /api/t/tickets/related` trả 200; câu `select distinct` đã chọn kèm `t.created_at`.


### BE-45 — Danh sách khu doanh nghiệp bọc trong đối tượng thay vì mảng · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > Tạo đơn (danh mục mẫu đơn); Đề nghị chuyển việc / huỷ đơn; Uỷ quyền phê duyệt; Gói dịch vụ và hoá đơn.
- **Mức độ:** Medium
- **Endpoint và thực tế → kỳ vọng:**

  | Điểm cuối | Thực tế | Kỳ vọng (kiểu frontend) |
  |---|---|---|
  | `GET /api/t/tickets/form-catalog` (EP-08-01) | `{"data":{"forms":[]},"meta":null}` | mảng nhóm `CatalogGroup` `[{ category, forms: [...] }]` kèm `meta.quota` |
  | `GET /api/t/tickets/transfer-requests` (EP-08-31) · `GET /api/t/tickets/cancel-requests` (EP-08-34) | `{"data":{"requests":[]},"meta":null}` | mảng phân trang |
  | `GET /api/t/tickets/delegations` (EP-08-37) | `{"data":{"delegations":[]}}` | `{ "given": [...], "received": [...] }` |
  | `GET /api/billing/subscriptions` (EP-03-50) | trang bọc hai lớp `{"data":{"data":[{…,"package":{"id":6,"packageName":"Doanh nghiệp"},…}]},"meta":null}`, không có `meta.overview` | mảng `TenantSubscription` có `packageName` phẳng; `meta.overview` (gói hiện tại, hạn sử dụng, số hoá đơn chưa thu) |
  | `GET /api/billing/invoices` (EP-03-51) | trang bọc hai lớp, `meta: null` | mảng kèm `meta` |
  | `GET /api/t/departments` (EP-05-06) | `data` đúng mảng nhưng `meta: null` | kèm `meta` phân trang |

- **Request:** tham số mặc định của từng trang.
- **Các bước tái hiện:** mở *Tạo đơn mới*, *Đề nghị*, *Uỷ quyền*, *Gói dịch vụ và hoá đơn*.
- **Ảnh hưởng tới FE:** trước khi sửa phía frontend, các trang này hiện "chưa có dữ liệu" (danh sách bị coi là rỗng) hoặc lỗi ngầm. Nay báo "Không tải được dữ liệu" ở đúng khối; phần đầu trang Gói dịch vụ và hoá đơn báo lỗi riêng, danh sách hoá đơn vẫn hiện (frontend đã chịu trang bọc hai lớp từ đợt 2).
- **Ghi chú:** khuôn chung ở tài liệu API: danh sách phân trang có `data` là mảng và `meta` ở ngoài cùng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — đề nghị chuyển việc / huỷ là mảng có `meta`; uỷ quyền trả `{ given, received }`. Còn:
  - Danh mục mẫu đơn (EP-08-01), kỳ hợp đồng và hoá đơn phía doanh nghiệp (EP-03-50, EP-03-51) nay trả **500** — BE-52.
  - `GET /api/t/departments` vẫn `meta: null`.
  - Ứng viên nhận uỷ quyền (EP-08-38) bọc `{ candidates: [...] }`, mỗi dòng chỉ `id`, `username`, `fullName`, `email` — thiếu `avatarUrl`, `departmentName`, `positionName`, `openStepCount` của kiểu frontend.
- **Thu gọn phạm vi 16/11/2026:** dòng đề nghị chuyển việc / huỷ đơn (EP-08-31, EP-08-34) không còn áp dụng — chức năng đã gỡ, xem BE-61. Các phần còn lại giữ nguyên.
- **Rà soát mã nguồn 17/11/2026:** danh sách đơn vị có siêu dữ liệu; danh sách ứng viên uỷ quyền trả trực tiếp mảng (đúng `getList`) và bổ sung `avatarUrl`, `departmentName`, `positionName`, `openStepCount` theo kiểu frontend. Các điểm cuối đã bỏ không được khôi phục.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — `GET /api/t/departments` có `meta`; ứng viên uỷ quyền trả thẳng mảng (đang rỗng vì `ptit` chỉ còn một người hoạt động, chưa so được tên trường từng dòng).

### BE-46 — Bảng điều khiển và báo cáo doanh nghiệp lệch kiểu · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > Bảng điều khiển; Báo cáo đơn từ; Báo cáo thời gian xử lý.
- **Mức độ:** Medium
- **Endpoint:** `GET /api/reports/dashboard` (EP-10-06) · `GET /api/reports/tickets` (EP-10-07) · `GET /api/reports/processing-time` (EP-10-09)
- **Request:** không tham số; `?from=2026-08-01&to=2026-11-06`
- **Response thực tế:**
  - EP-10-06: `{ mine, myTickets, requests, configWarnings: { …, setup: [] }, reportLinks }` — không có khối `tenant` dù tài khoản có quyền xem mọi đơn; `setup` rỗng dù doanh nghiệp chưa có chức danh, mẫu đơn, quy trình nào.
  - EP-10-07: `{ byForm, byDepartment, byStatus: [] }` — thiếu `scope`, `total`, `byCategory`, `options`; `byStatus` là mảng.
  - EP-10-09: `{ byTicket, byUser }` — thiếu `summary`, `byAssignee`, `distribution`, `options`.
- **Kỳ vọng:** theo kiểu `TenantDashboard`, `TicketReport`, `ProcessingReport` ở `sflow-frontend/src/features/report/types/tenantReport.ts`.
- **Các bước tái hiện:** mở *Bảng điều khiển*; hai trang báo cáo cần sửa BE-43 trước mới mở được.
- **Ảnh hưởng tới FE:** bảng điều khiển chạy được nhưng thiếu khối toàn doanh nghiệp và nhắc thiết lập ban đầu. Hai trang báo cáo trước đây sẽ **sập** (`Cannot read properties of undefined`) — nay báo "Không tải được dữ liệu".
- **Ghi chú:** —
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — bảng điều khiển có khối `tenant`, `configWarnings.setup` đủ mục; báo cáo đơn và thời gian xử lý đủ `scope`, `total`, `byCategory`, `options`, `summary`, `byAssignee`, `distribution`.
- **Thu gọn phạm vi 16/11/2026:** báo cáo thời gian xử lý (EP-10-09) đã gỡ khỏi đặc tả — BE-62; khối `requests` của bảng điều khiển bỏ theo BE-61.


### BE-47 — Hồ sơ cá nhân thiếu trường · Low · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > Hồ sơ cá nhân.
- **Mức độ:** Low
- **Endpoint:** `GET /api/t/profile` (EP-04-16)
- **Request:** —
- **Response thực tế:** `{ "userId", "username", "fullName", "email", "phone", "language" }`.
- **Kỳ vọng:** thêm `gender`, `dob`, `avatarUrl`, `departmentName`, `positionName`, `roleNames` theo kiểu `MyProfile`.
- **Các bước tái hiện:** mở *Hồ sơ cá nhân*.
- **Ảnh hưởng tới FE:** trước khi sửa phía frontend, trang **sập** vì thiếu `roleNames`. Nay đơn vị, chức danh, vai trò hiện "—"; giới tính, ngày sinh không có trong phản hồi nên hai ô luôn trống. Lưu số điện thoại (EP-04-17) chạy đúng — đã thử lưu rồi trả lại giá trị cũ.
- **Cùng loại:** `GET /api/t/me` (EP-04-15) trả `"positionId": 0` khi người dùng chưa có chức danh — kỳ vọng `null` (kiểu `positionId: number | null` ở `sflow-frontend/src/types/session.ts`); `0` dễ bị hiểu nhầm là khoá của một chức danh có thật.
- **Ghi chú:** đổi mật khẩu phía doanh nghiệp (EP-04-14) với mật khẩu hiện tại sai trả đúng `400 MSG-27` — lỗi BE-19 chỉ còn ở phía quản trị nền tảng.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — hồ sơ có `gender`, `dob`, `avatarUrl`, `departmentName`, `positionName`, `roleNames`; `/me` trả `positionId: null` khi chưa có chức danh.


### BE-48 — Kho tri thức, trợ lý trả 500 · Info

- **Phân hệ / Màn hình:** Doanh nghiệp > Kho tri thức, Tải tài liệu, Khoá mô hình, Trợ lý, Lịch sử hỏi đáp, Mức dùng trợ lý.
- **Mức độ:** Info
- **Endpoint:** `GET /api/t/knowledge/documents` (EP-11-01) · `GET /api/t/ai/sessions` (EP-11-14) · `GET /api/t/ai/usage` (EP-11-21) · `GET /api/t/ai/config` (EP-11-10) → đều 500 `MSG-59`.
- **Request:** tham số mặc định của từng trang.
- **Kỳ vọng / Ghi chú:** các đường `/api/t/(ai|knowledge)` vẫn đi vào `rag-service` Java của backend thay vì `sflow-rag` — việc đã ghi đủ ở `docs/rag-backend-issues.md` (RBE-01 → RBE-18), không lặp lại. Frontend hiện "Không tải được dữ liệu" ở từng trang, không sập.
- **Các bước tái hiện:** mở *Kho tri thức*.
- **Ảnh hưởng tới FE:** toàn bộ phân hệ tri thức và trợ lý chưa kiểm được.
- **Kiểm lại 15/11/2026 (`d2936dc`):** **đã chuyển** — các đường trợ lý nay tới `sflow-rag` (Python). Trợ lý vẫn chưa dùng được vì CSDL riêng của doanh nghiệp thiếu phần mở rộng `vector`, `unaccent` — RBE-20 ở `docs/rag-backend-issues.md`.

### BE-49 — Kiểm quyền bỏ qua vai trò mặc định của chức danh · High

- **Phân hệ / Màn hình:** Doanh nghiệp — mọi màn cần quyền với người chỉ có vai trò qua chức danh.
- **Mức độ:** High
- **Endpoint:** `GET /api/t/me` (EP-04-15) và mọi điểm cuối kiểm quyền ở auth-service, org-service, ticket-service.
- **Request:** đăng nhập `ptit` bằng `phong` (chức danh *Trưởng nhóm*, vai trò mặc định `STAFF` — 7 quyền), hoặc nhân viên QA `qa_test_staff_1251` (chức danh QA, vai trò mặc định có `TICKET_CREATE`, `TICKET_VIEW_OWN`).
- **Response thực tế:**
  - `GET /api/t/me` → `"permissions": []`.
  - `GET /api/t/tickets/mine` → `403 MSG-30 "Thiếu quyền TICKET_VIEW_OWN"`; `GET /api/t/tickets/form-catalog` → `403 "Thiếu quyền TICKET_CREATE"`.
  - Cùng lúc `GET /api/t/users/4` trả `effectivePermissions` đủ 7 quyền, và `GET /internal/users/me/access-profile` (dùng cho trợ lý) cũng tính vai trò theo chức danh.
- **Kỳ vọng:** quyền của một người = vai trò gán trực tiếp ∪ vai trò mặc định của chức danh (tài liệu đặc tả màn *Hồ sơ nhân viên*: "gán vai trò mặc định theo chức danh").
- **Nguyên nhân (đọc mã `d2936dc`):** ba chỗ tra quyền chỉ đọc `user_roles`:
  - `services/auth-service/.../auth/service/PermissionCacheService.java:26` (dùng cho `/me`).
  - `services/org-service/.../org/service/OrganizationService.java:3979` (`hasPermission`).
  - `services/ticket-service/.../ticket/service/TicketApplicationService.java:2386` (`hasPermission`).
  Trong khi `OrganizationService.internalAccessProfile()` (`:207-215`) đã hợp `user_roles` với `position_roles`.
- **Đề xuất:** dùng chung một câu tra quyền có `union` với `position_roles` (nên đặt ở `libs/common`), xoá khoá đệm quyền khi đổi chức danh hoặc vai trò mặc định của chức danh.
- **Ảnh hưởng tới FE:** nhân viên chỉ có vai trò qua chức danh thấy menu trống, không gửi được đơn. Trợ lý (lọc theo `access-profile`) và các service Java (lọc theo `user_roles`) cho cùng một người hai tập quyền khác nhau.
- **Rà soát mã nguồn 17/11/2026:** `auth-service`, `org-service` và `ticket-service` hiện đều hợp quyền từ `user_roles` với `position_roles`; kiểm thử hồi quy backend đã chạy đạt. Cần kiểm lại `/me`, danh sách đơn và các thao tác theo quyền trên môi trường sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** tạo vai trò `QA_INHERIT` chỉ có `TICKET_VIEW_OWN`, gán làm vai trò mặc định của chức danh, tạo nhân viên chỉ giữ chức danh (không gán vai trò trực tiếp). `GET /api/t/me` trả đúng 1 quyền kế thừa; `GET /api/t/tickets/mine` trả 200. Sửa quyền của vai trò qua `PUT /api/t/roles/{id}` → `/me` nhận quyền mới ngay (đệm quyền được xoá). Bỏ vai trò khỏi chức danh qua `PUT /api/t/positions/{id}` → `/me` còn 0 quyền. `GET /api/t/roles` và `/api/t/positions` đếm `holderCount` theo cả người giữ trực tiếp lẫn qua chức danh. Dữ liệu thử đã xoá sau kiểm.
- **Kiểm theo vai trò 19/11/2026 (phía frontend):** hai nhân viên QA chỉ giữ chức danh có vai trò mặc định `STAFF` nhận đủ 6 quyền ở `/api/t/me`, gửi được đơn; Trưởng phòng nhận 15 quyền của `MANAGER` qua chức danh và `managedDepartmentIds: [2]`. Giao diện hiện và chặn màn đúng tập quyền. **Đạt.**

### BE-50 — Thêm bước vào quy trình luôn lỗi 500 · Critical

- **Phân hệ / Màn hình:** Doanh nghiệp > Quy trình > *Thêm bước*; kéo theo mẫu đơn, đơn từ, xử lý đơn, báo cáo, tra cứu đơn của trợ lý.
- **Mức độ:** Critical
- **Endpoint:** `POST /api/t/workflows/{id}/steps` (EP-07-12); `POST /api/t/workflows/{id}/duplicate` (EP-07-06) dùng cùng hàm.
- **Request:**

  ```json
  {"stepName":"QA_TEST_ Trưởng đơn vị duyệt","stepCode":"QA_DUYET","stepType":"APPROVAL",
   "approverType":"DEPARTMENT_MANAGER","approverRankLevel":null,"approverUserId":null,"approverRoleId":null,
   "handlingDepartmentId":null,"fallbackUserId":1,"slaHours":24}
  ```

- **Response thực tế:** `500 MSG-59` (mã tham chiếu `7451e7e6-a9af-4c82-a0f6-e5a6b755e408`).
- **Kỳ vọng:** 201 kèm bước vừa thêm.
- **Nguyên nhân (đọc mã `d2936dc`):** `services/workflow-service/.../workflow/service/WorkflowService.java:558-561` — câu `insert into workflow_steps(…)` truyền cột thứ 6 `assignment_value` (kiểu `JSONB`) bằng `?` trơn, nên PostgreSQL từ chối chuỗi `varchar`. Câu `update` cùng tệp đã viết `assignment_value=?::jsonb`.
- **Đề xuất:** đổi thành `?::jsonb`; thêm kiểm thử Testcontainers PostgreSQL cho *tạo quy trình → thêm bước → xuất bản → gắn mẫu đơn → gửi đơn*.
- **Các bước tái hiện:** tạo một quy trình nháp, bấm *Thêm bước*.
- **Ảnh hưởng tới FE:** không quy trình nào có bước nên không xuất bản được (`422 MSG-82`), không gắn được vào mẫu đơn (`422 MSG-81`), không tạo được đơn. Toàn bộ luồng đơn từ và bốn hàm tra cứu đơn của trợ lý chưa kiểm được với dữ liệu thật.
- **Rà soát mã nguồn 17/11/2026:** câu `INSERT` đã ép `assignment_value` sang `jsonb` bằng `?::jsonb`; `mvn test` toàn reactor đạt. Chưa có kiểm thử PostgreSQL đầu cuối cho cả luồng tạo đơn.
- **Kiểm trên bản deploy 18/11/2026:** thêm bước, xuất bản quy trình, gắn mẫu đơn và xuất bản đều thành công; luồng tạo/gửi/duyệt đơn được kiểm đến `APPROVED`. Lỗi gửi đơn riêng do siêu dữ liệu null được ghi ở BE-65 và đã sửa, triển khai.

### BE-65 — Gửi đơn lỗi khi siêu dữ liệu bước có giá trị null · Critical

- **Phân hệ / Màn hình:** Doanh nghiệp > Tạo đơn > Gửi đơn; chi tiết đơn và thông tin bước phía frontend.
- **Tái hiện:** gửi mẫu đơn gắn quy trình có `assigned_by_rule=null` (siêu dữ liệu hợp lệ khi bước không dùng luật gán).
- **Phản hồi thực tế:** lần gửi đầu trả `500 MSG-59`; lỗi xảy ra khi dựng `frontendSteps` cho phản hồi sau khi lưu đơn.
- **Nguyên nhân:** `Set.of(...).contains(value)` ném `NullPointerException` nếu `value` là null. Cùng kiểu siêu dữ liệu `created_from` cũng có thể null.
- **Sửa và kiểm chứng 18/11/2026:** kiểm tra null trước khi so khớp giá trị siêu dữ liệu; thêm kiểm thử hồi quy cho cả `assigned_by_rule` và `created_from`. Kiểm thử đơn vị và toàn bộ kiểm thử của `ticket-service`, `common` đạt. Ảnh `2026.11.18.1` đã triển khai; lần gửi lại trực tiếp trả thành công và đơn được duyệt đến `APPROVED`.

### BE-66 — Mã đơn không theo định dạng tài liệu · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > mọi màn có mã đơn; trợ lý — hàm xem chi tiết đơn theo mã.
- **Thực tế:** đơn đầu tiên của `ptit` mang mã `TK-2026-000001`. `TicketApplicationService.java:182` (`7d6b13f`) sinh `"TK-" + năm + "-" + khoá đơn 6 chữ số` khi gửi; không dùng bảng `code_sequences` (bảng này không có trong migration doanh nghiệp — BE-31).
- **Kỳ vọng:** `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`, ví dụ `NGHI_PHEP-202611-0001`, đánh số lại theo từng mã mẫu đơn mỗi tháng, sinh qua `code_sequences` có khoá dòng (tài liệu CSDL, tài liệu đặc tả mục mã đơn).
- **Đã thử với mã hiện tại (19/11/2026):** giao diện chịu được — danh sách, chi tiết, ô *Tìm theo mã đơn* (gõ `TK-2026-000001`, `tk-2026-000001` hay `000001` đều ra đơn), thông báo đều hiện đúng. **Trợ lý thì không**: hàm xem chi tiết đơn kiểm mã theo khuôn `<MÃ_MẪU>-<6 chữ số>-<4 chữ số>` trước khi tra, nên câu "Đơn TK-2026-000001 đang ở bước nào?" luôn được trả lời là không tìm thấy đơn — xem RBE-21 ở `docs/rag-backend-issues.md`. Chưa hỏi được trên bản deploy vì Gemini đang lỗi (RBE-23); kết luận rút từ mã và khuôn kiểm.
- **Đề xuất:** sinh mã theo tài liệu qua `code_sequences` (`SELECT … FOR UPDATE` theo mã mẫu và tháng); đơn đã có giữ mã cũ.
- **Kiểm theo vai trò 19/11/2026:** ba đơn mới mang mã `TK-2026-000002`, `000003`, `000004` — đánh số tăng theo khoá đơn của cả doanh nghiệp, không theo mẫu đơn và tháng.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — đơn mới vẫn mang mã `TK-2026-000005` → `TK-2026-000013`.
- **Soát mã 23/11/2026 (`6d83ae1`):** **đã sửa** — `nextTicketCode` sinh `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>` qua `code_sequences` (migration `V16`, khoá dòng `FOR UPDATE`). **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **chưa kiểm được** — mọi lần gửi đơn trả 500 (BE-97), không đơn mới nào có mã.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — mã đơn `QA-TEST-1909-202611-0001` → `0007`, `E2E_20261118-202611-0001` → `0002`, đúng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`, tăng đúng thứ tự.

### BE-67 — *Hàng đợi việc chung* luôn trả 500 · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Hàng đợi việc chung.
- **Endpoint:** `GET /api/t/tickets/queue?page=0&size=20` (EP-08-28).
- **Thực tế:** `500 MSG-50` mỗi lần, cả khi mở màn lẫn F5, với cả quản trị lẫn nhân viên thường (mã tham chiếu `23c4678b-d706-4d4f-8e7c-debc8ff410b7`, `21f36c35-b0b7-476f-a86d-4900b3bd80f2`, `c2af8a80-7d6f-4f18-9257-2b7cdf07585d`), với quản trị `ptit` có `TICKET_PROCESS`.
- **Kỳ vọng:** 200 — danh sách rỗng khi không có bước nào thuộc hàng đợi chung.
- **Ảnh hưởng tới FE:** màn báo "Không tải được dữ liệu"; luật chọn *hàng đợi chung* không dùng được.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — `GET /api/t/tickets/queue` trả `500 MSG-50` với cả bốn vai. Trang *Đơn từ* cũng gọi `queue?size=1` để đếm việc chung, nên lỗi lộ ra (hai lỗi đỏ trong console) ngay ở màn danh sách đơn chính của mọi người.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — `GET /api/t/tickets/queue` trả 200 (danh sách rỗng) với quản trị và nhân viên.

### BE-68 — Bốn điểm cuối mẫu đơn và đơn lệch kiểu · High · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > Lịch sử phiên bản mẫu đơn; Thiết kế mẫu đơn (gắn quy trình, xuất bản); Chi tiết đơn — tab *Tiến độ xử lý*.
- **Thực tế (đơn id 1, mẫu đơn id 2 của `ptit`):**

  | Điểm cuối | Trả về | Kiểu frontend |
  |---|---|---|
  | `GET /api/t/forms/{id}/versions` (EP-06-18) | `{ "versions": [ { id, versionNumber, fieldsSnapshot: {"null":false,"type":"jsonb","value":"…"} … } ] }` — bọc đối tượng, cột JSONB trả nguyên đối tượng `PGobject` | mảng `FormVersion { id, version, status, archiveReason, workflowName, createdAt, createdBy, fieldCount }` |
  | `GET /api/t/forms/{id}/workflow-check` (EP-06-11) | `{ workflowLinked, workflowCount }` | `WorkflowCheck { resolvable, missing[] }` |
  | `GET /api/t/forms/{id}/publish-check` (EP-06-14) | `{ issues: [], publishable }` | mảng `PublishCheck { no, passed, message, missing?, quota? }` |
  | `GET /api/t/tickets/{id}/timeline` (EP-08-15) | `{ "timeline": [ { id, workflowStepId, assigneeUserId, status, comment, actionAt, stepOrder } ] }` — bọc đối tượng, chỉ có khoá người | mảng `TimelineEntry { id, action, actor, onBehalfOf, target, comment, actionDate, ticketStepId, stepName, submissionRound }` |

- **Ảnh hưởng tới FE:** trang *Lịch sử phiên bản mẫu đơn* báo "Không tải được dữ liệu"; tab *Tiến độ xử lý* của đơn chỉ dựng được từ danh sách bước — thiếu thời điểm gửi, thời điểm duyệt và ý kiến duyệt "E2E QA approval"; hộp kiểm trước khi gắn quy trình / xuất bản mẫu đơn không hiện được điều kiện nào đạt, điều kiện nào trượt.
- **Đề xuất:** trả đúng kiểu ở `sflow-frontend/src/features/form-template/types/form.ts` (`FormVersion`, `WorkflowCheck`, `PublishCheck`) và `sflow-frontend/src/features/ticket/types/ticket.ts` (`TimelineEntry`); giải cột JSONB thành giá trị JSON như đã làm ở BE-57.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — trang *Lịch sử phiên bản mẫu đơn* vẫn báo "Không tải được dữ liệu" với cả ba vai; `GET /api/t/forms/{id}/versions` bọc `{versions}` và `fieldsSnapshot` là đối tượng PGobject (`{"null":false,"type":"jsonb","value":"…"}`); `workflow-check` trả `{workflowLinked, workflowCount}`, `publish-check` trả `{publishable, issues}`, tham chiếu trường trả `{references}`, dòng thời gian bọc `{timeline}` — đều khác kiểu frontend.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **phần lớn hết** — `publish-check` trả mảng `{no, passed, message, missing?}`, `workflow-check?workflowId=` trả `{resolvable, missing, workflowId}`, tham chiếu trường trả mảng — khớp kiểu frontend. Lịch sử phiên bản (mảng, `fieldsSnapshot` đã giải) và dòng thời gian (mảng `TimelineEntry`) đúng kiểu theo mã nhưng chưa có dữ liệu để kiểm (BE-97, BE-98).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — lịch sử phiên bản, kiểm quy trình, tham chiếu trường, kiểm xuất bản, dòng thời gian đều đúng kiểu.

### BE-69 — Đơn đã duyệt có `completedAt` rỗng; quy trình đếm sai đơn đang chạy · Medium

- **Endpoint:** `GET /api/t/tickets/{id}` (EP-08-14) · `GET /api/t/workflows/{id}` (EP-07-04).
- **Thực tế:** đơn `TK-2026-000001` `status: "APPROVED"` nhưng `completedAt: null`; quy trình id 1 trả `runningTicketCount: 1` dù đơn duy nhất đã duyệt. Thân chi tiết đơn còn trả kèm bản snake_case của cùng dữ liệu (`ticket_code`, `submitter_id`, `completed_at`…) và cột `data` dạng `PGobject`.
- **Nguyên nhân (đọc mã):** `submit()` chỉ ghi `completed_at` khi đơn kết thúc ngay lúc gửi; nhánh duyệt bước cuối không ghi. `detail()` lấy hàng SQL gốc rồi thêm khoá camelCase vào cùng đối tượng.
- **Ảnh hưởng tới FE:** chi tiết đơn hiện "Đơn đã được duyệt ngày . Tổng thời gian xử lý: 23 giờ 36 phút" — thiếu ngày, thời gian tính tới lúc xem thay vì lúc duyệt; trang quy trình báo "có 1 đơn đang chạy" và cảnh báo khi sửa quy trình dù không còn đơn nào chạy; báo cáo thời gian hoàn tất sẽ thiếu đơn.
- **Đề xuất:** ghi `completed_at` ở mọi nhánh chuyển sang `APPROVED` / `REJECTED` / `CANCELLED`, điền bù cho đơn cũ; đếm đơn đang chạy theo `status = 'PENDING'`; bỏ khoá snake_case khỏi phản hồi.
- **Kiểm theo vai trò 19/11/2026:** đơn `TK-2026-000002` (`APPROVED`) và `TK-2026-000003` (`REJECTED`, `revisionCount: 1`) đều `completedAt: null`. Nguyên nhân `runningTicketCount` đọc được ở mã: đếm đơn có trạng thái khác `DRAFT`, `CANCELLED` (`WorkflowService.java:99`) — tính cả đơn đã duyệt, bị từ chối.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — đơn `APPROVED`, `REJECTED`, `CANCELLED` mới tạo đều có `completedAt: null`. Phía frontend đã chịu được (không còn in "ngày ."), nhưng thời gian xử lý, ngày kết thúc vẫn không hiện được.
- **Soát mã 23/11/2026 (`6d83ae1`):** **đã sửa** — `completed_at` ghi ở mọi nhánh kết thúc, `V16` điền bù cho đơn cũ; đếm đơn đang chạy theo `status = 'PENDING'`; chi tiết đơn bỏ khoá snake_case. Còn: huỷ đơn đang chờ hiệu chỉnh không ghi `completedAt` (nhỏ, bỏ qua). Chưa kiểm được trên bản deploy (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — đơn đã duyệt có `completedAt`; quy trình đếm đúng 2 đơn đang chạy.

### BE-70 — Kỳ hợp đồng của doanh nghiệp lặp dòng khi có hai hoá đơn · Medium

- **Endpoint:** `GET /api/admin/tenants/{id}/subscriptions` (EP-03-20) và khối `subscriptions` của `GET /api/admin/tenants/{id}` (EP-03-11).
- **Thực tế:** doanh nghiệp 8 trả kỳ id 12 **hai lần**, một dòng kèm hoá đơn `INV-20261115BD43285F` (`CANCELLED`), một dòng kèm `INV-2026111580DA1076` (`PAID`). Ở cả hai doanh nghiệp, `no` bằng khoá kỳ (`ptit`: 15, 16, 13…) thay vì số thứ tự 1, 2, 3 trong doanh nghiệp; `meta` của EP-03-20 vẫn `null`. Phía doanh nghiệp (`GET /api/billing/subscriptions`) đánh `no` đúng 1 → 5.
- **Kỳ vọng:** mỗi kỳ một dòng, hoá đơn hiện hành (chưa huỷ) gắn vào `invoice`; `no` đếm từ 1 theo thời điểm tạo.
- **Ảnh hưởng tới FE:** tab *Hợp đồng* của chi tiết doanh nghiệp hiện hai dòng cùng một kỳ, cột *Kỳ số* nhảy số.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn, nặng hơn** — kỳ id 12 của `qa-test-1236` nay lặp **ba** dòng (thêm hoá đơn id 3); `no` vẫn bằng khoá kỳ (`ptit`: 15, 16, 13, 14, 10).
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — doanh nghiệp 7, 8 mỗi kỳ một dòng, `no` đếm 1 → 6 và 1 → 3, có `meta`.

### BE-71 — Đăng nhập quản trị nền tảng thỉnh thoảng trả 500 · Medium

- **Endpoint:** `POST /api/admin/auth/login` (EP-04-01).
- **Thực tế:** đúng tài khoản `system_admin`, 2 trong 13 lần trả `500 MSG-59` "Đã xảy ra lỗi hệ thống nên thao tác chưa được thực hiện…" (mã tham chiếu `3d73a924-8ef1-4afd-8e5b-135dc6968997`); 10 lần thử liền sau đó đều 200.
- **Kỳ vọng:** luôn 200 với tài khoản đúng.
- **Ảnh hưởng tới FE:** người quản trị thỉnh thoảng thấy câu lỗi hệ thống ở màn đăng nhập, bấm lại thì vào được. Nhóm backend tra nhật ký theo mã tham chiếu (nghi bể Master DB hoặc ghi nhật ký `LOGIN` trong cùng giao dịch).
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **không tái hiện** — 15 lần liền trước khi cụm ngắt và 20 lần sau khi bật lại đều 200. Đề xuất đóng nếu nhóm backend không thấy lại trong nhật ký.

### BE-72 — Phiên bản cấu trúc đích thấp hơn phiên bản doanh nghiệp đang chạy · Low

- **Endpoint:** `GET /api/admin/schema/versions` (EP-03-34) · khối `connection` của `GET /api/admin/tenants/{id}`.
- **Thực tế:** `targetVersion: "13"`, `latestSchemaVersion: "13"`, trong khi `ptit` có `schemaVersion: "14"` (đã chạy `V14`).
- **Kỳ vọng:** phiên bản đích lấy từ migration doanh nghiệp mới nhất có trong mã (`V14`).
- **Ảnh hưởng tới FE:** trang *Nâng cấp cấu trúc* và tab kết nối hiện doanh nghiệp "mới hơn bản đích"; doanh nghiệp tạo mới sẽ bị coi là cần nâng cấp nhầm chiều nếu đích được dùng để so.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — `targetVersion: "13"`, `ptit` ở `14`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — `targetVersion: "16"`, `ptit` ở `16`.

### BE-73 — Không dựng được mẫu đơn + quy trình chạy được từ giao diện · Critical · BE · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > Cấu hình quy trình; Thiết kế mẫu đơn.
- **Thực tế (19/11/2026, quản trị `ptit`):**
  1. Tạo quy trình (`POST /api/t/workflows` — thân theo tài liệu API: `workflowCode`, `workflowName`, `description`), thêm hai bước hợp lệ, xuất bản → `422 MSG-82`. `GET /workflows/{id}/validation` báo trượt phép 1 (ghi `BR-41`) và phép 7 (ghi `BR-38`) — mã nguồn (`WorkflowService.java:191`, `:197`) cho thấy hai phép này thực ra là *quy trình đã trỏ một mẫu đơn* và *mẫu đơn đó đã xuất bản*.
  2. Tạo mẫu đơn gắn quy trình nháp đó → `422 MSG-81` "Chỉ được gán quy trình đã xuất bản".
  3. Tạo mẫu đơn không gắn quy trình, thêm trường, xuất bản → được (`PUBLISHED`). Sửa mẫu đơn để gắn quy trình (`PUT /api/t/forms/{id}` kèm `workflowId`, như giao diện gửi) → `409 MSG-34` "Chỉ có thể sửa mẫu đơn ở trạng thái DRAFT".
  4. Chỉ gỡ được bằng một đường giao diện không có: `PUT /api/t/workflows/{id}` kèm `formId` (trường tài liệu API không có) → xuất bản quy trình được. Nhóm backend dựng dữ liệu E2E ngày 18/11 cũng đi đường này.
- **Kỳ vọng (tài liệu CSDL, tài liệu đặc tả):** quy trình độc lập, không trỏ mẫu đơn; **mẫu đơn trỏ quy trình** (`form_templates.workflow_id`), xuất bản quy trình chỉ cần đủ điều kiện về bước (có ít nhất một bước, ít nhất một bước không điều kiện, người xử lý hợp lệ); sửa mẫu đơn đang dùng thì máy chủ sinh bản nháp phiên bản mới (`FormSaveResult.redirectedFromId`). Mã quy tắc ghi ở phép kiểm cũng phải đúng nội dung.
- **Ảnh hưởng tới FE:** quản trị doanh nghiệp tự cấu hình qua giao diện **không bao giờ** có được mẫu đơn nào gửi được — chặn toàn bộ nghiệp vụ đơn từ của doanh nghiệp mới.
- **Đề xuất:** bỏ điều kiện *quy trình phải có mẫu đơn* khỏi phép kiểm xuất bản; dùng `form_templates.workflow_id` làm liên kết; cho sửa mẫu đơn đã xuất bản theo cơ chế phiên bản (BE-31).
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — dựng lại từ đầu: tạo quy trình → thêm bước → xuất bản trả `422 MSG-82`; tạo mẫu đơn kèm `workflowId` của quy trình nháp trả `422 MSG-81`; sửa quy trình đúng như giao diện gửi (không có `formId`) rồi xuất bản vẫn `422`. Chỉ đường vòng `PUT /api/t/workflows/{id}` kèm `formId` mới xuất bản được. **Thêm:** sửa mẫu đơn đã xuất bản (`PUT /api/t/forms/{id}`, `PUT …/fields`) và khôi phục phiên bản (`POST …/restore-version`) đều trả `409 MSG-34` "Chỉ có thể sửa mẫu đơn ở trạng thái DRAFT". Tài liệu API (mục *Sao chép khi sửa*) chốt: sửa bản `PUBLISHED` thì sinh bản nháp `version + 1`, trả kèm `redirectedFromId` — nên hiện mẫu đơn đã xuất bản không có cách nào sửa.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn** — đã sửa phần chính: quy trình xuất bản độc lập, không cần mẫu đơn (phép kiểm 1 → 7 nay về bước); mẫu đơn trỏ quy trình qua `form_templates.workflow_id` (`V15`); sửa bản đã xuất bản sinh bản nháp phiên bản mới (`editableVersion`). Còn: (1) **một quy trình chỉ gắn được một mẫu đơn** — tạo mẫu đơn thứ hai cùng quy trình trả `409 MSG-34` "Quy trình đã được gán cho mẫu đơn khác" (`FormService.java:942`), trong khi tài liệu cho quy trình dùng chung (danh sách mẫu đơn của quy trình); (2) theo mã, **sửa mẫu đơn đã xuất bản kèm `workflowId` vẫn hỏng**: bản nháp mới chép `workflow_id`, rồi phép kiểm trên so theo **khoá dòng** nên đụng chính bản đã xuất bản cùng mã → `409`. Giao diện luôn gửi `workflowId` khi lưu thông tin mẫu đơn. Nên so theo mã mẫu đơn (`form_code`), hoặc bỏ hẳn ràng buộc một-một. Xuất bản mẫu đơn mới bị chặn hoàn toàn — BE-98.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — sửa mẫu đơn đã xuất bản như giao diện (kèm `workflowId`) `409 MSG-34` "Quy trình đã được gán cho mẫu đơn khác"; mẫu đơn thứ hai dùng chung quy trình cũng `409`. Sửa trường thì được.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — một quy trình đã xuất bản gắn hai mẫu đơn, cả hai xuất bản được và cùng hiện ở danh mục tạo đơn; `GET /api/t/workflows/{id}` có `formCount: 2`. Sửa thông tin hoặc trường của mẫu đơn đang dùng trả bản nháp mới (`redirectedFromId` là bản cũ), xuất bản bản nháp được.

### BE-74 — Bước sau giao cho chính người gửi và tự đánh dấu xong ngay lúc gửi · Critical

- **Phân hệ / Màn hình:** Doanh nghiệp > Gửi đơn; Chi tiết đơn.
- **Cấu hình:** bước 1 *Trưởng phòng duyệt* (`DEPARTMENT_MANAGER`); bước 2 *Nhân viên thực hiện* (`TASK`, theo vai trò `STAFF`, luật chia đều). Nhóm ứng viên bước 2: người gửi và một nhân viên khác.
- **Thực tế:** cả ba đơn `TK-2026-000002` → `000004`, ngay sau khi gửi, bước 2 đã `status: "DONE"`, giao cho **chính người gửi** (`assignedByRule: "ROUND_ROBIN"`), trong khi bước 1 mới bắt đầu. Trưởng phòng duyệt bước 1 xong thì đơn `APPROVED` luôn — bước thực hiện không ai làm.
- **Kỳ vọng:** thứ tự phân công bốn giai đoạn — giải nhóm → thay người đang uỷ quyền → **loại người gửi**, người bị khoá, người đã xử lý đơn → áp luật chọn; bước chưa tới lượt ở trạng thái chờ, không tự xong.
- **Ảnh hưởng tới FE:** mọi quy trình có bước giao theo vai trò, bộ phận, cấp bậc mà nhóm có người gửi đều bị bỏ bước; tiến độ đơn hiện "Hoàn tất" cho bước chưa ai làm.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — quy trình hai bước (Trưởng phòng duyệt → nhân viên thực hiện theo vai trò, luật chia đều): lúc gửi, bước 2 đã giao cho chính người gửi và ở `COMPLETED`; Trưởng phòng duyệt bước 1 là đơn thành `APPROVED`, nhân viên thực hiện không nhận được việc.
- **Soát mã 23/11/2026 (`6d83ae1`):** **còn một phần** — `resolveAssignee` (`TicketApplicationService.java:1885`) đã loại người gửi, người bị khoá, người đã xử lý đơn; bước chưa tới lượt để `WAITING`, không tự xong. Nhưng người cho **mọi bước được chọn ngay lúc gửi**, nên phép loại *người đã xử lý đơn* không bao giờ có tác dụng (ví dụ Trưởng phòng duyệt bước 1 vẫn có thể được chia việc bước 2 theo vai trò), và uỷ quyền bắt đầu sau lúc gửi không áp vào bước sau. Đề xuất: chỉ chọn người khi bước tới lượt. Chưa kiểm được trên bản deploy (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — gửi đơn thì bước 2 đã có người giữ ngay (`WAITING` kèm người nhận), chưa đợi bước 1 xong.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — lúc gửi chỉ bước 1 có người giữ, bước 2 `WAITING` không người; trưởng phòng duyệt xong mới giao bước 2 (chia đều) cho nhân viên thực hiện, không giao lại cho người vừa duyệt.

### BE-75 — Uỷ quyền nhận người không đủ quyền; quản trị không ghi đè được người xử lý · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Uỷ quyền phê duyệt; Chi tiết đơn — ghi đè người xử lý.
- **Thực tế:**
  - `GET /api/t/tickets/delegations/candidates` của Trưởng phòng chỉ gợi ý *PTIT Admin*, nhưng `POST /api/t/tickets/delegations` với `toUserId` là một nhân viên **không có `TICKET_APPROVE`** vẫn `201`. Đơn gửi sau đó giao bước duyệt cho nhân viên này (`delegatedFrom` = Trưởng phòng); `allowedActions` của nhân viên ghi `["APPROVE"]` nhưng bấm duyệt → `403 MSG-30` "Thiếu quyền TICKET_APPROVE". Trưởng phòng mở đơn không có thao tác nào (`403` "Bạn không được giao bước này"). Đơn kẹt.
  - Quản trị doanh nghiệp (đủ 37 quyền, có `TICKET_REASSIGN`) ghi đè người xử lý bước đó sang Trưởng phòng → `422 MSG-100` "Người nhận ngoài đơn vị bạn phụ trách"; `GET /tickets/{id}/reassign-candidates` của quản trị trả rỗng. Chỉ Trưởng phòng tự nhận lại được (trong đơn vị mình).
  - `allowedActions` của Trưởng phòng lặp `APPROVE` hai lần.
- **Kỳ vọng:** chỉ nhận người uỷ quyền nằm trong danh sách ứng viên (đủ quyền xử lý bước); quản trị doanh nghiệp ghi đè được ở mọi đơn vị; `allowedActions` khớp đúng kiểm quyền của thao tác, không lặp.
- **Ảnh hưởng tới FE:** người dùng tạo được uỷ quyền làm kẹt đơn, mà người quản trị không gỡ được qua giao diện.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — Trưởng phòng uỷ quyền cho nhân viên không có `TICKET_APPROVE`: ba đơn mới đều tới người nhận uỷ quyền, `allowedActions` của người đó là `["APPROVE"]` nhưng duyệt trả `403 MSG-30`. Quản trị doanh nghiệp: `reassign-candidates` trả rỗng, ghi đè sang Trưởng phòng trả `422 MSG-100` "Người nhận ngoài đơn vị bạn phụ trách". **Thêm:** huỷ uỷ quyền không trả bước đang treo về người uỷ quyền — ba đơn (`TK-2026-000005` → `000007`) kẹt hẳn.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **phần lớn hết** — ứng viên uỷ quyền chỉ gồm người có `TICKET_APPROVE`; uỷ quyền cho nhân viên không có quyền duyệt trả `400 MSG-58` "Người được uỷ quyền phải đang hoạt động và có quyền xử lý bước"; huỷ uỷ quyền chạy. Theo mã: huỷ uỷ quyền trả bước đang treo về người uỷ quyền; quản trị doanh nghiệp ghi đè được ở mọi đơn vị; `allowedActions` không lặp. Hai phần sau chưa kiểm được (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** phần ghi đè **đã hết** — ứng viên ghi đè `200`, quản trị ghi đè bước không người sang trưởng phòng chạy. Còn: huỷ uỷ quyền thì đơn đang chờ người nhận uỷ quyền vẫn ở họ; người uỷ quyền mở đơn có `allowedActions: []`.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — uỷ quyền cho nhân viên không có quyền duyệt bị chặn `400 MSG-58`; đơn gửi trong lúc uỷ quyền giao phó phòng (`delegatedFrom` là trưởng phòng); huỷ uỷ quyền → bước trả về trưởng phòng; quản trị ghi đè sang phó phòng được.

### BE-76 — Thông báo trỏ đơn theo mã, nội dung dùng mã trạng thái thô · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Thông báo (chuông, Trung tâm thông báo).
- **Thực tế:** `link` của thông báo đơn là `/tickets/TK-2026-000003` (mã đơn); giao diện mở `/t/ptit/tickets/TK-2026-000003` → gọi `GET /api/t/tickets/TK-2026-000003` → `400 MSG-58` → trang "Không tìm thấy nội dung". Nội dung là "Đơn của bạn đã chuyển sang trạng thái REJECTED" (cả `title` lẫn `content`), không có mã đơn, trạng thái để nguyên mã.
- **Kỳ vọng:** `link` theo khoá đơn (`/tickets/{id}`; yêu cầu hiệu chỉnh `/tickets/{id}/revise`) như giao diện dựng; nội dung theo mẫu thông báo trong tài liệu đặc tả (nêu mã đơn, tên trạng thái bằng lời).
- **Ảnh hưởng tới FE:** bấm thông báo nào về đơn cũng ra trang không tìm thấy; người nhận không biết đơn nào.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — thông báo `link` vẫn `/tickets/TK-2026-000009`, nội dung "Đơn của bạn đã chuyển sang trạng thái REJECTED" (mã trạng thái thô, không nêu mã đơn).
- **Soát mã 23/11/2026 (`6d83ae1`):** **còn một phần** — đường dẫn theo khoá đơn (`/tickets/{id}`, hiệu chỉnh `/tickets/{id}/revise`), câu nêu mã đơn và trạng thái bằng lời. Nhưng thông báo giao bước lúc **gửi đơn** được ghi trước khi đơn có mã và đổi trạng thái (`TicketApplicationService.java:164` gọi trước `:167`) → người duyệt nhận "Đơn #15 đang là nháp — có bước mới chờ bạn xử lý". Chưa kiểm được trên bản deploy (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — thông báo lúc gửi: "Đơn #17 đang là nháp — có bước mới chờ bạn xử lý"; thông báo các bước sau đã ghi đúng mã đơn.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — thông báo lúc gửi: "Đơn QA-TEST-2308-202611-0001 đang chờ xử lý — có bước mới chờ bạn xử lý", đường dẫn `/tickets/28`; bước kế, chuyển tiếp, uỷ quyền đều nêu mã đơn.

### BE-77 — Tám điểm cuối đọc không kiểm quyền · High · Bảo mật

- **Phân hệ / Màn hình:** Doanh nghiệp — tổ chức, quy trình, uỷ quyền.
- **Thực tế:** nhân viên chỉ có `FORM_VIEW`, `KNOWLEDGE_QUERY`, `ORG_VIEW`, `TICKET_CREATE`, `TICKET_PROCESS`, `TICKET_VIEW_OWN` gọi được (200):

  | Điểm cuối | Quyền theo tài liệu API |
  |---|---|
  | `GET /api/t/users`, `GET /api/t/users/{id}` — trả cả thư điện tử, số điện thoại, đơn vị, vai trò của mọi người | `USER_VIEW` |
  | `GET /api/t/roles`, `GET /api/t/roles/{id}`, `GET /api/t/permissions` | `ROLE_VIEW` |
  | `GET /api/t/positions` | `POSITION_VIEW` |
  | `GET /api/t/workflows`, `GET /api/t/workflows/{id}` | `WORKFLOW_VIEW` (danh sách: hoặc `FORM_EDIT`) |
  | `GET /api/t/tickets/delegations` | `DELEGATION_MANAGE` |

  Các điểm cuối khác thử cùng lúc chặn đúng (`/api/audit-logs`, `/api/orgs/branding`, `/api/billing/*`, `/api/reports/tickets`, `/api/t/tickets/department`).
- **Kỳ vọng:** `403 MSG-30` khi thiếu quyền, đúng cột quyền của tài liệu API. Chỗ nào giao diện cần danh bạ người (ô chọn người) thì dùng điểm cuối danh bạ rút gọn, không trả hồ sơ đầy đủ.
- **Ảnh hưởng:** bất kỳ nhân viên nào cũng đọc được hồ sơ cá nhân của toàn doanh nghiệp — trái quy định bảo vệ dữ liệu cá nhân mà hệ thống cam kết ở thông báo quyền riêng tư.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn** — nhân viên thường (chỉ có quyền của vai *Nhân viên*) đọc được: danh sách và hồ sơ nhân viên khác (`/api/t/users`, `/api/t/users/{id}` — có thư, điện thoại, ngày sinh), vai trò và quyền, chức danh, quy trình, danh sách mẫu đơn mọi trạng thái, cây đơn vị. Xuất danh sách nhân viên và dữ liệu cá nhân thì chặn đúng (403).
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — nhân viên thường gọi `/api/t/users`, `/api/t/users/{id}`, `/api/t/roles`, `/api/t/roles/{id}`, `/api/t/permissions`, `/api/t/positions`, `/api/t/workflows`, `/api/t/workflows/{id}`, `/api/t/tickets/delegations` đều `403 MSG-30` nêu đúng quyền thiếu. Giao diện chỉ gọi `/api/t/users` ở các màn tổ chức nên không vỡ màn nào.

### BE-78 — Danh sách *liên quan* lệch quyền xem chi tiết; không xoá được chức danh, đơn vị chỉ còn người đã ẩn danh · Low

- **Thực tế:**
  - Nhân viên từng được giao bước 1 (qua uỷ quyền) rồi bị ghi đè sang người khác: `GET /api/t/tickets/related` vẫn liệt kê ba đơn, nhưng mở chi tiết thì giao diện báo "Không tìm thấy" (BE trả 404 vì người này không còn là người được giao).
  - Sau khi ẩn danh cả ba nhân viên QA: chức danh ghi `holderCount: 0` nhưng `DELETE /api/t/positions/{id}` → `409 MSG-34` "Chức vụ đang được sử dụng"; `DELETE /api/t/departments/{id}` → `422 MSG-77` "đang có nhân viên".
- **Kỳ vọng:** danh sách *liên quan* và quyền xem chi tiết dùng cùng một điều kiện; người đã ẩn danh không giữ chức danh, không tính là thành viên đơn vị khi xoá.
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **phần 1 đã hết** — Trưởng phòng mở chi tiết các đơn đã xử lý xong trong danh sách *liên quan* đều 200. **Phần 2 còn, mở rộng:** chức danh, đơn vị chỉ còn người đã ẩn danh vẫn không xoá được (`409 MSG-34`, `422 MSG-77`); vai trò có `holderCount: 0` (đã gỡ hết khỏi nhân viên) vẫn `409` "Vai trò đang được gán cho nhân viên"; quy trình đã lưu trữ không xoá được (câu báo "Không thể xóa quy trình đang hoạt động"); mẫu đơn đã lưu trữ không xoá được (câu báo "Chỉ có thể sửa mẫu đơn ở trạng thái DRAFT") nên lĩnh vực chứa nó cũng không xoá được.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — xoá được chức danh, đơn vị chỉ còn người đã ẩn danh, quy trình đã lưu trữ, mẫu đơn nháp. Lưu ý: cách sửa coi cả người **đang bị khoá** như người đã nghỉ — BE-100.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **lỗi lại** — dọn dữ liệu QA: sáu nhân viên đã ẩn danh (`deleted-18` → `deleted-23`), danh sách chức danh ghi `holderCount: 0`, đơn vị 7 không còn nhân viên, không có đơn vị con; vẫn xoá chức danh `409 MSG-34`, vai trò `409 MSG-34`, đơn vị `422 MSG-77`. Hôm 23/11 đã xoá được — bản sửa BE-100 (tính người bị khoá là đang giữ) có lẽ tính luôn cả người đã ẩn danh.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn** — xoá đơn vị 7, 8, chức danh 11 → 14, vai trò 11, 14 của đợt 8 (chỉ còn người đã ẩn danh) vẫn `422 MSG-77` / `409 MSG-34`. Người bị khoá vẫn chặn xoá đúng (BE-100).
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `anonymizeUser()` ghi `ANONYMIZED` thay vì `INACTIVE` (giữ nguyên `deleteUser()`), cộng thêm `V17__normalize_anonymized_users.sql` backfill các bản ghi cũ đã có dấu `deleted-<id>`; tenant migration applied **2/2 active tenants**. Chạy lại ca xoá đơn vị / chức danh / vai trò của các đợt 8, 9; người `INACTIVE` bình thường vẫn phải chặn xoá.
- **Kiểm lại 28/11/2026:** **hết** — xoá được chức danh 2, 3, 11 → 18, vai trò 11, 14, 16, 19, đơn vị 2, 7 → 10 (chỉ còn người đã ẩn danh). Chức danh, vai trò, đơn vị chỉ có người **bị khoá** vẫn bị chặn `409` / `422` — đúng.

### BE-79 — Doanh nghiệp đã chấm dứt chuyển lại được về *Đang hoạt động* · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Chi tiết doanh nghiệp.
- **Endpoint:** `PATCH /api/admin/tenants/{id}/status` (EP-03-16).
- **Tái hiện:** `qa-test-1236` (id 8, `TERMINATED` từ 15/11/2026) — gửi `{"targetStatus":"ACTIVE","reason":"QA_TEST_"}`.
- **Thực tế:** `200`, doanh nghiệp về `ACTIVE`, nhật ký ghi `TENANT_RESUME`. Sau đó gia hạn kỳ hợp đồng cũng được (`201`). Khi chấm dứt lại, `terminatedAt` bị ghi mốc mới — đồng hồ 90 ngày trước khi được xoá dữ liệu tính lại từ đầu.
- **Kỳ vọng:** `TERMINATED` là trạng thái cuối theo máy trạng thái doanh nghiệp của tài liệu đặc tả — chỉ còn thao tác xoá dữ liệu sau 90 ngày; chuyển khác trả `409`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — `qa-test-1236` (`TERMINATED`) chuyển `ACTIVE` trả `409 MSG-34` "Doanh nghiệp đã chấm dứt; chỉ có thể xoá dữ liệu sau 90 ngày".

### BE-80 — Hoá đơn đã huỷ vẫn đánh dấu đã thu được · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Hoá đơn.
- **Endpoint:** `POST /api/admin/invoices/{id}/mark-paid` (EP-03-30).
- **Tái hiện:** lập hoá đơn cho kỳ id 12 của `qa-test-1236` → `POST …/cancel` (200) → `POST …/mark-paid {"note":"QA_TEST_"}`.
- **Thực tế:** `200 {"paidAt":"…","newExpireDate":"2028-11-15","gatewayCheck":"SKIPPED"}` — hoá đơn `INV-20261121687D9090` đã huỷ thành đã thu, hạn dùng doanh nghiệp bị gia hạn, nhật ký ghi `PAYMENT_RECONCILE`; báo cáo doanh thu tính thêm khoản này.
- **Kỳ vọng:** chỉ hoá đơn `PENDING` / `FAILED` đánh dấu đã thu được; hoá đơn `CANCELLED` trả `409 MSG-34`.
- **Soát mã 23/11/2026 (`6d83ae1`):** **đã sửa** — chỉ hoá đơn `PENDING` / `FAILED` đổi trạng thái được, còn lại `409 MSG-34`; câu `UPDATE` có điều kiện trạng thái. **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** chưa kiểm được: lập hoá đơn mới trả 500 (BE-81).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — huỷ hoá đơn 5 rồi đánh dấu đã thu: `409 MSG-34` "Chỉ hoá đơn chờ thanh toán hoặc thanh toán lỗi…".

### BE-81 — Trang thanh toán công khai không dùng được · High · Hợp đồng

- **Phân hệ / Màn hình:** Quản trị nền tảng > Chi tiết hoá đơn (*Sao chép liên kết thanh toán*); trang thanh toán và trang kết quả thanh toán (mở từ thư, không đăng nhập).
- **Endpoint:** `GET /api/admin/invoices/{id}/payment-link` (EP-03-31), `GET /api/payment/invoices/{invoiceNo}` (EP-03-53), `POST /api/payment/invoices/{invoiceNo}/create-url` (EP-03-54).
- **Thực tế:**
  - Liên kết sao chép là `{"url":"/api/payment/invoices/3"}`: đường **API** theo **khoá** hoá đơn, không có `exp`, `sig` — mở ra là JSON `404 MSG-32`. Trong mã không chỗ nào sinh liên kết có chữ ký (`signSha256` chỉ dùng để kiểm).
  - `GET /api/payment/invoices/INV-…` không chữ ký → `404`; chữ ký sai kèm `exp=9999999999` → `500 MSG-50`.
  - `POST …/create-url` không mã thông báo → `401 MSG-16` "Cần đăng nhập" — khách bấm *Thanh toán* từ thư không đăng nhập nên không bao giờ tới được cổng.
  - Trang `/pay/<số hoá đơn>` và `/pay/<số hoá đơn>/result` trên giao diện báo "Không tìm thấy".
- **Kỳ vọng:** `payment-link` trả địa chỉ trang đầy đủ `https://sflow.io.vn/pay/<invoiceNo>?exp=…&sig=…` (cũng là liên kết trong thư hoá đơn); `create-url` nhận chữ ký thay cho đăng nhập; chữ ký sai hay hết hạn trả `404` / `410`, không 500.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn** — mã đã làm đúng hướng (`paymentLink` trả `https://sflow.io.vn/pay/<số>?exp=…&sig=…`; `create-url` công khai, kiểm chữ ký; chữ ký sai `404`, hết hạn `410`; thư hoá đơn dùng cùng liên kết). Nhưng trên bản deploy `GET /api/admin/invoices/3/payment-link` trả `500 MSG-50` (`4ec1663e-f417-437f-bf4e-926a2bfb150e`) và **lập hoá đơn** `POST /api/admin/invoices` cũng `500 MSG-59` (`dc36f67b-abe1-40c1-881e-c8545a8203ae`, kỳ 12 — ngày 21/11 vẫn lập được). Nguyên nhân theo mã: khoá ký `sflow.payment.vnpay-secret` mặc định rỗng (`OrganizationService.java:135`) và không có trong `infra/`; `signSha256` (`:2592`) dựng `SecretKeySpec` từ chuỗi rỗng → `IllegalArgumentException`. Lập hoá đơn nay gọi `signedPaymentPageUrl` để ghi liên kết vào thư (`:1655`) nên hỏng theo. Cần: đặt khoá VNPay sandbox vào Secret của `org-service`, và báo lỗi cấu hình rõ ràng khi khoá trống thay vì 500.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — liên kết thanh toán `500`; lập hoá đơn `500 MSG-59` **nhưng hoá đơn vẫn được ghi** (id 5, 6 `PENDING`, doanh nghiệp `qa-test-1236`) — giao dịch không được huỷ khi lỗi.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — lập hoá đơn `200` (không còn 500); liên kết thanh toán có `exp`, `sig`; trang công khai đúng chữ ký `200` kèm thông tin hoá đơn, sai chữ ký / thiếu chữ ký / hết hạn `404 MSG-32`; tạo giao dịch không đăng nhập trả đường VNPay sandbox, chữ ký sai `404`. Ghi thêm BE-116.

### BE-82 — Chuyển tiếp bước luôn trả 500 · High

- **Phân hệ / Màn hình:** Đơn từ > Chi tiết đơn > *Chuyển tiếp*.
- **Endpoint:** `GET /api/t/tickets/{id}/forward-candidates` (EP-08-19), `POST /api/t/tickets/{id}/forward` (EP-08-20).
- **Tái hiện:** Trưởng phòng đang giữ bước 1 của `TK-2026-000010`.
- **Thực tế:** `forward-candidates?mode=ANY` → `500 MSG-50`; `mode=ESCALATE` → `{"candidates":[]}` (bọc đối tượng, rỗng dù có cấp trên); `POST …/forward {"mode":"ANY","toUserId":10,…}` → `500 MSG-59`.
- **Kỳ vọng:** danh sách ứng viên dạng trang của kiểu `CandidatePerson`; chuyển tiếp thành công, ghi vào dòng thời gian; quá 7 bước thì từ chối như tài liệu đặc tả.
- **Soát mã 23/11/2026 (`6d83ae1`):** **đã sửa** — câu ứng viên chuyển tiếp không còn dùng bí danh cột trong `WHERE`; trả mảng `CandidatePerson` (khớp `getPage` của giao diện); chuyển tiếp ghi dòng thời gian và nhật ký. Chưa kiểm được (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — ứng viên chuyển tiếp `ANY`, `ESCALATE` `200`; chuyển tiếp chạy, bước ghi `FORWARDED`.

### BE-83 — Quy trình nhận quá 7 bước · High

- **Phân hệ / Màn hình:** Quy trình > Cấu hình bước.
- **Endpoint:** `POST /api/t/workflows/{id}/steps` (EP-07-12).
- **Thực tế:** quy trình nháp thêm liền tới bước thứ 8 đều `200`.
- **Kỳ vọng:** quy tắc tối đa 7 bước mỗi quy trình (BR-51) — bước thứ 8 trả `422`. Giao diện đã khoá nút ở 7 bước, nhưng gọi thẳng API thì lọt.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — bước thứ 8 trả `422 MSG-90` "Đã đạt giới hạn 7 bước mỗi quy trình".

### BE-84 — Nhập nhân viên hàng loạt hỏng · High · Hợp đồng

- **Phân hệ / Màn hình:** Tổ chức > Nhân viên > *Nhập từ tệp*.
- **Endpoint:** `GET /api/t/users/import/template` (EP-05-35), `POST /api/t/users/import/preview` (EP-05-36).
- **Thực tế:** tệp mẫu trả `200` với thân JSON `{"format":"json","columns":["username","fullName","email","departmentCode","roleCodes"]}` (137 byte) — giao diện lưu thành `mau-nhap-nhan-vien.xlsx` mở không được. Xem trước với tệp `.xlsx` hay `.txt` đều `500 MSG-59`.
- **Kỳ vọng:** tệp mẫu là `.xlsx` thật; xem trước đọc `.xlsx`, trả kết quả từng dòng; tệp sai loại trả `400 MSG-84`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — tệp mẫu là `.xlsx` thật (3.466 byte, ba trang tính: nhân viên, mã đơn vị, mã vai trò); xem trước bằng chính tệp mẫu trả từng dòng; tệp `.txt` trả `400 MSG-84` "Chỉ nhận tệp XLSX".
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **lỗi lại** — tải tệp mẫu (XLSX, đúng) rồi xem trước bằng chính tệp đó: `400 MSG-84` "Thiếu cột username hoặc fullName" lúc 19:10, `200` lúc 19:25 sau khi org-service khởi động lại (BE-106). Nguyên nhân (đọc mã `master`): `importTemplate()` dựng các trang bằng `new LinkedHashMap<>(Map.of("Nhan vien", …, "Phong ban", …, "Vai tro", …))` — `Map.of` không giữ thứ tự và xáo theo mỗi lần JVM khởi động, nên trang *Nhan vien* lúc đứng đầu lúc không; bộ đọc chỉ đọc trang đầu. Đề xuất: `put` lần lượt vào `LinkedHashMap`.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — tải tệp mẫu năm lần (trước và sau ba lần org-service khởi động lại trong đợt), xem trước bằng chính tệp mẫu đều `200`, một dòng hợp lệ; tệp chữ `400 MSG-84`.

### BE-85 — Tạo vai trò, chức danh, quy trình trùng mã trả 500 · Medium

- **Endpoint:** `POST /api/t/roles` (EP-05-18), `POST /api/t/positions` (EP-05-13), `POST /api/t/workflows` (EP-07-03).
- **Thực tế:** gửi lại đúng thân vừa tạo thành công → `500 MSG-59` ở cả ba (đơn vị, lĩnh vực, mẫu đơn trùng mã thì được chặn).
- **Kỳ vọng:** `409 MSG-61` kèm ô lỗi `roleCode` / `positionCode` / `workflowCode`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — vai trò, chức danh, quy trình trùng mã trả `409 MSG-61` kèm ô `roleCode` / `positionCode` / `workflowCode`.

### BE-86 — Vai trò nhận mã quyền không tồn tại · Medium

- **Endpoint:** `POST /api/t/roles` (EP-05-18), `PUT /api/t/roles/{id}` (EP-05-19).
- **Thực tế:** `permissionCodes: ["KHONG_CO"]` → `200`, vai trò lưu nguyên mã đó (`permissionCount: 1`).
- **Kỳ vọng:** chỉ nhận mã trong 37 quyền có sẵn; mã lạ trả `400 MSG-58` kèm ô `permissionCodes`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — tạo hoặc sửa vai trò với `KHONG_CO` trả `400 MSG-58` kèm ô `permissionCodes`; vai trò giữ nguyên quyền cũ.

### BE-87 — Tải ảnh đại diện luôn trả 500 · Medium

- **Phân hệ / Màn hình:** Hồ sơ cá nhân.
- **Endpoint:** `PUT /api/t/profile/avatar` (EP-04-18).
- **Thực tế:** ảnh PNG 1×1 hợp lệ → `500 MSG-59`; tệp chữ → cũng `500`. Cùng ảnh đó tải làm logo doanh nghiệp (`PUT /api/orgs/branding/logo`) thì được.
- **Kỳ vọng:** ảnh hợp lệ lưu được, trả `avatarUrl`; tệp không phải ảnh trả `400 MSG-84`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn một phần** — ảnh PNG nhỏ lưu được (trả `avatarUrl` dạng `data:image/png;base64,…`), tệp chữ trả `400 MSG-84`; nhưng ảnh PNG hợp lệ 1,5 MB (dưới trần 2 MB của mã) trả `500 MSG-59` (`92ed8e3d-f22b-49d1-8ed1-c3334b8e5a78`) — cùng nguyên nhân BE-88.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn một phần — ảnh nhỏ được; ảnh 1,5 MB (dưới trần 2 MB) `500`.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — ảnh PNG 1,5 MB `200`; tệp chữ `400 MSG-84` "Chỉ nhận ảnh đại diện PNG hoặc JPEG".

### BE-88 — Tệp đính kèm vượt cỡ trả 500 · Medium

- **Endpoint:** `POST /api/t/tickets/{id}/attachments` (EP-08-43).
- **Thực tế:** trường tệp đặt `maxSizeMb: 1`; tệp 1 MB + 19 byte → `500 MSG-59`. Đuôi không cho phép thì đúng `400 MSG-84`; tải về, xoá tệp đúng. Tải tệp đã xoá → `404` với câu "Không tìm thấy đơn" (nên là "không tìm thấy tệp").
- **Kỳ vọng:** vượt cỡ trả `400 MSG-84` nêu cỡ tối đa.
- **Soát mã 23/11/2026 (`6d83ae1`):** **còn** — không service nào đặt `spring.servlet.multipart.max-file-size` (mặc định 1 MB) và `GlobalExceptionHandler` không bắt `MaxUploadSizeExceededException`, nên **mọi tệp trên 1 MB** (đính kèm, ảnh đại diện, tệp nhập nhân viên, logo) trả 500 thay vì `400 MSG-84` — đã thấy trên bản deploy ở ảnh đại diện 1,5 MB (BE-87). Thêm: cỡ và đuôi riêng của trường tệp (`maxSizeMb`, `allowedExtensions`) bị bỏ qua vì cột `validation_rules` kiểu `jsonb` đọc ra `PGobject`, không phải `String` (`TicketApplicationService.java:594`) — chỉ còn trần chung 10 MB và danh sách đuôi chung. Câu "Không tìm thấy đơn" khi tải tệp đã xoá đã sửa thành "Không tìm thấy tệp đính kèm".
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — PDF 0,9 MB được; PDF 1,5 MB vượt cỡ trường 1 MB `500` thay vì `400 MSG-84`.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — PDF 0,9 MB `201`; PDF 1,5 MB vượt cỡ trường 1 MB `400 MSG-84` "Tệp vượt dung lượng tối đa 1 MiB"; đuôi ngoài cấu hình `400 MSG-84`.

### BE-89 — Nhật ký doanh nghiệp thiếu phần lớn thao tác · Medium

- **Phân hệ / Màn hình:** Hệ thống > Nhật ký hoạt động.
- **Endpoint:** `GET /api/audit-logs` (EP-02-01).
- **Thực tế:** sau một đợt tạo / sửa / xoá cấp tổ chức, đơn vị, chức danh, vai trò, lĩnh vực, mẫu đơn, quy trình, thương hiệu, đăng nhập của nhiều người, nhật ký chỉ có `USER_CREATE`, `USER_DELETE`, `USER_RESET_PASSWORD`, `USER_ANONYMIZE`, `USER_EXPORT_DATA`, `LOGOUT`, `LLM_KEY_CHANGE`.
- **Kỳ vọng:** đủ các thao tác quan trọng theo tài liệu yêu cầu (đăng nhập, phân quyền, cấu hình tổ chức, mẫu đơn, quy trình, thương hiệu, ghi đè người xử lý).
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **phần lớn hết** — sau một lượt thao tác, nhật ký có `LOGIN`, `ORG_CHANGE`, `ROLE_CHANGE`, `PERMISSION_CHANGE`, `FORM_CREATE`, `FORM_EDIT`, `WORKFLOW_CHANGE`, `USER_*`. Thương hiệu, ghi đè người xử lý, chuyển tiếp có trong mã, chưa kiểm được.

### BE-90 — Dòng thời gian của đơn thiếu sự kiện · Medium · Hợp đồng

- **Endpoint:** `GET /api/t/tickets/{id}/timeline` (EP-08-15).
- **Thực tế:** dòng thời gian chỉ là danh sách bước (`workflowStepId`, `assigneeUserId`, `status`). Đơn đã thu hồi (`TK-2026-000004`, `TK-2026-000011` trước khi gửi lại) trả `{"timeline":[]}`; đơn bị từ chối có bước 1 `COMPLETED` (không phải từ chối) và không có dòng gửi, yêu cầu hiệu chỉnh, gửi lại. Giao diện vì vậy không biết ai từ chối, lý do gì.
- **Kỳ vọng:** mỗi hành động (`SUBMIT`, `APPROVE`, `REJECT`, `REQUEST_REVISION`, `RESUBMIT`, `RECALL`, `FORWARD`, `REASSIGN`) một dòng kiểu `TimelineEntry` (người làm, thay mặt ai, ý kiến, thời điểm) — gộp xử lý cùng BE-68.
- **Soát mã 23/11/2026 (`6d83ae1`):** **còn** — dòng thời gian nay đọc bảng `ticket_approval_logs` (`V16`) và trả mảng `TimelineEntry`; gửi, gửi lại, thu hồi, từ chối, hiệu chỉnh, chuyển tiếp, ghi đè đều ghi dòng. Nhưng **mọi lần duyệt được ghi thành `REQUEST_REVISION`**: `TicketApplicationService.java:1756` so `"APPROVE".equals(action)` trong khi điểm cuối duyệt truyền `"APPROVED"`. Giao diện sẽ hiện "Yêu cầu hiệu chỉnh" cho mọi bước đã duyệt. Sửa: so với `"APPROVED"`. Chưa kiểm được trên bản deploy (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — đơn duyệt hai bước, dòng thời gian ghi `REQUEST_REVISION` cả hai lần thay vì `APPROVE`; trang chi tiết đơn hiện "Yêu cầu hiệu chỉnh".
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — dòng thời gian ghi đúng `SUBMIT`, `APPROVE` (kèm người nhận bước kế), `REQUEST_REVISION`, `RESUBMIT`, `REJECT`, `RECALL`, `FORWARD`, `REASSIGN`, mỗi dòng đúng người làm và bước.

### BE-91 — `allowedActions` lặp và báo thao tác không làm được · Low

- **Thực tế:** người giữ bước nhận `["APPROVE","REJECT","REQUEST_REVISION","APPROVE","FORWARD","REASSIGN"]` (lặp `APPROVE`). Đơn `RECALLED` báo `["RESUBMIT"]` nhưng `POST …/resubmit` trả `409 MSG-104` "Đơn không còn ở trạng thái yêu cầu hiệu chỉnh" — đường đúng là sửa như nháp rồi gửi (đã chạy được).
- **Kỳ vọng:** mỗi thao tác một lần; đơn đã thu hồi không báo `RESUBMIT`.
- **Soát mã 23/11/2026 (`6d83ae1`):** **đã sửa** — `allowedActions` khử lặp; đơn đã thu hồi không còn báo `RESUBMIT`. Chưa kiểm được (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — `allowedActions` không còn lặp `APPROVE`; đơn đã thu hồi không báo `RESUBMIT`.

### BE-92 — Xuất dữ liệu cá nhân chỉ có hồ sơ · Medium

- **Endpoint:** `GET /api/t/users/{id}/personal-data` (EP-05-33).
- **Thực tế:** chỉ có `exportedAt`, `user` — không có đơn đã gửi, bước đã xử lý, uỷ quyền, thông báo, phiên hỏi đáp trợ lý (phần trợ lý xem RBE-16).
- **Kỳ vọng:** tài liệu yêu cầu đòi kết xuất **toàn bộ** dữ liệu cá nhân của một người; mỗi phân hệ góp một phần như khuôn `sections` của hợp đồng tích hợp trợ lý.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn, nặng hơn** — mã đã dựng đủ khuôn `PersonalData` của giao diện (định danh, liên hệ, tổ chức, vai trò, đơn, số bước đã xử lý, uỷ quyền, thông báo, phần trợ lý), nhưng `GET /api/t/users/{id}/personal-data` trả `500 MSG-50` với cả nhân viên QA lẫn quản trị (`868b6d3f-00b6-49e7-9b9c-9bb449e8c8bd`, `6857a8f4-bbfb-46bb-8812-b7a6f1c28c58`, `ecd553bf-865e-4f44-9216-1ade7328aec7`). Nguyên nhân theo mã: các khối được dựng bằng `Map.of(...)` (`OrganizationService.java:4551` trở đi) với giá trị có thể `null` (giới tính, ngày sinh, đơn vị, chức danh) — `Map.of` ném `NullPointerException`. Dùng `HashMap` / `LinkedHashMap`.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — xuất dữ liệu cá nhân `500` (cả nhân viên chưa có giới tính, ngày sinh lẫn quản trị).
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — `GET /api/t/users/{id}/personal-data` `200` với nhân viên chưa có giới tính, ngày sinh; có đủ hồ sơ, liên hệ, tổ chức, vai trò, đơn, số bước đã xử lý, uỷ quyền, thông báo và khối `assistant` của trợ lý.

### BE-93 — Bảng điều khiển luôn báo chưa xuất bản quy trình · Low

- **Endpoint:** `GET /api/reports/dashboard` (EP-10-06).
- **Thực tế:** `configWarnings.setup` có `{"key":"workflows","done":false}` trong khi `ptit` có hai quy trình `PUBLISHED` — mục *Tạo và xuất bản quy trình* trên bảng điều khiển không bao giờ được tích.
- **Kỳ vọng:** `done: true` khi có ít nhất một quy trình đã xuất bản.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — mục *Tạo và xuất bản quy trình* `done: true`.

### BE-94 — Kiểm dữ liệu và câu báo nhỏ · Low

- `PUT /api/t/profile` nhận ngày sinh `2999-01-01`.
- Xoá quy trình đã lưu trữ báo "Không thể xóa quy trình đang hoạt động"; xoá mẫu đơn đã lưu trữ báo "Chỉ có thể sửa mẫu đơn ở trạng thái DRAFT"; tải tệp đính kèm đã xoá báo "Không tìm thấy đơn".
- **Kỳ vọng:** ngày sinh không ở tương lai; câu báo nói đúng đối tượng và lý do.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — `PUT /api/t/profile` với `birthDate: 2999-01-01` trả `400 MSG-58` "Ngày sinh không được ở tương lai"; câu báo xoá quy trình / mẫu đơn / tải tệp đã xoá nói đúng đối tượng (theo mã).

### BE-95 — Danh sách hoá đơn lọc theo doanh nghiệp: số tổng vẫn tính mọi doanh nghiệp · Low

- **Endpoint:** `GET /api/admin/invoices?tenantId=7` (EP-03-24).
- **Thực tế:** `data: []` nhưng `meta.summary.paidAmount: 2000` — số tổng của doanh nghiệp khác.
- **Kỳ vọng:** `summary` tính theo đúng bộ lọc.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — lọc `tenantId=10` (không có hoá đơn) trả `summary` toàn số 0.

### BE-96 — Mật khẩu thật của ba tài khoản quản trị nằm trong repo · Medium · Bảo mật

- **Vị trí:** `THONG_TIN_DANG_NHAP.md` ở gốc repo backend (commit `9a9bf00`, 19/11/2026).
- **Thực tế:** tệp ghi chữ thường tên đăng nhập và mật khẩu đang dùng của quản trị nền tảng `system_admin`, quản trị doanh nghiệp `ptit` và tài khoản `admin` của Grafana, kèm lệnh đọc Secret. Repo để riêng tư, nhưng mọi người có quyền đọc, mọi bản sao và lịch sử Git đều giữ các mật khẩu này.
- **Kỳ vọng:** gỡ tệp khỏi repo **và** khỏi lịch sử (`git filter-repo`), đổi cả ba mật khẩu, trao đổi mật khẩu qua kênh riêng. Cùng loại với BE-30.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn** — `THONG_TIN_DANG_NHAP.md` vẫn ở gốc repo tại `6d83ae1`.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** còn — `THONG_TIN_DANG_NHAP.md` vẫn ở gốc repo, cả nhánh `master`.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn** — `THONG_TIN_DANG_NHAP.md` vẫn ở gốc nhánh `master` (`1f5c63e`).

### BE-97 — Gửi đơn luôn trả 500 · Critical

- **Phân hệ / Màn hình:** Đơn từ > Tạo đơn > *Gửi*; gửi lại đơn đã thu hồi.
- **Endpoint:** `POST /api/t/tickets/{id}/submit` (EP-08-06).
- **Tái hiện (23/11/2026, `ptit`):** nhân viên lập nháp trên mẫu đơn đã xuất bản `E2E_20261118` (nháp tạo được, `201`) rồi gửi.
- **Thực tế:** `500 MSG-59` cả ba lần (mã tham chiếu `48ac810e-6adf-40c4-8cf6-f511d51c8a10`, `0e1ada1d-5092-489c-9db7-ad75428a14d4`, `724939fe-c66c-4931-bbf3-15f956f42767`); đơn ở lại `DRAFT`, chưa có mã.
- **Nguyên nhân (đọc mã):** câu kiểm người đủ điều kiện trong `resolveAssignee` (`TicketApplicationService.java:1897`) là `select u.status='ACTIVE' and (u.locked_until …) and not exists(…)` — **không có `FROM users u WHERE u.id = ?`**, và truyền hai tham số cho một dấu `?`. PostgreSQL báo lỗi cú pháp ở mọi bước có ít nhất một ứng viên, nên gửi đơn nào có quy trình giải ra người xử lý cũng 500.
- **Kỳ vọng:** gửi thành công, đơn sang `PENDING`, có mã mới.
- **Đề xuất:** `select u.status='ACTIVE' and (…) and not exists(…) from users u where u.id=?` với hai tham số `ticketId`, `candidate` đúng thứ tự; thêm kiểm thử tích hợp chạy thật trên PostgreSQL cho luồng gửi đơn.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — gửi đơn `200`, sang `PENDING`, có mã.

### BE-98 — Mẫu đơn mới không xuất bản được · Critical

- **Phân hệ / Màn hình:** Mẫu đơn > Thiết kế mẫu đơn > *Xuất bản*.
- **Endpoint:** `GET /api/t/forms/{id}/publish-check` (EP-06-14), `POST /api/t/forms/{id}/publish` (EP-06-15).
- **Tái hiện (23/11/2026):** tạo quy trình hai bước, xuất bản (`PUBLISHED`); tạo mẫu đơn gắn quy trình đó, thêm trường, xuất bản.
- **Thực tế:** phép kiểm số 3 "Quy trình phải ở trạng thái đang dùng" luôn `passed: false`; xuất bản trả `422 MSG-81` "Mẫu đơn chưa đủ điều kiện xuất bản: Quy trình phải ở trạng thái đang dùng" — với cả hai mẫu đơn thử, quy trình đều `PUBLISHED`.
- **Nguyên nhân (đọc mã):** `publishCheck` đọc `f.get("workflowStatus")` (`FormService.java:447`) từ kết quả của `detail()`, nhưng hàm dựng phản hồi đã gói trạng thái vào khối `workflow.status` rồi **xoá** khoá phẳng `workflowStatus` (`:846`). Giá trị luôn `null`.
- **Ảnh hưởng:** doanh nghiệp không tạo được mẫu đơn mới nào dùng được; cộng BE-97 là không gửi được đơn nào.
- **Đề xuất:** đọc `((Map) f.get("workflow")).get("status")`, hoặc truy vấn thẳng `workflows.status` theo `form_templates.workflow_id`.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — mẫu đơn mới gắn quy trình đã xuất bản xuất bản được; chưa gắn quy trình thì `422 MSG-81` "Phải gán quy trình".

### BE-99 — Bước đầu không giải được người xử lý → đơn treo · Medium

- **Phân hệ / Màn hình:** Gửi đơn; Chi tiết đơn — ghi đè người xử lý; Bảng điều khiển — *Đơn chưa có người xử lý*.
- **Thực tế (đọc mã):** trước đợt sửa, bước duyệt không giải được người trả `422 MSG-82` lúc gửi. Nay `resolveAssignee` trả `null` (nhóm ứng viên rỗng hoặc mọi ứng viên bị loại, không có người dự phòng) và đơn vẫn sang `PENDING` với bước không người giữ. Không chỗ nào còn giao cho quản trị dự phòng (`created_from = 'ADMIN_FALLBACK'` chỉ còn ở truy vấn bảng điều khiển), nên bảng điều khiển không báo; còn ghi đè người xử lý đòi bước đã có người giữ (`TicketApplicationService.java:864`, `409 MSG-34` "Bước chưa được giao cho người xử lý") — đơn kẹt vĩnh viễn. Gặp ngay trên `ptit`: quy trình của mẫu đơn `E2E_20261118` giao cho một tài khoản đã khoá.
- **Kỳ vọng:** theo tài liệu đặc tả — không giải được người thì giao người dự phòng / quản trị doanh nghiệp và hiện ở *Đơn chưa có người xử lý*; hoặc chặn gửi với câu báo rõ. Quản trị ghi đè được bước chưa có người.
- **Chưa kiểm được trên bản deploy:** gửi đơn 500 (BE-97).
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — bước không giải được người giao cho quản trị doanh nghiệp, hiện ở bảng điều khiển; quản trị ghi đè sang trưởng phòng được.

### BE-100 — Xoá vai trò, chức danh, đơn vị gỡ dữ liệu của người đang bị khoá · Medium

- **Phân hệ / Màn hình:** Tổ chức > Vai trò / Chức danh / Đơn vị > *Xoá*.
- **Tái hiện (23/11/2026, `ptit`):** nhân viên QA thuộc một đơn vị, giữ một chức danh và một vai trò gán thẳng; khoá nhân viên (`LOCKED`, lý do tạm thời); xoá vai trò, chức danh, đơn vị.
- **Thực tế:** cả ba `200`; hồ sơ nhân viên sau đó `departmentId: null`, `positionId: null`, mất vai trò; mở khoá lại vẫn mất.
- **Nguyên nhân (đọc mã):** bản sửa BE-78 đếm người giữ theo `status = 'ACTIVE'` và gỡ dữ liệu của mọi người `status <> 'ACTIVE'` (`OrganizationService.java:5312`, `:5454`, `:5589`) — gồm cả `LOCKED`, `INACTIVE`, không chỉ `ANONYMIZED`.
- **Kỳ vọng:** chỉ bỏ qua người đã ẩn danh (`ANONYMIZED`); người bị khoá vẫn tính là đang giữ, chặn xoá như trước.
- **Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **đã hết** — xoá vai trò, chức danh, đơn vị chỉ người bị khoá giữ: `409`, `409`, `422`; mở khoá lại còn đủ dữ liệu.

### BE-101 — Chi tiết gói trả sai mô-đun và thiếu `isActive` · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Gói dịch vụ > *Sửa gói*.
- **Endpoint:** `GET /api/admin/packages/{id}` (EP-03-02).
- **Tái hiện (25/11/2026, bản deploy):** đọc danh sách gói (EP-03-01) rồi chi tiết từng gói 4, 5, 6, 7.
- **Thực tế:** danh sách đúng (ví dụ `PROFESSIONAL`: `features` bật cả ba mô-đun, `isActive: true`). Chi tiết **mọi gói** trả `features: {"tickets": true, "report": false, "ai": false}`, thiếu `isActive`, thêm `featuresJson` (chuỗi JSON đúng) và `active`.
- **Nguyên nhân (đọc mã `master` `912ad4c`):** câu HQL mới `MasterJpaQueryText.Q_3904` đặt bí danh `featuresJson`, `active`; `packageApiItem()` (`OrganizationService.java:3383`) vẫn tìm khoá kiểu SQL cũ `features_json` nên `parseFeatures(null)` trả giá trị mặc định, còn `active` không đổi thành `isActive`.
- **Ảnh hưởng:** trang *Sửa gói* hiện tắt báo cáo, trợ lý của gói đang bật; bấm *Lưu* sẽ ghi cấu hình sai vào gói thật, mọi doanh nghiệp dùng gói mất hai mô-đun. Giao diện (bản 25/11) chặn ở trang *Sửa gói*: phản hồi thiếu `isActive` thì báo "Không tải được dữ liệu" (mục 4.4).
- **Đề xuất:** đặt bí danh `features_json`, `is_active` trong HQL, hoặc cho `packageApiItem()` đọc cả hai cách đặt tên; thêm kiểm thử so khớp chi tiết với danh sách.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — chi tiết gói 4, 5, 6, 7 trả `features`, `isActive` trùng danh sách.

### BE-102 — Doanh nghiệp đã chấm dứt vẫn lập được kỳ hợp đồng mới · Medium

- **Phân hệ / Màn hình:** Quản trị nền tảng > Chi tiết doanh nghiệp > *Hợp đồng*.
- **Endpoint:** `POST /api/admin/tenants/{id}/subscriptions`.
- **Tái hiện (25/11/2026):** `qa-test-1236` (id 8, `TERMINATED`) gửi `{"kind":"RENEW","cycles":1,"note":"QA_TEST_"}`.
- **Thực tế:** `201`, tạo kỳ id 21 `2029-11-15` → `2030-11-15`; mỗi lần gọi thêm một kỳ nối tiếp. Mở lại doanh nghiệp đã bị chặn (BE-79 hết) nhưng lập kỳ thì chưa.
- **Kỳ vọng:** `TERMINATED` là trạng thái cuối — lập kỳ, đổi gói trả `409 MSG-34` như khi mở lại.
- **Nguyên nhân (đọc mã):** `createSubscription()` (`OrganizationService.java:1279`) chỉ kiểm loại kỳ và gói, không kiểm trạng thái doanh nghiệp.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — gia hạn doanh nghiệp đã chấm dứt `409 MSG-34` "Doanh nghiệp đã chấm dứt".

### BE-103 — Sau đợt chuyển JPA, "không tìm thấy" trả `200 {}` hoặc 500 thay vì 404 · Medium

- **Phân hệ:** chung — ticket-service, form-service, org-service.
- **Ví dụ trên bản deploy:** `PATCH /api/t/notifications/1/read` bằng tài khoản không sở hữu thông báo 1 → `200 {"data": {}}` (21/11: `404 MSG-32`); lưu trữ mẫu đơn đã xoá (`POST /api/t/forms/{id}/archive`) → `500`, đúng phải `404`.
- **Nguyên nhân (đọc mã `master`):** chính commit `912ad4c` ghi "Repository proxy của Spring Data đổi null thành Map rỗng" — `firstRow()` trả `{}` khi không có dòng, nên các chỗ kiểm `row == null` không còn bắt; commit đó mới sửa một chỗ. Đếm thô còn chỉ kiểm `== null`: ticket-service 6, form-service 2, org-service 6. Lưu trữ mẫu đơn đã xoá đi tiếp tới `findById(id).orElseThrow()` → `NoSuchElementException` → 500.
- **Không rò rỉ dữ liệu:** câu cập nhật vẫn lọc theo người dùng — không đánh dấu được thông báo của người khác.
- **Đề xuất:** sửa tận gốc trong các `*QueryOperationsImpl.firstRow()` (trả `null` hoặc `Optional` khi rỗng) thay vì vá từng chỗ; đổi `orElseThrow()` không tham số thành `404 MSG-32`; thêm kiểm thử "không tìm thấy" cho các điểm cuối đọc một bản ghi.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **phần lớn hết** — vai trò, nhân viên, quy trình, đơn, lịch sử phiên bản, danh mục tạo đơn, đơn vị không có thật đều `404 MSG-32`; lưu trữ mẫu đơn đã xoá `404`. **Còn:** `GET /api/t/positions/{id}` trả `500 MSG-50` với cả id không có lẫn id có thật (chức danh 15 vừa tạo) — giao diện không gọi điểm cuối này.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — bổ sung controller cho `GET /api/t/positions/{id}` với `operationId` `ep_05_12_detail` (giữ nguyên đường dẫn và mã hợp đồng), gọi `positionContract(id)`; thử với id có thật phải `200`, id giả `404 MSG-32`.
- **Kiểm lại 28/11/2026:** **hết** — `GET /api/t/positions/19` `200` kèm `department`, `defaultRoles`, `holderCount`; tám đường id giả đều `404 MSG-32`.

### BE-104 — Lưu trữ mẫu đơn không kèm lý do trả 500 · Medium

- **Phân hệ / Màn hình:** Mẫu đơn > Danh sách mẫu đơn > *Lưu trữ* (ô lý do không bắt buộc).
- **Endpoint:** `POST /api/t/forms/{id}/archive` (EP-06-16).
- **Tái hiện (25/11/2026):** tạo mẫu đơn nháp, gửi `{}` hoặc `{"reason": null}` — đúng như giao diện gửi khi để trống ô lý do.
- **Thực tế:** `500 MSG-59` (mã tham chiếu `4e633419-2f8d-…`); có lý do thì `200`.
- **Nguyên nhân (đọc mã):** `FormService.archive()` (`FormService.java:539`) ghi nhật ký bằng `Map.of("action", "ARCHIVE", "reason", archiveReason, "actor", actor)` — `Map.of` không nhận giá trị `null`.
- **Đề xuất:** dùng `HashMap`, hoặc bỏ khoá `reason` khi rỗng.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — lưu trữ mẫu đơn với `{"reason": null}` và `{}` đều `200`.

### BE-105 — Báo cáo đơn: lựa chọn mẫu đơn thiếu `categoryId` · Low

- **Phân hệ / Màn hình:** Báo cáo > *Báo cáo đơn* — bộ lọc *Lĩnh vực*, *Mẫu đơn*.
- **Endpoint:** `GET /api/reports/tickets` (EP-10-07), `data.options.forms[]`.
- **Thực tế (25/11/2026):** mỗi mẫu đơn chỉ có `formId`, `formCode`, `formName`; ngày 21/11 có `categoryId`.
- **Nguyên nhân (đọc mã `master`):** câu HQL mới `TicketQueryText.Q_93` không lấy `f.category.id`.
- **Ảnh hưởng:** bộ lọc *Mẫu đơn* không nhóm được theo lĩnh vực — mọi mẫu đơn dồn vào nhóm không lĩnh vực.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — 5/5 lựa chọn mẫu đơn của báo cáo có `categoryId`.

### BE-106 — org-service ngừng trả lời khoảng 2 phút · Info

- **Thời điểm:** 25/11/2026, khoảng 19:19 → 19:21 (giờ Việt Nam).
- **Thực tế:** `GET /api/admin/invoices/export` trả `502`, sau đó mọi điểm cuối của org-service (`/api/orgs/*`, `/api/t/roles`, `/api/admin/*`…) trả `503`; ticket-service vẫn `200`. Tự lên lại lúc 19:21:25 (lần gọi đầu mất 2 giây). Gọi lại đúng chuỗi trước đó hai lượt không tái hiện.
- **Đề xuất:** xem log, sự kiện của pod org-service quanh mốc trên (khởi động lại vì hết bộ nhớ, kiểm tra sống không đạt, hay triển khai lại). Thứ tự trang của tệp mẫu nhập nhân viên đổi sau lần khởi động này (BE-84).
- **Lặp lại 26/11/2026:** org-service ngừng ba lần trong đợt — khoảng 23:12 → 23:14:42, 23:24 → 23:27 và 23:3x → 23:40 (giờ Việt Nam). Mỗi lần: `502` ở lời gọi đầu rồi mọi điểm cuối của org-service `503 "no available server"`; ticket-service vẫn trả lời. Lần 1 rơi vào lúc chạy chuỗi thao tác ghi khu doanh nghiệp (vừa tải ảnh đại diện, xác nhận thông báo dữ liệu cá nhân, sửa thương hiệu); lần 2, 3 lúc bộ đi màn mở lần lượt các trang bằng trình duyệt (khoảng một trang mỗi 9 giây). Không thấy một lời gọi riêng nào gây ra. Cần nhật ký và sự kiện của pod (khởi động lại vì hết bộ nhớ hay kiểm tra sống không đạt).
- **Cập nhật 27/11/2026:** **không đổi** — đợt này không có căn cứ mã hay nhật ký pod để kết luận; org-service `befix4` rollout xong, Ready, 0 restart. Vẫn cần `kubectl logs ... --previous` và `kubectl describe pod` quanh các mốc trên trước khi sửa infra.
- **Kiểm lại 28/11/2026:** **lặp lại** — ngừng một lần khoảng 3 phút (`502` rồi `503 no available server`), **ngay sau** `PUT /api/orgs/branding/logo` với ảnh PNG 1 điểm ảnh. Đợt 26/11 cũng ngừng đúng ở bước thương hiệu của cùng kịch bản (sửa thương hiệu → tải logo). Hai đợt liền ngừng ở cùng chỗ nên nhiều khả năng tải logo làm org-service sập rồi khởi động lại; không gọi lại lần ba để khỏi làm sập cụm. **Đề xuất:** xem nhật ký pod và sự kiện `OOMKilled` / `CrashLoopBackOff` quanh thời điểm tải logo; thử tải logo ở máy.

- **Kiểm lại 30/11/2026:** **lặp lại hai lần** — khoảng 14:49 → 14:51 và 15:25 → 15:26: `/api/t/users`, `/api/t/departments/tree`, `/api/reports/admin/*`, `/api/payment/invoices/*` trả `503` (lần hai Traefik báo `no available server`, tức không còn pod org-service nào nhận yêu cầu); auth, ticket, form, workflow vẫn `200`. `rag-service` trả `500` cho hỏi đáp, danh sách phiên, kho tri thức trong đúng khoảng đó vì phải hỏi org-service hồ sơ quyền. Cả hai lần tự lên lại sau 1–2 phút, không có thao tác nặng nào trước đó.

### BE-107 — `allowedActions` thiếu thu hồi, trả lại hàng đợi; cho *Gửi lại* cả người không gửi đơn · Medium

- **Phân hệ / Màn hình:** Chi tiết đơn — các nút *Thu hồi*, *Trả lại hàng đợi*, *Gửi lại*.
- **Endpoint:** `GET /api/t/tickets/{id}` (EP-08-14), trường `allowedActions`.
- **Thực tế:** người gửi xem đơn `PENDING` chỉ có `["ADD_ATTACHMENT"]` — không có `RECALL` dù `POST /api/t/tickets/{id}/recall` chạy được (đã như vậy từ 21/11, các đợt trước chưa ghi); không bao giờ có `CLAIM`, `RELEASE`; `RESUBMIT` thêm cho mọi người xem đơn `DRAFT`, `REVISION_REQUESTED`, không chỉ người gửi.
- **Nguyên nhân (đọc mã `master`):** `allowedActions()` (`TicketApplicationService.java:2207`) chỉ thêm duyệt, từ chối, hiệu chỉnh, chuyển tiếp, giao lại cho người đang giữ bước; `RESUBMIT` theo trạng thái; `ADD_ATTACHMENT` cho người gửi.
- **Ảnh hưởng:** giao diện hiện nút theo `allowedActions` — người gửi không thấy *Thu hồi*; người nhận việc từ hàng đợi chung không thấy *Trả lại hàng đợi* ở chi tiết đơn (trang hàng đợi chung vẫn nhận việc được); người duyệt thấy *Gửi lại* ở đơn chờ hiệu chỉnh của người khác, bấm thì máy chủ từ chối.
- **Kỳ vọng:** `RECALL` khi người xem là người gửi và bước đầu chưa ai xử lý; `CLAIM` khi bước ở hàng đợi chung và người xem thuộc nhóm ứng viên; `RELEASE` khi người xem đang giữ bước nhận từ hàng đợi; `RESUBMIT` chỉ cho người gửi.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **phần kiểm được đã hết** — người gửi thấy `RECALL` khi chưa bước nào được xử lý, mất `RECALL` sau khi bước 1 được duyệt; người duyệt thấy đủ duyệt / từ chối / hiệu chỉnh / chuyển tiếp / ghi đè; đơn chờ hiệu chỉnh: người gửi thấy `RESUBMIT`, quản trị không thấy. `CLAIM`, `RELEASE` chưa kiểm được vì bước hàng đợi chung bị giao thẳng cho quản trị (BE-113).
- **Kiểm lại 28/11/2026:** **còn một phần** — sau khi nhân viên trong nhóm nhận việc (gọi thẳng API) thì chi tiết đơn có `RELEASE`; người không gửi đơn và quản trị không thấy `RESUBMIT` — đúng. Trước khi nhận, người trong nhóm mở chi tiết đơn bị `404` (BE-119) nên không thấy `CLAIM`.
- **Kiểm lại 30/11/2026 (giao diện ở máy nối bản deploy):** **đã hết** — nhân viên B (thuộc nhóm ứng viên) mở thẳng chi tiết đơn `QATESTHD0939-202611-0002` đang ở hàng đợi: có nút *Nhận việc*; bấm thì `POST …/claim` `200`, trang hiện *Hoàn tất*, *Từ chối*, *Yêu cầu hiệu chỉnh* và *Trả việc về hàng đợi* trong menu *Thêm*; trả việc `200`, đơn quay lại hàng đợi. Nhận từ trang Hàng đợi chung mở đúng đơn vừa nhận.

### BE-108 — Mọi danh sách đơn kèm ô tìm kiếm trả 500 · High

- **Phân hệ / Màn hình:** Đơn từ > *Đơn của tôi*, *Tất cả đơn*, *Đơn được giao*, *Đơn liên quan*, *Đơn của đơn vị* — ô tìm; ô *Tìm theo mã đơn* (Ctrl K) trên thanh trên; trợ lý tra đơn theo mã.
- **Endpoint:** `GET /api/t/tickets`, `/mine`, `/assigned`, `/related`, `/department` kèm `q` (EP-08-08 → EP-08-12).
- **Tái hiện (25/11/2026, `ptit`):** `GET /api/t/tickets/mine?page=0&size=5&q=QA` bằng nhân viên lẫn quản trị doanh nghiệp.
- **Thực tế:** `500 MSG-50` ở mọi danh sách người gọi được xem; bỏ `q` thì `200`.
- **Ảnh hưởng:** gõ vào ô tìm ở trang danh sách đơn → "Không tải được dữ liệu"; ô *Tìm theo mã đơn* không mở được đơn nào (giao diện bản 25/11 báo "Không tải được dữ liệu" thay vì "Không tìm thấy" — mục 4.4); trợ lý hỏi theo mã đơn trả lỗi hệ thống (`sflow-rag` dò đơn qua chính các danh sách này).
- **Kỳ vọng:** tìm theo mã đơn, tiêu đề như ngày 21/11.
- **Ghi chú:** chưa đọc ra câu HQL lỗi — nhánh `q` của bộ dựng truy vấn danh sách đơn sau đợt chuyển JPA; cần log máy chủ.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn** — năm danh sách `GET /api/t/tickets`, `/mine`, `/assigned`, `/related`, `/department` kèm `q` (mã đơn, chữ, số id) đều `500 MSG-50`; hàng đợi chung kèm `q` `200`; `q` rỗng `200`. **Nguyên nhân (đọc mã `1f5c63e`):** bản sửa `searchFilter()` (`TicketApplicationService.java:2517`) thêm `lower(concat(t.data,''))` cho năm danh sách (`includeData = true`; hàng đợi `false` nên chạy). Cột `tickets.data` là `jsonb`; PostgreSQL hiểu `jsonb || ''` là phép nối hai `jsonb` và báo chuỗi rỗng không phải JSON hợp lệ — kiểm thử của nhóm backend chạy trên H2 nên không thấy. **Đề xuất:** `lower(cast(t.data as String))` qua hàm `function('jsonb_to_text'…)` hoặc HQL `str(t.data)`, hoặc tìm trên một cột chữ tiêu đề riêng; thêm kiểm thử chạy trên PostgreSQL (Testcontainers).
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại trên PostgreSQL** — `searchFilter()` dùng `lower(function('concat', t.data, ''))`; Hibernate phát ra SQL `concat(...)` trên cả PostgreSQL và H2, không còn toán tử `||`. Ca hồi quy đã thêm vào `TicketApplicationServiceJpaIntegrationTest`; toàn reactor và riêng ticket-service đạt trên H2. Gọi lại năm danh sách kèm `q`, ô tìm mã đơn trên thanh trên và câu hỏi tra đơn của trợ lý (RBE-21) trên bản deploy trước khi đóng.
- **Kiểm lại 28/11/2026:** **còn** — năm danh sách (`/tickets`, `/mine`, `/assigned`, `/related`, `/department`) kèm `q` là mã đơn, chữ `QA_TEST_` hay số id đều `500 MSG-50`; cùng danh sách không kèm `q` (hoặc `q` rỗng) `200`. Xuất danh sách kèm `q` cũng `500`. **Nguyên nhân có lẽ:** cột `data` khai `@JdbcTypeCode(SqlTypes.JSON)` (`Ticket.java:51`); với PostgreSQL, Hibernate vẫn có thể viết `function('concat', t.data, '')` thành toán tử `||`, mà `jsonb || ''` bị hiểu là nối hai `jsonb` — `''` không phải JSON hợp lệ. Ca hồi quy chạy trên H2 nên không thấy. **Đề xuất:** chuyển `data` sang chữ bằng hàm PostgreSQL mà Hibernate không viết lại (ví dụ truy vấn gốc `t.data::text ILIKE ?`, hoặc chỉ tìm trong trường tiêu đề bằng `jsonb_extract_path_text`); chạy ca hồi quy trên PostgreSQL (Testcontainers) thay vì H2.
- **Kiểm lại 29/11/2026 (`8a0c771`):** **hết** — năm danh sách kèm `q` là mã đơn (`QATESTNP0939-202611-0001`), chữ `QA_TEST_`, số id (`644`) đều `200` và có đúng đơn; `q` không khớp trả `200` rỗng; tìm theo mã đơn bị từ chối trả đúng một đơn; `GET /api/t/tickets/export?q=…` trả tệp Excel.
- **Cập nhật 29/11/2026 (đã sửa, đã deploy):** `searchFilter()` dùng `lower(cast(t.data as string))` (thêm `TicketQueryText.Q_230`–`Q_234`); Hibernate không còn sinh toán tử `||` với `jsonb`. Ca hồi quy chạy được trên PostgreSQL `be108-pg`. Trên bản deploy `ticket-service:2026.11.29.befix1`, năm danh sách `/tickets`, `/mine`, `/assigned`, `/related`, `/department` kèm `q=QA` đều `200`; `q=<mã đơn thật>` trả đúng 1 dòng. Toàn reactor `mvn test` đạt, riêng ticket-service 28/28.

### BE-109 — Mẫu đơn sửa rồi xuất bản lại biến khỏi danh mục tạo đơn · High

- **Phân hệ / Màn hình:** Đơn từ > *Tạo đơn* (danh mục mẫu đơn); Mẫu đơn > sửa mẫu đơn đang dùng rồi *Xuất bản*.
- **Endpoint:** `GET /api/t/tickets/form-catalog`, `GET /api/t/tickets/form-catalog/{formId}` (EP-08-01, EP-08-02).
- **Tái hiện (25/11/2026):** quy trình 11 (đã xuất bản) gắn mẫu đơn `QA-TEST-1909`; xuất bản (dòng mẫu đơn 13), sửa trường rồi xuất bản lại — dòng 15 `PUBLISHED`, dòng 13 lưu trữ (`SUPERSEDED`); `GET /api/t/workflows/11` ghi `formId: 15`.
- **Thực tế:** danh mục chỉ còn hai mẫu khác, không có `QA-TEST-1909`; `GET …/form-catalog/15` → `404 MSG-32`. Mẫu đơn xuất bản một lần (17) vẫn có trong danh mục.
- **Nguyên nhân (đọc mã `master`):** danh mục lọc `f.status='PUBLISHED' and exists(select 1 from Workflow w where w.formId=f.id and w.status='PUBLISHED')` (`TicketQueryText.Q_109`, `Q_110`, `Q_114`). Dòng 15 thoả cả hai điều kiện theo API, nên nghi `workflows.form_id` vẫn trỏ dòng cũ 13 (giá trị `formId` của API quy trình có thể được suy từ phía mẫu đơn), hoặc ticket-service đọc bản quy trình cũ trong bộ nhớ đệm của Hibernate. Kiểm: `select id, form_id from workflows where id = 11;`.
- **Ảnh hưởng:** cách cập nhật mẫu đơn duy nhất trên giao diện (sửa → xuất bản lại) làm mẫu đơn không dùng được nữa; trợ lý cũng không đọc được cấu trúc mẫu đơn của các đơn thuộc mẫu đó.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — mẫu đơn `QA-TEST-2308` sửa trường → bản nháp mới → xuất bản lại: vẫn ở danh mục tạo đơn, `GET /api/t/tickets/form-catalog/{id}` `200`; mẫu thứ hai chung quy trình cũng có mặt.

### BE-110 — Sửa đơn vị nhận mã, tên rỗng và bỏ đơn vị cha · Medium

- **Phân hệ / Màn hình:** Tổ chức > Cây đơn vị > *Sửa đơn vị*.
- **Endpoint:** `PUT /api/t/departments/{id}` (EP-05-09).
- **Tái hiện (25/11/2026, `ptit`, dữ liệu QA):** gửi `{"deptCode": null, "deptName": null, "levelId": null, "parentId": null, "managerId": null, "deputyManagerId": null}` cho đơn vị con 7.
- **Thực tế:** `200`; đơn vị thành `deptCode: null`, `deptName: "null"` (chữ), cấp *Công ty*, không còn đơn vị cha — cây tổ chức có hai gốc. Đã khôi phục ngay về dưới `ROOT`.
- **Kỳ vọng:** `400 MSG-58` kèm ô — mã, tên bắt buộc (tên 3–200 ký tự), cấp bắt buộc; chỉ đơn vị gốc được không có cha.
- **Ghi chú:** giao diện luôn gửi đủ các ô; lỗi lộ ra khi gọi thẳng API, nhưng là lỗ hổng kiểm dữ liệu có thể làm hỏng cây tổ chức.
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **đã hết** — trên đơn vị QA: thân toàn `null`, tên rỗng, bỏ đơn vị cha đều `400 MSG-58` kèm ô (`deptName`, `parentId`); đơn vị không đổi.

### BE-111 — Khởi tạo doanh nghiệp mới kẹt ở bước nạp dữ liệu nền · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > *Khởi tạo doanh nghiệp* (bước *Khởi tạo*); Danh sách doanh nghiệp.
- **Endpoint:** `POST /api/admin/tenants` (EP-03-10), `GET /api/admin/tenants/{id}/provisioning` (EP-03-13).
- **Tái hiện (25/11/2026, người dùng cho phép):** khởi tạo `qa-test-2103` (id 11, gói *Tiêu chuẩn*) qua giao diện lúc 21:03 (giờ Việt Nam).
- **Thực tế:** bước 1 cấp phát vùng dữ liệu (dựng cụm CSDL) xong trong khoảng 1 phút, bước 3 dựng cấu trúc khoảng 1 phút; bước 4 *nạp dữ liệu nền* `RUNNING` từ khoảng 21:05 tới hơn 21:14 — không xong, không lỗi; doanh nghiệp đứng mãi ở `PROVISIONING`. Chạy lại khởi tạo bị chặn vì máy chủ chỉ cho chạy lại doanh nghiệp `PROVISION_FAILED`. Đã chấm dứt lúc 21:14; bước 4 vẫn `RUNNING` sau đó — luồng khởi tạo vẫn treo trên máy chủ.
- **Nghi (đọc mã `master`):** `seedCatalog()` (`TenantBootstrapRepository.java`) dựng mới một `EntityManagerFactory` của Hibernate (quét toàn bộ gói entity) mỗi lần gọi, nối CSDL mới bằng `DriverManagerDataSource` — không bể kết nối, không đặt thời gian chờ kết nối hay câu lệnh. Kẹt khi mở kết nối, khi Hibernate dò siêu dữ liệu, hoặc chờ khoá với giao dịch của bước trước đều không bao giờ hết giờ. Cần log và thread dump của org-service quanh 21:05–21:15 cho tenant 11.
- **Kỳ vọng:** bước nạp dữ liệu nền xong trong vài giây; mọi bước có thời gian chờ tối đa, hết giờ thì ghi `PROVISION_FAILED` kèm lý do để chạy lại được.
- **Ghi thêm:** sau khi chấm dứt, `GET …/provisioning` trả `status: "DELETED"` (giá trị lưu trong CSDL) trong khi chi tiết doanh nghiệp trả `TERMINATED` — kiểu trạng thái doanh nghiệp của giao diện không có `DELETED`. Phía giao diện, trang khởi tạo giữ vòng chờ và thanh tiến độ dừng ở 92% đúng thiết kế (không vượt mốc của bước kế tiếp).
- **Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`):** **còn, đổi nguyên nhân** — khởi tạo `qa-test-2316` (id 12, gói *Tiêu chuẩn*) qua giao diện lúc 23:16: bước 1 → 3 xong trong khoảng 1 phút; bước 4 *nạp dữ liệu nền* `FAILED` ở giây 64, doanh nghiệp `PROVISION_FAILED`, lý do `SEED_CATALOG: Could not assign id from null association 'role' of entity 'com.doan.sflow.domain.entity.RolePermission'`. Hết kẹt (đã có hạn giờ mỗi bước), *Chạy lại khởi tạo* chạy được nhưng lỗi y hệt ngay lập tức. Đã chấm dứt doanh nghiệp. **Nguyên nhân (đọc mã):** `TenantBootstrapRepository.replacePermissions()` dựng `RolePermission` chỉ với khoá ghép `RolePermissionId(roleId, permission)`, không gán `role`; thực thể khai `@MapsId("roleId")` trên quan hệ `role` nên Hibernate lấy khoá từ quan hệ và báo lỗi khi quan hệ rỗng. Chỗ sửa vai trò ở `OrganizationService` (`link.setRole(roleRepository.getReferenceById(roleId))`) làm đúng. **Đề xuất:** thêm `.role(em.getReference(Role.class, roleId))`; thêm kiểm thử khởi tạo một doanh nghiệp trọn sáu bước trên PostgreSQL. Giao diện hiện đúng: thanh tiến độ dừng 86 % "Dừng ở bước 4/6", câu báo lỗi kèm lý do, nút *Chạy lại khởi tạo*. `GET …/provisioning` sau khi chấm dứt vẫn trả `status: "DELETED"` như đợt 8.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — đúng đề xuất ở trên: khi seed quyền gắn `.role(em.getReference(Role.class, roleId))`. Cần khởi tạo một doanh nghiệp QA mới trọn sáu bước trên bản deploy rồi dọn theo §5; hạn giờ 60 giây / bước và 30 giây nạp dữ liệu nền (đợt 25/11) vẫn giữ nguyên.
- **Kiểm lại 28/11/2026:** **hết** — khởi tạo `qa-test-1816` (id 13) qua giao diện: lần đầu dừng ở bước 1 `CREATE_DATABASE timed out after 60s`; *Chạy lại* thì sáu bước `DONE` sau 31 giây, doanh nghiệp `ACTIVE`, trang đăng nhập riêng chạy. Lần đầu hết giờ có lẽ vì dựng cụm CSDL mới mất hơn 60 giây trên máy chạy cụm; chạy lại tiếp tục được. Đã chấm dứt.

### BE-112 — Người giữ bước *thực hiện* không hoàn tất được bước · High

- **Phân hệ / Màn hình:** Chi tiết đơn — nút *Hoàn thành* của bước loại *thực hiện*.
- **Endpoint:** `POST /api/t/tickets/{id}/approve` (EP-08-16); `GET /api/t/tickets/{id}` (EP-08-14), trường `allowedActions`.
- **Tái hiện (26/11/2026, `ptit`, dữ liệu QA):** quy trình hai bước — trưởng phòng duyệt, rồi bước loại *thực hiện* theo vai *Nhân viên* (chia đều). Gửi đơn, trưởng phòng duyệt; bước 2 giao cho nhân viên `qa_test_staffb_2308` (chỉ có vai *Nhân viên* — có `TICKET_PROCESS`, không có `TICKET_APPROVE`).
- **Thực tế:** chi tiết đơn của nhân viên đó báo `allowedActions: ["APPROVE", "REJECT", "REQUEST_REVISION"]`; bấm *Hoàn thành* → `403 MSG-30` "Thiếu quyền TICKET_APPROVE". Đơn dừng ở bước 2, không ai trong nhóm ứng viên làm tiếp được. Các đợt trước không thấy vì bước 2 rơi vào trưởng phòng (có cả hai quyền).
- **Nguyên nhân (đọc mã `1f5c63e`):** workflow-service lưu loại bước *thực hiện* thành `INFO` (`WorkflowService.java:598`, `:637`). Chi tiết đơn đổi `INFO` về `TASK` (`TicketApplicationService.java:2168`) nên `allowedActions` tính theo `TICKET_PROCESS`; còn `action()` đọc `WorkflowStep.getStepType()` thô (`:1652`) — giá trị `INFO` khác `TASK` nên đòi `TICKET_APPROVE`.
- **Kỳ vọng:** bước *thực hiện* chỉ đòi `TICKET_PROCESS`, như tài liệu quyền và như `allowedActions` đang báo.
- **Đề xuất:** ở `action()` coi `INFO` như `TASK` (hoặc chuẩn hoá một lần lúc đọc định nghĩa bước); thêm kiểm thử: nhân viên chỉ có `TICKET_PROCESS` hoàn tất bước *thực hiện*.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `isTaskStep()` nhận cả `TASK` lẫn `INFO` ở `action()` và `allowedActions()`; nhân viên chỉ có `TICKET_PROCESS` bấm *Hoàn thành* không còn `403`.
- **Kiểm lại 28/11/2026:** **hết** — nhân viên chỉ có vai *Nhân viên* giữ bước *thực hiện* bấm hoàn thành `200`, đơn `APPROVED`.

### BE-113 — Bước đầu dùng hàng đợi chung hoặc giao tay bị giao thẳng cho quản trị · High

- **Phân hệ / Màn hình:** Gửi đơn; Xử lý đơn > *Hàng đợi việc chung*; Bảng điều khiển — *Đơn chưa có người xử lý*.
- **Endpoint:** `POST /api/t/tickets/{id}/submit` (EP-08-07), `GET /api/t/tickets/queue` (EP-08-28), `POST /api/t/tickets/{id}/claim` (EP-08-29).
- **Tái hiện (26/11/2026):** quy trình một bước loại *thực hiện*, nhóm ứng viên theo vai *Nhân viên*, luật chọn *hàng đợi chung* (`QUEUE`); mẫu đơn gắn quy trình đó; nhân viên gửi đơn.
- **Thực tế:** bước 1 giao ngay cho *PTIT Admin* (`created_from = ADMIN_FALLBACK`); hàng đợi chung của nhân viên trong nhóm rỗng; nhân viên khác trong nhóm mở đơn `404`, *Nhận việc* `409 MSG-97`.
- **Nguyên nhân (đọc mã):** lúc gửi, `resolveAssignee()` trả `null` có chủ ý với `QUEUE` / `MANUAL` (`TicketApplicationService.java:1928`), nhưng nhánh gửi đơn (`:179` → `:189`) coi `null` là "không có ứng viên" và giao quản trị doanh nghiệp (bản sửa BE-99). Bước sau thì đúng — `activateNextStep()` bỏ qua `QUEUE`, `MANUAL` (`:1753`).
- **Kỳ vọng:** bước đầu `QUEUE` vào hàng đợi chung của nhóm; `MANUAL` để trống chờ người có quyền giao tay; chỉ giao quản trị khi nhóm ứng viên thật sự rỗng.
- **Đề xuất:** ở nhánh gửi đơn chỉ áp phương án quản trị khi luật chọn không phải `QUEUE`, `MANUAL`, giống `activateNextStep()`.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — nhánh gửi đơn chỉ dùng `ADMIN_FALLBACK` khi chiến lược không phải `QUEUE` / `MANUAL`. Kiểm lại luôn cả `CLAIM` / `RELEASE` ở BE-107 (trước đây chưa kiểm được vì bước bị giao thẳng).
- **Kiểm lại 28/11/2026:** **hết** — bước đầu theo vai *Nhân viên* với luật hàng đợi chung: lúc gửi chưa giao ai (`assignee: null`), đơn có trong hàng đợi của người trong nhóm.

### BE-114 — Xuất danh sách đơn trả JSON, không phải tệp Excel · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Đơn từ > danh sách đơn > *Xuất Excel*.
- **Endpoint:** `GET /api/t/tickets/export?scope=…` (EP-08-13).
- **Thực tế (26/11/2026):** `200` với thân JSON `{"success": true, "data": {"count": 18, "items": [...]}}`, không có `Content-Disposition`; tham số `scope` và bộ lọc (trạng thái nhiều giá trị, lĩnh vực, mẫu đơn, khoảng ngày) bị bỏ qua — chỉ đọc `status` (một giá trị) và `q`. Giao diện tải về thành tệp `don-tu.xlsx` không mở được.
- **Nguyên nhân (đọc mã):** `ep_08_13` (`AdditionalTicketContractController.java:280`) trả `ApiResponse.ok(service.export(...))` — chưa dựng tệp như báo cáo đơn (`/reports/tickets/export` đã trả tệp Excel).
- **Kỳ vọng:** tệp `.xlsx` đúng thẻ đang xem (tất cả, của tôi, được giao, liên quan, của đơn vị) và đúng bộ lọc, tiêu đề cột bằng chữ như các tệp xuất khác (BE-29, BE-34).
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `ep_08_13` giữ nguyên đường dẫn, trả `ResponseEntity<byte[]>` với `Content-Disposition: attachment; filename="don-tu.xlsx"` và kiểu `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`; `exportTickets()` đi theo `scope` đang xem, gộp các trang và đọc từng chi tiết đơn (FE dùng `http.download`). Kiểm mở được bằng Excel, đúng tab và bộ lọc.
- **Kiểm lại 28/11/2026:** **hết** — `GET /api/t/tickets/export` trả tệp `.xlsx` (mở được, 2,5–2,9 kB) với `scope` `all`, `mine`, `related`, `assigned`, `department`, kèm lọc trạng thái, sắp xếp; trưởng phòng xuất `assigned`, `department` `200`. Kèm `q` thì `500` (BE-108).

### BE-115 — Người có quyền ghi đè không thấy nút ghi đè người xử lý, giao tay · High · Hợp đồng

- **Phân hệ / Màn hình:** Chi tiết đơn — *Ghi đè người xử lý*, *Giao tay*; Bảng điều khiển — *Đơn chưa có người xử lý*.
- **Endpoint:** `GET /api/t/tickets/{id}` (EP-08-14), trường `allowedActions`.
- **Thực tế (26/11/2026):** quản trị doanh nghiệp (có `TICKET_REASSIGN`) mở đơn đang chờ trưởng phòng: `allowedActions: []`; gọi thẳng `POST /api/t/tickets/{id}/reassign` thì `200`. Trưởng phòng đang giữ bước thì có `REASSIGN`.
- **Nguyên nhân (đọc mã):** `allowedActions()` (`TicketApplicationService.java:2292`) chỉ thêm `REASSIGN` trong nhánh "người xem đang giữ bước".
- **Ảnh hưởng:** giao diện hiện nút theo `allowedActions` — quản trị không ghi đè được người xử lý và không giao tay được bước chưa có người (luật giao tay, bước không giải được người) từ giao diện; bảng điều khiển vẫn đếm *Đơn chưa có người xử lý* nhưng mở ra không làm gì được.
- **Kỳ vọng:** `REASSIGN` cho mọi người có `TICKET_REASSIGN` khi đơn `PENDING`, kể cả bước chưa có người giữ.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — `REASSIGN` được thêm ngoài nhánh "người xem đang giữ bước" khi có `TICKET_REASSIGN`; quản trị thấy nút *Ghi đè người xử lý* / *Giao tay* cả với bước chưa có người giữ.
- **Kiểm lại 28/11/2026:** **hết** — đơn ở bước hàng đợi chưa có người giữ: quản trị thấy `REASSIGN`; ứng viên giao tay `200`.

### BE-116 — Hoá đơn *Đang xử lý* không huỷ, không đánh dấu đã thu được khi khách bỏ dở · Low

- **Phân hệ / Màn hình:** Quản trị nền tảng > Hoá đơn > chi tiết — *Huỷ hoá đơn*, *Đánh dấu đã thu*.
- **Endpoint:** `POST /api/admin/invoices/{id}/cancel` (EP-03-29), `POST /api/admin/invoices/{id}/mark-paid` (EP-03-30).
- **Tái hiện (26/11/2026):** lập hoá đơn QA id 8, mở trang thanh toán công khai, bấm tạo giao dịch VNPay rồi bỏ dở — hoá đơn sang `PROCESSING`, giao dịch `INITIATED`.
- **Thực tế:** 22 phút sau (giao dịch đã quá hạn 15 phút) hoá đơn vẫn `PROCESSING`; huỷ `409 MSG-34` "Chỉ hoá đơn chờ thanh toán hoặc thanh toán lỗi được cập nhật" — đánh dấu đã thu cũng qua cùng phép kiểm (`OrganizationService.java:1647`). Trang công khai thì cho thanh toán lại sau 15 phút (`OrgMasterRepository.java:145`), nên chỉ phía quản trị bị kẹt.
- **Kỳ vọng:** coi `PROCESSING` quá hạn giao dịch như `PENDING` ở cả hai thao tác của quản trị (cùng mốc 15 phút), hoặc tự trả về `PENDING` khi giao dịch hết hạn.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA kiểm lại** — dùng chung mốc **900 giây** cho trang thanh toán công khai (`OrgMasterRepository.processingTimedOut()`) và luồng huỷ / đối soát của admin (`OrganizationService`, `Q_1669`): `PROCESSING` chỉ được cập nhật khi không có lần thử thanh toán nào trong 15 phút gần nhất. Kiểm lại hoá đơn id 8 sau khi quá hạn; với giao dịch mới vẫn phải chặn huỷ.
- **Kiểm lại 28/11/2026:** **hết** — `POST /api/admin/invoices/8/cancel` `200`, hoá đơn 8 chuyển `CANCELLED`.

### BE-117 — Gửi đơn đồng thời tự khoá bể kết nối, trả 500 sau 10 giây · High

- **Phân hệ / Màn hình:** Đơn từ > *Gửi*; mọi thao tác ghi của khu doanh nghiệp khi vài người dùng làm cùng lúc.
- **Endpoint:** `POST /api/t/tickets/{id}/submit` (EP-08-07); kéo theo `POST /api/t/tickets` (lập nháp), `POST /api/t/tickets/{id}/approve`.
- **Tái hiện (26/11/2026, đo tải k6, người dùng cho phép):** 5 người dùng ảo trong 2 phút, mỗi lượt một nhân viên lập nháp rồi gửi đơn trên mẫu đơn QA (quy trình một bước giao quản trị), quản trị duyệt ngay. Chạy hai lượt.
- **Thực tế:** lượt 1 gửi được 53/79, lượt 2 được 57/81; mọi lần lỗi là `500 MSG-59` sau **đúng 10,1–10,2 giây hoặc 20,0 giây**. Trung vị vẫn nhanh (gửi 171 ms, duyệt 119–171 ms, lập nháp 115–151 ms) nhưng p95 gửi 10,2 s, duyệt 9,6–9,8 s, lập nháp 10,0 s — yêu cầu nào tới đúng lúc bể kết nối đang bị giữ đều phải chờ. Năm lần gửi đồng thời một đợt duy nhất (không lặp) thì đều đạt (~0,3 s).
- **Nguyên nhân (đọc mã `1f5c63e`):** bể kết nối mỗi service tới CSDL một doanh nghiệp chỉ có **2 kết nối**, chờ tối đa 10 giây (`TenantDatabaseDataSource.java:32`, `:137`). Gửi đơn giữ một kết nối cho giao dịch chính, rồi `nextTicketCode()` gọi `CodeSequenceInitializer.ensure()` chạy giao dịch **`REQUIRES_NEW`** (`CodeSequenceInitializer.java:19`) — cần kết nối thứ hai trong lúc vẫn giữ kết nối thứ nhất. Hai lần gửi cùng lúc giữ cả hai kết nối và cùng chờ kết nối thứ ba: hết 10 giây thì bể báo lỗi → 500; lần chờ hai vòng là 20 giây.
- **Ảnh hưởng:** chỉ tiêu gửi đơn của tài liệu yêu cầu (p95 < 3 giây, NFR-02) không đạt ngay ở 5 người dùng; một phần tư lần gửi thất bại và người dùng phải gửi lại.
- **Đề xuất:** tạo dòng số thứ tự trong cùng giao dịch (`INSERT … ON CONFLICT DO NOTHING` rồi `UPDATE … RETURNING`) thay vì `REQUIRES_NEW`; rà các chỗ `REQUIRES_NEW` khác trong service dùng bể doanh nghiệp; cân nhắc nâng trần bể (trần cũ 3 kết nối mỗi doanh nghiệp chia cho các service); thêm kiểm thử chạy song song trên PostgreSQL.
- **Cập nhật 27/11/2026:** **đã deploy, chờ QA chạy lại đo tải** — bỏ `REQUIRES_NEW`; `CodeSequenceInitializer.ensure()` dùng `INSERT … WHERE NOT EXISTS` trong transaction hiện tại, vẫn idempotent và **không đổi** bể 2 kết nối. Cần lặp lại đúng kịch bản k6 5 người dùng / 2 phút: không còn `500` sau 10–20 giây và p95 gửi đơn < 3 giây mới đóng.
- **Kiểm lại 28/11/2026:** **hết** — chạy lại đúng kịch bản k6 (5 người dùng ảo, 2 phút, hai lượt): 0 % lỗi trên 656 và 632 yêu cầu; gửi đơn p95 192 ms và 252 ms, tối đa 0,6 s và 1 s.

### BE-118 — Dòng hàng đợi chung thiếu trường giao diện cần · High · Hợp đồng

- **Phân hệ / Màn hình:** Đơn từ > *Hàng đợi việc chung* (nút *Nhận việc* trên từng dòng).
- **Endpoint:** `GET /api/t/tickets/queue` (EP-08-28).
- **Tái hiện (28/11/2026):** nhân viên gửi đơn vào mẫu có bước đầu dùng luật hàng đợi chung; nhân viên khác trong nhóm mở hàng đợi.
- **Thực tế:** mỗi dòng chỉ có `{id, ticketCode, formId, stepName, stepId, submittedAt}`.
- **Kỳ vọng:** đúng kiểu `QueueRow` của giao diện (`sflow-frontend/src/features/ticket/types/ticket.ts`): `ticketId`, `ticketCode`, `version`, `formName`, `creator`, `submittedAt`, `enteredAt`, `stepName`, `department`, `summary`, `dueDate`, `overdue`, `priority`, `candidateCount`; `meta.filters` cho ô lọc.
- **Ảnh hưởng:** giao diện lấy `ticketId` và `version` để nhận việc — thiếu hai trường này, nút *Nhận việc* gọi `/tickets/undefined/claim`; bảng thiếu tên mẫu đơn, người gửi, hạn, độ ưu tiên.
- **Đề xuất:** dựng dòng theo đúng kiểu trên (`version` là số phiên bản dòng của đơn); thêm ca kiểm khớp tên trường.
- **Kiểm lại 29/11/2026 (`8a0c771`):** **hết** — nhân viên phòng A gửi đơn mẫu `QATESTHD0939` (bước đầu luật hàng đợi chung theo vai *Nhân viên*); nhân viên phòng B mở hàng đợi thấy dòng đủ 14 trường của kiểu giao diện (`ticketId` 646, `version` 2, `formName`, `creator`, `priority: HIGH`…) và `meta.filters`; `POST /tickets/646/claim` bằng `ticketId` + `version` của dòng `200`.
- **Cập nhật 29/11/2026 (đã sửa, đã deploy):** `GET /api/t/tickets/queue` trả đủ các trường của `QueueRow` (`ticketId`, `version`, `formName`, `creator`, `submittedAt`, `enteredAt`, `department`, `summary`, `dueDate`, `overdue`, `priority`, `candidateCount`), kèm `meta.filters` (`forms`, `departments`, `isQueueMember`); lọc lặp `departmentId` / `formId` / `nearDueOnly` được chấp nhận. Ca hồi quy trên PostgreSQL đạt. Trên prod, `ptit_admin` không phải thành viên hàng đợi nên `meta.filters.isQueueMember: false` và danh sách rỗng — đã kiểm đúng hình dạng phản hồi; cần tài khoản queue member để kiểm dòng có đơn thật.

### BE-119 — Người trong nhóm hàng đợi không mở được đơn trước khi nhận việc · High

- **Phân hệ / Màn hình:** Đơn từ > *Hàng đợi việc chung* → *Chi tiết đơn*.
- **Endpoint:** `GET /api/t/tickets/{id}` (EP-08-14).
- **Tái hiện (28/11/2026):** như BE-118; đơn có trong hàng đợi của nhân viên trong nhóm (`GET /tickets/queue` trả đơn đó).
- **Thực tế:** nhân viên đó mở chi tiết đơn → `404 MSG-32 "Không tìm thấy đơn"`. Sau khi nhận việc (gọi thẳng `POST /claim`) thì mở được; trả lại hàng đợi thì lại `404`.
- **Nguyên nhân:** `get()` chỉ cho xem khi người xem là người gửi, **đang được giao** bước (`Q_165`), có `TICKET_VIEW_ALL`, hoặc phụ trách đơn vị của đơn (`TicketApplicationService.java:2425-2448`) — người trong nhóm ứng viên của bước hàng đợi chưa được giao nên bị chặn.
- **Ảnh hưởng:** người trong nhóm không xem được nội dung đơn trước khi quyết định nhận; chi tiết đơn không hiện nút *Nhận việc* (`CLAIM`) — phần còn lại của BE-107.
- **Đề xuất:** cho xem khi người xem thuộc nhóm ứng viên của bước hàng đợi đang mở (cùng điều kiện danh sách hàng đợi dùng), trả `allowedActions` có `CLAIM`.
- **Kiểm lại 29/11/2026 (`8a0c771`):** **hết** — nhân viên phòng B (trong nhóm, chưa nhận) mở `GET /tickets/646` `200`, `allowedActions` có `CLAIM`; nhận việc xong có `RELEASE`; trả lại hàng đợi rồi mở lại vẫn `200`.
- **Cập nhật 29/11/2026 (đã sửa, đã deploy):** `get()` gọi thêm `canClaim(current, actor)` — thành viên nhóm ứng viên của bước hàng đợi đang mở được xem chi tiết với `CLAIM` trong `allowedActions`. Ca hồi quy trên PostgreSQL đạt. Chưa có tài khoản queue member trên prod để đi lại luồng *xem trước → nhận việc*; phần còn lại của BE-107 vẫn nằm ngoài phạm vi đợt này.

### BE-120 — Cửa vào không đặt header bảo mật cho trang giao diện · Medium · Triển khai

- **Phân hệ / Màn hình:** Mọi màn (trang giao diện `https://sflow.io.vn/`).
- **Kiểm (28/11/2026, `curl -sI`):** trang giao diện chỉ có `Cache-Control: no-cache`, `Server: cloudflare` — **không** có `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`. API (`/api/t/ptit/auth/login-info`) có `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (Spring Security tự thêm), không có CSP, HSTS.
- **Nguyên nhân:** `infra/apps/frontend-ingress-route.yaml`, `backend-ingress-route.yaml` (`24c7812`) không có middleware `headers` của Traefik; `sflow-frontend/nginx.conf` cố ý không đặt — README của giao diện ghi phải đặt ở cửa vào.
- **Ảnh hưởng:** mã đăng nhập nằm ở bộ nhớ trình duyệt, đọc được bằng JavaScript; nếu lọt một lỗ XSS thì không có lớp chặn thứ hai. `Referrer-Policy: no-referrer` cần vì mã đặt lại mật khẩu nằm trên địa chỉ trang.
- **Đề xuất:** thêm middleware `headers` cho luật của trang giao diện với đúng bộ header ở `sflow-frontend/README.md` (mục bảo mật): `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security: max-age=31536000`. Bộ header này đã chạy e2e trên bản dựng, không vi phạm nào.
- **Cập nhật 29/11/2026 (đã sửa, đã deploy):** thêm các header vào `sflow-frontend/nginx.conf` ở khối `server` và lặp lại trong hai `location` có `add_header` (ngược dòng kế thừa của nginx). Ảnh `sflow-frontend:2026.11.29.prod3` đang chạy trả đủ `Content-Security-Policy`, `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-cache`. CSP cho phép thêm `static.cloudflareinsights.com` / `cloudflareinsights.com` vì Cloudflare tự chèn `beacon.min.js`; bản prod2 bị chặn script này nên đã thay bằng prod3. Kiểm bằng trình duyệt thật trên `/login`: form render đúng, **0 lỗi console, 0 yêu cầu thất bại**.
- **Kiểm lại 30/11/2026:** **đã hết** — `curl -sI https://sflow.io.vn/` trả đủ `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`. Đi mọi màn trên bản giao diện đang deploy (quản trị nền tảng 31, quản trị doanh nghiệp 50, trưởng phòng QA 50, nhân viên QA 50 tuyến): **0 vi phạm CSP**. Mở tệp gốc PDF từ nguồn trích dẫn ở thẻ mới `blob:` — chạy, không lỗi console.


### BE-121 — Hoá đơn đang xử lý thiếu mốc được thanh toán lại · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Trang thanh toán công khai; Hợp đồng và hoá đơn (doanh nghiệp); Danh sách, chi tiết hoá đơn và tab *Hoá đơn* của chi tiết doanh nghiệp (quản trị nền tảng).
- **Tình huống:** khách bấm *Tiến hành thanh toán*, sang VNPay rồi bấm Quay lại hoặc đóng thẻ — cổng không gọi ngược, hoá đơn ở `PROCESSING`. Máy chủ chỉ cho trả lại sau 900 giây kể từ lần thử cuối (`OrgMasterRepository.processingTimedOut`), nhưng không trả mốc đó cho giao diện.
- **Kỳ vọng:** thêm trường `retryAt` (ISO 8601) = thời điểm tạo giao dịch gần nhất + 900 giây khi hoá đơn `PROCESSING`, `null` ở trạng thái khác — trong phản hồi của `GET /api/payment/invoices/{invoiceNo}` (EP-03-53), `GET /api/billing/invoices`, `GET /api/billing/invoices/{invoiceNo}` (EP-03-51, 52), `GET /api/admin/invoices`, `GET /api/admin/invoices/{id}` (EP-03-24, 27). Kiểu ở `sflow-frontend/src/features/platform/types/invoice.ts` (`InvoiceBrief.retryAt`, `PublicInvoice.retryAt`).
- **Giao diện đã làm (`140261a`):** có `retryAt` thì trang thanh toán báo *"Có thể thanh toán lại từ 29/11/2026 15:12"*, khoá nút và tự mở khi tới giờ; trang Hợp đồng và hoá đơn khoá nút *Thanh toán* kèm lý do; quá mốc thì nhãn hiện *Chờ thanh toán lại*, quản trị nền tảng thấy nút *Huỷ*, *Đánh dấu đã thu* trên dòng. Thiếu trường thì giao diện giữ cách cũ (câu "thử lại sau ít phút", nhãn *Đang xử lý*) — không lỗi.
- **Kiểm lại 30/11/2026 (bản deploy, hoá đơn `INV-202611307FC1C007` của doanh nghiệp QA `qa-test-1103`):** **còn** — sau khi khách sang VNPay sandbox rồi quay lại không trả, hoá đơn `PROCESSING`; `GET /api/admin/invoices`, `GET /api/admin/invoices/{id}`, `GET /api/payment/invoices/{invoiceNo}` đều không có `retryAt`. Trang thanh toán giữ cách cũ và khoá nút; trang chi tiết hoá đơn của quản trị không hiện nút huỷ dù đã quá 900 giây (giao diện không biết mốc). Hai điểm cuối phía doanh nghiệp chưa kiểm (không có mật khẩu quản trị đầu tiên của doanh nghiệp QA).

### BE-122 — Hoá đơn đang xử lý quá 900 giây không tạo được giao dịch mới · Medium · BE

- **Phân hệ / Màn hình:** Trang thanh toán công khai (`/pay/{invoiceNo}`).
- **Nguyên nhân (đọc mã `master` `8a0c771`, chưa kiểm trên bản deploy):** `OrgMasterRepository.publicInvoiceApi` tính `payable = true` cho `PROCESSING` đã quá 900 giây, nên nút *Tiến hành thanh toán* mở. Nhưng `OrganizationService.createPaymentUrl` đọc `publicInvoice(number)` — trạng thái gốc — và chỉ nhận `PENDING`, `FAILED`: hoá đơn `PROCESSING` luôn bị `409 MSG-34` "Hoá đơn đã thanh toán hoặc đang có giao dịch xử lý".
- **Ảnh hưởng:** khách bỏ dở ở cổng không bao giờ tự trả lại được; quản trị nền tảng phải huỷ hoá đơn rồi lập hoá đơn mới (BE-116 chỉ mở đường huỷ / đánh dấu đã thu).
- **Đề xuất:** ở `createPaymentUrl` cho thêm `PROCESSING` khi `processingTimedOut(id)` — cùng điều kiện với `publicInvoiceApi` và `invoiceStatus`; giao dịch `INITIATED` cũ giữ nguyên làm vết (hoặc chuyển `FAILED` với ghi chú hết hạn).
- **Cách kiểm:** mở liên kết thanh toán → *Tiến hành thanh toán* → quay lại không trả → chờ 15 phút → mở lại trang, bấm *Tiến hành thanh toán* phải sang được VNPay.
- **Kiểm lại 30/11/2026 (bản deploy, cùng hoá đơn với BE-121):** **còn** — sau 965 giây trang công khai báo `payable: true`, nút *Tiến hành thanh toán* mở lại; bấm thì `POST /api/payment/invoices/{số}/create-url` trả `409 MSG-34` — đúng như đọc mã: khách bỏ dở ở cổng không tự trả lại được.

### BE-123 — Chi tiết đơn trả `previousValues` rỗng thay cho `null` khi đơn mới nộp một vòng · Low · Hợp đồng

- **Phân hệ / Màn hình:** Chi tiết đơn — tab *Nội dung đơn*, dấu "Đã đổi" cạnh từng ô.
- **Endpoint:** `GET /api/t/tickets/{id}` (EP-08-14), trường `previousValues`.
- **Thực tế (30/11/2026, bản deploy):** đơn chưa từng hiệu chỉnh (`submissionRound: 1`, `revisionCount: 0`) — `QATESTNP0939-202611-0001`, `…-0002`, `QATESTHD0939-202611-0002` — đều trả `"previousValues": {}`.
- **Nguyên nhân (đọc mã `master` `5a22e8a`):** `addFrontendDetail()` đọc dữ liệu của vòng `submission_round - 1` rồi `decodeJson(previous)`; không có vòng trước thì `previous` là `null` và `decodeJson(null)` trả `Map.of()` (`TicketApplicationService.java:2357-2364`, `:2383`).
- **Ảnh hưởng:** kiểu dữ liệu giao diện quy ước `null` = chưa có vòng nộp trước; nhận `{}` thì mọi ô có giá trị đều khác "giá trị cũ" rỗng → dấu "Đã đổi" hiện ở mọi ô của mọi đơn. Giao diện đã chặn ở phía mình (chỉ so khi `submissionRound > 1`) nên không còn hiện sai.
- **Kỳ vọng:** `previousValues: null` khi đơn chưa có vòng nộp trước (`submissionRound <= 1`); có vòng trước thì giữ như hiện nay.

### BE-124 — Bước hàng đợi chung và giao tay không có hạn xử lý · Medium · BE

- **Phân hệ / Màn hình:** Hàng đợi việc chung (thứ tự quá hạn trước, ô lọc *Chỉ hiện sắp quá hạn*); chi tiết đơn (hạn của bước đang giữ); cảnh báo bước quá hạn.
- **Endpoint:** `GET /api/t/tickets/queue` (`dueDate`, `overdue`), `GET /api/t/tickets/{id}` (`steps[].dueDate`).
- **Thực tế (30/11/2026):** quy trình `QA_TEST_ Hàng đợi chung 0939` (id 31) có một bước *thực hiện*, luật *hàng đợi chung*, `slaHours: 24`. Đơn `QATESTHD0939-202611-0002` gửi lúc 10:30: dòng hàng đợi `dueDate: null`, `overdue: null`; sau khi nhân viên nhận việc, chi tiết đơn vẫn `dueDate: null` — giao diện hiện "Bước này không đặt hạn xử lý". Bước *phê duyệt* có người nhận ngay với cùng `slaHours: 24` (quy trình 30) có hạn = lúc bắt đầu + 24 giờ — đúng.
- **Nguyên nhân (đọc mã `master` `5a22e8a`):** lúc sinh bước đầu `noDue = !first || assignee == null` (`TicketApplicationService.java:195`, `:207`); lúc chuyển sang bước sau `setDueDate(step.getAssigneeUserId() == null || sla == null ? null : …)` (`:1917`) — bước luật `QUEUE` / `MANUAL` chưa có người nên không có hạn; `claim()` chỉ đặt người giữ và `startedAt` (`:687-688`), không tính hạn.
- **Ảnh hưởng:** việc ở hàng đợi chung và việc chờ giao tay không bao giờ quá hạn: thứ tự "quá hạn lên đầu, rồi hạn gần nhất" không có tác dụng, ô *Chỉ hiện sắp quá hạn* luôn rỗng, không có cảnh báo / thư nhắc quá hạn cho các bước này — trái với màn Hàng đợi chung (có việc "Quá hạn 4 giờ") và yêu cầu cảnh báo bước quá hạn.
- **Kỳ vọng:** bước vào hàng đợi chung hoặc chờ giao tay có hạn = lúc vào bước + `slaHours`, như bước có người nhận ngay; nhận việc / trả việc không đổi hạn.

### BE-127 — Khởi tạo doanh nghiệp hết giờ ở bước dựng CSDL, chạy lại không qua · High · Triển khai · BE

- **Phân hệ / Màn hình:** Quản trị nền tảng > Khởi tạo doanh nghiệp, nút *Chạy lại khởi tạo* ở danh sách doanh nghiệp.
- **Thực tế (30/11/2026, bản deploy):** doanh nghiệp `bcphongl2` (id 16, *Gói Chuyên nghiệp*) ở `PROVISION_FAILED`: bước 1 `CREATE_DATABASE` `FAILED`, năm bước sau `PENDING`, lỗi `CREATE_DATABASE: CREATE_DATABASE timed out after 60s`. Người dùng bấm *Chạy lại khởi tạo* nhiều lần, lần nào cũng hỏng như vậy. Ngày 28/11 `qa-test-1816` cũng hết giờ ở bước này nhưng chạy lại một lần thì qua (31 giây) — lần này không.
- **Cách bước 1 chạy (đọc mã `master` `5a22e8a`):** mỗi doanh nghiệp một cụm CloudNativePG riêng, mặc định **2 máy chủ CSDL** (`sflow.tenant-cluster.instances:2`, `TenantClusterProvisioner.java:46-51`); mỗi máy **giữ chỗ cố định** CPU / RAM bằng đúng hạn mức của gói (`requests` = `limits`, `:80-86`). Mã chờ cụm có đủ máy sẵn sàng tối đa 5 phút (`waitUntilReady`, `:209-226`) nhưng cả bước bị cắt sau `SFLOW_TENANT_PROVISIONING_STEP_TIMEOUT_SECONDS` = 60 giây (`OrganizationService.java:3313-3321`, `application.yaml:64`). Cụm của doanh nghiệp đã chấm dứt **không bị xoá** cho tới khi xoá dữ liệu sau 90 ngày (`:1718`, `:3266-3271`) — vẫn giữ chỗ CPU / RAM.
- **Nguyên nhân nhiều khả năng:** máy chạy cụm (laptop) không còn đủ CPU / RAM để xếp chỗ cho hai máy CSDL mới, nên cụm không bao giờ sẵn sàng và mọi lần chạy lại đều hết giờ. Theo hạn mức gói, các cụm hiện có giữ chỗ khoảng **8,5 lõi CPU và 8,5 GB RAM** chỉ riêng cho CSDL doanh nghiệp: `ptit`, `bcphong` (*Chuyên nghiệp*, 2 × 500m / 512 MB mỗi doanh nghiệp), `zte`, `flc` (*Doanh nghiệp*, 2 × 1000m / 1 GB), `qa-test-1236`, `qa-test-2103`, `qa-test-2316`, `qa-test-1816`, `qa-test-1103` (2 × 250m / 256 MB) — trong đó sáu doanh nghiệp đã chấm dứt, năm là doanh nghiệp kiểm thử. `bcphongl2` cần thêm 1 lõi, 1 GB. Chưa xác nhận được vì máy kiểm không có `kubectl`. Có thể cùng gốc với BE-106 (org-service ngừng khi máy thiếu bộ nhớ).
- **Cách xác nhận:** `kubectl get pods -n tenant-bcphongl2` — máy CSDL ở `Pending`; `kubectl describe pod …` báo `Insufficient cpu` / `Insufficient memory`. `kubectl describe node` xem tổng `Allocated resources`.
- **Gỡ ngay:** xoá cụm (namespace `tenant-<mã>`) của các doanh nghiệp kiểm thử đã chấm dứt `qa-test-1103`, `qa-test-1816`, `qa-test-2316`, `qa-test-2103`, `qa-test-1236` (đã ghi ở §5) — giải phóng khoảng 2,5 lõi, 2,5 GB; rồi bấm *Chạy lại khởi tạo* cho `bcphongl2`.
- **Kỳ vọng (sửa lâu dài):** trên máy chạy một nút đặt `sflow.tenant-cluster.instances=1`; nâng hạn giờ bước dựng CSDL ngang thời gian `waitUntilReady` chờ (ít nhất 300 giây); khi máy CSDL `Pending` vì thiếu tài nguyên thì ghi lỗi nói rõ điều đó thay cho "timed out"; cân nhắc thu nhỏ hoặc dừng cụm của doanh nghiệp đã chấm dứt thay vì giữ nguyên chỗ 90 ngày.

### BE-126 — *Quên mật khẩu* không gửi thư đặt lại · High · BE

- **Phân hệ / Màn hình:** Quên mật khẩu, Đặt lại mật khẩu — cả trang đăng nhập của doanh nghiệp (`/t/<mã>/forgot-password`) lẫn của quản trị nền tảng (`/forgot-password`).
- **Endpoint:** `POST /api/t/{tenantCode}/auth/forgot-password`, `POST /api/admin/auth/forgot-password`.
- **Thực tế (30/11/2026, bản deploy):** người quản trị doanh nghiệp `bcphong` nhập đúng thư điện tử quản trị đã khai và bấm *Quên mật khẩu* nhiều lần — máy chủ trả `200`, giao diện báo đã gửi, nhưng không thư nào tới (kể cả mục thư rác).
- **Nguyên nhân (đọc mã `master` `5a22e8a`):** `AuthService.forgotPassword()` (`AuthService.java:451-458`) và `forgotPlatformPassword()` chỉ gọi `storeResetToken()` (`:516-529`): sinh mã ngẫu nhiên `raw`, lưu **mã băm SHA-256** vào `password_reset_tokens` rồi kết thúc — `raw` không được dùng tiếp, không có thư nào được xếp hàng đợi. Cả repo backend không có mẫu thư hay lệnh gửi nào cho đặt lại mật khẩu (`CredentialMailOutbox` chỉ có thư tài khoản và thư hoá đơn). Vì chỉ còn mã băm nên không ai — kể cả quản trị nền tảng — lấy lại được đường dẫn đặt lại.
- **Ảnh hưởng:** người quên mật khẩu không tự lấy lại được tài khoản; với quản trị doanh nghiệp duy nhất (như `bcphong`, đang kẹt vì BE-125) thì cả doanh nghiệp không ai đăng nhập được. Giao diện vẫn báo "đã gửi" vì máy chủ cố ý trả `200` cả khi thư điện tử không khớp (không để lộ tài khoản có tồn tại hay không) — nên người dùng không biết là lỗi.
- **Kỳ vọng:** sau khi lưu mã, xếp thư đặt lại mật khẩu vào hàng đợi (cùng hàng đợi thư tài khoản) với đường dẫn `https://sflow.io.vn/t/<mã>/reset-password/<raw>` — quản trị nền tảng là `/reset-password/<raw>` — hạn 30 phút, đúng ngôn ngữ của người dùng.
- **Cứu ngay doanh nghiệp `bcphong` (chưa cần sửa mã):** trên Master DB thêm một mã đặt lại cho quản trị của `bcphong` rồi gửi đường dẫn cho người dùng:
  1. Trong CSDL của `bcphong`: `SELECT id FROM users WHERE email = '<thư quản trị đã khai>';` lấy `id` quản trị (thường là 1).
  2. Tự sinh một chuỗi ngẫu nhiên an toàn cho đường dẫn, ví dụ `openssl rand -hex 32` → `<mã>`.
  3. Trên Master DB: `INSERT INTO public.password_reset_tokens (token_hash, user_id, tenant_code, expires_at) VALUES (encode(sha256(convert_to('<mã>', 'UTF8')), 'hex'), <id>, 'bcphong', now() + interval '30 minutes');`
  4. Người dùng mở `https://sflow.io.vn/t/bcphong/reset-password/<mã>` trong 30 phút, đặt mật khẩu mới (ít nhất 8 ký tự, có chữ và số) rồi đăng nhập.

### BE-125 — Thư tài khoản quản trị đầu tiên mất hẳn khi org-service ngừng giữa bước kích hoạt · High · BE

- **Phân hệ / Màn hình:** Quản trị nền tảng > Khởi tạo doanh nghiệp (tiến trình sáu bước), Chi tiết doanh nghiệp.
- **Thực tế (30/11/2026, bản deploy):** doanh nghiệp `bcphong` (id 15) tạo lúc 15:23. `GET /api/admin/tenants/15/provisioning` trả `status: ACTIVE`, năm bước đầu `DONE`, bước 6 `ACTIVATE` **kẹt `RUNNING`**, `credentialEmail: {"status": "NOT_QUEUED"}` — thư chứa tên đăng nhập và mật khẩu ban đầu chưa từng vào hàng đợi, người quản trị không nhận được gì. Cùng lúc đó org-service ngừng khoảng 15:25 → 15:26 (BE-106). Đối chứng: `qa-test-1103` khởi tạo sáng cùng ngày, bước 6 `DONE`, thư `SENT` sau một lần thử — đường gửi thư vẫn chạy.
- **Nguyên nhân (đọc mã `master` `5a22e8a`):** việc khởi tạo chạy trong một tác vụ nền giữ `initialPassword` trong bộ nhớ; `runProvisioning()` chuyển doanh nghiệp sang `ACTIVE`, rồi mới `markProvisionStep(id, 6, "RUNNING")` và `credentialMailOutbox.enqueueTenantCredentials(…, initialPassword)` (`OrganizationService.java:3097-3105`). Tiến trình chết giữa hai lệnh này thì thư không vào hàng đợi, mật khẩu ban đầu mất theo, bước 6 không bao giờ về `DONE` / `FAILED`. `retryTenantProvision()` chỉ nhận doanh nghiệp `PROVISION_FAILED` (`:3375`), không có điểm cuối gửi lại thư tài khoản.
- **Ảnh hưởng:** doanh nghiệp đã `ACTIVE` nhưng không ai đăng nhập được bằng mật khẩu ban đầu; quản trị nền tảng không có nút nào để cứu. *Quên mật khẩu* ở trang đăng nhập của doanh nghiệp cũng không cứu được vì không gửi thư (BE-126) — hiện chỉ cứu được bằng tay trên CSDL (xem BE-126).
- **Kỳ vọng:** xếp thư tài khoản trong cùng giao dịch với bước tạo quản trị / kích hoạt (hoặc ghi hàng đợi trước khi chuyển `ACTIVE`); khi khởi động lại, bước đang `RUNNING` quá hạn chuyển `FAILED` kèm lý do; thêm thao tác *Gửi lại thư tài khoản* cho quản trị nền tảng (sinh mật khẩu tạm mới, bắt đổi khi đăng nhập lần đầu).

### BE-128 — *Đánh dấu đã thu* hoá đơn *Đang xử lý* bị chặn 15 phút · Low · BE

- **Phân hệ / Màn hình:** Quản trị nền tảng > Chi tiết hoá đơn — nút *Đánh dấu đã thu* (đối soát thủ công).
- **Endpoint:** `POST /api/admin/invoices/{id}/mark-paid` (EP-03-30).
- **Đặc tả:** đánh dấu đã thu được khi hoá đơn `PENDING`, `PROCESSING` hoặc `FAILED` — *đang xử lý* đúng là ca cổng không gọi ngược hoặc số tiền lệch (`02` SCR-18, UC-A05 E2, E4); có giao dịch nghi vấn thì quản trị nền tảng xác minh với cổng rồi dùng *Đánh dấu đã thu*, kèm ghi chú bắt buộc. `07` EP-03-30 chỉ trả `409 MSG-34` khi hoá đơn **không** ở ba trạng thái này.
- **Thực tế (đọc mã `master` `fcebbc8`):** `invoiceStatus()` chỉ nhận `PENDING` / `FAILED`, hoặc `PROCESSING` đã quá 900 giây kể từ lần thử thanh toán cuối (`staleProcessing`, `OrganizationService.java:1669-1671`; câu cập nhật `Q_1669`, `MasterJpaQueryText.java:177-182`). Mốc này thêm khi sửa BE-116 và áp chung cho cả *Huỷ* lẫn *Đánh dấu đã thu* (`markInvoicePaid()` gọi `invoiceStatus(…, "PAID")`, `:1688`).
- **Tình huống:** khách bấm thanh toán, cổng gọi về sai chữ ký — giao dịch `SUSPICIOUS`, hoá đơn giữ *Đang xử lý*. Trang chi tiết hoá đơn báo "Có 1 lần gọi ngược không hợp lệ cho hoá đơn này…"; quản trị nền tảng đối soát sao kê rồi bấm *Đánh dấu đã thu* trong 15 phút → `409 MSG-34` "Chỉ hoá đơn chờ thanh toán hoặc thanh toán lỗi được cập nhật"; quá 15 phút bấm lại thì được.
- **Ảnh hưởng:** thao tác đối soát mà đặc tả cho làm ngay bị chặn tạm thời, câu báo không nói khi nào làm được. Giao diện theo đặc tả — trang chi tiết hiện nút cho mọi hoá đơn đang xử lý; ca kiểm thử tự động "gọi ngược sai chữ ký → đánh dấu đã thu" chạy trên máy chủ giả theo đặc tả.
- **Kỳ vọng:** *Đánh dấu đã thu* nhận `PROCESSING` bất kể mốc 900 giây (quyết định có chủ đích của quản trị nền tảng, có ghi chú); **giữ** mốc 900 giây cho *Huỷ* để không huỷ hoá đơn trong lúc khách còn đang trả ở cổng.
- **Chưa tái hiện trên bản deploy:** cần một hoá đơn vừa có lần thử thanh toán; khởi tạo doanh nghiệp kiểm thử mới đang hỏng (BE-127) và không lập hoá đơn thử trên doanh nghiệp thật.


### BE-129 — Kiểm tệp phục hồi thiếu số liệu so sánh, phiên bản cấu trúc lệch dạng · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Quản trị nền tảng > Sao lưu và phục hồi — khối *Phục hồi*, popup *Xác nhận phục hồi*.
- **Endpoint:** `POST /api/admin/tenants/{id}/restore/inspect` (EP-03-40, gửi tệp dạng multipart) · `GET /api/admin/tenants/{id}/backups` (EP-03-37).
- **Request:** doanh nghiệp đích `ptit` (id 19), tệp `tenant-backup.zip` tải từ bản sao id 4 (17/12/2026 20:55) — một mục `tenant-snapshot.json`, 25 bảng, `schemaVersion: "V17"`.
- **Response thực tế (bản deploy, 17/12/2026):**

  ```json
  { "tenantCodeInFile": "ptit", "uploadId": "…", "matchesTarget": true, "checksumSha256": "…",
    "schemaVersion": "V17", "backedUpAt": "2026-12-17T13:55:22.503320262Z" }
  ```

  Không có `fileSummary`, `currentSummary`. Cùng lúc danh sách bản sao trả `schemaVersion: "17"` và `backupType: "FULL"`.
- **Kỳ vọng** (kiểu `RestoreInspection`, `sflow-frontend/src/features/platform/types/operations.ts`): thêm hai khối

  ```jsonc
  "fileSummary":    { "users": 2, "tickets": 2, "documents": 0 },  // đếm trong tệp bản sao
  "currentSummary": { "users": 2, "tickets": 2, "documents": 0 }   // đếm trong CSDL doanh nghiệp đích lúc kiểm
  ```

  `schemaVersion` cùng một dạng ở mọi điểm cuối (chỉ số, như `17`); `backupType` thuộc `SCHEDULED`, `MANUAL`, `PRE_RESTORE`.
- **Các bước tái hiện:**
  1. Đăng nhập quản trị nền tảng, mở *Sao lưu và phục hồi*, bấm *Sao lưu ngay* cho `ptit` (tệp tự tải về).
  2. Ở khối *Phục hồi*, chọn `PTIT CORP (ptit)`, chọn chính tệp vừa tải: khối *Thông tin đọc được từ tệp* hiện phiên bản "VV17".
  3. Bấm *Phục hồi*: giao diện cũ (bản deploy 17/12) vỡ cả trang "Không tải được dữ liệu. Vui lòng thử lại." vì đọc thẳng `currentSummary.users`.
- **Chỗ sửa trong mã (`origin/main` `3aee689`):**
  - `OrganizationService.inspectRestore()` (`:1825-1858`) trả `Map.of(...)` chỉ sáu khoá. `currentSummary` lấy từ `tenantDataSummary(code)` (`:1003`, đã đếm `userCount`, `ticketCount`, `documentCount`) rồi đổi tên khoá thành `users`, `tickets`, `documents`; `fileSummary` đếm số dòng `tables.users`, `tables.tickets`, `tables.knowledge_documents` của bản chụp (bảng không có trong tệp thì 0).
  - `backup()` (`:1779`) ghi vào tệp `"V" + schemaVersion`, khi không biết thì `"unknown"` — nên ghi chỉ số như cột `schema_version`, hoặc bỏ chữ V khi `inspectRestore()` đọc ra.
  - `backupType` của danh sách bản sao trả `FULL` — đổi sang `MANUAL` (bấm tay), `SCHEDULED` (bộ định thời), `PRE_RESTORE` (tự sao lưu trước khi phục hồi, `restoreUpload()` `:1868`).
- **Ảnh hưởng:** trước bản sửa giao diện, không phục hồi được từ tệp tải lên (bấm *Phục hồi* là vỡ trang). Nay popup mở nhưng sáu ô so sánh đều "—": người bấm phục hồi không thấy mình sắp ghi đè bao nhiêu người dùng, đơn, tài liệu — mất lớp kiểm tra của màn nguy hiểm nhất. Cột *Loại* của lịch sử bản sao hiện "—".
- **Giao diện đã xử lý:** thiếu khối số liệu thì ô so sánh hiện "—" thay vì vỡ trang; phiên bản cấu trúc hiện `V17` dù máy chủ trả `17` hay `V17`. Đã kiểm trên BE thật bằng giao diện đã sửa: kiểm tệp `200`, popup mở, bấm *Huỷ* — **chưa phục hồi thật** `ptit`.

### BE-130 — Đổi gói không tính theo kỳ đang chạy: nâng gói thành kỳ 12 tháng, hạ gói áp dụng ngay · High · BE

- **Phân hệ / Màn hình:** Quản trị nền tảng > Hợp đồng, gia hạn và đổi gói — kiểu *Chuyển sang gói khác*.
- **Endpoint:** `POST /api/admin/tenants/{id}/subscriptions` (EP-03-21).
- **Request giao diện gửi:** `{ "kind": "CHANGE_PACKAGE", "packageId": <gói mới>, "cycles": 1, "price": <giá chốt>, "note": … }` — không gửi ngày; giao diện chỉ tính sẵn kỳ và giá để xem trước, máy chủ quyết định kỳ.
- **Đặc tả (BR-82, CH-06, bảng *Ba nhánh* của EP-03-21):**

  | Nhánh | Kỳ mới | Gói của doanh nghiệp đổi khi nào | Kỳ cũ |
  |---|---|---|---|
  | Nâng gói (gói mới đắt hơn) | Từ **hôm nay** tới **hết kỳ đang chạy** (kỳ chứa ngày hôm nay); giá = chênh lệch × số ngày còn lại ÷ số ngày của kỳ | Khi hoá đơn chênh lệch được thu; ngày hết hạn **không đổi** | Kỳ đang chạy → `CANCELLED` |
  | Hạ gói (rẻ hơn hoặc bằng) | Từ **ngày sau** khi kỳ hiện tại kết thúc, `PENDING` | Khi kỳ mới bắt đầu (bộ định thời hằng ngày) | Giữ nguyên tới hết hạn |

  Khoảng ngày chồng lấn một kỳ chưa huỷ → `400 MSG-66`.
- **Thực tế (đọc mã `origin/main` `3aee689`, `OrganizationService.createSubscription()` `:1322-1386`):**
  - `CHANGE_PACKAGE` luôn lấy `start = hôm nay` (`:1355`) và `end = start + durationMonths × cycles` (`:1363`) — không phân biệt nâng hay hạ gói, không nhìn kỳ đang chạy.
  - Kỳ bắt đầu hôm nay được ghi `ACTIVE` (`:1365-1370`); mọi kỳ `ACTIVE` khác thành `EXPIRED` (`Q_1371`, `:1372`); `tenants.package_id` đổi ngay (`Q_1373`, `:1374`) — chưa cần thu tiền.
  - Không có bước kiểm chồng lấn: không chỗ nào trả `MSG-66`.
- **Tình huống (cùng dữ liệu với ca kiểm tự động của giao diện):** doanh nghiệp đang ở kỳ 01/09/2026 – 31/08/2027 Gói Chuyên nghiệp, đã gia hạn trước kỳ 01/09/2027 – 31/08/2028. Ngày 15/12/2026 nâng lên Gói Doanh nghiệp; giao diện xem trước kỳ 15/12/2026 – 31/08/2027, giá 4.630.137 (6.500.000 × 260/365) và gửi giá này.
  - BE tạo kỳ 15/12/2026 → 15/12/2027 `ACTIVE` với giá 4.630.137: khách trả chênh lệch của 260 ngày nhưng nhận gói mới 12 tháng. Kỳ này thành kỳ đang hiệu lực ngay, nên ngày hết hạn của doanh nghiệp (lấy theo `end_date` của kỳ đang hiệu lực, `:907`, `:1139`) hiện 15/12/2027 ngay khi tạo kỳ.
  - Kỳ 15/12/2026 → 15/12/2027 chồng lên kỳ gia hạn trước 01/09/2027 – 31/08/2028 (Gói Chuyên nghiệp) suốt 3,5 tháng, không bị chặn.
  - Kỳ đang chạy thành *Hết hạn* dù chưa tới 31/08/2027.
  - Hạ gói cùng ngày: kỳ gói rẻ bắt đầu ngay, hạn mức giảm ngay, khách mất phần còn lại của kỳ gói đắt đã trả tiền.
- **Đề xuất:**
  - Tìm kỳ đang chạy: kỳ chưa huỷ có `start_date <= current_date <= end_date`.
  - Nâng gói (giá gói mới > giá gói đang dùng) và có kỳ đang chạy: `start = hôm nay`, `end = end_date` của kỳ đang chạy, `PENDING` tới khi thu tiền; khi thu hoá đơn mới đổi gói và chuyển kỳ đang chạy sang `CANCELLED`. Kỳ gia hạn trước (chưa tới) giữ nguyên gói đã mua.
  - Hạ gói, hoặc không có kỳ đang chạy: kỳ mới từ ngày sau kỳ mới nhất chưa huỷ, dài một chu kỳ, `PENDING`.
  - Kiểm chồng lấn với các kỳ chưa huỷ, trừ kỳ đang chạy sắp bị thay → `400 MSG-66`.
  - Giá mặc định (khi thân không có `price`) tính theo cùng công thức thay vì giá gói nguyên năm.
- **Ảnh hưởng:** sai tiền thật — nâng gói thu chênh lệch của vài tháng nhưng cấp cả năm; hạ gói làm khách mất ngày đã trả. Bảng kỳ hợp đồng trên giao diện hiện khác hẳn bản xem trước ngay sau khi bấm *Tạo kỳ*.
- **Giao diện đã xử lý (`4073933`):** bản xem trước tính theo kỳ đang chạy (trước đó lấy kỳ mới nhất nên cũng sai khi đã gia hạn trước); máy chủ giả lập làm đúng đặc tả và có ca kiểm tự động. Phần máy chủ thật chưa đổi.
- **Chưa tái hiện trên bản deploy:** tạo kỳ trên doanh nghiệp đang dùng sẽ đổi gói của họ ngay; cần một doanh nghiệp kiểm thử.

### BE-131 — Gia hạn: kỳ mới trùng một ngày với kỳ trước · Low · BE

- **Endpoint:** `POST /api/admin/tenants/{id}/subscriptions` (EP-03-21), `kind: RENEW`.
- **Đặc tả:** kỳ gia hạn bắt đầu **từ ngày sau** `endDate` của kỳ hiện tại.
- **Thực tế (đọc mã `origin/main` `3aee689`):** `start = max(end_date)` của mọi kỳ (`:1352-1354`, `OrgMasterRepository.latestSubscriptionEnd()` không lọc kỳ `CANCELLED`); `end = start + số tháng` (`:1363`). Kỳ 15/11/2026 – 15/11/2027 gia hạn thành 15/11/2027 – 15/11/2028 (đúng như ghi nhận ở BE-51): ngày 15/11/2027 thuộc cả hai kỳ. Kỳ đã huỷ có ngày kết thúc muộn hơn cũng đẩy ngày bắt đầu đi xa.
- **Giao diện xem trước:** 16/11/2027 – 15/11/2028 (bắt đầu ngày sau, dài đúng 12 tháng tính cả hai đầu) — sau khi tạo, bảng hiện ngày bắt đầu 15/11/2027, sớm hơn bản xem trước một ngày; ngày kết thúc trùng.
- **Đề xuất:** `start = max(end_date của kỳ chưa huỷ) + 1 ngày` và `end = start + số tháng − 1 ngày` (đổi cả hai cùng lúc, nếu không ngày kết thúc sẽ lệch sang 16/11/2028) — khớp cách đọc "01/09/2026 – 31/08/2027 là 12 tháng".

### BE-51 — Ngày hiệu lực lấy theo kỳ hợp đồng mới tạo, kể cả kỳ chưa tới · High

- **Phân hệ / Màn hình:** Quản trị nền tảng > Danh sách doanh nghiệp, Chi tiết, Hợp đồng; thông số chạy của trợ lý.
- **Mức độ:** High
- **Endpoint:** `GET /api/admin/tenants` (EP-03-08); `GET /internal/tenants/{mã}/runtime`.
- **Request:** gia hạn `qa-test-1236` (kỳ đầu `2026-11-15` → `2027-11-15`) bằng `POST /api/admin/tenants/8/subscriptions {"kind":"RENEW","cycles":1}`.
- **Response thực tế:** kỳ mới `2027-11-15` → `2028-11-15`, trạng thái `ACTIVE`. Danh sách doanh nghiệp ngay sau đó ghi `effectiveDate: "2027-11-15"`, `expireDate: "2028-11-15"` — doanh nghiệp như chưa tới ngày hiệu lực. Chi tiết vẫn ghi kỳ hiện hành.
- **Kỳ vọng:** ngày hiệu lực, gói, hạn mức lấy từ **kỳ chứa ngày hôm nay**; kỳ chưa tới hiện ở trang Hợp đồng với trạng thái *chưa hiệu lực*.
- **Nguyên nhân (đọc mã `d2936dc`):** `OrganizationService.java:855-861` lấy kỳ `ACTIVE` tạo sau cùng (`order by s.created_at desc`); `internalTenantRuntime()` `:259-261` lấy kỳ có `start_date` lớn nhất, không lọc trạng thái lẫn ngày. Kỳ gia hạn được ghi `ACTIVE` ngay khi tạo.
- **Đề xuất:** chọn kỳ `start_date <= current_date <= end_date`; kỳ gia hạn chưa tới để trạng thái riêng hoặc lọc theo ngày ở mọi chỗ đọc kỳ (`reserveAiCall`, `internalAiEnabledTenants`, `ticketQuota` dùng cùng mẫu câu).
- **Ảnh hưởng tới FE:** danh sách hiện sai ngày; trợ lý nhận `effectiveDate` tương lai và gói của kỳ tương lai — xem RBE-05 ở `docs/rag-backend-issues.md`.
- **Rà soát mã nguồn 17/11/2026:** các truy vấn lấy ngày / gói / hạn mức và thông số chạy của trợ lý hiện chọn kỳ có hiệu lực theo ngày; kỳ gia hạn bắt đầu trong tương lai không thay kỳ đang dùng. Cần kiểm lại với dữ liệu thật sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `GET /api/admin/tenants` trả `qa-test-1236` với kỳ hiện hành `2026-11-15` → `2027-11-15`, dù kỳ gia hạn `2027-11-15` → `2028-11-15` đã tồn tại; trước bản sửa danh sách lấy kỳ tạo sau cùng nên hiện ngày tương lai. `ptit` trả `2026-11-18` → `2027-11-18` (kỳ 16 đang hiệu lực).
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — danh sách trả `ptit` `2026-11-18` → `2027-11-18`, `qa-test-1236` `2026-11-15` → `2027-11-15` dù có kỳ gia hạn tương lai; thông số chạy của trợ lý nhận đúng gói khi đổi (xem RBE-05).

### BE-52 — Danh mục mẫu đơn, thương hiệu, gói và hoá đơn phía doanh nghiệp trả 500 · High

- **Phân hệ / Màn hình:** Doanh nghiệp > Tạo đơn mới; Nhận diện thương hiệu; Gói dịch vụ và hoá đơn.
- **Mức độ:** High
- **Endpoint và mã tham chiếu** (doanh nghiệp `ptit`, quản trị doanh nghiệp, ngày 15/11/2026):

  | Điểm cuối | Kết quả | Mã tham chiếu |
  |---|---|---|
  | `GET /api/t/tickets/form-catalog` (EP-08-01) | `500 MSG-50` — cả khi chưa có mẫu đơn nào | `c318e177-e8ef-4d13-bdf9-499ae740ad73`, `ad2667b5-a057-4af5-9aa4-367bf902ddfe` |
  | `GET /api/orgs/branding` (EP-05-38) | `500 MSG-50` | `431a6b88-9bc4-4345-addc-b06fa3c1dbcd`, `7c6dd522-a704-4215-83af-ae9d985c16dd` |
  | `GET /api/billing/subscriptions` (EP-03-50) | `500 MSG-50` | `c6f738c0-6a24-4a5d-86a3-df964179f055`, `c2bc6974-3399-4f19-b68d-1cb28c7d71be` |
  | `GET /api/billing/invoices` (EP-03-51) | `500 MSG-50` | `a62b41b8-8dab-47ad-97eb-6c7b36636aaf`, `6470a809-1db1-4fbb-a409-6e79f844b1f9` |

- **Kỳ vọng:** 200 — danh sách rỗng khi chưa có dữ liệu.
- **Nguyên nhân:** chưa xác định. Điểm chung: cả bốn đọc bảng của Master DB từ phiên doanh nghiệp. Ví dụ `TicketApplicationService.formCatalog()` gọi `ticketQuota()`, hàm này đọc `public.tenants`, `public.tenant_subscriptions`, `public.service_packages` qua `masterJdbc` của ticket-service. Cần tra nhật ký theo mã tham chiếu.
- **Ảnh hưởng tới FE:** trang *Tạo đơn mới* báo "Không tải được dữ liệu" — kể cả khi BE-50 đã sửa, nhân viên vẫn không chọn được mẫu đơn. Trang thương hiệu, trang gói dịch vụ báo lỗi tải.
- **Rà soát mã nguồn 17/11/2026:** các truy vấn Master DB ở hạn mức / danh mục mẫu đơn, thương hiệu, kỳ hợp đồng và hoá đơn hiện đi qua bể Master DB chuyên biệt thay vì nguồn dữ liệu định tuyến doanh nghiệp. Đây là sửa ở mã nguồn; chưa xác nhận 4 điểm cuối trả 200 trên bản deploy.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** với quản trị `ptit`, cả bốn điểm cuối trả `200`: `GET /api/t/tickets/form-catalog` (có khối `category`/`forms`), `GET /api/orgs/branding`, `GET /api/billing/subscriptions` (kỳ 16 đang hiệu lực), `GET /api/billing/invoices` (danh sách rỗng).
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — bốn điểm cuối trả 200. Phụ: `GET /api/billing/subscriptions` trả `startDate`, `endDate` dạng `2026-11-18T00:00:00.000Z` trong khi kiểu frontend là `yyyy-MM-dd` — hiện vẫn hiện đúng ngày, nên trả đúng dạng ngày để khỏi lệch múi giờ.

### BE-53 — Trang kiểm chứng cô lập còn theo mô hình schema · Medium

- **Phân hệ / Màn hình:** Doanh nghiệp > Kiểm chứng cô lập; Quản trị nền tảng > Kiểm chứng cô lập.
- **Mức độ:** Medium
- **Endpoint:** `GET /api/tenancy/isolation-check` (EP-01-01) · `GET /api/tenancy/isolation-check/probe` (EP-01-02) · `GET /api/admin/isolation/pools` (EP-01-04).
- **Response thực tế:**
  - EP-01-01: `{"connectedDatabase":"tenant","expectedDatabase":"sflow","connectedSchema":"public","expectedSchema":"tenant_ptit","match":false,"openConnections":0,"maxConnections":0}`.
  - EP-01-02 `?id=1`: `500 MSG-50` (`1f8c8657-5042-4b90-af82-f154ffeeb31f`, `d38cf99b-1803-4b7a-aee3-0759ec70369f`).
  - EP-01-04: `500 MSG-50` (`88bf877f-ae75-4148-9582-6b4c51ce8764`, `694d8193-fdf5-468f-9fc9-b93cb8532047`).
- **Kỳ vọng:** so CSDL đang nối (`tenant` trên cụm `ptit-rw.tenant-ptit…`, tài khoản `tenant_ptit_app`) với thông số định tuyến của chính doanh nghiệp ở Master DB; `match: true`; số kết nối lấy từ bể của doanh nghiệp.
- **Nguyên nhân (đọc mã `d2936dc`):** `OrganizationService.tenantIsolation()` (`:169-199`) vẫn so `current_schema()` với `"tenant_" + mã` và CSDL với tên CSDL chung `sflow`.
- **Ảnh hưởng tới FE:** màn trình diễn cô lập — điểm học thuật chính của đồ án — báo **không khớp** dù cô lập thật đã đúng.
- **Thu gọn phạm vi 16/11/2026:** **bỏ** — màn kiểm chứng cô lập và EP-01-01 → EP-01-05 đã gỡ khỏi đặc tả; backend xoá các điểm cuối theo BE-63, không cần sửa `tenantIsolation()`. Bể kết nối thật vẫn cần cho chỉ báo sức khoẻ — BE-59.

### BE-54 — Không chặn trùng mã đơn vị và mã doanh nghiệp · Medium

- **Phân hệ / Màn hình:** Doanh nghiệp > Đơn vị; Quản trị nền tảng > Khởi tạo doanh nghiệp.
- **Mức độ:** Medium
- **Endpoint và thực tế:**
  - `POST /api/t/departments` (EP-05-08) gửi lại đúng thân đã tạo (`deptCode: "QATEST1251"`) → `201`, sinh đơn vị thứ hai (id 6) cùng mã.
  - `POST /api/admin/tenants` (EP-03-10) gửi lại mã `qa-test-1236` đang khởi tạo → `200` trả lại bản ghi cũ, không báo trùng.
- **Kỳ vọng:** `409 MSG-61` kèm ô lỗi `deptCode` / `tenantCode` (tài liệu API, mục mã trùng). Mã đơn vị là duy nhất trong doanh nghiệp.
- **Ảnh hưởng tới FE:** bấm lưu hai lần ở hai thẻ trình duyệt sinh hai đơn vị trùng mã; ô *Mã doanh nghiệp* không hiện lỗi trùng.
- **Rà soát mã nguồn 17/11/2026:** mã nguồn hiện kiểm tra mã đơn vị và doanh nghiệp trùng, chuẩn hoá mã doanh nghiệp về chữ thường và có ràng buộc duy nhất ở Master DB. Cần xác minh phản hồi `409` và kiểm tra ràng đua tạo đồng thời trên PostgreSQL sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `POST /api/t/departments` với `deptCode=ROOT` trả `409 MSG-61` kèm `fields[deptCode]`; `POST /api/admin/tenants` với `tenantCode=ptit` trả `409 MSG-61` kèm `fields[tenantCode]`. Chưa chạy hai yêu cầu đồng thời để thử ràng đua.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — `POST /api/t/departments` với `deptCode=ROOT` trả `409 MSG-61` kèm ô `deptCode`, không sinh bản ghi.

### BE-55 — Đăng nhập doanh nghiệp tạm khoá hoặc hết hạn báo "Không tìm thấy tổ chức" · Medium

- **Phân hệ / Màn hình:** Doanh nghiệp > Đăng nhập.
- **Mức độ:** Medium
- **Endpoint:** `GET /api/t/{mã}/auth/login-info` (EP-04-08) · `POST /api/t/{mã}/auth/login` (EP-04-09).
- **Request:** tạm khoá `qa-test-1236` rồi đăng nhập.
- **Response thực tế:** `404 MSG-32 "Không tìm thấy tổ chức"`.
- **Kỳ vọng:** trang đăng nhập vẫn hiện tên, logo; đăng nhập trả `403 MSG-13` "Doanh nghiệp {tên} đang tạm khoá…" hoặc `MSG-14` "Dịch vụ của doanh nghiệp {tên} đã hết hạn ngày {ngày}…".
- **Nguyên nhân (đọc mã `d2936dc`):** `services/auth-service/.../auth/service/AuthService.java:63-70` chỉ tìm doanh nghiệp `status='ACTIVE'`. Cùng tệp dùng `MSG-13` cho **tài khoản** bị khoá (`:93`, `:148`) — tài liệu dùng `MSG-12` cho tài khoản bị khoá, `MSG-13` cho doanh nghiệp tạm khoá.
- **Ảnh hưởng tới FE:** người dùng của doanh nghiệp tạm khoá thấy trang "Không tìm thấy doanh nghiệp" thay vì lý do và cách liên hệ.
- **Rà soát mã nguồn 17/11/2026:** truy vấn login-info/login đã được cập nhật theo trạng thái doanh nghiệp; kiểm thử auth-service kiểm tra trạng thái `ACTIVE` chạy đạt. Cần kiểm trực tiếp phản hồi khi doanh nghiệp `SUSPENDED`/hết hạn sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** tạm đặt `qa-test-1236` sang `SUSPENDED` rồi trả lại `DELETED`: `GET /api/t/qa-test-1236/auth/login-info` trả `200` kèm tên doanh nghiệp; đăng nhập trả `403 MSG-13` "đang tạm khoá". Đặt `EXPIRED`: đăng nhập trả `403 MSG-14` kèm ngày hết hạn. Doanh nghiệp đã chấm dứt vẫn trả `404 MSG-32` (đúng chủ đích).
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** **còn một phần** — đăng nhập doanh nghiệp `qa-test-1236` (đã chấm dứt, **chưa** xoá dữ liệu) trả `404 MSG-32` "Không tìm thấy tổ chức". Tài liệu API: chỉ doanh nghiệp đã xoá dữ liệu mới coi như không tồn tại; còn dữ liệu thì mật khẩu sai trả `401 MSG-10`, mật khẩu đúng trả `403 MSG-15`.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** giữ như 21/11 — mã (`AuthService.requireTenantUsableForLogin`) ghi rõ doanh nghiệp đã chấm dứt coi như không tồn tại. **Bỏ qua**: lựa chọn có chủ ý, giao diện hiện đúng câu "không tìm thấy doanh nghiệp".

### BE-56 — Tạo tài khoản quản trị nền tảng trả phẳng · Low · Hợp đồng

- **Endpoint:** `POST /api/admin/system-admins` (EP-03-45).
- **Response thực tế:** `{ "id", "username", "fullName", "email", "status", "mailSent" }`.
- **Kỳ vọng:** kiểu `SystemAdminCreateResult`: `{ "admin": { …SystemAdminRow }, "mailSent" }` (`sflow-frontend/src/features/platform/types/operations.ts`).
- **Ảnh hưởng tới FE:** sau khi tạo, bảng không chèn được dòng mới từ phản hồi; phải tải lại danh sách.
- **Rà soát mã nguồn 17/11/2026:** controller hiện trả kết quả lồng `admin` và `mailSent` theo kiểu frontend; cần kiểm điểm cuối tạo thật sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `POST /api/admin/system-admins` trả `200` với `{ admin: { id, username, fullName, email, status }, mailSent }`. Bản ghi thử và thư trong `mail_outbox` đã xoá sau kiểm.

### BE-57 — Nhật ký doanh nghiệp trả `detail` dạng đối tượng JDBC, thiếu người làm và đối tượng · Medium · Hợp đồng

- **Phân hệ / Màn hình:** Doanh nghiệp > Nhật ký hoạt động.
- **Endpoint:** `GET /api/audit-logs` (EP-02-01).
- **Response thực tế:** mỗi dòng `{ "actorUserId", "actorName", "action", "entityType", "targetId", "detail": {"null": false, "type": "jsonb", "value": "{}"}, … }`.
- **Kỳ vọng:** kiểu frontend `actor { id, fullName }`, `targetType`, `targetLabel`; `detail` là chuỗi hoặc đối tượng JSON đã giải, không phải đối tượng `PGobject`.
- **Nguyên nhân:** cột `JSONB` trả thẳng đối tượng `PGobject` của trình điều khiển JDBC.
- **Ảnh hưởng tới FE:** cột *Người thực hiện*, *Đối tượng* trống; chi tiết dòng hiện chữ máy.
- **Rà soát mã nguồn 17/11/2026:** phản hồi hiện bọc `actor { id, fullName }`, trả `targetType`, `targetLabel` và chuyển `detail` JSONB thành chuỗi dễ đọc. Cần kiểm các loại đối tượng ngoài nhân viên trên doanh nghiệp QA.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `GET /api/audit-logs` trên `ptit` trả mỗi dòng `actor { id, fullName }`, `targetType`, `targetLabel`, `detail` là chuỗi (`fullName=…; mailSent=true; username=…`), không còn đối tượng `PGobject`. Đã thấy các loại `USER_CREATE`, `USER_ANONYMIZE`, `USER_RESET_PASSWORD`.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — mỗi dòng có `actor { id, fullName }`, `targetType`, `targetLabel`, `detail` dạng chuỗi.

### BE-58 — Ẩn danh nhân viên không kết thúc uỷ quyền, vẫn tính vào số người giữ chức danh · Low

- **Phân hệ / Màn hình:** Doanh nghiệp > Hồ sơ nhân viên (*Ẩn danh*); Uỷ quyền phê duyệt; Chức danh.
- **Mức độ:** Low
- **Endpoint:** `POST /api/t/users/{id}/anonymize` (EP-05-34) · `GET /api/t/tickets/delegations` (EP-08-37) · `GET /api/t/positions` (EP-05-12).
- **Thực tế:**
  - Nhân viên QA tạo uỷ quyền cho *PTIT Admin* (16 → 18/11/2026), rồi bị ẩn danh. Uỷ quyền vẫn `ACTIVE`, phía người nhận hiện *"Người dùng đã xoá #6"*. Quản trị doanh nghiệp huỷ hoặc xoá uỷ quyền này đều nhận `404 MSG-32 "Không tìm thấy ủy quyền"` — không ai gỡ được.
  - Chức danh *Trưởng nhóm* ghi `holderCount: 3` trong khi chỉ còn một người đang làm (hai người còn lại đã ẩn danh, `INACTIVE`). Đơn vị thì không đếm người đã ẩn danh.
- **Kỳ vọng:** ẩn danh hoặc xoá mềm thì kết thúc các uỷ quyền người đó đã tạo; số người giữ chức danh chỉ đếm người đang hoạt động; quản trị doanh nghiệp (`DELEGATION_MANAGE`) huỷ được uỷ quyền của người khác.
- **Ảnh hưởng tới FE:** người nhận thấy mình đang được uỷ quyền bởi một tài khoản đã xoá; bảng chức danh hiện số người sai.
- **Rà soát mã nguồn 17/11/2026:** xoá mềm / ẩn danh hiện huỷ uỷ quyền `ACTIVE` gắn với người dùng; `holderCount` chỉ đếm người dùng `ACTIVE`. Cần kiểm các trường hợp người giao và người nhận đều bị ẩn danh trên doanh nghiệp QA sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** tạo uỷ quyền từ nhân viên QA sang *PTIT Admin* (`ACTIVE`), rồi ẩn danh nhân viên đó: dòng `delegations` chuyển `CANCELLED`, danh sách uỷ quyền không còn mục đang hiệu lực, `holderCount` của chức danh về `0`. `holderCount` của vai trò cũng được sửa để chỉ đếm người `ACTIVE` (cả đường gán trực tiếp lẫn qua chức danh).

### BE-59 — Kết nối tới CSDL doanh nghiệp không có bể · Medium

- **Phân hệ / Màn hình:** Chung — mọi điểm cuối khu doanh nghiệp của năm service Java.
- **Mức độ:** Medium
- **Nguyên nhân (đọc mã `d2936dc`):** `libs/common/.../tenancy/TenantDatabaseDataSource.java`, hàm `poolFor` trả `new DriverManagerDataSource(jdbcUrl, dbUser, dbPassword)` ở **mỗi lần** lấy kết nối — `DriverManagerDataSource` không giữ kết nối, nên mỗi truy vấn mở một kết nối TCP mới tới cụm của doanh nghiệp rồi đóng. Mỗi lần còn đọc lại thông số từ `provider.datasource(...)`.
- **Hệ quả:** thêm độ trễ bắt tay cho mọi truy vấn; không có trần số kết nối mỗi service tới một doanh nghiệp, tải dồn thì chạm `max_connections` của cụm doanh nghiệp; trang *Kiểm chứng cô lập* không có bể nào để báo.
- **Kỳ vọng:** mỗi service giữ **một bể HikariCP cho mỗi doanh nghiệp**, tối đa 2 kết nối, `minimumIdle=0`, đóng bể nhàn rỗi quá 30 phút (`01` NFR-05, NFR-06, `02` §2.2.3); đổi mật khẩu hay địa chỉ cụm thì bỏ bể cũ.
- **Ảnh hưởng tới FE:** không lỗi chức năng; các trang nhiều lời gọi (bảng điều khiển, danh sách) chậm hơn cần thiết.
- **Rà soát mã nguồn 17/11/2026:** nguồn dữ liệu doanh nghiệp hiện tái sử dụng bể Hikari theo doanh nghiệp, có giới hạn kích thước bể và chỉ báo sức khoẻ; bộ kiểm thử toàn bộ đạt. Cần đo bể và việc thu hồi bể trên môi trường có nhiều doanh nghiệp trước khi xác nhận NFR 30 phút.
- **Bổ sung 17/11/2026:** bể doanh nghiệp cũ được đóng khi doanh nghiệp không còn nguồn dữ liệu hoặc thông tin kết nối đổi; bể được đóng khi service dừng. Hai cụm doanh nghiệp đang có đã bị xoá theo yêu cầu; các doanh nghiệp trong Master cần được khởi tạo lại trước khi đo tải.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `/actuator/health` của `org-service` có thành phần `tenantPools`; sau ba lời gọi `/api/t/positions`, báo `openPools: 1`, `pools: [{tenant: "ptit", idle: 1, active: 0}]` — kết nối được tái dùng thay vì mở mới mỗi truy vấn. Chưa đo hành vi đóng bể sau 60 phút nhàn rỗi trên bản deploy.

### BE-60 — Grafana mở ra tên miền công khai, dùng chung một tài khoản `admin` · Medium

- **Phân hệ / Màn hình:** Chung — hạ tầng giám sát nhật ký (`infra/observability/`); mục *Giám sát log hệ thống* ở thanh bên khu quản trị nền tảng mở trang này.
- **Mức độ:** Medium (bảo mật)
- **Thực tế (đọc mã `d2936dc`, thử ngày 15/11/2026):**
  - `infra/observability/grafana-ingress-route.yaml` đưa `Host(sflow.io.vn) && PathPrefix(/admin/grafana)` thẳng tới Grafana, không middleware nào chặn trước. Mở `https://sflow.io.vn/admin/grafana/` từ Internet được chuyển tới trang đăng nhập `/admin/grafana/login`; `/admin/grafana/api/health` trả 200.
  - Lớp chặn duy nhất là trang đăng nhập của Grafana: `GF_AUTH_ANONYMOUS_ENABLED=false`, `GF_USERS_ALLOW_SIGN_UP=false`, một tài khoản `admin` với mật khẩu ngẫu nhiên 36 ký tự hex sinh trong `install.sh` (Secret `grafana-admin`). Mọi người cần xem nhật ký phải dùng chung tài khoản quản trị Grafana này — có toàn quyền sửa nguồn dữ liệu, bảng điều khiển, người dùng.
  - Loki giữ nhật ký của mọi service trong `sflow-app`, gồm `path`, `tenant`, `requestId`, `status` của từng yêu cầu ở mọi doanh nghiệp. Ai vào được Grafana là đọc được hoạt động của tất cả doanh nghiệp.
  - Chính `infra/observability/README.md` ghi: *"Do not expose Grafana through the public application host until authentication, TLS, and access policy are configured"* — nhưng tuyến công khai đã được thêm.
  - Ảnh `grafana/grafana:11.1.0` không phải bản vá mới nhất của dòng 11.
- **Kỳ vọng — chọn một trong hai:**
  1. **Đặt một lớp chặn trước Grafana** rồi mới mở công khai, ví dụ Cloudflare Access (gói Zero Trust miễn phí) hoặc middleware `ipAllowList` / `basicAuth` của Traefik trên tuyến `/admin/grafana`; tạo tài khoản Grafana riêng vai *Viewer* cho từng người xem, giữ `admin` cho người cài đặt.
  2. **Bỏ tuyến công khai**, giữ Grafana chỉ trong cụm như README (`kubectl port-forward`). Khi đó báo phía frontend để ẩn mục *Giám sát log hệ thống*.
  - Cả hai trường hợp: nâng ảnh Grafana lên bản vá mới nhất.
- **Ảnh hưởng tới FE:** không lỗi chức năng. Mục *Giám sát log hệ thống* chỉ mở thẻ mới tới `/admin/grafana/`; Grafana đăng nhập riêng, không dùng phiên của SFLOW — quản trị nền tảng đã đăng nhập SFLOW vẫn phải nhập tài khoản Grafana.
- **Ghi chú:** Grafana không thay màn *Nhật ký nền tảng*. Grafana là nhật ký kỹ thuật của cụm, giữ 7 ngày (`retention_period: 168h` trong `loki.yaml`); *Nhật ký nền tảng* là nhật ký thao tác nghiệp vụ chỉ ghi thêm, giữ ít nhất 12 tháng, có trạng thái trước – sau (`01` FR-10, BR-52, NFR-42).
- **Rà soát 17/11/2026:** đã bỏ tuyến công khai, install script xoá IngressRoute cũ, FE không còn link public; IngressRoute `grafana` đã được xoá trực tiếp khỏi namespace `sflow-observability` trên cụm. Grafana chỉ truy cập qua port-forward. Cần kiểm tra lại sau mỗi lần cài observability.
- **Kiểm trên bản deploy 19/11/2026:** ảnh `grafana/grafana:11.6.16` (bản vá mới nhất dòng 11) đã triển khai, `/api/health` trong cụm báo `version: 11.6.16`. Không còn `IngressRoute` nào trong `sflow-observability`; mở `https://sflow.io.vn/admin/grafana/` và `/admin/grafana/api/health` từ Internet chỉ nhận trang SPA của frontend (`content-type: text/html`), không tới Grafana.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **mở lại** — hai bên đang khác nhau: **bản deploy vẫn mở công khai** (`https://sflow.io.vn/admin/grafana/api/health` trả `200` Grafana `11.6.16`, `appSubUrl=/admin/grafana`, `/admin/grafana/` chuyển sang trang đăng nhập Grafana), còn **repo đã gỡ tuyến** (`grafana-ingress-route.yaml` xoá, `install.sh` xoá IngressRoute, `grafana.yaml` đặt `GF_SERVER_ROOT_URL=http://localhost:3000/`, `GF_SERVER_SERVE_FROM_SUB_PATH=false`). Dòng *Kiểm trên bản deploy 19/11/2026* phía trên vì vậy không đúng với bản đang chạy. Nhóm cần giữ đường vào Grafana từ `sflow.io.vn` cho thành viên không giữ máy chạy cụm, nên **chọn phương án 1**: đưa lại tuyến `/admin/grafana` vào repo **kèm lớp chặn** (Cloudflare Access gói miễn phí theo danh sách thư của nhóm, hoặc middleware `basicAuth` / `ipAllowList` của Traefik) và tài khoản Grafana vai *Viewer* riêng cho từng người — để lần cài lại sau không làm mất đường vào và Grafana không chỉ dựa vào trang đăng nhập với một tài khoản `admin` dùng chung. Phía frontend đã trả lại mục *Giám sát log hệ thống* (thành viên backend đặt hằng địa chỉ Grafana về `null` trong mã frontend ngày 19/11, khiến mục bị ẩn dù Grafana vẫn mở).
- **Kiểm lại 21/11/2026 (`d6c591c`, bản deploy):** repo đã đưa lại tuyến `infra/observability/grafana-ingress-route.yaml` (`9a9bf00`) — repo và bản deploy nay khớp, `/admin/grafana/api/health` trả 200 (Grafana 11.6.16). Chưa có lớp chặn riêng (basicAuth / danh sách IP / Cloudflare Access); đăng nhập vẫn chung tài khoản `admin`, mật khẩu ghi trong repo — BE-96.
- **Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **không đổi** — `infra/observability/grafana-ingress-route.yaml` vẫn khớp `Host(sflow.io.vn) && PathPrefix(/admin/grafana)` mà không có lớp chặn (middleware).

### BE-61 — Gỡ đề nghị huỷ đơn và xin chuyển việc ở `ticket-service` · Low · Đặc tả đổi

- **Phân hệ / Màn hình:** Doanh nghiệp > Chi tiết đơn, Bảng điều khiển. Trang *Đề nghị chờ tôi quyết định*, popup *Đề nghị huỷ đơn*, *Xin chuyển việc* đã bỏ khỏi đặc tả (`01` v1.2 bỏ FR-55, FR-58, UC-F10; `07` v1.2 bỏ EP-08-24 → EP-08-26, EP-08-31 → EP-08-36; `06` v1.2 còn 43 bảng). **Ghi đè người xử lý giữ nguyên** (EP-08-21, EP-08-22, quyền `TICKET_REASSIGN`).
- **Mức độ:** Low — không lỗi chức năng; mã và bảng thừa.
- **Hiện trạng (đọc mã `d2936dc`):**
  - 9 điểm cuối ở `services/ticket-service/.../api/AdditionalTicketContractController.java:452-645`: `POST /api/tickets/{id}/cancel-requests`, `GET /api/tickets/{id}/transfer-candidates`, `POST /api/tickets/{id}/transfer-requests`, `GET /api/tickets/transfer-requests` + `/{id}/approve`, `/{id}/reject`, `GET /api/tickets/cancel-requests` + `/{id}/approve`, `/{id}/reject`.
  - `TicketApplicationService.java`: `transferCandidates` (`:818`), `dashboardRequests` (`:986`), `requestCancel` (`:1222`), `cancelRequests` (`:1271`), `decideCancel` (`:1328`), `requestTransfer` (`:1380`), `transferRequests` (`:1444`), `decideTransfer` (`:1463`); thu hồi đơn xoá `transfer_requests` (`:1690`); danh sách loại thông báo có `TRANSFER_REQUESTED`, `CANCEL_REQUESTED` (`:1762-1763`); chi tiết đơn trả `pendingRequests` (`:1925-1933`); `allowedActions` thêm `TRANSFER_REQUEST`, `CANCEL_REQUEST` (`:1969`, `:1974`).
  - Bảng `transfer_requests`, `cancel_requests`: `libs/common/src/main/resources/db/tenant/V1__tenant_schema.sql:18-19`, `V2__organization_and_delegation_updates.sql:38-45`; bản trùng ở `services/ticket-service/src/main/resources/db/migration/V1__init_ticket.sql:5-6`, `V2__delegations_and_requests.sql:5-12`.
- **Việc backend cần làm:**
  1. Xoá 9 điểm cuối và các hàm dịch vụ kể trên.
  2. Chi tiết đơn bỏ khối `pendingRequests`; `allowedActions` bỏ `TRANSFER_REQUEST`, `CANCEL_REQUEST` (giữ `REASSIGN`).
  3. Bảng điều khiển doanh nghiệp bỏ khối `requests`.
  4. Thu hồi đơn bỏ câu xoá `transfer_requests` — sau khi xoá bảng câu này sẽ lỗi.
  5. **Migration mới** ở nhánh tenant (số kế tiếp, hiện là `V13` ở `libs/common`; nhánh riêng của `ticket-service` nếu còn chạy thì thêm `V4` tương ứng): `DROP TABLE IF EXISTS transfer_requests; DROP TABLE IF EXISTS cancel_requests;` và xoá thông báo cũ loại `TRANSFER_REQUESTED`, `CANCEL_REQUESTED`. Không sửa `V1`, `V2` đã chạy. Đưa migration cùng đợt triển khai với mã đã gỡ.
  6. Loại thông báo còn 11 giá trị — bỏ `TRANSFER_REQUESTED`, `CANCEL_REQUESTED`. **`REQUEST_DECIDED` giữ**, nghĩa nay là *"Việc ở đơn {mã đơn} đã được giao cho người khác"*, gửi cho người bị ghi đè (`02` §16.3 NOTI-11) — `reassign` ở `TicketApplicationService.java:895-897` đã gửi đúng như vậy.
- **Ảnh hưởng tới FE:** không — giao diện không gọi các điểm cuối này và bỏ qua `pendingRequests`, khối `requests`, hai mã hành động thừa.
- **Cách kiểm lại:** `check_http_be.py` không còn controller cho các đường trên; `GET /api/t/tickets/{id}` không có `pendingRequests`; trong CSDL một doanh nghiệp `\dt` không còn hai bảng.
- **Cập nhật 17/11/2026:** người dùng đã duyệt gỡ API, hành vi, thông báo và bảng dữ liệu. Controller/service đã bỏ các điểm cuối và khối `pendingRequests`/`requests`; migration `V13` xoá thông báo chờ cũ và hai bảng. Migration có thể làm mất yêu cầu chuyển việc/huỷ còn lưu; chưa chạy lên bản deploy.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `GET /api/t/tickets/1` không còn `pendingRequests`; `allowedActions` không có `TRANSFER_REQUEST`/`CANCEL_REQUEST`. Các đường `cancel-requests`, `transfer-requests` không còn controller, trả `404 MSG-32` thay vì 500. Flyway doanh nghiệp `ptit` đã chạy `V13`; `transfer_requests` và `cancel_requests` không còn trong schema.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — các đường đã gỡ trả `404 MSG-32` (`/api/t/tickets/transfer-requests/1`, `/api/t/tickets/cancel-requests/1`, `/api/reports/tickets/processing-time`, `/api/tenancy/isolation-check`, `/api/admin/isolation/pools`, `/api/reports/admin/tenant-growth`); các màn tương ứng ở frontend đã gỡ từ 16/11.

### BE-62 — Gỡ báo cáo thời gian xử lý · Low · Đặc tả đổi

- **Phân hệ / Màn hình:** Doanh nghiệp > Báo cáo. Màn *Báo cáo thời gian xử lý* đã bỏ (`01` v1.2 bỏ FR-64, UC-H03, BR-72; `07` v1.2 bỏ EP-10-09, EP-10-10).
- **Mức độ:** Low
- **Hiện trạng (đọc mã `d2936dc`):** `GET /api/reports/processing-time` và `/export` ở `AdditionalTicketContractController.java:849-880` cùng hàm dịch vụ phía sau; danh sách đơn nhận bộ lọc `handledBy`, `handledFrom`, `handledTo`, `duration` (`TicketApplicationService.java:2303-2313`) — các bộ lọc này chỉ để báo cáo trên mở danh sách đơn đã lọc.
- **Việc backend cần làm:** xoá hai điểm cuối và hàm dịch vụ; bỏ bốn bộ lọc trên (giữ `completedFrom`, `completedTo` — bảng điều khiển dùng).
- **Ảnh hưởng tới FE:** không — giao diện không gọi và không gửi các tham số này nữa.
- **Cách kiểm lại:** `GET /api/reports/processing-time` trả 404; danh sách đơn vẫn lọc đúng theo các tham số còn lại.
- **Cập nhật 17/11/2026:** đã gỡ hai điểm cuối cùng hàm xử lý/xuất; bỏ các bộ lọc `handledBy`, `handledFrom`, `handledTo`, `duration` khỏi hai controller và truy vấn danh sách đơn; giữ `completedFrom`, `completedTo`. Cần kiểm API 404 và bộ lọc danh sách còn lại trên môi trường sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** `GET /api/reports/processing-time` và `/export` trả `404 MSG-32` (trước là 500 do bộ bắt lỗi chung biến "không có handler" thành lỗi hệ thống; đã thêm nhánh 404).
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — các đường đã gỡ trả `404 MSG-32` (`/api/t/tickets/transfer-requests/1`, `/api/t/tickets/cancel-requests/1`, `/api/reports/tickets/processing-time`, `/api/tenancy/isolation-check`, `/api/admin/isolation/pools`, `/api/reports/admin/tenant-growth`); các màn tương ứng ở frontend đã gỡ từ 16/11.

### BE-63 — Gỡ kiểm chứng cô lập và báo cáo tăng trưởng ở `org-service` · Low · Đặc tả đổi

- **Phân hệ / Màn hình:** Chung (*Kiểm chứng cô lập* có ở cả hai phạm vi) và Quản trị nền tảng > *Báo cáo tăng trưởng tenant*. Cả hai màn đã bỏ (`01` v1.2 bỏ FR-66, FR-76, NFR-13, NT-03; `07` v1.2 bỏ EP-01-01 → EP-01-05, EP-10-04, EP-10-05). Cô lập dữ liệu nay chứng minh bằng bộ kiểm thử tự động và chỉ báo bể kết nối (`04` §4.7).
- **Mức độ:** Low
- **Hiện trạng (đọc mã `d2936dc`):**
  - `services/org-service/.../api/AdditionalOrgContractController.java:177-240`: `GET /api/tenancy/isolation-check`, `/isolation-check/probe`, `/api/tenancy/{code}/isolation-check`, `/api/admin/isolation/pools`, `/api/admin/isolation/name-collision`; dịch vụ `OrganizationService.tenantIsolation` (`:169`), `tenantIsolationPath` (`:565`), `tenantIsolationProbe` (`:581`).
  - `AdditionalOrgContractController.java:1641-1665`: `GET /api/reports/admin/growth` và `/export`; `OrganizationService.growthReport` (`:2889-3003`), `growthExport` (`:3004`).
  - Danh sách doanh nghiệp nhận bộ lọc `createdFrom`, `createdTo` (`OrganizationService.java:872-930`) — chỉ báo cáo tăng trưởng dùng để mở danh sách theo tháng.
- **Việc backend cần làm:** xoá 7 điểm cuối và hàm dịch vụ; bỏ bộ lọc `createdFrom`, `createdTo` của danh sách doanh nghiệp. **Giữ** `/actuator/health` (EP-01-06) với thành phần `tenantPools` — cần bể kết nối thật ở BE-59 mới có số để báo.
- **Ảnh hưởng tới FE:** không.
- **Cách kiểm lại:** năm đường `isolation` và hai đường `growth` trả 404; `/actuator/health` gọi bằng mã thông báo quản trị nền tảng vẫn có `tenantPools`.
- **Cập nhật 17/11/2026:** đã gỡ các controller và hàm service cho 5 điểm cuối isolation, 2 điểm cuối growth; bỏ lọc `createdFrom`/`createdTo` khỏi danh sách doanh nghiệp. Giữ `TenantPoolHealthIndicator`. Cần kiểm các đường cũ trả 404 và health sau khi triển khai.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** cả 7 đường cũ trả `404` (`/api/tenancy/isolation-check`, `/isolation-check/probe`, `/api/tenancy/{mã}/isolation-check`, `/api/admin/isolation/pools`, `/api/admin/isolation/name-collision`, `/api/reports/admin/growth`, `/export`). `/actuator/health` có `tenantPools` với số bể và kết nối như BE-59.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — các đường đã gỡ trả `404 MSG-32` (`/api/t/tickets/transfer-requests/1`, `/api/t/tickets/cancel-requests/1`, `/api/reports/tickets/processing-time`, `/api/tenancy/isolation-check`, `/api/admin/isolation/pools`, `/api/reports/admin/tenant-growth`); các màn tương ứng ở frontend đã gỡ từ 16/11.

### BE-64 — Bỏ quyền `TICKET_CANCEL` và hai nhóm đường thừa trong Traefik · Low · Đặc tả đổi

- **Phân hệ / Màn hình:** Chung — danh mục quyền, vai trò mẫu, luật định tuyến.
- **Mức độ:** Low
- **Hiện trạng (đọc mã `d2936dc`):**
  - Danh mục còn **37 quyền** (`01` v1.2 Phụ lục A.1); vai trò mẫu *Quản lý* 15 quyền, *Nhân viên* 6 quyền, *Quản trị doanh nghiệp* đủ 37. `TICKET_CANCEL` còn ở `libs/common/src/main/resources/db/tenant/V9__position_role_contract.sql:42` và `services/org-service/.../service/OrganizationService.java:104`, `:109`, `:111` (ba vai trò mẫu), `:4983`, `:4994` (danh mục, nhóm quyền) cùng bảng tên quyền gần `:5002`.
  - `infra/apps/backend-ingress-route.yaml:7`, `:53` còn `transfer-requests|cancel-requests` trong biểu thức đường.
- **Việc backend cần làm:**
  1. Migration mới ở nhánh tenant: xoá dòng `role_permissions` có mã `TICKET_CANCEL`, rồi xoá dòng đó ở `permissions`.
  2. Bỏ `TICKET_CANCEL` khỏi danh mục, nhóm quyền và ba vai trò mẫu trong `OrganizationService`.
  3. Bỏ `transfer-requests|cancel-requests` khỏi hai luật Traefik.
- **Ảnh hưởng tới FE:** giao diện chỉ khai 37 quyền; nếu backend còn trả `TICKET_CANCEL` thì màn cấu hình vai trò có thể hiện một quyền không có tên dịch.
- **Cách kiểm lại:** danh mục quyền trả 37 mã, vai trò mẫu đúng 37 / 15 / 6; `check_http_be.py` không báo luật Traefik thừa.
- **Cập nhật 17/11/2026 (đã được người dùng duyệt):** danh mục/nhóm quyền/vai trò mẫu đã bỏ `TICKET_CANCEL`; luật Traefik không còn bí danh cho hai nhóm yêu cầu đã gỡ. Migration `V13` dọn `role_permissions`, thông báo cũ và xoá hai bảng. Schema hiện dùng `role_permissions.permission_code`; không có bảng `permissions` riêng để xoá. Chưa chạy migration trên cụm thật.
- **Kiểm trên bản deploy 19/11/2026 (ảnh `2026.11.19.1`):** Flyway doanh nghiệp `ptit` đã chạy `V14` (hợp đồng mẫu đơn, quản trị doanh nghiệp); `role_permissions` không còn `TENANT_ADMIN` lẫn `TICKET_CANCEL`. `GET /api/t/me` của quản trị `ptit` trả đúng **37 quyền** và `isTenantAdmin: true` — quyền quản trị doanh nghiệp nay suy ra từ vai trò `TENANT_ADMIN`, không còn là một mã quyền trong danh mục. Traefik không còn biểu thức `transfer-requests|cancel-requests`.
- **Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`, bản deploy):** **đã hết** — `GET /api/t/me` của quản trị `ptit` trả 37 quyền, không có `TICKET_CANCEL`; vai trò `TENANT_ADMIN` có `permissionCount: 37`.

## 4. Phần frontend đã xử lý

Các chỗ dưới đây đã sửa phía frontend, để một phản hồi lệch không làm sập cả trang. Backend vẫn cần sửa các lỗi ở mục 3.

### 4.1. Đợt 1 — 04/11/2026

| Việc | Ảnh hưởng tới backend |
|---|---|
| Chặn gửi trùng khi bấm đúp nút lưu: lần gửi thứ hai với cùng dữ liệu, trong lúc lần đầu chưa xong, không sinh request | Không còn cặp "201 rồi 409" khi người dùng bấm đúp |
| Hộp báo lỗi tại chỗ hiện câu `message` và mã `reference` của máy chủ | Câu `error.message` của backend sẽ hiện thẳng cho người dùng, nên cần viết dễ hiểu, bằng ngôn ngữ của người dùng |
| Trùng mã khi khởi tạo doanh nghiệp: nhận cả `MSG-61` lẫn `MSG-63`, quay về bước 1 và hiện lỗi ở ô *Mã doanh nghiệp*; trùng mã gói thì hiện lỗi ở ô *Mã gói* | — |
| Chi tiết doanh nghiệp, chi tiết đơn thiếu các khối lồng: trang báo "Không tải được dữ liệu" thay vì sập | Muốn trang hiện được dữ liệu thì backend phải sửa BE-04, BE-08 |
| Ngày rỗng hoặc sai dạng hiện "—", không còn "01/01/1970 · còn NaN ngày" | — |
| Mã sai dạng trên địa chỉ trang (`/admin/tenants/abc`): hiện "Không tìm thấy", không gọi API | — |
| Lỗi 404 hiện "Không tìm thấy nội dung" thay vì "Không tải được dữ liệu" | Frontend dựa vào mã HTTP 404 |
| Sau khi deploy bản frontend mới, ai đang mở thẻ cũ thì trang tự tải lại một lần | — |
| `nginx.conf`: tệp `.map` trả 404 (trước rơi xuống `index.html` với mã 200); bỏ `expires 7d` để chỉ còn một tiêu đề `Cache-Control` | Cần dựng lại ảnh frontend |

### 4.2. Đợt 2 — 05/11/2026

| Việc | Ảnh hưởng tới backend |
|---|---|
| Danh sách doanh nghiệp chia 6 tab theo nhóm trạng thái (kèm số đếm), thêm *Chấm dứt* và *Xoá dữ liệu* ở menu ⋯ của dòng, thêm *Xuất Excel* dựng ở trình duyệt | Tab gửi `status` lặp — cần BE-17. *Xoá dữ liệu* từ danh sách tải chi tiết doanh nghiệp trước — cần BE-04 |
| Biểu đồ tròn *Doanh nghiệp theo gói* / *Doanh thu theo gói*: tự sắp giảm dần trước khi gom phần nhỏ vào "Khác", bỏ dòng "Khác 0" | Backend trả `tenantsByPackage` không theo thứ tự và có cả gói 0 doanh nghiệp — không cần sửa |
| Lỗi tải mã trang khi người dùng đang rời trang (Firefox huỷ tải) không còn kích hoạt tự tải lại — trước đó chặn mất trang người dùng muốn mở | — |
| Phản hồi không theo khuôn (trang HTML của proxy) hoặc mất mạng ở **lệnh ghi** báo "Hệ thống gặp sự cố nên thao tác chưa được thực hiện" thay vì "Không tải được dữ liệu" | — |
| Mất mạng: lệnh đọc và ghi vẫn được gửi để báo lỗi ngay; trước đó thư viện tạm dừng lệnh, nút quay mãi không báo gì | — |
| *Tạo tài khoản* quản trị: lỗi `MSG-25` (mật khẩu chưa đủ mạnh) hiện dưới ô *Mật khẩu ban đầu*; lỗi chung khác hiện ở hộp báo đầu biểu mẫu — trước đó không hiện gì | Câu `MSG-25` của backend hiện nguyên văn — xem BE-22 |
| Lịch sử sao lưu: loại, trạng thái lạ hoặc thiếu hiện "—", kích thước không phải số hiện "—" (trước hiện `backups.type.undefined`, "NaN B") | Cần BE-06 để hiện đủ |
| Trang Hợp đồng chưa có tên doanh nghiệp: tiêu đề và đường dẫn phía trên hiện tên màn thay vì "Hợp đồng —" và một mục rỗng | — |

### 4.3. Đợt 3 — 06/11/2026 (khu doanh nghiệp)

| Việc | Ảnh hưởng tới backend |
|---|---|
| Thân phản hồi không đọc được thành JSON (như BE-39): báo "Không tải được dữ liệu" thay vì coi là danh sách rỗng | Backend cần trả JSON hợp lệ — BE-39 |
| Danh sách mà `data` là đối tượng (`{ positions: [...] }`, `{ requests: [...] }`…) hoặc danh sách không phân trang không phải mảng: báo "Không tải được dữ liệu" thay vì hiện "chưa có dữ liệu" sai sự thật hoặc sập | Muốn hiện dữ liệu thì cần BE-40, BE-42, BE-45 |
| Trang *Tạo vai trò* không còn sập khi danh mục quyền sai khuôn | Cần BE-42 |
| Trang *Hồ sơ cá nhân* không còn sập khi thiếu `roleNames` — trường thiếu hiện "—" | Cần BE-47 để hiện đủ |
| Báo cáo đơn, báo cáo thời gian xử lý, uỷ quyền, phần đầu trang Gói dịch vụ và hoá đơn: thiếu khối bắt buộc thì báo lỗi tải ở đúng khối thay vì sập hoặc báo lỗi ngầm | Cần BE-45, BE-46 |
| Trang chi tiết (hồ sơ nhân viên, vai trò, quy trình, bước, điều kiện, sơ đồ, hồ sơ cá nhân) nhận 404 hiện "Không tìm thấy nội dung" thay vì "Không tải được dữ liệu"; lỗi khác có thêm mã tham chiếu và nút *Thử lại* | Frontend dựa vào mã HTTP 404 — backend đang trả đúng ở nhân viên, quy trình, đơn |
| Bảng và trang chi tiết nhận 403 hiện câu không có quyền của máy chủ, không còn "Không tải được dữ liệu. Vui lòng thử lại" | — |
| Bỏ thuộc tính antd đã ngừng dùng (`destroyOnClose`) — hết cảnh báo console | — |

### 4.4. Đợt 8 — 25/11/2026

| Việc | Ảnh hưởng tới backend |
|---|---|
| Trang *Sửa gói* kiểm khuôn chi tiết gói: thiếu `isActive` hoặc các mô-đun thì báo "Không tải được dữ liệu" thay vì đổ cấu hình sai vào biểu mẫu — tránh lưu đè tắt mô-đun của gói thật. Trang *Hợp đồng* vẫn dùng chi tiết gói như cũ (chỉ cần giá, thời hạn) | Cần BE-101 để sửa được gói |
| Ô *Tìm theo mã đơn* chỉ bỏ qua phạm vi bị từ chối quyền hoặc không còn (403, 404); máy chủ lỗi thì báo "Không tải được dữ liệu" thay vì "Không tìm thấy" — trước đây mọi lỗi bị nuốt thành "không tìm thấy" | Cần BE-108 để tìm được |
| Trang *Thông tin mẫu đơn* chỉ tải danh sách quy trình khi người dùng sửa được mẫu đơn và xem được quy trình; người chỉ xem (ví dụ nhân viên có quyền xem mẫu đơn) đọc tên quy trình ở chi tiết mẫu đơn — hết lời gọi `403` từ khi backend siết quyền xem quy trình (BE-77) | — |

### 4.5. Đợt 9 — 26/11/2026

| Việc | Ảnh hưởng tới backend |
|---|---|
| Trang *Khởi tạo doanh nghiệp*: bước nạp dữ liệu nền ghi "37 quyền" (máy chủ seed 37 quyền từ khi bỏ quyền huỷ đơn; giao diện còn ghi 38) | — |
| Trang *Nhân viên*, *Hồ sơ nhân viên*: người chỉ có quyền xem nhân viên (ví dụ trưởng phòng) không còn gọi danh mục chức danh, vai trò mà mình không có quyền xem — ẩn hai ô lọc *Chức danh*, *Vai trò*; ô chức danh của hồ sơ chỉ hiện chức danh hiện tại; tab vai trò không ghi nguồn gán khi không biết. Trước đó mỗi lần mở trang có hai lời gọi `403` (từ khi backend siết quyền đọc — BE-77) | — |
| Đối chiếu hành vi mới của máy chủ với giao diện: sửa mẫu đơn đang dùng chuyển sang bản nháp mới theo `id` máy chủ trả (đã đúng từ trước); đường dẫn thông báo `/tickets/<id>` mở đúng trang chi tiết đơn; dòng thời gian, nút theo `allowedActions` hiện đúng | Nút ghi đè / giao tay chờ BE-115 |

## 5. Dữ liệu kiểm thử cần dọn

Toàn bộ dữ liệu sinh ra khi kiểm thử đều mang tiền tố `QA_TEST_` (mã doanh nghiệp không cho chữ hoa và dấu gạch dưới nên dùng `qa-test-`). Không dữ liệu có sẵn nào bị sửa. Thư điện tử của dữ liệu QA đợt 2 đều là địa chỉ `@example.com`.

| Loại | Định danh | Trạng thái | Cách dọn |
|---|---|---|---|
| Doanh nghiệp | `qa-test-2254`, id 7, "QA_TEST_ Doanh nghiệp kiểm thử 2254" | Đợt 1 — khởi tạo lỗi ở bước 5 (BE-02), danh sách ghi *Đang hoạt động* (BE-03) | Xoá doanh nghiệp, schema và tài khoản truy cập của nó |
| Bản sao lưu | id 1 của doanh nghiệp 7 | Đợt 1 — SUCCESS | Xoá cùng doanh nghiệp |
| Gói dịch vụ | `QA_TEST_PKG_2300`, id 7 | Đợt 1 — ngừng bán | Xoá gói |
| Doanh nghiệp | `qa-test-1502`, id 9, "QA_TEST_ Doanh nghiệp kiểm thử 1502", schema `tenant_qa-test-1502` | Đợt 2 — khởi tạo lỗi ở bước 5; đã tạm khoá, mở khoá, rồi **chấm dứt** ngày 05/11/2026. Xoá dữ liệu bị chặn (BE-21 và quy tắc 90 ngày) | Nhóm backend xoá thẳng doanh nghiệp, schema, tài khoản truy cập |
| Bản sao lưu | 1 bản của doanh nghiệp 9 | Đợt 2 — SUCCESS | Xoá cùng doanh nghiệp |
| Gói dịch vụ | `QA_TEST_PKG_1450`, id 8, tên "QA_TEST_ Gói kiểm thử (sửa lần 3)" | Đợt 2 — đang bán, doanh nghiệp 9 đang tham chiếu | Ngừng bán, xoá sau khi xoá doanh nghiệp 9 |
| Gói dịch vụ | `QA_TEST_PKG_1458`, id 9 | Đợt 2 — **đã xoá** qua giao diện | Không cần dọn |
| Tài khoản quản trị nền tảng | `qa_test_1513` (id 3) và `qa_test_offline` (id 4), thư `@example.com` | Đợt 2 — **đã khoá** sau khi kiểm. `qa_test_offline` sinh ra từ ca thử mất mạng: lệnh tạo bị thư viện frontend tạm dừng rồi tự gửi khi có mạng lại (đã sửa — mục 4.2) | Xoá bản ghi (giao diện không có thao tác xoá) |
| Nhật ký | Các lần đăng nhập sai, tạo / khoá / đặt lại mật khẩu tài khoản QA, tạo doanh nghiệp QA | — | Không cần dọn |
| — | **Kiểm lại 06/11/2026** | Danh sách doanh nghiệp chỉ còn `ptit` (id 1) và `bcphong` (id 2) — doanh nghiệp QA đợt 1, 2 đã được dọn cùng lần dựng lại dữ liệu. Gói `QA_TEST_PKG_2300` (id 7), `QA_TEST_PKG_1450` (id 8) và hai tài khoản `qa_test_1513`, `qa_test_offline` **vẫn còn** | Xoá như các dòng trên |
| Doanh nghiệp `bcphong` | Đợt 3 — mọi lần tạo cấp, đơn vị, chức danh, quy trình, lĩnh vực, mẫu đơn `QA_TEST_` đều lỗi nên **không bản ghi nào được tạo**. Số điện thoại hồ sơ `admin` đã lưu thử rồi trả về rỗng như cũ | — | Không cần dọn |
| — | **Kiểm lại 15/11/2026** | Toàn bộ dữ liệu QA đợt 1 → 3 (doanh nghiệp, gói, tài khoản quản trị) không còn sau lần dựng lại dữ liệu | — |
| Doanh nghiệp | `qa-test-1236`, id 8, "QA_TEST_ Doanh nghiệp kiểm thử 1236", cụm `tenant-qa-test-1236` | Đợt 4 — khởi tạo, gia hạn, sao lưu, tạm khoá, **chấm dứt** ngày 15/11/2026. Xoá dữ liệu bị chặn bởi quy tắc 90 ngày | Xoá doanh nghiệp, namespace và cụm PostgreSQL `tenant-qa-test-1236` |
| Kỳ hợp đồng, hoá đơn, sao lưu | Kỳ id 11, 12; hoá đơn id 1 (`CANCELLED`), id 2 (`PAID`, 1.000 đ); bản sao lưu id 1 — đều của doanh nghiệp 8 | Đợt 4 | Xoá cùng doanh nghiệp 8 |
| Gói dịch vụ | `QA_TEST_PKG_1236`, id 7 | Đợt 4 — **đã ngừng bán**; không xoá được vì doanh nghiệp 8 còn tham chiếu (`422 MSG-60`) | Xoá sau khi xoá doanh nghiệp 8 |
| Tài khoản quản trị nền tảng | `qa_test_1248w` (id 2), `qa_test_1248` (id 3), thư `@example.com` | Đợt 4 — **đã khoá** (`INACTIVE`) | Xoá bản ghi |
| Yêu cầu tư vấn | id 6, "QA_TEST_ Công ty kiểm thử" | Đợt 4 — đã chuyển `REJECTED` | Xoá bản ghi (API không có thao tác xoá) |
| Gói của `ptit` | Kỳ id 13 (*Gói Chuyên nghiệp*, thử bật trợ lý) và id 14 (*Gói Tiêu chuẩn*, trả lại) | Đợt 4 — `ptit` đang ở *Gói Tiêu chuẩn* như trước, nhưng kỳ gốc id 10 (`2026-11-12` → `2027-11-12`) bị chuyển `EXPIRED`; gói *Tiêu chuẩn* đã sửa tạm rồi trả đúng giá trị cũ | Xoá kỳ 13, 14; đặt lại kỳ 10 `ACTIVE`, `tenants.package_id = 4` |
| Dữ liệu trong `ptit` | Cấp, đơn vị (2 bản trùng mã), chức danh, vai trò, lĩnh vực, quy trình `QA_TEST_` | Đợt 4 — **đã xoá** qua giao diện API | Không cần dọn |
| Nhân viên trong `ptit` | id 5, 6 (trước là `qa_test_staff_1251`, `qa_test_mgr_1251`) | Đợt 4 — **đã ẩn danh** (`deleted-5`, `deleted-6`, `INACTIVE`), chuyển về đơn vị gốc, chức danh *Trưởng nhóm*; API không có xoá hẳn. Chức danh *Trưởng nhóm* vì vậy ghi 3 người giữ (BE-58) | Xoá hai dòng `users` |
| Uỷ quyền trong `ptit` | id 1, từ nhân viên id 6 tới *PTIT Admin*, 16 → 18/11/2026 | Đợt 4 — không huỷ được (BE-58) | Xoá dòng `delegations` id 1 |
| Nhật ký | Đăng nhập, tạo / sửa / xoá bản ghi QA ở cả hai phía | — | Không cần dọn |
| Cụm PostgreSQL doanh nghiệp | `tenant-ptit` / cụm `ptit`, `tenant-qa-test-1236` / cụm `qa-test-1236` | 17/11/2026 — đã xoá toàn bộ hai namespace theo yêu cầu; dữ liệu doanh nghiệp trong các CSDL này không thể khôi phục từ thao tác xoá | Gọi `reset-provision` có xác nhận mã doanh nghiệp sau khi backend mới được triển khai để tạo lại CSDL trắng. Không xoá cụm Master `cluster-postgres` |
| E2E nghiệp vụ `ptit` | Doanh nghiệp id 7; lĩnh vực, quy trình, bước, mẫu đơn, đơn id 1; đơn `TK-2026-000001`; tài khoản QA id 2 (`e2e_admin_20261118`) và id 3 (`e2e_staff_20261118`) | 18/11/2026 — luồng tạo mẫu đơn → quy trình → gửi và duyệt đơn đã kiểm; hai tài khoản QA đã khoá. Kỳ hợp đồng 15 là gói *Chuyên nghiệp* dùng tạm; kỳ hợp đồng 16 là *Tiêu chuẩn* đang hoạt động. API báo `mailSent=true` cho địa chỉ `example.invalid`; chưa xác nhận giao thư. | Giữ đơn đã duyệt làm bằng chứng; không xoá doanh nghiệp hay bản ghi này khi chưa có yêu cầu riêng |
| Vai trò / chức danh / nhân viên kiểm BE-49, BE-58 | Role `QA_INHERIT` (id 4), chức danh `QA_INHERIT_POS` (id 1), nhân viên `qa_inherit_000039` (id 4), uỷ quyền id 1 trong `ptit` | 19/11/2026 — đã kiểm kế thừa quyền, xoá đệm quyền và ẩn danh; đã xoá nhân viên, chức danh, vai trò, uỷ quyền và thông báo liên quan bằng SQL sau kiểm | Không cần dọn |
| Tài khoản quản trị nền tảng | `qa_probe_000258` (id 4) | 19/11/2026 — kiểm BE-56 rồi xoá dòng `system_admins` và thư `mail_outbox` | Không cần dọn |
| Trạng thái doanh nghiệp `qa-test-1236` | Tạm đặt `SUSPENDED` rồi `EXPIRED` để kiểm BE-55, sau đó trả `DELETED` | 19/11/2026 — đã trả đúng trạng thái cũ | Không cần dọn |
| Thư điện tử kiểm | `qa-inherit-*@example.com`, `qa-probe-*@example.com` | 19/11/2026 — thư đã xếp/gửi tới miền `example.com`; dòng `mail_outbox` đã xoá | Không cần dọn |
| Đợt 5 — kho tri thức `ptit` | Tài liệu id 1 "QA_TEST_ Quy chế nghỉ phép", phiên hỏi đáp id 2 | 19/11/2026 — **đã xoá** qua API sau khi thử; bảng tri thức `rag-service` tự tạo trong CSDL `ptit` ở lần chạm đầu được giữ (bảng rỗng) | Không cần dọn |
| Đợt 5 — gói *Tiêu chuẩn* (id 4) | Tạm bật trợ lý (`features.ai`, 50 lượt hỏi, 2.000 đoạn) để thử kho tri thức | 19/11/2026 — **đã trả đúng giá trị cũ** (so từng trường, chỉ khác `updatedAt`) | Không cần dọn |
| Đợt 5 — đơn vị trùng mã | `POST /api/t/departments` mã `ROOT` để thử BE-54 | 19/11/2026 — bị chặn `409`, không sinh bản ghi | Không cần dọn |
| Đợt 5 — kiểm theo vai trò trong `ptit` | Đơn vị id 2 `QA_TEST_ Phòng thử 2326`; chức danh id 2, 3; nhân viên id 5, 6, 7 (`qa_test_mgr_2326`, `qa_test_staffa_2326`, `qa_test_staffb_2326`); quy trình id 2; mẫu đơn id 4; đơn id 2, 3, 4 (`TK-2026-000002` → `000004`); uỷ quyền id 2 | 19/11/2026 — uỷ quyền **đã huỷ**; quy trình, mẫu đơn **đã lưu trữ**; ba nhân viên **đã ẩn danh** (`deleted-5` → `deleted-7`). Chức danh, đơn vị không xoá được (BE-78); đơn không có thao tác xoá | Xoá ba đơn, ba dòng `users`, hai chức danh, đơn vị 2, mẫu đơn 4, quy trình 2 |
| Đợt 6 — gói dịch vụ | `QA_TEST_PKG_1143`, id 8 | 21/11/2026 — **đã xoá** qua API | Không cần dọn |
| Đợt 6 — yêu cầu tư vấn | id 7, "QA_TEST_ Công ty" | 21/11/2026 — đã chuyển `REJECTED` | Xoá bản ghi |
| Đợt 6 — quản trị nền tảng | `qa_test_1143w` (id 5), `qa_test_1143` (id 6); `qa_test_1248` (id 3, đợt 4) | 21/11/2026 — đã khoá (`INACTIVE`) | Xoá bản ghi |
| Đợt 6 — doanh nghiệp `qa-test-1236` (id 8) | Bị mở lại `ACTIVE` (BE-79) rồi chấm dứt lại — `terminatedAt` nay là 21/11/2026; kỳ id 17 (`RENEW`, `PENDING`); hoá đơn id 3 `INV-20261121687D9090` (huỷ rồi bị đánh dấu đã thu — BE-80) | 21/11/2026 | Xoá cùng doanh nghiệp 8 |
| Đợt 6 — tổ chức trong `ptit` | Đơn vị id 3 `QA_TEST_ Phòng thử 1136`; chức danh id 4, 5; vai trò id 5 `QA_TEST_ROLE_1147`; nhân viên id 8 → 12 đã ẩn danh (`deleted-8` → `deleted-12`) | 21/11/2026 — không xoá được (BE-78) | Xoá bằng SQL |
| Đợt 6 — mẫu đơn, quy trình trong `ptit` | Lĩnh vực id 2; mẫu đơn id 6, 7, 8 (đã lưu trữ); quy trình id 3, 4 (đã lưu trữ) | 21/11/2026 — không xoá được (BE-78) | Xoá bằng SQL |
| Đợt 6 — đơn trong `ptit` | `TK-2026-000005` → `000013` (id 5 → 13); id 5, 6, 7, 10, 11 còn chờ xử lý, người giữ bước đã ẩn danh; nháp id 12, 14 đã xoá | 21/11/2026 | Xoá bằng SQL |
| Đợt 6 — kho tri thức, trợ lý | Tài liệu id 3 → 9, phiên hỏi đáp id 5 → 11 | 21/11/2026 — **đã xoá**, trừ phiên id 9 của nhân viên đã ẩn danh (chờ `rag-service` xoá khi ẩn danh — RBE-16) | Không cần dọn |
| Đợt 6 — gói *Tiêu chuẩn* (id 4), thương hiệu `ptit` | Tạm bật trợ lý hai lần; sửa thương hiệu rồi đặt lại | 21/11/2026 — **đã trả đúng giá trị cũ** | Không cần dọn |
| Đợt 7 — tổ chức trong `ptit` | Đơn vị id 5, 6; chức danh id 8, 9, 10; vai trò id 8, 10; quy trình id 8, 9, 10; mẫu đơn id 10, 12; nháp id 15, 16; uỷ quyền id 6 | 23/11/2026 — **đã xoá** qua API (uỷ quyền đã huỷ) | Không cần dọn |
| Đợt 7 — nhân viên trong `ptit` | id 13 → 17 (`qa_test_*_1551`) | 23/11/2026 — **đã ẩn danh** (`deleted-13` → `deleted-17`); API không có xoá hẳn | Xoá năm dòng `users` |
| Đợt 7 — kho tri thức, trợ lý | Tài liệu id 11 → 15, phiên hỏi đáp id 15 → 20 | 23/11/2026 — **đã xoá** | Không cần dọn |
| Đợt 8 — tổ chức trong `ptit` | Đơn vị id 7 `QA_TEST_ Phòng thử 1909`, id 8 `QA_TEST_ Phòng chỉ người bị khoá 1909`; chức danh id 11 → 14; vai trò id 11, 14 | 25/11/2026 — không xoá được: người giữ đều đã ẩn danh nhưng vẫn bị tính (BE-78 lỗi lại). Đơn vị 7 từng bị đổi thành gốc khi thử sửa (BE-110) — đã khôi phục về dưới `ROOT` | Xoá bằng SQL |
| Đợt 8 — nhân viên trong `ptit` | id 18 → 23 (`qa_test_*_1909`, `qa_test_u_1912`) | 25/11/2026 — **đã ẩn danh** (`deleted-18` → `deleted-23`) | Xoá sáu dòng `users` |
| Đợt 8 — mẫu đơn, quy trình trong `ptit` | Mẫu đơn id 15, 17 (đã lưu trữ, còn đơn tham chiếu); quy trình id 11, 13 (đã lưu trữ, mẫu đơn còn trỏ). Mẫu đơn 13, 18 → 21, quy trình 12, 14, 15, lĩnh vực 3, vai trò 13 đã xoá | 25/11/2026 | Xoá bằng SQL phần còn |
| Đợt 8 — đơn trong `ptit` | `QA-TEST-1909-202611-0001` → `0007` (id 17 → 23), `QATESTE1909-202611-0001` (id 24), `E2E_20261118-202611-0001`, `0002` (id 26, 27) — đã kết thúc (duyệt, từ chối, thu hồi); nháp id 25 đã xoá | 25/11/2026 | Xoá bằng SQL |
| Đợt 8 — kho tri thức, trợ lý | Tài liệu id 16, các phiên hỏi đáp thử | 25/11/2026 — **đã xoá** | Không cần dọn |
| Đợt 8 — phía nền tảng | Gói `QA_TEST_PKG_1907` (id 9) đã xoá; yêu cầu tư vấn id 10 `REJECTED`; quản trị `qa_test_1907w` (id 7), `qa_test_1907` (id 8) `INACTIVE`; hoá đơn id 5, 6 của `qa-test-1236` (lập trả 500 nhưng vẫn ghi — BE-81) đã huỷ; kỳ hợp đồng id 21 của `qa-test-1236` (BE-102) | 25/11/2026 | Xoá yêu cầu tư vấn, hai quản trị, hai hoá đơn, kỳ 21 |
| Đợt 8 — doanh nghiệp `qa-test-2103` (id 11) | Khởi tạo để kiểm tiến trình khởi tạo (người dùng cho phép); kẹt ở bước nạp dữ liệu nền (BE-111); cụm CSDL `tenant-qa-test-2103` đã dựng; quản trị đầu tiên `qa_admin_2103`, thư `qa_test_2103@example.com` | 25/11/2026 — **đã chấm dứt** lúc 21:14; luồng khởi tạo trên máy chủ vẫn treo | Dừng luồng treo (khởi động lại org-service), xoá doanh nghiệp và cụm CSDL |
| Đợt 9 — tổ chức trong `ptit` | Đơn vị id 9 `QA_TEST_ Phòng thử 2308`, id 10 `QA_TEST_ Phòng chỉ người bị khoá 2308`; chức danh id 15, 16, 17; vai trò id 16, 18 | 26/11/2026 — nhân viên đã ẩn danh; trưởng đơn vị 9 đã bỏ; đơn vị, chức danh, vai trò **không xoá được** — chỉ còn người đã ẩn danh mà vẫn bị chặn (BE-78) | Xoá bằng SQL |
| Đợt 9 — nhân viên trong `ptit` | id 24 → 28 (`qa_test_*_2308`) và nhân viên tạo ở lượt thao tác ghi (`qa_test_u_2313`) | 26/11/2026 — **đã ẩn danh** (`deleted-24` → `deleted-29`); API không có xoá hẳn | Xoá sáu dòng `users` |
| Đợt 9 — mẫu đơn, quy trình trong `ptit` | Quy trình id 16, 18, 19 (hàng đợi), 22 (k6), 20, 21 (lượt thao tác ghi); mẫu đơn `QA-TEST-2308` (id 22 → 23), `QATEST22308` (24), `QATEST32308` (25, đã lưu trữ), `QATESTE2308` (26), `QATESTQ2308` (27), `QATESTK6` (30) | 26/11/2026 — mẫu đơn còn đơn tham chiếu **đã lưu trữ** (23, 26, 27, 30), mẫu không có đơn **đã xoá** (22, 24, 25; 28, 29 của lượt thao tác ghi); quy trình 16, 18, 19, 22 **đã lưu trữ** (mẫu đơn đã lưu trữ còn trỏ), 17, 20, 21 **đã xoá** | Xoá bằng SQL |
| Đợt 9 — đơn trong `ptit` | `QA-TEST-2308-202611-0001` → `0008` (id 28 → 34, 37), `QATESTE2308-202611-0001` (35), `QATESTQ2308-202611-0001` (36, đã thu hồi); đo tải: `QATESTK6-202611-0001` → `0115` (110 đã duyệt, 5 đã thu hồi; 50 nháp gửi lỗi đã xoá) | 26/11/2026 — **đã kết thúc** — thu hồi, từ chối, huỷ đơn chờ hiệu chỉnh; đơn 28 kẹt ở bước *thực hiện* (BE-112) được quản trị giao lại cho trưởng phòng rồi từ chối; nháp có tệp đã xoá | Xoá bằng SQL nếu cần |
| Đợt 9 — kho tri thức, trợ lý | Tài liệu id 17, phiên hỏi đáp id 28, 29 và ba phiên hỏi thử | 26/11/2026 — **đã xoá** | Không cần dọn |
| Đợt 9 — phía nền tảng | Gói `QA_TEST_PKG_2306` (id 10) đã xoá; yêu cầu tư vấn id 11 đã đóng; quản trị `qa_test_2306w` (id 9), `qa_test_2306` (id 10) `INACTIVE`; hoá đơn id 7 huỷ, id 8 kẹt `PROCESSING` (BE-116) của doanh nghiệp `qa-test-1236` | 26/11/2026 | Xoá bản ghi; hoá đơn 8 xoá cùng doanh nghiệp 8 |
| Đợt 9 — doanh nghiệp `qa-test-2316` (id 12) | Khởi tạo để kiểm BE-111 (người dùng cho phép); lỗi ở bước nạp dữ liệu nền, chạy lại một lần, rồi chấm dứt; cụm CSDL của doanh nghiệp đã dựng ở bước 1 | 26/11/2026 — `TERMINATED` | Xoá cụm CSDL `qa-test-2316` và bản ghi doanh nghiệp |
| Đợt 10 — dọn dữ liệu cũ | Chức danh id 2, 3, 11 → 18; vai trò id 11, 14, 16, 19; đơn vị id 2, 7 → 10 trong `ptit` (đợt 5, 8, 9) | 28/11/2026 — **đã xoá** qua API sau khi BE-78 hết | Không cần dọn |
| Đợt 10 — tổ chức, người trong `ptit` | Đơn vị id 11, 12 (`QA_TEST_ … 1812`); chức danh id 19, 20, 21; vai trò thử; nhân viên `qa_test_mgr_1812`, `qa_test_mgr2_1812`, `qa_test_staffa_1812`, `qa_test_staffb_1812`, `qa_test_staffc_1812` và nhân viên tạo ở lượt thao tác ghi | 28/11/2026 — xem sổ dọn cuối đợt ở dòng dưới | 28/11/2026 dọn qua API: đơn vị 11, 12, chức danh 19 → 22, vai trò 21, 23, 24 **đã xoá** (BE-78 hết); nhân viên 30 → 35 gỡ vai rồi **ẩn danh** (`deleted-30` → `deleted-35`) — còn bản ghi ẩn danh, xoá thẳng nếu cần |
| Đợt 10 — mẫu đơn, quy trình, đơn trong `ptit` | Mẫu đơn `QA-TEST-1812`, `QATESTE1812`, `QATESTQ1812`, `QATEST31812`, `QATESTK628` (id 37); quy trình `QA_TEST_QT1812`, `…QTE1812`, `…QTQ1812`, `QA_TEST_K628` (id 27); đơn `QA-TEST-1812-202611-0001` → `0008`, `QATESTE1812-202611-0001`, `QATESTQ1812-202611-0001`, `0002`; đo tải `QATESTK628-202611-0001` → `0428` (đã duyệt hết) | 28/11/2026 | 28/11/2026 dọn qua API: đơn chờ thu hồi hoặc từ chối, đơn chờ hiệu chỉnh huỷ — mọi đơn đã kết thúc; mẫu đơn 31, 33, 34 **đã xoá**, 32, 35, 36, 37 **lưu trữ** (còn đơn tham chiếu, `MSG-34`); quy trình 23, 25, 26, 27 **lưu trữ** (mẫu đơn còn dùng, `MSG-89`) — xoá thẳng đơn, mẫu đơn, quy trình `QA_TEST_`/`QATEST` nếu cần |
| Đợt 10 — kho tri thức, trợ lý | Tài liệu id 18, phiên hỏi đáp id 33, 34 và hai phiên thử | 28/11/2026 — **đã xoá** | Không cần dọn |
| Đợt 10 — phía nền tảng | Doanh nghiệp `qa-test-1816` (id 13) **đã chấm dứt**, cụm CSDL đã dựng; bản sao lưu id 3 của `ptit`; hoá đơn id 9 (huỷ) của `qa-test-1236`; gói, quản trị, yêu cầu tư vấn QA của lượt thao tác ghi | 28/11/2026 | Xoá cụm CSDL `qa-test-1816` và bản ghi doanh nghiệp; phần còn lại xoá bản ghi |
| Đợt 10 — thương hiệu `ptit` | Sửa tên hiển thị, màu rồi tải logo — org-service ngừng (BE-106) trước bước đặt lại | 28/11/2026 — **đã đặt lại** sau khi service lên lại (tên hiển thị rỗng, màu `null`) | Không cần dọn |
| Đợt 11 — tổ chức, người trong `ptit` (kiểm trợ lý 29–30/11) | Đơn vị id 13, 14 (`QA_TEST_ Phòng trợ lý A/B 0939`); chức danh id 23, 24, 25; nhân viên `qa_test_mgr_0939`, `qa_test_staffa_0939`, `qa_test_staffb_0939` (id 36 → 38) | 30/11/2026 — đơn vị, chức danh **đã xoá**; nhân viên gỡ vai rồi **ẩn danh** (`deleted-36` → `deleted-38`) | Xoá thẳng ba bản ghi ẩn danh nếu cần |
| Đợt 11 — mẫu đơn, quy trình, đơn trong `ptit` | Mẫu đơn `QATESTNP0939` (id 41), `QATESTHD0939` (id 42); quy trình `QA_TEST_NP0939` (id 30), `QA_TEST_HD0939` (id 31); đơn `QATESTNP0939-202611-0001` (huỷ), `…-0002` (từ chối), `QATESTHD0939-202611-0001`, `…-0002` (thu hồi) | 30/11/2026 — mọi đơn **đã kết thúc**; mẫu đơn, quy trình **lưu trữ** (còn đơn tham chiếu, `MSG-34` / `MSG-89`) | Xoá thẳng đơn, mẫu đơn, quy trình nếu cần |
| Đợt 11 — kho tri thức, trợ lý | Tài liệu id 19 → 25, các phiên hỏi đáp của ba tài khoản QA và hai phiên của quản trị | 30/11/2026 — **đã xoá** | Không cần dọn |
| Đợt 11 — phía nền tảng | Doanh nghiệp `qa-test-1103` (id 14, khởi tạo để kiểm hoá đơn đang xử lý — người dùng cho phép), cụm CSDL đã dựng; kỳ hợp đồng đầu; hoá đơn `INV-202611307FC1C007` (id 10) và giao dịch VNPay sandbox bỏ dở | 30/11/2026 — hoá đơn **đã huỷ**, doanh nghiệp **đã chấm dứt** | Xoá cụm CSDL `qa-test-1103` và bản ghi doanh nghiệp, kỳ, hoá đơn, giao dịch |
| Đợt 11b — kiểm lại sau dựng lại giao diện và trợ lý (`ptit`) | Đơn vị id 15, 16; chức danh id 26, 27, 28; nhân viên `qa_test_mgr_1444`, `qa_test_staffa_1444`, `qa_test_staffb_1444` (id 39 → 41); mẫu đơn `QATESTNP1444` (id 43), `QATESTHD1444` (id 44); quy trình id 32, 33; đơn `QATESTNP1444-202611-0001` (huỷ), `…-0002` (từ chối), `QATESTHD1444-202611-0001`, `…-0002` (thu hồi); tài liệu tri thức id 26 → 31 và các phiên hỏi đáp | 30/11/2026 — tài liệu, phiên, chức danh, đơn vị **đã xoá**; nhân viên **ẩn danh** (`deleted-39` → `deleted-41`); mọi đơn đã kết thúc; mẫu đơn, quy trình **lưu trữ** (còn đơn tham chiếu) | Xoá thẳng bản ghi ẩn danh, đơn, mẫu đơn, quy trình nếu cần |

## 6. Cách kiểm lại sau khi sửa

Các lỗi đã hết không ghi lại ở đây. Mỗi bước dưới đây ứng với lỗi còn mở sau kiểm lại 19/11/2026.

0. **BE-73, BE-74, BE-75, BE-77 (làm trước):** từ giao diện, quản trị tạo quy trình → thêm bước → xuất bản → tạo mẫu đơn gắn quy trình → xuất bản → nhân viên gửi đơn: không bước nào bị từ chối; bước chưa tới lượt ở trạng thái chờ, không giao cho người gửi; uỷ quyền tới người không đủ quyền bị từ chối; quản trị ghi đè được người xử lý ở mọi đơn vị; nhân viên thường gọi tám điểm cuối ở BE-77 nhận 403. **BE-76:** bấm một thông báo đơn mở đúng chi tiết đơn.
1. **BE-67, BE-68, BE-69 (khu doanh nghiệp, có đơn `TK-2026-000001`):** `GET /api/t/tickets/queue` trả 200; `GET /api/t/forms/2/versions`, `/workflow-check`, `/publish-check`, `GET /api/t/tickets/1/timeline` trả đúng kiểu frontend; đơn đã duyệt có `completedAt`; quy trình 1 ghi `runningTicketCount: 0`.
2. **BE-66:** gửi một đơn mới — mã dạng `<MÃ_MẪU>-<yyyyMM>-0001`.
3. **BE-06, BE-70, BE-72:** `GET /api/admin/tenants/7/backups` trả 200; `GET /api/admin/tenants/8/subscriptions` mỗi kỳ một dòng, `no` đếm từ 1; `GET /api/admin/schema/versions` có `targetVersion` bằng phiên bản migration mới nhất.
4. **BE-17, BE-18, BE-10:** `userCount` của `ptit` bằng số người dùng; giám sát mức dùng lọc được theo gói; dòng nhật ký nền tảng của thao tác trên doanh nghiệp có `tenant`, `targetType`, `targetId`.
5. **BE-71:** đăng nhập `system_admin` liền 50 lần — không lần nào 500.
6. **BE-60:** tuyến `/admin/grafana` có trong repo kèm lớp chặn; từ máy ngoài cụm mở được sau lớp chặn bằng tài khoản *Viewer* riêng; chạy lại `infra/observability/install.sh` không làm mất tuyến.
7. **BE-31:** nhóm chốt phương án (đổi bảng theo tài liệu hay ghi lại tài liệu CSDL theo cấu trúc thật) và báo phía tài liệu.
8. **BE-23, BE-25, BE-26, BE-28, BE-11, BE-14:** chưa kiểm lại đợt này — kiểm cùng lần sau: sao lưu rồi phục hồi một doanh nghiệp QA; so trường 5 điểm cuối phía nền tảng; tạo tài khoản quản trị bằng hộp thư thật; `GET /api/admin/me` với mã đăng nhập hỏng; tạo tài khoản quản trị trùng tên; lý do khởi tạo lỗi.
9. **BE-30:** báo lại token Cloudflare Tunnel cũ đã thu hồi.
10. Báo lại để phía frontend chạy lại bộ kiểm với backend thật, kèm một tài khoản nhân viên thường của `ptit` để kiểm quyền theo chức danh (BE-49) từ phía frontend.
12. **Làm trước (đợt 7):** BE-97 — gửi một đơn trên mẫu `E2E_20261118` trả 200, có mã `E2E_20261118-<yyyyMM>-0001`; BE-98 — tạo quy trình, xuất bản, tạo mẫu đơn gắn quy trình, xuất bản được; rồi chạy lại toàn bộ luồng ở bước 0 (duyệt hai bước, uỷ quyền + huỷ, ghi đè, chuyển tiếp, hiệu chỉnh, từ chối, thu hồi) và xem dòng thời gian ghi đúng *Duyệt* (BE-90), thông báo lúc gửi nêu mã đơn (BE-76). BE-81 — đặt khoá VNPay sandbox, lập hoá đơn, mở liên kết thanh toán không đăng nhập. BE-88 — tải tệp 1,5 MB lên trường giới hạn 1 MB trả `400 MSG-84`; ảnh đại diện 1,5 MB lưu được. BE-92 — xuất dữ liệu cá nhân của nhân viên chưa có giới tính, ngày sinh trả 200. BE-100 — xoá vai trò chỉ người bị khoá giữ trả `409`.
11. **BE-79 → BE-96 (đợt 6):** chuyển doanh nghiệp `TERMINATED` sang `ACTIVE` bị chặn; `mark-paid` hoá đơn đã huỷ bị chặn; mở liên kết thanh toán sao chép từ chi tiết hoá đơn trên trình duyệt không đăng nhập → thấy hoá đơn, bấm *Thanh toán* tới được cổng; chuyển tiếp một bước thành công; bước thứ 8 bị chặn; tải tệp mẫu nhập nhân viên mở được bằng Excel, xem trước chạy; tạo trùng mã vai trò / chức danh / quy trình trả 409; tải ảnh đại diện được; tệp vượt cỡ trả 400; nhật ký doanh nghiệp có thao tác tổ chức, mẫu đơn, quy trình; dòng thời gian có đủ sự kiện; xuất dữ liệu cá nhân đủ phần; `THONG_TIN_DANG_NHAP.md` không còn trong repo và lịch sử, ba mật khẩu đã đổi.

### Cập nhật 19/11/2026 — trạng thái xác minh phần còn mở

- **Môi trường kiểm:** ảnh `2026.11.19.1` cho cả năm service Java, triển khai đủ 1/1 trên `sflow-app`; doanh nghiệp `ptit` (cụm `ptit`, bản chính `ptit-1`, CSDL `tenant`).
- **Đã đóng bằng kiểm trên bản deploy:** BE-08, BE-49, BE-51, BE-52, BE-54, BE-55, BE-56, BE-57, BE-58, BE-59, BE-60, BE-61, BE-62, BE-63, BE-64. Bằng chứng ghi tại từng mục.
- **Migration:** Flyway doanh nghiệp `ptit` đã chạy `V13` và `V14` thành công; `transfer_requests`/`cancel_requests` không còn, `role_permissions` không còn `TENANT_ADMIN`/`TICKET_CANCEL`, các cột `archive_reason`, `placeholder`, `help_text`, `default_value` đã có.
- **Sửa thêm trong lượt này:** bộ bắt lỗi chung trả `404 MSG-32` cho đường dẫn không còn tồn tại thay vì `500` (điều kiện đóng BE-61 → BE-63); `/actuator/health` của `org-service` công bố khối `tenantPools`; `holderCount` của vai trò chỉ đếm người `ACTIVE`.
- **Kiểm thử mã nguồn:** `mvn test` toàn reactor đạt trước khi dựng ảnh.
- **BE-30:** vẫn cần người có quyền Cloudflare xác nhận token cũ đã thu hồi; không thể xác nhận chỉ từ mã nguồn hoặc Kubernetes.
- **Chưa kiểm:** ràng đua tạo trùng mã đồng thời trên PostgreSQL (BE-54); hành vi đóng bể doanh nghiệp sau 60 phút nhàn rỗi (BE-59); tổ hợp nhiều `categoryId` của danh sách mẫu đơn (BE-08).
- **Phía frontend kiểm lại cùng ngày (§2.1.3):** đồng ý đóng BE-49 → BE-52, BE-54 → BE-59, BE-61 → BE-64. **Không** đóng BE-08 (năm điểm cuối còn lệch — BE-67, BE-68) và BE-60 (bản deploy vẫn mở Grafana công khai, khác repo). BE-06 mở lại.

## Ghi chú xử lý 21/11/2026 — backend local, bản deploy `2026.11.21.1`

- **Đã sửa trong code local và dựng lại ảnh/tag `2026.11.21.1`:** BE-28, BE-66, BE-67, BE-68, BE-69, BE-70, BE-72, BE-73, BE-74, BE-75, BE-76, BE-77, BE-78 (phần 2), BE-79, BE-80, BE-81, BE-82, BE-83, BE-84, BE-85, BE-86, BE-87, BE-88, BE-89, BE-90, BE-91, BE-92, BE-93, BE-94, BE-95. Các mục này **cần QA kiểm lại trên bản deploy mới** trước khi đóng chính thức; trạng thái "Còn" ở bảng trên vẫn phản ánh bản `d6c591c`.
- **Không sửa — BE-96:** theo quyết định của chủ dự án 21/11/2026, giữ nguyên `THONG_TIN_DANG_NHAP.md`, không rewrite lịch sử Git, không xoay mật khẩu. Repo được xem là an toàn; không thực hiện thêm thao tác nào cho mục này.
- **Không sửa trong đợt này (ngoài phạm vi BE-66 → BE-96, chuyển đợt sau):** BE-06, BE-07, BE-10, BE-11, BE-14, BE-17, BE-18, BE-23, BE-31, BE-32, BE-35, BE-55, BE-60, BE-71. BE-30 vẫn chờ người có quyền Cloudflare xác nhận đã thu hồi token cũ.
- **Migration:** phần mở rộng của V15 (mã đơn, `completed_at`, `target_id`, `seq_key`) được tách sang `V16__ticket_codes_and_logs.sql`, viết idempotent; `LATEST_TENANT_SCHEMA_VERSION = "16"`. Vì không xác nhận được V15 đã apply ở môi trường nào, V16 được thiết kế chạy an toàn trong mọi trường hợp.
- **Sửa lỗi V16 (21/11, bản `2026.11.21.2`):** bản `2026.11.21.1` migrate lỗi `foreign key constraint "ticket_approval_logs_ticket_id_fkey" cannot be implemented` do `ticket_id`/`step_id` khai báo `UUID` trong khi `tickets.id`/`ticket_steps.id` là `BIGSERIAL` và Java truyền `long`/`Long`. Đã đổi hai cột thành `BIGINT`. Kiểm tra trên DB tenant `ptit`: V15 apply thành công, không có dòng V16 failed, bảng chưa tồn tại (V16 rollback hoàn toàn); chạy thử V16 trong transaction rồi rollback → sạch. Deploy bản `2026.11.21.2` để Flyway apply V16. **Kết quả:** log `Successfully applied 1 migration … now at version v16`, `Applied tenant schema migrations for 1/1 active tenants`; DB tenant có V16 `success=t` và hai bảng `ticket_approval_logs`, `code_sequences` — đạt.
- **Kiểm thử:** `mvn -q -DskipTests package` và `mvn test -q` đạt — 14 báo cáo surefire, 27 tests, 0 failures/errors.

## Ghi chú xử lý 25/11/2026 — backend local, chưa deploy

- **Phạm vi:** tiếp nối §2.1.6, sửa 24/25 lỗi còn mở của đợt kiểm hôm nay trong working tree của `master` (`912ad4c` + các thay đổi local). Chưa commit, chưa dựng ảnh, chưa deploy; mọi kết quả bên dưới là kiểm thử mã nguồn, **không** phải kiểm trên `sflow.io.vn`.
- **Kiểm thử:** `mvn -q test` toàn reactor đạt (5 service Java + `libs/common`), sau khi sửa ca tìm kiếm BE-108 bị trống khi chạy cả suite. Các module cũng đã chạy riêng: `libs/common`, `form-service`, `workflow-service`, `ticket-service`, `org-service` — đều 0 failure/error.
- **Đã sửa trong mã, chờ QA deploy rồi kiểm lại:**
  1. *Nền tảng:* BE-06 (`GET /api/admin/tenants/{id}/backups` 200, tạo sao lưu không còn 503; cần V19), BE-10 (nhật ký có `targetType`/`targetId`), BE-17 (`userCount` không đếm người ẩn danh), BE-78 (xoá chức danh/vai trò/đơn vị chỉ còn người bị khoá không còn 409), BE-81 (lập hoá đơn không ghi dư dòng khi lỗi, mở liên kết thanh toán công khai — cần ký thật), BE-84 (tệp mẫu nhập nhân viên luôn có trang *Nhân viên* đầu tiên), BE-92 (xuất dữ liệu cá nhân có giá trị null), BE-101 (chi tiết gói đúng `features`, `isActive`; mở trang *Sửa gói* không tắt nhầm mô-đun), BE-102 (doanh nghiệp chấm dứt lập kỳ mới bị `409 MSG-34`), BE-103 (đường dẫn không tìm thấy trả `404 MSG-32`), BE-110 (sửa đơn vị giữ mã/tên, không tạo thêm đơn vị gốc), BE-111 (khởi tạo doanh nghiệp mới thoát `RUNNING` hoặc chuyển `PROVISION_FAILED` kèm lý do trong thời gian giới hạn).
  2. *Doanh nghiệp:* BE-73 (mẫu đơn + quy trình dựng và chỉnh sau xuất bản được; nhiều mẫu dùng chung một quy trình), BE-74 (bước sau không giao người khi mới gửi), BE-75 (huỷ uỷ quyền trả bước về người uỷ quyền), BE-76 (thông báo lúc gửi nêu mã đơn và `PENDING`), BE-87 (ảnh đại diện 1,5 MB), BE-88 (tệp 1,5 MB tại trường giới hạn 1 MB trả `400 MSG-84`; PDF đúng cỡ gửi được), BE-90 (dòng thời gian ghi `APPROVE` thay vì `REQUEST_REVISION`), BE-104 (lưu trữ mẫu đơn không kèm lý do vẫn 200), BE-105 (báo cáo có `categoryId`), BE-107 (`allowedActions` có thu hồi/gửi lại/claim/release đúng điều kiện), BE-108 (ô tìm ở mọi danh sách đơn, ô tìm mã đơn và tra cứu đơn của trợ lý), BE-109 (sửa rồi xuất bản lại mẫu đơn vẫn hiện trong danh mục tạo đơn, gồm chi tiết danh mục). Xem thêm RBE-21, RBE-16 ở `docs/rag-backend-issues.md`.
- **BE-96:** theo yêu cầu mới của chủ dự án hôm nay, **giữ nguyên** `THONG_TIN_DANG_NHAP.md`; đã hoàn nguyên thao tác xoá tệp và dòng ignore trong `.gitignore`. Không xoay mật khẩu, không rewrite lịch sử.
- **Chưa xử lý:** BE-106 (thông tin, cần quan sát thêm), BE-30 và các mục cũ nêu ở §2.1.7. BE-81 mới chỉ có cấu hình; khoá VNPay thật chưa được đặt trên K8s.
- **Cảnh báo deploy:** áp `V19__backup_creator_and_schema_version.sql` của `org-service` trước khi kiểm BE-06 (Flyway ghi riêng theo service); khởi động lại `org-service` để xử lý luồng khởi tạo đang treo của `qa-test-2103` rồi dọn theo §5; dựng ảnh từ mã local và đợi QA xác nhận trước khi đóng lỗi.

## Ghi chú xử lý 27/11/2026 — đã deploy, chờ QA kiểm lại

- **Commit** (repo backend, nhánh `master`, local, **chưa push**): `6fe8f92` sửa BE-06/17/18/78/103/111/116/108/112/113/114/115/117; `af436fa` thêm runner Flyway riêng cho org-service; `24c7812` chạy migration bằng credential owner của `tenant_backups`. Đường dẫn API và `operationId` không đổi; `.github/` không bị đụng.
- **Deploy:** auth/form/workflow/ticket `2026.11.27.befix2`, org `2026.11.27.befix4`; rag-service `2026.11.26.befix1` và frontend `2026.11.25.prod1` giữ nguyên. Rollout xong, năm pod BE Ready, 0 restart. `befix3` fail vì `sflow_org_app` không có quyền `ALTER` bảng `tenant_backups` (đã thay bằng `befix4`).
- **Kiểm thử / DB:** `mvn -q test` toàn reactor 115 tests, 0 failure, 0 error, 5 skipped; org+common 57 tests, 0/0/5, HQL 152/0. `V17` tenant applied 2/2; master `flyway_schema_history_org` `19:true`; `tenant_backups` có `created_by_admin_id`, `schema_version`.
- **Lưu ý cho QA:** đây là trạng thái *đã sửa + đã deploy*, không phải kết quả kiểm trên `sflow.io.vn`. Chưa đóng mã nào trong đợt này; đi theo §2.1.9 và chạy lại các ca đã liệt kê. Riêng BE-108 phải thử trên PostgreSQL (test chỉ chạy H2), BE-117 phải chạy lại đo tải ghi, BE-106 cần logs/events pod. BE-30, BE-60, BE-96 giữ nguyên.
- **Phía trợ lý:** BE-108 hết chặn ở phía backend nhưng RBE-21 cần hỏi lại bằng mã đơn thật; RBE-26 vẫn đợi dựng lại ảnh `rag-service` — xem `docs/rag-backend-issues.md`.

---

**Lịch sử phiên bản:** v1.0 (04/11/2026) — 16 lỗi của đợt kiểm bản deploy · v1.1 (05/11/2026) — kiểm tích hợp frontend ở máy với backend thật: kiểm lại 16 lỗi cũ, thêm BE-17 → BE-29, bảng tổng hợp theo mức độ và phân hệ, phần frontend đã xử lý đợt 2, dữ liệu QA đợt 2; bổ sung 7 việc tồn đọng BE-30 → BE-36 và thiết kế đầy đủ cho BE-27. · v1.2 (06/11/2026) — kiểm khu doanh nghiệp `bcphong` với backend `f9dee1e`: BE-01 đã hết, BE-08 tách theo màn, thêm BE-37 → BE-48, bảng lỗi theo nhóm màn doanh nghiệp, phần frontend đã xử lý đợt 3. · v1.3 (15/11/2026) — kiểm lại cả 48 lỗi với backend `d2936dc` trên doanh nghiệp `ptit` và một doanh nghiệp QA: 28 lỗi đã hết, BE-48 chuyển sang RBE-20, thêm BE-49 → BE-58, bảng trạng thái sau kiểm lại, dữ liệu QA đợt 4, cách kiểm lại viết lại theo lỗi còn mở; cùng ngày — thêm BE-59, BE-60 khi đối chiếu tài liệu với mã backend. · v1.4 (16/11/2026) — thu gọn phạm vi đặc tả (bỏ đề nghị huỷ đơn, xin chuyển việc, báo cáo thời gian xử lý, báo cáo tăng trưởng, kiểm chứng cô lập): BE-24, BE-53 bỏ; thêm BE-61 → BE-64 liệt kê phần backend cần gỡ. · v1.5 (18/11/2026) — kiểm E2E trực tiếp trên `ptit`: BE-50 đã kiểm trên bản deploy đạt, phát hiện/sửa BE-65, thêm kết quả tạo và duyệt đơn; cập nhật trạng thái tài khoản QA và gói doanh nghiệp. · v1.6 (19/11/2026) — kiểm trên bản deploy ảnh `2026.11.19.1`: đóng BE-08, BE-49, BE-51, BE-52, BE-54 → BE-64 (trừ BE-30 chờ Cloudflare); ghi bằng chứng từng mục, bổ sung sửa 404 cho đường đã gỡ, `tenantPools` trong health và `holderCount` chỉ đếm người hoạt động; cập nhật dữ liệu QA đợt 5. · v1.7 (19/11/2026) — phía frontend kiểm lại với backend `7d6b13f`, `79e032c` và ảnh `2026.11.19.1`: đồng ý đóng 17 mục, mở lại BE-06, BE-08, BE-60; còn một phần BE-10, BE-17, BE-18; thêm BE-66 → BE-72 (mã đơn, hàng đợi chung, bốn điểm cuối lệch kiểu, đơn đã duyệt thiếu ngày hoàn tất, kỳ hợp đồng lặp dòng, đăng nhập nền tảng lúc lỗi, phiên bản cấu trúc đích); đối chiếu bảng Tenant DB cho BE-31; chuẩn hoá cách viết các mục bổ sung 17 → 19/11; §6 viết lại theo lỗi còn mở. · v1.8 (19/11/2026) — kiểm khu doanh nghiệp theo vai trò (Trưởng phòng, hai nhân viên nhận quyền qua chức danh): quyền theo chức danh đạt, thêm BE-73 → BE-78 (không dựng được mẫu đơn + quy trình từ giao diện, bước sau giao cho người gửi và tự xong, uỷ quyền làm kẹt đơn và quản trị không ghi đè được, thông báo trỏ sai, tám điểm cuối đọc không kiểm quyền, danh sách liên quan lệch chi tiết); dữ liệu QA đợt 5. · v1.9 (21/11/2026) — ghi quyết định BE-31 (tài liệu CSDL là chuẩn cho năm bất biến); BE-67 lỗi với mọi vai. · v1.10 (21/11/2026) — kiểm lại toàn bộ với `d6c591c` (mọi lời gọi của giao diện, mọi thao tác ghi, luồng đơn bốn vai, 65 màn bốn vai): thêm §2.1.4, cập nhật §2.2, §2.3 và các mục còn mở; thêm BE-79 → BE-96. · v1.11 (23/11/2026) — soát mã bốn commit tới `6d83ae1` và kiểm trên bản deploy: thêm §2.1.5, viết lại §2.2, cập nhật §2.3 (chuyển dòng BE-79 → BE-96 về đúng bảng) và các mục bị chạm; thêm BE-97 → BE-100 (gửi đơn 500, mẫu đơn mới không xuất bản được, bước không người xử lý làm treo đơn, xoá tổ chức gỡ dữ liệu người bị khoá); ghi các lỗi nhỏ được bỏ qua. · v1.12 (25/11/2026) — kiểm lại toàn bộ với bản deploy có hành vi nhánh `master` (đợt chuyển JPA): BE-66, BE-68, BE-69, BE-80, BE-82, BE-91, BE-97 → BE-100 hết; BE-78, BE-84 lỗi lại; thêm BE-101 → BE-111; frontend chặn trang *Sửa gói* khi chi tiết gói sai khuôn, ô tìm mã đơn không báo nhầm "không tìm thấy" khi máy chủ lỗi · v1.13 (25/11/2026) — ghi kết quả sửa trong mã local sau đợt kiểm: 24/25 lỗi còn mở đã sửa (org-service, ticket-service, form/workflow, `libs/common`, cấu hình/thời gian khởi tạo), `mvn -q test` toàn reactor đạt; BE-96 giữ nguyên theo yêu cầu chủ dự án; BE-106 và các mục cũ chưa xử lý; thêm §2.1.7 và mục *Ghi chú xử lý 25/11* với cảnh báo migration V19, Secret VNPay và kiểm lại trên bản deploy · v1.14 (26/11/2026) — kiểm lại với bản deploy chạy năm commit mới của nhánh `master`: BE-10, BE-14, BE-73 → BE-76, BE-81, BE-84, BE-87, BE-88, BE-90, BE-92, BE-101, BE-102, BE-104, BE-105, BE-107 (phần kiểm được), BE-109, BE-110 hết; BE-108, BE-111 còn với nguyên nhân mới; thêm BE-112 → BE-117 (BE-117 tìm ra khi đo tải ghi mức nhỏ) · v1.15 (27/11/2026) — ghi đợt sửa và deploy backend: ba commit local chưa push, ảnh auth/form/workflow/ticket `befix2` và org `befix4` (V19 chạy bằng credential owner sau khi ảnh `befix3` fail), 115 tests + 57 tests đạt, tenant `V17` 2/2, master `org:19:true`; thêm §2.1.9 và *Ghi chú xử lý 27/11*; 13 mã đã deploy nhưng chờ QA kiểm lại, BE-106/BE-60/BE-96 giữ nguyên · v1.16 (28/11/2026) — kiểm lại đợt 10 trên ảnh dựng 27/11: 15 lỗi mới hết (BE-02, 03, 06, 07, 18, 23, 78, 103, 111 → 117), BE-17, BE-108 còn với nguyên nhân chỉ rõ, BE-106 lặp lại ngay sau tải logo; thêm BE-118 → BE-120 (hàng đợi chung, header bảo mật ở cửa vào). · v1.17 (29/11/2026) — kiểm lại commit `8a0c771`: BE-17, BE-108, BE-118, BE-119 hết; thêm §2.1.11. · v1.18 (29/11/2026) — thêm BE-121, BE-122 (hoá đơn *Đang xử lý* khi khách bỏ dở ở cổng thanh toán: thiếu mốc `retryAt`, quá 900 giây vẫn không tạo được giao dịch mới). · v1.19 (29/11/2026) — gộp ghi chú của nhóm backend: §2.1.12 rà mã trước bản vá, ghi chú đã sửa và đã deploy cho BE-17, BE-108, BE-118, BE-119, BE-120 (header bảo mật đặt ở `nginx.conf` của giao diện). · v1.20 (30/11/2026) — kiểm lại khi bản deploy bật lại: BE-107, BE-120 hết; BE-121, BE-122 còn (kiểm trên doanh nghiệp QA `qa-test-1103`); thêm BE-123 (`previousValues` rỗng thay cho `null`), BE-124 (bước hàng đợi chung / giao tay không có hạn); thêm §2.1.13, dữ liệu QA đợt 11. · v1.21 (30/11/2026) — kiểm lại trên bản giao diện và `rag-service` vừa dựng lại: mọi phần đã kiểm buổi sáng đạt trên chính bản deploy; BE-106 lặp lại hai lần; thêm §2.1.14 và dữ liệu QA đợt 11b. · v1.22 (30/11/2026) — thêm BE-125 (thư tài khoản quản trị đầu tiên của doanh nghiệp `bcphong` mất hẳn khi org-service ngừng giữa bước kích hoạt). · v1.23 (30/11/2026) — thêm §2.1.15 tổng hợp việc backend cần sửa sau đợt kiểm 30/11 theo thứ tự nên làm, mô tả đợt 11 ở mục 1. · v1.24 (30/11/2026) — thêm BE-126 (*Quên mật khẩu* không gửi thư) kèm cách cứu doanh nghiệp `bcphong` bằng SQL; đưa BE-126 lên đầu bảng §2.1.15. · v1.25 (30/11/2026) — thêm BE-127 (khởi tạo doanh nghiệp hết giờ ở bước dựng CSDL, chạy lại không qua — nghi máy chạy cụm hết CPU / RAM), đưa lên đầu bảng §2.1.15 · v1.26 (30/11/2026) — thêm BE-128 (*Đánh dấu đã thu* hoá đơn *Đang xử lý* bị chặn 15 phút, trái đặc tả đối soát thủ công) vào bảng §2.1.15. · v1.27 (17/12/2026) — thêm BE-129 (kiểm tệp phục hồi thiếu số liệu so sánh, phiên bản cấu trúc `V17` lệch `17`, loại bản sao `FULL`), gặp thật khi phục hồi `ptit` trên bản deploy. · v1.28 (17/12/2026) — thêm BE-130 (đổi gói không tính theo kỳ đang chạy: nâng gói thành kỳ 12 tháng, hạ gói áp dụng ngay, gói đổi trước khi thu tiền, không chặn chồng lấn) và BE-131 (gia hạn trùng một ngày với kỳ trước), đọc mã sau khi giao diện sửa bản xem trước nâng gói giữa kỳ.
