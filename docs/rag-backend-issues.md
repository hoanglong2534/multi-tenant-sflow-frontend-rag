# Việc backend cần làm để nối `rag-service`

| | |
|---|---|
| **Tên tài liệu** | Việc backend cần làm để nối `rag-service` (trợ lý và kho tri thức) |
| **Phiên bản** | v1.17 |
| **Ngày** | 30/11/2026 |
| **Trạng thái** | Draft — gửi nhóm backend |

## Mục lục

1. [Phạm vi và cách soát](#1-phạm-vi-và-cách-soát)
2. [Tóm tắt](#2-tóm-tắt)
3. [Chi tiết từng việc](#3-chi-tiết-từng-việc)
4. [Phía rag-service đã chỉnh](#4-phía-rag-service-đã-chỉnh)
5. [Cách kiểm lại sau khi sửa](#5-cách-kiểm-lại-sau-khi-sửa)

---

## 1. Phạm vi và cách soát

- **`rag-service`** là service Python ở `sflow-rag/` của repo tài liệu. Nó chỉ sở hữu 7 bảng tri thức. Mọi dữ liệu khác (doanh nghiệp, gói, người dùng, quyền, đơn) lấy từ service Java qua API, theo **hợp đồng `docs/rag-service-contract.md`**. Tài liệu này chỉ ghi chỗ backend chưa khớp hợp đồng đó; mỗi việc dẫn mục hợp đồng tương ứng.
- **Backend đối chiếu:** `multi-tenant-sflow-backend-infra`, nhánh `master`, commit **`c712d1d`**. Mọi đường dẫn tệp và số dòng bên dưới tính theo commit này.
- **Cách soát:** đọc mã nguồn controller, service, migration và manifest hạ tầng. Riêng bản deploy `https://sflow.io.vn` chỉ gọi thử các đường công khai ngày 05/11/2026, vì chưa đăng nhập được doanh nghiệp nào (BE-01 ở `docs/qa-backend-issues.md`). Kết quả:
  - `GET /api/t/ai/sessions` → `403 {"code":"MSG-30","message":"Tenant context is missing or invalid"}`. Câu này do `libs/common` của Java trả, tức đường trợ lý đang tới **rag-service Java**, chưa tới `rag-service` Python.
  - `GET /api/t/anphat/auth/login-info` → `401 MSG-16` (BE-01 chưa sửa).
- **Kiểm lại 06/11/2026** với backend nhánh `main` (đổi tên từ `master`), commit **`f9dee1e`**:
  - Chạy lại bộ đối chiếu mọi lời gọi của `rag-service` với controller và luật Traefik của backend: 12 điểm cuối nội bộ vẫn chưa có (RBE-05 → RBE-09); 7 đường API đơn đã có; Traefik vẫn đưa `/api/t/(ai|knowledge)` sang rag-service Java (RBE-01).
  - Bản deploy: đăng nhập doanh nghiệp đã được (BE-01 đã sửa). Các trang Kho tri thức, Trợ lý gọi `/api/t/ai/*`, `/api/t/knowledge/*` nhận `500 MSG-59` từ rag-service Java (BE-48 ở `docs/qa-backend-issues.md`).
  - Cùng ngày, `rag-service` chạy ở máy với backend giả lập và Gemini thật, qua giao diện thật. Toàn bộ chức năng kho tri thức và trợ lý hoạt động đúng tài liệu. Phần `rag-service` đã chỉnh ở mục 4.
- **Kiểm lại 15/11/2026** với backend nhánh `main`, commit **`d2936dc`** (13/11/2026), và bản deploy đang chạy `sflow-rag`:
  - Bộ đối chiếu lời gọi: cả 20 đường `rag-service` gọi (12 điểm cuối nội bộ, 7 đường API đơn, dung lượng tệp đính kèm) đều đã có controller; Traefik đưa `/api/t/(ai|knowledge)` tới `rag-service` giữ nguyên đường dẫn.
  - Đọc mã các điểm cuối nội bộ, lớp kiểm `X-Internal-Token`, migration tenant, tiến trình khởi tạo cụm PostgreSQL của doanh nghiệp.
  - Bản deploy, doanh nghiệp `ptit` (quản trị, trưởng phòng, nhân viên) và một doanh nghiệp QA: bật trợ lý cho gói của `ptit` theo hai cách — sửa tạm gói *Tiêu chuẩn* và đổi `ptit` sang *Gói Chuyên nghiệp* — rồi trả lại như cũ. `rag-service` đọc được thông số chạy nhưng không vào được CSDL của doanh nghiệp (RBE-20), nên tải tài liệu, hỏi đáp, tra cứu đơn **chưa kiểm được trên bản deploy**.
  - Thêm bước vào quy trình luôn lỗi (BE-50 ở `docs/qa-backend-issues.md`) nên không có đơn nào để kiểm bốn hàm tra cứu đơn.
- **Kiểm E2E ngày 18/11/2026 (nhóm backend)** trên `ptit` đã khởi tạo lại:
  - Tài khoản QA có `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY`, tạm bật gói *Chuyên nghiệp*: `GET /api/t/knowledge/documents` 200, `GET /api/t/ai/sessions` 200, tạo phiên 201 — CSDL doanh nghiệp và hai phần mở rộng đã chạy (RBE-20).
  - Câu hỏi thử trả `503 MSG-57`; nhật ký pod cho thấy Google Embedding API trả 400 cho `gemini-embedding-2` vì yêu cầu gửi `task_type` — xem RBE-23.
  - Ảnh `0.1.2` (có bản sửa) dựng và đẩy được nhưng không khởi động vì Secret `GEMINI_API_KEY` là chuỗi giữ chỗ; đã quay về `0.1.0`, pod sẵn sàng. `deployment.yaml` giữ `0.1.0` tới khi có khoá thật.
  - Đã trả `ptit` về gói *Tiêu chuẩn*; vì gói này tắt trợ lý, `/api/t/ai/*`, `/api/t/knowledge/*` trả `403 MSG-31` là đúng.
- **Kiểm lại 19/11/2026** với backend `main` commit `7d6b13f` (18/11/2026) và `79e032c` (19/11/2026, đọc trên GitHub), bản deploy chạy ảnh `2026.11.19.1`:
  - Bộ đối chiếu lời gọi: 20/20 đường `rag-service` gọi đều có controller; Traefik đưa `/api/t/(ai|knowledge)` tới `rag-service` giữ nguyên đường dẫn.
  - Doanh nghiệp `ptit` (BE khởi tạo lại CSDL ngày 18/11, có một đơn `TK-2026-000001`): tạm bật trợ lý ở gói *Tiêu chuẩn*, tải một tài liệu `QA_TEST_`, hỏi sáu câu (tài liệu, ngoài phạm vi, ba câu tra đơn), rồi xoá tài liệu, phiên hỏi đáp và trả gói như cũ. `rag-service` vào được CSDL của doanh nghiệp, tạo đủ bảng tri thức; **mọi lời gọi Gemini trên bản deploy đều lỗi** (RBE-23) nên đánh chỉ mục và hỏi đáp chưa chạy được tới cuối.
- **Quy ước phân loại:**
  - **Chặn**: còn việc này thì trợ lý không chạy được ở bất kỳ màn nào.
  - **Hợp đồng**: thiếu điểm cuối, hoặc phản hồi khác hợp đồng; trợ lý báo *"Không tải được dữ liệu"* ở chức năng dùng tới.
  - **Nhỏ**: không chặn, nên sửa cho khớp.
- Phần quyết định về tên trường: theo quyết định ngày 03/11/2026, kiểu chuẩn là kiểu frontend và tài liệu; backend đổi phản hồi theo đó. `rag-service` **không** tự đọc theo tên trường hiện có của backend.

## 2. Tóm tắt

Khớp hợp đồng: **mã thông báo** (§2.1 — HS256, `sub` là chuỗi id, claim `tenant`, 8 giờ, cùng tên biến `SFLOW_JWT_SECRET_BASE64`) và **khuôn bốn khoá** (§3.2). Mọi phần khác chưa có hoặc lệch.

| Mã | Mức độ | Loại | Nội dung | Hợp đồng | Kiểm lại |
|---|---|---|---|---|---|
| RBE-01 | Critical | Chặn | Traefik viết lại `/api/t/(ai\|knowledge)` sang `/api/assistant` và đưa tới rag-service Java | §8 | **Đã hết** |
| RBE-02 | Critical | Chặn | Mỗi tenant một schema trong một CSDL `sflow`, không phải mỗi tenant một CSDL; bảng tenant trùng tên ở schema `public` có thể bị đọc nhầm | §5.1.1, §7 | **Đã hết** |
| RBE-03 | Critical | Chặn | Migration của backend tạo trước các bảng tri thức trùng tên, khác cấu trúc | §1, §7 | **Đã hết** |
| RBE-04 | Critical | Chặn | Chưa có `SFLOW_APP_AES_KEY_BASE64`, `SFLOW_INTERNAL_TOKEN`; chưa có lớp kiểm `X-Internal-Token` cho `/internal/**` | §2.2, §2.3, §3.1 | **Đã hết** |
| RBE-05 | Critical | Chặn | Chưa có thông số chạy của tenant `GET /internal/tenants/{mã}/runtime` | §5.1.1 | **Đã hết** |
| RBE-06 | Critical | Chặn | Chưa có hồ sơ quyền `GET /internal/users/me/access-profile` | §5.2.1 | **Đã hết** |
| RBE-07 | High | Hợp đồng | Chưa có 4 điểm cuối nền tảng còn lại (danh sách tenant có trợ lý, giữ chỗ / hoàn lượt hỏi, số đoạn tri thức, mức dùng tháng) | §5.1.2 → §5.1.5 | **Đã hết** (21/11) |
| RBE-08 | High | Hợp đồng | Chưa có `directory`, khoá mô hình riêng, ghi nhật ký tenant | §5.2.2 → §5.2.4 | **Đã hết** (21/11) |
| RBE-09 | High | Hợp đồng | Chưa có dung lượng tệp đính kèm `GET /internal/storage/ticket-attachments`; bảng thiếu cột dung lượng | §5.3.1 | **Đã hết** |
| RBE-10 | High | Hợp đồng | Master DB thiếu cột, bảng mà các điểm cuối trên cần | §5.1 | **Đã hết** |
| RBE-11 | High | Hợp đồng | API đơn trả hàng SQL phẳng, thiếu trường bốn hàm tra cứu đơn đọc | §4 | **Đã hết** (23/11) — chi tiết đơn có `form.category`; tài liệu liên quan theo đơn trả 200 |
| RBE-12 | High | Hợp đồng | API đơn bỏ qua `status` lặp, `sort`, `departmentId` | §4 | **Đã hết** |
| RBE-13 | High | Hợp đồng | Cấu trúc mẫu đơn trả `name`, thiếu `formCode`, `category` | §4 | **Đã hết** |
| RBE-14 | Medium | Hợp đồng | Chưa có danh mục quyền seed, vai trò quản trị không có `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY`; thiếu `position_roles` | §5.2.1 | **Đã hết** (BE kiểm) |
| RBE-15 | Medium | Hợp đồng | Chưa có platform-service — cần chốt các điểm cuối nền tảng đặt ở service nào | §8, §9 | **Đã chốt** |
| RBE-16 | Medium | Hợp đồng | Service Java chưa gọi 3 điểm cuối nội bộ của `rag-service` (xuất, ẩn danh dữ liệu cá nhân, dung lượng tệp tri thức) | §6.2 | **Đã hết** (26/11) — bản xuất dữ liệu cá nhân có khối `assistant` |
| RBE-17 | Low | Nhỏ | `error.fields` bị bỏ khi rỗng, hợp đồng cần luôn là mảng | §3.2 | **Đã hết** |
| RBE-18 | Low | Nhỏ | Không sinh, không ghi `X-Request-Id` — không lần theo được một yêu cầu đi qua nhiều service | §3.3 | **Đã hết** phía backend (21/11) — ảnh `rag-service` đang chạy chưa trả, xem RBE-25 |
| RBE-19 | High | Hợp đồng | `GET /api/tickets/related` luôn trả 500 — trợ lý không tra được chi tiết đơn theo mã cho người không có quyền xem mọi đơn | §4 | **Đã hết** |
| RBE-20 | Critical | Chặn | CSDL riêng của doanh nghiệp thiếu phần mở rộng `vector`, `unaccent` — mọi yêu cầu trợ lý trả `503 MSG-51` | §7 | **Đã hết** |
| RBE-21 | Medium | Hợp đồng | Mã đơn `TK-<năm>-<6 chữ số>` không theo định dạng tài liệu — hàm xem chi tiết đơn của trợ lý luôn báo không tìm thấy | §4 | Còn (28/11) — hỏi theo mã đơn vẫn `500 MSG-59`: mọi danh sách đơn kèm `q` vẫn 500 sau bản sửa 27/11 (BE-108) · **Chặn backend đã gỡ 29/11** — BE-108 deploy trong `ticket-service:2026.11.29.befix1`, năm danh sách kèm `q` trên prod đều `200`, tra đúng mã đơn trả đúng 1 dòng. Chưa hỏi lại trợ lý bằng mã đơn thật nên **chưa đóng** · **Đã hết (30/11)** — nhân viên hỏi mã đơn của mình, trưởng phòng hỏi mã đơn của nhân viên đều trả đúng bước, người giữ bước, hạn; nhân viên phòng khác hỏi cùng mã nhận "Không tìm thấy đơn phù hợp" |
| RBE-22 | High | Hợp đồng | `79e032c`: kustomization và `release.sh` trỏ `rag-service.yaml`, `rag-service-secrets.env.example` chưa đưa vào repo; Service `rag-service` bị gỡ | §8 | Đã hết (21/11, `02386e3`) |
| RBE-23 | Critical | Chặn | `rag-service` trên bản deploy không gọi được Gemini — `gemini-embedding-2` từ chối `task_type` (400), Secret `GEMINI_API_KEY` là chuỗi giữ chỗ | §2 | Đã hết (21/11) |
| RBE-24 | High | Hợp đồng | Hồ sơ quyền của người hỏi thiếu vai trò lấy từ chức danh — tài liệu phạm vi vai trò không tới đúng người | §5.2.1 | **Không phải lỗi backend** (23/11) — 28/11 trưởng phòng chỉ có vai qua chức danh hỏi ba lần đều có nguồn, nhân viên khác vai bị từ chối |
| RBE-25 | Medium | Triển khai | Ảnh `rag-service` trên bản deploy chưa gồm các bản sửa của phía trợ lý (mã tương quan, giới hạn cỡ tải lên, ngưỡng có căn cứ) | §8 | **Đã hết** (23/11) — ảnh `2026.11.21.1` trả lại `X-Request-Id` |
| RBE-26 | Medium | Triển khai | Ảnh `rag-service` trên bản deploy chưa gồm hai bản sửa mới của phía trợ lý (bỏ đuôi tên tài liệu khi nhúng, mã tương quan ở phản hồi 500) | §8 | Còn (28/11) — phản hồi `500` của trợ lý không kèm `X-Request-Id` (bản sửa `c38fe0e` chưa có trong ảnh) · 29/11: ảnh mới cần gồm thêm `0a0aba7` (khoá hết hạn mức ngày → báo giờ mở lại, đánh chỉ mục chờ đúng mốc) · **Còn (giữ 29/11)** — ảnh prod vẫn `2026.11.26.befix1`; bản sửa `c38fe0e` / `10ea21f` có trong mã nhưng nằm ngoài phạm vi đợt deploy 29/11, chưa dựng/push/deploy · **Còn (30/11)** — chưa có đợt dựng ảnh mới; ảnh mới cần gồm thêm `c8212e3` (câu "đơn nào đang chờ duyệt" không còn bị hiểu thành việc chờ mình duyệt) · **Đã hết (30/11, chiều)** — ảnh dựng lại: phản hồi `500` có `X-Request-Id`, câu "đơn nào đang chờ duyệt" trả đúng đơn người hỏi đã gửi |

**Kiểm lại 06/11/2026 (`f9dee1e`):**
- **Vẫn còn:** RBE-01, RBE-02 (`TenantSchemaDataSource` vẫn đặt `search_path`), RBE-03 (`db/tenant/V1__tenant_schema.sql` vẫn tạo bảng tri thức), RBE-05 → RBE-09.
- **Xong một phần:** RBE-04 — đã có `SFLOW_APP_AES_KEY_BASE64` ở `infra/apps/backend-deployments.yaml:55` và `backend-secrets.env.example`. Vẫn thiếu `SFLOW_INTERNAL_TOKEN` và lớp kiểm `X-Internal-Token` cho `/internal/**`.
- **Chưa kiểm lại chi tiết:** RBE-10 → RBE-18. Bảy commit từ `c712d1d` chạm hợp đồng tổ chức, quy trình, mẫu đơn. Soát lại khi doanh nghiệp có dữ liệu (BE-37, BE-38 chặn việc tạo dữ liệu).
- **Mới:** RBE-19.

**Kiểm lại 28/11/2026 (bản deploy chạy ảnh backend dựng 27/11; `rag-service` `2026.11.26.befix1`; mã đọc ở `master` `24c7812`):**
- **Bộ đối chiếu lời gọi:** mọi đường `rag-service` gọi sang service Java đều có controller và luật Traefik ở `24c7812` — 0 chỗ thiếu.
- **Giữ đạt:** RBE-11 (tài liệu liên quan theo đơn `200`), RBE-16 (xuất dữ liệu cá nhân `200`, có khối `assistant`), RBE-25 (`X-Request-Id` gửi lên được trả lại). RBE-24 như 23/11: tài liệu phạm vi vai *Trưởng phòng* — trưởng phòng chỉ có vai qua chức danh hỏi ba lần đều trả lời có nguồn; nhân viên khác vai bị từ chối `MSG-123`.
- **Hàm danh sách đơn đúng:** *đơn của tôi* (đang chờ duyệt, đã gửi) ba lần ở hai phiên đều đúng mã; *đơn của đơn vị* (trưởng phòng) trả lời đúng. Một lần *đơn của tôi* trả `500` ngay sau câu tra theo mã bị lỗi, hỏi lại ba lần không lặp lại; một lần `503 MSG-57` khi hỏi dồn nhiều câu trong một phút (hạn mức phút của mô hình).
- **Còn:** RBE-21 — nhân viên hỏi "Đơn QA-TEST-1812-202611-0001 đang ở bước nào?", trưởng phòng hỏi trạng thái đơn của nhân viên đều `500 MSG-59`. Gọi thẳng `GET /api/t/tickets/related?q=<mã đơn>` cũng `500` — bản sửa BE-108 ngày 27/11 chưa chạy được trên PostgreSQL (xem BE-108 ở `docs/qa-backend-issues.md`).
- **Còn:** RBE-26 — các phản hồi `500` ở trên **không** có `X-Request-Id`; ảnh đang chạy chưa gồm `c38fe0e` (và `10ea21f`).
- **Bộ kiểm hợp đồng:** chạy với BE giả lập 49/49 đạt; chưa chạy được với service Java thật vì máy kiểm không có cổng vào cụm (`kubectl port-forward`) và mã nội bộ.

**Rà soát mã 29/11/2026 (chỉ đọc Git/mã nguồn, không phải hỏi lại trợ lý trên bản deploy):**

- **RBE-21 vẫn còn, phía BE chưa fix mới:** nhánh prod `master` của `multi-tenant-sflow-backend-infra` vẫn ở `24c7812` (refs local `origin/master` cùng mốc), không có commit nào sau đợt QA 28/11. `TicketApplicationService.searchFilter()` vẫn dùng `lower(function('concat', t.data, '')) like …` — bản vá BE-108 ngày 27/11 chỉ đạt trên H2, vẫn trả `500` trên PostgreSQL. Phía `rag-service` đã có `95fffb2` nhận khuôn mã có gạch nối / bắt đầu bằng chữ số, nhưng không tự hết khi API danh sách đơn của backend vẫn lỗi. Máy kiểm không fetch được GitHub private (thiếu credential), cần backend xác nhận lại remote.
- **RBE-26 vẫn còn:** ảnh prod hiện vẫn là `hoanglong2534/sflow-rag-service:2026.11.26.befix1`; `c38fe0e` (trả `X-Request-Id` ở phản hồi `500`) và `10ea21f` (bỏ đuôi tên tài liệu khi nhúng) đã có trong nhánh `main` của repo product từ 25–26/11 nhưng chưa được dựng/push/deploy thành ảnh mới. Bản giao diện dựng lại ngày 29/11 (`hoanglong2534/sflow-frontend:2026.11.29.prod1`) **không** thay ảnh `rag-service`.
- Cần làm tiếp: BE vá/deploy BE-108 rồi QA hỏi lại theo mã đơn thật; dựng/push/deploy ảnh `rag-service` mới (sau đó đánh chỉ mục lại tài liệu cũ) rồi gây một lỗi `500` để kiểm `X-Request-Id`. Chưa đóng RBE-21 / RBE-26.

**Cập nhật sau deploy 29/11/2026:** `ticket-service:2026.11.29.befix1` đã lên prod với bản sửa BE-108 (`lower(cast(t.data as string))`); gọi thẳng năm danh sách `/api/t/tickets`, `/mine`, `/assigned`, `/related`, `/department` kèm `q` đều `200`, và `q=<mã đơn thật>` trả đúng 1 dòng. **Chặn backend cho RBE-21 đã gỡ** — QA cần hỏi lại trợ lý bằng mã đơn thật trước khi đóng. `rag-service` không đổi, vẫn `hoanglong2534/sflow-rag-service:2026.11.26.befix1`: **RBE-26 còn**, bản sửa `c38fe0e` / `10ea21f` chưa vào ảnh; sau khi dựng ảnh mới cần đánh chỉ mục lại tài liệu cũ và gây một lỗi `500` để kiểm `X-Request-Id`. Các service khác (`auth`/`form`/`workflow` `2026.11.27.befix2`, `org-service` `2026.11.29.befix1`, frontend `2026.11.29.prod3`) đã rollout xong, mọi pod `Ready`.

**Kiểm lại 26/11/2026 (bản deploy, nhánh `master` tới `1d4bd3f`, `ptit` ở gói *Chuyên nghiệp*):**
- **Đã hết:** RBE-16 — `GET /api/t/users/{id}/personal-data` `200`, có khối `assistant` lấy từ `rag-service` (BE-92 hết).
- **Giữ đạt:** RBE-11 (tài liệu liên quan theo đơn `200`), RBE-25 (`X-Request-Id` gửi lên được trả lại). Bộ đối chiếu lời gọi với mã `master` `1f5c63e`: mọi đường `rag-service` gọi đều có controller và luật Traefik, 0 chỗ thiếu.
- **RBE-24 — giữ kết luận 23/11:** tài liệu phạm vi vai *Trưởng phòng*: trưởng phòng chỉ có vai qua chức danh hỏi ba lần đều trả lời có nguồn; nhân viên khác vai bị từ chối `MSG-123`.
- **Còn:** RBE-21 — nhân viên, trưởng phòng hỏi theo mã đơn (`QA-TEST-2308-202611-0001`, `…-0002`) đều `500 MSG-59`, vì mọi danh sách đơn kèm `q` vẫn 500 (BE-108). Ba hàm danh sách chạy đúng: *đơn của tôi* (đang chờ, đã gửi, bị từ chối gần nhất), *đơn của đơn vị* (trưởng phòng — 6 đơn đang chờ, đúng mã).
- **Mới:** RBE-26 (ảnh `rag-service` cần dựng lại).

**Cập nhật deploy backend 27/11/2026 — chưa kiểm lại phía trợ lý:**
- **Hết chặn phía backend cho RBE-21:** `ticket-service` ảnh `2026.11.27.befix2` đã đổi `searchFilter()` sang `lower(function('concat', t.data, ''))`; Hibernate sinh SQL `concat(...)` trên PostgreSQL, không còn lỗi `jsonb || ''`. BE-108 đã có ca hồi quy trong `TicketApplicationServiceJpaIntegrationTest` (chạy H2), toàn reactor 115 tests / 0 fail. Cần QA hỏi lại trợ lý bằng mã đơn thật trên bản deploy trước khi đóng RBE-21 — **chưa có kết quả hỏi đáp 27/11**.
- **RBE-16 giữ đạt:** `org-service` `2026.11.27.befix4` deploy xong (cùng đợt sửa BE-06/17/18/78/103/111/116); phần gọi `rag-service` khi xuất / ẩn danh dữ liệu cá nhân không đổi. RBE-26 không bị ảnh hưởng bởi đợt deploy này.
- **RBE-26 vẫn còn:** không dựng lại ảnh `rag-service` trong đợt 27/11. Pod đang chạy `hoanglong2534/sflow-rag-service:2026.11.26.befix1`; manifest `infra/apps/rag-service.yaml` trong repo backend vẫn ghi `ghcr.io/doan/sflow-rag-service:2026.11.21.1`. Commit `10ea21f` (bỏ đuôi tên tài liệu lúc nhúng) và `c38fe0e` (`X-Request-Id` ở phản hồi 500) cần được xác nhận có trong ảnh, nếu chưa thì dựng/push/deploy lại rồi **đánh chỉ mục lại tài liệu cũ**. Không đụng secret hay `.github/`.
- **Kiểm lại khi có ảnh mới:** (1) hỏi theo mã đơn thật — trả đúng đơn (RBE-21); (2) gây một lỗi 500 của trợ lý — phản hồi có `X-Request-Id`, log ghi cùng mã (RBE-26); (3) hỏi câu sát ngưỡng của trưởng phòng chỉ có vai qua chức danh — trả lời có trích dẫn sau khi đánh chỉ mục lại (phần còn của RBE-24 / RBE-26).

**Kiểm lại 25/11/2026 (bản deploy có hành vi nhánh `master`, `ptit` ở gói *Chuyên nghiệp*):**
- **Giữ đạt:** RBE-11 (tài liệu liên quan theo đơn `200`), RBE-25 (gửi `X-Request-Id` nhận lại đúng giá trị). RBE-24 như ngày 23/11 — trưởng phòng chỉ có vai qua chức danh bị từ chối do điểm tương đồng sát ngưỡng, không phải lỗi backend.
- **Còn, đổi nguyên nhân:** RBE-21 — mã đơn đã đúng khuôn; tra theo mã lỗi vì mọi danh sách đơn kèm `q` trả 500 (BE-108 ở `docs/qa-backend-issues.md`).
- **Còn một phần:** RBE-16 — xuất dữ liệu cá nhân vẫn `500` trước khi tới phần trợ lý (BE-92).

**Cập nhật sửa lỗi 25/11/2026 — local, chưa deploy / chưa dựng ảnh:**
- **Phía backend Java** (working tree của `master`, `mvn -q test` toàn reactor đạt): BE-108 đã cho `q` tìm theo mã đơn, id và tiêu đề trong `t.data` (dùng `concat(t.data,'')` để không ép `jsonb → varchar` trực tiếp trên PostgreSQL); BE-92 đã xuất dữ liệu cá nhân với các trường null. Vì vậy **RBE-21 và RBE-16 đã có sửa trong mã**, nhưng bản deploy vẫn là `912ad4c`: chưa đóng, cần deploy rồi gọi lại hai ca dưới đây. Chi tiết ở `docs/qa-backend-issues.md` §2.1.7.
- **Phía `rag-service`:** commit `10ea21f` bỏ phần ghi chú trong ngoặc và ngày tháng khỏi tên tài liệu khi ghép vào chữ nhúng (tên hiển thị và trích dẫn giữ nguyên) — xử lý nguyên nhân RBE-24 đã xác định ngày 23/11, không đòi backend đổi gì. Commit này mới nằm ở repo product, **chưa có trong ảnh deploy**; cần dựng lại ảnh trợ lý rồi hỏi lại câu sát ngưỡng của trưởng phòng (vai lấy từ chức danh).
- **Kiểm lại sau deploy (bắt buộc trước khi đóng):** (1) hỏi trợ lý bằng mã đơn thật vừa tạo — phải trả đúng đơn, không còn "Không tìm thấy đơn phù hợp" (RBE-21); (2) xuất dữ liệu cá nhân của nhân viên có giới tính/ngày sinh/phòng ban/chức danh để trống — phản hồi 200 và có phần dữ liệu tri thức của `rag-service` (RBE-16); (3) trưởng phòng chỉ có vai qua chức danh hỏi câu *"Thưởng cuối năm được tính như thế nào?"* với tệp *Quy chế lương thưởng* phạm vi vai — phải trả lời có trích dẫn sau khi ảnh `10ea21f` lên (RBE-24).

**Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy, `ptit` ở gói *Chuyên nghiệp* có trợ lý):**
- **Đã hết:** RBE-11 (`GET /api/t/ai/related-documents?ticketId=` trả 200), RBE-25 (gửi `X-Request-Id: qa-test-23-1` tới `/api/t/ai/sessions` nhận lại đúng giá trị; mọi phản hồi khác có mã tự sinh).
- **Không phải lỗi backend:** RBE-24 — đối chứng trên bản deploy cho thấy trưởng phòng chỉ có vai qua chức danh đọc được tài liệu phạm vi vai, nhân viên khác vai bị từ chối đúng; lần từ chối ngày 21/11 do điểm tương đồng sát ngưỡng (chi tiết ở mục RBE-24).
- **Hết phía backend theo mã, chưa hỏi được:** RBE-21 — mã đơn mới đúng khuôn, nhưng gửi đơn đang 500 (BE-97 ở `docs/qa-backend-issues.md`).
- **Còn một phần:** RBE-16 — `org-service` đã gọi `rag-service` khi xuất và khi ẩn danh (ẩn danh lỗi thì ghi `RAG_ANONYMIZE_PENDING` vào nhật ký để chạy lại); nhưng xuất dữ liệu cá nhân trả 500 trước khi tới phần trợ lý (BE-92).

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):**
- **Đã hết:** RBE-07 (giữ chỗ / hoàn lượt hỏi — lượt lỗi `503` được hoàn, số đoạn tri thức, mức dùng tháng), RBE-08 (khoá mô hình riêng thử / lưu / xoá, nhật ký `LLM_KEY_CHANGE`). Xác nhận lại đạt: RBE-01 → RBE-06, RBE-09, RBE-10, RBE-12 → RBE-14, RBE-17, RBE-19, RBE-20, RBE-22, RBE-23.
- **Còn:** RBE-11 (tài liệu liên quan ở chi tiết đơn `500` với mọi đơn), RBE-16 (xuất dữ liệu cá nhân không có phần trợ lý), RBE-21.
- **Mới:** RBE-24 (vai trò lấy từ chức danh không vào hồ sơ quyền), RBE-25 (ảnh `rag-service` trên bản deploy là bản cũ).

**Kiểm lại 21/11/2026 (`02386e3`, `9a9bf00`, `d6c591c`, bản deploy):**
- **Đã hết:** RBE-22 (đã có `rag-service.yaml` gồm Deployment, Service cổng 8086, ConfigMap, PVC; có `rag-service-secrets.env.example`; `deploy.sh` thay cả hai thẻ ảnh), RBE-23 (khoá Gemini thật đã đặt, ảnh mới đã triển khai — tài liệu thử đánh chỉ mục xong, câu hỏi tài liệu trả lời kèm trích dẫn).
- **Còn:** RBE-21 — hai câu hỏi theo mã `TK-2026-000001` đều được trả lời "Không tìm thấy đơn phù hợp.".

**Kiểm lại 19/11/2026 (`7d6b13f`, `79e032c`):**
- **Đã hết:** RBE-03, RBE-05, RBE-06, RBE-09, RBE-13, RBE-14, RBE-20 (cùng chín việc đã hết từ 15/11).
- **Còn một phần:** RBE-11 — chi tiết đơn thiếu `form.category`, khối *Tài liệu liên quan* ở trang chi tiết đơn trả 500 (kiểm đợt 2 cùng ngày).
- **Đã hết phần gọi được:** RBE-07 (giữ chỗ / hoàn lượt hỏi, mức dùng tháng), RBE-08 (`directory`). Đặt số đoạn tri thức, khoá mô hình riêng, ghi nhật ký doanh nghiệp chưa gọi tới vì đánh chỉ mục dừng ở bước nhúng (RBE-23).
- **Chưa kiểm:** RBE-16.
- **Mới:** RBE-21 (định dạng mã đơn), RBE-22 (manifest `rag-service` của repo backend), RBE-23 — **chặn** toàn bộ hỏi đáp và đánh chỉ mục trên bản deploy.

**Kiểm lại 15/11/2026 (`d2936dc`):**
- **Đã hết:** RBE-01, RBE-02, RBE-04, RBE-10, RBE-12, RBE-15 (chốt đặt ở org-service), RBE-17, RBE-18, RBE-19.
- **Đã hết trong mã, chưa gọi thật được** (chờ RBE-20): RBE-03, RBE-06, RBE-07, RBE-08, RBE-09, RBE-16.
- **Đã sửa trong mã, chưa kiểm được** (chờ BE-50 — chưa có đơn): RBE-11, RBE-13.
- **Còn một phần:** RBE-05 (không xoá khoá đệm runtime khi đổi gói; chọn kỳ hợp đồng tương lai — BE-51), RBE-14 (kiểm quyền ở service Java bỏ qua vai trò theo chức danh — BE-49).
- **Mới:** RBE-20 — chặn toàn bộ trợ lý trên bản deploy.

## 3. Chi tiết từng việc

### RBE-01 — Đường trợ lý đi nhầm tới rag-service Java · Critical · Chặn

**Hợp đồng §8, `07` §1.14:** `PathRegexp(^/api/t/(ai|knowledge)(/|$))` → `rag-service:8086`, **giữ nguyên đường dẫn**.

**Đang làm:**
- `infra/apps/backend-ingress-route.yaml:10-17`: middleware `legacy-tenant-assistant-path` viết `^/api/t/(knowledge|ai)` thành `/api/assistant/$1$2`.
- `infra/apps/backend-ingress-route.yaml:69-75`: luật trên đưa tới `rag-service:8086`.
- `infra/apps/backend-ingress-route.yaml:96-105`: thêm hai luật `/api/assistant`, `/api/t/assistant`.
- `infra/apps/backend-deployments.yaml:170-200`: Deployment `rag-service` chạy ảnh Java `ghcr.io/doan/sflow-rag-service:0.0.1` (mã ở `services/rag-service/`).

**Cần làm:**
1. Bỏ middleware `legacy-tenant-assistant-path` khỏi luật `/api/t/(knowledge|ai)`; bỏ hai luật `/api/assistant`, `/api/t/assistant`.
2. Thay Deployment `rag-service` Java bằng manifest ở `sflow-rag/deploy/k8s/` (cùng tên Service `rag-service`, cổng 8086, namespace `sflow-app`). Hướng dẫn dựng ảnh và tạo Secret ở `sflow-rag/deploy/k8s/README.md`.
3. Gỡ `services/rag-service/` khỏi bản dựng (`pom.xml:20`, `infra/apps/build-images.sh:14`).

**Kiểm:** `curl https://sflow.io.vn/api/t/ai/sessions` (không mã thông báo) trả `401 MSG-16` với `message` tiếng Việt của `rag-service`, không còn câu *"Tenant context is missing"*.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — luật Traefik đưa `/api/t/(ai|knowledge)` tới `rag-service:8086` giữ nguyên đường dẫn; hai luật `/api/assistant` đã bỏ; `services/rag-service/` Java đã gỡ khỏi mã và `build-images.sh`. `curl https://sflow.io.vn/api/t/ai/sessions` không mã thông báo trả `401 MSG-16` câu tiếng Việt của `sflow-rag`; với mã thông báo của `ptit` (gói tắt trợ lý) trả `403 MSG-31` — tức `sflow-rag` đã đọc được thông số chạy.

### RBE-02 — Mỗi tenant một schema thay vì mỗi tenant một CSDL · Critical · Chặn

**Hợp đồng §5.1.1, §7, `12` §6.2, `03` ADR-01:** mỗi tenant một CSDL PostgreSQL riêng, một tài khoản riêng chỉ kết nối được CSDL của mình (`REVOKE CONNECT … FROM PUBLIC`). Điểm cuối runtime trả `host`, `port`, `dbName`, `dbUser`, `dbPasswordEncrypted` của đúng CSDL đó.

**Đang làm:**
- `libs/common/src/main/java/com/doan/sflow/tenancy/TenantSchemaDataSource.java:43`: `SET search_path TO "tenant_<mã>", public` trên **một** bể chung.
- `infra/apps/backend-config.yaml:6`: một CSDL `sflow`; `SFLOW_TENANCY_SCHEMA_PREFIX: tenant_`.
- Master DB là schema `public` của chính CSDL đó.
- Tài khoản CSDL theo service (`sflow_rag_app`, `sflow_ticket_app`…), không theo tenant (`infra/apps/backend-secrets.env.example`).

**Rủi ro cô lập hiện tại:** Flyway của từng service chạy trên CSDL chung, schema mặc định `public`, và tạo **bảng của tenant** ở đó — `services/org-service/src/main/resources/db/migration/V1__init_org.sql` (`departments`, `positions`, `users`, `roles`, `role_permissions`, `user_roles`…), `services/ticket-service/.../V1__init_ticket.sql` (`tickets`, `ticket_steps`…), `services/rag-service/.../V1__init_rag.sql`. Mỗi kết nối lại đặt `search_path TO tenant_<mã>, public` (`TenantSchemaDataSource.java:43`). Schema của tenant thiếu bảng nào (khởi tạo dở, migration tenant chưa chạy tới) thì truy vấn **rơi xuống bảng chung ở `public`** mà không báo lỗi — dữ liệu ghi vào đó mọi tenant cùng thấy.

**Vì sao chặn:** `rag-service` mở bể kết nối theo thông số CSDL của từng tenant và tạo bảng, chỉ mục HNSW, cấu hình tìm toàn văn `sflow_vi`, khoá tư vấn ở **mức CSDL**. Chạy chung một CSDL thì tenant thứ hai bỏ qua bước tạo `sflow_vi` (đã có ở schema của tenant đầu) rồi lỗi khi tìm, và ranh giới cô lập không còn là CSDL.

**Cần làm** (việc (3) đã gửi trước đây, `12` §6.2):
1. Khởi tạo tenant: `CREATE ROLE tenant_<mã>_app LOGIN PASSWORD …` + `CREATE DATABASE tenant_<mã> OWNER tenant_<mã>_app` + `REVOKE CONNECT ON DATABASE … FROM PUBLIC` + `GRANT CONNECT … TO tenant_<mã>_app`. Tài khoản tenant phải **tạo được bảng, chỉ mục, cấu hình tìm kiếm toàn văn** trong schema `public` của CSDL mình — là chủ CSDL như trên, hoặc `GRANT CREATE ON SCHEMA public` (hợp đồng §7 dòng 3): `rag-service` tự tạo 7 bảng tri thức bằng chính tài khoản này.
2. Lưu mật khẩu đã mã hoá AES-256-GCM (RBE-04) ở Master `tenants.db_password_encrypted`, cùng `db_host`, `db_port`, `db_name`, `db_user`.
3. Bộ định tuyến nguồn dữ liệu của service Java chọn bể theo tenant thay vì đặt `search_path`.
4. Bỏ DDL bảng tenant khỏi migration riêng của từng service (chỉ giữ bảng của Master DB ở platform-service) — bảng tenant chỉ tạo bằng nhánh migration tenant trong CSDL của tenant.

**Kiểm:** `psql -U tenant_a_app -d tenant_b` bị từ chối; runtime của hai tenant trả hai `dbName` khác nhau.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — mỗi doanh nghiệp một cụm CloudNativePG riêng trong namespace `tenant-<mã>` (`ptit-rw.tenant-ptit.svc.cluster.local`, CSDL `tenant`, tài khoản chủ `tenant_ptit_app`); `SFLOW_DATABASE_PER_TENANT: "true"`. Trang kiểm chứng cô lập còn so theo schema — BE-53 ở `docs/qa-backend-issues.md`.

### RBE-03 — Migration backend tạo trước các bảng tri thức · Critical · Chặn

**Hợp đồng §1 điểm 2, §7 dòng 4:** service Java **không tạo, không sửa** 7 bảng `knowledge_documents`, `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`, `chat_sessions`, `chat_messages`, `llm_usage_logs`, bảng `rag_schema_version` và cấu hình tìm kiếm toàn văn `sflow_vi` — `rag-service` tự tạo và nâng cấp. Khi chép DDL tenant ở `06` §11.2 vào migration tenant, bỏ phần cấu hình `sflow_vi`, các bảng `knowledge_*`, `chat_*`, `llm_usage_logs` cùng chỉ mục và khoá ngoại của chúng (hợp đồng §7).

**Đang làm:**
- `libs/common/src/main/resources/db/tenant/V1__tenant_schema.sql:22-27`: tạo `knowledge_documents` (tệp lưu `file_content BYTEA`, `scope TEXT`, trạng thái `PENDING/INDEXED/FAILED`), `knowledge_chunks`, `assistant_configs`, `chat_sessions`, `chat_messages`.
- `V4__assistant_contract_fields.sql:1-7`: sửa ba bảng trên.
- `V5__assistant_processing_and_links.sql:1-31`: tạo `knowledge_processing_runs`, `knowledge_document_links` (không có trong thiết kế `06`).
- `V6__service_runtime_privileges.sql:53`: cấp quyền trên các bảng trên.
- `services/rag-service/src/main/resources/db/migration/V1__init_rag.sql`, `V2…`, `V3…`: lặp lại các bảng đó.

**Vì sao chặn:** gặp bảng trùng tên mà khác cấu trúc, `rag-service` dừng ở lần chạm đầu và trả `503 MSG-51` cho mọi yêu cầu trợ lý của tenant đó. Nhật ký kỹ thuật ghi *"CSDL đã có bảng [...] do service khác tạo"*.

**Cần làm:**
1. Bỏ khỏi migration tenant: dòng 22-27 của V1 (giữ `CREATE EXTENSION` thì chuyển sang RBE-02 / §7), toàn bộ V4, V5, phần tri thức của V6 dòng 53.
2. Bỏ thư mục migration của rag-service Java (cùng RBE-01).
3. Trên các CSDL dev đã chạy, xoá các bảng này (`DROP TABLE … CASCADE`) trước khi `rag-service` chạm lần đầu.
4. Bảng khoá mô hình riêng là `tenant_settings.llm_api_key_encrypted` (RBE-10), không phải `assistant_configs`.

**Kiểm:** CSDL tenant mới chỉ có bảng của backend; sau lần hỏi trợ lý đầu có thêm đúng 7 bảng + `rag_schema_version`.

**Phần mở rộng (§7 dòng 2):** `rag-service` cần `vector` **và `unaccent`** có sẵn trong CSDL tenant (tài khoản tenant không tự cài được — `vector` không phải *trusted*). Hiện `unaccent` không xuất hiện ở đâu, `infra/database/cluster-postgres.yaml` chưa có `postInitTemplateSQL`. Thêm `CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS unaccent;` vào `postInitTemplateSQL` để mọi CSDL tạo sau có sẵn (việc (6) đã gửi).

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết trong mã** — migration tenant không còn bảng tri thức (`V4`, `V5` đã bỏ, `V1` không còn `knowledge_*`, `chat_*`); `services/rag-service/` cùng migration riêng đã gỡ. Chưa xác nhận trên CSDL thật vì `sflow-rag` dừng ở bước kiểm phần mở rộng trước khi kiểm bảng — RBE-20. Phần mở rộng: `postInitTemplateSQL` đã thêm ở `infra/database/cluster-postgres.yaml:91-93`, nhưng chỉ áp cho cụm dùng chung.

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — lần chạm đầu sau khi bật trợ lý cho `ptit`, `rag-service` tạo bảng tri thức và `rag_schema_version` trong CSDL `tenant` của cụm `ptit` mà không gặp bảng trùng tên; danh sách tài liệu trả 200, tải lên ghi được.

### RBE-04 — Hai bí mật dùng chung và lớp kiểm lời gọi nội bộ · Critical · Chặn

**Hợp đồng §2:** ba bí mật **cùng giá trị** ở mọi service: `SFLOW_JWT_SECRET_BASE64`, `SFLOW_APP_AES_KEY_BASE64`, `SFLOW_INTERNAL_TOKEN`. Mọi yêu cầu tới `/internal/**` mang `X-Internal-Token`; sai hoặc thiếu → `403 MSG-30`. Kiểu gọi B (`/internal/tenants/{mã}/…`) đặt ngữ cảnh tenant theo mã trên đường **chỉ khi** mã nội bộ đúng.

**Đang làm:**
- `infra/apps/backend-secrets.env.example`: Secret `sflow-backend-secrets` chỉ có `SFLOW_JWT_SECRET_BASE64` và mật khẩu CSDL theo service. Không có hai khoá còn lại ở bất kỳ tệp nào.
- Không có đường `/internal/**` hay `X-Internal-Token` ở bất kỳ service nào.
- `libs/common/src/main/java/com/doan/sflow/config/TenantSecurityConfiguration.java:90`: `anyRequest()` đòi mã thông báo ở mọi đường khác nhóm đăng nhập.
- `libs/common/src/main/java/com/doan/sflow/tenancy/TenantFilter.java:111-114`: chỉ đặt ngữ cảnh tenant cho `/api/**`.
- rag-service Java mã hoá khoá mô hình bằng `SHA-256(khoá ký mã thông báo)` (`services/rag-service/.../assistant/service/AssistantService.java:50-52`) — sai khoá so với hợp đồng.

**Cần làm:**
1. Thêm `SFLOW_APP_AES_KEY_BASE64` (đúng 32 byte sau giải base64) và `SFLOW_INTERNAL_TOKEN` vào `sflow-backend-secrets`; mọi Deployment Java đọc cả ba. `rag-service` Python đọc cùng Secret này (`sflow-rag/deploy/k8s/deployment.yaml`). Lệnh tạo ở `sflow-rag/deploy/k8s/README.md` bước 2.
2. Ở `libs/common`: bộ lọc cho `/internal/**` so `X-Internal-Token` bằng phép so thời gian hằng (`MessageDigest.isEqual`), sai → `403 MSG-30`. Đường `/internal/**` không đòi mã thông báo ở chuỗi bảo mật, trừ các điểm cuối kiểu A (§3.1) nhận cả `Authorization`.
3. Kiểu B: lấy `{tenantCode}` trên đường, kiểm `^[a-z0-9-]{3,30}$` và tồn tại (không → `404 MSG-32`), đặt `TenantContext`, xoá trong `finally`.
4. Lớp mã hoá AES-256-GCM theo §2.2: `base64(nonce 12 ‖ bản mã ‖ thẻ 16)`, khoá lấy thẳng từ `SFLOW_APP_AES_KEY_BASE64`. Thử bằng bộ số kiểm ở §2.2.
5. Giữ nguyên: Ingress **không** có luật nào khớp `/internal/` (hợp đồng §8) — hiện đúng, lưu ý khi thêm luật mới.

**Kiểm:** bộ kiểm hợp đồng (§5 dưới) có ca *thiếu / sai mã nội bộ → 403* và ca *giải mã `dbPasswordEncrypted` bằng khoá chung*.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — ba bí mật có ở Secret và mọi Deployment Java; `TenantFilter` so `X-Internal-Token` bằng `MessageDigest.isEqual`, kiểu B kiểm mã doanh nghiệp theo `^[a-z0-9-]{3,30}$` và sự tồn tại; `/internal/**` từ ngoài rơi về trang giao diện, không tới service. `sflow-rag` gọi được runtime và giải mã được `dbPasswordEncrypted` (giải mã sai sẽ ra lỗi 500, đợt này nhận 503 ở bước kết nối CSDL).

### RBE-05 — Thông số chạy của tenant · Critical · Chặn

**Hợp đồng §5.1.1:** `GET /internal/tenants/{mã}/runtime` (kiểu B) trả trạng thái tenant, ngày hiệu lực / hết hạn, gói (cờ mô-đun trợ lý, hạn mức lượt hỏi tháng, trần số đoạn tri thức, dung lượng) và `datasource` của CSDL tenant. Mọi yêu cầu tới trợ lý gọi điểm cuối này (đệm 5 phút).

**Đang làm:** chưa có. rag-service Java đọc thẳng bảng Master (`AssistantService.java:771-790`) — cách này trái nguyên tắc §1 và không dùng được cho service Python.

**Cần làm:**
1. Làm điểm cuối theo đúng ví dụ JSON ở §5.1.1.
2. `status` đã áp quy tắc tự hết hạn: quá `expireDate` mà còn `ACTIVE` thì trả `EXPIRED` (và tự ghi chuyển trạng thái). `effectiveDate`, `expireDate` lấy từ kỳ hợp đồng hiện hành (`tenant_subscriptions.start_date`, `end_date` ở backend hiện nay).
3. `package.aiEnabled` đọc khoá `ai` của `features_json`; ba hạn mức đọc cột cùng tên, `null` = không giới hạn.
4. Xoá khoá Redis `rag:runtime:<mã>` khi đổi trạng thái hoặc gói của tenant.
5. Mục tiêu p95 dưới **200 ms** (hợp đồng §3.3) — gọi ở mọi yêu cầu tới trợ lý.

Phụ thuộc RBE-02 (thông số CSDL), RBE-04 (mã hoá mật khẩu), RBE-10 (cột gói), RBE-15 (đặt ở service nào).

**Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — điểm cuối có ở org-service, trả đủ khối `datasource`, `package`; tự chuyển `EXPIRED` khi quá hạn. Còn hai điểm:

1. **Không xoá khoá Redis `rag:runtime:<mã>` khi đổi gói / trạng thái** (cần làm 4). Đo trên bản deploy: tắt trợ lý ở gói *Tiêu chuẩn* → 140 giây sau `sflow-rag` mới báo `MSG-31`; đổi `ptit` sang *Gói Chuyên nghiệp* → `/api/t/me` trả `modules.ai: true` ngay (menu trợ lý hiện) nhưng `sflow-rag` vẫn báo "gói không có trợ lý" thêm khoảng 5 phút.
2. **Chọn kỳ hợp đồng theo `start_date` lớn nhất, không lọc trạng thái lẫn ngày** (`OrganizationService.java:259-261`). Gia hạn tạo kỳ tương lai `ACTIVE` thì runtime trả `effectiveDate` tương lai và gói của kỳ đó — trợ lý có thể coi doanh nghiệp chưa hiệu lực. Ghi đủ ở BE-51 của `docs/qa-backend-issues.md`; `reserveAiCall`, `internalAiEnabledTenants` dùng cùng mẫu câu.

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — đổi gói *Tiêu chuẩn* sang có trợ lý thì lời gọi kế tiếp (ngay giây đầu) đã nhận gói mới; tắt lại thì lời gọi kế tiếp trả `403 MSG-31` ngay — trước đây chờ 140 giây đến 5 phút. Chọn kỳ hợp đồng nay lọc `start_date <= current_date <= end_date` (BE-51).

### RBE-06 — Hồ sơ quyền của người hỏi · Critical · Chặn

**Hợp đồng §5.2.1:** `GET /internal/users/me/access-profile` (kiểu A, chuyển tiếp mã thông báo người hỏi) trả `userId`, `status`, `departmentId`, `departmentChain` (đơn vị và các cấp trên), `managedDepartmentIds`, `roleIds`, `permissions`. Trợ lý dùng để lọc tài liệu theo phạm vi **trước** khi xếp hạng — thiếu thì không câu hỏi nào trả lời được.

**Đang làm:** chưa có. `/api/t/me` có một phần (`services/auth-service/.../auth/service/AuthService.java:196-218`) nhưng `managedDepartmentIds` gán cứng `List.of()` (dòng 214), không có `departmentChain`, `roleIds`, `status`.

**Cần làm:** làm điểm cuối ở org-service: chuỗi đơn vị theo `departments.parent_id`; đơn vị phụ trách theo `departments.manager_user_id`; `roleIds` = vai trò gán trực tiếp ∪ vai trò mặc định của chức danh; người đã xoá hoặc ẩn danh → `status` không hoạt động. Sửa luôn `managedDepartmentIds` của `/api/t/me` (frontend dùng để hiện menu trưởng đơn vị). Mục tiêu p95 dưới **200 ms** (hợp đồng §3.3).

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết trong mã** — `internalAccessProfile()` (`OrganizationService.java:201-238`) trả đủ trường, `roleIds` hợp vai trò trực tiếp với vai trò mặc định của chức danh, `departmentChain` đệ quy theo `parent_id`. `/api/t/me` của trưởng đơn vị QA trả `managedDepartmentIds: [5]`. Chưa thấy trợ lý dùng thật (RBE-20). **Lưu ý:** service Java lại chỉ tính quyền từ `user_roles` — cùng một người, trợ lý và service Java thấy hai tập quyền khác nhau (BE-49).

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — quản trị `ptit` mở được kho tri thức và tải tài liệu (cần `KNOWLEDGE_MANAGE` lấy từ hồ sơ quyền). Phần vai trò theo chức danh do nhóm backend kiểm (BE-49); chưa có tài khoản nhân viên thường để kiểm từ phía trợ lý.

### RBE-07 — Bốn điểm cuối nền tảng còn lại · High · Hợp đồng

**Hợp đồng §5.1.2 → §5.1.5**, đều kiểu B, đều chưa có:

| Điểm cuối | Trợ lý dùng khi |
|---|---|
| `GET /internal/tenants?aiEnabled=true` | Bộ chạy nền tìm việc đánh chỉ mục của mọi tenant có trợ lý |
| `POST /internal/tenants/{mã}/usage/ai-calls/reserve` · `…/release` | Giữ chỗ một lượt hỏi trước khi gọi mô hình, hoàn lượt khi lỗi — đếm nguyên tử. Hết lượt **không phải lỗi**: trả `200` với `granted: false`, `rag-service` tự báo `429 MSG-44` |
| `PUT /internal/tenants/{mã}/usage/knowledge-chunks` | Đánh chỉ mục xong hoặc xoá tài liệu — đặt giá trị tuyệt đối |
| `GET /internal/tenants/{mã}/usage?month=yyyy-MM` | Bảng kho tri thức, trang mức dùng |

**Đang làm:** rag-service Java tự đếm lượt hỏi từ nhật ký của nó (`AssistantService.java:734`), không có bộ đếm ở Master.

**Cần làm:** làm bốn nhóm trên theo ví dụ JSON trong hợp đồng, dựa trên bảng `tenant_usages` (RBE-10). Giữ chỗ phải khoá dòng hoặc `UPDATE … SET ai_call_count = ai_call_count + 1 WHERE … AND ai_call_count < hạn mức`.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết trong mã** — đủ 4 nhóm ở org-service; giữ chỗ nguyên tử bằng `update … where ai_call_count < hạn mức returning`, hết lượt trả `granted: false`; `PUT knowledge-chunks` ghi giá trị tuyệt đối. Chưa gọi thật được (RBE-20).

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết phần gọi được** — `GET /api/t/ai/usage` trả hạn mức 50 lượt, trần 2.000 đoạn theo gói; sáu câu hỏi lỗi đều được hoàn lượt (`aiCallUsed` vẫn `0`), tức giữ chỗ / hoàn lượt chạy đúng. `PUT …/usage/knowledge-chunks` chưa gọi tới vì tài liệu không qua được bước nhúng (RBE-23).

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):** **đã hết** — mức dùng trước 6 lượt; sau 14 câu trả lời thành công và một câu `503` (lỗi tạm thời của mô hình) mức dùng là 19 lượt — lượt lỗi đã được hoàn; `chunkUsed` tăng đúng 41 đoạn khi có bốn tài liệu và về 0 sau khi xoá; hạn mức 50 lượt, 2.000 đoạn theo gói.

### RBE-08 — Tên theo id, khoá mô hình riêng, nhật ký tenant · High · Hợp đồng

**Hợp đồng §5.2.2 → §5.2.4**, đều chưa có:

| Điểm cuối | Ghi chú cho backend |
|---|---|
| `GET /internal/directory?departmentIds=&roleIds=&userIds=` (kiểu A) | Tên đơn vị, vai trò, người theo id, tham số lặp, tối đa 200 id mỗi loại; id không còn thì không có trong kết quả |
| `GET`, `PUT`, `DELETE /internal/tenants/{mã}/settings/llm-key` (kiểu B) | Đọc / ghi `tenant_settings.llm_api_key_encrypted` — `rag-service` gửi **bản đã mã hoá**, backend chỉ lưu; hiện khoá nằm ở `assistant_configs.api_key_encrypted` (`V1__tenant_schema.sql:25`), bảng sẽ bỏ ở RBE-03 |
| `POST /internal/tenants/{mã}/audit-logs` (kiểu B) | Bảng `tenant_audit_logs` đã có (`V1__tenant_schema.sql:28`) nhưng chỉ có đường đọc. Ghi `targetType` vào `entity_type`, `detail` (chuỗi) vào cột `JSONB`; `action` chỉ nhận `LLM_KEY_CHANGE`, `LLM_KEY_INVALID` (giá trị khác → `400 MSG-58`); trả `201 { id }` |

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết trong mã** — `directory`, `settings/llm-key` (GET / PUT / DELETE trên `tenant_settings`), `audit-logs` (chỉ nhận `LLM_KEY_CHANGE`, `LLM_KEY_INVALID`, trả `201 { id }`). Chưa gọi thật được (RBE-20).

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết phần gọi được** — `directory` trả tên người tải (`uploadedBy.name: "PTIT Admin"`) và tên đơn vị khi đổi phạm vi tài liệu sang một đơn vị (`scope.department.name: "PTIT CORP"`). Lưu khoá mô hình riêng chưa thử được: `rag-service` thử khoá với Gemini trước khi lưu, mà pod chưa ra được Internet (RBE-23); nhật ký doanh nghiệp đi cùng thao tác đó.

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):** **đã hết** — thử khoá giả trả `valid: false`; khoá quá ngắn `400` kèm ô `apiKey`; lưu khoá chuyển `TENANT_KEY` (hiện dạng che), xoá trở về `PLATFORM_KEY`; nhân viên không có quyền quản trị tri thức nhận `403`; nhật ký doanh nghiệp ghi `LLM_KEY_CHANGE`; tên người tải, tên đơn vị hiện đúng.

### RBE-09 — Dung lượng tệp đính kèm đơn · High · Hợp đồng

**Hợp đồng §5.3.1:** `GET /internal/storage/ticket-attachments` (kiểu A) trả `{ totalBytes }` của tenant. Trợ lý cộng với dung lượng tệp tri thức để chặn tải lên vượt hạn mức dung lượng của gói.

**Đang làm:** chưa có; `ticket_attachments` không có cột dung lượng (`V1__tenant_schema.sql:16`), tệp nằm trên đĩa ở `SFLOW_FILE_STORAGE_PATH`.

**Cần làm:** thêm cột `file_size BIGINT` (ghi lúc tải lên, điền bù cho tệp cũ) rồi trả `SUM(file_size)`.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết trong mã** — cột `file_size` thêm ở `db/tenant/V10__ticket_frontend_contract.sql:26`, ghi lúc tải lên; `GET /internal/storage/ticket-attachments` trả `SUM(file_size)`.

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — tải tài liệu 42 KB vào `ptit` qua được bước kiểm dung lượng (cộng dung lượng tệp đính kèm đơn từ `ticket-service`).

### RBE-10 — Master DB thiếu cột, bảng · High · Hợp đồng

Các điểm cuối RBE-05 → RBE-08 cần:

| Thiếu | Hiện có | Tài liệu |
|---|---|---|
| `service_packages.max_knowledge_chunks` | Không có (`services/auth-service/src/main/resources/db/migration/V3__service_packages_and_billing_core.sql:5-13`) | `06` `service_packages` |
| `tenant_usages (tenant_id, month, ai_call_count, knowledge_chunk_count…)` | Không có | `06` `tenant_usages` |
| `tenant_settings.llm_api_key_encrypted` (Tenant DB) | Không có bảng `tenant_settings` | `06` `tenant_settings` |
| Trạng thái tenant `EXPIRED`, `TERMINATED`… | `V1__init_auth.sql:8` chỉ `ACTIVE`, `SUSPENDED`, `DELETED` | `02` §4.1 |
| `tenants.db_host`, `db_port`, `db_name`, `db_user`, `db_password_encrypted` | Không có | RBE-02 |

Cờ bật trợ lý của gói là khoá `ai` trong `service_packages.features_json` (`06`: `{"ai":false,"report":true}`; hợp đồng §5.1.1) — backend đã có cột này (`V3__service_packages_and_billing_core.sql:12`, dạng `VARCHAR(1000)`, `06` ghi `JSONB`) và đang đọc ở `OrganizationService.java:2053`. Hạn mức lượt hỏi `max_ai_calls_per_month` cũng đã có (dòng 11).

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — gói có `maxKnowledgeChunks`, `features.ai`; có `tenant_usages`, `tenant_settings` (`V12`); trạng thái `EXPIRED`, `TERMINATED`; Master lưu `db_host`, `db_port`, `db_name`, `db_user`, `db_password_encrypted` (chi tiết doanh nghiệp hiện khối `connection`).

### RBE-11 — API đơn thiếu trường bốn hàm tra cứu đọc · High · Hợp đồng

**Hợp đồng §4:** bốn hàm tra cứu của trợ lý (đơn của tôi, việc chờ tôi, đơn của đơn vị tôi phụ trách, chi tiết một mã đơn) gọi **API đơn công khai** bằng chính mã thông báo người hỏi. Trùng việc (17) đã gửi về phản hồi đơn — bảng dưới chỉ ghi trường trợ lý đọc.

**Danh sách** `mine`, `assigned`, `related`, `department`, danh sách chung — mỗi dòng cần:
`id`, `ticketCode`, `form.formName`, `submittedAt`, `status`, `currentStep { stepNo, stepCount, stepName }`, `assignee.fullName`, `dueDate`, `overdue`, `creator.fullName`, `priority`.

Đang trả hàng SQL phẳng (`services/ticket-service/.../ticket/service/TicketApplicationService.java`):
- `mine` / danh sách chung, dòng 1831-1833: `id, ticketCode, formId, formVersionId, submitterId, status, submittedAt, createdAt`.
- `related`, dòng 177-178: `id, ticketCode, formId, status, submittedAt`.
- `assigned`, dòng 245-247: thêm `submitterId`.
- `department`, dòng 293-295: thêm `submitterName`.

**Chi tiết** `GET /api/tickets/{id}` — cần:
`ticketCode`, `status`, `priority`, `form { formCode, formName, category.categoryName }`, `creator.fullName`, `submittedAt`, `completedAt`, `currentStepId`, `steps[] { id, stepNo, stepName, status, assignee.fullName, delegatedFrom.fullName, completedAt, dueDate }`.

Đang trả (dòng 1573-1597): khoá ngoài cùng `snake_case` (`ticket_code`, `form_id`, `submitter_id`…); `steps[]` có `assigneeUserId`, `delegatedFromUserId`, `stepOrder` (id, không tên); thiếu `priority`, `form{}`, `creator`, `completedAt`, `currentStepId`, `stepName`, `dueDate`. CSDL chưa có cột ưu tiên và hạn bước; `ticket_steps.completed_at` có (`V3`) nhưng không được chọn.

Trợ lý **không đọc** `values`, `attachments` của đơn.

**Hậu quả khi chưa sửa:** mọi câu hỏi về đơn trả `500 MSG-59` kèm mã tham chiếu; nhật ký kỹ thuật ghi tên trường lệch.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã sửa trong mã, chưa kiểm được** — `TicketApplicationService` nay dựng `currentStep`, `assignee`, `creator`, `form`, `priority`, `dueDate`, `overdue`, `currentStepId`, `steps[].stepName`, `delegatedFrom`. Chưa so với phản hồi thật vì không tạo được quy trình nên không có đơn nào (BE-50).

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — so với đơn thật `TK-2026-000001`: danh sách đơn có `form.formName`, `currentStep`, `assignee`, `dueDate`, `overdue`, `creator`, `priority`; chi tiết có `form { formCode, formName }`, `creator`, `submittedAt`, `steps[] { stepNo, stepName, status, assignee, delegatedFrom, completedAt, dueDate }`. Lệch phụ: đơn đã duyệt có `completedAt: null` (BE-69 ở `docs/qa-backend-issues.md`) — trợ lý sẽ nói đơn đã duyệt nhưng không nêu được ngày.

**Kiểm lại đợt 2 cùng ngày (nạp phản hồi thật vào mô hình dữ liệu của `rag-service`):** **còn một phần** — danh sách đơn và cấu trúc mẫu đơn khớp; **chi tiết đơn thiếu hẳn khoá `form.category`** (`form` chỉ có `id`, `formCode`, `formName`, `version`, `archiveReason`). Hợp đồng §4 cần `form.category` luôn có mặt, `null` khi mẫu đơn chưa phân loại. Hậu quả đo được: khối *Tài liệu liên quan* ở trang chi tiết đơn gọi `GET /api/t/ai/related-documents?ticketId=1` nhận `500 MSG-50` (mã tham chiếu `C22F2E0A`); hàm xem chi tiết đơn của trợ lý cũng sẽ trả 500 khi mã đơn đúng khuôn (RBE-21). **Cần làm:** thêm `category { id, categoryName }` (hoặc `null`) vào khối `form` của `GET /api/tickets/{id}` — dữ liệu đã có ở `form-catalog/{formId}`.

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):** **còn** — `GET /api/t/ai/related-documents?ticketId=…` trả `500 MSG-50` ở mọi chi tiết đơn đã mở (`TK-2026-000008`, `000011`, `000013`) với cả ba vai, vì chi tiết đơn của backend vẫn không có khoá `form.category` (mẫu đơn có lĩnh vực id 1). Khối *Tài liệu liên quan* ở trang chi tiết đơn không hiện. Tài liệu liên quan theo mẫu đơn (`?formId=`) chạy đúng.

**Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — chi tiết đơn trả `form.category {id, categoryName}` (hoặc `null`) và bỏ khoá snake_case; `GET /api/t/ai/related-documents?ticketId=15` trả 200.

### RBE-12 — API đơn bỏ qua tham số · High · Hợp đồng

`services/ticket-service/.../ticket/api/AdditionalTicketContractController.java`:
- `status` gửi lặp (`?status=PENDING&status=RETURNED`) chỉ lấy giá trị đầu: dòng 206, 222, 241, 260 dùng `getFirst("status")`.
- `sort=submittedAt,desc` bị bỏ qua ở mọi danh sách.
- `departmentId` bị bỏ qua ở `/api/tickets/department` (dòng 247-262).
- `/assigned` không nhận `q` — trợ lý dò mã đơn qua danh sách này (§4, hàm chi tiết bước 1).

**Cần làm:** nhận `status` nhiều giá trị, `sort` theo danh sách cho phép, `departmentId`, `q` ở cả bốn danh sách.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — bốn danh sách nhận `status` lặp (`?status=PENDING&status=REVISION_REQUESTED` → 200), `sort` (`meta.sort` trả lại đúng), `q`; `/department` nhận `departmentId` và chặn đơn vị không phụ trách (`403 "Không được xem một hoặc nhiều đơn vị đã chọn"`).

