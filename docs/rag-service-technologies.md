# DANH MỤC CÔNG NGHỆ RAG-SERVICE

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Danh mục công nghệ `rag-service` (RAG Service Technology Catalog) — TEC-MTA-02 |
| **Phiên bản** | v1.0 |
| **Ngày** | 28/10/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Mỗi thư viện, công cụ mà mã `sflow-rag/` — `rag-service` viết bằng Python — dùng, được ghi một mục gồm: **tên · công dụng · cách dùng trong dự án** (tệp nào, gọi hàm nào, quy tắc gì) · lưu ý · tài liệu. Lý do *chọn* công nghệ thuộc `03-tech-stack.md` §3.2.1 và `ADR-25`; tài liệu này trả lời *đang dùng nó ở đâu và như thế nào*.
>
> **Hiện trạng.** Danh mục lập cùng quyết định viết `rag-service` bằng Python. Mục ở trạng thái **Đang dùng** ghi cách dùng thật trong mã; mục **Đã chọn** ghi chỗ sẽ dùng theo `11` §4.8 và được viết lại thành mô tả thật khi mã đưa thư viện đó vào. Mục dùng một phần tách hai ý **Đang có** và **Sẽ có**. Phiên bản chính xác ghim trong `sflow-rag/uv.lock`.
>
> **Cách đọc.** Tra nhanh ở bảng tổng hợp §1. Chi tiết theo nhóm ở §2 → §8. Đã xét mà loại ở §9.

---

## MỤC LỤC

