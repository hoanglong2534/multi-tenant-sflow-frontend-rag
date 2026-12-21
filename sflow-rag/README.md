# SFLOW · Dịch vụ tri thức

Dịch vụ FastAPI tiếp nhận tài liệu, tìm các đoạn liên quan đến câu hỏi và trả lời kèm nguồn. Mỗi doanh nghiệp có kho tri thức trong cơ sở dữ liệu PostgreSQL riêng.

## Chạy cục bộ

Cần Python 3.13, uv và Docker Compose. Chạy từ thư mục `sflow-rag/`. Tạo `.env` từ mẫu nếu chưa có và kiểm tra cấu hình trước khi chạy. Lệnh `dev.reset_db` đặt lại dữ liệu mẫu, chỉ dùng với cơ sở dữ liệu phát triển.

```bash
cp -n .env.example .env
uv sync
docker compose -f docker-compose.dev.yml up -d
uv run python -m dev.reset_db
```

Khi PostgreSQL và Redis đã sẵn sàng, mở hai terminal cùng tại `sflow-rag/`. Terminal thứ nhất chạy API nghiệp vụ giả lập.

```bash
uv run uvicorn --factory dev.be_stub.app:create_stub_app --port 9000
```

Terminal thứ hai chạy dịch vụ tri thức.

```bash
uv run uvicorn --factory sflow_rag.main:create_app --port 8086 --reload
```

Mở [Swagger UI](http://localhost:8086/docs) để xem các API. Khi sử dụng backend Java, cấu hình các địa chỉ `SFLOW_URL_*` trong môi trường chạy. Môi trường production cần `GEMINI_API_KEY`.

## Kiểm thử

```bash
uv run pytest
uv run pytest -m contract
uv run pytest -m isolation
```

Các bài kiểm thử dùng PostgreSQL tạm thời cần Docker đang chạy.