### RBE-13 — Cấu trúc mẫu đơn · High · Hợp đồng

**Hợp đồng §4:** khối *tài liệu liên quan* ở trang soạn đơn gọi `GET /api/tickets/form-catalog/{formId}` và đọc `formCode`, `formName`, `category.categoryName` (`null` khi chưa phân loại).

**Đang làm:** `TicketApplicationService.java:1363-1383` trả `id, name, description, versionId, fields` — tên ở khoá `name`, thiếu `formCode`, `category`. Chi tiết đơn cũng chưa có `form.category` (RBE-11).

**Cần làm:** trả `formCode`, `formName`, `category { id, categoryName }` (việc (10) đã gửi).

**Lưu ý khoá:** `{formId}` mà frontend và `rag-service` gửi là khoá **phiên bản** mẫu đơn (`06`: mỗi phiên bản một dòng `form_templates`, đơn trỏ thẳng phiên bản). Backend đang tra theo khoá mẫu cộng cột `current_version` — thống nhất cùng đợt sửa mô hình mẫu đơn của việc (17).

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã sửa trong mã, chưa kiểm được** — truy vấn mẫu đơn trả `formCode`, `formName`, `category { id, categoryName }`; `GET /api/t/tickets/form-catalog/999999` trả `404 MSG-32`. Chưa có mẫu đơn xuất bản để so (BE-50); danh sách `form-catalog` đang 500 (BE-52).

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — `GET /api/t/tickets/form-catalog/2` trả `formCode`, `formName`, `category { id, categoryName }`; `GET /api/t/ai/related-documents?formId=2` trả 200.

