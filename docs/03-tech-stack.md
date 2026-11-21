# TÀI LIỆU LỰA CHỌN NGĂN XẾP CÔNG NGHỆ

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Lựa chọn ngăn xếp công nghệ (Technology Stack) — TSD-MTA-01 |
| **Phiên bản** | v1.2 |
| **Ngày** | 19/11/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Chọn công nghệ, công cụ, hạ tầng triển khai. Không đặc tả nghiệp vụ.
>
> **Cách đọc tài liệu này.** Mỗi lựa chọn đều dẫn chiếu tới một mã yêu cầu cụ thể ở `01-requirements.md` hoặc `02-specification.md`. Nếu một dòng nào đó không có dẫn chiếu, đó là lỗi của tài liệu, không phải lựa chọn chính đáng.
>
> **Nguyên tắc ghim phiên bản.** Thư viện Java: **không ghim tay**, để Spring Boot BOM quyết định, chỉ ghim thứ nằm ngoài BOM. Thư viện JavaScript: ghim chính xác trong `package-lock.json`. Thư viện Python của `rag-service`: ghim chính xác trong `uv.lock`.

---

## MỤC LỤC

1. [Technical drivers](#1-technical-drivers)
2. [So sánh phương án](#2-so-sánh-phương-án)
3. [Tech stack chốt](#3-tech-stack-chốt)
4. [Công cụ phát triển](#4-công-cụ-phát-triển)
5. [Rủi ro và dự phòng](#5-rủi-ro-và-dự-phòng)
6. [ADR — Architecture Decision Records](#6-adr--architecture-decision-records)

**Phụ lục:** [A — So sánh phương án](#phụ-lục-a--so-sánh-phương-án)

---

# 1. TECHNICAL DRIVERS

Đây là những yêu cầu **thật sự ép buộc lựa chọn công nghệ**. Phần lớn trong **81 FR** chỉ là CRUD và không ảnh hưởng gì tới stack — chúng không có mặt ở đây.

Bốn driver in đậm (`TD-01`, `TD-05`, `TD-06`, `TD-07`) là bộ bốn quyết định toàn bộ bài toán hạ tầng: chúng loại gần hết các nền tảng miễn phí dạng PaaS.

## 1.1. Nhóm kiến trúc đa người thuê

| ID | Driver | Nguồn (FR/NFR) | Ảnh hưởng đến lựa chọn |
|---|---|---|---|
| **TD-01** | **Tạo vùng dữ liệu mới lúc chạy** — khởi tạo tenant phải dựng một **cụm cơ sở dữ liệu riêng** cho tenant rồi dựng cấu trúc, trong thời gian của `NFR-03` | `RB-02`, `FR-02`, `NFR-03`, `NFR-48`, `GĐ-01` | **Loại toàn bộ dịch vụ CSDL quản lý miễn phí** (Aiven, Clever Cloud, PlanetScale…) vì tài khoản ứng dụng không tạo được cơ sở dữ liệu, càng không tạo được cụm. Bắt buộc hệ quản trị cơ sở dữ liệu tự quản trên cụm Kubernetes nhóm kiểm soát, và ứng dụng được cấp quyền tạo cụm |
| TD-02 | Định tuyến nguồn dữ liệu động theo tenant, giữ nhiều bể kết nối sống trong tiến trình | `RB-01`, `NFR-10`, `02-specification.md` §2.2 | **Loại runtime serverless/edge** (Vercel Functions, Cloudflare Workers, AWS Lambda): mỗi yêu cầu một tiến trình mới thì bể kết nối theo tenant không tồn tại được. Bắt buộc tiến trình sống lâu (JVM) |
| TD-03 | Dựng cấu trúc chạy **theo từng tenant**, gọi được từ mã nguồn, một tenant lỗi không chặn tenant còn lại; hai nhánh phiên bản tách rời | `FR-08`, `NFR-34`, `NFR-35`, `NFR-24` | Công cụ migration phải có **API lập trình**, không chỉ chạy tự động lúc khởi động. Flyway và Liquibase đều đạt; loại `hibernate.ddl-auto` |
| TD-04 | Mỗi tiến trình ứng dụng giữ tối đa 2 kết nối tới một tenant, giải phóng bể nhàn rỗi sau 30 phút | `RB-06`, `NFR-05`, `NFR-06`, `02-specification.md` §2.2.3 | Cần bể kết nối cấu hình được từng cái một (HikariCP) + một tác vụ nền thu hồi. Mỗi tenant có cụm riêng, nên trần kết nối tính theo cụm của từng tenant, không cộng dồn giữa các tenant |
| TD-33 | **Cô lập sự cố theo tenant** — 1 tenant hỏng cấu hình, 4 tenant còn lại vẫn phục vụ bình thường | `NFR-24`, `GĐ-06` | Việc dựng bể kết nối phải **hỏng riêng lẻ**: một `DataSource` khai sai thông số chỉ làm hỏng nhánh của tenant đó, không được ném lỗi lúc khởi động ứng dụng. → Bể kết nối **khởi tạo lười**, không dựng sẵn toàn bộ lúc boot |
| TD-35 | Đổi cơ chế xác định tenant từ **đường dẫn** sang **tên miền con** mà không sửa tầng nghiệp vụ | `NFR-50` | Điểm đọc mã tenant phải nằm ở **đúng một chỗ** — chính là `TenantFilter`. Đây là lý do kỹ thuật để **không** rải việc đọc mã tenant vào controller |
| TD-40 | **Sự kiện phát sinh ở phạm vi nền tảng phải tới được tenant, mà không mở đường ghi từ ngoài vào Tenant DB** | `BR-88`, CH-23, `02-specification.md` §5.8 | Khuôn **tenant tự kéo**: phiên làm việc của tenant tra Master DB rồi tự ghi vào vùng dữ liệu của mình, chạy **một lần cho mỗi mã thông báo** *(đệm theo `(tenant, sub, iat)` — máy chủ không giữ phiên)* ngay sau `TenantFilter`. → Đây **không** phải việc của `@Scheduled`, và **không** cần message broker. Liên kết lưu bằng mã chuỗi (`notifications.ref_code`), không phải khoá ngoại |

## 1.2. Nhóm hạ tầng và vận hành

| ID | Driver | Nguồn (FR/NFR) | Ảnh hưởng đến lựa chọn |
|---|---|---|---|
| **TD-05** | **Tệp tải lên phải sống sót qua mỗi lần triển khai lại** | `RB-04`, `GĐ-02`, `FR-57`, `FR-68`, `NFR-40` | **Loại mọi PaaS có ổ đĩa tạm** (Render free, Koyeb free, Heroku). Cần volume/đĩa bền, hoặc chuyển sang kho đối tượng tương thích S3 |
| **TD-06** | **Cổng thanh toán gọi ngược (IPN) vào một địa chỉ HTTPS công khai, luôn sẵn sàng** | `RB-05`, `FR-06`, `BR-10`, `07-api-specification.md` §7.9 | **Loại free tier ngủ sau 15 phút không hoạt động**: cổng gọi IPN lúc máy chủ đang ngủ sẽ hết thời gian chờ và hoá đơn không bao giờ được cập nhật. Khi phát triển cục bộ cần đường hầm công khai |
| **TD-07** | **Máy chủ không được ngủ đông** — CH-12 chốt là **có bộ định thời chạy trong ứng dụng** | CH-12, `GĐ-02`, `FR-61`, `FR-07`, `02-specification.md` §2.2.3 | **`GĐ-02` từ *giả định* trở thành *điều kiện bắt buộc*.** Đây là căn cứ trực tiếp khi chọn nơi triển khai, độc lập với `TD-06`. Tác vụ nền — **tám việc**, liệt kê ở `04` §8.1.<br>**Cảnh báo kỹ thuật:** luồng nền không kế thừa `ThreadLocal` → tác vụ nền phải tự nạp và tự xoá `TenantContext` cho từng tenant |
| TD-37 | **Khả dụng ≥ 99% trong giờ hành chính** (08:00–18:00 ngày làm việc) · **RPO ≤ 24 giờ, RTO ≤ 4 giờ** | `NFR-20`, `NFR-21`, CH-10 | Đây là chỉ tiêu **có thật**, không phải không có. 99% giờ hành chính = gián đoạn tối đa **≈ 2 giờ 12 phút/tháng** — vừa đủ để một máy ảo đơn lẻ đạt được **nếu** có giám sát báo động và quy trình phục hồi đã diễn tập. Ép có: theo dõi thời gian sống + sao lưu hằng ngày + kịch bản phục hồi bấm giờ được |
| TD-38 | **Thời hạn lưu trữ định lượng:** nhật ký phê duyệt vĩnh viễn · nhật ký đăng nhập/hệ thống ≥ 12 tháng · dữ liệu tenant đã chấm dứt giữ ≥ 90 ngày · sao lưu 1 lần/ngày giữ 7 bản | `NFR-38`, `NFR-42`, `NFR-39`, `NFR-41` | Ép **tính dung lượng đĩa trước**, không để tràn: 7 bản sao × N tenant + nhật ký 12 tháng phải vừa đĩa máy ảo miễn phí. Ép có **tác vụ dọn nhật ký quá hạn** (`TD-07`) và bảng lưu bản ghi sao lưu (`tenant_backups`, `06` §3.2.10) |
| TD-22 | Sao lưu và phục hồi **theo từng tenant**, xuất thành tệp tải về | `FR-09`, `NFR-40` | Cần `pg_dump`/`pg_restore` **có mặt trong môi trường chạy của ứng dụng** → ảnh hưởng trực tiếp tới cách viết Dockerfile (ảnh JRE trần không có sẵn) |
| TD-24 | Toàn hệ thống khởi động bằng **một lệnh**, đăng nhập được trong **< 5 phút** trên máy sạch; có sẵn dữ liệu mẫu **3 tenant** | `NFR-37`, `NFR-52`, CH-22 | Một kịch bản áp toàn bộ manifest K3s + dữ liệu mẫu dựng từ **4 quy trình mẫu** ở `01-requirements.md` Phụ lục E |
| TD-23 | Nhật ký ứng dụng ghi kèm mã tenant để truy vết theo khách hàng | `NFR-53` | MDC của Logback, nạp và xoá **trong cùng khối `finally`** với `TenantContext` |

## 1.3. Nhóm bảo mật và phân quyền

| ID | Driver | Nguồn (FR/NFR) | Ảnh hưởng đến lựa chọn |
|---|---|---|---|
| TD-17 | Xác thực không trạng thái, hạn 8 giờ, **mã tenant nằm trong mã thông báo và chỉ tin mã thông báo** | `NFR-18`, `NFR-11`, `BR-16`, `02-specification.md` §2.2.4 | Spring Security ở chế độ stateless + thư viện JWT. Chuỗi bộ lọc: `JwtAuthFilter` → `TenantFilter`. Ngoại lệ đọc mã tenant từ URL: nhóm trước đăng nhập (`07` §1.1) |
| **TD-18** | **RBAC động 37 quyền; gỡ vai trò phải có hiệu lực NGAY, không chờ mã thông báo hết hạn** | `FR-22`, `FR-24`, `FR-25`, `FR-28`, `BR-27`, `NFR-14`, `RB-11`, **CH-13** | **CH-13 chốt: mã thông báo chỉ mang danh tính, tập quyền tra từ cơ sở dữ liệu ở mỗi yêu cầu.** Nhúng quyền vào mã thông báo để lại cửa sổ tối đa 8 giờ người đã bị gỡ quyền vẫn thao tác được → **bị loại**.<br>Hệ quả: mỗi yêu cầu thêm một lượt tra quyền → **bắt buộc có cache trong tiến trình có xoá tường minh** (xem `TD-21`, `ADR-19`) |
| TD-19 | Mã hoá khi lưu: thông số kết nối vùng dữ liệu tenant (**Master DB**) và khoá dịch vụ mô hình ngôn ngữ (**Tenant DB**); khoá giải mã ngoài mã nguồn | `NFR-15`, `BR-04`, CH-15 | AES-GCM có sẵn trong JDK, khoá lấy từ biến môi trường. **Không cần thư viện ngoài.**<br>**Lưu ý sau CH-15:** hai giá trị này nằm ở **hai vùng dữ liệu khác nhau** — `tenants.db_password_encrypted` ở Master DB, `tenant_settings.llm_api_key_encrypted` ở Tenant DB (`06` §3.3.10) — nhưng dùng **chung một khoá giải mã cấp ứng dụng** |
| TD-31 | **Quét lỗ hổng: 0 lỗi mức Cao hoặc Nghiêm trọng tại thời điểm nghiệm thu**; bốn loại phải kiểm thủ công: chèn câu lệnh truy vấn · chèn mã kịch bản · giả mạo yêu cầu liên trang · tải lên tệp nguy hiểm | `NFR-19` | Ép **có công cụ quét thật**, không phải lời khẳng định. Cần một bộ quét động (OWASP ZAP) và một bộ quét phụ thuộc (OWASP Dependency-Check / Dependabot) — xem §4 |
| TD-09 | Ràng buộc trường **do tenant định nghĩa lúc chạy** (bắt buộc, min/max, biểu thức định dạng, đuôi tệp) | `FR-32`, `BR-33`, bảng `validation_rules` | **Không thể dùng annotation Bean Validation** cho các trường động. Phải có bộ kiểm tra dữ liệu-hoá ở **cả hai phía**; máy chủ là bên có thẩm quyền (`NFR-14`). Biểu thức chính quy do tenant nhập → rủi ro ReDoS |
| TD-30 | **Xuất và ẩn danh dữ liệu cá nhân của một nhân viên**, nhưng **giữ nguyên toàn bộ nhật ký phê duyệt** | `FR-79`, `NFR-45`, `NFR-46`, `NFR-38`, `BR-52`, CH-09, SCR-36-M4/M5 | Ẩn danh là **UPDATE tại chỗ**, không phải DELETE. → Nhánh khoá ngoại tới bảng nhật ký **không được** đặt `ON DELETE CASCADE`. Xuất dữ liệu cá nhân cần bộ kết xuất đa bảng có kiểm quyền |
| TD-39 | Thông tin cho người dùng về mục đích xử lý dữ liệu cá nhân **ngay lần đăng nhập đầu tiên**, ghi nhận thời điểm xác nhận đã đọc | `NFR-47`, `NFR-44`, `NFR-43`, Nghị định 13/2023/NĐ-CP | Cần một cột mốc xác nhận trên hồ sơ người dùng (`users.privacy_notice_ack_at`) và một màn chặn ở lần đăng nhập đầu. Khối điều khoản xử lý dữ liệu cá nhân của `NFR-44` nằm ở SCR-14. Không cần thư viện nào |

## 1.4. Nhóm giao diện và trải nghiệm

| ID | Driver | Nguồn (FR/NFR) | Ảnh hưởng đến lựa chọn |
|---|---|---|---|
| TD-08 | Dựng bố cục mẫu đơn bằng kéo–thả; sắp xếp lại thứ tự bước quy trình | `FR-31`, `FR-37`, SCR-41, SCR-46 | Cần thư viện kéo–thả có hỗ trợ bàn phím và danh sách sắp xếp được → dnd-kit |
| TD-10 | Sơ đồ quy trình **tự sinh**, chỉ xem, không phải trình vẽ kéo–thả | `FR-41` (ưu tiên C), `OS-02` | Sơ đồ một cột nối tiếp, tự vẽ bằng HTML + SVG từ danh sách bước — không cần thư viện sơ đồ. **Trình vẽ canvas đã bị loại khỏi phạm vi** — không dựng lại |
| TD-11 | **2 bảng điều khiển và 2 báo cáo** có biểu đồ | `FR-62` (bảng điều khiển) · `FR-63`, `FR-65` (báo cáo) | Thư viện biểu đồ React nhẹ, giấy phép MIT → Recharts. Bốn màn hình này là toàn bộ loại *Dashboard* có biểu đồ ở `02-specification.md` §13.2 |
| TD-12 | Xuất kết quả báo cáo ra tệp bảng tính **phía máy chủ** | `FR-67` | Apache POI. Trên máy chủ RAM nhỏ phải dùng chế độ ghi luồng |
| TD-29 | **Nhập nhân viên hàng loạt từ tệp bảng tính do người dùng tải lên** | `FR-80`, CH-21, SCR-65 | Apache POI dùng **cả chiều đọc**, không chỉ ghi — CH-21 chốt đưa vào phạm vi chính vì thư viện đã có sẵn trong ngăn xếp.<br>**Hệ quả bảo mật:** tệp `.xlsx` là tệp nén do người ngoài cung cấp → phải chặn XXE và zip-bomb, đặt trần số dòng, và **kiểm hạn mức gói trước khi tạo bất kỳ tài khoản nào** |
| TD-13 | Xuất sơ đồ cây tổ chức ra ảnh/PDF | `FR-26` | Chụp DOM phía client — rẻ hơn nhiều so với dựng lại sơ đồ phía máy chủ |
| TD-14 | Song ngữ Việt–Anh cho **nhãn giao diện, thông báo lỗi và thư điện tử**; đổi ngôn ngữ không cần đăng nhập lại, hoàn tất < 2 giây | `FR-78`, `NFR-25`, `NFR-26`, `BR-69`, `RB-12` | Hai hệ i18n độc lập: react-i18next phía client; `MessageSource` + mẫu thư hai ngôn ngữ phía máy chủ. Client gửi `Accept-Language` theo mỗi yêu cầu.<br>**`BR-69` là ràng buộc riêng:** thư theo ngôn ngữ **người nhận** đang chọn, không theo ngôn ngữ người gây ra sự kiện → ngôn ngữ phải là **thuộc tính của người dùng lưu trong CSDL**, không chỉ là trạng thái trình duyệt |
| TD-41 | **Kho thông báo có cấu trúc, quy mô đã biết trước:** 121 mã `MSG-*` · 9 mẫu thư `MAIL-*` · 13 thông báo trong ứng dụng `NOTI-*` | `02-specification.md` §15, §16 · `NFR-25`, `NFR-27` | ≈ **242 chuỗi thông báo** *(121 × 2 ngôn ngữ)* **+ 26 chuỗi `NOTI-*` + 18 mẫu thư** phải dịch, chưa kể nhãn giao diện. Ép **chia không gian tên theo module** để hai người sửa song song không đụng nhau.<br>`NOTI-*` ánh xạ **1–1 với enum `NotificationType`** → tên hằng là khoá dịch, không đặt tên tự do.<br>`NFR-27` đòi mọi thông báo lỗi có đủ **nguyên nhân + việc cần làm** và **không lộ vết lỗi kỹ thuật** → cần một bộ xử lý ngoại lệ tập trung |
| TD-36 | Thêm **kiểu trường thứ 8** cho mẫu đơn không được làm hỏng mẫu đơn đã tạo | `NFR-51` | `form_fields.field_type` lưu **chuỗi**, không phải số thứ tự; frontend kết xuất bằng **bảng tra kiểu → thành phần**, thêm kiểu chỉ là thêm một dòng vào bảng |
| TD-25 | **Bốn** màn hình đơn từ phải dùng được trên điện thoại từ **360 px**, vùng chạm ≥ 44×44 px; màn hình cấu hình chỉ cần chạy từ **1280 px** và phải **hiện khuyến nghị dùng máy tính** thay vì vỡ bố cục | `NFR-30`, `NFR-31`, **CH-20**, `OS-11` | Web đáp ứng là đủ. **Loại React Native, loại PWA, loại thiết kế mobile-first.**<br>**CH-20 nâng từ 3 lên 4 màn hình** — thêm màn soạn đơn, vốn là màn phức tạp nhất vì phải kết xuất đủ 7 kiểu trường động ở bề rộng 360 px |
| TD-26 | Toàn bộ hệ thống nằm sau màn đăng nhập | Suy ra từ `FR-12`, `FR-13`; không FR/NFR nào yêu cầu SEO | **Không có driver nào cho kết xuất phía máy chủ** → loại Next.js/Nuxt. SPA tĩnh là lựa chọn đúng |
| TD-32 | **Hỗ trợ trình duyệt:** Chrome, Edge, Firefox — hai phiên bản gần nhất; **0 phần bổ trợ bên thứ ba** | `NFR-32`, `NFR-33` | Ép kiểm thử đa trình duyệt thật → ảnh hưởng lựa chọn công cụ E2E (§3.6) |

## 1.5. Nhóm nghiệp vụ lõi và khả năng mở rộng

| ID | Driver | Nguồn (FR/NFR) | Ảnh hưởng đến lựa chọn |
|---|---|---|---|
| TD-20 | Khoá bản ghi khi cập nhật con trỏ xoay vòng và khi sinh mã đơn | `BR-45`, `BR-49`, `02-specification.md` §5.3, §5.6 | Bắt buộc CSDL giao dịch có `SELECT … FOR UPDATE` → PostgreSQL đạt. **Loại H2 khỏi kiểm thử tích hợp** vì mô phỏng khoá không trung thực |
| TD-34 | **Thêm luật chọn thứ 5 chỉ được bổ sung một đơn vị xử lý độc lập, không sửa 4 luật hiện có và không chạm 5 cách xác định nhóm ứng viên** | `NFR-49`, `FR-39`, CH-16 | Ép dùng **mẫu Strategy**: mỗi luật chọn một lớp hiện thực chung một giao diện, Spring gom lại thành `Map<AssignmentRuleType, …>`. Đây là NFR duy nhất trong tài liệu **quy định thẳng cấu trúc mã** — xem `ADR-20` |
| TD-21 | 50 người đồng thời, thao tác đọc < 2s · ghi < 1s · danh sách 1.000 đơn có phân trang < 2s | `NFR-01`, `NFR-04`, `NFR-07` | Phân trang phía máy chủ (`page/size/sort`), chỉ mục theo `06` §6.<br>**Hai truy vấn nóng ở mỗi yêu cầu**: (1) `TenantFilter` tra bản ghi tenant ở Master DB; (2) tra tập quyền của người dùng (`TD-18`). **Cả hai bắt buộc phải có cache trong tiến trình**, nếu không đây là nút thắt cổ chai |
| TD-15 | Gửi thư ở 8 mốc nghiệp vụ; **gửi lỗi không được làm hỏng nghiệp vụ chính** | `FR-60`, `BR-70`, `BR-68`, `GĐ-03` | Gửi thư phải **bất đồng bộ** và ghi lại kết quả để gửi lại. `BR-68` bảo đảm mọi sự kiện đều có bản trong ứng dụng, nên thư chết không mất thông tin. Gmail SMTP miễn phí có trần ~500 thư/ngày → cần phương án thay thế |
| TD-42 | **Suy giảm mềm:** dịch vụ thư, thanh toán và mô hình ngôn ngữ **cùng không phản hồi** thì 100% nghiệp vụ lõi (gửi đơn, duyệt đơn, xem đơn) vẫn hoàn tất | `NFR-22`, `BR-70`, `NFR-23` | Ép **đặt thời hạn chờ ngắn** cho mọi lời gọi ra ngoài và **không để lỗi lan ngược** vào giao dịch nghiệp vụ. Ở quy mô ba tích hợp, `@Async` + timeout + hàng đợi gửi lại là đủ — **không cần thư viện circuit breaker** |
| TD-16 | Thông báo trong ứng dụng: danh sách + số lượng chưa đọc | `FR-59`, `BR-68` | **Không có bất kỳ yêu cầu thời gian thực nào trong tài liệu yêu cầu.** → Hỏi vòng (polling) là đủ. **Loại WebSocket/STOMP** khỏi phạm vi |
| TD-27 | RAG theo tenant: mỗi tenant một không gian lưu trữ véc-tơ riêng; đọc được PDF/DOCX/TXT/XLSX | `FR-68`, `FR-71`, `BR-78`, `BR-80` | Kho véc-tơ phải tách được theo tenant → pgvector nằm ngay trong cơ sở dữ liệu của tenant (`ADR-13`). Cần thư viện bóc tách văn bản đa định dạng |
| TD-28 | Tính cô lập phải **chứng minh được bằng kiểm thử tự động**, chạy lại được sau mỗi lần thay đổi | `NFR-10`, `NFR-12`, `NT-01`, `NT-02` | Ảnh hưởng tới chiến lược kiểm thử: cần kiểm thử tích hợp chạy trên **PostgreSQL thật với hai CSDL tenant thật**, không mô phỏng. `NFR-12` đòi **≥ 10 ca kiểm thử cô lập, đạt 100%** |

## 1.6. Ba điều tài liệu yêu cầu *không* đòi — và vì thế bị loại khỏi stack ngay từ đầu

| Không có driver | Hệ quả | Căn cứ |
|---|---|---|
| Thời gian thực | Không WebSocket, không Socket.IO. Thông báo trong ứng dụng lấy bằng thăm dò định kỳ; không thành phần nào đẩy dữ liệu tới trình duyệt | `TD-16`, `FR-59` |
| SEO / kết xuất phía máy chủ | Không Next.js, không SSR, không hydration | `TD-26` |
| Mở rộng ngang | Mỗi service chạy **một bản sao**; không khoá phân tán. K3s và Redis có mặt vì backend tách thành sáu service (`ADR-02`, `ADR-10`, `12`), không phải để mở rộng ngang | Không NFR nào đặt chỉ tiêu mở rộng ngang; `NFR-08` chỉ đòi **≥ 10 tenant** |

**Tổng: 42 technical driver** — dãy `TD-01` → `TD-42`, đánh số theo thứ tự phát hiện chứ không theo thứ tự trình bày, nên bảng trên gom theo chủ đề và số không liên tục.

---

# 2. SO SÁNH PHƯƠNG ÁN

Ba phương án được chấm điểm theo sáu tiêu chí có trọng số: **A** — monolith Java tự quản hạ tầng trên một máy ảo; **B** — TypeScript toàn tuyến chạy serverless; **C** — monolith Java trên nền tảng PaaS miễn phí. Bảng chấm điểm và lý do loại ở **Phụ lục A**.

> **Chọn Phương án A.** Không phải vì Java tốt hơn TypeScript, mà vì **`TD-01`, `TD-05`, `TD-06` và `TD-07` cùng đòi hỏi một máy chủ mà nhóm toàn quyền kiểm soát và không bao giờ ngủ** — và một khi đã cần máy chủ đó, ngăn xếp nhóm đang thạo là lựa chọn rẻ nhất về mặt thời gian. Nói ngắn gọn: *đề tài yêu cầu ứng dụng tự tạo cơ sở dữ liệu lúc chạy, nên không thể sống trên nền tảng nơi cơ sở dữ liệu do người khác quản lý.*

**Phương án A sau đó được điều chỉnh** theo hạ tầng nhóm đã dựng (`12`): backend tách thành sáu service trên một cụm K3s, PostgreSQL thay MySQL, Redis và Redpanda thay bộ đệm trong tiến trình (`ADR-02`, `ADR-09`, `ADR-10`, `ADR-12`). Lập luận chọn A giữ nguyên: hạ tầng vẫn do nhóm toàn quyền, ứng dụng vẫn tự tạo cơ sở dữ liệu lúc chạy.

Phương án C dùng đúng mã nguồn của A, chỉ khác nơi chạy, nên được giữ làm **môi trường xem thử** cho nhánh tính năng — nơi chỉ cần một tenant dựng sẵn, không cần `FR-02`, tệp đính kèm, thanh toán hay bộ định thời (`RR-02`).

---

# 3. TECH STACK CHỐT

## 3.1. Frontend

| Lớp | Công nghệ | Phiên bản | Lý do chọn | Driver liên quan | Phương án thay thế |
|---|---|---|---|---|---|
| Thư viện giao diện | **React** | 18.3.1 | Kỹ năng sẵn có (`RB-10`). Chọn 18 thay vì 19 vì Ant Design 5 ổn định hơn ở 18; nhóm 2 người không có thời gian gỡ lỗi tương thích | `RB-10` | React 19 — chỉ chuyển khi Ant Design đã xác nhận tương thích |
| Công cụ dựng | **Vite** | 6.x | Khởi động lại nóng gần như tức thì; cấu hình proxy `/api` một dòng cho môi trường phát triển. Create React App đã ngừng phát triển | — | Không có ứng viên nghiêm túc khác |
| Ngôn ngữ | **TypeScript** | 5.x | Giao diện phải ăn khớp với hợp đồng API của **43 thực thể** và với siêu dữ liệu mẫu đơn động (`TD-09`). Lỗi kiểu bắt lúc biên dịch rẻ hơn nhiều so với gỡ lỗi lúc chạy. Bật `strict` từng phần để giảm sốc ban đầu | `TD-09`, `02-specification.md` §6 | JavaScript thuần + PropTypes — chấp nhận được nếu **cả hai** thành viên chưa từng viết TS (`ADR-17`) |
| Thư viện thành phần | **Ant Design** | 5.x | Không chọn vì phổ biến, mà vì **bốn thành phần khớp thẳng vào yêu cầu**: `Tree` cho cây tổ chức 5 cấp (`FR-20`), `Transfer` cho gán 37 quyền vào vai trò (`FR-22`), `Table` có sẵn phân trang/lọc/sắp xếp (`FR-48`), `Steps` cho dòng thời gian đơn (`FR-49`). Thêm nữa `ConfigProvider.theme.token.colorPrimary` **chính là** cơ chế đổi màu chủ đạo theo tenant (`FR-27`), và `ConfigProvider.locale` ghép thẳng vào i18n | `FR-20`, `FR-22`, `FR-27`, `FR-48`, `FR-49`, `NFR-25` | MUI — đẹp hơn nhưng phải tự dựng Tree và Transfer, tốn khoảng 1–2 tuần công |
| Trạng thái máy chủ | **TanStack Query** | 5.x | Khoảng 90% trạng thái của ứng dụng là dữ liệu từ máy chủ. Query lo bộ nhớ đệm, làm mới sau khi ghi, và trạng thái phân trang cho `FR-48`. `refetchInterval` là toàn bộ phần hiện thực của thông báo (`TD-16`) | `TD-16`, `FR-48`, `FR-59` | SWR — ít tính năng phân trang hơn |
| Trạng thái phía client | **Zustand** | 5.x | Chỉ còn lại thông tin phiên (người dùng, mã tenant, **tập quyền nhận từ API**, ngôn ngữ) và vài trạng thái giao diện. Zustand làm việc đó trong ~30 dòng | `TD-17`, `TD-18` | Redux Toolkit — **bị loại vì thừa**: không có trạng thái client phức tạp nào biện minh cho lượng mã khuôn mẫu |
| Biểu mẫu và kiểm tra | **Ant Design Form** (kèm `rules` sinh lúc chạy) | theo antd 5.x | Quyết định có chủ đích: **dùng một hệ biểu mẫu duy nhất cho cả ứng dụng**. Mỗi nhóm cột của bảng `validation_rules` ánh xạ thành một phần tử của mảng `rules` của antd — `is_required`, `min_length`/`max_length`, `min_value`/`max_value`, `custom_pattern`, `allowed_extensions`/`max_size_mb`, thông báo lấy `error_message` (`ADR-08`) — nên biểu mẫu động của `FR-32` chỉ là một hàm chuyển đổi, không cần tầng lược đồ thứ hai | `TD-09`, `FR-31`, `FR-32` | React Hook Form + Zod — mạnh hơn, nhưng lược đồ Zod phải **dựng lúc chạy** từ dữ liệu; hai hệ biểu mẫu trong một ứng dụng 2 người là cái giá không đáng (`ADR-08`) |
| Kết xuất trường động | **Bảng tra `field_type` → thành phần** *(tự viết, ~7 dòng)* | — | `NFR-51` đòi thêm kiểu trường thứ 8 không làm hỏng mẫu đơn cũ. Bảng tra khiến việc thêm kiểu là **thêm một dòng**, không phải sửa một chuỗi `if` | `TD-36`, `NFR-51` | Cây `switch` — tương đương về chức năng nhưng dễ bỏ sót nhánh |
| Máy khách HTTP | **Axios** | 1.x | Bộ chặn (interceptor) là lý do chính: gắn `Authorization` và `Accept-Language` vào mọi yêu cầu, và ánh xạ tập trung mã lỗi của `07-api-specification.md` §1.4 sang thông báo `MSG-*` cho người dùng (401 → đăng xuất, 403 → thiếu quyền, 409 → trạng thái đã đổi, 422 → vi phạm quy tắc, 429 → vượt hạn mức hoặc giới hạn tần suất — phân nhánh theo `error.code`) | `TD-17`, `TD-14`, `TD-41`, `NFR-27` | `fetch` bọc thủ công |
| Định tuyến | **React Router** (`react-router`) | 7.x | Cần chặn tuyến theo quyền (`TD-18`); dùng ở **chế độ khai báo** thuần — không data router, không chế độ framework, vì dữ liệu đã do TanStack Query lo. Bản 7 gộp `react-router-dom` vào một gói và vá hai lỗ hổng của bản 6. **Chặn tuyến ở client chỉ để trải nghiệm đỡ khó chịu — thẩm quyền vẫn ở máy chủ** (`NFR-14`) | `TD-18`, `NFR-14` | Data router (`createBrowserRouter`) — chỉ cần khi muốn tải dữ liệu theo tuyến |
| Đa ngôn ngữ | **react-i18next** + **i18next** | 15.x / 24.x | Chia không gian tên theo phân hệ **A…I** cộng một không gian tên `common` cho chuỗi dùng chung, để hai người sửa song song không đụng nhau — cần thiết vì có **≈242 chuỗi** từ 121 mã `MSG-*` còn hiệu lực (`TD-41`). Ba tệp tiếng Việt mà khung trang và màn đăng nhập cần gộp sẵn vào bản dựng; các tệp còn lại tải cùng lúc với trang dùng chúng. Ngôn ngữ lưu **trên hồ sơ người dùng** (không chỉ `localStorage`) vì `BR-69` đòi thư gửi theo ngôn ngữ người nhận | `TD-14`, `TD-41`, `NFR-25`, `NFR-26`, `BR-69` | Không có ứng viên khác đáng kể |
| Kéo–thả | **dnd-kit** | 6.x | Giấy phép MIT, hỗ trợ bàn phím, không phụ thuộc HTML5 drag API nên hoạt động ổn trong danh sách cuộn của trình dựng mẫu đơn | `TD-08`, `FR-31`, `FR-37` | react-beautiful-dnd — đã ngừng bảo trì |
| Chuyển động | **Motion** (`motion`) + CSS | 13.x | Mười hai hiệu ứng có chỗ dùng thật (chuyển màn, số đếm, danh sách tự sắp xếp…). Phần lớn viết bằng CSS và View Transitions của trình duyệt; Motion chỉ nạp ở màn cần thêm / bớt / sắp xếp lại phần tử. Giấy phép MIT. Chi tiết ở `motion-language.md` | — | GSAP — trùng việc, giấy phép riêng; Lenis — cuộn mượt xung đột vùng cuộn lồng nhau của antd. Cả hai đã loại |
| Sơ đồ quy trình, sơ đồ tổ chức | **Tự vẽ bằng HTML + SVG** *(không thư viện)* | — | Sơ đồ quy trình chỉ xem và luôn là **một cột nối tiếp** sinh từ danh sách bước; sơ đồ tổ chức là **cây**. Cả hai xếp chỗ được bằng hàm tự viết ngắn, và bản vẽ tĩnh chụp thẳng ra ảnh, PDF. Trình vẽ canvas đã bị loại ở `OS-02` | `TD-10`, `FR-41`, `FR-26` | `@xyflow/react` (React Flow) + `dagre` — đã thử rồi gỡ: thế mạnh là kéo nút để sửa (đã loại khỏi phạm vi), xuất ảnh phải vẽ thêm bản tĩnh, dagre không có kiểu TypeScript và kéo theo lodash |
| Biểu đồ | **Recharts** | 2.x | Thành phần React thuần, API khai báo, đủ cho **2 báo cáo** dạng cột/tròn/đường (SCR-26, SCR-59) và **2 bảng điều khiển** (SCR-10, SCR-29) — tổng **4 màn hình loại Dashboard có biểu đồ** ở `02-specification.md` §13.2 | `TD-11`, `FR-62`, `FR-63`, `FR-65` | Chart.js qua react-chartjs-2 |
| Xuất ảnh/PDF | **html2canvas** + **jsPDF** | 1.4.1 / 4.x | Chụp thẳng DOM (sơ đồ tổ chức, sơ đồ quy trình, hoá đơn, bản in đơn) nên giữ đúng phông và dấu tiếng Việt; không phải dựng lại phía máy chủ. Hai thư viện nạp lười, chỉ tải khi người dùng bấm xuất | `TD-13`, `FR-26` | `html-to-image` — được bảo trì tích cực hơn; đổi sang nếu html2canvas lỗi với CSS của antd |
| Bố cục mã nguồn | **bulletproof-react** *(kiến trúc tham chiếu, không phải thư viện — không thêm phụ thuộc)* | — | `features/` ánh xạ một–một với module backend nên ma trận bao phủ `05` §7 kiểm được bằng mắt; `routes/` giữ hai cây điều hướng tách biệt (`04` §5.1). Cây thư mục chi tiết ở `11` §7 | — | — |
| Môi trường chạy khi dựng | **Node.js** | 22 LTS | Chỉ dùng để dựng bản tĩnh; không có Node nào chạy trên máy chủ sản phẩm | — | — |

## 3.2. Backend

| Lớp | Công nghệ | Phiên bản | Lý do chọn | Driver liên quan | Phương án thay thế |
|---|---|---|---|---|---|
| Ngôn ngữ | **Java (Temurin)** | 21 LTS | Kỹ năng sẵn có; Java 21 là mức nền nhóm đã dựng `libs/common` và các service (`12` §7.2). Bản phân phối Temurin miễn phí, không ràng buộc giấy phép Oracle (`RB-03`) | `RB-10`, `RB-03` | Java 17 LTS — chỉ khi một thư viện bắt buộc chưa chạy được trên 21 |
| Khung ứng dụng | **Spring Boot** | 4.1.x | Nhóm đã dựng sáu service trên 4.1.1 (`12` §7.2). `AbstractRoutingDataSource` là API của Spring Framework, không đổi giữa 3.x và 4.x. **Lưu ý khi tra cứu:** phần lớn mã mẫu đa tenant trên mạng viết cho 3.x — tên starter và gói có chỗ đổi (`spring-boot-starter-webmvc`), kiểm trước khi chép | `TD-02` | Spring Boot 3.5.x — nếu một thư viện bắt buộc chưa hỗ trợ 4.x |
| Kiến trúc | **Sáu service**: năm service Spring Boot dùng chung thư viện `libs/common`, cộng `rag-service` viết bằng Python (§3.2.1, `ADR-25`); mỗi service chia tầng controller → service → repository | — | Mười một module của `05` giữ nguyên ranh giới, mỗi module nằm trọn trong một service hoặc trong thư viện (`05` §9.1). **Phân hệ J** (`FR-74` → `FR-78`) cắt ngang mọi service → nằm ở `libs/common`. `TenantContext` vẫn dựa trên `ThreadLocal` **trong từng service**: mỗi service tự đọc claim `tenant` từ mã thông báo ở `TenantFilter` của chính nó; gọi nội bộ chuyển tiếp mã thông báo, sự kiện Redpanda mang mã tenant tường minh (`ADR-02`) | `RB-10`, `02` §2.2.2, `05` §9 | Một ứng dụng nguyên khối chia module — phương án ban đầu, đổi theo `12` |
| Bảo mật | **Spring Security** | theo BOM của Boot | Chuỗi bộ lọc stateless; `@PreAuthorize("hasAuthority('MÃ_QUYỀN')")` khớp thẳng vào 38 mã quyền của Phụ lục A. Thứ tự bộ lọc bắt buộc: `JwtAuthFilter` → `TenantFilter` | `TD-17`, `TD-18`, `NFR-14` | Tự viết bộ lọc — mất `@PreAuthorize`, không đáng |
| Thư viện JWT | **jjwt** (`io.jsonwebtoken`) | 0.12.x | API gọn cho ký/kiểm HS256. **Mã thông báo chứa `sub`, `tenant` và thời hạn — KHÔNG chứa danh sách quyền** (CH-13). Hạn 8 giờ, không có mã thông báo làm mới (`NFR-18` không yêu cầu) | `TD-17`, `TD-18`, `NFR-18`, CH-13 | Nimbus JOSE+JWT — đã có sẵn theo `spring-security-oauth2-jose` |
| **Nạp quyền** | **Tra Tenant DB mỗi yêu cầu, qua cache Redis TTL 30–60 giây có xoá tường minh** | Spring Data Redis, theo BOM của Boot | **CH-13 chốt: gỡ vai trò phải có hiệu lực ngay.** Tra thẳng DB mỗi yêu cầu là đúng nguyên văn nhưng cộng thêm 1–2 truy vấn vào mọi yêu cầu, trong khi `NFR-01` đã căng.<br>Cách chọn: đọc từ DB, đệm theo `userId` **trong phạm vi tenant**, và **xoá mục đệm ngay** khi `FR-24` (gán vai trò), `FR-25` (khoá tài khoản) hoặc `FR-22` (sửa quyền của vai trò) chạy. Cửa sổ lệch tối đa bằng TTL, **không phải 8 giờ**. Xem `ADR-19`, `RR-16` | `TD-18`, `TD-21`, `NFR-01`, `NFR-14`, CH-13 | Tra thẳng DB không cache — an toàn tuyệt đối, đổi lại rủi ro `NFR-01`. Giữ làm lối lùi nếu đo thấy cache gây lệch |
| Truy cập dữ liệu | **Spring Data JPA + Hibernate** | theo BOM của Boot | Sinh sẵn CRUD cho 43 thực thể. **Điểm phải làm đúng:** cấu hình **hai** `EntityManagerFactory` — một cho Master DB (**10 bảng**, nguồn dữ liệu cố định), một cho Tenant DB (**31 bảng**, chạy trên `TenantRoutingDataSource`) — vì hai lược đồ hoàn toàn khác nhau | `TD-02`, `06` §3 | Đa tenant sẵn có của Hibernate — idiomatic hơn nhưng ràng vào Hibernate và khó giải thích hơn trước Hội đồng (`ADR-04`) |
| Luật chọn | **Mẫu Strategy** — mỗi luật chọn một lớp, Spring gom thành `Map<AssignmentRuleType, AssignmentStrategy>` | — | `NFR-49` đòi thêm luật thứ 5 mà **0 dòng mã của 4 luật cũ bị sửa** và **0 dòng của 5 cách xác định nhóm ứng viên bị chạm**. Đây là NFR duy nhất quy định thẳng cấu trúc mã | `TD-34`, `NFR-49`, `FR-39` | Cây `switch` trong một lớp — vi phạm `NFR-49`, không chấp nhận được |
| Sinh lược đồ | **`ddl-auto: validate`** | — | Flyway là chủ sở hữu lược đồ. Đặt `update` sẽ khiến cấu trúc của 10 tenant lệch nhau âm thầm và phá tan `FR-08` | `NFR-34`, `NFR-35` | `none` — an toàn tương đương nhưng mất lớp kiểm tra khi khởi động |
| Bể kết nối | **HikariCP** | theo BOM của Boot | Mỗi service một sổ đăng ký `ConcurrentMap` giữ **một bể cho mỗi tenant**, tối đa **2 kết nối**, `minimumIdle=0`, thu hồi bể sau **30 phút** nhàn rỗi, đúng `02` §2.2.3. Năm service Java × 2 = 10 kết nối tới cụm của một tenant, dưới trần `max_connections` của chính cụm đó; tenant khác có cụm và trần riêng (`RR-18`).<br>**Khởi tạo lười, hỏng riêng lẻ:** một tenant khai sai thông số kết nối chỉ làm hỏng nhánh của chính nó (`NFR-24`) | `TD-04`, `TD-33`, `RB-06`, `NFR-05`, `NFR-06`, `NFR-24` | — |
| Quản lý phiên bản CSDL | **Flyway** | 11.x | Có API lập trình — đúng thứ `FR-02` và `FR-08` cần. Hai nhánh migration `master/` và `tenant/` theo `NFR-34`, **không dùng chung tệp nào**. **Chỉ `org-service` chạy Flyway nhánh tenant** (lúc khởi tạo và nâng cấp, `05` §9.1); service khác không chạy migration tenant lúc khởi động.<br>**Bẫy phải nhớ:** từ Flyway 10, hỗ trợ từng hệ quản trị tách thành mô-đun riêng → phải khai thêm `org.flywaydb:flyway-database-postgresql` | `TD-03`, `FR-02`, `FR-08`, `NFR-34`, `NFR-35` | Liquibase — mạnh hơn về rollback nhưng XML/YAML dài dòng hơn |
| Kiểm tra dữ liệu (tĩnh) | **Jakarta Bean Validation** (Hibernate Validator) | theo BOM của Boot | `@Valid` trên DTO của các màn hình cấu hình có cấu trúc cố định | `NFR-14` | — |
| Kiểm tra dữ liệu (động) | **Bộ kiểm tra tự viết**, đọc bảng `validation_rules` | — | Trường do tenant định nghĩa **không thể** dùng annotation (`TD-09`). Duyệt từng bản ghi `validation_rules`, mỗi nhóm cột một phép kiểm: bắt buộc · độ dài · khoảng giá trị · biểu thức định dạng · đuôi và kích thước tệp.<br>**Bắt buộc:** giới hạn độ dài biểu thức chính quy do tenant nhập và chạy có thời hạn, tránh ReDoS treo luồng (`RR-11`) | `TD-09`, `FR-32`, `NFR-19` | Không có lựa chọn khác — đây là phần phải tự viết |
| Mã hoá khi lưu | **`javax.crypto`** AES-256-GCM | JDK 21 | Mã hoá `tenants.db_password_encrypted` (**Master DB**) và `tenant_settings.llm_api_key_encrypted` (**Tenant DB**, `06` §3.3.10, CH-15); khoá đọc từ biến môi trường. **Không cần thư viện ngoài**. `rag-service` giải mã và mã hoá bằng thư viện `cryptography` với **cùng định dạng chuỗi và cùng khoá** (§3.2.1) | `TD-19`, `BR-04`, `NFR-15`, CH-15 | Jasypt — thêm phụ thuộc cho việc JDK đã làm được |
| Băm mật khẩu | **BCryptPasswordEncoder** | theo Spring Security | Đúng `NFR-16`: băm một chiều **có muối riêng cho từng mật khẩu**. Độ mạnh 10 (mặc định) — độ mạnh 12 làm đăng nhập chậm thấy rõ trên máy ảo yếu | `NFR-16`, `BR-15` | Argon2 — an toàn hơn nhưng tốn RAM, xung đột với máy chủ nhỏ |
| Tài liệu API | **springdoc-openapi** (`starter-webmvc-ui`) | dòng hỗ trợ Spring Boot 4 | Với **231 điểm cuối** đặc tả ở `07-api-specification.md` §2, Swagger UI cho Hội đồng **bấm thử trực tiếp** khi bảo vệ — mỗi service xuất phần của mình (`07` §1.13). Phải khai lược đồ bảo mật `bearerAuth` để thử được API sau đăng nhập | `07` §2, giá trị bảo vệ | Chỉ dùng bộ sưu tập Bruno — mất khả năng thử tại chỗ |
| Giới hạn tần suất tầng HTTP | **Bộ lọc tự viết** trong `libs/common`, đếm theo *(địa chỉ IP, nhóm điểm cuối)* trên **Redis** | — | Nhóm xác thực và điểm cuối gọi ngược thanh toán cần chặn gọi dồn dập — `BR-18` chỉ chặn theo tài khoản. Bộ đếm trên Redis nên đúng với mọi bản sao; ngưỡng ở `07` §1.8 | `NFR-19`, `07` §1.8 | Middleware giới hạn tần suất của Traefik — trả 429 không theo envelope, trình duyệt không hiện được `MSG-17` |
| Xử lý ngoại lệ | **`@RestControllerAdvice`** tập trung, ánh xạ sang mã `MSG-*` | Spring | `NFR-27` đòi **100%** thông báo lỗi có đủ *nguyên nhân + việc cần làm* và **0** thông báo lộ vết lỗi kỹ thuật, tên bảng, tên lớp hay câu truy vấn. Một chỗ xử lý là cách duy nhất bảo đảm được con số 100% | `TD-41`, `NFR-27`, `07` §1.4 | Xử lý rải rác trong controller — không kiểm chứng được |
| Bất đồng bộ | **`@Async`** + `ThreadPoolTaskExecutor` có giới hạn trong một service · **hàng đợi thư trong cơ sở dữ liệu** (bảng outbox) | Spring | `@Async` cho việc chạy nền trong cùng service, ví dụ khởi tạo tenant (`NFR-03`). Đánh chỉ mục tài liệu chạy ở `rag-service` bằng bộ chạy nền của chính nó (§3.2.1). **Gửi thư:** service cần gửi ghi một dòng vào bảng hàng đợi thư cùng giao dịch nghiệp vụ, tiến trình nền của service gửi và thử lại — bên gửi không chờ, đúng `BR-70`. Thông báo trong ứng dụng ghi thẳng vào bảng `notifications` ở `ticket-service` (`05` §9.4). Redpanda dựng sẵn trong cụm, chưa có luồng nào dùng.<br>**Cảnh báo:** luồng của executor **không** kế thừa `ThreadLocal` → phải dùng `TaskDecorator` truyền `TenantContext`; dòng hàng đợi phải mang mã tenant, tiến trình gửi tự nạp ngữ cảnh | `TD-07`, `TD-15`, `TD-42`, `BR-70` | Gửi thư đồng bộ trong yêu cầu — máy chủ thư chậm thì nghiệp vụ chính chậm theo |
| Hẹn giờ | **`@Scheduled`** | Spring | CH-12 đã chốt là **có** bộ định thời trong ứng dụng; chín tác vụ nền liệt kê ở `04` §8.1, mỗi tác vụ chạy ở **service sở hữu bảng nó quét** — cảnh báo quá hạn ở `ticket-service`, sao lưu và chuyển kỳ hợp đồng ở `org-service`, quét bù hàng đợi đánh chỉ mục mỗi 2 phút ở `rag-service` (bộ chạy nền Python, §3.2.1). Mỗi service một bản sao nên không cần khoá lịch.<br>**Cảnh báo:** tác vụ nền chạy ngoài yêu cầu HTTP nên `TenantContext` rỗng → phải duyệt danh sách tenant và tự nạp/xoá ngữ cảnh cho từng tenant.<br>**Không dùng cho `BR-88`** — sự kiện xuyên vùng theo khuôn *tenant tự kéo*, chạy trong phiên (`TD-40`, `ADR-22`) | `TD-07`, `TD-38`, `FR-61`, `FR-07`, CH-12 | Quartz — cần khi có nhiều máy chủ; hiện không có driver |
| Gửi thư | **spring-boot-starter-mail** + **Thymeleaf** | theo BOM của Boot | **9 mẫu `MAIL-*` × 2 ngôn ngữ = 18 tệp mẫu.** Ngôn ngữ chọn theo **người nhận** (`BR-69`). Gửi bất đồng bộ; thất bại thì ghi lại và cho gửi lại, không ném lỗi ra nghiệp vụ chính (`BR-70`) | `TD-15`, `TD-41`, `FR-60`, `BR-69`, `BR-70` | — |
| Đọc/ghi tệp bảng tính | **Apache POI** (`poi-ooxml`) | 5.4.x | Giấy phép Apache 2.0. **Dùng cả hai chiều:** ghi báo cáo bằng `SXSSFWorkbook` (ghi theo luồng, không dựng cả bảng tính trong RAM) cho `FR-67`; **đọc** tệp nhập nhân viên hàng loạt cho `FR-80`.<br>**Bảo mật chiều đọc:** tắt tính năng giải thực thể ngoài, đặt trần số dòng và trần tỷ lệ giải nén — tệp `.xlsx` là tệp nén do người ngoài cung cấp (`RR-15`) | `TD-12`, `TD-29`, `FR-67`, `FR-80`, CH-21 | Xuất CSV — nhẹ hơn nhưng `FR-67` ghi rõ *tệp bảng tính*, và không giải được `FR-80` |
| Dò kiểu tệp tải lên | **Apache Tika** (`tika-core`) | 3.x | **Dò kiểu nội dung thật** của tệp đính kèm đơn và tệp nhập liệu, chống đổi đuôi (`NFR-19`). Tài liệu tri thức do `rag-service` đọc bằng thư viện Python (§3.2.1) | `TD-31`, `NFR-19` | Chỉ kiểm đuôi tệp — không đủ cho `NFR-19` |
### 3.2.1. Trợ lý ảo — `rag-service` viết bằng Python

`rag-service` (MOD-11) là service duy nhất **không** viết bằng Java (`ADR-25`). Nó **chỉ sở hữu 7 bảng tri thức** trong Tenant DB, thư mục tệp tri thức và các khoá Redis của mình. Mọi dữ liệu khác lấy qua API:
- **Đơn, mẫu đơn:** API công khai của `07`, gửi kèm mã thông báo của người hỏi — service chủ tự kiểm quyền.
- **Hồ sơ quyền, thông số kết nối Tenant DB, hạn mức gói, bộ đếm lượt dùng:** điểm cuối nội bộ đặc tả ở `rag-service-contract.md`.

Năm service Java và `rag-service` không dùng chung mã, chỉ dùng chung **hợp đồng**: khoá ký mã thông báo, khuôn phản hồi `07` §1.3, định dạng mã hoá, các điểm cuối nội bộ. Đổi đích gọi từ BE giả lập sang service thật chỉ cần đổi biến môi trường.

| Lớp | Công nghệ | Phiên bản | Lý do chọn | Driver liên quan | Phương án thay thế |
|---|---|---|---|---|---|
| Ngôn ngữ | **Python** | 3.13 | Thiết kế của dự án RAG trước của nhóm (EDURAG, viết bằng Python) dùng lại được. Thực nghiệm so sánh mô hình nhúng chạy cùng ngôn ngữ với service (`rag-decisions.md` RAD-12). Không gắn vào lược đồ bảng của service khác vì chỉ gọi API | `RB-10`, `TD-27` | Java 21 trong khung Spring chung — phương án cũ của `ADR-25` |
| Quản lý môi trường, phụ thuộc | **uv** | 0.11.x | Một công cụ tạo môi trường ảo, cài và **khoá phụ thuộc** (`uv.lock`) — dựng lại đúng phiên bản trên máy khác và trong ảnh | `NFR-37` | pip + venv + pip-tools — ba công cụ cho cùng một việc |
| Khung ứng dụng | **FastAPI** + **Uvicorn** + **python-multipart** (đọc thân tải tệp) | chốt trong `uv.lock` | Khai báo bằng kiểu Python sinh luôn tài liệu OpenAPI và **Swagger UI ở `/docs`**, Hội đồng bấm thử được như các service Java (`07` §1.13). Cơ chế *dependency* cấp kết nối theo tenant cho từng yêu cầu và trả lại khi xong — không có biến toàn cục giữ tenant để quên xoá (`RR-01`) | `07` §1.13, `RR-01` | Flask — không sinh tài liệu API, không kiểm kiểu sẵn; Django — kèm ORM và trang quản trị không dùng tới |
| Kiểu dữ liệu, kiểm đầu vào | **Pydantic v2** + **pydantic-settings** | chốt trong `uv.lock` | Mô hình yêu cầu và phản hồi theo `07` §14, mô hình phản hồi của BE theo hợp đồng nội bộ — BE trả thiếu trường là lỗi nêu rõ tên trường. pydantic-settings đọc **mọi địa chỉ và bí mật ở một chỗ** từ biến môi trường | `NFR-27`, `07` §1.3 | `dataclass` + tự kiểm — nhiều mã hơn |
| Truy cập dữ liệu | **psycopg 3** + **psycopg_pool** + **pgvector** (thư viện cho Python) | chốt trong `uv.lock` | **SQL viết tay, không ORM**, vì hai câu truy vấn quan trọng nhất phải nhìn thấy nguyên văn khi trình bày: lọc quyền rồi mới xếp hạng (`ADR-27`), nhận việc bằng `FOR UPDATE SKIP LOCKED` (`ADR-26`). pgvector đăng ký kiểu `vector` cho psycopg. Mỗi tenant một bể, mở lười, thu hồi sau 30 phút nhàn rỗi như các service Java | `TD-28`, `NFR-06`, `RR-18` | SQLAlchemy — che câu SQL đúng ở chỗ phải trình bày |
| Lấy dữ liệu module khác | **httpx**, theo `rag-service-contract.md` | chốt trong `uv.lock` | Một bộ gọi dùng chung: thời gian chờ, chuyển tiếp mã thông báo của người hỏi hoặc gắn mã xác thực nội bộ, đổi lỗi của BE sang mã `MSG-*`. Bốn hàm tra cứu đơn gọi API đơn bằng quyền của chính người hỏi — đúng `BR-75`, `BR-76` | `ADR-25`, `BR-75`, `BR-76` | Đọc thẳng bảng của module khác như `05` §9.2 — gắn chặt vào lược đồ bảng của service khác |
| Mã thông báo | **PyJWT** | chốt trong `uv.lock` | Kiểm HS256 bằng **cùng khoá** với năm service Java, đọc `sub` và `tenant` (`ADR-15`) | `TD-17`, CH-13 | — |
| Mã hoá | **cryptography** (AES-256-GCM) | chốt trong `uv.lock` | Giải mã mật khẩu Tenant DB, mã hoá khoá mô hình ngôn ngữ của tenant — **cùng định dạng chuỗi** với `javax.crypto` của các service Java, khoá chung đọc từ biến môi trường | `NFR-15`, CH-15 | — |
| Bộ đệm dùng chung | **redis-py** | chốt trong `uv.lock` | Trần ngày toàn nền tảng (`BR-91`), giới hạn tốc độ nhúng, đệm véc-tơ câu truy vấn gợi ý tài liệu (`FR-81`), đệm hồ sơ quyền 30 giây, đệm thông số tenant — đúng với mọi bản sao | `BR-91`, `FR-81` | Đệm trong tiến trình — sai khi chạy nhiều bản sao |
| Bóc tách tài liệu *(Giai đoạn 3)* | **pypdf** · **python-docx** · **openpyxl** · **charset-normalizer** | chốt trong `uv.lock` | Đọc 4 định dạng của kho tri thức (PDF/DOCX/TXT/XLSX); pypdf đọc theo trang nên ghi được số trang và nhận ra bản quét (`02` §5.10). **Dò kiểu nội dung thật** bằng chữ ký tệp, chống đổi đuôi (`NFR-19`). Giấy phép BSD và MIT | `TD-27`, `TD-31`, `FR-68`, `NFR-19` | Apache Tika — phương án Java cũ; PyMuPDF — giấy phép AGPL, loại |
| Mô hình ngôn ngữ *(Giai đoạn 3)* | **Google Gemini API** qua SDK chính thức `google-genai` (bản Python), gói miễn phí | chốt trong `uv.lock` | Mặc định **Flash-Lite**, mức suy nghĩ thấp nhất — mô hình duy nhất đủ hạn mức miễn phí cho buổi demo (`rag-decisions.md` RAD-05). **Chọn mô hình bằng cấu hình**, đổi không sửa mã (`ADR-29`). Có gọi hàm cho **4 hàm tra cứu** của `FR-72`; mỗi câu hỏi **một lượt gọi**, không có bước phân loại riêng (`ADR-28`). Khoá riêng của tenant theo `FR-70`, khoá nền tảng làm dự phòng; đếm và chặn theo hạn mức gói (`BR-80`) và trần ngày toàn nền tảng trên Redis (`BR-91`) | `TD-27`, `FR-70`, `FR-71`, `FR-72`, `GĐ-05` | LangChain, LlamaIndex — che phần ghép prompt và lọc quyền (`ADR-25`); Ollama chạy cục bộ — khả thi nếu cụm đủ RAM |
| Mô hình nhúng *(Giai đoạn 3)* | **`gemini-embedding-2`**, cắt **768 chiều** | — | Bản ổn định mới nhất, có trong gói miễn phí, đầu vào 8.192 token. Tách loại tác vụ *tài liệu* và *câu hỏi*. Mỗi đoạn ghi **phiên bản chỉ mục** (mô hình @ số chiều / phiên bản bộ chia đoạn); đổi mô hình là đánh chỉ mục lại (`BR-97`, `ADR-29`) | `TD-27`, `FR-68`, `NFR-59` | bge-m3 tự dựng — chỉ dùng để **đo so sánh** (`rag-decisions.md` RAD-12), không triển khai vì tốn RAM của cụm |
| Chạy nền | **Luồng nền trong tiến trình** + bộ quét bù mỗi 2 phút | — | Hàng đợi bền là chính bảng `knowledge_files` (`ADR-26`); luồng nền chỉ để đánh thức và chạy việc. Mỗi việc tự mở kết nối theo tenant, không dựa vào ngữ cảnh của yêu cầu HTTP | `FR-86`, `ADR-26` | Celery cùng một broker — thêm một thành phần cho việc bảng đã làm được |
| Cấu trúc cơ sở dữ liệu | **Tệp SQL đánh số** + bộ áp tự viết | — | `rag-service` tự tạo và nâng cấp 7 bảng của mình trong từng Tenant DB lúc chạm tenant lần đầu, dưới khoá `pg_advisory_xact_lock`. Không phụ thuộc migration của service khác — khác quy ước *chỉ `org-service` chạy Flyway* của `05` §9.2 | `FR-02`, `FR-08` | Alembic — sinh migration từ ORM, không dùng ORM nên thừa |
| Kiểm mã | **ruff** (lint + định dạng) · **mypy** (kiểu, chế độ nghiêm) · **import-linter** (luật tầng) | chốt trong `uv.lock` | import-linter đóng vai ArchUnit: chỉ gói `vectorstore/` viết được câu truy vấn véc-tơ và dựng được `AuthorizedChunk` (`ADR-27`) | `ADR-27` | pylint + black + isort — ba công cụ, chậm hơn |
| Dữ liệu kiểm thử | **reportlab** · **Pillow** · phông **Noto Sans** — chỉ ở nhóm phụ thuộc phát triển, không vào ảnh chạy | chốt trong `uv.lock` | Sinh tài liệu hư cấu từ nguồn chữ: PDF có lớp chữ nhúng phông tiếng Việt, PDF bản quét chỉ có ảnh, DOCX, XLSX, TXT ba kiểu mã hoá — để kiểm bóc tách và chấm bộ câu hỏi vàng. Sinh lại ra đúng từng byte nên chỉ lưu nguồn chữ trong Git. Noto Sans giấy phép OFL, có đủ dấu tiếng Việt trên mọi máy | `rag-decisions.md` RAD-12, `BR-89` | Lưu sẵn tệp nhị phân trong Git — không xem được khác biệt, dễ lệch khỏi nguồn khi sửa nội dung |

## 3.3. Cơ sở dữ liệu và bộ nhớ đệm

| Lớp | Công nghệ | Phiên bản | Lý do chọn | Driver liên quan | Phương án thay thế |
|---|---|---|---|---|---|
| CSDL chính | **PostgreSQL** | **18** — CloudNativePG, mỗi cụm 1 bản chính + 1 bản sao | Nhóm đã dựng cụm nền tảng chứa Master DB `sflow` (`12` §6.2). **Mỗi tenant một cụm PostgreSQL riêng** — `Cluster` tên `<mã>` trong namespace `tenant-<mã>`, cơ sở dữ liệu `tenant`, tài khoản `tenant_<mã>_app` (`ADR-01`); `org-service` tạo cụm qua API Kubernetes bằng quyền RBAC chỉ cấp cho nó, trần CPU, RAM, dung lượng lấy từ gói.<br>`SELECT … FOR UPDATE` cho xoay vòng và sinh mã đơn (`TD-20`). Có sẵn `pgvector` cho kho véc-tơ (`ADR-13`) — `vector`, `unaccent` phải tạo trong cơ sở dữ liệu `tenant` của mỗi cụm mới | `TD-01`, `TD-20` | MySQL 8.4 — phương án ban đầu, đổi theo `12` (`ADR-09`) |
| Trình điều khiển | **PostgreSQL JDBC** (`org.postgresql:postgresql`) | theo BOM của Boot | Trình điều khiển chính thức | `TD-01` | — |
| Bảng mã | `UTF8`, đối chiếu không phân biệt dấu khi tìm kiếm bằng `unaccent` | — | Tiếng Việt có dấu; tìm tên nhân viên không phân biệt hoa thường và dấu (`07` §1.5) | `NFR-25` | Đối chiếu ICU không xác định — chi tiết khi chuyển DDL của `06` |
| Bộ nhớ đệm | **Redis 7** (Spring Data Redis) | 7.x | **Có hai driver rõ ràng, không phải một:**<br>(1) `TenantFilter` tra bản ghi tenant trong Master DB ở **mỗi yêu cầu**;<br>(2) **tập quyền của người dùng** phải tra ở mỗi yêu cầu sau CH-13 (`TD-18`).<br>Với 50 người dùng đồng thời (`NFR-01`) đây là hai truy vấn nóng nhất hệ thống. Cả hai đệm với TTL ngắn và **xoá tường minh** khi `FR-03` đổi trạng thái tenant hoặc `FR-22`/`FR-24`/`FR-25` đổi quyền. Sáu service cần **cùng một** bộ đệm — xoá ở `org-service` thì mọi service thấy ngay — nên bộ đệm phải nằm ngoài tiến trình | `TD-18`, `TD-21`, `NFR-01`, `NFR-14` | Caffeine trong tiến trình — phương án ban đầu khi còn một ứng dụng; sáu tiến trình thì xoá đệm không lan được (`ADR-12`) |
| Tìm kiếm | **Chỉ mục B-tree + `LIKE 'tiền_tố%'`** | — | `FR-48` lọc theo trường có cấu trúc (trạng thái, lĩnh vực, khoảng thời gian) cộng từ khoá trên tiêu đề/mã đơn. Chỉ mục theo `06` §6 là đủ cho `NFR-04` | `TD-21`, `FR-48` | Chỉ mục `pg_trgm` nếu tìm kiếm giữa chuỗi trở nên cần thiết. **Elasticsearch — bị loại**, không có driver và ngốn RAM |
| Kho véc-tơ *(Giai đoạn 3)* | **pgvector**, `rag-service` truy cập bằng **psycopg 3** + thư viện **`pgvector`** cho Python, SQL viết tay (§3.2.1) | 0.8.x — ảnh của cụm chạy 0.8.7 | Véc-tơ nằm **trong chính cơ sở dữ liệu của tenant**, nên tách theo tenant tự có nhờ `ADR-01` (`BR-78`) và không thêm container nào. Chỉ mục **HNSW** cô-sin, bật **quét lặp** để bộ lọc phạm vi không làm hụt kết quả; tìm từ khoá cho tìm kiếm lai bằng `tsvector` + GIN với cấu hình `sflow_vi` (`simple` + `unaccent`). Đo ở `06` §6.4: tìm theo nghĩa ở ~20.000 đoạn ≤ 82 ms (`NFR-55` ≤ 1 giây). **`vector` không phải phần mở rộng *trusted*** — cụm cài vào `template1` để `CREATE DATABASE` nhận luôn (`06` §4.3) | `TD-27`, `BR-78`, `NFR-55` | Qdrant — phương án ban đầu khi còn MySQL; loại vì thêm container và hai kho không chung giao dịch (`ADR-13`) |

## 3.4. Lưu trữ tệp

| Hạng mục | Quyết định | Lý do | Driver |
|---|---|---|---|
| Nơi lưu | **PersistentVolumeClaim** của K3s (StorageClass `local-path`), gắn vào service sở hữu tệp — `ticket-service` (đính kèm), `rag-service` (tài liệu tri thức), `org-service` (bản sao lưu) | `RB-04` yêu cầu ổ đĩa bền. Volume sống độc lập với vòng đời Pod nên triển khai lại không mất tệp | `RB-04`, `GĐ-02`, `TD-05` |
| Cấu trúc thư mục | `/data/uploads/tenant_<mã>/<yyyy>/<MM>/<uuid>_<tên_an_toàn>` | Tách theo tenant giữ câu chuyện cô lập nhất quán tới tận tầng tệp, và biến *dung lượng đã dùng* của `FR-07` thành phép cộng kích thước một thư mục | `NFR-10`, `FR-07` |
| Cách tải xuống | **Qua điểm cuối API**, không phục vụ tĩnh | Phải kiểm tra quyền ở máy chủ (`NFR-14`) và chặn đi ngang thư mục. `FR-57` đòi người tenant B không mở được tệp của tenant A — phục vụ tĩnh trực tiếp là một lỗ hổng cô lập | `NFR-10`, `NFR-14`, `FR-57` |
| Kiểm tra khi tải lên | Danh sách đuôi cho phép (từ `validation_rules`) + **dò kiểu nội dung thật** (Apache Tika ở service Java, chữ ký tệp ở `rag-service`) + trần kích thước | Chỉ kiểm tra đuôi tệp là không đủ — `NFR-19` liệt kê *tải lên tệp nguy hiểm* là một trong bốn loại lỗ hổng phải kiểm | `NFR-19`, `FR-32` |
| Sao lưu | `pg_dump` theo từng cơ sở dữ liệu tenant + đóng gói thư mục tệp, **1 lần/ngày, giữ 7 bản**, do `org-service` chạy | `FR-09`, `NFR-40`, `NFR-41`. Ứng dụng tự đẩy bản sao ra kho ngoài miễn phí (Backblaze B2 10 GB / Google Drive 15 GB) bằng **rclone**, rồi ghi mốc `tenant_backups.offsite_uploaded_at` (`06` §10.4).<br>**Hệ quả tới Dockerfile:** ảnh của `org-service` phải có `pg_dump` (gói `postgresql-client`) và `rclone` — ảnh JRE trần không có sẵn (`TD-22`); cấu hình kho ngoài của rclone đọc từ Secret, không nằm trong kho mã (`NFR-15`) | `FR-09`, `NFR-40`, `NFR-41`, `TD-22` |
| Dọn theo thời hạn | Tác vụ `@Scheduled`: nhật ký đăng nhập/hệ thống dọn sau **12 tháng** và **để lại bản ghi tổng hợp**; dữ liệu tenant đã chấm dứt **chỉ được xoá sau 90 ngày** | `NFR-42` (CH-11), `NFR-39`. Nhật ký phê duyệt **không bao giờ dọn** (`NFR-38`, `BR-52`) — ba loại nhật ký có ba vòng đời khác nhau, đừng gộp | `TD-38`, `NFR-38`, `NFR-39`, `NFR-42` |
| Thay thế | **Cloudflare R2** (10 GB miễn phí, tương thích S3, không tính phí băng thông ra) | Là lối thoát nếu buộc phải chuyển sang nền tảng ổ đĩa tạm: đổi tầng lưu trữ thay vì đổi nền tảng | `RR-07` §5 |

## 3.5. Thời gian thực, thông báo, tích hợp ngoài

| Hạng mục | Quyết định | Lý do | Driver |
|---|---|---|---|
| **Thời gian thực** | **Không triển khai** | Không FR/NFR nào đặt yêu cầu thời gian thực. `FR-59` chỉ cần danh sách thông báo và số chưa đọc | `TD-16`, `FR-59` |
| Thông báo trong ứng dụng | TanStack Query gọi lại điểm cuối đếm chưa đọc mỗi **60 giây** | 50 người × 1 lần/phút ≈ 1 yêu cầu/giây — không đáng kể so với `NFR-01` | `TD-16`, `NFR-01` |
| **Sự kiện từ phạm vi nền tảng** | **Tenant tự kéo, chạy một lần cho mỗi mã thông báo** ngay sau khi `TenantFilter` xác lập ngữ cảnh | `BR-88` và CH-23: không mở đường ghi từ phạm vi nền tảng vào Tenant DB. Phiên của tenant tra Master DB xem có hoá đơn nào chưa được báo rồi tự ghi `notifications` vào vùng dữ liệu của mình; liên kết lưu bằng `ref_code` **dạng chuỗi**, không phải khoá ngoại. Cùng khuôn với `BR-85`. Thuật toán ở `02` §5.8 | `TD-40`, `BR-88`, `BR-85`, CH-23 |
| Đường nâng cấp (nếu Hội đồng hỏi) | `SseEmitter` (Server-Sent Events) | Một chiều, đủ cho thông báo đẩy, không cần thư viện. **WebSocket/STOMP bị loại** — hai chiều là thừa | `TD-16` |
| Gửi thư | Gmail SMTP `smtp.gmail.com:587` STARTTLS + **App Password** | Miễn phí, không cần tên miền (`RB-03`). **Giới hạn ~500 thư/ngày** cho tài khoản Gmail cá nhân | `TD-15`, `GĐ-03`, `RB-03` |
| Dự phòng gửi thư | **Brevo** (300 thư/ngày miễn phí, chỉ đổi cấu hình SMTP) | Đổi máy chủ SMTP là xong, không sửa mã — với điều kiện phần gửi thư nằm sau một giao diện | `GĐ-03`, `RR-05` §5 |
| Thanh toán | **VNPay sandbox** | `01-requirements.md` §9.1 đòi môi trường thử nghiệm miễn phí. Ký chữ ký bảo mật bằng HMAC-SHA512 trên chuỗi tham số đã sắp xếp; khoá bí mật đặt trong biến môi trường (`NFR-15`) | `FR-06`, `TD-06`, `RB-05` |
| Điểm bắt buộc của IPN | **Xử lý đúng một lần cho mỗi mã giao dịch** — chỉ mục duy nhất trên mã giao dịch + kiểm tra trong cùng giao dịch CSDL | `BR-10` đòi việc xử lý phải **chịu được gọi lặp**; `07` §7.9 ghi rõ. Cổng thanh toán có thể gọi IPN nhiều lần | `BR-10`, `FR-06`, `07` §7.9 |
| Dự phòng thanh toán | Ghi nhận thanh toán thủ công + mã QR chuyển khoản **VietQR** (API miễn phí) | Nếu không xin được tài khoản sandbox (`GĐ-04`), luồng hoá đơn vẫn trình diễn được trọn vẹn; máy trạng thái hoá đơn (`02` §4.5) giữ nguyên | `GĐ-04`, `RR-06` §5 |
| **Suy giảm mềm** | Thời hạn chờ ngắn cho mọi lời gọi ra ngoài; lỗi **không lan ngược** vào giao dịch nghiệp vụ | `NFR-22` đòi **100%** nghiệp vụ lõi vẫn hoàn tất khi **cả ba** dịch vụ ngoài cùng không phản hồi. Ở quy mô ba tích hợp, `@Async` + timeout + hàng đợi gửi lại là đủ — **không cần thư viện circuit breaker** | `TD-42`, `NFR-22`, `BR-70` |

## 3.6. Kiểm thử

Nguyên tắc phân bổ công sức cho nhóm 2 người: **kiểm thử dày ở 11 thuật toán lõi (`02` §5) và ở tính cô lập, mỏng ở CRUD.** CRUD sai thì nhìn thấy ngay; thuật toán phân công sai thì âm thầm và rất khó phát hiện khi bảo vệ.

| Mức | Công nghệ | Phiên bản | Phạm vi và lý do | Driver |
|---|---|---|---|---|
| Đơn vị | **JUnit 5 + Mockito + AssertJ** (`spring-boot-starter-test`) | theo BOM | Nhắm thẳng vào **11 thuật toán** của `02` §5: sinh danh sách bước (§5.1) · giải nhóm ứng viên (§5.2) · luật chọn người xử lý (§5.3) · uỷ quyền (§5.4) · tính lại sau hiệu chỉnh (§5.5) · sinh mã đơn (§5.6) · kiểm hạn mức (§5.7) · **sinh thông báo cho sự kiện phạm vi nền tảng (§5.8)** · hậu kiểm trích dẫn (§5.9) · chia đoạn theo cấu trúc (§5.10) · chuyển trạng thái đánh chỉ mục và lịch thử lại (§5.11). Phần lọc phạm vi của §5.9 cần CSDL thật nên kiểm ở mức tích hợp | `02` §5 |
| Tích hợp / API | **Spring Boot Test + MockMvc + Testcontainers (PostgreSQL)** | Testcontainers, dòng hỗ trợ Spring Boot 4 | **Không dùng H2.** Toàn bộ kiến trúc xoay quanh CSDL thật: tạo vùng dữ liệu lúc chạy (`TD-01`), `SELECT … FOR UPDATE` (`TD-20`), phương ngữ PostgreSQL. H2 mô phỏng cả ba đều không trung thực. Ảnh kiểm thử dùng **cùng ảnh có pgvector** với cụm thật | `TD-01`, `TD-20`, `TD-28` |
| Đơn vị, tích hợp của `rag-service` | **pytest** + **testcontainers** (bản Python) + **httpx** | chốt trong `uv.lock` | Cùng nguyên tắc **không H2**: Tenant DB dùng một lần trên ảnh có pgvector. Mô hình ngôn ngữ thay bằng **nhà cung cấp giả tất định** để kết quả lặp lại được (`rag-decisions.md` RAD-12). Bộ cô lập chạy 1.000 truy vấn chéo tenant (`NFR-57`), bộ phạm vi đọc (`NFR-58`), bộ chỉ dẫn độc (`NFR-63`) | `NFR-57`, `NFR-58`, `NFR-63` |
| Hợp đồng nội bộ | **Bộ kiểm hợp đồng** của `rag-service` + **BE giả lập** | — | Gọi từng điểm cuối BE mà `rag-service` dùng và so phản hồi với mô hình Pydantic. Khi phát triển chạy với BE giả lập (dựng từ chính các mô hình đó); khi nối chạy với BE thật — chỗ lệch hiện đúng tên điểm cuối, tên trường (`RR-20`) | `RR-20`, `ADR-25` |
| **Kiểm thử quan trọng nhất** | Bộ kiểm thử cô lập, **≥ 10 ca, đạt 100%** | — | `NFR-12` quy định thẳng: **≥ 1 ca cho mỗi nhóm thực thể nghiệp vụ** (tổ chức, nhân sự, vai trò, mẫu đơn, quy trình, đơn, tệp, tài liệu, báo cáo, nhật ký) — tối thiểu 10 ca, tỷ lệ đạt **100%**.<br>Ba ca bắt buộc thêm: (1) đăng nhập tenant A rồi tenant B trên **cùng một luồng**, khẳng định không rò dữ liệu; (2) khẳng định `TenantContext` rỗng ở đầu mỗi yêu cầu; (3) gọi API tenant B bằng mã thông báo của tenant A → **không tìm thấy (404)**, không phân biệt với *không tồn tại* để không lộ định danh của tenant khác (`07` §1.4). Đây là bằng chứng trực tiếp cho `NFR-10` và `NFR-11` | `NFR-10`, `NFR-11`, `NFR-12` |
| Đồng thời | JUnit + `ExecutorService` | — | Gửi N đơn song song vào một bước dùng luật chia đều → khẳng định phân bổ đều và không trùng người. Chứng minh khoá bản ghi của `BR-45` thật sự hoạt động. Ca thứ hai: hai đơn cùng mẫu cùng tháng gửi đồng thời → mã đơn không trùng (`BR-49`) | `BR-45`, `BR-49`, `02` §5.3, §5.6 |
| Cô lập sự cố | JUnit + cấu hình tenant hỏng có chủ đích | — | `NFR-24` đòi: 5 tenant, làm hỏng 1 → **4 tenant còn lại phục vụ bình thường**. Ca kiểm thử khai sai thông số kết nối của một tenant và khẳng định bốn tenant kia không bị ảnh hưởng | `TD-33`, `NFR-24` |
| Suy giảm mềm | JUnit + giả lập ba dịch vụ ngoài cùng chết | — | `NFR-22` đòi **100%** nghiệp vụ lõi hoàn tất khi thư + thanh toán + LLM cùng không phản hồi. Chạy lại kịch bản gửi–duyệt–hoàn tất một đơn | `TD-42`, `NFR-22` |
| E2E | **Playwright** | 1.5x | Chọn thay Cypress vì: một lệnh cài, **chạy đa trình duyệt** (`NFR-32` yêu cầu Chrome/Edge/Firefox, hai phiên bản gần nhất), **mô phỏng được bề rộng 360 px** cho `NFR-30`, và **ghi được video + trace** — dùng làm tư liệu trình diễn khi bảo vệ. Phạm vi cố ý hẹp: 6–8 hành trình lõi | `TD-25`, `TD-32`, `NFR-30`, `NFR-32` |
| Tải | **k6** | v1.x | Để **có số liệu thật** chứng minh `NFR-01` (50 người đồng thời, đọc <2s), `NFR-07` (ghi <1s) và `NFR-04`, thay vì tuyên bố suông trước Hội đồng. Môi trường chuẩn đo đã được `01-requirements.md` §7.0 chốt: **2 vCPU / 4 GB · 5 tenant · 50 người dùng · 2.000 đơn mỗi tenant** | `TD-21`, `NFR-01`, `NFR-04`, `NFR-07` |
| Bảo mật | **OWASP ZAP** (quét động) + **OWASP Dependency-Check** hoặc **Dependabot** (quét phụ thuộc) | ZAP 2.1x | `NFR-19` đòi **0 lỗ hổng mức Cao/Nghiêm trọng** tại thời điểm nghiệm thu, cộng kiểm thủ công bốn loại: chèn câu lệnh truy vấn · chèn mã kịch bản · giả mạo yêu cầu liên trang · tải lên tệp nguy hiểm. Đây là chỉ tiêu có con số — **phải có công cụ quét, không thể khẳng định suông** | `TD-31`, `NFR-19` |

## 3.7. DevOps

| Hạng mục | Quyết định | Phiên bản | Lý do | Driver |
|---|---|---|---|---|
| Quản lý mã nguồn | **GitHub**, kho riêng tư | — | Miễn phí, tích hợp sẵn Actions, Projects, Releases (`RB-03`) | `RB-03` |
| Quy trình nhánh | **Trunk-based**: `main` được bảo vệ + nhánh tính năng ngắn (`feat/*`, `fix/*`), nhập mã qua Pull Request và người còn lại duyệt | — | Với **2 người** (`RB-10`), GitFlow đủ bộ `develop`/`release`/`hotfix` chỉ tạo công việc nghi lễ. PR giữa hai người vừa là rà soát mã vừa là cơ chế chia sẻ hiểu biết | `RB-10` |
| Quy ước commit | **Conventional Commits** | — | Lịch sử commit đưa thẳng vào báo cáo đồ án làm bằng chứng tiến độ | — |
| Gắn thẻ phiên bản | `v0.1` … `v1.0`, mỗi thẻ ứng một giai đoạn của **`01-requirements.md` Phụ lục C.2** | — | Phụ lục C.2 yêu cầu mỗi giai đoạn có bản chạy được và trình diễn được → mỗi giai đoạn phải có một thẻ quay lại được | Phụ lục C.2 |
| Đóng gói | **Docker** đa tầng, **bảy ảnh**: mỗi service Java một ảnh (`maven` + Temurin 21 → `eclipse-temurin:21-jre`) · `rag-service` (`python:3.13-slim`, cài phụ thuộc theo `uv.lock`, chạy bằng người dùng không phải root) · `sflow-frontend` (`node:22` dựng bản SPA → nginx phục vụ tệp tĩnh) | Docker Engine 27+ | **Lưu ý:** ảnh `org-service` phải cài thêm `postgresql-client` vì `FR-09` cần `pg_dump` (`TD-22`), và `rclone` để đẩy bản sao ra kho ngoài (§3.4). Ảnh `sflow-frontend` mang sẵn bản dựng React. Mỗi Pod Java giới hạn 512 MiB RAM, 500 millicore CPU (`12` §7.2); giới hạn RAM của `rag-service` chốt theo số đo khi đóng gói | `TD-22`, `NFR-37` |
| Điều phối | **K3s** (Kubernetes nhẹ) — manifest trong `infra/` của repo backend: namespace, CloudNativePG, Redis, Redpanda, Deployment từng service, `IngressRoute` của Traefik | K3s, Traefik v3 | Nhóm đã dựng và chạy cụm (`12` §3). `NFR-37` — khởi động bằng **một lệnh**, đăng nhập được trong **< 5 phút** — đạt bằng một kịch bản áp toàn bộ manifest theo thứ tự | `TD-24`, `NFR-37` |
| Dữ liệu mẫu | Nạp **3 tenant mẫu** có cơ cấu tổ chức khác số cấp, kèm **4 quy trình mẫu** của Phụ lục E — ứng dụng tự nạp lúc khởi động ở hồ sơ `dev` khi chưa có tenant nào (`05` §2 MOD-03) | — | `NFR-52` đòi 3 tenant sẵn sàng **trong cùng lệnh khởi động của `NFR-37`**. CH-22 chốt dựng bộ dữ liệu gợi ý từ Phụ lục E — vừa demo nhanh vừa là bằng chứng cho `GĐ-08` | `TD-24`, `NFR-52`, CH-22, `GĐ-08` |
| Volume bền | PVC của cụm nền tảng (10 Gi) và của cụm từng tenant (theo dung lượng gói, trần 2 Gi mỗi bản khi chạy thử) · PVC tệp của `ticket-service`, `rag-service`, `org-service` | — | `RB-04`, `GĐ-02` | `RB-04`, `TD-05` |
| CI | **GitHub Actions** | — | Trên mỗi PR: biên dịch + kiểm thử đơn + kiểm thử tích hợp (Testcontainers chạy được trên runner của GitHub) + **quét phụ thuộc** (`NFR-19`). Riêng `rag-service`: ruff + mypy + import-linter + pytest. Miễn phí 2.000 phút/tháng cho kho riêng tư — dư dùng | `RB-03`, `TD-31` |
| CD | Actions → dựng ảnh của service có thay đổi → đẩy lên **GHCR** → trên máy chạy cụm, `kubectl set image` hoặc `kubectl rollout restart` cho Deployment tương ứng | — | Đơn giản, giải thích được trước Hội đồng; mỗi service triển khai độc lập | `RB-03` |
| Cửa vào / TLS | **Cloudflare Tunnel** + **Traefik** (đi kèm K3s) | Traefik v3 | Cloudflare kết thúc HTTPS và chuyển vào cụm qua đường hầm đi ra, không cần IP tĩnh hay mở cổng — đáp ứng `RB-05` (`12` §2.2). Traefik phục vụ `sflow-frontend` ở `/` và chuyển `/api/**` tới sáu service theo tiền tố sinh ở `07` §1.14 → **cùng origin, không cần cấu hình CORS**<br>**Header bảo mật bắt buộc:** chính sách bảo mật nội dung, chặn đoán kiểu nội dung, chính sách trang giới thiệu, bảo mật truyền tải nghiêm ngặt — gắn bằng middleware `headers` của Traefik; đây là phần hiện thực chính của việc chống chèn mã kịch bản trong `NFR-19`, vì mã thông báo nằm ở `localStorage`. Chỉ thêm cấu hình, không thêm thư viện | `RB-05`, `TD-06` |
| Quản lý bí mật | **Secret của Kubernetes** tạo bằng lệnh trên máy chạy cụm, không ghi vào manifest đưa lên Git + GitHub Secrets cho CI | — | `NFR-15` đòi **0 khoá bí mật xuất hiện trong mã nguồn hoặc trong lịch sử phiên bản** — lưu ý *lịch sử*, nên một lần lỡ commit là phải **thu hồi khoá đó** rồi viết lại lịch sử, không chỉ xoá. Áp cho cả token Cloudflare Tunnel, mật khẩu cơ sở dữ liệu, khoá ký mã thông báo | `NFR-15`, `BR-04` |

## 3.8. Hosting — và giới hạn free tier nói thẳng

### 3.8.1. Lựa chọn chính

| Thành phần | Nơi chạy | Chi phí |
|---|---|---|
| Frontend (bản dựng tĩnh) | Pod `sflow-frontend` trong **cùng cụm K3s** | 0đ |
| Backend | Năm Pod Spring Boot trong **cùng cụm K3s** | 0đ |
| PostgreSQL, Redis, Redpanda | Pod trong **cùng cụm K3s** | 0đ |
| Tên miền + TLS | `sflow.io.vn` qua Cloudflare Tunnel, TLS do Cloudflare cấp | 0đ — tên miền do một thành viên nhóm tự có, không tính vào ngân sách hạ tầng của đồ án; mất tên miền thì dùng địa chỉ miễn phí do Cloudflare Tunnel cấp (§3.8.4) |
| Máy chạy cụm | Máy tính cá nhân của nhóm, Ubuntu, 16 GB RAM (`12` §4) | 0đ |

**Vì sao tất cả trên một cụm do nhóm quản:** `TD-01` đòi ứng dụng tự tạo cụm cơ sở dữ liệu cho tenant lúc chạy; điều đó chỉ xảy ra khi cụm Kubernetes do nhóm quản và ứng dụng được cấp quyền. Khi cơ sở dữ liệu đã nằm trong cụm thì đặt ứng dụng cạnh nó loại bỏ luôn độ trễ mạng và bài toán CORS. Đây không phải sự tiện tay — đó là hệ quả trực tiếp của `TD-01`.

**Điều kiện thứ ba chưa thoả trọn.** Cụm đang chạy trên máy cá nhân: máy tắt thì cổng thanh toán không gọi ngược được và bộ định thời dừng. Chạy cụm trên một máy ảo luôn bật ở §3.8.2 — cùng manifest, chỉ đổi nơi chạy — là đường để thoả điều kiện này (`RR-19`).

**Ba điều kiện máy chạy cụm phải thoả, không thương lượng:**

| Điều kiện | Nguồn |
|---|---|
| Ứng dụng được quyền tạo cụm cơ sở dữ liệu lúc chạy (RBAC Kubernetes cho `org-service`) | `RB-02`, `TD-01` |
| Ổ đĩa bền, không mất dữ liệu khi triển khai lại | `RB-04`, `TD-05` |
| **Không ngủ đông** — địa chỉ công khai luôn thức và bộ định thời luôn chạy | `RB-05`, `GĐ-02`, CH-12, `TD-06`, `TD-07` |

### 3.8.2. Ứng viên máy ảo, kèm giới hạn thật

| Nhà cung cấp | Cấu hình | Chi phí | Giới hạn và rủi ro **phải biết trước** |
|---|---|---|---|
| **Oracle Cloud — Always Free** *(khuyến nghị khi chuyển khỏi máy cá nhân)* | ARM Ampere A1, tối đa 4 OCPU / 24 GB RAM, 200 GB đĩa, IP công khai | **0đ, không giới hạn thời gian** | (1) Thường xuyên báo **"Out of host capacity"** ở một số vùng — có thể phải thử nhiều ngày hoặc đổi vùng; (2) cần thẻ để xác minh danh tính; (3) tài khoản miễn phí **có thể bị thu hồi máy ảo nhàn rỗi** — giữ cho máy có tải nhẹ thường xuyên, mà theo dõi thời gian sống ở §3.9 làm sẵn việc này; (4) kiến trúc **ARM64** → mọi ảnh phải có bản `linux/arm64` (K3s, CloudNativePG, Redis, Redpanda, Temurin đều có) |
| **Google Cloud — Always Free `e2-micro`** | 1 vCPU dùng chung, **1 GB RAM**, 30 GB đĩa | 0đ vĩnh viễn | **1 GB RAM không đủ** cho sáu service (~2,5 GB theo `12` §4), và môi trường chuẩn đo của `01-requirements.md` §7.0 là 2 vCPU / 4 GB. Chỉ dùng khi không còn lựa chọn, và **phải ghi rõ khi báo cáo số đo hiệu năng** |
| **Tín dụng GitHub Student Pack / DigitalOcean** *(dự phòng)* | Droplet 1–2 GB RAM, x86 | **0đ trong ~12 tháng** bằng tín dụng sinh viên | Là tín dụng, không phải gói miễn phí vĩnh viễn. Đủ phủ toàn bộ thời gian làm đồ án, nhưng **hết tín dụng là bắt đầu tính tiền** → phải chuyển đi trước khi hết hạn. Cần xác minh trạng thái sinh viên |
| **Máy của nhóm + Cloudflare Tunnel** *(đang dùng — `12`)* | Máy tính cá nhân, 16 GB RAM | 0đ | Không phụ thuộc xét duyệt của ai. Vẫn có HTTPS công khai cho IPN. Đổi lại: máy phải bật thì hệ thống mới chạy, và không chứng minh được `NFR-20` (`RR-19`) |

> **Ngân sách là 0đ, không phải "rẻ".** `RB-03` ghi rõ *"Ngân sách hạ tầng bằng 0"*. Tài liệu này **không đề xuất bất kỳ phương án trả phí nào**. Nếu cả bốn ứng viên trên đều tắc, đó là **vấn đề phải báo cáo với giảng viên hướng dẫn để xin ý kiến**, không phải vấn đề nhóm tự quyết bằng tiền túi.

### 3.8.3. Những nền tảng miễn phí đã cân nhắc và loại

| Nền tảng | Vì sao không dùng được |
|---|---|
| **Render (gói miễn phí)** | Ngủ sau 15 phút không hoạt động → **hỏng IPN** (`RB-05`) **và tắt bộ định thời** (`GĐ-02`, CH-12); ổ đĩa tạm → mất tệp tải lên (`RB-04`); đĩa bền là tính năng trả phí |
| **Koyeb / Fly.io (gói miễn phí)** | Không có volume bền ở mức miễn phí (`RB-04`); Fly.io đã yêu cầu thẻ thanh toán |
| **Vercel / Netlify Functions** | Serverless → không giữ được bể kết nối theo tenant (`TD-02`); không có đĩa bền; không có tiến trình sống lâu cho bộ định thời (`TD-07`) |
| **Aiven / Clever Cloud MySQL miễn phí** | Không cấp quyền `CREATE DATABASE` cho tài khoản ứng dụng (`TD-01`); trần kết nối thấp (`NFR-08`) |

### 3.8.4. Tên miền công khai

| Phương án | Chi phí | Ghi chú |
|---|---|---|
| Tên miền **`.id.vn`** | 0đ năm đầu cho cá nhân Việt Nam | Tên miền thật, phù hợp đăng ký địa chỉ IPN với cổng thanh toán |
| **Namecheap `.me`** qua GitHub Student Pack | 0đ năm đầu | Kèm sẵn trong Student Pack |
| **DuckDNS** | 0đ | Chỉ là tên miền con |
| **Cloudflare Tunnel** | 0đ | Mở địa chỉ công khai **mà không cần mở cổng**; cũng là cách để cổng thanh toán gọi được vào máy cục bộ khi đang phát triển `FR-06` |

**Đang dùng:** `sflow.io.vn` — tên miền do một thành viên nhóm tự có, không tính vào ngân sách hạ tầng của đồ án; mất tên miền thì dùng địa chỉ miễn phí do Cloudflare Tunnel cấp (địa chỉ IPN đăng ký với cổng thanh toán đổi theo).

### 3.8.5. Ngân sách tổng

| Hạng mục | Tháng |
|---|---|
| Máy chạy cụm | 0đ |
| Tên miền | 0đ — `sflow.io.vn` do thành viên nhóm tự có, không tính vào ngân sách (§3.8.4) |
| CI/CD, kho ảnh, giám sát, sao lưu, gửi thư, cổng thanh toán sandbox, dịch vụ mô hình ngôn ngữ | 0đ (đều trong gói miễn phí) |
| **Tổng** | **0đ/tháng — đúng `RB-03`, không có khoản dự phòng trả phí nào** |

## 3.9. Ghi nhật ký và giám sát

| Hạng mục | Quyết định | Lý do | Driver |
|---|---|---|---|
| Ghi nhật ký | **Logback** (mặc định của Spring Boot) + **MDC chứa `tenantCode`** | `NFR-53` đòi **100%** dòng nhật ký phát sinh trong phạm vi tenant có mã tenant, và lọc theo mã tenant ra **đúng** tập dòng của tenant đó. Mẫu ghi có `%X{tenantCode}`. **Nạp MDC ở `TenantFilter` và xoá trong cùng khối `finally` với `TenantContext`** — cùng một nguồn rủi ro, cùng một chỗ xử lý | `TD-23`, `NFR-53` |
| Xoay vòng tệp nhật ký | Xoay theo kích thước, giữ 7 ngày trên đĩa, trần ~500 MB | Đĩa máy chạy cụm là hữu hạn; nhật ký không kiểm soát sẽ làm đầy đĩa và kéo sập cơ sở dữ liệu. **Lưu ý phân biệt:** đây là nhật ký **kỹ thuật**; nhật ký **nghiệp vụ** ở dòng dưới có thời hạn riêng theo `NFR-42` | `RB-03`, `TD-38` |
| Nhật ký nghiệp vụ | Hai bảng `system_audit_logs` (Master) và `tenant_audit_logs` (Tenant), **chỉ ghi thêm** | `BR-52` và `NFR-17`: **0** chức năng cho phép sửa hoặc xoá bản ghi nhật ký, kể cả với tài khoản quản trị cao nhất. Tách khỏi nhật ký kỹ thuật vì có giá trị đối chứng và phải tra cứu được từ giao diện (`FR-10`, `FR-77`) | `BR-52`, `NFR-17`, `FR-10`, `FR-77` |
| Ba vòng đời nhật ký | Phê duyệt: **vĩnh viễn** · Đăng nhập và hệ thống: **≥ 12 tháng** · Kỹ thuật: 7 ngày | `NFR-38` · `NFR-42` (CH-11) · vận hành. Ba con số khác nhau cho ba loại — gộp lại là vi phạm một trong ba | `TD-38`, `NFR-38`, `NFR-42` |
| Đo lường sức khoẻ | **Spring Boot Actuator** — chỉ `/actuator/health` mở ra ngoài, qua `org-service` (`07` §1.14); mỗi service có điểm kiểm tra riêng cho thăm dò sống của K3s, không mở qua Traefik. RAM theo dõi bằng `kubectl top` (Metrics Server, `12` §4) | Thêm một `HealthIndicator` tự viết **liệt kê các bể kết nối tenant đang mở** — công cụ vận hành, thấy mỗi tenant một bể riêng | `NFR-20` |
| Bảo vệ Actuator | Chỉ mở `/actuator/health` công khai; phần còn lại yêu cầu vai trò quản trị | Các điểm cuối metrics lộ thông tin nội bộ — `NFR-27` cấm lộ chi tiết kỹ thuật ra ngoài | `NFR-14`, `NFR-27` |
| Theo dõi thời gian sống | **UptimeRobot** (miễn phí, 50 điểm theo dõi, chu kỳ 5 phút) | **Đây chính là cách đo `NFR-20`**: *"công cụ giám sát gọi một điểm kiểm tra sức khoẻ mỗi 5 phút; tính tỷ lệ lần gọi thành công trong tháng"*. Không có nó thì con số 99% là lời khẳng định không kiểm chứng được. Ping định kỳ cũng **giúp máy ảo Oracle không bị coi là nhàn rỗi** | `TD-37`, `NFR-20`, `RR-03` |
| Diễn tập phục hồi | Kịch bản bấm giờ: xoá một tenant thử nghiệm → phục hồi từ bản sao gần nhất → đối chiếu số bản ghi | `NFR-21` đòi **RTO ≤ 4 giờ** và `NFR-40` đòi bản sao phục hồi **khớp 100%** số bản ghi. Một quy trình chưa từng chạy thử không phải là quy trình | `TD-37`, `NFR-21`, `NFR-40` |
| Giám sát cụm *(Phase 3 của `12`)* | **Prometheus + Loki + Grafana** | Sáu service khó theo dõi bằng nhật ký từng Pod; Loki gom nhật ký có nhãn `tenantCode` để lọc theo tenant (`NFR-53`), Prometheus đọc `/actuator/prometheus` **chỉ trong cụm**. Đã xét và loại: ELK (nặng RAM), Sentry (gói miễn phí giới hạn) | `RB-03`, `NFR-53` |

## 3.10. Đối chiếu mô hình dữ liệu với PostgreSQL 18

Mục này trả lời câu hỏi *"CSDL đã thiết kế có tương thích với ngăn xếp không?"* bằng cách đối chiếu trực tiếp `06-database-design.md` — bản thiết kế vật lý có script tạo bảng đã chạy thật trên **đúng ảnh của cụm** `ghcr.io/cloudnative-pg/postgresql:18.6-system-trixie` (PostgreSQL 18.6, pgvector 0.8.7), Tenant DB chạy bằng vai trò của tenant, không phải siêu người dùng (`06` §11.3).

### 3.10.1. Quy mô

| Chỉ số | Giá trị |
|---|---|
| Master DB | **10 bảng** |
| Tenant DB | **33 bảng** |
| **Tổng** | **43 thực thể** · 481 cột · 75 khoá ngoại · 112 ràng buộc `CHECK` · 37 ràng buộc `UNIQUE` |

### 3.10.2. Kiểu dữ liệu đang dùng

Đếm trên **481 cột của 43 bảng** ở `06` §3:

| Kiểu | Số lần dùng | Ghi chú |
|---|---:|---|
| `VARCHAR(n)` | 158 | Mã, tên, đường dẫn, mã liệt kê |
| `BIGINT` | 123 | Khoá chính `GENERATED ALWAYS AS IDENTITY` và khoá ngoại |
| `TIMESTAMPTZ` | 105 | Mốc thời gian, **luôn lưu UTC** — gồm `created_at` ở 40 bảng và `updated_at` ở 32 bảng có thao tác sửa |
| `INTEGER` | 47 | Thứ tự bước, hạn mức, bộ đếm, số trang, token |
| `DATE` | 9 | Ngày hiệu lực hợp đồng, kỳ hoá đơn, khoảng uỷ quyền — theo giờ Việt Nam |
| `BOOLEAN` | 9 | Kiểu gốc của PostgreSQL, JPA ánh xạ sẵn |
| `CHAR(n)` | 7 | Độ dài cố định: băm SHA-256 `CHAR(64)` *(gồm băm nội dung tệp tri thức)*, màu `#RRGGBB`, kỳ `yyyy-MM`, mã lần chạy `CHAR(36)` |
| `TEXT` | 7 | Nội dung dài: lý do, mô tả, nội dung tin nhắn, nội dung đoạn tri thức |
| `NUMERIC(15,2)` | 6 | Tiền tệ và ngưỡng ràng buộc. **Đúng lựa chọn** — `BR-83` đòi VND làm tròn tới đồng, dùng số thực nhị phân sẽ sai số |
| `SMALLINT` | 5 | Miền nhỏ có `CHECK`: cấp tổ chức 1–5, số lần hiệu chỉnh 0–3, khoá ép một dòng, số lần thử đánh chỉ mục |
| `JSONB` | 3 | `service_packages.features_json`, `chat_messages.sources` *(bản chụp nguồn trích dẫn)*, `chat_messages.ticket_refs` |
| `VECTOR(768)` | 1 | `knowledge_chunks.embedding` — phần mở rộng `pgvector` (`ADR-13`) |
| `TSVECTOR` | 1 | `knowledge_chunks.search_text` — cột sinh cho tìm theo từ khoá, cấu hình `sflow_vi` |

**Kết luận: mười kiểu đầu là kiểu chuẩn SQL; chỉ ba kiểu cuối gắn với PostgreSQL, và cả ba nằm trong phần trợ lý ảo.** Đây cũng là một luận điểm khi bảo vệ: nghiệp vụ đơn từ **không khoá chặt vào PostgreSQL**; phần gắn chặt là tri thức — đúng chỗ đổi lại được giao dịch chung và cô lập theo cơ sở dữ liệu (`ADR-13`).

**Cú pháp riêng của PostgreSQL trong script tạo bảng của `06`** — chi phí *"nằm ở tầng migration"* nếu phải đổi CSDL:

| Cú pháp | Dùng ở đâu | Ghi chú |
|---|---|---|
| Toán tử biểu thức chính quy `~` trong `CHECK` | 4 ràng buộc định dạng: `tenants.tenant_code`, `tenant_usages.period_month`, `tenant_settings.primary_color`, `form_fields.field_key` | Thay `REGEXP_LIKE` của bản MySQL |
| Cột sinh `GENERATED … STORED` + `UNIQUE` | 2 chỗ ép *"tối đa một dòng thoả điều kiện"*: `form_templates.published_form_code`, `knowledge_files.pending_document_id` · thêm `knowledge_chunks.search_text` | PostgreSQL có chỉ mục duy nhất có điều kiện, nhưng giữ cột sinh để ràng buộc hiện tên trong lỗi vi phạm như bản thiết kế |
| Trigger `set_updated_at` | `updated_at` của 32 bảng | PostgreSQL không có `ON UPDATE CURRENT_TIMESTAMP` |
| `CREATE EXTENSION vector, unaccent` · `CREATE TEXT SEARCH CONFIGURATION sflow_vi` · chỉ mục `USING hnsw`, `USING gin` | Đầu `V1__init.sql` của nhánh tenant · bảng `knowledge_chunks` | Hai phần mở rộng phải cài sẵn vào `template1` của cụm (`12` §6.2) |

### 3.10.3. Bốn điểm phải canh khi hiện thực

| # | Điểm | Vì sao |
|---|---|---|
| 1 | **Khoá ngoại không tự có chỉ mục** | Khác MySQL InnoDB, PostgreSQL không tự tạo chỉ mục cho cột khoá ngoại. Bộ sinh của `06` tự thêm **53** chỉ mục cho những khoá ngoại chưa đứng đầu một chỉ mục nào — thiếu thì mỗi lần xoá dòng cha phải quét cả bảng con (`06` §6.1) |
| 2 | **Khoá chính `GENERATED ALWAYS AS IDENTITY`** | Câu `INSERT` ghi thẳng giá trị khoá phải kèm `OVERRIDING SYSTEM VALUE`; nạp bằng `COPY` hoặc phục hồi `pg_restore` xong thì đặt lại bộ đếm bằng `setval` (`06` §10). JPA dùng `GenerationType.IDENTITY` |
| 3 | **Phần mở rộng `vector` không thuộc loại *trusted*** | Tài khoản của tenant không tự `CREATE EXTENSION vector` được — cụm phải cài sẵn vào `template1` (`12` §6.2). Thiếu bước này thì khởi tạo tenant (`FR-02`) lỗi ngay ở migration đầu |
| 4 | **Enum lưu dưới dạng chuỗi**, không dùng kiểu `ENUM` của PostgreSQL, không dùng số thứ tự | Quy ước `06` §3.1: đọc trực tiếp được trong CSDL. Quan trọng với `NFR-51` và `NFR-49`: thêm giá trị liệt kê mới chỉ sửa ràng buộc `CHECK`, không phải `ALTER TYPE`. JPA: `@Enumerated(EnumType.STRING)` — **tuyệt đối không để mặc định `ORDINAL`**, vì chèn một giá trị vào giữa sẽ làm lệch toàn bộ dữ liệu cũ |

### 3.10.4. Hai ràng buộc mô hình mà tầng truy cập dữ liệu phải tôn trọng

| Ràng buộc | Nguồn | Hệ quả lên mã |
|---|---|---|
| **Không bảng nào trong Tenant DB có cột phân biệt tenant** | `RB-01`, `ADR-01` | Không viết `where tenant_id = ?` ở bất cứ đâu. Ranh giới cô lập là **bản thân cơ sở dữ liệu** — kể cả kho véc-tơ |
| **Liên kết tới đối tượng ở vùng dữ liệu khác lưu bằng mã dạng chuỗi, không bằng khoá ngoại** | `BR-88`, CH-23, `notifications.ref_code` | JPA **không** khai `@ManyToOne` xuyên vùng. Đây là chỗ dễ làm sai nhất khi sinh entity bằng công cụ tự động |

---

# 4. CÔNG CỤ PHÁT TRIỂN

| Nhóm | Công cụ | Chi phí | Vì sao chọn công cụ này |
|---|---|---|---|
| **IDE — Java** | **IntelliJ IDEA Ultimate** | 0đ qua **GitHub Student Pack / JetBrains Education** | Bản Ultimate có hỗ trợ Spring chuyên biệt (xem sơ đồ bean, điều hướng theo điểm cuối, chạy HTTP client) — tiết kiệm thời gian thật khi gỡ lỗi chuỗi bộ lọc bảo mật. Miễn phí hợp lệ cho sinh viên. **Dự phòng:** IntelliJ IDEA Community |
| **IDE — Python** *(`rag-service`)* | **Visual Studio Code** + Python, Pylance, Ruff | 0đ | Pylance hiện lỗi kiểu ngay khi gõ, cùng luật với mypy chạy trong CI |
| **IDE — Frontend** | **Visual Studio Code** + ESLint, Prettier, i18n Ally | 0đ | i18n Ally hiện luôn bản dịch ngay trên mã — hữu ích khi phải duy trì kho chuỗi song ngữ của `TD-41` |
| **Quản lý dự án** | **GitHub Projects** (bảng Kanban) + Issues | 0đ | Chọn thay Trello/Jira vì issue liên kết thẳng tới commit và PR → lịch sử công việc trở thành bằng chứng tiến độ trong báo cáo, không phải chép tay lại |
| **Thiết kế giao diện** | **Figma** (gói miễn phí) | 0đ | Đủ cho ~10 màn hình lõi trong tổng **65 màn hình**. Gói miễn phí giới hạn số tệp thiết kế — gom tất cả vào một tệp |
| **Vẽ nhanh, phác thảo** | **Excalidraw** | 0đ | Nhanh hơn Figma cho sơ đồ kiến trúc trong lúc thảo luận |
| **Kiểm thử API** | **Bruno** | 0đ | Chọn thay Postman vì bộ sưu tập lưu **thành tệp trong chính kho mã** → có phiên bản, có rà soát qua PR, không cần đăng nhập tài khoản đám mây. **Dự phòng:** Postman (gói miễn phí) |
| **Duyệt API trực tiếp** | **Swagger UI** (từ springdoc; `rag-service` từ FastAPI) | 0đ | Hội đồng bấm thử được API ngay khi bảo vệ |
| **Máy khách CSDL** | **DBeaver Community** | 0đ | Lý do cụ thể: mở **nhiều kết nối cùng lúc** → bày Master DB, Tenant A, Tenant B cạnh nhau trên một màn hình. Đây chính là cách trình diễn `NT-01`, `NT-02` thuyết phục nhất.<br>Kết nối qua `kubectl port-forward` tới dịch vụ `cluster-postgres-rw` |
| **Sơ đồ ERD** | **DBeaver** (đảo ngược từ CSDL thật) | 0đ | ERD sinh từ CSDL đang chạy thì **chắc chắn khớp với mã nguồn** — tránh cảnh sơ đồ trong báo cáo lệch với hệ thống demo. Dùng sau khi đã bổ sung đủ **43 bảng** |
| **Sơ đồ UC, lớp, tuần tự** | **draw.io** (bản cài đặt) + **PlantUML** | 0đ | draw.io cho sơ đồ đưa vào báo cáo; PlantUML cho sơ đồ tuần tự viết dạng mã, dễ sửa theo `02` §3 |
| **Sơ đồ trong tài liệu** | **Mermaid** | 0đ | Nhúng trực tiếp trong tệp Markdown, so sánh khác biệt được qua git — `02` §12 đã có **5 sơ đồ Mermaid** |
| **Đường hầm công khai khi dev** | **ngrok** (gói miễn phí, 1 tên miền tĩnh) hoặc **Cloudflare Tunnel** | 0đ | **Bắt buộc về mặt kỹ thuật**: cổng thanh toán phải gọi IPN vào được máy cục bộ khi phát triển `FR-06` (`TD-06`) |
| **Kiểm thử tải** | **k6** | 0đ | Sinh số liệu chứng minh `NFR-01`, `NFR-04`, `NFR-07` trên môi trường chuẩn đo của `01` §7.0 |
| **Quét bảo mật động** | **OWASP ZAP** | 0đ | `NFR-19` đòi **0 lỗ hổng mức Cao/Nghiêm trọng** — con số này cần một lượt quét thật để chứng minh. Chạy ở chế độ quét chủ động trên môi trường thử nghiệm, **không chạy trên dữ liệu thật** |
| **Quét phụ thuộc** | **OWASP Dependency-Check** (Maven) + **Dependabot** (GitHub) + **pip-audit** (phụ thuộc Python của `rag-service`) | 0đ | Lỗ hổng phần lớn đến từ thư viện, không từ mã tự viết. Dependabot bật một dòng cấu hình; Dependency-Check chạy trong CI và **làm hỏng build** khi có CVE mức Cao |
| **Phân tích mã tĩnh** | **SpotBugs + PMD** (chạy trong Maven) | 0đ | **SonarCloud bị loại có lý do:** gói miễn phí của nó chỉ áp dụng cho **kho công khai**, mà kho của đồ án là riêng tư (`RB-03` cấm trả phí) → SpotBugs chạy cục bộ và trong CI là lựa chọn đúng ngân sách |
| **Kiểm thử đáp ứng** | **Chrome DevTools device mode** + Playwright viewport | 0đ | `NFR-30` đòi 4 màn hình chạy đúng từ **360 px**, không có thanh cuộn ngang, vùng chạm ≥ 44×44 px; `NFR-31` đòi màn cấu hình hiện **khuyến nghị dùng máy tính** ở bề rộng nhỏ. Cả hai đều kiểm bằng mắt trước, tự động hoá sau |
| **Hỗ trợ viết mã** | **GitHub Copilot** | 0đ qua Student Pack | Hữu ích nhất ở phần lặp: DTO, mapper và tệp bản dịch i18n |

---

# 5. RỦI RO VÀ DỰ PHÒNG

Sắp theo mức độ nghiêm trọng. Cột **Phát hiện khi nào** quan trọng ngang cột biện pháp: rủi ro phát hiện muộn đắt hơn nhiều lần.

| Mã | Rủi ro | Mức | Phát hiện khi nào | Biện pháp và dự phòng |
|---|---|---|---|---|
| **RR-01** | **Rò rỉ `TenantContext` giữa các yêu cầu** — máy chủ dùng lại luồng; quên xoá thì yêu cầu kế tiếp đọc CSDL của tenant trước. Đây là **rủi ro số một của toàn kiến trúc** | **Nghiêm trọng** | Có thể **không bao giờ lộ ra khi kiểm thử thủ công** — chỉ hiện dưới tải đồng thời | (1) `finally` trong `TenantFilter` (`02` §2.2.2); (2) bộ kiểm thử cô lập ≥10 ca theo `NFR-12` (§3.6); (3) ở hồ sơ `dev`, một bộ chặn **ném lỗi** nếu `TenantContext` khác rỗng lúc bắt đầu yêu cầu; (4) `TaskDecorator` truyền ngữ cảnh cho `@Async`; (5) tác vụ `@Scheduled` tự nạp/xoá ngữ cảnh cho từng tenant; (6) `rag-service` viết bằng Python không giữ tenant trong biến toàn cục — kết nối được cấp cho từng yêu cầu qua *dependency* của FastAPI và trả lại trong `finally`, việc nền tự mở kết nối theo tenant; bộ kiểm thử cô lập của nó chạy 1.000 truy vấn chéo tenant (`NFR-57`) |
| **RR-02** | **Môi trường không cho tạo cụm cơ sở dữ liệu lúc chạy** (`GĐ-01`) | **Cao** | **Bắt buộc phát hiện ở Giai đoạn 0** | Thăm dò kỹ thuật là việc đầu tiên, trước mọi màn hình (`01` Phụ lục C.2, §5.1). Dự phòng theo thứ tự: **mỗi tenant một cơ sở dữ liệu trong cụm dùng chung** (`CREATE DATABASE` + `REVOKE CONNECT … FROM PUBLIC`), rồi **cô lập theo lược đồ** — vẫn giữ `AbstractRoutingDataSource`, đặt `search_path` theo tenant. `GĐ-01` ghi rõ: **các FR và NFR giữ nguyên, chỉ đổi cơ chế thực thi**. Chi phí đổi: thấp nếu phát hiện ở tuần 1, rất cao nếu phát hiện ở tuần 10 |
| **RR-03** | **Không xin được máy ảo Always Free** (Oracle báo hết dung lượng vùng) | **Cao** | Tuần 1 | Thứ tự dự phòng: (1) đổi vùng/thử lại nhiều ngày; (2) tín dụng sinh viên DigitalOcean; (3) Google `e2-micro` kèm ghi chú về RAM khi báo cáo số đo; (4) **ngày bảo vệ**: chạy trên máy của nhóm qua Cloudflare Tunnel. **Không có phương án trả phí** — nếu cả bốn tắc thì báo cáo GVHD |
| **RR-04** | **Cạn RAM** — năm JVM + một tiến trình Python (`rag-service`) + cụm PostgreSQL nền tảng hai bản + **hai Pod PostgreSQL cho mỗi tenant** + Redis + Redpanda | Trung bình | Khi chạy k6 hoặc khởi tạo thêm tenant | Giới hạn 512 MiB mỗi Pod Java, `-XX:MaxRAMPercentage=65.0`; trần RAM cụm tenant theo gói (256 MB ở gói Tiêu chuẩn); `minimumIdle=0` và thu hồi bể sau 30 phút (`NFR-06`); chỉ mục HNSW của kho tri thức khoảng 80 MB mỗi 20.000 đoạn (`06` §6.4) — dựng chỉ mục cho tenant lớn ngoài giờ cao điểm; giới hạn tenant chạy thử ở 3–4 trên máy 8 nhân, 16 GB (`ADR-01`); theo dõi bằng `kubectl top` |
| **RR-05** | **Gmail chặn hoặc giới hạn gửi thư** (`GĐ-03`) — trần ~500 thư/ngày, chính sách App Password có thể siết | Trung bình | Giai đoạn 1, khi `FR-02` gửi thư kích hoạt | Bọc phần gửi thư sau một giao diện để đổi nhà cung cấp chỉ bằng cấu hình. Dự phòng: **Brevo** (300 thư/ngày miễn phí). `BR-70` và `BR-68` bảo đảm gián đoạn không làm hỏng nghiệp vụ và không mất thông tin |
| **RR-06** | **Không được cấp tài khoản cổng thanh toán sandbox** (`GĐ-04`) | Trung bình | Nên **nộp hồ sơ xin sandbox ngay từ Giai đoạn 0**, vì thời gian chờ nằm ngoài tầm kiểm soát của nhóm | Dự phòng: ghi nhận thanh toán thủ công + mã QR VietQR; máy trạng thái hoá đơn (`02` §4.5) giữ nguyên, chỉ thay đoạn gọi cổng thanh toán. `GĐ-04` chấp nhận `FR-06` giảm phạm vi |
| **RR-07** | **Mất tệp tải lên khi triển khai lại** (`GĐ-02`) | Trung bình | Lần triển khai lại thứ hai | PersistentVolumeClaim, không lưu trong lớp ảnh. Kiểm chứng bằng một lần xoá và tạo lại Pod có chủ đích ở Giai đoạn 2. Dự phòng: Cloudflare R2 |
| **RR-15** | **Tệp bảng tính do người dùng tải lên là vector tấn công** (`FR-80`) — XXE qua thực thể ngoài, zip-bomb, tệp 100.000 dòng làm cạn RAM | Trung bình | Giai đoạn 1, ngay khi làm SCR-65 | Tắt giải thực thể ngoài trong POI; đặt trần số dòng và trần tỷ lệ giải nén; đọc theo luồng thay vì nạp cả tệp; **kiểm hạn mức gói trước khi tạo bất kỳ tài khoản nào** (`FR-74`). Nằm trong phạm vi *tải lên tệp nguy hiểm* của `NFR-19` |
| **RR-16** | **Cache quyền lệch với CSDL** — gỡ vai trò xong nhưng mục đệm chưa hết hạn, người dùng vẫn bấm được nút trong tối đa một chu kỳ TTL | Trung bình | Kiểm thử phân quyền, Giai đoạn 1 | TTL ngắn (30–60 giây) **và** xoá tường minh khi `FR-22`/`FR-24`/`FR-25` chạy. Ca kiểm thử bắt buộc: gỡ vai trò → gọi lại API ngay → phải 403. **Lối lùi:** tắt cache quyền, chấp nhận thêm truy vấn mỗi yêu cầu, đo lại `NFR-01`. Xem `ADR-19` |
| **RR-17** | **Đĩa máy chạy cụm không đủ** — 7 bản sao × N tenant (`NFR-41`) + nhật ký 12 tháng (`NFR-42`) + tệp đính kèm + tài liệu tri thức và véc-tơ của nó *(~170 MB mỗi 20.000 đoạn kể cả chỉ mục, nằm trong bản sao Tenant DB — `06` §6.4)* cùng nằm trên một đĩa | Trung bình | Giai đoạn 3, sau vài tuần chạy liên tục | Ước lượng dung lượng **trước**, không chờ đầy đĩa. Đẩy bản sao cũ ra kho ngoài miễn phí (Backblaze B2 / Google Drive qua rclone) và chỉ giữ bản gần nhất trên máy. Cảnh báo ngưỡng đĩa qua UptimeRobot. Nhật ký kỹ thuật xoay vòng 7 ngày, **không** nhầm với nhật ký nghiệp vụ |
| **RR-08** | **Hết hoặc bị siết hạn mức miễn phí của dịch vụ mô hình ngôn ngữ và dịch vụ nhúng** (`GĐ-05`) — nhà cung cấp đã nhiều lần hạ gói miễn phí; nhúng theo lô có thể tính mỗi đoạn một lượt | Trung bình | **Đầu Giai đoạn 3** — phép thăm dò ở `rag-decisions.md` §9 | `FR-70` cho tenant tự nhập khoá riêng; `BR-80` chặn theo hạn mức gói; **trần ngày toàn nền tảng** trên Redis chặn tạm trước khi chạm hạn mức thật (`BR-91`); mỗi tenant demo một project riêng vì hạn mức tính theo project; giới hạn tốc độ nhúng có lùi dần. Không đủ cho buổi demo → **người dùng quyết** có chuyển sang khoá trả phí hay không (`rag-decisions.md` RAD-05); khi đó sửa `RB-03`, `GĐ-05` |
| **RR-09** | **Ảnh không có bản ARM64** (nếu chuyển cụm sang Oracle Ampere) | Thấp | Lần áp manifest đầu trên máy ARM | Kiểm tra mọi ảnh trong `infra/` đều công bố `linux/arm64` trước khi chuyển. Dự phòng: đổi sang máy ảo x86 |
| **RR-10** | **Bẫy tương thích phiên bản** — Flyway 10+ cần mô-đun `flyway-database-postgresql` riêng; mã mẫu viết cho Spring Boot 3 chép sang 4.x; antd với React 19 | Thấp | Ngay lần biên dịch/khởi động đầu | Ghim phiên bản trong `pom.xml`, `package-lock.json` và `uv.lock`; dựng khung dự án chạy được trước khi viết nghiệp vụ; ghi lại bản đã xác nhận |
| **RR-11** | **ReDoS từ biểu thức chính quy do tenant nhập** (`FR-32`) — một mẫu độc có thể treo luồng xử lý | Thấp | Kiểm thử bảo mật, Giai đoạn 2 | Giới hạn độ dài mẫu, giới hạn độ dài chuỗi đầu vào, chạy so khớp có thời hạn và ngắt khi quá hạn. Nằm trong phạm vi `NFR-19` |
| **RR-12** | **Testcontainers quá nặng cho máy của nhóm** (tải ảnh, RAM) | Thấp | Tuần 2 | Dự phòng: một PostgreSQL kiểm thử dùng chung ở cổng riêng, kèm kịch bản dọn dữ liệu giữa các lần chạy |
| **RR-13** | **Một máy chạy cụm là điểm hỏng duy nhất** — không có dự phòng nóng | **Chấp nhận có điều kiện** | Liên tục, qua UptimeRobot | **Có chỉ tiêu phải đạt, không phải không có:** `NFR-20` đòi **≥ 99% trong giờ hành chính** = gián đoạn tối đa **≈ 2 giờ 12 phút/tháng**; `NFR-21` đòi **RPO ≤ 24 giờ, RTO ≤ 4 giờ**.<br>Một máy ảo đơn lẻ **đạt được các con số này** nếu có đủ ba thứ: (1) giám sát 5 phút/lần để biết ngay khi chết; (2) sao lưu hằng ngày giữ 7 bản (`NFR-41`) → RPO ≤ 24h tự nhiên đạt; (3) **quy trình phục hồi đã diễn tập, bấm giờ dưới 4 giờ** → RTO đạt.<br>Điều **không** cam kết: khả dụng ngoài giờ hành chính, và dự phòng nóng. Nêu rõ giới hạn này trước Hội đồng thay vì giấu. Xem `ADR-24` |
| **RR-18** | **Bùng nổ số kết nối** — mỗi service một bể cho mỗi tenant | **Thấp** từ khi mỗi tenant có cụm riêng | Khi thêm service hoặc nâng kích thước bể | Cụm của một tenant chỉ nhận kết nối từ bể của chính tenant đó: năm service Java × 2 = 10, dưới trần của cụm. Kiểm bằng k6 với 5 tenant đồng thời, đọc số kết nối ở thành phần `tenantPools` của `/actuator/health` |
| **RR-19** | **Cụm chạy trên máy cá nhân** — tắt máy hoặc mất mạng thì IPN không về và bộ định thời dừng (`RB-05`, CH-12) | Trung bình | Liên tục | Giữ máy bật trong các buổi kiểm thử thanh toán và buổi bảo vệ; tác vụ định kỳ phải **chạy bù** khi khởi động lại (đọc mốc lần chạy cuối) thay vì giả định chạy đúng giờ. Đường thoát: áp nguyên manifest lên máy ảo luôn bật ở §3.8.2 |
| **RR-20** | **Hai ngôn ngữ ở backend, hợp đồng nội bộ lệch** — `rag-service` viết bằng Python lấy dữ liệu của service Java qua API; một bên đổi tên trường hay đường dẫn thì bên kia hỏng lúc chạy, không phải lúc biên dịch | Trung bình | Khi nối `rag-service` với các service Java thật | (1) Mọi điểm cuối giữa hai bên ghi ở **một** tài liệu `rag-service-contract.md`, có mẫu JSON; (2) phản hồi của BE đọc qua mô hình Pydantic — thiếu trường là lỗi nêu đúng tên; (3) BE giả lập dựng từ chính các mô hình đó nên không lệch hợp đồng; (4) bộ kiểm hợp đồng chạy được với BE thật, chỉ ra đúng điểm cuối lệch. Bí mật dùng chung (khoá ký mã thông báo, khoá mã hoá) và khuôn phản hồi `07` §1.3 giữ nguyên ở cả hai ngôn ngữ. Xem `ADR-25` |
| **RR-14** | **Năng lực nhóm 2 người không phủ hết 81 FR** (`RB-10`) | Trung bình | Cuối mỗi giai đoạn | Cắt theo thứ tự MoSCoW của Phụ lục C.1: bỏ `FR-41` *(sơ đồ quy trình tự sinh)* trước — FR mức C duy nhất còn lại. Lõi trợ lý ảo đã lên mức **M** (`rag-decisions.md` RAD-01) nên **không còn là phần cắt đầu tiên**; nếu buộc phải cắt trong phân hệ I thì cắt phần mức S trước: tìm kiếm lai, gợi ý tài liệu `FR-81`, lịch sử `FR-84`. Mỗi giai đoạn phải kết thúc bằng một bản chạy được — không để dở dang nhiều mô-đun cùng lúc |

## 5.1. Ba việc phải làm ngay ở Giai đoạn 0

Xếp theo mức độ **không thể đảo ngược nếu phát hiện muộn**:

1. **Thăm dò tạo cụm cơ sở dữ liệu lúc chạy** (`RR-02`, `GĐ-01`) — tạo `Cluster` CloudNativePG từ mã Java qua API Kubernetes theo các bước ở `12` §6.2, chạy Flyway lên nó, đổi qua lại giữa 2 tenant bằng `AbstractRoutingDataSource`. Thất bại ở đây chuyển sang phương án dự phòng của `RR-02`. **Phải biết điều này ở tuần 1** — đúng như `01` Phụ lục C.2 quy định điều kiện hoàn thành Giai đoạn 0.
2. **Xin máy ảo và tài khoản cổng thanh toán sandbox** (`RR-03`, `RR-06`) — cả hai đều có thời gian chờ **nằm ngoài tầm kiểm soát của nhóm**, nên phải khởi động sớm nhất có thể, song song với việc code. Kiểm đủ ba điều kiện bắt buộc của §3.8.1, đặc biệt **điều kiện không ngủ đông** mà CH-12 biến thành ràng buộc cứng.
3. **Dựng bộ kiểm thử rò rỉ `TenantContext`** (`RR-01`, `NFR-12`) — viết ngay khi `TenantFilter` ra đời, không để tới cuối. Đây là rủi ro duy nhất trong danh sách **có thể không bao giờ lộ ra khi kiểm thử thủ công**. `NFR-12` đã quy định sẵn quy mô: ≥ 10 ca, đạt 100%.

---

# 6. ADR — ARCHITECTURE DECISION RECORDS

> Mỗi quyết định gồm ba phần: bối cảnh, quyết định, hệ quả. `ADR-01` → `ADR-04` là các quyết định nền của kiến trúc đa người thuê; từ `ADR-05` trở đi là lựa chọn công nghệ và vận hành.

## ADR-01: Cô lập dữ liệu bằng cơ sở dữ liệu riêng cho mỗi tenant

- **Bối cảnh.** Trọng tâm học thuật của đề tài là cơ chế đa người thuê (`01` §1.4). Ba chiến lược phổ biến: chung CSDL có cột phân biệt, riêng lược đồ, riêng CSDL.
- **Quyết định.** **Mỗi tenant một cụm PostgreSQL riêng** (CloudNativePG, namespace `tenant-<mã>`, một bản chính + một bản sao) với tài khoản riêng chỉ có ở cụm đó; **không bảng nào trong Tenant DB có cột phân biệt tenant**; Master DB ở cụm nền tảng giữ danh mục tenant và thông số kết nối (`RB-01`).
- **Hệ quả.** (+) Một truy vấn viết sai **không thể** chạm dữ liệu tenant khác vì nó không kết nối tới cụm đó — luận điểm mạnh nhất khi bảo vệ (`NFR-10`); cô lập cả tài nguyên tính toán và lưu trữ: trần CPU, RAM, dung lượng theo gói, một tenant tải nặng không làm chậm tenant khác (`NFR-05`); sao lưu, phục hồi theo tenant trở nên đơn giản (`FR-09`, `NFR-40`). (−) Ứng dụng phải được quyền tạo cụm lúc chạy, nên **quyết định luôn bài toán hosting** (`RR-02`, `RR-03`); mỗi tenant tốn hai Pod cơ sở dữ liệu, máy chủ 8 nhân, 16 GB chạy thử được 3–4 tenant cùng lúc; khởi tạo chậm hơn vì chờ cụm sẵn sàng; nâng cấp cấu trúc phải lặp qua N cụm (`FR-08`).

## ADR-02: Sáu service dùng chung Tenant DB, không mỗi service một cơ sở dữ liệu

- **Bối cảnh.** 64 use case, 81 FR, 43 thực thể, nhóm 2 người fullstack (`RB-10`), ngân sách hạ tầng 0đ (`RB-03`). Nhóm đã dựng hạ tầng cụm K3s và năm service Java (`12`).
- **Quyết định.** Backend gồm **sáu service**: năm service Spring Boot cộng thư viện `libs/common`, và `rag-service` viết bằng Python (`ADR-25`); mười một module của `05` giữ nguyên ranh giới, mỗi module nằm trọn trong một service hoặc trong thư viện (`05` §9.1) — phần nền tảng và cấp phát tenant ở `org-service`, thông báo và báo cáo phạm vi tenant ở `ticket-service`. **Các service không có cơ sở dữ liệu riêng**: mọi service phục vụ một tenant cùng kết nối tới Tenant DB của tenant đó. Đọc bảng của module khác được phép, ghi thì qua service chủ sở hữu; việc chạy sau chạy nền trong service, thư đi qua bảng hàng đợi thư (`05` §9.2). Riêng `rag-service` không đọc bảng của module khác — lấy qua API (`ADR-25`).
- **Hệ quả.** (+) Ranh giới cô lập vẫn là **cơ sở dữ liệu của tenant** (`ADR-01`), không bị chia nhỏ theo service; nghiệp vụ gửi đơn vẫn bao trong **một giao dịch** vì sinh bước và chọn người xử lý chạy trong `ticket-service` (`05` §9.3); mỗi service triển khai độc lập. (−) `TenantContext` phải được dựng lại **ở mỗi service** từ mã thông báo — gọi nội bộ chuyển tiếp mã thông báo, sự kiện mang mã tenant tường minh, và bộ kiểm thử rò ngữ cảnh (`RR-01`) phải chạy cho từng service; số bể kết nối nhân theo số service (`RR-18`); vận hành sáu tiến trình thay vì một.

## ADR-03: Ngăn xếp Java 21 + Spring Boot 4 + React + PostgreSQL

- **Bối cảnh.** Nhóm thạo Java Spring Boot, ReactJS (`RB-10`); hạn nộp cố định. Hạ tầng nhóm dựng dùng PostgreSQL 18 trên CloudNativePG (`12`).
- **Quyết định.** Java 21 + Spring Boot 4.1 + React + PostgreSQL 18. Phương án TypeScript toàn tuyến được chấm điểm ở Phụ lục A và bị loại. Ngoại lệ duy nhất: `rag-service` viết bằng Python 3.13 (`ADR-25`).
- **Hệ quả.** (+) Không mất thời gian học công nghệ nền trong khi phải giải bài toán kiến trúc khó; `AbstractRoutingDataSource` và Flyway đa tenant có nhiều tài liệu và mã mẫu. (−) Java dài dòng hơn ở phần CRUD — bù lại bằng Spring Data.

## ADR-04: Định tuyến bằng `AbstractRoutingDataSource`, không dùng đa tenant sẵn có của Hibernate

- **Bối cảnh.** Hibernate có sẵn cơ chế đa tenant; Spring có `AbstractRoutingDataSource`.
- **Quyết định.** Dùng `AbstractRoutingDataSource` như `02` §2.2 đặc tả.
- **Hệ quả.** (+) Cơ chế nằm ở tầng Spring, độc lập với JPA — giải thích cho Hội đồng bằng một sơ đồ là đủ; không ràng vào Hibernate. (−) Mất một số tối ưu của Hibernate, không quan trọng ở quy mô này; **phải cấu hình hai `EntityManagerFactory`** vì Master DB (10 bảng) và Tenant DB (33 bảng) là hai lược đồ khác nhau — phần dễ làm sai nhất khi dựng khung.

## ADR-05: React SPA dựng bằng Vite, không dùng kết xuất phía máy chủ

- **Bối cảnh.** Next.js là mặc định của nhiều dự án React mới.
- **Quyết định.** SPA tĩnh dựng bằng Vite, phục vụ bởi Pod `sflow-frontend` sau Traefik, cùng origin với API.
- **Hệ quả.** (+) **Không có driver nào cho SSR**: toàn hệ thống nằm sau đăng nhập, không FR/NFR nào yêu cầu SEO (`TD-26`); cùng origin nên không cần cấu hình CORS; bản dựng là tệp tĩnh, triển khai đâu cũng được. (−) Lần tải đầu chậm hơn — không NFR nào đặt chỉ tiêu cho việc này.

## ADR-06: Ant Design thay vì MUI

- **Bối cảnh.** Ngăn xếp cho phép chọn Ant Design hoặc MUI.
- **Quyết định.** Ant Design 5.
- **Hệ quả.** (+) `Tree`, `Transfer`, `Table`, `Steps` phủ thẳng `FR-20`, `FR-22`, `FR-48`, `FR-49` — tiết kiệm khoảng 1–2 tuần công so với tự dựng trên MUI; `ConfigProvider.theme.token.colorPrimary` **chính là** cơ chế đổi màu chủ đạo theo tenant (`FR-27`), `ConfigProvider.locale` ghép sẵn với i18n (`NFR-25`). (−) Phong cách thị giác mang dấu ấn Ant Design — chấp nhận với ứng dụng quản trị nội bộ; ràng buộc phiên bản React (`RR-10`).

## ADR-07: TanStack Query + Zustand thay cho Redux Toolkit

- **Bối cảnh.** Cần chiến lược quản lý trạng thái cho ứng dụng có **65 màn hình và 28 popup**.
- **Quyết định.** TanStack Query cho trạng thái máy chủ; Zustand cho phiên và trạng thái giao diện.
- **Hệ quả.** (+) Khoảng 90% trạng thái là dữ liệu máy chủ — Query lo sẵn bộ đệm, làm mới sau khi ghi và phân trang (`FR-48`); `refetchInterval` là **toàn bộ** phần hiện thực của thông báo (`TD-16`); ít mã khuôn mẫu, quan trọng với nhóm 2 người. (−) Hai thư viện thay vì một — ranh giới rõ nên không gây nhầm lẫn.

## ADR-08: Dùng một hệ biểu mẫu duy nhất — Ant Design Form với `rules` sinh lúc chạy

- **Bối cảnh.** Hai loại biểu mẫu: cấu hình (cấu trúc cố định) và đơn từ (cấu trúc do tenant định nghĩa, `FR-31`, `FR-32`).
- **Quyết định.** Ant Design Form cho cả hai; với biểu mẫu động, sinh mảng `rules` lúc chạy từ bản ghi `validation_rules` do API trả về.
- **Hệ quả.** (+) Mỗi cột của `validation_rules` ánh xạ thành một phần tử của `rules` — `is_required` → `required`, `min_length`/`max_length` → `minLength`/`maxLength`, `min_value`/`max_value` → `min`/`max`, `custom_pattern` → `pattern`; `allowed_extensions`, `max_size_mb` kiểm ở trường tệp; thông báo lấy `error_message` — phần chuyển đổi chỉ là một hàm ánh xạ cột, và cả ứng dụng dùng một mô hình biểu mẫu. (−) Kiểm tra phía client kém chặt về kiểu so với Zod — chấp nhận vì **máy chủ mới là bên có thẩm quyền** (`NFR-14`) và vẫn kiểm tra lại toàn bộ.

## ADR-09: PostgreSQL 18 tự quản bằng CloudNativePG, không dùng dịch vụ CSDL miễn phí

- **Bối cảnh.** `FR-02` đòi ứng dụng tự tạo vùng dữ liệu cho tenant lúc chạy. Nhóm đã dựng cụm PostgreSQL 18 hai bản (chính + sao) bằng operator CloudNativePG trên K3s (`12` §6.2).
- **Quyết định.** PostgreSQL 18 bằng operator CloudNativePG do nhóm quản: Master DB ở cụm nền tảng; mỗi tenant một cụm riêng do `org-service` tạo bằng tài nguyên `Cluster`; trình điều khiển PostgreSQL JDBC.
- **Hệ quả.** (+) Tạo cụm chỉ là gửi một tài nguyên `Cluster` cho operator, nên `FR-02` chạy được; mỗi cụm tự chuyển sang bản sao khi bản chính hỏng; có sẵn `pgvector` cho kho véc-tơ (`ADR-13`); `pg_dump` theo từng cụm cho `FR-09`. (−) Hai Pod mỗi tenant tốn RAM (`ADR-01`); `org-service` cần quyền RBAC tạo, xoá namespace, Secret và `Cluster` — quyền mạnh, chỉ cấp cho đúng một service; phần mở rộng `vector`, `unaccent` phải tạo trong cơ sở dữ liệu của từng cụm mới; cú pháp và kiểu dữ liệu khác MySQL ở một số điểm phải lưu ý khi viết migration (§3.10).

## ADR-10: Một cụm K3s tự quản thay vì nền tảng PaaS miễn phí

- **Bối cảnh.** Ngân sách 0đ (`RB-03`); PaaS miễn phí hấp dẫn về công vận hành.
- **Quyết định.** Một cụm K3s một nút chạy toàn bộ hệ thống, mở ra Internet qua Cloudflare Tunnel tại `sflow.io.vn` (`12`). Cụm hiện chạy trên máy cá nhân; máy ảo luôn bật ở §3.8.2 là nơi chuyển tới khi cần, cùng một bộ manifest.
- **Hệ quả.** (+) Thoả `RB-02` (tạo CSDL lúc chạy), `RB-04` (đĩa bền qua PVC) và có địa chỉ HTTPS công khai cho IPN mà không cần IP tĩnh; Pod tự khởi động lại khi hỏng. (−) **`RB-05` và `GĐ-02` + CH-12 chỉ thoả khi máy chạy cụm còn bật** (`RR-19`); nhóm gánh việc vận hành cụm; điểm hỏng duy nhất (`RR-13`, `ADR-24`).

## ADR-11: Hỏi vòng thay cho WebSocket ở phần thông báo

- **Bối cảnh.** `FR-59` cần danh sách thông báo và số lượng chưa đọc.
- **Quyết định.** TanStack Query gọi lại điểm cuối đếm chưa đọc mỗi 60 giây; không WebSocket, không SSE. Cùng khuôn cho **tiến trình đánh chỉ mục tài liệu**: kho tri thức hỏi lại mỗi 5 giây khi còn tài liệu chờ hoặc đang xử lý, tự dừng khi xong (`07` §14.1).
- **Hệ quả.** (+) **Không FR/NFR nào đặt yêu cầu thời gian thực**; 50 người × 1 lần/phút ≈ 1 yêu cầu/giây, không đáng kể so với `NFR-01`; không cần cấu hình proxy cho kết nối nâng cấp. (−) Thông báo trễ tối đa 60 giây — chấp nhận được cho nghiệp vụ phê duyệt; đường nâng cấp là `SseEmitter`.

## ADR-12: Redis cho bộ đệm dùng chung, hàng đợi thư trong cơ sở dữ liệu cho việc chạy sau

- **Bối cảnh.** Có nhu cầu đệm dữ liệu và chạy việc nền; backend gồm sáu service (`ADR-02`).
- **Quyết định.** **Redis** cho siêu dữ liệu tenant, hạn mức gói, **tập quyền người dùng**, bộ đếm giới hạn tần suất và đệm của `rag-service`; **bảng hàng đợi thư** trong cơ sở dữ liệu cho gửi thư, tiến trình nền gửi và thử lại; `@Async` cho việc nền trong một service; `@Scheduled` cho việc định kỳ. **Redpanda** (tương thích Kafka) dựng sẵn trong cụm cho luồng sự kiện giữa các service khi cần, hiện chưa luồng nào dùng (`05` §9.4).
- **Hệ quả.** (+) Xoá đệm ở một service thì mọi service thấy ngay — điều kiện để `ADR-19` đúng khi có nhiều tiến trình; dòng hàng đợi thư ghi cùng giao dịch nghiệp vụ nên không mất thư khi service khởi động lại, không thêm thành phần nào phải vận hành. (−) Tiến trình gửi phải chịu được gửi lặp khi thử lại; khởi động lại service mất việc `@Async` đang chạy — chấp nhận vì các tác vụ ngắn và **chạy lại được nhờ tác vụ lúc khởi động** chuyển bốn trạng thái chạy nền đang dở *(khởi tạo, nâng cấp, sao lưu, phục hồi)* sang lỗi, còn tài liệu đang xử lý thì **xếp lại hàng** vì hàng đợi nằm trong Tenant DB (`04` §8.1, `ADR-26`), còn `NFR-23` chỉ đòi không mất đơn đang xử lý; **phải truyền `TenantContext` sang luồng nền** (`RR-01`).

## ADR-13: Kho véc-tơ — pgvector trong cơ sở dữ liệu của tenant

- **Bối cảnh.** Phần trợ lý cần tìm kiếm ngữ nghĩa, mỗi tenant một không gian riêng (`BR-78`), lọc phạm vi đọc **trước** khi xếp hạng (`BR-92`). Cụm PostgreSQL nhóm dựng có sẵn `pgvector` (`12` §6.2); phương án ban đầu chọn Qdrant vì khi đó CSDL là MySQL — bản Community không có hàm khoảng cách véc-tơ.
- **Quyết định.** Lưu véc-tơ nhúng ở bảng `knowledge_chunks` **ngay trong Tenant DB** của từng tenant, kiểu `vector(768)`, chỉ mục HNSW cô-sin có **quét lặp**; tìm từ khoá bằng `tsvector` + GIN trong cùng bảng. `rag-service` truy cập bằng psycopg 3 + thư viện `pgvector` cho Python, SQL viết tay, không qua ORM (`ADR-25`). Không triển khai Qdrant. Chi tiết và lý do ở `rag-decisions.md` RAD-03, RAD-04.
- **Hệ quả.** (+) **Cô lập theo `ADR-01` có sẵn** — một cơ chế cho cả dữ liệu quan hệ lẫn véc-tơ; lọc quyền và xếp hạng trong **cùng một câu truy vấn**; ghi đoạn, kích hoạt, xoá tài liệu nằm trong **một giao dịch**; `pg_dump` sao lưu luôn véc-tơ; bớt một container. Đo ở `06` §6.4: tìm theo nghĩa ở ~20.000 đoạn ≤ 82 ms. (−) Tìm véc-tơ dùng chung cụm PostgreSQL với nghiệp vụ đơn từ; chỉ mục HNSW tốn RAM; số chiều nằm trong kiểu cột nên đổi mô hình nhúng là một migration kèm đánh chỉ mục lại; `vector` phải cài sẵn vào `template1` vì vai trò của tenant không tự tạo được.

## ADR-14: Kiểm thử tích hợp chạy trên PostgreSQL thật bằng Testcontainers, không dùng H2

- **Bối cảnh.** H2 nhanh, không cần Docker, là lựa chọn quen thuộc cho kiểm thử Spring.
- **Quyết định.** Testcontainers với ảnh PostgreSQL có `pgvector`, đúng phiên bản của cụm.
- **Hệ quả.** (+) tạo vùng dữ liệu lúc chạy, `SELECT … FOR UPDATE`, phương ngữ PostgreSQL — **H2 mô phỏng cả ba đều không trung thực**, mà cả ba là lõi của đề tài; bộ kiểm thử cô lập ≥ 10 ca của `NFR-12` chạy trên hai CSDL tenant thật là bằng chứng cho `NFR-10`, `NFR-11`. (−) Kiểm thử chậm hơn, cần Docker trên máy phát triển (`RR-12`); CI tốn thời gian kéo ảnh — dùng bộ nhớ đệm của Actions.

## ADR-15: JWT không trạng thái, hạn 8 giờ, chỉ mang danh tính

- **Bối cảnh.** `NFR-18` giới hạn phiên 8 giờ; mã thông báo làm mới (refresh token) là thực hành phổ biến.
- **Quyết định.** Một mã thông báo truy cập HS256 hạn 8 giờ chứa **mã người dùng và mã tenant, không chứa danh sách quyền** (`ADR-19`); không mã thông báo làm mới, không danh sách thu hồi. Phía trình duyệt lưu ở **`localStorage`** (khoá `sflow.token`), gửi bằng header `Authorization` thủ công.
- **Hệ quả.** (+) Không trạng thái phía máy chủ; mã tenant trong mã thông báo là nền của `BR-16`, `NFR-11`; **quyền không nằm trong mã thông báo nên gỡ vai trò có hiệu lực ngay** (CH-13); header thủ công miễn nhiễm giả mạo yêu cầu liên trang. (−) Mã thông báo đọc được bằng JavaScript nên phải chặn chèn mã kịch bản — React tự thoát chuỗi, cấm chèn HTML thô, header bảo mật ở Traefik (§3.7); không thu hồi được trước hạn — giảm nhẹ bằng việc `TenantFilter` kiểm trạng thái tenant ở mỗi yêu cầu (`02` §2.2.2) và cache quyền có xoá tường minh; hết 8 giờ phải đăng nhập lại — mã thông báo làm mới cần một bảng lưu và một đường thu hồi, chi phí không đáng khi không yêu cầu nào đòi, và là đường nâng cấp nếu cần.

## ADR-16: Tệp lưu trên ổ đĩa bền của cụm, tải xuống qua API

- **Bối cảnh.** `RB-04` chốt lưu tệp trên đĩa máy chủ ứng dụng.
- **Quyết định.** PersistentVolumeClaim gắn vào service sở hữu tệp, cây thư mục tách theo tenant, tải xuống **qua điểm cuối API** có kiểm tra quyền, không phục vụ tĩnh.
- **Hệ quả.** (+) Kiểm tra quyền phía máy chủ (`NFR-14`), chặn đi ngang thư mục; thư mục theo tenant biến *dung lượng đã dùng* của `FR-07` thành phép cộng và giữ `NFR-10` nhất quán tới tầng tệp. (−) Tệp đi qua JVM — dùng luồng, không đọc trọn tệp vào RAM; ràng ứng dụng vào một máy chủ (`RR-13`), lối thoát là Cloudflare R2.

## ADR-17: TypeScript cho frontend

- **Bối cảnh.** Kỹ năng khai ở `RB-10` là ReactJS, không nói rõ có TypeScript.
- **Quyết định.** TypeScript, bật `strict` theo từng bước. Nếu sau 2 tuần TypeScript vẫn là vật cản của cả hai thành viên thì hạ xuống JavaScript — xét lại cuối Giai đoạn 0.
- **Hệ quả.** (+) Giao diện bám sát hợp đồng API của 43 thực thể và siêu dữ liệu mẫu đơn động — sai kiểu bắt lúc biên dịch rẻ hơn nhiều so với gỡ lỗi lúc chạy; tự hoàn thành giúp làm việc với 38 mã quyền và `validation_rules`. (−) Chậm hơn ở vài tuần đầu nếu chưa quen.

## ADR-18: Nhánh trunk-based, không GitFlow

- **Bối cảnh.** Nhóm 2 người (`RB-10`), không có môi trường staging tách biệt.
- **Quyết định.** `main` được bảo vệ, nhánh tính năng ngắn, nhập mã qua PR có người còn lại duyệt, gắn thẻ theo từng giai đoạn của `01` Phụ lục C.2.
- **Hệ quả.** (+) Ít nghi lễ — với 2 người, `develop`/`release`/`hotfix` chỉ tạo việc; PR giữa hai người vừa rà soát mã vừa lan truyền hiểu biết, quan trọng khi cả hai phải bảo vệ toàn bộ hệ thống; thẻ theo giai đoạn cho phép quay lại đúng bản demo của từng mốc. (−) Cần kỷ luật giữ nhánh ngắn, nếu không sẽ xung đột nhập mã.

## ADR-19: Tập quyền tra từ cơ sở dữ liệu ở mỗi yêu cầu, qua cache có xoá tường minh

- **Bối cảnh.** Gỡ vai trò phải **có hiệu lực ngay** (CH-13), vì nhúng quyền vào mã thông báo để lại cửa sổ tối đa 8 giờ người đã bị gỡ quyền vẫn thao tác được. Nhưng tra thẳng CSDL ở mỗi yêu cầu cộng 1–2 truy vấn vào **mọi** lời gọi, trong khi `NFR-01` đòi < 2 giây ở phân vị 95 với 50 người đồng thời.
- **Quyết định.** Nguồn chân lý là **Tenant DB**, đọc qua **Redis TTL 30–60 giây**, khoá đệm gồm mã tenant và mã người dùng — một bộ đệm cho cả sáu service, nên xoá ở `org-service` là mọi service thấy ngay. **Xoá mục đệm ngay** ở mọi thao tác đổi quyền hoặc đổi trạng thái tài khoản — `FR-22`, `FR-24`, `FR-25`, `FR-23` (xoá mềm), `FR-79` (ẩn danh), tức sáu điểm cuối `EP-05-19`, `27`, `30`, `31`, `32`, `34` (`07` §1.2). Lối lùi: tắt cache quyền bằng một dòng cấu hình, chấp nhận thêm truy vấn và đo lại `NFR-01`.
- **Hệ quả.** (+) Cửa sổ lệch tối đa bằng TTL — **tính bằng giây, không phải 8 giờ**, và thực tế là tức thì nhờ đường xoá tường minh; giữ được `NFR-01` mà không đánh đổi `NFR-14`; dùng chung hạ tầng đệm với siêu dữ liệu tenant. (−) Phải gọi xoá đệm ở **cả sáu điểm cuối** — quên một chỗ là lỗi khó truy (`RR-16`).

## ADR-20: Mẫu Strategy cho bốn luật chọn người xử lý

- **Bối cảnh.** `NFR-49` đòi thêm **luật chọn thứ 5** mà 0 dòng mã của 4 luật hiện có và 0 dòng mã của 5 cách xác định nhóm ứng viên bị sửa — NFR duy nhất **quy định thẳng cấu trúc mã**.
- **Quyết định.** Mỗi luật chọn (chia đều, cân tải, hàng đợi chung, giao tay) là **một lớp riêng** hiện thực chung một giao diện; Spring gom lại thành `Map<AssignmentRuleType, AssignmentStrategy>`. Năm cách xác định nhóm ứng viên (chiều 1 của `FR-39`) nằm ở **một thành phần tách rời**, chạy trước và độc lập.
- **Hệ quả.** (+) Thêm luật thứ 5 = thêm một tệp và một giá trị liệt kê, đúng phép đo của `NFR-49`; ranh giới hai chiều của `FR-39` hiện thành ranh giới gói; kiểm thử đơn cho từng luật độc lập (§3.6). (−) **Thứ tự bốn giai đoạn của `BR-44` phải nằm ngoài các strategy** — giải nhóm → thay thế uỷ quyền → loại trừ → áp luật chọn; strategy chỉ chịu giai đoạn cuối, đặt nhầm việc vào trong là phá `BR-44`.

## ADR-21: Cấu hình của tenant nằm trong Tenant DB, không mở đường ghi chéo

- **Bối cảnh.** Logo, màu chủ đạo, tên hiển thị và khoá dịch vụ mô hình ngôn ngữ do **Tenant Admin** sửa. Lưu chúng ở bảng `tenants` của Master DB thì phải mở một đường ghi từ phạm vi tenant sang Master DB — một ngoại lệ cho chính nguyên tắc cô lập mà đề tài lấy làm trọng tâm (CH-15).
- **Quyết định.** Bảng **`tenant_settings` trong Tenant DB** (`06` §3.3.10). Master DB chỉ giữ thứ nhà vận hành nền tảng sở hữu: danh sách tenant, thông số định tuyến, hợp đồng, hoá đơn, nhật ký nền tảng.
- **Hệ quả.** (+) **Không tạo ngoại lệ nào cho `RB-01`** — luận điểm cô lập giữ nguyên độ chặt khi bảo vệ; màn hình đăng nhập vẫn lấy được logo vì mã tenant có trên địa chỉ; `tenants.db_password_encrypted` và `tenant_settings.llm_api_key_encrypted` nằm ở hai vùng dữ liệu khác nhau nhưng dùng **chung một khoá giải mã cấp ứng dụng** (`TD-19`). (−) Đọc cấu hình nhận diện phải mở kết nối tenant trước — chấp nhận được vì `TenantFilter` đã mở sẵn.

## ADR-22: Sự kiện xuyên vùng theo khuôn *tenant tự kéo*, không phải việc của bộ định thời

- **Bối cảnh.** Hoá đơn nằm ở Master DB, thông báo trong ứng dụng nằm ở Tenant DB, và giữa hai vùng không đặt khoá ngoại được — ai ghi dòng thông báo hoá đơn vào vùng dữ liệu của tenant (CH-23, `BR-88`)?
- **Quyết định.** **Không ai ghi từ ngoài vào.** Khi Tenant Admin đăng nhập, chính phiên làm việc đó tra Master DB xem có hoá đơn chưa được báo rồi **tự ghi thông báo vào vùng dữ liệu của mình**, chạy **một lần cho mỗi mã thông báo** *(đệm Redis theo `(tenant, sub, iat)`, vì máy chủ không giữ phiên)*; liên kết lưu bằng `notifications.ref_code` **dạng chuỗi** (`02` §5.8). Hiện thực: việc kéo chạy ở `ticket-service` khi phục vụ chuông thông báo — trình duyệt hỏi mỗi 60 giây (`ADR-11`) nên mọi phiên tenant đều đi qua; service đọc hoá đơn chưa báo ở Master DB, chỉ đọc, rồi ghi thông báo vào bảng của chính nó, chống trùng theo số hoá đơn (`05` §9.3).
- **Hệ quả.** (+) **Không mở đường ghi nào từ phạm vi nền tảng vào Tenant DB** (`ADR-01`); dùng lại đúng khuôn của `BR-85`; chạy lại nhiều lần không sinh trùng; không cần sự kiện xuyên service. (−) Thông báo xuất hiện ở **lần truy cập kế tiếp**, không tức thì — thư `MAIL-08` vẫn gửi ngay; thêm một việc chạy trong đường yêu cầu HTTP, phải giữ rất nhẹ và không chặn.

## ADR-23: Apache POI dùng cả hai chiều — ghi báo cáo và đọc tệp nhập liệu

- **Bối cảnh.** `FR-67` cần xuất báo cáo ra tệp bảng tính; `FR-80` (nhập nhân viên hàng loạt) thuộc phạm vi vì thư viện đọc tệp bảng tính đã có sẵn trong ngăn xếp (CH-21).
- **Quyết định.** Một thư viện, hai chiều: ghi bằng `SXSSFWorkbook` theo luồng để không dựng cả bảng tính trong RAM; đọc theo luồng, có giới hạn.
- **Hệ quả.** (+) Không thêm phụ thuộc cho một FR mới; tệp mẫu tải về ở SCR-65 sinh bằng chính thư viện đó nên cột luôn khớp bộ đọc. (−) **Chiều đọc là bề mặt tấn công mới**: tệp `.xlsx` là tệp nén do người ngoài cung cấp — phải tắt giải thực thể ngoài (XXE), đặt trần số dòng và trần tỷ lệ giải nén (`RR-15`, `NFR-19`); phải **kiểm hạn mức gói trước khi tạo bất kỳ tài khoản nào** (`FR-74`), nếu không một tệp 1.000 dòng sẽ tạo được 999 tài khoản rồi mới báo vượt hạn mức.

## ADR-24: Chấp nhận một máy chạy cụm, trong khuôn khổ chỉ tiêu khả dụng đã cam kết

- **Bối cảnh.** Cụm K3s chạy trên một máy, không có dự phòng nóng; `NFR-20` cam kết **≥ 99% khả dụng trong giờ hành chính** (08:00–18:00 ngày làm việc), `NFR-21` cam kết **RPO ≤ 24 giờ, RTO ≤ 4 giờ**.
- **Quyết định.** Giữ một máy chạy cụm và coi ba biện pháp là bắt buộc: **giám sát 5 phút/lần** (UptimeRobot — cũng là cách đo của `NFR-20`); **sao lưu tự động hằng ngày, giữ 7 bản** (`NFR-41`), nên RPO ≤ 24 giờ đạt theo định nghĩa; **quy trình phục hồi đã diễn tập và bấm giờ** dưới 4 giờ, diễn tập ít nhất một lần trước ngày bảo vệ.
- **Hệ quả.** (+) 99% giờ hành chính cho phép gián đoạn **≈ 2 giờ 12 phút/tháng** — một máy luôn bật có giám sát và quy trình phục hồi nằm trong biên độ đó; `NFR-40` (phục hồi khớp 100% số bản ghi) được kiểm trong cùng buổi diễn tập. (−) **Không cam kết khả dụng ngoài giờ hành chính** và không có dự phòng nóng — giới hạn phải nói rõ với Hội đồng; dự phòng nóng tốn tiền hằng tháng, trái `RB-03`.

## ADR-25: Trợ lý ảo viết bằng Python trong `rag-service`, lấy dữ liệu module khác qua API, dùng SDK chính thức, không dùng framework RAG

- **Bối cảnh.**
  - Dự án RAG trước của nhóm (EDURAG) viết phần RAG bằng Python.
  - Năm service còn lại viết bằng Java, nhưng bảng thật của chúng đã khác `06` ở nhiều chỗ, nên đọc thẳng bảng thì lúc nối phải viết lại câu truy vấn.
  - Hợp đồng chắc chắn được giữ là API `07`, vì giao diện cũng gọi chính nó.
  - Spring AI 2.0 và LangChain có sẵn kho véc-tơ, bộ ghép prompt.
- **Quyết định.**
  - **`rag-service`** (`05` §9.1) viết bằng **Python 3.13 + FastAPI** (§3.2.1). Là chính service nhận yêu cầu từ Traefik: tự kiểm mã thông báo, tự kết nối Tenant DB của tenant trong mã thông báo.
  - **Chỉ sở hữu 7 bảng tri thức**. Mọi dữ liệu khác lấy qua API:
    - đơn, mẫu đơn qua API công khai `07`, gửi kèm mã thông báo của người hỏi;
    - hồ sơ quyền, thông số kết nối, hạn mức qua điểm cuối nội bộ ở `rag-service-contract.md`.
  - SDK chính thức `google-genai` cho nhúng và sinh câu trả lời; psycopg 3 + pgvector, SQL viết tay.
  - **Không** LangChain, LlamaIndex hay Spring AI (`rag-decisions.md` RAD-02).
- **Hệ quả.**
  - (+) Không phụ thuộc lược đồ bảng của service khác — nối với service Java thật chỉ đổi biến môi trường.
  - (+) Bốn hàm tra cứu đơn chạy bằng đúng quyền của người hỏi, do service chủ tự kiểm (`BR-75`, `BR-76`).
  - (+) Dùng lại thiết kế EDURAG; thực nghiệm so sánh mô hình chạy cùng ngôn ngữ.
  - (+) Các lớp đồ án phải trình bày — `AuthorizedChunk`, hậu kiểm trích dẫn, bốn hàm tra cứu — nằm trong mã của nhóm, không ẩn sau framework.
  - (−) Hai ngôn ngữ ở backend; năm service Java phải làm thêm khoảng mười điểm cuối nội bộ nhỏ; hợp đồng lệch chỉ lộ lúc chạy (`RR-20`).
  - (−) Hồ sơ quyền đệm 30 giây, không xoá tường minh như `ADR-19`.
  - (−) Nhật ký tenant ghi qua API sau khi lưu, không cùng giao dịch.
  - (−) Tự viết bộ chia đoạn và phần ghép prompt; đổi nhà cung cấp mô hình phải sửa gói `llm/`.

## ADR-26: Hàng đợi đánh chỉ mục là bảng trong Tenant DB, kích hoạt tệp mới trong một giao dịch

- **Bối cảnh.** Đánh chỉ mục một tệp mất từ vài giây tới vài phút; phải thử lại khi dịch vụ nhúng quá tải, không mất việc khi khởi động lại, không chạy trùng, và tệp thay thế không được làm câu trả lời lẫn hai bản (`FR-86`, `BR-98`, `BR-99`).
- **Quyết định.** Mỗi tệp một dòng `knowledge_files` — **chính dòng này là việc trong hàng đợi**. Nhận việc bằng `UPDATE … FOR UPDATE SKIP LOCKED`; luồng nền của `rag-service` đánh thức khi có tệp mới, bộ quét bù chạy mỗi 2 phút; lỗi tạm thời lùi 1 / 5 / 15 phút, tối đa 3 lần. Giai đoạn cuối **kích hoạt trong một giao dịch**: tài liệu trỏ sang tệp mới, tệp cũ bị xoá và đoạn của nó xoá theo khoá ngoại (`02` §5.11). **Không dùng Redpanda** cho việc này.
- **Hệ quả.** (+) Không ghi gì sang Master — việc của tenant mất cùng tenant khi xoá vùng dữ liệu; tiến trình hiển thị được (giai đoạn, lần thử) vì nằm ngay trên dòng tệp; không lúc nào câu trả lời thấy lẫn hai bản. (−) Bộ quét bù phải đi qua mọi tenant có trợ lý, mở bể kết nối lười; thêm ba bảng `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`.

## ADR-27: Lọc quyền ngay trong câu truy vấn véc-tơ, ràng buộc bằng kiểu `AuthorizedChunk`

- **Bối cảnh.** Lọc phạm vi đọc **sau** khi lấy top-k làm hụt kết quả và rò rỉ khi sót một đường mã (`BR-92`, `rag-decisions.md` RAD-08).
- **Quyết định.** Một câu SQL nối đoạn → tệp → tài liệu, giữ đoạn của tệp đang phục vụ, đúng phiên bản chỉ mục, không bị gắn cờ, **thuộc phạm vi người hỏi được đọc** (chuỗi đơn vị tổ tiên, vai trò) — rồi mới xếp hạng. Chỉ hàm truy vấn duy nhất của `PgVectorStore` dựng được kiểu `AuthorizedChunk`; bộ ghép prompt chỉ nhận kiểu này.
- **Hệ quả.** (+) Không hụt kết quả; đổi phạm vi có hiệu lực ngay vì không có bản sao phạm vi nào phải đồng bộ; lập trình viên không thể đưa đoạn chưa lọc vào prompt. (−) Bộ lọc hẹp làm chỉ mục xấp xỉ phải quét nhiều hơn — cơ sở dữ liệu tự chuyển sang tính chính xác trên tập được phép, đo ở `06` §6.4.

## ADR-28: Một lượt gọi mô hình có gọi hàm cho mỗi câu hỏi, không có bước phân loại riêng

- **Bối cảnh.** EDURAG gọi thêm một lượt để phân loại câu hỏi trước khi trả lời — mỗi câu tốn 2 lượt, trong khi gói miễn phí chỉ còn vài trăm lượt mỗi ngày.
- **Quyết định.** Mỗi câu hỏi gọi mô hình **một lượt**, khai báo bốn hàm tra cứu chỉ đọc; mô hình tự chọn tra đơn hay dựa trên đoạn tài liệu đã cấp. Câu chào hỏi nhận diện bằng **mẫu cố định phía máy chủ**, không gọi mô hình, không tính lượt. Không stream; hậu kiểm trích dẫn trên toàn bộ câu trả lời trước khi trả (`CH-27`, `CH-29`, `BR-94`).
- **Hệ quả.** (+) Hạn mức miễn phí dùng được gấp đôi; `BR-94` ép được bằng mã. (−) Người hỏi chờ vài giây không có phản hồi dần; câu hỏi nối tiếp phức tạp có thể truy xuất hụt vì không viết lại câu hỏi bằng mô hình.

## ADR-29: Mô hình nhúng và mô hình trả lời chọn bằng cấu hình; mỗi đoạn ghi phiên bản chỉ mục

- **Bối cảnh.** Hạn mức và mô hình của nhà cung cấp đổi nhanh; véc-tơ của hai mô hình nhúng khác nhau không so được với nhau (`CH-28`).
- **Quyết định.** Hai khoá cấu hình của `rag-service` cho mô hình trả lời và mô hình nhúng — mặc định Flash-Lite và `gemini-embedding-2` @768. Mỗi đoạn ghi `embedding_model`, mỗi tệp ghi `index_version` dạng `gemini-embedding-2@768/c1`; câu hỏi chỉ so với đoạn cùng phiên bản (`BR-97`).
- **Hệ quả.** (+) Đổi mô hình trả lời chỉ sửa cấu hình; SCR-67 báo được tài liệu cần đánh chỉ mục lại. (−) Đổi mô hình nhúng là đánh chỉ mục lại toàn bộ kho, tốn lượt gọi; đổi số chiều còn kéo theo migration kiểu cột.

---

# PHỤ LỤC A — SO SÁNH PHƯƠNG ÁN

## A.1. Ba phương án ngăn xếp

Phụ lục giữ lần so sánh ba phương án khi chọn ngăn xếp. Phương án A sau đó được điều chỉnh theo hạ tầng nhóm dựng — sáu service trên K3s, PostgreSQL thay MySQL (`ADR-02`, `ADR-09`, `ADR-10`) — lý do chọn A vẫn giữ.

Thang điểm 1–5, trọng số ghi trong ngoặc; tổng = Σ điểm × trọng số. Tiêu chí chi phí chấm theo `RB-03`: phương án nào cần tiền mặt hằng tháng đều **không đạt**, bất kể số tiền nhỏ đến đâu.

| | Phương án A — *Monolith Java, tự quản hạ tầng* | Phương án B — *TypeScript toàn tuyến, serverless* | Phương án C — *Monolith Java, PaaS miễn phí* |
|---|---|---|---|
| **Thành phần** | React SPA + Vite · Spring Boot 3 · MySQL 8.4 tự quản · 1 máy ảo, Docker Compose, Caddy | Next.js · NestJS + Prisma trên hàm serverless · PostgreSQL quản lý (Neon) · Vercel | React SPA trên Cloudflare Pages · Spring Boot 3 · MySQL quản lý (Aiven / Clever Cloud) · Render/Koyeb |
| **Chi phí/tháng** | 0đ | 0đ | 0đ |
| Phù hợp kỹ năng hiện có *(25)* | **5** — đúng bộ kỹ năng đang có (`RB-10`) | 2 — NestJS, Prisma, App Router đều mới; PostgreSQL đã bị loại | **5** — như A |
| Đáp ứng technical driver *(25)* | **5** — đủ 42/42 | 2 — vỡ `TD-01`, `TD-02`, `TD-05`, `TD-07` | 2 — vỡ `TD-01`, `TD-05`, `TD-06`, `TD-07` |
| Tốc độ phát triển *(15)* | 4 | 3 | 4 |
| Khả thi trong ngân sách 0đ *(15)* | 4 — phụ thuộc xin được máy ảo always-free | 3 — Neon có ngưỡng ngủ và trần kết nối | **5** — không phải vận hành gì |
| Tài liệu và cộng đồng *(10)* | **5** | 4 | 4 |
| Giá trị khi bảo vệ *(10)* | **5** — mở hai CSDL tenant rời nhau trước Hội đồng (`NT-01`, `NT-02`) | 3 — cô lập bị đẩy xuống dịch vụ ngoài | 3 — khởi tạo tenant chỉ chạy được ở máy cục bộ |
| **Tổng** | **470 / 500** | 260 / 500 | 380 / 500 |
| **Lý do loại** | — | Hàm serverless không giữ được bể kết nối theo tenant (`TD-02`); Prisma sinh client lúc build, ngược chiều với tạo vùng dữ liệu lúc chạy (`TD-01`); không có đĩa bền (`TD-05`); không có tiến trình sống lâu cho bộ định thời (`TD-07`); ba công nghệ mới với nhóm 2 người (`RB-10`) | MySQL quản lý miễn phí không cấp quyền `CREATE DATABASE` (`RB-02`, `TD-01`); ổ đĩa tạm (`RB-04`, `TD-05`); ngủ sau ~15 phút — IPN hết thời gian chờ và bộ định thời không chạy (`RB-05`, `GĐ-02`, `TD-06`, `TD-07`); trần ~10 kết nối nhỏ hơn 10 tenant × 3 (`RB-06`, `NFR-08`) |

## A.2. Ba lựa chọn của phần trợ lý ảo

Chấm theo cùng tiêu chí chi phí của `RB-03`. Phân tích đầy đủ, kèm căn cứ tra cứu, ở `rag-decisions.md` RAD-04 → RAD-06.

| Lựa chọn | Phương án | Kết luận |
|---|---|---|
| **Nơi hiện thực** | **Python, chính là `rag-service`, lấy dữ liệu module khác qua API** | **Chọn** — không phụ thuộc lược đồ bảng của service khác, nối chỉ đổi biến môi trường, dùng lại thiết kế EDURAG (`ADR-25`) |
| | Java trong `rag-service`, đọc thẳng bảng module khác | Loại — bảng thật của các service đã khác `06`, nối phải viết lại câu truy vấn; không dùng lại được mã Python cũ |
| | Dịch vụ Python đứng sau một service Java | Loại — mỗi câu hỏi phải truyền mã tenant, phạm vi quyền, khoá riêng qua mạng; thêm một tiến trình |
| **Kho véc-tơ** | **pgvector trong Tenant DB** | **Chọn** — cô lập có sẵn, một giao dịch, không thêm container (`ADR-13`) |
| | Qdrant tự dựng, collection riêng mỗi tenant | Loại — thêm container ăn RAM, hai kho không chung giao dịch, cô lập thành cơ chế thứ hai phải chứng minh riêng |
| | Bảng véc-tơ chung ở Master DB | Loại — đưa `tenant_id` trở lại, ghi từ phạm vi tenant vào Master |
| | Dịch vụ véc-tơ miễn phí bên ngoài | Loại — thêm một bên nhận dữ liệu doanh nghiệp, có thể ngủ khi nhàn rỗi |
| **Mô hình nhúng** | **`gemini-embedding-2` @768** | **Chọn** — bản ổn định mới nhất, gói miễn phí, 8.192 token đầu vào |
| | `gemini-embedding-001` | Loại — có ngày ngừng hỗ trợ, đầu vào 2.048 token |
| | bge-m3 tự dựng | Chỉ dùng để đo so sánh — tốn RAM và CPU của cụm |
| | multilingual-e5-small trong JVM | Loại — điểm truy xuất tiếng Việt thấp nhất trong các phương án |
| **Đọc PDF quét** | **Không OCR** ở bản Must — báo lỗi rõ ràng | **Chọn** |
| | Gemini đọc trang ảnh | Mức Could — tính vào hạn mức lượt gọi |
| | LlamaParse như EDURAG | Loại — thêm một bên nhận dữ liệu, tính theo tín dụng |

---

**Lịch sử phiên bản:** v1.0 — 07/10/2026 — Phiên bản chốt. · v1.1 — 15/10/2026 — Đồng bộ với hạ tầng `12`: tám service, PostgreSQL 18, Redis, Redpanda, K3s, Cloudflare Tunnel, pgvector; 21/10/2026 — trợ lý ảo ở Giai đoạn 3: mô hình nhúng, SDK chính thức, ADR-13 viết lại, ADR-25 → ADR-29, RR-08 và RR-14 viết lại, §3.10 đối chiếu với PostgreSQL 18, Phụ lục A.2; 28/10/2026 — `rag-service` viết bằng Python và lấy dữ liệu module khác qua API: ADR-25 viết lại, thêm §3.2.1, RR-20, dòng *Nơi hiện thực* ở Phụ lục A.2, bổ sung §3.6, §3.7, §4, RR-01, RR-04, ADR-02, ADR-03, ADR-26, dòng *Dữ liệu kiểm thử* ở §3.2.1; python-multipart ở dòng *Khung ứng dụng* của §3.2.1. 11/11/2026 — §3.1 khớp mã giao diện đang chạy: React Router 7, thư viện chuyển động Motion, sơ đồ tự vẽ thay React Flow + dagre, jsPDF 4; sửa ba chỗ còn nhắc MySQL như hiện trạng; 15/11/2026 — khớp hệ thống đang chạy: mỗi tenant một cụm PostgreSQL riêng do `org-service` tạo (`TD-01`, `TD-04`, `ADR-01`, `ADR-09`, `RR-02`, `RR-18`), sáu service — phần nền tảng ở `org-service`, thông báo ở `ticket-service` (`ADR-02`), thư qua bảng hàng đợi thay Redpanda (`ADR-12`), giới hạn 512 MiB mỗi Pod Java, ảnh `sflow-frontend`. · v1.2 — 16/11/2026 — Thu gọn phạm vi: bỏ báo cáo tăng trưởng tenant, báo cáo thời gian xử lý, màn kiểm chứng cô lập, đề nghị huỷ và xin chuyển việc — `TD-11`, `TD-28` viết lại, `RR-14`, `RR-18` sửa, §3.10 còn 43 bảng; 19/11/2026 — tên miền `sflow.io.vn` do thành viên nhóm tự có, không tính vào ngân sách hạ tầng (§3.3, §3.8.4, §3.8.5); 65 màn hình sau khi cấp mã màn thông báo xử lý dữ liệu cá nhân.

*Hết tài liệu TSD-MTA-01 v1.2.*