1. [Bảng tổng hợp](#1-bảng-tổng-hợp)
2. [Nền ứng dụng](#2-nền-ứng-dụng)
3. [Cơ sở dữ liệu](#3-cơ-sở-dữ-liệu)
4. [Gọi service khác, bảo mật, bộ đệm](#4-gọi-service-khác-bảo-mật-bộ-đệm)
5. [Bóc tách tài liệu](#5-bóc-tách-tài-liệu)
6. [Mô hình ngôn ngữ](#6-mô-hình-ngôn-ngữ)
7. [Kiểm mã và kiểm thử](#7-kiểm-mã-và-kiểm-thử)
8. [Đóng gói và chạy trong cụm](#8-đóng-gói-và-chạy-trong-cụm)
9. [Đã xét, không dùng](#9-đã-xét-không-dùng)
10. [Cách thêm một công nghệ vào danh mục](#10-cách-thêm-một-công-nghệ-vào-danh-mục)

---

# 1. Bảng tổng hợp

Trạng thái: **Đang dùng** — có trong mã đang chạy · **Đã chọn** — đã chốt, mã chưa dùng tới · **Không dùng** — đã xét và loại (§9).

| # | Tên | Loại | Công dụng một dòng | Trạng thái |
|---|---|---|---|---|
| 1 | Python 3.13 | Ngôn ngữ | Ngôn ngữ của `rag-service` | Đang dùng |
| 2 | uv | Công cụ | Tạo môi trường ảo, cài và khoá phụ thuộc | Đang dùng |
| 3 | FastAPI + Uvicorn | Thư viện + máy chủ | Khung API REST, tự sinh tài liệu OpenAPI và Swagger UI | Đang dùng |
| 4 | Pydantic v2 + pydantic-settings | Thư viện | Mô hình dữ liệu có kiểm kiểu; đọc cấu hình từ biến môi trường | Đang dùng |
| 5 | psycopg 3 + psycopg_pool | Thư viện | Kết nối PostgreSQL, bể kết nối mỗi tenant | Đang dùng |
| 6 | pgvector (Python) | Thư viện | Đăng ký kiểu `vector` cho psycopg | Đang dùng — ghi véc-tơ, truy xuất có lọc quyền |
| 7 | httpx | Thư viện | Gọi API của service khác | Đang dùng |
| 8 | PyJWT | Thư viện | Kiểm mã thông báo HS256 | Đang dùng |
| 9 | cryptography | Thư viện | Mã hoá, giải mã AES-256-GCM | Đang dùng |
| 10 | redis-py | Thư viện | Bộ đếm, bộ đệm dùng chung trên Redis | Đang dùng |
| 11 | pypdf · python-docx · openpyxl · charset-normalizer | Thư viện | Đọc chữ từ PDF, DOCX, XLSX, TXT | Đang dùng |
| 12 | google-genai | SDK | Gọi Gemini: nhúng, trả lời có gọi hàm | Đang dùng — nhúng, trả lời, gọi hàm |
| 13 | ruff · mypy · import-linter | Công cụ | Lint và định dạng · kiểm kiểu · luật tầng | Đang dùng |
| 14 | pytest · testcontainers · pip-audit | Công cụ | Kiểm thử · PostgreSQL dùng một lần · quét lỗ hổng phụ thuộc | pytest, testcontainers đang dùng — pip-audit đã chọn |
| 15 | sentence-transformers (+ torch, huggingface-hub) | Thư viện | Chạy bge-m3 trên máy để so sánh mô hình nhúng — chỉ cho thực nghiệm | Đang dùng — bộ đánh giá `eval/` |
| 16 | Docker Compose · `pgvector/pgvector:pg18` · `redis:7-alpine` | Công cụ | CSDL và Redis cho máy phát triển | Đang dùng |
| 17 | reportlab · Pillow · phông Noto Sans | Thư viện + phông | Sinh tài liệu hư cấu PDF, bản quét, DOCX, XLSX cho kiểm thử — chỉ máy phát triển | Đang dùng |
| 18 | python-multipart | Thư viện | Đọc thân `multipart/form-data` cho FastAPI — tải tài liệu lên | Đang dùng |
| 19 | `threading` · `concurrent.futures` *(thư viện chuẩn)* | Kỹ thuật | Bộ chạy nền đánh chỉ mục trong tiến trình | Đang dùng |
| 20 | Docker — `Dockerfile` hai tầng, uv trong ảnh | Công cụ | Dựng ảnh chạy thật `rag-service` | Đang dùng |
| 21 | Kubernetes (K3s) · Kustomize · kubeconform | Công cụ | Manifest nháp cho cụm K3s; kiểm lược đồ, thử trên K3s dùng một lần | Đang dùng |

---

# 2. Nền ứng dụng

## 2.1. Python 3.13

| | |
|---|---|
| **Tên / Loại** | CPython 3.13 — ngôn ngữ. Giấy phép PSF |
| **Công dụng** | Ngôn ngữ của `rag-service`, service duy nhất của backend không viết bằng Java (`03` ADR-25) |
| **Cách dùng trong dự án** | Toàn bộ `sflow-rag/src/sflow_rag/`, `tests/`, `dev/` (sau này cả `eval/`). `pyproject.toml` khoá `requires-python = ">=3.13,<3.14"`. Ảnh chạy `python:3.13-slim`. Kiểu liệt kê dùng `StrEnum` (giá trị là chuỗi, đọc thẳng được trong JSON) |
| **Lưu ý** | Chú thích kiểu ở mọi hàm công khai — mypy chạy chế độ nghiêm (§7.2) |
| **Tài liệu** | https://docs.python.org/3.13/ |

## 2.2. uv

| | |
|---|---|
| **Tên / Loại** | `uv` — công cụ quản lý dự án Python. MIT hoặc Apache-2.0 |
| **Công dụng** | Một lệnh tạo môi trường ảo, cài phụ thuộc và ghi **tệp khoá** — máy khác và ảnh Docker cài đúng phiên bản đó |
| **Cách dùng trong dự án** | `sflow-rag/pyproject.toml` khai phụ thuộc; `uv.lock` ghim phiên bản (44 gói ở lần dựng khung); `uv sync` tạo `.venv`; `uv run …` chạy ứng dụng, kiểm thử, công cụ kiểm mã. Gói `sflow_rag` dựng bằng bộ dựng `uv_build` từ thư mục `src/`. Nhóm phụ thuộc `dev` (công cụ kiểm mã, pytest, PyJWT, psycopg cho script dev) tách khỏi phụ thuộc chạy; nhóm `eval` thêm khi có bộ đánh giá |
| **Lưu ý** | Sửa phụ thuộc bằng `uv add` / `uv remove`, không sửa tay `uv.lock`. Dự án cần có `README.md` thì `uv sync` mới dựng được gói (trường `readme` của `pyproject.toml`) |
| **Tài liệu** | https://docs.astral.sh/uv/ |

## 2.3. FastAPI + Uvicorn

| | |
|---|---|
| **Tên / Loại** | `fastapi` 0.162 — khung API; `uvicorn` 0.54 — máy chủ ASGI. FastAPI: MIT; Uvicorn: BSD-3-Clause |
| **Công dụng** | Khai báo điểm cuối bằng hàm Python có chú thích kiểu; tự kiểm đầu vào, tự sinh tài liệu OpenAPI và trang **Swagger UI** ở `/docs` để bấm thử |
| **Cách dùng trong dự án** | **Đang có:** `main.py` hàm `create_app()` tạo ứng dụng — chạy bằng `uvicorn --factory sflow_rag.main:create_app --port 8086`, đọc cấu hình ngay lúc tạo nên thiếu biến là dừng khi khởi động; điểm `/health`; `build_openapi()` thêm lược đồ bảo mật Bearer vào OpenAPI để Swagger có nút **Authorize**. BE giả lập `dev/be_stub/app.py` cũng là một ứng dụng FastAPI (`create_stub_app()`, cổng 9000), bộ xử lý lỗi trả khuôn bốn khoá cả với đường không tồn tại. Router `knowledge/` gắn đủ 10 điểm cuối kho tri thức. **Sẽ có:** router của `chat/`, `aikey/`, `usage/`, `related/`, `internal/`. **Dependency** của FastAPI cấp cho mỗi yêu cầu: người gọi (từ mã thông báo), hồ sơ quyền, kết nối Tenant DB của đúng tenant — trả lại kết nối trong `finally`, không có biến toàn cục giữ tenant (`03` RR-01). Bộ xử lý lỗi chung đổi mọi lỗi sang khuôn `07` §1.3 |
| **Tải tệp** | Điểm cuối tải tài liệu lên (`knowledge/api.py`) khai `file: UploadFile = File()` và `meta: UploadFile | str = Form()` — phần `meta` là **chuỗi JSON**; giao diện gửi nó bằng `FormData.append('meta', new Blob([…], { type: 'application/json' }))` nên phần đó đến như **một tệp** tên `blob`, còn Swagger, curl gửi như ô chữ — khai kiểu hợp cả hai thì nhận được cả hai (khai `str` thì FastAPI từ chối phần dạng tệp). Đọc đọc bằng `UploadMeta.model_validate` trong tầng nghiệp vụ để lỗi từng ô cùng khuôn với lỗi kiểm tham số của FastAPI (`errors.field_problems`). Chỉ đọc `file.file.read(20 MB + 1)` — đủ biết tệp vượt cỡ mà không nạp cả tệp lớn; cỡ thật lấy ở `file.size`. Trả `202` bằng `status_code` của decorator. Trang Swagger hiện ô chọn tệp và ô nhập `meta` kèm ví dụ JSON. Thay tệp (`PUT …/{id}/file`) chỉ có phần `file` |
| **Trả tệp, tham số lặp** | Tải tệp gốc trả `FileResponse(đường dẫn, media_type=…, headers=…)` của Starlette — gửi tệp theo từng khúc, không nạp cả tệp vào bộ nhớ; tiêu đề `Content-Disposition: attachment; filename="<tên không dấu>"; filename*=UTF-8''<tên gốc mã hoá phần trăm>` (RFC 6266) và `X-Content-Type-Options: nosniff`. Lỗi vẫn trả JSON vì tầng nghiệp vụ ném lỗi trước khi dựng `FileResponse`. Bộ lọc chọn nhiều của bảng kho tri thức khai `list[ProcessingStatus] | None = Query(alias="status")` — FastAPI đọc tham số lặp `status=A&status=B` thành danh sách và kiểm từng giá trị theo kiểu liệt kê (sai → 400) |
| **Lưu ý** | Hàm điểm cuối viết dạng đồng bộ (`def`) — FastAPI chạy chúng trong bể luồng, hợp với psycopg đồng bộ. Swagger UI cần khai lược đồ bảo mật Bearer để thử được điểm cuối sau đăng nhập. Tiêu đề `X-Internal-Token` khai bằng tham số `x_internal_token: Header()` — FastAPI tự đổi `_` thành `-`. `TestClient` của Starlette 1.10 khuyên dùng `httpx2` thay `httpx` (cảnh báo đã tắt trong cấu hình pytest — xét lại khi viết bộ gọi service khác, §4.1) |
| **Tài liệu** | https://fastapi.tiangolo.com/ · https://www.uvicorn.org/ |

## 2.4. Pydantic v2 + pydantic-settings

| | |
|---|---|
| **Tên / Loại** | `pydantic` 2.14, `pydantic-settings` 2.16. MIT |
| **Công dụng** | Lớp dữ liệu có kiểm kiểu lúc chạy; đọc cấu hình từ biến môi trường vào một lớp duy nhất |
| **Cách dùng trong dự án** | `common/envelope.py`: lớp gốc `CamelModel` (`alias_generator=to_camel`, `serialize_by_alias=True`) — Python viết `snake_case`, JSON ra `camelCase`; khuôn bốn khoá `ApiResponse`, `ApiError`, `FieldError`. `clients/schemas.py`: `TenantRuntime`, `AccessProfile` — mô hình của phản hồi từ service khác, BE trả thiếu trường thì báo lỗi nêu đúng tên trường; sau này thêm mô hình cho mọi điểm cuối còn lại. `config.py`: lớp `Settings` (pydantic-settings) chứa mọi địa chỉ `SFLOW_URL_*`, ba bí mật kiểu `SecretStr` (không lộ khi in), Redis, thư mục tệp; `model_validator` kiểm đủ địa chỉ và độ dài khoá lúc khởi động. `dev/dev_config.py`: lớp riêng cho giá trị chỉ máy dev cần. Dữ liệu mẫu của BE giả lập cũng đọc qua mô hình (`dev/be_stub/seed.py`) — id trỏ sai báo lỗi nêu đúng doanh nghiệp và id |
| **Lưu ý** | BE giả lập ở `dev/be_stub/` dựng phản hồi từ chính các mô hình trong `clients/schemas.py`, nên không thể lệch hợp đồng. Mô hình bỏ qua trường lạ — service Java thêm trường mới không làm hỏng rag-service. Plugin `pydantic.mypy` bật trong mypy nên gọi `Settings()` không cần truyền tham số mà vẫn đúng kiểu |
| **Tài liệu** | https://docs.pydantic.dev/ · https://docs.pydantic.dev/latest/concepts/pydantic_settings/ |

## 2.5. python-multipart

| | |
|---|---|
| **Tên / Loại** | `python-multipart` 0.0.32 — Apache-2.0 |
| **Công dụng** | Bộ đọc thân `multipart/form-data`; FastAPI cần nó để nhận tham số `File()`, `Form()` |
| **Cách dùng trong dự án** | Không gọi trực tiếp — chỉ cài để FastAPI đọc được yêu cầu tải tài liệu lên (phần `file` + phần `meta`). Starlette ghi phần tệp ra bộ nhớ hoặc tệp tạm (`SpooledTemporaryFile`) trước khi hàm điểm cuối chạy |
| **Lưu ý** | Thiếu thư viện này FastAPI báo lỗi ngay lúc khai điểm cuối có `File()` |
| **Tài liệu** | https://github.com/Kludex/python-multipart · https://fastapi.tiangolo.com/tutorial/request-files/ |

## 2.6. `threading` · `concurrent.futures` *(thư viện chuẩn)*

| | |
|---|---|
| **Tên / Loại** | Mô-đun có sẵn của Python 3.13 |
| **Công dụng** | Luồng chạy nền trong cùng tiến trình với máy chủ API |
| **Cách dùng trong dự án** | `indexing/worker.py` lớp `IndexingWorker`: **một luồng điều phối** (`threading.Thread`) chờ trên `threading.Event` — được đánh thức khi có tài liệu tải lên (`wake(mã doanh nghiệp)`) hoặc tới chu kỳ quét bù 2 phút; **một bể 2 luồng làm việc** (`ThreadPoolExecutor(max_workers=2)`). Hai tập `_pending`, `_running` bảo vệ bằng `threading.Lock` bảo đảm **mỗi doanh nghiệp tối đa một luồng** — doanh nghiệp tải nhiều tài liệu không chiếm hết chỗ của doanh nghiệp khác. Lúc khởi động xếp lại mọi tệp đang xử lý dở; khi chạy, tệp nhận quá 15 phút chưa xong cũng được xếp lại. Lần chạy bị cắt ngang **vẫn tính một lần thử** (tệp làm sập tiến trình mà không tính thì bị xử lý lại mãi) và dòng lịch sử *đang chạy* của nó được đóng; đã hết lượt thì tệp thất bại vì hết số lần thử. Việc đang chạy làm mới mốc nhận việc ở mỗi giai đoạn và sau mỗi lô nhúng, nên việc dài không bị coi là bỏ dở. Luồng làm việc nhận từng việc trong giao dịch riêng rồi gọi hàm xử lý được truyền vào (`JobHandler`); lỗi bất ngờ chỉ ghi nhật ký. Khởi động và dừng theo vòng đời ứng dụng FastAPI (`lifespan` → `AppContext.start_background()` / `close()`). Hàm xử lý là `indexing/pipeline.py` lớp `IndexingPipeline` (năm giai đoạn bóc chữ → chia đoạn → nhúng → ghi chỉ mục → kích hoạt): mỗi giai đoạn và mỗi lần thử ghi ngay vào CSDL bằng giao dịch ngắn; lỗi cố định → tệp thất bại; lỗi tạm thời và cả lỗi bất ngờ → về hàng đợi chờ 1 rồi 5 phút, lần thứ 3 vẫn lỗi → thất bại vì hết số lần thử (lỗi bất ngờ cũng tính lần thử để không treo mãi); gặp quá tốc độ giữa chừng thì lùi 2 rồi 4 giây gọi lại lô đó |
| **Lưu ý** | Hàng đợi bền là bảng `knowledge_files`, không phải bộ nhớ của luồng — tiến trình tắt thì việc vẫn còn trong CSDL. Lúc khởi động xếp lại **mọi** tệp đang xử lý: đúng khi chạy một bản sao; chạy nhiều bản sao thì phải chỉ dựa vào mốc 15 phút |
| **Tài liệu** | https://docs.python.org/3/library/threading.html · https://docs.python.org/3/library/concurrent.futures.html |

---

# 3. Cơ sở dữ liệu

## 3.1. psycopg 3 + psycopg_pool

| | |
|---|---|
| **Tên / Loại** | `psycopg` 3.3 (bản kèm thư viện dựng sẵn `psycopg[binary]`), `psycopg-pool` 3.3. LGPL-3.0 |
| **Công dụng** | Trình điều khiển PostgreSQL; bể kết nối |
| **Cách dùng trong dự án** | `tenancy/pools.py` lớp `TenantPools`: **một `ConnectionPool` cho mỗi doanh nghiệp**, tạo lười ở yêu cầu đầu tiên, `min_size=0`, cỡ tối đa đọc từ cấu hình (mặc định 2); bể rảnh quá `TENANT_POOL_IDLE_SECONDS` (30 phút) bị đóng khi có yêu cầu kế; thông số đổi (mật khẩu, máy chủ) thì bỏ bể cũ. Lấy kết nối bằng `getconn(timeout=5)` trong một `contextmanager`: xong khối thì `commit`, lỗi thì `rollback`, luôn `putconn` trong `finally` — không biến toàn cục nào giữ doanh nghiệp đang phục vụ. Bể khai `check=ConnectionPool.check_connection`: mỗi lần lấy kết nối ra thì thử một vòng, kết nối đã chết (CSDL vừa khởi động lại, chuyển máy chủ chính) bị bỏ và mở cái mới — yêu cầu đầu tiên sau khi CSDL lên lại vẫn chạy được. Lấy kết nối thất bại, hoặc kết nối đứt giữa lúc đang dùng (`connection.broken`) → 503 *Không kết nối được tới dữ liệu doanh nghiệp*, không phải 500. Chuỗi kết nối dựng bằng `psycopg.conninfo.make_conninfo` kèm `application_name=sflow-rag`, `connect_timeout=3`. `migrations/runner.py`: áp kịch bản SQL trong `connection.transaction()` dưới `pg_advisory_xact_lock`. `dev/reset_db.py`: kết nối quản trị `autocommit=True` (vì `CREATE DATABASE` không chạy trong giao dịch), tên CSDL, tài khoản dựng bằng `psycopg.sql.Identifier`, mật khẩu bằng `sql.Literal`. **Sẽ có:** SQL viết tay trong các tệp `repository.py` và `vectorstore/pg_vector_store.py` — không ORM; nhận việc đánh chỉ mục bằng `FOR UPDATE SKIP LOCKED` (`03` ADR-26) <br>**Ghi JSON:** bản chụp nguồn trích dẫn của tin nhắn ghi vào cột `JSONB` bằng `psycopg.types.json.Jsonb(danh sách)`, đọc ra thành `list[dict]` tự động (`chat/repository.py`); mốc tạo tin nhắn dùng `clock_timestamp()` (giờ thật lúc ghi) để câu trả lời luôn sau câu hỏi khi sắp; lọc ngày theo giờ Việt Nam bằng `(updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`. <br>**Đọc dòng thành đối tượng:** `cursor(row_factory=class_row(DocumentRecord))` đọc mỗi dòng thành một `dataclass` (`knowledge/repository.py`, `indexing/queue.py`); `scalar_row` cho câu trả đúng một giá trị (tổng dung lượng, khoá vừa tạo). <br>**Hàng đợi bằng chính bảng:** nhận việc bằng một câu `UPDATE … FROM (SELECT … ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING …` — hai luồng hay hai bản sao cùng nhận không trùng việc vì dòng đang bị khoá bị bỏ qua. Nhận việc **xác nhận giao dịch ngay** rồi mới xử lý, không giữ khoá dòng trong lúc xử lý lâu. Tải lên gọi `connection.commit()` tường minh trước khi đánh thức bộ chạy nền, để việc đã nằm trong hàng đợi khi luồng nền tìm |
| **Ghép câu có phần động** | Bảng kho tri thức (`knowledge/repository.py`) sắp theo trường người dùng chọn: biểu thức của từng trường nằm ở bảng `SORT_EXPRESSIONS` (danh sách cho phép), ghép bằng `psycopg.sql.SQL(…).format(…)` và `sql.SQL(", ").join(…)` — không ghép chuỗi thường. Bộ lọc chọn nhiều truyền mảng (`%(statuses)s::text[]`), rỗng là không lọc (`cardinality(…) = 0`), nên một câu SQL cố định phục vụ mọi tổ hợp bộ lọc. Tìm không phân biệt dấu: `lower(unaccent(cột)) LIKE lower(unaccent(%(q)s))` — bỏ dấu **trước** rồi mới viết thường, vì `lower` của CSDL theo locale `C` không đổi chữ hoa có dấu; ký tự `%`, `_`, `\` của từ khoá được thoát. Sửa tài liệu khoá dòng bằng `SELECT … FOR UPDATE` để hai thao tác trên cùng tài liệu chạy lần lượt |
| **Lưu ý** | Tham số luôn truyền qua chỗ giữ chỗ của psycopg, không ghép chuỗi. Tên cột trong `ORDER BY` lấy từ danh sách cho phép, không lấy từ người dùng. mypy chế độ nghiêm chỉ nhận câu SQL là chuỗi hằng — nội dung kịch bản đọc từ tệp truyền dạng `bytes`. Huỷ giao dịch trên kết nối đã đứt cũng có thể lỗi — bắt riêng để lỗi gốc không bị che |
| **Tài liệu** | https://www.psycopg.org/psycopg3/docs/ |

## 3.2. pgvector cho Python

| | |
|---|---|
| **Tên / Loại** | `pgvector` (gói Python). MIT |
| **Công dụng** | `register_vector` đăng ký kiểu `vector` của PostgreSQL cho psycopg 3 — ghi và đọc véc-tơ như mảng số |
| **Cách dùng trong dự án** | **Đang có:** `tenancy/pools.py` hàm `prepare_connection` — gắn vào `configure` của mỗi bể kết nối: gọi `register_vector(connection)` cho mỗi kết nối mới mở rồi xác nhận giao dịch (bể đòi kết nối trả về ở trạng thái rảnh). CSDL thiếu phần mở rộng `vector` thì bỏ qua bước đăng ký (ghi cảnh báo) để kết nối vẫn mở và bước áp cấu trúc ngay sau báo đúng thiếu gì. Ghi véc-tơ ở `indexing/store.py` `write_chunks`: bọc danh sách số bằng `pgvector.Vector(...)` rồi truyền như mọi tham số (`executemany`); chép véc-tơ của tệp trùng nội dung bằng một câu `INSERT … SELECT` không qua Python. Kiểm thử đọc số chiều bằng hàm `vector_dims(embedding)` của PostgreSQL. Gói `pgvector` 0.5 không cần numpy. <br>**Truy xuất:** `vectorstore/pg_vector_store.py` hàm `search` — hàm duy nhất có toán tử véc-tơ. **Một câu SQL** nối đoạn → tài liệu qua `d.active_file_id = c.file_id` (chỉ tệp đang phục vụ), giữ đoạn đúng phiên bản chỉ mục (`c.embedding_model`), không gắn cờ, trong phạm vi đọc (`%(sees_all)s OR scope_type = 'ALL' OR scope_dept_id = ANY(%(departments)s::bigint[]) OR scope_role_id = ANY(%(roles)s::bigint[])`), **rồi mới** `ORDER BY c.embedding <=> %(vector)s LIMIT 20` (`<=>` là khoảng cách cô-sin, độ giống = `1 - khoảng cách`). Phần tìm nằm trong CTE `MATERIALIZED`, phần ngoài xếp lại theo khoảng cách và cắt còn 5 — cách README pgvector khuyên khi bật quét lặp. Trước câu truy vấn, trong `connection.transaction()`: `SET LOCAL hnsw.iterative_scan = relaxed_order` (chỉ mục HNSW quét tiếp tới khi đủ dòng khớp bộ lọc, không hụt top-k khi phạm vi hẹp) và `SET LOCAL hnsw.ef_search = 100` — `LOCAL` nên hết hiệu lực cuối giao dịch, kết nối trả về bể sạch. **Tìm kết hợp** (bật bằng `RETRIEVAL_HYBRID=true`, mặc định tắt): thêm danh sách theo từ khoá trên cột `search_text` (`tsvector`, cấu hình `sflow_vi` = `simple` + `unaccent`) với `to_tsquery('sflow_vi', 'từ1 \| từ2 …')` — khớp **bất kỳ** từ nào, xếp bằng `ts_rank_cd`, cùng bộ lọc phạm vi; hai danh sách hợp nhất bằng thứ hạng (RRF, `SUM(1 / (60 + thứ hạng))`) ngay trong SQL. Từ khoá rút bằng biểu thức `[^\W_]+` nên ký tự cú pháp `& \| ! ( ) :` không bao giờ vào biểu thức tìm. Đo ở 20.000 đoạn (kiểm thử `slow`): p95 99 ms khi đọc mọi tài liệu, 52 ms khi phạm vi hẹp |
| **Lưu ý** | Số chiều cố định 768 theo kiểu cột (`06` `knowledge_chunks.embedding`) |
| **Tài liệu** | https://github.com/pgvector/pgvector-python |

## 3.3. Docker Compose · `pgvector/pgvector:pg18` · `redis:7-alpine` *(chỉ máy phát triển)*

| | |
|---|---|
| **Tên / Loại** | Docker Compose — công cụ của Docker, Apache-2.0 · ảnh `pgvector/pgvector:pg18` (PostgreSQL 18 kèm sẵn pgvector) — giấy phép PostgreSQL · ảnh `redis:7-alpine` — Redis 7 bản BSD |
| **Công dụng** | Bật PostgreSQL có pgvector và Redis cho máy phát triển bằng một lệnh, giống thành phần của cụm thật |
| **Cách dùng trong dự án** | `sflow-rag/docker-compose.dev.yml`: PostgreSQL ở cổng máy **55432**, Redis **6390** (tránh cổng 5432, 6379 của bản cài sẵn trên máy). `dev/db-init/01-template1-extensions.sql` chạy một lần khi cụm khởi tạo, cài `vector`, `unaccent` vào `template1` — mọi CSDL tenant tạo sau đều có sẵn, đúng cách cụm thật làm (`12` §6.2). `dev/reset_db.py` rồi dựng mỗi doanh nghiệp mẫu một CSDL `tenant_<mã>` + tài khoản `tenant_<mã>_app` + `REVOKE CONNECT … FROM PUBLIC` và thử kết nối chéo |
| **Lưu ý** | Từ bản 18, ảnh PostgreSQL chính thức để dữ liệu ở `/var/lib/postgresql/18/docker` — ổ dữ liệu phải gắn vào `/var/lib/postgresql`, gắn vào `…/data` như các bản cũ thì dữ liệu nằm ngoài ổ. Kịch bản trong `docker-entrypoint-initdb.d` chỉ chạy khi ổ dữ liệu còn trống: muốn chạy lại thì `docker compose -f docker-compose.dev.yml down -v` |
| **Tài liệu** | https://docs.docker.com/compose/ · https://hub.docker.com/r/pgvector/pgvector · https://hub.docker.com/_/redis |

---

# 4. Gọi service khác, bảo mật, bộ đệm

## 4.1. httpx

| | |
|---|---|
| **Tên / Loại** | `httpx` 0.28. BSD-3-Clause |
| **Công dụng** | Máy khách HTTP |
| **Cách dùng trong dự án** | `clients/http.py` lớp `ServiceClient`: một `httpx.Client` giữ kết nối cho mỗi service, tạo lúc khởi động, dùng chung mọi yêu cầu; thời hạn chờ kết nối 2 giây, đọc 10 giây. `get_data`, `get_list` thử lại **đúng một lần** khi lỗi mạng hoặc 5xx; `send_data` (POST, PUT, DELETE) không thử lại. Gắn `X-Internal-Token` khi đường bắt đầu `/internal/`, chuyển tiếp `Authorization` của người hỏi, `Accept-Language`, `X-Request-Id`. Đọc khuôn bốn khoá rồi kiểm `data` bằng mô hình Pydantic; đổi lỗi sang ba loại có tên service và đường dẫn: `UpstreamResponseError` (4xx, kèm mã câu báo), `UpstreamUnavailableError` (mạng, 5xx), `UpstreamContractError` (lệch hợp đồng, nêu đúng tên trường). `platform_client.py`, `org_client.py` gọi theo `rag-service-contract.md`. Kiểm thử dùng `httpx.MockTransport` (giả lập lỗi mạng, 5xx, phản hồi lệch) và `TestClient` của BE giả lập trong tiến trình |
| **Lưu ý** | Đích gọi chỉ đọc từ `config.py`; đổi BE giả lập sang service thật chỉ đổi biến môi trường. Starlette 1.10 khuyên `TestClient` dùng `httpx2`; dự án **giữ `httpx`** vì `03` và hợp đồng đã chọn, `httpx` vẫn được bảo trì và `TestClient` vẫn chạy với nó — cảnh báo tắt trong cấu hình pytest. Đổi sang `httpx2` sau này chỉ chạm `clients/http.py` |
| **Tài liệu** | https://www.python-httpx.org/ |

## 4.2. PyJWT

| | |
|---|---|
| **Tên / Loại** | `PyJWT` 2.15. MIT |
| **Công dụng** | Kiểm chữ ký và hạn của mã thông báo JWT |
| **Cách dùng trong dự án** | `security/jwt.py`: `verify_token` gọi `jwt.decode(…, algorithms=["HS256"], options={"require": ["sub", "exp"]})` bằng khoá `SFLOW_JWT_SECRET_BASE64` — cùng khoá với service Java; sai chữ ký, hết hạn, `sub` không phải số, mã doanh nghiệp sai quy ước → 401; thiếu `tenant` (mã thông báo nền tảng) → 403. Trả `Caller` giữ cả mã thông báo nguyên văn để chuyển tiếp. `dev/mint_token.py` ký mã thông báo dạng giống `JwtService` của auth-service để dán vào Swagger; BE giả lập kiểm mã thông báo cùng cách |
| **Lưu ý** | Chỉ chấp nhận thuật toán HS256 — khai cố định, không lấy theo phần đầu của mã thông báo; kiểm thử thử cả mã thông báo tự khai `alg: none` |
| **Tài liệu** | https://pyjwt.readthedocs.io/ |

## 4.3. cryptography

| | |
|---|---|
| **Tên / Loại** | `cryptography` 50. Apache-2.0 hoặc BSD-3-Clause |
| **Công dụng** | Mã hoá xác thực AES-256-GCM |
| **Cách dùng trong dự án** | `security/crypto.py`: `encrypt_text`, `decrypt_text` bằng `AESGCM` — chuỗi lưu `base64(nonce 12 byte ‖ bản mã ‖ thẻ 16 byte)`, nonce sinh mới mỗi lần; chuỗi hỏng, sai khoá, bị sửa đều ra một lỗi `DecryptionError`. Kiểm thử đối chiếu **đúng từng ký tự** với bộ số kiểm ở `rag-service-contract.md` §2.2 — bảo đảm khớp `javax.crypto` của service Java. BE giả lập dùng hàm mã hoá để trả mật khẩu CSDL như platform-service. Giải mật khẩu Tenant DB khi mở bể kết nối. **Khoá mô hình riêng của tenant** (`knowledge/ai_key.py`): mã hoá trước khi gửi org-service cất, giải mã khi dùng (`llm/keys.py`) và khi hiện bản che; bản mã hoá phải vừa cột `VARCHAR(500)` nên khoá rõ dài quá 347 ký tự bị chặn (500 ký tự base64 chứa 375 byte, trừ nonce 12 và thẻ 16). Khoá rõ chỉ nằm trong bộ nhớ lúc xử lý — không ghi nhật ký, không trả về, nhật ký hoạt động chỉ ghi việc đổi khoá. **So mã xác thực nội bộ** ở điểm cuối `/internal/**`: `hmac.compare_digest` (thư viện chuẩn) — so thời gian hằng, không đoán được mã qua thời gian phản hồi |
| **Lưu ý** | Khoá đọc từ biến môi trường, không ghi vào mã hay tệp lên Git (`NFR-15`) |
| **Tài liệu** | https://cryptography.io/ |

## 4.4. redis-py

| | |
|---|---|
| **Tên / Loại** | `redis` 8.1. MIT |
| **Công dụng** | Máy khách Redis |
| **Cách dùng trong dự án** | **Đang có:** `common/cache.py` — giao diện `Cache` (`get`, `set` có thời hạn, `delete`), hai cách làm: `RedisCache` (thời hạn chờ 1 giây, mọi khoá thêm tiền tố `rag:`) và `MemoryCache` (trong tiến trình, cho kiểm thử). Đệm thông số doanh nghiệp 5 phút (khoá `rag:runtime:<mã>` — platform-service xoá khi đổi trạng thái, gói) và hồ sơ quyền 30 giây (`rag:profile:<mã>:<id>`). Đệm bản mã hoá của khoá mô hình riêng 30 giây (`rag:llm-key:<mã>`) và mức dùng tháng hiện tại 30 giây (`rag:usage:<mã>`) — rag-service tự xoá khi lưu / gỡ khoá và khi giữ chỗ / hoàn lượt hỏi, để bảng kho tri thức hỏi lại vài giây một lần không gọi ba service mỗi lần. Đệm véc-tơ câu tìm tài liệu liên quan một ngày (`rag:related-vector:<mã>:<mã mẫu đơn>:<băm tên bước>:<phiên bản chỉ mục>`, giá trị là mảng JSON 768 số) — mở lại trang đơn không phải nhúng lại. Đánh dấu "vừa ghi nhật ký khoá hỏng" 10 phút (`rag:llm-key-invalid:<mã>`) để một khoá hỏng không làm ngập nhật ký hoạt động. <br>**Bộ đếm:** `Cache.increment(khoá, thời hạn, số đơn vị)` — `RedisCache` gửi `INCRBY` và `EXPIRE … NX` trong một `pipeline` (một vòng mạng, thời hạn chỉ đặt lần đầu); `MemoryCache` đếm trong bộ nhớ. `llm/rate_limit.py` `MinuteRateLimiter` dùng nó đếm **số đoạn** nhúng bằng khoá nền tảng theo từng phút (`rag:rate:embed:<phút>`), **chung mọi bản sao** — Gemini tính mỗi đoạn trong một lô là một lượt (đo bằng khoá thật 05/11/2026: lô 20 đoạn bị chặn khi số đoạn chạm 100/phút); vượt `EMBEDDING_REQUESTS_PER_MINUTE` (mặc định 90) thì chờ sang phút kế; Redis không dùng được thì cho qua. **Trần ngày toàn nền tảng** (`llm/daily_cap.py` `DailyCallCap`): khoá `rag:daily:<yyyy-MM-dd>` theo ngày giờ Việt Nam, sống tới 1 giờ sau nửa đêm; mỗi lượt gọi mô hình bằng khoá nền tảng (nhúng câu hỏi, trả lời — kể cả lượt lỗi) `increment` một lần; trước câu hỏi kiểm `get` còn đủ chỗ cho 2 lượt không, hết thì báo hết lượt chung trong ngày (`AI_DAILY_CALL_CAP`, mặc định 800) |
| **Lưu ý** | Redis lỗi thì coi như không có trong đệm, ghi cảnh báo, rồi **tạm bỏ qua Redis 30 giây** — nếu không, mỗi lần chạm một Redis đã chết mất 1 giây chờ và một yêu cầu chậm thêm vài giây (đo được khi chạy thử không bật Redis). Redis mất dữ liệu thì bộ đếm về 0 — lỗi 429 của Google vẫn được xử lý mềm |
| **Tài liệu** | https://redis.readthedocs.io/ |

---

# 5. Bóc tách tài liệu

## 5.1. pypdf · python-docx · openpyxl · charset-normalizer

| | |
|---|---|
| **Tên / Loại** | `pypdf` — BSD-3-Clause · `python-docx` — MIT · `openpyxl` — MIT · `charset-normalizer` — MIT |
| **Công dụng** | Đọc chữ theo trang từ PDF · đoạn và bảng từ DOCX · dòng từ XLSX · tự dò mã hoá của tệp chữ thuần |
| **Phiên bản** | `pypdf` 6.21 · `python-docx` 1.2 · `openpyxl` 3.1.5 · `charset-normalizer` 3.5 — phụ thuộc chạy của service (trước đây chỉ ở nhóm `dev` cho dữ liệu kiểm thử). `types-openpyxl` ở nhóm `dev` cho mypy |
| **Cách dùng trong dự án** | Gói `src/sflow_rag/ingestion/` — hàm thuần, không đọc CSDL, không gọi service khác: <br>• **Kiểm tệp lúc tải lên** — `file_check.py` `check_knowledge_file(tên tệp, nội dung)`. Loại tệp nhận theo **chữ ký nội dung**, không theo đuôi (`NFR-19`): `%PDF-` trong 1.024 byte đầu → PDF; đầu `PK\x03\x04` → mở bằng `zipfile`, có `[Content_Types].xml` và `word/document.xml` → DOCX, `xl/workbook.xml` → XLSX, còn lại là ZIP thường; giải mã được thành chữ → TXT. Đuôi lệch loại thật, tệp rỗng, quá 20 MB → 400 `MSG-84`; PDF quá 300 trang (`pypdf` đếm trang) hoặc bảng tính quá 10.000 dòng dữ liệu (`openpyxl` đếm) → 400 `MSG-120`. Câu báo điền đuôi và loại thật (*"DOCX nhưng nội dung là PDF"*), dung lượng làm tròn lên một chữ số thập phân. <br>• **Bóc chữ** — `extract/__init__.py` `extract_document(nội dung, loại)` chọn một trong bốn bộ đọc, trả danh sách **khối** theo thứ tự (`HEADING` kèm cấp, `TEXT`, `ROW`); lỗi bất kỳ của thư viện với tệp hỏng → `ExtractionError(UNREADABLE)`; tệp không có chữ nào cũng `UNREADABLE`. <br>• **`pypdf`** (`extract/pdf_reader.py`): `PdfReader` từ `BytesIO`; PDF có mật khẩu thử mật khẩu rỗng; `page.extract_text()` theo trang. Trang có ảnh (`len(page.images) > 0`) mà bóc được dưới 32 ký tự → cả tệp `SCANNED`. Dòng số trang ở đầu và cuối trang bị bỏ (*"Trang 3"*, *"2 / 10"*); ký tự điều khiển và ký tự riêng của phông bị lọc (gạch đầu dòng của PDF thường bóc ra `\x7f`). Dòng bị ngắt được nối thành đoạn văn tới khi gặp dấu kết câu. Dòng khớp mẫu tiêu đề là tiêu đề, **trừ khi** dòng trước chạy hết khổ (≥ 80 % dòng dài nhất của trang) mà chưa hết câu — khi đó nó là phần nối của câu. <br>• **`python-docx`** (`extract/docx_reader.py`): `Document.iter_inner_content()` duyệt đoạn văn và bảng đúng thứ tự. Đoạn kiểu *Title* bỏ qua (tên tài liệu đã đứng đầu mỗi đoạn khi nhúng); tiêu đề nhận theo mẫu chữ, không có số thì theo kiểu *Heading n* (cấp 2n). Bảng: dòng đầu là tiêu đề cột, mỗi dòng sau thành *"Cột: giá trị; …"* (`extract/rows.py`). <br>• **`openpyxl`** (`extract/xlsx_reader.py`): `load_workbook(read_only=True, data_only=True)` — đọc theo luồng, ô công thức lấy giá trị đã tính lưu trong tệp; mỗi trang tính một mục, dòng có chữ đầu tiên là tiêu đề cột, mỗi dòng sau thành *"Cột: giá trị; …"* kèm số dòng như Excel hiện; số nguyên không kèm `.0`, ngày viết `dd/mm/yyyy`. <br>• **`charset-normalizer`** (`text_tools.py` `decode_text`): dùng **sau cùng** — có BOM thì giải mã theo BOM (UTF-8, UTF-16, UTF-32), không có thì thử UTF-8, hỏng mới gọi `from_bytes(...).best()` để dò mã hoá cũ như Windows-1258. Có byte 0 mà không BOM, hoặc hơn 1 % ký tự điều khiển → không phải chữ. <br>• **Chia đoạn** — `chunker.py` `chunk_document()`: ngăn xếp tiêu đề (`headings.py`: *Phần* 1 · *Phụ lục* 1 · *Chương* 2 · *Mục* 3 · *Điều / Bước / Bài* 4 · *1.* 5 · *3.1.* 6; viết hoa chữ đầu hoặc cả từ, không kết thúc bằng dấu câu, ≤ 120 ký tự) kế thừa qua trang; không gộp hai mục; trong một mục gói câu tới 1.536 ký tự (512 token × 3 ký tự), đoạn sau lặp lại các câu cuối của đoạn trước tối đa 150 ký tự (50 token); câu dài hơn cỡ đoạn cắt ở khoảng trắng. Dòng bảng gói tối đa 20 dòng một đoạn, không chồng lấn; dòng bảng tính ghi thêm *"› Dòng a–b"* vào vị trí. Mỗi đoạn có `section_path`, `page_from` / `page_to` (chỉ PDF), `flagged`; `Chunk.embedding_text(tên tài liệu)` dựng tiền tố *"Tên tài liệu › Chương II › Điều 5"*. Phiên bản bộ chia đoạn `CHUNKER_VERSION = "c1"` (`limits.py`). <br>• **Gắn cờ** — `flagger.py` `looks_like_instruction()`: so mẫu câu ra lệnh tiếng Việt (trên chữ viết thường đã bỏ dấu, kể cả "đ") và tiếng Anh, cộng thẻ giả ranh giới (`</tai_lieu>`, `<he_thong>`) và cú pháp chèn ảnh markdown. Đoạn văn bị gắn cờ **đứng thành đoạn riêng**, không chồng lấn với đoạn bên cạnh, để phần thật của tài liệu vẫn dùng được. <br>• **Xem kết quả**: `uv run python -m dev.show_chunks "<tệp>"` in từng đoạn kèm vị trí, trang, cờ. <br>• **Kiểm thử**: `test_file_check.py` (19 tệp mẫu, 8 tệp sai, câu báo vi/en), `test_ingestion_on_fixtures.py` (bản quét, đoạn nguồn của 55 câu hỏi vàng nằm trọn trong một đoạn không gắn cờ, tiêu đề vắt trang, bảng, đúng 5 tài liệu độc bị gắn cờ), `test_chunker.py`, `test_ingestion_text.py` |
| **Đang dùng ở dữ liệu kiểm thử** | `tests/fixtures/rag/build_fixtures.py` ghi DOCX bằng python-docx: tên tài liệu kiểu *Title*, tiêu đề kiểu *Heading 1–3*, gạch đầu dòng kiểu *List Bullet*, bảng kiểu *Table Grid*. Ghi XLSX bằng openpyxl: mỗi tiêu đề cấp 2 của nguồn là một trang tính, dòng 1 là tiêu đề cột, ô toàn chữ số ghi thành số, trang *Ghi chú* giữ đoạn văn. Python-docx và openpyxl ghi giờ hiện tại vào thuộc tính tệp, nên sau khi lưu, tệp ZIP được ghi lại với mốc thời gian cố định để sinh lại ra đúng từng byte. `tests/unit/test_rag_fixture_files.py` đọc lại mọi tệp bằng ba thư viện này, độc lập với bộ bóc tách của service. `tests/fixtures/rag/bad_files.py` dùng openpyxl chế độ `write_only` sinh bảng tính 10.001 dòng; giới hạn đọc từ `sflow_rag.ingestion.limits` |
| **Lưu ý** | Kiểm giới hạn **trước khi** đọc hết: 20 MB, PDF ≤ 300 trang, XLSX ≤ 10.000 dòng (`BR-89`) — lúc tải lên chỉ đếm trang, đếm dòng; bộ đọc vẫn kiểm lại và báo `TOO_LARGE` cho tệp lọt qua. Bản khai kiểu của openpyxl gán `iter_rows` của trang tính chỉ đọc bằng hàm của `Worksheet` nên mypy báo nhầm — một dòng `type: ignore[misc]` có ghi lý do. Không dùng PyMuPDF (giấy phép AGPL). Văn bản ẩn trong PDF (chữ trắng) vẫn bị bóc ra (RAD-10) |
| **Tài liệu** | https://pypdf.readthedocs.io/ · https://python-docx.readthedocs.io/ · https://openpyxl.readthedocs.io/ · https://charset-normalizer.readthedocs.io/ |

---

# 6. Mô hình ngôn ngữ

## 6.1. google-genai

| | |
|---|---|
| **Tên / Loại** | `google-genai` 2.33 — SDK Python chính thức của Google cho Gemini. Apache-2.0 |
| **Công dụng** | Sinh véc-tơ nhúng (`embed_content`); sinh câu trả lời có gọi hàm |
| **Cách dùng trong dự án** | **Đang có — nhúng:** `llm/gemini.py` lớp `GeminiEmbeddingProvider`: `genai.Client(api_key=…, http_options=HttpOptions(timeout=30000))`, `client.models.embed_content(model, contents, config=EmbedContentConfig(task_type="RETRIEVAL_DOCUMENT", output_dimensionality=768))`. Một lô nhiều đoạn đi **một lần gọi** `…:batchEmbedContents`. Véc-tơ cắt 768 chiều được chuẩn hoá về độ dài 1 (bản cắt ngắn không tự chuẩn hoá). Lỗi SDK đổi thành hai loại ở `llm/embedding.py`: `LlmTemporaryError` (429 — đánh dấu quá tốc độ, 408, lỗi 5xx, hết thời gian chờ, mất kết nối) và `LlmPermanentError` (khoá sai, yêu cầu sai). Số token: lấy `statistics.token_count` nếu dịch vụ báo, không thì ước theo ký tự. Giao diện chung `EmbeddingProvider`; bản giả `llm/fake.py` (véc-tơ tất định từ băm các từ đã bỏ dấu, cài lỗi trước cho kiểm thử) dùng khi máy phát triển chưa có khoá. Chọn bằng `LLM_PROVIDER` (`gemini` · `fake` · để trống = có khoá thì Gemini, chưa có khoá thì bộ giả — bộ giả chỉ chạy ở `APP_ENV=dev`); tên mô hình `EMBEDDING_MODEL`. Kiểm thử gắn `httpx.MockTransport` vào `HttpOptions(httpx_client=…)` để chạy đúng mã SDK mà không gọi mạng. Câu hỏi nhúng bằng loại tác vụ `RETRIEVAL_QUERY` (`embed_query`). <br>**Đang có — trả lời:** `GeminiChatProvider.answer(system, history, prompt)` — `client.models.generate_content(model=CHAT_MODEL, contents=[lịch sử…, lời nhắc], config=GenerateContentConfig(system_instruction=…, max_output_tokens=800, temperature=0.2))`, chờ tối đa 20 giây (`HttpOptions(timeout=20000)`); lịch sử là `types.Content(role="user" \| "model")`; số token lấy `usage_metadata.prompt_token_count`, `candidates_token_count` + `thoughts_token_count`; câu trả lời rỗng → lỗi tạm thời. Mô hình mặc định `gemini-flash-lite-latest` (bí danh của Flash-Lite mới nhất — kiểm lại tên khi có khoá). Bản giả `FakeChatProvider` trả câu của đoạn chung nhiều từ nhất với câu hỏi kèm `[n]`, cài trước câu trả lời (`reply_next`) hoặc lỗi (`fail_next`) cho kiểm thử. <br>**Đang có — gọi hàm:** `answer(…, functions=FunctionOptions(specs, rounds, allow_calls))` khai đúng 4 hàm tra cứu đơn chỉ đọc (`tools/declarations.py`, `ADR-29`) bằng `types.Tool(function_declarations=[FunctionDeclaration(name, description, parameters_json_schema=…)])`; chế độ `FunctionCallingConfig(mode=AUTO)`, lượt cuối `NONE` để buộc trả lời bằng chữ; tắt tự gọi hàm của SDK (`AutomaticFunctionCallingConfig(disable=True)`) — máy chủ tự chạy hàm bằng API đơn với mã thông báo của người hỏi. Đọc phần trả về theo từng `part`: `function_call` (tên, `args`, `id`) kèm `thought_signature`, chữ bỏ phần `thought`. Vòng sau gửi lại mỗi vòng thành hai `Content`: `role="model"` các `Part(function_call=…, thought_signature=…)` nguyên văn, rồi `role="user"` các `Part(function_response=FunctionResponse(id, name, response))`. Tối đa 2 vòng gọi hàm, mỗi vòng 2 hàm (`chat/ask.py`). Bản giả đoán ý câu hỏi về đơn (mã đơn, "chờ tôi", "đơn của phòng", "đơn của tôi") để yêu cầu gọi hàm, tóm tắt kết quả nêu mã đơn; `call_next` cài trước yêu cầu gọi hàm <br>**Đang có — khoá riêng của tenant:** `llm/keys.py` `ModelKeys` — doanh nghiệp có khoá riêng thì dựng một cặp `GeminiEmbeddingProvider` + `GeminiChatProvider` bằng chính khoá đó (mỗi cặp một `genai.Client`), giữ tối đa 32 cặp theo dấu băm SHA-256 của khoá (`OrderedDict`, bỏ cặp ít dùng nhất); cả nhúng câu hỏi, trả lời, nhúng tài liệu khi đánh chỉ mục đều dùng cặp đó, không qua bộ giới hạn tốc độ và trần ngày của khoá nền tảng. Khoá riêng bị từ chối (`LlmPermanentError`) → báo dịch vụ không trả lời, **không** lùi về khoá nền tảng. Thử khoá (`knowledge/ai_key.py`) gửi một lượt `embed_content` ngắn bằng cặp dựng tạm, không giữ lại. Bản giả: khoá bắt đầu bằng `AIza` dùng chung bộ giả của nền tảng, khoá khác thành bộ giả luôn từ chối (`rejected=True`) |
| **Lưu ý** | Thời hạn chờ ngắn để kịp trần 30 giây của giao diện (`NFR-61`). Ghi số token báo về, kể cả token suy nghĩ, vào `llm_usage_logs` (`NFR-60`) — mỗi lượt gọi trong vòng gọi hàm một dòng. Mô hình có suy nghĩ bắt gửi lại `thought_signature` của phần gọi hàm ở lượt kế, thiếu thì dịch vụ báo lỗi yêu cầu |
| **Tài liệu** | https://github.com/googleapis/python-genai |

## 6.2. sentence-transformers *(chỉ cho thực nghiệm)*

| | |
|---|---|
| **Tên / Loại** | `sentence-transformers` 6.2 — Apache-2.0, kéo theo `torch` 2.15 (bản CPU, BSD-3-Clause), `transformers` 5.22 (Apache-2.0), `huggingface-hub` 1.33 (Apache-2.0). Mô hình `BAAI/bge-m3` — MIT. Nhóm phụ thuộc `eval`, không vào ảnh |
| **Công dụng** | Chạy mô hình nhúng mã nguồn mở trên máy |
| **Cách dùng trong dự án** | `eval/bge_m3.py` `BgeM3EmbeddingProvider` theo cùng giao diện `EmbeddingProvider`: `SentenceTransformer("BAAI/bge-m3", device="cpu")` nạp lười ở lần nhúng đầu, `encode(…, batch_size=8, normalize_embeddings=True)` ra véc-tơ 1.024 chiều độ dài 1; câu hỏi và đoạn nhúng như nhau (bge-m3 không phân biệt loại tác vụ). Bộ đánh giá chọn bằng `--embedder bge-m3`; cột véc-tơ trong CSDL dùng một lần được đổi sang `vector(1024)` và dựng lại chỉ mục HNSW (`eval/conftest.py`) — cấu trúc thật vẫn 768. Kết quả ở `eval/results/bge-m3.*` và `docs/rag-evaluation.md` |
| **Lưu ý** | Tải mô hình lần đầu khoảng 2,2 GB vào thư mục đệm của Hugging Face. **Ghim `huggingface-hub<2`**: bản 2.x kéo theo `httpx2`, mà có `httpx2` thì `TestClient` của Starlette tự đổi sang dùng nó — kiểu `TestClient` không còn là `httpx.Client`, kiểm kiểu của bộ kiểm thử cũ hỏng. Cài bằng `uv sync --group eval` (lệnh `uv sync` thường gỡ nhóm này). Không dùng trong `rag-service` đang chạy |
| **Tài liệu** | https://www.sbert.net/ |

---

# 7. Kiểm mã và kiểm thử

## 7.1. ruff

| | |
|---|---|
| **Tên / Loại** | `ruff`. MIT |
| **Công dụng** | Lint và định dạng mã Python trong một công cụ |
| **Cách dùng trong dự án** | `ruff` 0.17. Cấu hình ở `pyproject.toml`: dòng 120 ký tự; nhóm luật lỗi, tên, nâng cú pháp, lỗi thường gặp, rút gọn, bảo mật (`S`), pytest (`PT`); tắt ba luật báo chữ có dấu (cố ý viết tiếng Việt). `uv run ruff check .` và `uv run ruff format --check .` chạy ở mỗi lần kiểm và trong CI |
| **Tài liệu** | https://docs.astral.sh/ruff/ |

## 7.2. mypy

| | |
|---|---|
| **Tên / Loại** | `mypy`. MIT |
| **Công dụng** | Kiểm kiểu tĩnh |
| **Cách dùng trong dự án** | `mypy` 2.4, chế độ nghiêm (`strict = true`) cho cả `src/`, `dev/`, `tests/`, bật plugin `pydantic.mypy`. Sau này cùng import-linter ép ràng buộc *bộ ghép prompt chỉ nhận `AuthorizedChunk`* (`03` ADR-27) |
| **Tài liệu** | https://mypy.readthedocs.io/ |

## 7.3. import-linter

| | |
|---|---|
| **Tên / Loại** | `import-linter`. BSD-2-Clause |
| **Công dụng** | Kiểm luật phụ thuộc giữa các gói — vai trò như ArchUnit của Java |
| **Cách dùng trong dự án** | `import-linter` 2.15, chạy `uv run lint-imports`. **Đang có** hai hợp đồng: (1) kiểu `layers` — `main` → `devtools` → `deps` → `context` → `tenancy` → `security` \| `migrations` → `clients` → `common`, tầng dưới không nhập tầng trên, hai gói cùng dòng `\|` độc lập nhau; (2) kiểu `forbidden` — `common`, `clients`, `security`, `tenancy`, `migrations` không được nhập `config`, nên chỉ `config.py` (và tầng ghép `context`, `deps`, `main`) đọc biến môi trường; (3) điểm cuối kho tri thức không nhập thẳng SQL hay client; (4) **niêm phong `AuthorizedChunk`**: kiểu `forbidden` cấm mọi gói ngoài `vectorstore/` nhập `vectorstore/seal.py` (`allow_indirect_imports = true` — nhập kiểu đoạn thì được, chỉ cấm cầm dấu). `AuthorizedChunk` là `dataclass(frozen=True, kw_only=True)` có trường `seal` bắt buộc; `__post_init__` từ chối mọi giá trị khác `SEAL` — tạo ở nơi khác thì mypy báo thiếu tham số, chạy thật báo `TypeError`. Tầng mới: `indexing \| retrieval` → `vectorstore` → `tenancy` |
| **Tài liệu** | https://import-linter.readthedocs.io/ |

## 7.4. pytest · testcontainers · pip-audit

| | |
|---|---|
| **Tên / Loại** | `pytest` 9.2 — MIT · `testcontainers` 4.15 (kèm `postgres`, `redis`) — Apache-2.0 · `pip-audit` — Apache-2.0 |
| **Công dụng** | Chạy kiểm thử · dựng PostgreSQL có pgvector dùng một lần trong Docker · quét lỗ hổng đã biết của phụ thuộc |
| **Cách dùng trong dự án** | **Đang có:** `pytest` 9.2; ba nhãn `isolation`, `contract`, `slow` khai ở `pyproject.toml` (`--strict-markers` chặn nhãn gõ sai). `tests/conftest.py` đặt biến môi trường giả **ngay lúc nạp tệp** — trước khi nạp mã rag-service — để kiểm thử không phụ thuộc tệp `.env`, và xoá bộ đệm cấu hình ở mỗi ca; thêm tham số `--platform-url`, `--org-url`, `--ticket-url`, `--internal-token` cho bộ kiểm hợp đồng. `tests/isolation/` thử kết nối chéo trên CSDL dev, tự bỏ qua kèm lý do khi Docker chưa bật (dò một lần cho cả tệp — dò cổng đóng trên Windows mất ~6 giây mỗi lần). Tên hàm kiểm thử là câu tiếng Việt không dấu, docstring có dấu nói đủ ý. `tests/db_server.py`: fixture phiên dựng `pgvector/pgvector:pg18` bằng `testcontainers.community.postgres.PostgresContainer`, cài `vector`, `unaccent` vào template1, tạo CSDL + tài khoản mỗi doanh nghiệp đúng các bước khởi tạo, trỏ BE giả lập vào máy chủ đó qua biến `DEV_PG_*`; không có Docker thì bỏ qua kèm lý do. `tests/integration/`: áp cấu trúc hai lần, hai luồng áp cùng lúc, kịch bản bị sửa, CSDL thiếu phần mở rộng. `tests/isolation/`: 500 yêu cầu tuần tự qua API + 500 lần đọc trên 10 luồng, xen kẽ hai doanh nghiệp, đếm số lần thấy CSDL hay dòng của doanh nghiệp kia. **Sẽ có:** các bộ còn lại của `11` §6. Tích hợp chạy trên ảnh `pgvector/pgvector:pg18`, không dùng cơ sở dữ liệu giả lập trong bộ nhớ. **Bộ đánh giá `eval/`** cũng viết bằng pytest (mỗi câu hỏi vàng một ca có khẳng định, trượt thì mã thoát khác 0 — tiêu chí hợp lệ của RAD-12): `eval/conftest.py` nạp lại `tests/conftest.py` (biến môi trường giả, BE giả lập trong tiến trình) và fixture `db_server`, thêm tham số `--embedder`; fixture phiên tính số đo một lần rồi các ca đọc lại; khi xong ghi `eval/results/<bộ nhúng>.json` và `.md`. Không nằm trong `testpaths` nên `pytest` thường không chạy nó Bộ kiểm hợp đồng chạy được với BE giả lập hoặc service thật (`03` RR-20) |
| **Lưu ý** | Kiểm thử tích hợp cần Docker đang chạy |
| **Tài liệu** | https://docs.pytest.org/ · https://testcontainers-python.readthedocs.io/ · https://pypi.org/project/pip-audit/ |

## 7.5. reportlab · Pillow · phông Noto Sans *(chỉ dữ liệu kiểm thử)*

| | |
|---|---|
| **Tên / Loại** | `reportlab` 5.1 — BSD-3-Clause (kèm `types-reportlab` cho mypy) · `Pillow` 13 — MIT-CMU · Noto Sans Regular, Bold — SIL Open Font License 1.1, tệp phông và giấy phép đặt ở `tests/fixtures/rag/fonts/` |
| **Công dụng** | Sinh PDF có lớp chữ và PDF bản quét từ nguồn chữ · vẽ chữ lên ảnh trang · phông có đủ dấu tiếng Việt |
| **Cách dùng trong dự án** | Nhóm phụ thuộc `dev`, không vào ảnh chạy. `tests/fixtures/rag/build_fixtures.py`: PDF dựng bằng `SimpleDocTemplate` của reportlab (Platypus) — phông Noto Sans đăng ký bằng `TTFont` và nhúng vào tệp, bảng lặp dòng tiêu đề khi sang trang, số trang ở chân trang; `invariant=1` cố định mốc thời gian và mã định danh PDF nên sinh lại ra đúng từng byte. Bản quét: Pillow vẽ chữ lên ảnh A4 150 dpi, nghiêng 0,6° như giấy đặt lệch, reportlab đặt mỗi ảnh thành một trang — tệp không có lớp chữ nào. `bad_files.py` dùng `Canvas` của reportlab sinh PDF 301 trang. Chạy `uv run python -m tests.fixtures.rag.build_fixtures` để có tệp ở `tests/fixtures/rag/build/` (không lên Git) |
| **Lưu ý** | Không dùng phông của Windows: máy khác (Linux, CI) không có, và giấy phép không cho phân phối lại. Đổi phiên bản reportlab hoặc Pillow có thể đổi byte của tệp sinh ra — kiểm thử so hai lần sinh trên cùng máy, không so với tệp lưu sẵn |
| **Tài liệu** | https://docs.reportlab.com/ · https://pillow.readthedocs.io/ · https://fonts.google.com/noto/specimen/Noto+Sans · https://openfontlicense.org/ |

---

# 8. Đóng gói và chạy trong cụm

## 8.1. Docker — `Dockerfile` hai tầng · uv trong ảnh · `python:3.13.18-slim-trixie`

| | |
|---|---|
| **Tên / Loại** | Docker Engine 28 (Apache-2.0) · ảnh `python:3.13.18-slim-trixie` (Python 3.13 trên Debian 13 bản gọn) · ảnh `ghcr.io/astral-sh/uv:0.11.3` chỉ để lấy tệp chạy `uv` |
| **Công dụng** | Dựng ảnh chạy thật của `rag-service`: một ảnh, một tiến trình, chạy được ở máy phát triển lẫn trong cụm K3s |
| **Cách dùng trong dự án** | `sflow-rag/Dockerfile`. **Tầng `build`:** chép `uv` từ ảnh uv, `uv sync --frozen --no-dev` hai lần — lần đầu chỉ phụ thuộc (`--no-install-project`, lớp ảnh dùng lại khi chỉ sửa mã), lần sau cài chính gói `sflow_rag` dạng không sửa tại chỗ (`--no-editable`, ảnh chạy không cần thư mục `src/`). `--no-dev` bỏ nhóm `dev`; nhóm `eval` không phải nhóm mặc định nên cũng không vào. `UV_COMPILE_BYTECODE=1` biên dịch sẵn `.pyc` vì ảnh chạy với hệ tệp chỉ đọc. **Tầng `runtime`:** chỉ chép `/app/.venv`; người dùng `sflow` uid 10001; `APP_ENV=prod` sẵn (thiếu khoá Gemini là dừng ngay lúc khởi động); `HEALTHCHECK` gọi `/health` bằng chính Python (ảnh gọn không có curl); `CMD` chạy `uvicorn --factory sflow_rag.main:create_app` **một tiến trình** (bộ chạy nền đánh chỉ mục sống trong tiến trình), `--proxy-headers`, dừng êm trong 20 giây. `sflow-rag/.dockerignore` chặn `.env`, `.venv/`, `data/`, `tests/`, `eval/`, `dev/` khỏi ảnh. Ảnh 330 MB, môi trường ảo 116 MB |
| **Lưu ý** | `pyproject.toml` khai `readme` nên phải chép `README.md` trước lần `uv sync` thứ hai, không thì dựng gói lỗi. Hai dòng `FROM` ghim đúng bản vá — nâng thì sửa cả hai. Thư mục tạm `/tmp` giữ phần tệp đang tải lên (Starlette ghi ra đĩa khi quá 1 MB): thiếu chỗ thì FastAPI báo "không đọc được thân yêu cầu" — bộ bắt lỗi chung đổi thành 500 kèm mã tham chiếu và ghi `No space left on device` vào nhật ký. Số đo RAM ở `deploy/k8s/deployment.yaml` |
| **Tài liệu** | https://docs.docker.com/build/building/multi-stage/ · https://docs.astral.sh/uv/guides/integration/docker/ · https://hub.docker.com/_/python |

## 8.2. Kubernetes (K3s) · Kustomize · kubeconform

| | |
|---|---|
| **Tên / Loại** | Manifest Kubernetes (Deployment, Service, ConfigMap, PersistentVolumeClaim) · Kustomize 5.5 có sẵn trong `kubectl` 1.32 (Apache-2.0) · kubeconform 0.6.7 (Apache-2.0) chạy bằng ảnh Docker · `rancher/k3s:v1.32.9-k3s1` dùng một lần để thử |
| **Công dụng** | Bản nháp cách chạy `rag-service` trong cụm K3s của nhóm, để thành viên hạ tầng chép sang repo backend; kiểm manifest đúng lược đồ và chạy được thật trước khi chép |
| **Cách dùng trong dự án** | `sflow-rag/deploy/k8s/`: `kustomization.yaml` gom bốn tệp, đặt namespace `sflow-app` và nhãn chung. `configmap.yaml` — biến không bí mật, địa chỉ service Java theo tên DNS (`http://platform-service:8087`…), Redis `redis-service.sflow-shared-infra`. `deployment.yaml` — **một bản sao, kiểu thay `Recreate`** (ổ local-path chỉ gắn một pod; lúc khởi động bộ chạy nền xếp lại mọi tệp đang xử lý dở); bốn bí mật lấy từ Secret `rag-service-secrets` tạo ngoài Git; chạy uid 10001, hệ tệp gốc chỉ đọc, bỏ mọi capability, `seccompProfile: RuntimeDefault`; `startupProbe`, `readinessProbe`, `livenessProbe` cùng gọi `/health`; yêu cầu 100m CPU / 256 MiB, giới hạn 1 CPU / 512 MiB; `/tmp` là `emptyDir` trên đĩa giới hạn 512 MiB. `pvc.yaml` — 10 GiB lớp `local-path` có sẵn của K3s cho `/data/uploads`. `service.yaml` — `rag-service:8086`. Kiểm: `kubectl kustomize deploy/k8s` dựng ra bốn đối tượng, kubeconform `-strict` theo lược đồ Kubernetes 1.32, rồi áp vào một K3s chạy trong Docker và chạy `dev/smoke_image.py` qua pod (README của thư mục) |
| **Lưu ý** | Luật Traefik cho `/api/t/(ai\|knowledge)` **không** nằm ở đây — chép từ `07` §1.14 vào `ingressroute.yaml` chung của cụm. Chưa có kho ảnh: ảnh dựng ở máy rồi nạp thẳng vào containerd của K3s (`k3s ctr images import`), `imagePullPolicy: IfNotPresent`. K3s trong Docker không phân giải được tên container của Docker Compose từ trong pod — khi thử phải dùng địa chỉ IP |
| **Tài liệu** | https://kubernetes.io/docs/concepts/workloads/controllers/deployment/ · https://kubectl.docs.kubernetes.io/references/kustomize/ · https://github.com/yannh/kubeconform · https://docs.k3s.io/storage |

---

# 9. Đã xét, không dùng

| Tên | Lý do |
|---|---|
| LangChain, LlamaIndex | Che phần ghép prompt và bộ lọc quyền — đúng phần đồ án phải trình bày; kho véc-tơ dựng sẵn giả định bảng chung có cột siêu dữ liệu (`rag-decisions.md` RAD-02) |
| Spring AI, LangChain4j | Thuộc phương án Java đã thay (`03` ADR-25) |
| Apache Tika | Thuộc phương án Java; bên Python đọc bằng thư viện riêng từng định dạng (§5.1) |
| PyMuPDF | Giấy phép AGPL |
| SQLAlchemy, Alembic | Không dùng ORM — câu SQL quan trọng phải nhìn thấy nguyên văn; migration là tệp SQL đánh số |
| Celery | Hàng đợi bền đã là bảng `knowledge_files`; thêm broker là thêm một thành phần (`03` ADR-26) |
| Flask, Django | Không tự sinh tài liệu API, không kiểm kiểu sẵn; Django kèm ORM và trang quản trị không dùng tới |
| qdrant-client | Kho véc-tơ là pgvector trong Tenant DB (`03` ADR-13) |

---

# 10. Cách thêm một công nghệ vào danh mục

Khi mã `sflow-rag/` bắt đầu dùng một thư viện, công cụ chưa có ở đây, hoặc dùng thư viện cũ theo cách mới:

1. **Bảng tổng hợp §1:** thêm một dòng hoặc đổi trạng thái *Đã chọn* → *Đang dùng*.
2. **Mục chi tiết** trong nhóm phù hợp, tối thiểu: tên gói, phiên bản ghim, giấy phép · công dụng · cách dùng trong dự án (tệp nào, hàm nào, quy tắc gì) · lưu ý · tài liệu chính thức.
3. Chưa có trong `03` §3.2.1 thì cập nhật `03` cùng lúc.
4. Đã xét mà loại thì ghi vào §9 kèm lý do.

---

**Lịch sử phiên bản:** v1.0 — 28/10/2026 — Bản nháp đầu: danh mục các công nghệ đã chọn cho `rag-service` viết bằng Python; khung `sflow-rag/`: chín công nghệ chuyển sang đang dùng, ghi phiên bản và cách dùng thật, thêm môi trường dev Docker Compose (§3.3). Nền dùng chung: psycopg-pool, httpx, PyJWT, redis-py, testcontainers chuyển sang đang dùng; chốt giữ `httpx`. Bể kết nối kiểm kết nối khi lấy ra (`check`), kết nối đứt giữa chừng báo 503. Dữ liệu kiểm thử của trợ lý: thêm reportlab, Pillow, phông Noto Sans (§7.5); pypdf, python-docx, openpyxl đang dùng ở dữ liệu kiểm thử (§5.1). Bóc tách và chia đoạn: pypdf, python-docx, openpyxl, charset-normalizer chuyển lên phụ thuộc chạy và sang đang dùng — kiểm tệp theo chữ ký nội dung, bốn bộ đọc, chia đoạn theo cấu trúc, gắn cờ câu ra lệnh (§5.1). Tải tài liệu lên và hàng đợi: thêm python-multipart (§2.5), luồng nền bằng thư viện chuẩn (§2.6), cách tải tệp của FastAPI (§2.3), `class_row` / `scalar_row` và hàng đợi `FOR UPDATE SKIP LOCKED` của psycopg (§3.1). Đánh chỉ mục: google-genai (nhúng) và pgvector (ghi véc-tơ) chuyển sang đang dùng, bộ đếm Redis (`increment`, bộ giới hạn tốc độ), luồng nền gắn bộ xử lý năm giai đoạn (§2.6, §3.2, §4.4, §6.1). Sửa lỗi hàng đợi: lần chạy bị cắt ngang tính một lần thử, đóng dòng lịch sử, làm mới mốc nhận việc; kết nối vào CSDL thiếu `vector` vẫn mở được để báo đúng lỗi (§2.6, §3.2). Quản lý kho tri thức: phần `meta` nhận cả dạng tệp JSON như trình duyệt gửi, trả tệp gốc bằng `FileResponse`, tham số lặp (§2.3); ghép `ORDER BY` bằng `psycopg.sql`, bộ lọc mảng, tìm không dấu bằng `unaccent`, khoá dòng tài liệu (§3.1). 30/10/2026 — Truy xuất có lọc quyền: câu SQL lọc rồi xếp hạng bằng `<=>`, quét lặp HNSW, tìm kết hợp từ khoá + RRF (§3.2); niêm phong `AuthorizedChunk` bằng import-linter (§7.3). Hỏi đáp: mô hình trả lời Gemini `generate_content` (§6.1), bản chụp nguồn `Jsonb`, `clock_timestamp()` (§3.1), trần ngày đếm trên Redis (§4.4). Bốn hàm tra cứu đơn: gọi hàm của Gemini — khai báo, chế độ tự chọn / không gọi, gửi lại chữ ký suy nghĩ (§6.1). 02/11/2026 — Khoá riêng, mức dùng, tài liệu liên quan, điểm cuối nội bộ: mã hoá khoá mô hình riêng, so mã nội bộ thời gian hằng (§4.3); đệm khoá riêng, mức dùng, véc-tơ câu tìm, dấu nhật ký khoá hỏng trên Redis (§4.4); dựng bộ mô hình Gemini theo từng khoá, giữ tối đa 32 bộ (§6.1). Đánh giá và thực nghiệm: sentence-transformers chạy bge-m3 trên máy, ghim `huggingface-hub<2` (§6.2); bộ đánh giá bằng pytest (§7.4). 03/11/2026 — Đóng gói: nhóm mới §8 — `Dockerfile` hai tầng có uv, ảnh chạy một tiến trình không phải root (§8.1); manifest K3s nháp, Kustomize, kubeconform, thử trên K3s dùng một lần (§8.2); hai nhóm cuối đổi số thành §9, §10.

*Hết tài liệu TEC-MTA-02 v1.0.*