### RBE-14 — Danh mục quyền và vai trò mặc định của chức danh · Medium · Hợp đồng

- Không có danh mục 37 quyền seed *(danh mục còn 37 từ khi bỏ `TICKET_CANCEL` — `qa-backend-issues.md` BE-64)*: danh sách quyền là `select distinct permission_code from role_permissions` (`services/org-service/.../OrganizationService.java:3162-3166`). Không tệp SQL nào có `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY` → vai trò *Quản trị doanh nghiệp* không có hai quyền này, không mở được kho tri thức và trợ lý. Seed đủ 38 quyền (`01` Phụ lục A) và gán đủ cho vai trò hệ thống.
- Không có bảng `position_roles` — hồ sơ quyền (RBE-06) cần vai trò mặc định theo chức danh để tính `roleIds`.

**Kiểm lại 15/11/2026 (`d2936dc`):** **còn một phần** — danh mục quyền có 39 mã theo nhóm, vai trò *Quản trị doanh nghiệp* có `KNOWLEDGE_MANAGE`, `KNOWLEDGE_QUERY`; có bảng `position_roles` (`V9`). Còn: kiểm quyền ở service Java bỏ qua `position_roles` (BE-49).

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — nhóm backend kiểm ngày 19/11: nhân viên chỉ giữ chức danh nhận đủ quyền của vai trò mặc định ở cả `/api/t/me` lẫn thao tác đơn (BE-49). Danh mục quyền còn 37 mã.

