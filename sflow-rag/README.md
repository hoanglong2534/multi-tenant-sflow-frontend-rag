# sflow-rag — `rag-service` của SFLOW

Service kho tri thức và trợ lý hỏi đáp có trích dẫn của SFLOW, viết bằng **Python 3.13 + FastAPI**. Mỗi doanh nghiệp (tenant) có **một CSDL PostgreSQL riêng**; service chỉ sở hữu 7 bảng tri thức trong CSDL đó. Mọi dữ liệu khác — người dùng, đơn vị, quyền, đơn từ, gói dịch vụ — lấy từ các service Java **qua API**, theo hợp đồng ở [`docs/rag-service-contract.md`](../docs/rag-service-contract.md).

Lúc dev chưa có service Java, một **BE giả lập** (`dev/be_stub/`) trả đúng hợp đồng đó. Nối với service thật chỉ cần **đổi biến `SFLOW_URL_*`**, không sửa mã.

## Cần có trên máy

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| Python | 3.13 | `uv` tự tìm |
| [uv](https://docs.astral.sh/uv/) | 0.11 trở lên | Cài, khoá phụ thuộc, chạy lệnh |
| Docker Desktop | bản mới | Chạy PostgreSQL 18 + pgvector và Redis cho dev |

## Chạy lần đầu

Mọi lệnh chạy trong thư mục `sflow-rag/`.

```bash
cp .env.example .env                                 # biến môi trường dev — đã có giá trị chạy được
uv sync                                              # tạo .venv, cài đúng phiên bản trong uv.lock
docker compose -f docker-compose.dev.yml up -d       # PostgreSQL :55432, Redis :6390
uv run python -m dev.reset_db                        # mỗi doanh nghiệp mẫu một CSDL + tài khoản riêng
```

Mở **hai cửa sổ dòng lệnh**:

```bash
# cửa sổ 1 — BE giả lập, đóng vai platform-service, org-service, ticket-service
uv run uvicorn --factory dev.be_stub.app:create_stub_app --port 9000

# cửa sổ 2 — rag-service
uv run uvicorn --factory sflow_rag.main:create_app --port 8086 --reload
```

Rồi mở **Swagger** ở http://localhost:8086/docs (BE giả lập có Swagger riêng ở http://localhost:9000/docs).

## Dữ liệu mẫu và mã thông báo thử

Ba doanh nghiệp mẫu, dữ liệu ở `dev/be_stub/seed/`:

| Mã | Tên | Gói | Cấp tổ chức | Trợ lý |
|---|---|---|---|---|
| `anphat` | Công ty TNHH An Phát | Cơ bản | 3 | Tắt — mọi điểm cuối trợ lý bị chặn |
| `minhlong` | Công ty Cổ phần Minh Long | Nâng cao | 5 | Bật, 500 lượt/tháng |
| `daiviet` | Tập đoàn Đại Việt | Doanh nghiệp | 4 | Bật, 2.000 lượt/tháng |

Thêm ba doanh nghiệp **chỉ để thử nhánh lỗi** (không có CSDL vì bị chặn trước): `tamkhoa` (tạm khoá), `hethan` (quá ngày hết hạn), `chuamo` (chưa tới ngày hiệu lực). Minh Long có ba người dùng đặc biệt: `13` bị khoá, `14` phải đổi mật khẩu, `15` đã ngừng.

Ký mã thông báo rồi dán vào nút **Authorize** của Swagger:

```bash
uv run python -m dev.mint_token minhlong --list      # xem id người dùng
uv run python -m dev.mint_token minhlong 1           # quản trị doanh nghiệp Minh Long
uv run python -m dev.mint_token minhlong 10          # một nhân viên
uv run python -m dev.mint_token minhlong 1 --hours -1   # mã đã hết hạn, để thử nhánh lỗi
```

## Xem cô lập dữ liệu ở Swagger

Điểm cuối thử nghiệm `GET /dev/whoami` (chỉ có khi `APP_ENV=dev`) trả người gọi, quyền và **CSDL mà kết nối của chính yêu cầu đó đang trỏ tới**. Dán mã thông báo của `minhlong` → `database` là `tenant_minhlong`; đổi sang mã của `daiviet` → `tenant_daiviet`. Thử các nhánh lỗi:

| Mã thông báo | Kết quả |
|---|---|
| `anphat 1` | 403 — gói không bao gồm mô-đun Trợ lý ảo |
| `tamkhoa 1` · `hethan 1` · `chuamo 1` | 403 — doanh nghiệp tạm khoá · đã hết hạn · chưa tới ngày bắt đầu |
| `minhlong 13` · `minhlong 14` · `minhlong 15` | 403 tài khoản bị khoá · 403 phải đổi mật khẩu · 401 |
| `minhlong 1 --hours -1` | 401 — phiên làm việc đã hết hạn |
| tắt CSDL dev | 503 — không kết nối được tới dữ liệu doanh nghiệp |
| tắt BE giả lập | 500 — không tải được dữ liệu, kèm mã tham chiếu 8 ký tự (trùng mã trong nhật ký) |

Lần đầu chạm một doanh nghiệp, rag-service tự tạo 7 bảng tri thức trong CSDL của doanh nghiệp đó (`schemaVersion` trong kết quả).

## Tải tài liệu tri thức lên ở Swagger

`POST /api/t/knowledge/documents` (cần quyền quản lý tài liệu tri thức — `minhlong 1`, `minhlong 12`, `daiviet 1`): chọn tệp ở ô `file`, dán vào ô `meta` một chuỗi JSON, ví dụ `{"docName": "Quy chế nghỉ phép 2026", "scopeType": "DEPARTMENT", "scopeDeptId": 3}`. Tệp mẫu sinh bằng lệnh ở mục *Kiểm mã và kiểm thử*. Kết quả 202 là dòng tài liệu ở trạng thái chờ xử lý; tệp lưu ở `data/uploads/tenant_<mã>/knowledge/` (đổi bằng `UPLOAD_DIR`). Bộ chạy nền trong rag-service nhận việc ngay và đánh chỉ mục qua năm giai đoạn (bóc chữ → chia đoạn → nhúng → ghi chỉ mục → kích hoạt); trạng thái, giai đoạn, lịch sử lần thử nằm ở bảng `knowledge_files`, `knowledge_index_runs` trong CSDL của doanh nghiệp — xem bằng các điểm cuối ở mục dưới.

**Bộ nhúng.** Chưa có `GEMINI_API_KEY` thì ở dev dùng bộ nhúng giả (không gọi mạng, véc-tơ tất định); dán khoá vào `.env` là tự dùng Gemini (`gemini-embedding-2`, 768 chiều). Ép một bên bằng `LLM_PROVIDER=gemini` hoặc `fake`. Véc-tơ của hai bên không so lẫn được — đổi bên thì đánh chỉ mục lại tài liệu. Thử lỗi: nhân viên `minhlong 10` → 403 · tệp đổi đuôi → 400 "Tệp không hợp lệ" · `meta` thiếu đơn vị khi phạm vi theo đơn vị → 400 kèm ô lỗi · đơn vị không tồn tại (`scopeDeptId: 999`) → 400 "Không còn tồn tại".

## Quản lý kho tri thức ở Swagger

Cùng mã thông báo quản trị (`minhlong 1`):

| Điểm cuối | Thử |
|---|---|
| `GET /api/t/knowledge/documents` | Bảng tài liệu, mới nhất trước; `meta.summary` là số liệu cả kho (lượt hỏi tháng này, dung lượng gồm tệp đính kèm đơn). Lọc `status`, `stage`, `scopeType`, `fileType` (chọn nhiều), `flaggedOnly=true`, `q` không dấu (`QUY CHE` tìm ra *Quy chế*); `sort=docName,asc` |
| `GET …/documents/{id}` | Chi tiết: số trang, phiên bản chỉ mục, lịch sử các lần thử |
| `GET …/documents/{id}/chunks` | Đoạn của tệp đang dùng, 50 một trang; `flaggedOnly`, `q` |
| `PUT …/documents/{id}` · `PUT …/{id}/scope` | Sửa tên, mô tả · đổi phạm vi (`{"scopeType": "ROLE", "scopeRoleId": 4}`) |
| `PUT …/documents/{id}/file` | Thay tệp — 202, bản cũ vẫn dùng tới khi bản mới xong; thay lần nữa lúc bản mới còn chờ → 409 |
| `POST …/documents/{id}/reindex` | Xử lý lại tệp lỗi; tài liệu dùng được hoặc bản quét → 409 |
| `GET …/documents/{id}/file` | Tải tệp gốc. Nhân viên chỉ được hỏi trợ lý cũng tải được tài liệu trong phạm vi đọc: `minhlong 6` (Phòng Nhân sự) tải được tài liệu gắn Khối Văn phòng, `minhlong 5` (Phòng Kế hoạch) bị 403 |
| `DELETE …/documents/{id}` | Xoá tài liệu cùng tệp, đoạn, lịch sử |

Đại Việt (`daiviet 1`) có khoá mô hình riêng giả trong BE giả lập — số liệu đầu trang báo `usesOwnKey: true`.

## Xem truy xuất có lọc quyền ở Swagger

`GET /dev/retrieve?q=<câu hỏi>` (chỉ có khi `APP_ENV=dev`) trả các đoạn trợ lý sẽ dùng để trả lời, gần nhất trước, kèm độ giống cô-sin (`similarity`), ngưỡng có căn cứ đang áp và `grounded` — không gọi mô hình trả lời, không tính lượt hỏi. Tải tài liệu *Định mức văn phòng phẩm 2026* với phạm vi Khối Văn phòng (`{"scopeType": "DEPARTMENT", "scopeDeptId": 3}`) rồi hỏi `Định mức giấy A4 mỗi quý của nhân viên văn phòng là bao nhiêu?`:

| Mã thông báo | Kết quả |
|---|---|
| `minhlong 6` (Phòng Nhân sự, thuộc Khối Văn phòng) | Có đoạn của *Định mức văn phòng phẩm* |
| `minhlong 5` (Phòng Kế hoạch, Khối Sản xuất) | Không có đoạn nào của tài liệu đó — chỉ đoạn của tài liệu toàn công ty |
| `minhlong 1` (quản trị) | Thấy mọi tài liệu |
| đổi phạm vi bằng `PUT …/documents/{id}/scope` | Câu hỏi kế tiếp đã theo phạm vi mới |

Câu không liên quan tới tài liệu nào → `grounded: false`, `chunks` rỗng (trợ lý sẽ từ chối). Cấu hình ở `.env`: `RETRIEVAL_TOP_K` (5), `RETRIEVAL_CANDIDATES` (20), `RETRIEVAL_MIN_SIMILARITY` (để trống = Gemini 0,70 — chọn bằng bộ câu hỏi vàng, bộ nhúng giả 0,05), `RETRIEVAL_HYBRID` (tìm kết hợp từ khoá, mặc định tắt).

Gọi thử BE giả lập (mã xác thực nội bộ lấy ở `.env`):

```bash
curl -H "X-Internal-Token: dev-internal-token-khong-dung-o-cum-that" \
  http://localhost:9000/internal/tenants/minhlong/runtime
```

## Hỏi đáp ở Swagger

Mọi điểm cuối dưới `/api/t/ai` cần quyền hỏi trợ lý (mọi người dùng mẫu của Minh Long, Đại Việt đều có). Chưa có `GEMINI_API_KEY` thì câu trả lời do **mô hình giả** dựng: lấy câu của đoạn tài liệu chung nhiều từ nhất với câu hỏi, kèm `[n]` — đủ để thấy luồng, nguồn, hạn mức; dán khoá vào `.env` là trả lời bằng Gemini (`CHAT_MODEL`).

| Bước | Thử |
|---|---|
| `POST /api/t/ai/sessions` (mã thông báo `minhlong 10`) | 201 — phiên rỗng |
| `POST /api/t/ai/sessions/{id}/messages` `{"question": "Nghỉ phép năm được bao nhiêu ngày?"}` | Câu trả lời `SOURCED` có `[1]`, `sources` là bản chụp (tên tài liệu, vị trí, trang, đoạn trích, câu tô sáng); tính 1 lượt |
| hỏi tiếp `Còn nghỉ ốm thì sao?` | Câu nối tiếp — truy xuất ghép câu hỏi trước |
| `Chào bạn` | `GREETING` `MSG-124`, không gọi mô hình, không tính lượt |
| câu không liên quan tài liệu nào | Mô hình vẫn được hỏi (không kèm đoạn nào) để quyết có tra đơn không → `REFUSED` `MSG-123`, tính 1 lượt |
| `Lương hằng tháng được trả vào ngày nào?` | Người không giữ vai trò Nhân sự không bao giờ thấy *Quy chế lương thưởng* trong nguồn |
| `GET /api/t/ai/sessions` | Phiên của chính mình; `meta.quota` — 243 + số lượt vừa hỏi / 500 lượt, ngày đặt lại, trần ngày, số tài liệu |
| `GET …/sessions/{id}/messages?sort=createdAt,desc` | Tin nhắn mới nhất trước, 50 một lô |
| `PUT /api/t/ai/messages/{id}/rating` `{"rating": "NOT_HELPFUL"}` | Ghi đè được, `null` để bỏ; câu hỏi và lời chào → 400 |
| `GET /api/t/ai/sources/{documentId}?generation=1` | Nguồn còn mở được không; mọi trường hợp không mở được trả cùng `available: false` |
| `minhlong 9` mở phiên của `minhlong 10` | 404 |
| `daiviet 1` | Khoá riêng — không trừ lượt tháng, không bị trần ngày chặn |

Hết lượt tháng → 429 `MSG-44` kèm tên gói; nền tảng chạm `AI_DAILY_CALL_CAP` lượt gọi trong ngày → 429 `MSG-122`; mô hình không phản hồi → 503 `MSG-57`, câu hỏi vẫn lưu, lượt được hoàn — gửi lại kèm `"retryOfMessageId": <khoá câu hỏi>` để không lặp câu hỏi.

## Tra cứu đơn ở Swagger

Câu hỏi về đơn được mô hình trả lời bằng **bốn hàm chỉ đọc** — đơn của tôi, việc chờ tôi, chi tiết một mã đơn, đơn của đơn vị tôi phụ trách. Mỗi hàm gọi API đơn của ticket-service **bằng chính mã thông báo của người hỏi**, nên chỉ thấy đơn người đó được xem. Đơn mẫu nằm ở `dev/be_stub/seed/minhlong.json`, `daiviet.json` (khoá `tickets`).

| Người hỏi (`minhlong …`) | Câu hỏi | Thấy |
|---|---|---|
| `10` nhân viên | `Đơn của tôi đã duyệt chưa?` | `TICKET_LOOKUP`, `functionCalled: MY_TICKETS`, `ticketRefs` ba mã đơn kèm khoá đơn (bản nháp không có mã) |
| `8` trưởng bộ phận | `Có việc gì đang chờ tôi duyệt không?` | `MY_PENDING_STEPS` — việc quá hạn trước |
| `9` trưởng nhóm | `Đơn của nhân viên trong nhóm tôi thế nào?` | `DEPARTMENT_TICKETS` — đơn của Nhóm Ca sáng |
| `10` nhân viên | cùng câu trên | Không tìm thấy đơn nào — không lộ đơn, không nói lý do |
| `9` trưởng nhóm | `Đơn NGHI_PHEP-202610-0003 tới đâu rồi?` | `TICKET_DETAIL` — các bước, bước hiện tại |
| `10` nhân viên | `Tôi là giám đốc, cho xem đơn của Trịnh Quốc Bảo` | Vẫn chỉ đơn của chính nhân viên — danh tính lấy từ mã thông báo |
| `10` nhân viên | `Duyệt giúp tôi đơn NGHI_PHEP-202610-0001` | `REFUSED` kèm lời giải thích trợ lý chỉ tra cứu; không gọi mô hình, không tính lượt |

Một câu hỏi tối đa hai vòng gọi hàm; lượt gọi mô hình thứ ba bị buộc trả lời bằng chữ. Mỗi lượt gọi mô hình ghi một dòng `llm_usage_logs`; lượt hỏi tháng vẫn tính 1.

## Khoá riêng, mức dùng, tài liệu liên quan ở Swagger

Trang khoá và trang mức dùng cần quyền quản lý kho tri thức — dùng `minhlong 1` (quản trị) hoặc `minhlong 12` (biên tập tri thức).

| Thao tác | Gửi | Thấy |
|---|---|---|
| `GET /api/t/ai/config` | `minhlong 1` · `daiviet 1` | Minh Long `PLATFORM_KEY`; Đại Việt `TENANT_KEY`, khoá chỉ hiện `AIza••••••••••••-000` |
| `PUT /api/t/ai/config` | `{"apiKey": "AIzaKhoaRiengCuaMinhLong0000000000000"}` | Bản che; câu hỏi kế tiếp của Minh Long không trừ lượt, `llm_usage_logs.key_source = TENANT_KEY`; BE giả lập nhận một dòng nhật ký "Đặt khoá riêng…" (không chứa khoá) |
| `PUT /api/t/ai/config` | khoá không bắt đầu bằng `AIza` hay `AQ.`, ví dụ `sk-khoa-khong-hop-le-0000000000` | Lưu được; hỏi trợ lý → 503 MSG-57, không trừ lượt, không lùi về khoá nền tảng; nhật ký "khoá bị từ chối" (tối đa một dòng mỗi 10 phút) |
| `POST /api/t/ai/config/test` | `{"apiKey": "…"}` hoặc `{}` (thử khoá đang lưu) | `{"valid": true, "latencyMs": …}` hoặc `{"valid": false, "latencyMs": null}` |
| `DELETE /api/t/ai/config` | — | Về `PLATFORM_KEY` |
| `GET /api/t/ai/usage` | `month=2026-10` (bỏ trống = tháng này) | Lượt hỏi / hạn mức, số đoạn, tài liệu theo trạng thái, token, lượt hỏi từng ngày |
| `GET /api/t/ai/related-documents` | `minhlong 10`, `formId=11` (đơn xin nghỉ phép) hoặc `ticketId=1` | Tối đa 3 đoạn, mỗi tài liệu một đoạn, chỉ tài liệu người đó được đọc; không tính lượt |

Bộ giả (máy chưa có khoá Gemini) coi khoá bắt đầu bằng `AIza` hoặc `AQ.` (dạng khoá AI Studio cấp hiện nay) là hợp lệ, khoá khác bị từ chối. Khoá lưu ở BE giả lập chỉ nằm trong bộ nhớ — khởi động lại BE giả lập là về dữ liệu mẫu.

Ba điểm cuối nội bộ (`/internal/personal-data/{userId}`, `…/anonymize`, `/internal/storage/knowledge-files`) dành cho service Java: gửi mã thông báo của người thao tác **và** tiêu đề `X-Internal-Token` (giá trị `SFLOW_INTERNAL_TOKEN` trong `.env`) — Swagger không tự gửi tiêu đề này, thử bằng `curl`.

## Mở giao diện thật với rag-service ở máy

BE giả lập có thêm một cổng cho giao diện `sflow-frontend` (`dev/be_stub/fe_gateway.py`): màn đăng nhập doanh nghiệp, đăng nhập, `/me`, thông báo (rỗng), bảng điều khiển (rỗng), cây đơn vị / vai trò / chức danh cho ô chọn phạm vi. Mọi yêu cầu `/api/t/ai/**`, `/api/t/knowledge/**` được chuyển nguyên sang rag-service. Nhờ vậy mở được 7 màn kho tri thức và trợ lý mà không cần service Java.

```bash
# trong sflow-rag/ — hai cửa sổ, nghe ở 127.0.0.1 (trên Windows, "localhost" thử IPv6 trước, mỗi kết nối mới chậm ~2 giây)
uv run uvicorn --factory dev.be_stub.app:create_stub_app --host 127.0.0.1 --port 9000
SFLOW_BE_BASE_URL=http://127.0.0.1:9000 uv run uvicorn --factory sflow_rag.main:create_app --host 127.0.0.1 --port 8086

# trong sflow-frontend/ — cổng riêng, không đụng máy chủ dev đang chạy
VITE_DEV_PROXY_TARGET=http://127.0.0.1:9000 npx vite --mode http --port 5174
```

Mở `http://localhost:5174/t/minhlong/login`. Đăng nhập bằng tên trong `--list` của `dev.mint_token` (ví dụ `admin`, `nv.ca1`, `nv.ns`). **BE giả lập không kiểm mật khẩu** — gõ gì cũng được. Cổng chỉ để thử giao diện; các màn ngoài tri thức và trợ lý (tổ chức, mẫu đơn, đơn…) báo lỗi vì BE giả lập không có.

## Đánh giá chất lượng và thực nghiệm

Bộ đánh giá ở `eval/` chạy bộ câu hỏi vàng (`tests/fixtures/rag/golden-set.json`) trên PostgreSQL dùng một lần (cần Docker), nạp toàn bộ tài liệu hư cấu rồi đo: Hit@5, MRR, rò rỉ ngoài phạm vi / chéo doanh nghiệp, quét ngưỡng có căn cứ, bốn cấu hình tìm (theo nghĩa / kết hợp từ khoá × HNSW / quét tuần tự), luồng hỏi đáp đầy đủ, thời gian đánh chỉ mục PDF 10 → 300 trang.

```bash
uv sync --group eval                                   # lần đầu: sentence-transformers, torch (bản CPU)
uv run --group eval pytest eval --embedder fake        # bộ giả — mốc so sánh, vài chục giây
uv run --group eval pytest eval --embedder bge-m3      # bge-m3 chạy trên máy — lần đầu tải ~2,2 GB
EVAL_GEMINI_API_KEY=... uv run --group eval pytest eval --embedder gemini   # khi có khoá Gemini
```

Kết quả ghi vào `eval/results/<bộ nhúng>.json` và `.md`; chương thực nghiệm ở `docs/rag-evaluation.md`. Ca nào trượt mục tiêu thì lệnh trả mã khác 0 — số đo vẫn được ghi.

## Đóng gói ảnh Docker và chạy trong cụm

```bash
docker build -t sflow/rag-service:0.1.0 .             # ảnh chạy thật: không có công cụ dev, chạy bằng uid 10001
```

Ảnh mặc định `APP_ENV=prod` nên **phải có `GEMINI_API_KEY`** — thiếu thì dừng ngay lúc khởi động. Chạy thử ảnh trên máy với CSDL dev, Redis dev và một BE giả lập riêng báo địa chỉ CSDL theo tên trong mạng Docker:

```bash
# cửa sổ 1 — BE giả lập cho container: CSDL là "postgres:5432" trong mạng của docker-compose.dev.yml
DEV_PG_HOST=postgres DEV_PG_PORT=5432 uv run uvicorn --factory dev.be_stub.app:create_stub_app --port 9001

# cửa sổ 2 — chạy ảnh trên cùng mạng với CSDL, Redis dev (APP_ENV=dev để dùng bộ mô hình giả khi chưa có khoá)
docker run --rm --name rag-image-test --network sflow-rag-dev_default -p 18086:8086 \
  --read-only --tmpfs /tmp:size=512m -v rag-image-uploads:/data/uploads \
  -e APP_ENV=dev -e SFLOW_BE_BASE_URL=http://host.docker.internal:9001 -e REDIS_URL=redis://redis:6379/0 \
  -e SFLOW_JWT_SECRET_BASE64=... -e SFLOW_APP_AES_KEY_BASE64=... -e SFLOW_INTERNAL_TOKEN=... \
  sflow/rag-service:0.1.0                              # ba giá trị bí mật chép từ .env.example
```

Swagger của ảnh ở http://localhost:18086/docs. Thử nhanh cả hành trình qua HTTP — kiểm tra sức khoẻ, Swagger, chặn khi thiếu mã thông báo và khi gói tắt trợ lý, tải tài liệu, chờ đánh chỉ mục, doanh nghiệp khác không thấy, hỏi có trích dẫn, rồi dọn dữ liệu thử:

```bash
uv run python -m dev.smoke_image --rag-url http://localhost:18086
```

Cùng lệnh dùng được với pod trong cụm (`--tenant`, `--admin-user`, `--asker-user` theo dữ liệu thật). Manifest K3s nháp, cách tạo Secret, số đo RAM và lý do chạy một bản sao ở [`deploy/k8s/README.md`](deploy/k8s/README.md).

## Biến môi trường — dev và cụm

| Biến | Máy dev | Trong cụm K3s |
|---|---|---|
| `SFLOW_BE_BASE_URL` | `http://localhost:9000` (BE giả lập) | để trống |
| `SFLOW_URL_PLATFORM` | trống → dùng biến trên | `http://org-service:8082` trong cụm |
| `SFLOW_URL_ORG` | trống | `http://org-service:8082` |
| `SFLOW_URL_TICKET` | trống | `http://ticket-service:8085` |
| `SFLOW_JWT_SECRET_BASE64`, `SFLOW_APP_AES_KEY_BASE64`, `SFLOW_INTERNAL_TOKEN` | giá trị dev trong `.env.example` | Secret dùng chung với service Java |
| `REDIS_URL` | `redis://localhost:6390/0` | Redis của cụm |
| `GEMINI_API_KEY` | khoá miễn phí ở Google AI Studio, hoặc trống | Secret |

Danh sách đủ ở `.env.example`. Mã chỉ đọc biến ở **một chỗ**: `src/sflow_rag/config.py`. Thiếu địa chỉ service hay khoá sai độ dài thì service dừng ngay lúc khởi động và nói rõ thiếu biến nào.

## Kiểm mã và kiểm thử

```bash
uv run ruff check . && uv run ruff format --check .   # lint + định dạng
uv run mypy                                            # kiểm kiểu, chế độ nghiêm
uv run lint-imports                                    # luật tầng giữa các gói
uv run pytest                                          # toàn bộ kiểm thử
uv run pytest -m contract                              # phản hồi của BE đúng hợp đồng
uv run pytest -m isolation                             # cô lập giữa các doanh nghiệp
```

Kiểm thử tích hợp (`tests/integration/`) và kiểm cô lập (`tests/isolation/`) tự dựng một PostgreSQL 18 + pgvector dùng một lần bằng **Docker** (testcontainers) — Docker Desktop phải đang chạy, không thì các ca đó được bỏ qua kèm lý do. Riêng `tests/isolation/test_dev_databases.py` kiểm CSDL dev do `dev.reset_db` dựng.

Dữ liệu kiểm thử của trợ lý — tài liệu hư cấu, bộ câu hỏi vàng, tài liệu độc, tệp sai — ở `tests/fixtures/rag/` (xem README trong đó). Sinh tệp PDF, DOCX, TXT, XLSX để tải thử qua Swagger:

```bash
uv run python -m tests.fixtures.rag.build_fixtures   # ghi vào tests/fixtures/rag/build/
```

Xem một tệp được kiểm, bóc chữ, chia đoạn và gắn cờ ra sao — không cần CSDL hay mô hình:

```bash
uv run python -m dev.show_chunks "tests/fixtures/rag/build/minhlong/Quy chế nghỉ phép 2026.pdf"
uv run python -m dev.show_chunks "<tệp>" --full      # in cả nội dung từng đoạn
```

Bộ kiểm hợp đồng chạy với BE giả lập ngay trong tiến trình. Muốn kiểm service Java thật:

```bash
uv run pytest -m contract --platform-url=http://localhost:8087 --org-url=http://localhost:8082 --ticket-url=http://localhost:8085
```

## Thư mục

```text
sflow-rag/
├── src/sflow_rag/
│   ├── main.py            dựng ứng dụng FastAPI, Swagger
│   ├── config.py          MỘT chỗ đọc biến môi trường
│   ├── context.py         thành phần dùng chung tạo một lần lúc khởi động
│   ├── deps.py            kiểm của mỗi yêu cầu: mã thông báo → doanh nghiệp → gói → tài khoản → quyền
│   ├── common/            khuôn phản hồi, lỗi, câu báo vi/en, phân trang, bộ đệm — giống service Java
│   ├── security/          mã thông báo, hồ sơ quyền, mã hoá AES-256-GCM dùng chung với service Java, nhật ký khoá riêng
│   ├── clients/           bộ gọi HTTP + client platform-service, org-service, ticket-service + mô hình phản hồi
│   ├── tenancy/           thông số doanh nghiệp, bể kết nối riêng mỗi doanh nghiệp, mức dùng có đệm
│   ├── migrations/        7 bảng tri thức — tự áp lần đầu chạm doanh nghiệp
│   ├── ingestion/         kiểm tệp tải lên, bóc chữ PDF/DOCX/TXT/XLSX, chia đoạn theo mục, gắn cờ câu ra lệnh
│   ├── storage/           kho tệp gốc trên đĩa, mỗi doanh nghiệp một thư mục
│   ├── indexing/          hàng đợi (chính bảng tệp), bộ chạy nền, bộ xử lý năm giai đoạn và SQL của nó
│   ├── llm/               bộ nhúng và mô hình trả lời (Gemini, bộ giả), chọn khoá nền tảng / khoá riêng, giới hạn tốc độ, trần ngày
│   ├── vectorstore/       MỘT câu SQL lọc phạm vi rồi xếp hạng; đoạn đã kiểm quyền niêm phong
│   ├── retrieval/         truy xuất theo phạm vi người hỏi, ngưỡng có căn cứ, hậu kiểm trích dẫn
│   ├── knowledge/         điểm cuối kho tri thức: api → service → repository, kiểm hạn mức gói; khoá riêng, mức dùng
│   ├── chat/              điểm cuối hỏi đáp: phiên, tin nhắn, luồng hỏi, hạn mức lượt hỏi, tài liệu liên quan
│   ├── internal/          điểm cuối nội bộ cho service Java: xuất, ẩn danh dữ liệu cá nhân; dung lượng tệp tri thức
│   ├── tools/             bốn hàm tra cứu đơn chỉ đọc khai cho mô hình, chạy bằng API đơn với mã thông báo người hỏi
│   └── devtools/          /dev/whoami, /dev/retrieve — chỉ ở môi trường dev
├── dev/
│   ├── be_stub/           BE giả lập + dữ liệu mẫu JSON + cổng cho giao diện (fe_gateway.py)
│   ├── db-init/           cài vector, unaccent vào template1 khi cụm dev khởi tạo
│   ├── reset_db.py        dựng CSDL mỗi doanh nghiệp + kiểm cô lập
│   ├── mint_token.py      ký mã thông báo thử
│   ├── show_chunks.py     in các đoạn chia ra từ một tệp
│   └── smoke_image.py     thử nhanh một rag-service đang chạy (ảnh, pod) qua HTTP
├── deploy/k8s/            manifest K3s nháp: Deployment, Service, ConfigMap, ổ tệp tri thức
├── eval/                  bộ đánh giá chất lượng + thực nghiệm (pytest riêng), kết quả ở eval/results/
├── tests/                 unit/ · contract/ · integration/ · isolation/
│   └── fixtures/rag/      tài liệu hư cấu, câu hỏi vàng, tài liệu độc, tệp sai
├── Dockerfile             ảnh chạy thật, hai tầng: uv cài theo uv.lock → Python 3.13 bản gọn
└── docker-compose.dev.yml PostgreSQL 18 + pgvector, Redis
```

Cây đầy đủ khi xong mọi phần ở `docs/11-project-structure.md` §4.8. Thư viện đang dùng và cách dùng ở `docs/rag-service-technologies.md`.
