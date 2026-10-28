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
> **Hiện trạng.** Danh mục lập cùng quyết định viết `rag-service` bằng Python. Mọi mục đang ở trạng thái **Đã chọn** — phần *Cách dùng trong dự án* ghi chỗ sẽ dùng theo `11` §4.8 và được viết lại thành mô tả thật khi mã đưa thư viện đó vào. Phiên bản chính xác ghim trong `sflow-rag/uv.lock`.
>
> **Cách đọc.** Tra nhanh ở bảng tổng hợp §1. Chi tiết theo nhóm ở §2 → §7. Đã xét mà loại ở §8.

---

## MỤC LỤC

1. [Bảng tổng hợp](#1-bảng-tổng-hợp)
2. [Nền ứng dụng](#2-nền-ứng-dụng)
3. [Cơ sở dữ liệu](#3-cơ-sở-dữ-liệu)
4. [Gọi service khác, bảo mật, bộ đệm](#4-gọi-service-khác-bảo-mật-bộ-đệm)
5. [Bóc tách tài liệu](#5-bóc-tách-tài-liệu)
6. [Mô hình ngôn ngữ](#6-mô-hình-ngôn-ngữ)
7. [Kiểm mã và kiểm thử](#7-kiểm-mã-và-kiểm-thử)
8. [Đã xét, không dùng](#8-đã-xét-không-dùng)
9. [Cách thêm một công nghệ vào danh mục](#9-cách-thêm-một-công-nghệ-vào-danh-mục)

---

# 1. Bảng tổng hợp

Trạng thái: **Đang dùng** — có trong mã đang chạy · **Đã chọn** — đã chốt, mã chưa dùng tới · **Không dùng** — đã xét và loại (§8).

| # | Tên | Loại | Công dụng một dòng | Trạng thái |
|---|---|---|---|---|
| 1 | Python 3.13 | Ngôn ngữ | Ngôn ngữ của `rag-service` | Đã chọn |
| 2 | uv | Công cụ | Tạo môi trường ảo, cài và khoá phụ thuộc | Đã chọn |
| 3 | FastAPI + Uvicorn | Thư viện + máy chủ | Khung API REST, tự sinh tài liệu OpenAPI và Swagger UI | Đã chọn |
| 4 | Pydantic v2 + pydantic-settings | Thư viện | Mô hình dữ liệu có kiểm kiểu; đọc cấu hình từ biến môi trường | Đã chọn |
| 5 | psycopg 3 + psycopg_pool | Thư viện | Kết nối PostgreSQL, bể kết nối mỗi tenant | Đã chọn |
| 6 | pgvector (Python) | Thư viện | Đăng ký kiểu `vector` cho psycopg | Đã chọn |
| 7 | httpx | Thư viện | Gọi API của service khác | Đã chọn |
| 8 | PyJWT | Thư viện | Kiểm mã thông báo HS256 | Đã chọn |
| 9 | cryptography | Thư viện | Mã hoá, giải mã AES-256-GCM | Đã chọn |
| 10 | redis-py | Thư viện | Bộ đếm, bộ đệm dùng chung trên Redis | Đã chọn |
| 11 | pypdf · python-docx · openpyxl · charset-normalizer | Thư viện | Đọc chữ từ PDF, DOCX, XLSX, TXT | Đã chọn |
| 12 | google-genai | SDK | Gọi Gemini: nhúng, trả lời có gọi hàm | Đã chọn |
| 13 | ruff · mypy · import-linter | Công cụ | Lint và định dạng · kiểm kiểu · luật tầng | Đã chọn |
| 14 | pytest · testcontainers · pip-audit | Công cụ | Kiểm thử · PostgreSQL dùng một lần · quét lỗ hổng phụ thuộc | Đã chọn |
| 15 | sentence-transformers | Thư viện | Chạy bge-m3 trên máy để so sánh mô hình nhúng — chỉ cho thực nghiệm | Đã chọn |

---

# 2. Nền ứng dụng

## 2.1. Python 3.13

| | |
|---|---|
| **Tên / Loại** | CPython 3.13 — ngôn ngữ. Giấy phép PSF |
| **Công dụng** | Ngôn ngữ của `rag-service`, service duy nhất của backend không viết bằng Java (`03` ADR-25) |
| **Cách dùng trong dự án** | Toàn bộ `sflow-rag/src/sflow_rag/`, `tests/`, `eval/`, `dev/`. Ảnh chạy `python:3.13-slim` |
| **Lưu ý** | Chú thích kiểu ở mọi hàm công khai — mypy chạy chế độ nghiêm (§7.2) |
| **Tài liệu** | https://docs.python.org/3.13/ |

## 2.2. uv

| | |
|---|---|
| **Tên / Loại** | `uv` — công cụ quản lý dự án Python. MIT hoặc Apache-2.0 |
| **Công dụng** | Một lệnh tạo môi trường ảo, cài phụ thuộc và ghi **tệp khoá** — máy khác và ảnh Docker cài đúng phiên bản đó |
| **Cách dùng trong dự án** | `sflow-rag/pyproject.toml` khai phụ thuộc; `uv.lock` ghim phiên bản; `uv run` chạy ứng dụng, kiểm thử, công cụ kiểm mã. Nhóm phụ thuộc `dev`, `eval` tách khỏi phụ thuộc chạy, ảnh không cài hai nhóm này |
| **Lưu ý** | Sửa phụ thuộc bằng `uv add` / `uv remove`, không sửa tay `uv.lock` |
| **Tài liệu** | https://docs.astral.sh/uv/ |

## 2.3. FastAPI + Uvicorn

| | |
|---|---|
| **Tên / Loại** | `fastapi` — khung API; `uvicorn` — máy chủ ASGI. FastAPI: MIT; Uvicorn: BSD-3-Clause |
| **Công dụng** | Khai báo điểm cuối bằng hàm Python có chú thích kiểu; tự kiểm đầu vào, tự sinh tài liệu OpenAPI và trang **Swagger UI** ở `/docs` để bấm thử |
| **Cách dùng trong dự án** | `main.py` tạo ứng dụng, gắn router của `knowledge/`, `chat/`, `aikey/`, `usage/`, `related/`, `internal/`. **Dependency** của FastAPI cấp cho mỗi yêu cầu: người gọi (từ mã thông báo), hồ sơ quyền, kết nối Tenant DB của đúng tenant — trả lại kết nối trong `finally`, không có biến toàn cục giữ tenant (`03` RR-01). Bộ xử lý lỗi chung đổi mọi lỗi sang khuôn `07` §1.3 |
| **Lưu ý** | Hàm điểm cuối viết dạng đồng bộ (`def`) — FastAPI chạy chúng trong bể luồng, hợp với psycopg đồng bộ. Swagger UI cần khai lược đồ bảo mật Bearer để thử được điểm cuối sau đăng nhập |
| **Tài liệu** | https://fastapi.tiangolo.com/ · https://www.uvicorn.org/ |

## 2.4. Pydantic v2 + pydantic-settings

| | |
|---|---|
| **Tên / Loại** | `pydantic`, `pydantic-settings`. MIT |
| **Công dụng** | Lớp dữ liệu có kiểm kiểu lúc chạy; đọc cấu hình từ biến môi trường vào một lớp duy nhất |
| **Cách dùng trong dự án** | Mô hình yêu cầu, phản hồi theo `07` §14 (tên trường camelCase như giao diện đang đọc). `clients/schemas.py`: mô hình của **mọi phản hồi từ service khác** — BE trả thiếu trường thì báo lỗi nêu đúng tên trường. `config.py`: một lớp cấu hình chứa mọi địa chỉ `SFLOW_URL_*`, bí mật, Redis, thư mục tệp |
| **Lưu ý** | BE giả lập ở `dev/be_stub/` dựng phản hồi từ chính các mô hình trong `clients/schemas.py`, nên không thể lệch hợp đồng |
| **Tài liệu** | https://docs.pydantic.dev/ · https://docs.pydantic.dev/latest/concepts/pydantic_settings/ |

---

# 3. Cơ sở dữ liệu

## 3.1. psycopg 3 + psycopg_pool

| | |
|---|---|
| **Tên / Loại** | `psycopg`, `psycopg_pool`. LGPL-3.0 |
| **Công dụng** | Trình điều khiển PostgreSQL; bể kết nối |
| **Cách dùng trong dự án** | `tenancy/pools.py`: **một bể cho mỗi tenant**, mở lười, thu hồi sau 30 phút nhàn rỗi, cỡ bể đọc từ cấu hình. SQL viết tay trong các tệp `repository.py` và `vectorstore/pg_vector_store.py` — không ORM. Nhận việc đánh chỉ mục bằng `FOR UPDATE SKIP LOCKED` (`03` ADR-26) |
| **Lưu ý** | Tham số luôn truyền qua chỗ giữ chỗ của psycopg, không ghép chuỗi. Tên cột trong `ORDER BY` lấy từ danh sách cho phép, không lấy từ người dùng |
| **Tài liệu** | https://www.psycopg.org/psycopg3/docs/ |

## 3.2. pgvector cho Python

| | |
|---|---|
| **Tên / Loại** | `pgvector` (gói Python). MIT |
| **Công dụng** | `register_vector` đăng ký kiểu `vector` của PostgreSQL cho psycopg 3 — ghi và đọc véc-tơ như mảng số |
| **Cách dùng trong dự án** | Chỉ `vectorstore/pg_vector_store.py`: ghi véc-tơ của đoạn, chạy câu truy vấn lọc phạm vi rồi xếp hạng bằng `<=>` với `hnsw.iterative_scan` (`03` ADR-27). Luật import-linter cấm gói khác dùng |
| **Lưu ý** | Số chiều cố định 768 theo kiểu cột (`06` `knowledge_chunks.embedding`) |
| **Tài liệu** | https://github.com/pgvector/pgvector-python |

---

# 4. Gọi service khác, bảo mật, bộ đệm

## 4.1. httpx

| | |
|---|---|
| **Tên / Loại** | `httpx`. BSD-3-Clause |
| **Công dụng** | Máy khách HTTP |
| **Cách dùng trong dự án** | `clients/http.py`: một bộ gọi dùng chung — thời hạn chờ, chuyển tiếp mã thông báo của người hỏi hoặc gắn mã xác thực nội bộ, đổi lỗi của BE sang mã `MSG-*`. `platform_client.py`, `org_client.py`, `ticket_client.py` gọi theo `rag-service-contract.md`. Kiểm thử gắn BE giả lập vào `httpx.ASGITransport` — gọi ngay trong tiến trình, không cần mạng |
| **Lưu ý** | Đích gọi chỉ đọc từ `config.py`; đổi BE giả lập sang service thật chỉ đổi biến môi trường |
| **Tài liệu** | https://www.python-httpx.org/ |

## 4.2. PyJWT

| | |
|---|---|
| **Tên / Loại** | `PyJWT`. MIT |
| **Công dụng** | Kiểm chữ ký và hạn của mã thông báo JWT |
| **Cách dùng trong dự án** | `security/jwt.py`: kiểm HS256 bằng `SFLOW_JWT_SECRET_BASE64` — cùng khoá với service Java; đọc `sub` và `tenant`. `dev/mint_token.py` ký mã thông báo dạng giống auth-service để thử ở Swagger |
| **Lưu ý** | Chỉ chấp nhận thuật toán HS256 — khai cố định, không lấy theo phần đầu của mã thông báo |
| **Tài liệu** | https://pyjwt.readthedocs.io/ |

## 4.3. cryptography

| | |
|---|---|
| **Tên / Loại** | `cryptography`. Apache-2.0 hoặc BSD-3-Clause |
| **Công dụng** | Mã hoá xác thực AES-256-GCM |
| **Cách dùng trong dự án** | Giải mã mật khẩu Tenant DB nhận từ platform-service; mã hoá khoá mô hình ngôn ngữ của tenant trước khi gửi org-service lưu. Định dạng chuỗi và khoá dùng chung với `javax.crypto` của service Java (`rag-service-contract.md`) |
| **Lưu ý** | Khoá đọc từ biến môi trường, không ghi vào mã hay tệp lên Git (`NFR-15`) |
| **Tài liệu** | https://cryptography.io/ |

## 4.4. redis-py

| | |
|---|---|
| **Tên / Loại** | `redis`. MIT |
| **Công dụng** | Máy khách Redis |
| **Cách dùng trong dự án** | Trần ngày toàn nền tảng (`BR-91`) · giới hạn tốc độ nhúng của khoá nền tảng · đệm véc-tơ câu truy vấn gợi ý tài liệu (`FR-81`) · đệm hồ sơ quyền 30 giây · đệm thông số tenant 5 phút. Mọi khoá mang tiền tố riêng của `rag-service` |
| **Lưu ý** | Redis mất dữ liệu thì bộ đếm về 0 — lỗi 429 của Google vẫn được xử lý mềm |
| **Tài liệu** | https://redis.readthedocs.io/ |

---

# 5. Bóc tách tài liệu

## 5.1. pypdf · python-docx · openpyxl · charset-normalizer

| | |
|---|---|
| **Tên / Loại** | `pypdf` — BSD-3-Clause · `python-docx` — MIT · `openpyxl` — MIT · `charset-normalizer` — MIT |
| **Công dụng** | Đọc chữ theo trang từ PDF · đoạn và bảng từ DOCX · dòng từ XLSX · tự dò mã hoá của tệp chữ thuần |
| **Cách dùng trong dự án** | `ingestion/extract/`, một tệp cho mỗi định dạng. Trang PDF có ảnh mà trích được dưới 32 ký tự → cả tệp là bản quét (`02` §5.10). Loại tệp nhận theo **chữ ký nội dung**, không theo đuôi (`NFR-19`) |
| **Lưu ý** | Kiểm giới hạn trước khi đọc hết: 20 MB, PDF ≤ 300 trang, XLSX ≤ 10.000 dòng (`BR-89`) |
| **Tài liệu** | https://pypdf.readthedocs.io/ · https://python-docx.readthedocs.io/ · https://openpyxl.readthedocs.io/ · https://charset-normalizer.readthedocs.io/ |

---

# 6. Mô hình ngôn ngữ

## 6.1. google-genai

| | |
|---|---|
| **Tên / Loại** | `google-genai` — SDK Python chính thức của Google cho Gemini. Apache-2.0 |
| **Công dụng** | Sinh véc-tơ nhúng (`embed_content`); sinh câu trả lời có gọi hàm |
| **Cách dùng trong dự án** | `llm/gemini.py`: nhúng bằng `gemini-embedding-2` cắt 768 chiều, tách loại tác vụ tài liệu và câu hỏi; trả lời bằng Flash-Lite, khai đúng 4 hàm tra cứu đơn. Tên mô hình đọc từ cấu hình (`ADR-29`). `llm/provider.py` là giao diện chung để kiểm thử thay bằng `llm/fake.py` |
| **Lưu ý** | Thời hạn chờ ngắn để kịp trần 30 giây của giao diện (`NFR-61`). Ghi số token báo về, kể cả token suy nghĩ, vào `llm_usage_logs` (`NFR-60`) |
| **Tài liệu** | https://github.com/googleapis/python-genai |

## 6.2. sentence-transformers *(chỉ cho thực nghiệm)*

| | |
|---|---|
| **Tên / Loại** | `sentence-transformers`. Apache-2.0 — nhóm phụ thuộc `eval`, không vào ảnh |
| **Công dụng** | Chạy mô hình nhúng mã nguồn mở trên máy |
| **Cách dùng trong dự án** | `eval/`: chạy bge-m3 để so với `gemini-embedding-2` trên cùng bộ câu hỏi kiểm thử (`rag-decisions.md` RAD-12) |
| **Lưu ý** | Tải mô hình lần đầu mất vài GB; không dùng trong `rag-service` đang chạy |
| **Tài liệu** | https://www.sbert.net/ |

---

# 7. Kiểm mã và kiểm thử

## 7.1. ruff

| | |
|---|---|
| **Tên / Loại** | `ruff`. MIT |
| **Công dụng** | Lint và định dạng mã Python trong một công cụ |
| **Cách dùng trong dự án** | Cấu hình ở `pyproject.toml`; `uv run ruff check .` và `uv run ruff format --check .` chạy ở mỗi lần kiểm và trong CI |
| **Tài liệu** | https://docs.astral.sh/ruff/ |

## 7.2. mypy

| | |
|---|---|
| **Tên / Loại** | `mypy`. MIT |
| **Công dụng** | Kiểm kiểu tĩnh |
| **Cách dùng trong dự án** | Chế độ nghiêm cho `src/`. Cùng import-linter ép ràng buộc *bộ ghép prompt chỉ nhận `AuthorizedChunk`* (`03` ADR-27) |
| **Tài liệu** | https://mypy.readthedocs.io/ |

## 7.3. import-linter

| | |
|---|---|
| **Tên / Loại** | `import-linter`. BSD-2-Clause |
| **Công dụng** | Kiểm luật phụ thuộc giữa các gói — vai trò như ArchUnit của Java |
| **Cách dùng trong dự án** | Hợp đồng trong `pyproject.toml`: `api` → `service` → `repository` / `clients` một chiều; chỉ `vectorstore/` dùng thư viện pgvector và dựng `AuthorizedChunk` (`rag-decisions.md` RAD-03) |
| **Tài liệu** | https://import-linter.readthedocs.io/ |

## 7.4. pytest · testcontainers · pip-audit

| | |
|---|---|
| **Tên / Loại** | `pytest` — MIT · `testcontainers` — Apache-2.0 · `pip-audit` — Apache-2.0 |
| **Công dụng** | Chạy kiểm thử · dựng PostgreSQL có pgvector dùng một lần trong Docker · quét lỗ hổng đã biết của phụ thuộc |
| **Cách dùng trong dự án** | `tests/unit/`, `integration/`, `isolation/`, `contract/` (`11` §6). Tích hợp chạy trên ảnh `pgvector/pgvector:pg18`, không dùng cơ sở dữ liệu giả lập trong bộ nhớ. Bộ kiểm hợp đồng chạy được với BE giả lập hoặc service thật (`03` RR-20) |
| **Lưu ý** | Kiểm thử tích hợp cần Docker đang chạy |
| **Tài liệu** | https://docs.pytest.org/ · https://testcontainers-python.readthedocs.io/ · https://pypi.org/project/pip-audit/ |

---

# 8. Đã xét, không dùng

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

# 9. Cách thêm một công nghệ vào danh mục

Khi mã `sflow-rag/` bắt đầu dùng một thư viện, công cụ chưa có ở đây, hoặc dùng thư viện cũ theo cách mới:

1. **Bảng tổng hợp §1:** thêm một dòng hoặc đổi trạng thái *Đã chọn* → *Đang dùng*.
2. **Mục chi tiết** trong nhóm phù hợp, tối thiểu: tên gói, phiên bản ghim, giấy phép · công dụng · cách dùng trong dự án (tệp nào, hàm nào, quy tắc gì) · lưu ý · tài liệu chính thức.
3. Chưa có trong `03` §3.2.1 thì cập nhật `03` cùng lúc.
4. Đã xét mà loại thì ghi vào §8 kèm lý do.

---

**Lịch sử phiên bản:** v1.0 — 28/10/2026 — Bản nháp đầu: danh mục các công nghệ đã chọn cho `rag-service` viết bằng Python.

*Hết tài liệu TEC-MTA-02 v1.0.*