### RBE-15 — Điểm cuối nền tảng đặt ở service nào · Medium · Hợp đồng

**Tài liệu:** `platform-service` cổng 8087 (`07` §1.14, `12`). **Đang làm:** không có service này; chức năng nền tảng nằm ở org-service (`OrganizationService.java:1871-1921` tạo tenant).

**Cần chốt:** làm `platform-service`, **hoặc** đặt các điểm cuối §5.1 ở org-service. Phía `rag-service` chỉ đổi một dòng `SFLOW_URL_PLATFORM` trong `sflow-rag/deploy/k8s/configmap.yaml` (hiện `http://platform-service:8087`), không sửa mã.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã chốt: org-service** — 13 điểm cuối nội bộ nằm ở org-service (riêng dung lượng tệp đính kèm ở ticket-service). `sflow-rag` trên bản deploy gọi được runtime, tức `SFLOW_URL_PLATFORM` đã trỏ đúng.

### RBE-16 — Gọi điểm cuối nội bộ của rag-service · Medium · Hợp đồng

**Hợp đồng §6.2**, kiểu A, kèm `X-Internal-Token`:
- `GET /internal/personal-data/{userId}` — org-service gộp vào bản xuất dữ liệu cá nhân.
- `POST /internal/personal-data/{userId}/anonymize` — org-service gọi khi ẩn danh một người (xoá phiên hỏi đáp).
- `GET /internal/storage/knowledge-files` — ticket-service cộng vào dung lượng đã dùng khi kiểm hạn mức tải tệp đính kèm.

`rag-service` đã có cả ba (`sflow-rag/src/sflow_rag/internal/api.py`).

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã có trong mã** — `RagServiceInternalClient` (org-service) và `RagStorageClient` (ticket-service) gọi đủ ba điểm cuối kèm `X-Internal-Token`. Chưa kiểm trên bản deploy (cần trợ lý chạy được — RBE-20). **Lưu ý:** gọi lỗi thì client chỉ ghi cảnh báo và trả `null` (`RagServiceInternalClient.java`, chờ 5 giây), ẩn danh vẫn báo thành công. Ngày 15/11/2026 ẩn danh hai nhân viên QA của `ptit` trả 200 trong lúc `rag-service` chưa vào được CSDL của `ptit` — phiên hỏi đáp của người bị ẩn danh có thể còn mà không ai biết. Nên ghi lại việc dọn chưa xong để chạy lại, hoặc báo lỗi cho người thao tác.

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):** **còn** — `GET /api/t/users/{id}/personal-data` của một nhân viên có phiên hỏi đáp chỉ trả `exportedAt`, `user`; không có mục `assistant` (`chatSessions`, phản hồi) — org-service chưa gọi `GET /internal/personal-data/{userId}` của `rag-service`. Ẩn danh nhân viên chạy được, nhưng từ bên ngoài không xác nhận được phiên hỏi đáp đã xoá (cần nhật ký pod). Phần còn lại của dữ liệu cá nhân thiếu — BE-92 ở `docs/qa-backend-issues.md`.

**Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **còn một phần** — `personalData` gọi `GET /internal/personal-data/{userId}` và gộp vào mục `assistant` (thiếu phần trợ lý thì báo lỗi thay vì xuất thiếu); ẩn danh gọi `rag-service`, lỗi thì ghi `RAG_ANONYMIZE_PENDING` vào nhật ký doanh nghiệp. Năm nhân viên QA ẩn danh ngày 23/11 đều 200. Nhưng xuất dữ liệu cá nhân trả 500 với mọi người dùng thử (BE-92 — `Map.of` gặp giá trị rỗng), nên chưa thấy được phần trợ lý trong bản xuất.

**Kiểm lại 26/11/2026 (bản deploy):** **đã hết** — xuất dữ liệu cá nhân của nhân viên QA có phiên hỏi đáp trả `200`, gồm khối `assistant`.

### RBE-17 — `error.fields` luôn là mảng · Low · Nhỏ

**Hợp đồng §3.2, `07` §1.3:** `error.fields` luôn có, rỗng thì `[]`. **Đang làm:** `libs/common/src/main/java/com/doan/sflow/response/ApiError.java:14` `@JsonInclude(NON_NULL)` bỏ `fields`, `reference` khi `null` (việc (2) đã gửi). `rag-service` vẫn đọc được lỗi khi thiếu `fields`, nhưng bộ kiểm hợp đồng báo lệch.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — mọi lỗi gặp trong đợt đều có `"fields": []`.

### RBE-18 — Mã tương quan `X-Request-Id` · Low · Nhỏ

**Hợp đồng §3.3:** mỗi yêu cầu có `X-Request-Id`; `rag-service` chuyển tiếp nguyên văn khi gọi service Java, hai bên ghi vào nhật ký kỹ thuật để dò một yêu cầu xuyên service.

**Đang làm:** không chỗ nào trong `infra/` hay `libs/common` sinh, đọc hay ghi tiêu đề này. Traefik **không tự sinh** `X-Request-Id`.

**Cần làm:** bộ lọc ở `libs/common` — có `X-Request-Id` thì dùng, không có thì sinh mới; đặt vào MDC của nhật ký và trả lại trong phản hồi. Khi lỗi 500, `error.reference` nên ghi cùng dòng nhật ký với mã này.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — service Java sinh `X-Request-Id` khi thiếu, trả lại nguyên giá trị khi có (`qa-test-req-0001` gửi đi → nhận lại), ghi vào mẫu nhật ký (`LOGGING_PATTERN_CONSOLE` có `requestId=%X{requestId}`).

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):** phía backend **đã hết** — gửi `X-Request-Id: qa-test-21` tới service Java, phản hồi trả lại đúng mã. Phản hồi của `rag-service` trên bản deploy không có tiêu đề này vì ảnh đang chạy là bản cũ — RBE-25.

### RBE-19 — `GET /api/tickets/related` luôn trả 500 · High · Hợp đồng

**Hợp đồng §4:** hàm *xem chi tiết đơn theo mã* của trợ lý không có điểm cuối tra theo mã. Vì vậy nó dò lần lượt các danh sách người hỏi xem được: mọi đơn (nếu có quyền), rồi đơn liên quan tới tôi, đơn của đơn vị, việc được giao. Danh sách đầu tiên với người không có quyền xem mọi đơn là `/api/tickets/related` (`sflow-rag/src/sflow_rag/clients/ticket_client.py`, `find_ticket_id`).

**Đang làm:** điểm cuối này trả `500 MSG-59` với mọi tham số, kể cả `?page=0&size=1` (mã tham chiếu `54acdbb7-a549-46de-a2c2-babdf65f3ca2`). Nguyên nhân: `TicketApplicationService.related` dùng `select distinct t.id, … order by t.created_at desc`. PostgreSQL không cho `ORDER BY` một cột không nằm trong danh sách `SELECT DISTINCT`. Ghi chi tiết ở BE-44 của `docs/qa-backend-issues.md`.

**Ảnh hưởng tới trợ lý:** nhân viên thường hỏi *"Đơn NGHI_PHEP-202610-0001 đang ở bước nào?"* thì `rag-service` nhận 500 từ ticket-service. Trợ lý trả `500 MSG-59` kèm mã tham chiếu thay vì câu trả lời. Ba hàm còn lại không dùng điểm cuối này.

**Cần làm:** thêm `t.created_at` vào danh sách chọn, hoặc thay `distinct` bằng điều kiện `exists`. Thêm kiểm thử Testcontainers PostgreSQL cho điểm cuối này.

**Kiểm lại 15/11/2026 (`d2936dc`):** **đã hết** — `GET /api/t/tickets/related?page=0&size=1` trả 200 (BE-44).

### RBE-20 — CSDL riêng của doanh nghiệp thiếu phần mở rộng `vector`, `unaccent` · Critical · Chặn

**Hợp đồng §7 dòng 2:** `rag-service` cần `vector` và `unaccent` có sẵn trong CSDL của doanh nghiệp; tài khoản doanh nghiệp không tự cài được `vector` (không phải *trusted*).

**Đang làm:** từ khi mỗi doanh nghiệp có cụm PostgreSQL riêng, `services/org-service/.../org/service/TenantClusterProvisioner.java:78-79` tạo cụm với `bootstrap.initdb` chỉ gồm `database: tenant`, `owner: tenant_<mã>_app`. Không có `postInitApplicationSQL` nào tạo phần mở rộng. Khối `postInitTemplateSQL` thêm ở việc RBE-03 nằm ở `infra/database/cluster-postgres.yaml` — chỉ áp cho cụm dùng chung, không áp cho cụm của doanh nghiệp.

**Kết quả trên bản deploy (15/11/2026):** bật trợ lý cho gói của `ptit` (cả hai cách: sửa gói *Tiêu chuẩn* và đổi sang *Gói Chuyên nghiệp*). Mọi yêu cầu tới kho tri thức, trợ lý — kể cả `GET /api/t/knowledge/documents` — trả `503 MSG-51` "Không kết nối được tới dữ liệu doanh nghiệp" liên tục 7 phút. Lỗi này xảy ra khi `sflow-rag` mở bể kết nối, rồi bước áp cấu trúc báo thiếu phần mở rộng (`sflow-rag/src/sflow_rag/migrations/runner.py`, `REQUIRED_EXTENSIONS = ("vector", "unaccent")`). Nhật ký của `rag-service` ghi dòng *"Không áp được cấu trúc tri thức cho doanh nghiệp ptit: …"* nêu đúng lý do — nhóm backend xem để xác nhận.

**Vì sao chặn:** không tải được tài liệu, không hỏi được trợ lý ở bất kỳ doanh nghiệp nào tạo theo cách mới.

**Cần làm:**
1. Thêm vào `bootstrap.initdb` của cụm doanh nghiệp:

   ```java
   "postInitApplicationSQL", List.of(
       "CREATE EXTENSION IF NOT EXISTS vector",
       "CREATE EXTENSION IF NOT EXISTS unaccent")
   ```

   `postInitApplicationSQL` chạy bằng quyền siêu người dùng trong CSDL `tenant` ngay sau khi tạo. Kiểm ảnh `ghcr.io/cloudnative-pg/postgresql:18` có thư viện `pgvector` (`SELECT * FROM pg_available_extensions WHERE name='vector'`); không có thì đổi sang ảnh có `pgvector` như cụm dùng chung.
2. Cụm đã tạo (`ptit`, …): chạy hai câu trên bằng tài khoản `postgres` của cụm.
3. Thêm bước kiểm phần mở rộng vào tiến trình khởi tạo, để doanh nghiệp thiếu phần mở rộng không lên `ACTIVE`.

**Kiểm:** `psql -U postgres -d tenant -c '\dx'` trên cụm `ptit` có `vector`, `unaccent`; `GET /api/t/knowledge/documents` với mã thông báo quản trị `ptit` (gói có trợ lý) trả 200; sau lần chạm đầu CSDL có đủ 7 bảng tri thức + `rag_schema_version`.

**Kiểm của nhóm backend 18/11/2026:** sau khi khởi tạo lại `ptit` và tạm bật gói có trợ lý, `GET /api/t/knowledge/documents` trả 200 — CSDL của `ptit` đã có hai phần mở rộng.

**Kiểm lại 19/11/2026 (`7d6b13f`, bản deploy):** **đã hết** — `TenantClusterProvisioner` thêm `postInitApplicationSQL` tạo `vector`, `unaccent`, sau khi cụm sẵn sàng nối bằng `postgres` kiểm `pg_available_extensions` rồi `CREATE EXTENSION IF NOT EXISTS` (vá cả cụm cũ), ảnh đổi sang `18.6-system-trixie` như cụm nền tảng. Trên bản deploy `rag-service` mở được bể kết nối và áp cấu trúc tri thức cho `ptit`.

### RBE-21 — Định dạng mã đơn làm trợ lý không tra được đơn · Medium · Hợp đồng

**Hợp đồng §4, tài liệu đặc tả mục mã đơn:** mã đơn dạng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>` (ví dụ `NGHI_PHEP-202611-0001`). Hàm *xem chi tiết đơn theo mã* của trợ lý kiểm mã theo đúng khuôn này trước khi dò các danh sách đơn (`sflow-rag/src/sflow_rag/tools/declarations.py`, `TICKET_CODE_PATTERN`) — khuôn cũng được gửi cho mô hình trong khai báo hàm.

**Đang làm:** backend sinh `TK-<năm>-<6 chữ số>` theo khoá đơn (`TicketApplicationService.java:182`), đơn đầu tiên của `ptit` là `TK-2026-000001`. Mã này không khớp khuôn (khúc giữa 4 chữ số, khúc cuối 6 chữ số), nên câu "Đơn TK-2026-000001 đang ở bước nào?" luôn được trả lời là không tìm thấy đơn — trợ lý không gọi backend. Ba hàm danh sách (đơn của tôi, việc chờ tôi, đơn của đơn vị) không phụ thuộc định dạng mã. Phía giao diện chịu được mã hiện tại.

**Cần làm:** sinh mã theo tài liệu qua bảng `code_sequences` — chi tiết ở BE-66 của `docs/qa-backend-issues.md`. `rag-service` không đổi khuôn.

**Kiểm:** gửi một đơn mới, hỏi trợ lý "Đơn <mã vừa nhận> đang ở bước nào?" — trả lời đúng bước, kèm liên kết mở đơn.

**Kiểm lại 21/11/2026 (bản deploy, trợ lý đã gọi được Gemini):** **còn** — "Đơn TK-2026-000001 đang ở bước nào?" và "Cho tôi xem chi tiết đơn TK-2026-000001" đều chọn đúng hàm xem chi tiết đơn nhưng trả "Không tìm thấy đơn phù hợp." vì mã không khớp khuôn; hàm *đơn của tôi*, *việc chờ tôi* chạy bình thường.

**Kiểm lại toàn bộ 21/11/2026 (`d6c591c`, bản deploy, trợ lý bật tạm ở gói *Tiêu chuẩn*):** **còn** — mã đơn mới vẫn `TK-2026-000005` → `000013`. Nhân viên hỏi "Đơn TK-2026-000011 đang ở bước nào?": hàm xem chi tiết đơn từ chối mã; mô hình trả lời đúng nội dung nhờ danh sách đơn của câu hỏi trước trong cùng phiên, nhưng không kèm liên kết mở đơn. Hỏi mã đơn chưa xuất hiện trong phiên thì nhận "Không tìm thấy đơn phù hợp". Ba hàm danh sách (đơn của tôi, việc chờ tôi, đơn của đơn vị) chạy đúng với đơn thật.

**Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **hết phía backend theo mã** — đơn mới nhận mã `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>` qua `code_sequences` (BE-66); đơn cũ giữ mã `TK-…` nên vẫn không tra được theo mã (câu "Đơn TK-2026-000013 đang ở bước nào?" trả "Không tìm thấy đơn"). Chưa hỏi được mã mới vì gửi đơn đang 500 (BE-97). **Phía `rag-service` đã nới khuôn:** service mẫu đơn cho mã mẫu `[A-Z0-9_-]{2,30}` (có gạch nối, được bắt đầu bằng số), khuôn cũ của trợ lý không nhận nên mã như `NGHI-PHEP-202611-0001` bị từ chối; nay nhận đúng luật đó (mục 4).

**Kiểm lại 25/11/2026 (bản deploy, hành vi nhánh `master`):** **còn, đổi nguyên nhân** — đơn mới nhận đúng mã `QA-TEST-1909-202611-0001`, `E2E_20261118-202611-0002`. Nhân viên hỏi "Đơn QA-TEST-1909-202611-0001 đang ở bước nào?" → `503 MSG-57`; hỏi đơn `E2E_20261118-202611-0002` → `500 MSG-59`. Nguyên nhân: hàm xem chi tiết đơn dò khoá đơn qua các danh sách *liên quan*, *đơn vị*, *được giao* (kèm `q` = mã đơn), mà mọi danh sách đơn kèm `q` đều trả 500 (BE-108 ở `docs/qa-backend-issues.md`). `rag-service` không bỏ qua lỗi 5xx ở bước này — bỏ qua sẽ trả lời "không tìm thấy đơn" trong khi đơn có thật.

**Kiểm lại 26/11/2026 (bản deploy):** **còn** — "Đơn QA-TEST-2308-202611-0001 đang ở bước nào?" (nhân viên gửi đơn) và "Cho tôi biết trạng thái đơn QA-TEST-2308-202611-0002" (trưởng phòng) đều `500 MSG-59`. Nguyên nhân phía backend đã rõ ở BE-108: bản sửa ngày 25/11 nối cột `jsonb` `tickets.data` với chuỗi rỗng, PostgreSQL từ chối. Không cần `rag-service` đổi gì.

**Cập nhật 27/11/2026:** **chặn phía backend đã được gỡ, chờ QA hỏi lại** — BE-108 được deploy trong ảnh `ticket-service:2026.11.27.befix2` dùng `function('concat', t.data, '')`; test hồi quy đạt trên H2, cần thử trên PostgreSQL bản deploy. Chưa có kết quả hỏi đáp mới, nên **chưa đóng RBE-21**. `rag-service` giữ nguyên: không bỏ qua lỗi 5xx, vẫn dò khoá đơn qua các danh sách có `q`.

**Kiểm lại 28/11/2026:** **còn** — sau bản sửa BE-108 ngày 27/11, hỏi theo mã đơn thật (`QA-TEST-1812-202611-0001`, nhân viên gửi đơn; trưởng phòng hỏi đơn của nhân viên) vẫn `500 MSG-59`; danh sách đơn kèm `q` gọi thẳng vẫn `500`. Bản sửa chỉ kiểm trên H2. Không cần `rag-service` đổi gì.

**Kiểm lại 29/11/2026 (`8a0c771`):** **hết phía backend** — năm danh sách đơn kèm `q` là mã đơn (`QATESTNP0939-202611-0001`) đều `200` và có đúng đơn (BE-108 hết). Chưa hỏi lại được trợ lý theo mã: khoá Gemini của bản deploy hết hạn mức nhúng ngày (1.000 lượt), mọi câu hỏi trả `503 MSG-57` tới khi hạn mức mở lại.

**Cập nhật 29/11/2026 (sau deploy):** **chặn backend đã gỡ, chờ QA hỏi lại** — `ticket-service:2026.11.29.befix1` dùng `lower(cast(t.data as string))`; ca hồi quy chạy trên PostgreSQL đạt. Năm danh sách kèm `q` trên prod đều `200`, `q=<mã đơn thật>` trả đúng 1 dòng. Trợ lý chưa được hỏi lại bằng mã đơn thật, nên **chưa đóng RBE-21**.

**Kiểm lại 30/11/2026 (bản deploy):** **đã hết** — nhân viên A hỏi "Đơn QATESTNP0939-202611-0001 của tôi đang ở bước nào?" → hàm xem chi tiết đơn, trả đúng bước *Trưởng phòng duyệt nghỉ phép*, người giữ bước, hạn; trưởng phòng A hỏi "Cho tôi biết tình trạng đơn QATESTNP0939-202611-0001." → đúng tên đơn, người gửi, bước 1/1; nhân viên B (phòng khác) hỏi cùng mã → "Không tìm thấy đơn phù hợp.", không lộ nội dung. Một lượt hỏi đầu trả `503 MSG-57` do chạm hạn mức phút của Gemini (lượt đi trọn hỏi liên tiếp), hỏi lại đạt.

### RBE-22 — Manifest `rag-service` của repo backend chưa đầy đủ · High · Hợp đồng

**Hợp đồng §8:** Service `rag-service` cổng 8086 trong namespace `sflow-app`; service Java gọi `rag-service:8086` cho ba điểm cuối nội bộ (§6.2).

**Đang làm (`79e032c`):**
- `infra/apps/kustomization.yaml` thêm `rag-service.yaml` vào `resources`, `build-and-deploy-all.sh` chạy `kubectl apply -f infra/apps/rag-service.yaml`, `release.sh` nhắc `infra/apps/rag-service-secrets.env.example` — **hai tệp này không có trong repo** (soát cây Git của commit). Người clone repo chạy `deploy.sh` (`kubectl kustomize infra/apps`) sẽ lỗi ngay, mọi service không triển khai được.
- `backend-deployments.yaml` bỏ Service `rag-service` — nếu tệp manifest mới chỉ nằm trên máy của thành viên backend, cài lại từ repo sẽ không còn Service này và lời gọi nội bộ từ `org-service`, `ticket-service` tới `rag-service:8086` hỏng.
- `deploy.sh` thay thẻ ảnh `docker.io/hoanglong2534/sflow-rag-service:0.1.0`, còn `sflow-rag/deploy/k8s/deployment.yaml` đang ghi `0.1.1` — lệnh thay sẽ không khớp nếu dùng manifest của repo tài liệu.

**Cần làm:** đưa `rag-service.yaml` và `rag-service-secrets.env.example` vào repo (hoặc trỏ thẳng `kubectl apply -k <RAG_ROOT>/deploy/k8s` — manifest ở repo tài liệu đã có Deployment, Service, ConfigMap, PVC); thống nhất thẻ ảnh. Cách script phát hành dùng `RAG_ROOT` và `.env.rag` đã ghi vào `sflow-rag/deploy/k8s/README.md`.

**Kiểm:** clone mới repo backend, `kubectl kustomize infra/apps` chạy được; `kubectl -n sflow-app get svc rag-service` có cổng 8086 sau khi cài lại.

**Kiểm lại 21/11/2026 (`02386e3`):** **đã hết** — repo có `infra/apps/rag-service.yaml` (ConfigMap, PVC 10 Gi, Deployment, Service `rag-service` cổng 8086) và `rag-service-secrets.env.example`; `kustomization.yaml` liệt kê tệp này; `deploy.sh` thay cả thẻ `ghcr.io/doan/sflow-rag-service:0.0.1` lẫn `docker.io/hoanglong2534/sflow-rag-service:0.1.0`; `release.sh` chỉ tạo Secret khi `GEMINI_API_KEY` khác rỗng. Lưu ý: chuỗi giữ chỗ trong tệp mẫu là `REPLACE_WITH_PLATFORM_GEMINI_API_KEY` — `rag-service` đã nhận ra chuỗi này và dừng ngay lúc khởi động với lời báo thiếu khoá, thay vì chạy rồi trả 503.

### RBE-23 — `rag-service` trên bản deploy không gọi được Gemini · Critical · Chặn

**Hợp đồng §2:** khoá Gemini của nền tảng nằm ở Secret `rag-service-secrets` (`GEMINI_API_KEY`); `rag-service` gọi `gemini-embedding-2` và `gemini-flash-lite-latest` qua Internet.

**Kết quả trên bản deploy (19/11/2026, `ptit`):**
- Tải *Quy chế nghỉ phép 2026.pdf* (3 trang): bước bóc tách, chia đoạn qua được; **bước nhúng** lỗi tạm thời cả ba lần thử (14:54, 14:55, 15:01 UTC) → `FAILED`, lý do `RETRY_EXHAUSTED`, hai lần đầu ghi `SERVICE_BUSY`.
- Sáu câu hỏi, kể cả câu ngoài phạm vi "Thời tiết Hà Nội hôm nay thế nào?", đều trả `503 MSG-57` "Trợ lý ảo hiện không trả lời được. Vui lòng thử lại sau ít phút." sau 0,1 – 4,2 giây; mức dùng ghi 0 token.
- `rag-service` xếp lỗi này vào nhóm *tạm thời* (quá tốc độ, lỗi máy chủ Gemini, hết thời gian chờ, không kết nối được) — khoá sai hẳn sẽ ra lỗi khác. Hạn mức ngày của chính nền tảng chưa chạm (`platformDailyLimitReached: false`).

**Vì sao chặn:** không tài liệu nào đánh chỉ mục được, không câu hỏi nào được trả lời trên bản deploy.

**Nguyên nhân (nhóm backend đọc nhật ký pod, 18/11/2026):** Google Embedding API trả **400** cho `gemini-embedding-2` vì yêu cầu gửi trường `task_type` mà mô hình này không nhận. Thêm vào đó, Secret `GEMINI_API_KEY` trên cụm đang là **chuỗi giữ chỗ**, không phải khoá thật. Ảnh `0.1.0` đang chạy là bản cũ nên lỗi hiện ra thành "không trả lời được" — vì vậy phép *Thử khoá* ngày 19/11 với khoá đúng hay khoá sai đều nhận cùng `503`, chứ không phải do pod không ra được Internet.

**Đã sửa mã (`sflow-rag/src/sflow_rag/llm/gemini.py`):** với `gemini-embedding-2`, loại tác vụ ghi thành tiền tố trong nội dung (`task: search result | query: …` cho câu hỏi, `title: … | text: …` cho đoạn tài liệu) và không gửi `task_type`; mô hình nhúng đời cũ (`gemini-embedding-001`) giữ `task_type`. Kiểm 21/11/2026: gọi Gemini thật bằng khoá của nhóm, câu hỏi và đoạn tài liệu đều nhúng ra 768 chiều; toàn bộ 809 ca kiểm thử `sflow-rag` đạt.

**Cần làm (phía cụm):** đặt khoá Gemini thật vào Secret `rag-service-secrets` qua kênh an toàn (không gửi khoá qua trò chuyện); dựng ảnh từ mã mới nhất (`0.1.2` trở lên), cập nhật `deployment.yaml`, triển khai; rồi kiểm lại như dưới.

**Kiểm:** tải lại một tài liệu thử → `INDEXED`; hỏi "Mỗi năm nhân viên được nghỉ phép bao nhiêu ngày?" → câu trả lời có trích dẫn.

**Kiểm lại 21/11/2026 (bản deploy, `ptit`, tạm bật trợ lý ở gói *Tiêu chuẩn* rồi tắt lại):** **đã hết** — nhóm backend đã đặt khoá thật vào Secret và triển khai ảnh có bản sửa.
- `sflow-rag` nhận gói mới ngay (dưới 1 giây).
- Tải *Quy chế nghỉ phép 2026.pdf* → `INDEXED`, 14 đoạn, lần thử đầu.
- "Mỗi năm nhân viên được nghỉ phép bao nhiêu ngày?" → trả lời đúng (14 ngày làm việc, cộng 1 ngày mỗi 5 năm) kèm trích dẫn `[1]`, 1,9 giây.
- "Thời tiết Hà Nội hôm nay thế nào?" → từ chối đúng (`MSG-123`), 1,3 giây.
- Ba câu tra đơn chọn đúng hàm (chi tiết đơn, việc chờ tôi, đơn của tôi), 2,1 – 2,3 giây; câu theo mã đơn vướng RBE-21.
- Mức dùng ghi 6 lượt gọi, 14 đoạn, 15.514 token, chế độ khoá nền tảng.
- Đã xoá tài liệu, phiên hỏi đáp thử và trả gói *Tiêu chuẩn* về tắt trợ lý (`/api/t/ai/*` lại trả `403 MSG-31`).

### RBE-24 — Hồ sơ quyền thiếu vai trò lấy từ chức danh · High · Hợp đồng

**Hợp đồng §5.2.1:** `GET /internal/users/me/access-profile` trả `roleIds` — mọi vai trò người hỏi đang có, gồm cả vai trò mặc định của chức danh (cùng cách tính quyền đã sửa ở BE-49). `rag-service` lọc tài liệu phạm vi vai trò theo danh sách này trước khi tìm.

**Kết quả trên bản deploy:**
- Trưởng phòng QA chỉ nhận vai *Trưởng phòng* qua chức danh (`/api/t/me` có đủ 15 quyền của vai đó). Tài liệu *Quy chế lương thưởng* phạm vi vai *Trưởng phòng*: hỏi "Thưởng cuối năm được tính như thế nào?" → từ chối `MSG-123`, như không có tài liệu.
- Quản trị gán thẳng vai *Trưởng phòng* cho chính người đó (`PUT /api/t/users/{id}/roles`), chờ hết bộ đệm, hỏi lại → trả lời có trích dẫn.
- Tài liệu phạm vi đơn vị thì người trong đơn vị đọc được bình thường; nhân viên khác vai bị từ chối đúng.

**Vì sao quan trọng:** chức danh mang vai trò mặc định là cách cấp quyền chính của tài liệu yêu cầu; tài liệu chia theo vai trò sẽ không tới được phần lớn người cần đọc.

**Cần làm:** `roleIds` của hồ sơ quyền lấy hợp của vai trò gán thẳng và vai trò mặc định của chức danh — cùng nguồn với tập quyền.

**Kiểm:** người chỉ có vai qua chức danh hỏi về tài liệu phạm vi vai đó → trả lời có trích dẫn.

**Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **không phải lỗi backend — đóng.** `internalAccessProfile` trả `roleIds` = vai trò gán thẳng ∪ vai trò mặc định của chức danh từ 11/11/2026 (`e833454`). Đối chứng trên `ptit` với cùng tệp *Quy chế lương thưởng*: (1) tài liệu phạm vi vai *Trưởng phòng* tên "… (vai Trưởng phòng) 23/11" — **cả quản trị** (đọc mọi tài liệu) lẫn trưởng phòng đã gán thẳng vai đều bị từ chối `MSG-123`; (2) cùng tệp, phạm vi toàn doanh nghiệp, tên "… (toàn doanh nghiệp) 23/11" — trả lời có nguồn; (3) cùng tên đó nhưng phạm vi vai *Trưởng phòng* — quản trị trả lời có nguồn, **trưởng phòng chỉ có vai qua chức danh trả lời có nguồn hai lần**, nhân viên khác vai bị từ chối. Vậy lọc theo vai đúng; lần từ chối ngày 21/11 là do điểm tương đồng của câu hỏi nằm sát ngưỡng có căn cứ (0,75) và tên tài liệu — được ghép vào nội dung khi nhúng — đủ làm lệch qua lại. Việc này thuộc phía `rag-service` (chọn ngưỡng, cách ghép tên tài liệu), không cần backend làm gì.

**Kiểm lại 26/11/2026 (bản deploy):** tài liệu *Quy chế lương thưởng* phạm vi vai *Trưởng phòng*, tên "… (vai Trưởng phòng) 26/11": trưởng phòng QA chỉ có vai qua chức danh hỏi "Thưởng cuối năm được tính như thế nào?" ba lần — cả ba trả lời có nguồn; nhân viên khác vai bị từ chối `MSG-123`.

**Cập nhật 27/11/2026:** giữ kết luận "không phải lỗi backend". Phần còn lại (tên tài liệu có ghi chú / ngày tháng kéo điểm sát ngưỡng xuống dưới 0,75) nằm ở commit `10ea21f` của `rag-service`; ảnh RAG không được dựng lại trong đợt này, nên vẫn cần hỏi lại ca sát ngưỡng sau khi ảnh mới lên và đánh chỉ mục lại tài liệu.

### RBE-25 — Ảnh `rag-service` trên bản deploy là bản cũ · Medium · Triển khai

**Kết quả trên bản deploy:** gửi `X-Request-Id` tới `/api/t/ai/*` — phản hồi không trả lại tiêu đề này (service Java thì có). Mã tương quan, giới hạn cỡ thân yêu cầu tải lên, ngưỡng có căn cứ đo lại với `gemini-embedding-2` (0,75) và việc nhận chuỗi giữ chỗ của tệp mẫu Secret đều nằm ở các bản sửa sau ảnh đang chạy.

**Cần làm:** khi nhánh phía trợ lý có bản mới, dựng lại ảnh từ `RAG_ROOT` mới nhất, cập nhật thẻ ảnh, triển khai.

**Kiểm:** `curl -H 'X-Request-Id: thu-1' https://sflow.io.vn/api/t/ai/sessions` (kèm mã thông báo) trả lại `X-Request-Id: thu-1`; tải tệp lớn hơn 21 MB bị chặn ngay bằng `400 MSG-84`.

**Kiểm lại 23/11/2026 (`6d83ae1`, bản deploy):** **đã hết** — manifest trỏ ảnh `2026.11.21.1` (`d89ba06`); `X-Request-Id` gửi lên được trả lại nguyên văn, yêu cầu không gửi thì nhận mã tự sinh.

### RBE-26 — Ảnh `rag-service` trên bản deploy chưa gồm các bản sửa mới · Medium · Triển khai

**Kết quả trên bản deploy (26/11/2026):** manifest `infra/apps/rag-service.yaml` của nhánh `master` vẫn trỏ ảnh `2026.11.21.1`. Lỗi `500` của trợ lý (khi backend trả lỗi ở bước tra đơn) không kèm `X-Request-Id` — đúng triệu chứng phía `rag-service` vừa sửa.

**Bản sửa của phía trợ lý chưa có trong ảnh đang chạy:**
- Bỏ phần ghi chú trong ngoặc và ngày tháng khỏi tên tài liệu khi ghép vào nội dung nhúng — câu hỏi sát ngưỡng có căn cứ không còn bị đuôi tên kéo xuống dưới ngưỡng (25/11/2026).
- Phản hồi `500` của lỗi chưa xử lý giữ mã tương quan `X-Request-Id`, dòng nhật ký lỗi ghi đúng mã để đối chiếu (26/11/2026).

**Cần làm:** dựng ảnh từ `RAG_ROOT` mới nhất, cập nhật thẻ ảnh trong `rag-service.yaml`, triển khai; sau đó **đánh chỉ mục lại** các tài liệu đã có (nội dung nhúng của tài liệu cũ vẫn mang đuôi tên).

**Kiểm:** gọi một câu hỏi làm trợ lý lỗi 500 (ví dụ tra mã đơn khi backend trả lỗi) — phản hồi có `X-Request-Id`.

**Cập nhật 27/11/2026:** **còn, không đổi ảnh** — đợt deploy backend không dựng lại `rag-service`; pod vẫn chạy `hoanglong2534/sflow-rag-service:2026.11.26.befix1`, manifest repo vẫn trỏ `ghcr.io/doan/sflow-rag-service:2026.11.21.1`. Cần xác nhận `10ea21f` và `c38fe0e` có mặt trong ảnh đang chạy; nếu chưa, dựng/push/deploy rồi đánh chỉ mục lại tài liệu cũ. Lưu ý BE-108 đã được sửa 27/11 nên không còn dùng "tra mã đơn" làm cách gây lỗi 500 như trên; phải gây lỗi bằng ca khác để kiểm `X-Request-Id`.

**Kiểm lại 28/11/2026:** **còn** — theo ghi chú deploy 27/11 ảnh vẫn là `2026.11.26.befix1` (máy kiểm không xem được pod). Ba câu tra đơn theo mã trả `500` (do BE-108) đều không có tiêu đề `X-Request-Id` trong phản hồi — đúng triệu chứng ảnh chưa gồm `c38fe0e`. Dựng lại ảnh từ `sflow-rag` mới nhất, triển khai, rồi đánh chỉ mục lại tài liệu cũ.

**Cập nhật 29/11/2026:** ảnh mới cần gồm thêm `0a0aba7`. Khi khoá nền tảng hết hạn mức **ngày** của Gemini, ảnh hiện tại trả `503 MSG-57` "thử lại sau ít phút" cho mọi câu hỏi trong nhiều giờ và đánh dấu tài liệu lỗi sau ba lần thử trong khoảng 15 phút; bản mới trả `429 MSG-122` kèm giờ mở lại, chặn câu hỏi tới mốc đó và cho đánh chỉ mục chờ đúng mốc mà không mất lần thử. Khoá của bản deploy đang dùng chung hạn mức với lần đo đánh giá chạy ở máy — nên dùng khoá của một dự án Google riêng cho bản deploy.

**Cập nhật 29/11/2026 (sau deploy):** **còn, nằm ngoài phạm vi đợt này** — chỉ deploy `frontend`, `org-service`, `ticket-service`; pod `rag-service` vẫn chạy `hoanglong2534/sflow-rag-service:2026.11.26.befix1`. BE-108 đã hết lỗi nên không còn dùng tra mã đơn để gây `500`; cần dựng ảnh mới (`c38fe0e`, `10ea21f`), deploy, đánh chỉ mục lại tài liệu cũ rồi gây lỗi `500` bằng ca khác để kiểm `X-Request-Id`.

**Kiểm lại 30/11/2026 (chiều, sau khi ảnh được dựng lại):** **đã hết** — ba dấu hiệu của các bản sửa mới đều thấy trên bản deploy: phản hồi `500` của trợ lý (lúc org-service ngừng, BE-106) có tiêu đề `X-Request-Id` (`c38fe0e`); nhân viên hỏi "Tôi có những đơn nào đang chờ duyệt?" trong phiên đã có câu hỏi trước nhận đúng đơn mình đã gửi kèm câu "không có việc nào đang chờ bạn xử lý" — trợ lý gọi cả hai hàm (`c8212e3`); hành trình trọn vẹn 68/69 phép kiểm qua API, 18/18 ca trên giao diện đang deploy. Bản xử lý hết hạn mức ngày (`0a0aba7`) không kiểm được vì khoá chưa hết hạn mức. Tài liệu cũ duy nhất ngoài dữ liệu QA (id 10) chưa được đánh chỉ mục lại; tên không có đuôi ghi chú hay ngày tháng nên không cần.

---

## 4. Phía rag-service đã chỉnh

| Chỗ | Đã làm | Vì sao |
|---|---|---|
| Đường API đơn | Gọi `/api/tickets/…` thay vì `/api/t/tickets/…` khi gọi thẳng `ticket-service:8085` trong cụm | ticket-service chỉ nhận `/api/tickets/**` (Traefik bỏ `/t`, `backend-ingress-route.yaml:1-8`). Tài liệu ghi `/api/t/tickets`; backend đổi về đúng tài liệu thì `rag-service` chỉ sửa một hằng |
| Secret | Ba bí mật dùng chung đọc từ `sflow-backend-secrets`; khoá Gemini ở `rag-service-secrets` | Cùng giá trị với service Java mà không phải sao chép |
| Bảng tri thức trùng tên | Lần chạm đầu gặp bảng do service khác tạo thì trả `503 MSG-51` và ghi rõ tên bảng ở nhật ký | Trước đó lỗi giữa chừng thành `500` khó dò |
| Luật Traefik, địa chỉ nền tảng | Ghi rõ trong `sflow-rag/deploy/k8s/README.md` | RBE-01, RBE-15 |
| `meta.sort` của danh sách *(06/11/2026)* | Trả chuỗi `trường,chiều` (nhiều cặp nối bằng `;`) thay vì mảng | Cùng kiểu `String` với `PageMeta` của `libs/common` và kiểu trang của frontend |
| Mã tương quan *(19/11/2026)* | `rag-service` tự sinh `X-Request-Id` khi người gọi không gửi, trả lại trong phản hồi, ghi `requestId=…` vào mọi dòng nhật ký | Khớp cách service Java làm từ RBE-18; trước đó chỉ chuyển tiếp mã có sẵn, mà Traefik không sinh mã |
| Chặn cỡ thân yêu cầu tải tệp *(19/11/2026)* | Yêu cầu multipart quá 21 MB bị trả 400 "Tệp không hợp lệ…" trước khi Starlette nhận trọn thân | Trước đó thân yêu cầu được nhận hết và ghi ra tệp tạm trước cả bước kiểm mã thông báo — một yêu cầu rất lớn, kể cả chưa đăng nhập, chiếm đĩa của pod |
| Hướng dẫn triển khai *(19/11/2026)* | `sflow-rag/deploy/k8s/README.md` ghi thêm cách script phát hành của repo backend dựng ảnh từ `RAG_ROOT` và tạo `rag-service-secrets` từ `.env.rag` | Repo backend bắt đầu dựng ảnh `rag-service` cùng các service Java (`79e032c`) |
| Cổng thử giao diện *(06/11/2026, chỉ lúc dev)* | Backend giả lập có thêm đăng nhập, `/me`, ô chọn phạm vi và chuyển tiếp `/api/t/(ai|knowledge)` sang `rag-service` | Để kiểm cả giao diện thật với `rag-service` khi chưa nối được backend thật. Không ảnh hưởng hợp đồng |
| Khuôn mã đơn *(23/11/2026)* | Hàm xem chi tiết đơn nhận mã mẫu đơn gồm chữ, số, `_`, `-`, dài 2–30 ký tự, được bắt đầu bằng chữ số — đúng luật mã mẫu đơn của service mẫu đơn | Mã như `NGHI-PHEP-202611-0001` trước đó bị coi là sai dạng (RBE-21) |
| Tên tài liệu khi nhúng *(25/11/2026, commit `10ea21f`)* | Bỏ phần ghi chú trong ngoặc và ngày tháng ở đuôi tên tài liệu trước khi ghép vào chữ nhúng; tên hiển thị và trích dẫn không đổi | Đuôi như *"(vai Trưởng phòng) 23/11"* đủ kéo câu hỏi sát ngưỡng xuống dưới 0,75 (RBE-24). Chưa có trong ảnh deploy — 27/11 vẫn chưa dựng lại (RBE-26) |
| Mã tương quan ở lỗi 500 *(26/11/2026, commit `c38fe0e`)* | Lớp gắn `X-Request-Id` tự dựng phản hồi 500 cho lỗi chưa xử lý khi phản hồi chưa bắt đầu; dòng nhật ký của lỗi ghi đúng mã | Trước đó phản hồi 500 được dựng ở lớp ngoài cùng của Starlette, đi vòng qua lớp gắn mã — đúng lúc cần đối chiếu nhật ký nhất thì thiếu mã; 27/11 cần xác nhận có trong ảnh đang chạy (RBE-26) |
| Mô tả hàm tra cứu đơn *(30/11/2026, commit `c8212e3`)* | Hàm *đơn của tôi* nói rõ gồm "đơn của tôi đang chờ duyệt"; hàm *việc chờ tôi xử lý* chỉ là bước của đơn người khác gửi; câu "tôi có đơn nào đang chờ duyệt" không rõ nghĩa thì gọi cả hai | Trên bản deploy, nhân viên hỏi câu đó trong phiên đã có câu hỏi trước bị hiểu thành việc chờ mình duyệt và nhận "Không tìm thấy đơn phù hợp" (đo bằng Gemini thật: chọn sai 3/3 → 0/3). Chưa có trong ảnh deploy (RBE-26) |

Không đổi: kiểm mã thông báo (đã khớp), đọc lỗi (không đòi `fields`), mô hình **mỗi tenant một CSDL**.

## 5. Cách kiểm lại sau khi sửa

**Bộ kiểm hợp đồng** của `rag-service` gọi thẳng các service Java (trong cụm, hoặc `kubectl port-forward` ra máy). Cần dữ liệu mẫu tương đương `sflow-rag/dev/be_stub/seed/` (tenant `minhlong`, `daiviet`, các id đơn trong ca kiểm):

```bash
cd sflow-rag
uv run pytest -m contract \
  --platform-url=http://localhost:8087 \
  --org-url=http://localhost:8082 \
  --ticket-url=http://localhost:8085 \
  --internal-token="$SFLOW_INTERNAL_TOKEN"
```

Ca trượt nêu tên điểm cuối và trường lệch.

**Trên bản deploy**, với `TOKEN` là mã thông báo quản trị của một doanh nghiệp mà gói **có trợ lý** (`ptit` đang ở gói *Tiêu chuẩn*, tắt trợ lý — `/api/t/ai/*` trả `403 MSG-31` là đúng). Làm RBE-23 trước:

```bash
# Đơn của tôi — mỗi dòng phải có form.formName, currentStep, assignee, dueDate, overdue (RBE-11)
curl -s -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/tickets/mine?size=2"
# Trợ lý — phải là phản hồi của rag-service (RBE-01), danh sách phiên hỏi đáp
curl -s -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/ai/sessions"
# Kho tri thức — 200 với người có KNOWLEDGE_MANAGE (đã đạt 19/11); 503 MSG-51 nghĩa là chưa vào được CSDL doanh nghiệp
curl -s -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/knowledge/documents"
# Hỏi đáp — phải có câu trả lời, không phải 503 MSG-57 (RBE-23); hỏi theo mã đơn mới (RBE-21)
curl -s -X POST -H "Authorization: Bearer $TOKEN" "https://sflow.io.vn/api/t/ai/sessions"
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"question":"Mỗi năm nhân viên được nghỉ phép bao nhiêu ngày?"}' "https://sflow.io.vn/api/t/ai/sessions/<id>/messages"
```

## Ghi chú xử lý 21/11/2026 — bản deploy `2026.11.21.1`

- **Đã sửa phía backend Java:** RBE-11 (`form.category` ở chi tiết đơn), RBE-16 (gọi đủ 3 điểm nội bộ: xuất/ẩn danh/dung lượng tệp tri thức; lỗi RAG không bị giấu khi xuất dữ liệu, ghi `RAG_ANONYMIZE_PENDING` khi ẩn danh chưa xong), RBE-18 phần backend (trả lại `X-Request-Id`), RBE-21 (mã đơn theo khuôn `<FORM_CODE>-<yyyyMM>-<0001>`), RBE-24 (hồ sơ quyền gồm vai trò lấy từ chức danh).
- **RBE-25:** manifest `infra/apps/rag-service.yaml` và `deploy.sh` đã dùng tag `2026.11.21.1`; ảnh `rag-service` được dựng/push/deploy từ `sflow-rag` mới nhất với tag này trong đợt deploy. Cần kiểm lại bằng `curl -H 'X-Request-Id: thu-1' …/api/t/ai/sessions` (phải trả lại tiêu đề) và tải tệp >21 MB (phải bị chặn `400 MSG-84`) trước khi đóng.
- **Cập nhật 21/11 (bản `2026.11.21.2`):** tag ảnh được bump lên `2026.11.21.2` để kèm bản sửa migration V16 (`ticket_approval_logs.ticket_id`/`step_id` đổi `UUID` → `BIGINT`, khớp `tickets.id BIGSERIAL` và kiểu `long` phía Java); bản `2026.11.21.1` migrate V16 lỗi và chưa apply được trên tenant. **Đã kiểm lại RBE-25 trên bản `2026.11.21.2` (21/11):** `curl` với `X-Request-Id: thu-1` tới rag-service trả lại đúng tiêu đề; gửi multipart `Content-Length` 21,5 MB trả `400 MSG-84` ("dung lượng tối đa 20 MB") kèm `X-Request-Id` — đạt.
- **Không sửa trong repo backend:** mã nguồn của `sflow-rag` ( correlation ID, giới hạn cỡ tải lên, ngưỡng `gemini-embedding-2`) thuộc repo product; bản deploy chỉ dùng lại code đã sửa của nhánh trợ lý. Chưa có kết quả kiểm lại với Gemini thật sau khi deploy bản này.

## Ghi chú xử lý 25/11/2026 — chưa deploy

- **Backend đã sửa trong local:** RBE-21 (BE-108: ô tìm `q` trên danh sách đơn chạy được, kể cả tra cứu theo mã của trợ lý) và RBE-16 (BE-92: xuất dữ liệu cá nhân không còn trả 500 trước khi gọi phần trợ lý). `mvn -q test` toàn reactor đạt. Các thay đổi chưa commit, chưa deploy; bản `912ad4c` trên `sflow.io.vn` vẫn lỗi.
- **RAG đã sửa trong repo product:** commit `10ea21f` — bỏ ghi chú/ngày tháng ở đuôi tên tài liệu khi ghép vào chữ nhúng; không đổi hợp đồng backend, không đổi tên hiển thị hay trích dẫn. Đây là phần còn lại của RBE-24, vốn đã được xác định **không phải lỗi backend** ngày 23/11.
- **Cần làm trước khi đóng:** deploy mã backend local (kèm migration `V19` của `org-service` cho BE-06), dựng lại ảnh `rag-service` từ `10ea21f`, rồi chạy lại ba ca trong mục *Cập nhật sửa lỗi 25/11/2026* ở §2; cập nhật kết quả thật vào RBE-16, RBE-21, RBE-24.

## Ghi chú xử lý 27/11/2026 — backend đã deploy, ảnh RAG giữ nguyên

- **Backend:** ba commit local của nhánh `master` (`6fe8f92`, `af436fa`, `24c7812`, **chưa push**) đã dựng/deploy: `ticket-service:2026.11.27.befix2` (BE-108 → RBE-21 hết chặn phía backend), `org-service:2026.11.27.befix4` (BE-06 và các sửa nền tảng; RBE-16 giữ đạt), auth/form/workflow cùng mốc `befix2`. Test toàn reactor 115 tests / 0 fail. Chưa QA hỏi lại trợ lý bằng mã đơn thật nên **chưa đóng RBE-21**.
- **RAG:** không rebuild trong đợt này; pod vẫn `hoanglong2534/sflow-rag-service:2026.11.26.befix1`, manifest repo vẫn trỏ `ghcr.io/doan/sflow-rag-service:2026.11.21.1`. **RBE-26 còn**; cần xác nhận `10ea21f`, `c38fe0e` có trong ảnh, nếu chưa thì dựng/push/deploy và **đánh chỉ mục lại tài liệu cũ** (nội dung nhúng vẫn mang đuôi tên). Không đụng secret hay `.github/`.
- **Trước khi đóng:** chạy ba ca ở §2 *Cập nhật 27/11/2026*: tra đơn theo mã thật (RBE-21), gây lỗi 500 để kiểm `X-Request-Id` (RBE-26), hỏi câu sát ngưỡng của trưởng phòng chỉ có vai qua chức danh (phần còn của RBE-24).

---

**Lịch sử phiên bản:** v1.0 — 05/11/2026 — Bản đầu: đối chiếu backend `c712d1d` với hợp đồng tích hợp `rag-service`, 17 việc RBE-01 → RBE-17, phần `rag-service` đã chỉnh, cách kiểm lại. Cùng ngày, soát lại từng mục hợp đồng: thêm RBE-18 (mã tương quan); RBE-02 thêm rủi ro bảng tenant ở schema `public` và quyền tạo bảng của tài khoản tenant; RBE-03 thêm `rag_schema_version`, `sflow_vi`; RBE-05 thêm quy tắc trạng thái, nguồn cờ trợ lý, mục tiêu 200 ms; sửa RBE-10 (cờ trợ lý đọc `features_json.ai`); RBE-13 lưu ý khoá phiên bản mẫu đơn. · v1.1 — 06/11/2026 — Kiểm lại với backend `main` `f9dee1e`: RBE-04 xong một phần, các việc chặn vẫn còn; thêm RBE-19 (đơn liên quan tới tôi trả 500); `rag-service` chỉnh `meta.sort` và thêm cổng thử giao diện ở backend giả lập. · v1.2 — 15/11/2026 — Kiểm lại với backend `main` `d2936dc` và bản deploy: 9 việc đã hết, 6 việc đã có trong mã chờ gọi thật, 2 việc chờ có đơn, RBE-05 và RBE-14 còn một phần; thêm RBE-20 (CSDL riêng của doanh nghiệp thiếu `vector`, `unaccent`). · v1.3 — 16/11/2026 — Đối chiếu lại sau khi thu gọn phạm vi đặc tả: lời gọi của `rag-service` không chạm phần đã gỡ, không thêm việc RBE; danh mục quyền còn 37. · v1.4 — 19/11/2026 — Kiểm lại với backend `7d6b13f`, `79e032c` và bản deploy: RBE-03, 05, 06, 09, 11, 13, 14, 20 đã hết, RBE-07, 08 hết phần gọi được, RBE-11 còn thiếu `form.category` ở chi tiết đơn; RBE-23 chẩn đoán là pod không ra được Internet; thêm RBE-21 (định dạng mã đơn), RBE-22 (manifest `rag-service` chưa đưa vào repo backend), RBE-23 (bản deploy không gọi được Gemini — chặn hỏi đáp và đánh chỉ mục). · v1.5 — 21/11/2026 — RBE-23 ghi đúng nguyên nhân theo nhật ký pod của nhóm backend (`gemini-embedding-2` từ chối `task_type`, Secret khoá Gemini là chuỗi giữ chỗ) — mã đã sửa, chờ đặt khoá thật và triển khai; thêm kết quả kiểm E2E 18/11 của nhóm backend (RBE-20 chạy trên `ptit`). · v1.6 — 21/11/2026 — RBE-22, RBE-23 đã hết: manifest `rag-service` đủ trong repo backend, khoá Gemini thật đã đặt — trợ lý trên bản deploy đánh chỉ mục và trả lời kèm trích dẫn; RBE-21 còn. · v1.7 — 21/11/2026 — kiểm lại toàn bộ trợ lý trên bản deploy với backend `d6c591c`: RBE-07, RBE-08 đã hết; RBE-11, RBE-16, RBE-21 còn; thêm RBE-24 (vai trò lấy từ chức danh không vào hồ sơ quyền), RBE-25 (ảnh `rag-service` trên bản deploy là bản cũ). · v1.8 — 23/11/2026 — Kiểm lại với backend `6d83ae1` trên bản deploy: RBE-11, RBE-25 đã hết; RBE-24 không phải lỗi backend (đối chứng cho thấy lọc theo vai đúng, lần từ chối do điểm sát ngưỡng); RBE-21 hết phía backend theo mã, phía trợ lý nới khuôn mã mẫu đơn; RBE-16 còn vì xuất dữ liệu cá nhân 500. · v1.9 (25/11/2026) — kiểm lại với bản deploy có hành vi nhánh `master`: RBE-21 còn, đổi nguyên nhân sang BE-108 (danh sách đơn kèm ô tìm kiếm trả 500) · v1.10 (25/11/2026) — ghi bản sửa local: BE-108 và BE-92 đã sửa trong backend (RBE-21, RBE-16 chờ deploy rồi kiểm lại), RAG commit `10ea21f` bỏ ghi chú/ngày tháng khỏi tên tài liệu lúc nhúng (phần còn của RBE-24); thêm mục kiểm lại sau deploy, cập nhật §4 và lịch sử xử lý · v1.11 — 26/11/2026 — Kiểm lại với bản deploy chạy năm commit mới của nhánh `master`: RBE-16 hết; RBE-21 còn (nguyên nhân BE-108 nay đã rõ); RBE-24 giữ kết luận; thêm RBE-26 (dựng lại ảnh `rag-service`); `rag-service` giữ mã tương quan ở phản hồi 500. · v1.12 (27/11/2026) — ghi deploy backend: BE-108 (`ticket-service:2026.11.27.befix2`) gỡ chặn phía backend cho RBE-21, chờ QA hỏi lại; RBE-26 vẫn còn vì không dựng lại ảnh RAG (`2026.11.26.befix1`); thêm mục cập nhật 27/11 trong §2, ghi chú RBE-21/24/26, §4 và *Ghi chú xử lý 27/11*. · v1.13 — 28/11/2026 — kiểm lại trợ lý sau bản deploy backend 27/11: RBE-24, RBE-11, RBE-16, RBE-25 giữ đạt; RBE-21 còn (BE-108 vẫn lỗi trên PostgreSQL); RBE-26 còn (phản hồi 500 vẫn thiếu `X-Request-Id`). · v1.14 — 29/11/2026 — RBE-21 hết phía backend (BE-108 hết), chờ hỏi lại trợ lý khi khoá Gemini còn hạn mức; RBE-26: ảnh mới cần gồm thêm bản xử lý hết hạn mức ngày. · v1.15 — 29/11/2026 — gộp ghi chú sau deploy 29/11 của nhóm backend: RBE-21 chặn backend đã gỡ (chờ hỏi lại trợ lý), RBE-26 ảnh `rag-service` vẫn bản 26/11. · v1.16 — 30/11/2026 — hành trình trọn vẹn của trợ lý trên bản deploy (kho tri thức, hỏi đáp có trích dẫn, phạm vi đọc, tra đơn, giao diện): RBE-21 hết; RBE-26 còn, ảnh mới cần gồm thêm `c8212e3`; §4 thêm mô tả hàm tra cứu đơn. · v1.17 — 30/11/2026 (chiều) — kiểm lại sau khi ảnh `rag-service` được dựng lại: RBE-26 hết; hành trình trọn vẹn 68/69 qua API, 18/18 ca giao diện trên bản deploy.
