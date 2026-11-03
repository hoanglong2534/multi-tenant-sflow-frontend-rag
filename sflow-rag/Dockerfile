# Ảnh chạy thật của rag-service, dựng hai tầng:
#   1. build   — uv cài đúng phiên bản trong uv.lock vào /app/.venv (bỏ nhóm dev, eval), rồi cài chính gói sflow_rag.
#   2. runtime — chỉ chép môi trường ảo sang ảnh Python gọn, chạy bằng người dùng không phải root, cổng 8086.
# Dựng: docker build -t sflow/rag-service:0.1.0 .   ·   Chạy thử với BE giả lập: xem README, mục "Đóng gói".

# Phiên bản ghim cứng để lần dựng nào cũng ra cùng ảnh; nâng thì sửa cả hai dòng dưới.
FROM ghcr.io/astral-sh/uv:0.11.3 AS uv
FROM python:3.13.18-slim-trixie AS build

COPY --from=uv /uv /usr/local/bin/uv

# Biên dịch sẵn .pyc (ảnh chạy với hệ tệp chỉ đọc), chép tệp thay vì liên kết, không để uv tự tải Python khác
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/app/.venv

WORKDIR /app

# Cài phụ thuộc trước, mã sau: sửa mã không phải tải lại thư viện
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# README.md cần vì pyproject.toml khai `readme`; --no-editable để ảnh chạy không cần thư mục src/
COPY README.md ./
COPY src ./src
RUN uv sync --frozen --no-dev --no-editable


FROM python:3.13.18-slim-trixie AS runtime

ARG APP_UID=10001

RUN groupadd --system --gid ${APP_UID} sflow \
    && useradd --system --uid ${APP_UID} --gid sflow --no-create-home --shell /usr/sbin/nologin sflow \
    && mkdir -p /data/uploads \
    && chown sflow:sflow /data/uploads

COPY --from=build /app/.venv /app/.venv

# APP_ENV=prod: không mở điểm cuối thử nghiệm, không cho chạy bộ mô hình giả — thiếu khoá Gemini là dừng lúc khởi động
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    APP_ENV=prod \
    UPLOAD_DIR=/data/uploads

WORKDIR /app
USER ${APP_UID}
EXPOSE 8086
VOLUME ["/data/uploads"]

# Ảnh gọn không có curl — hỏi điểm kiểm tra sức khoẻ bằng chính Python
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8086/health', timeout=3)"]

# Một tiến trình: bộ chạy nền đánh chỉ mục sống trong tiến trình này, nhiều tiến trình sẽ xếp lại việc của nhau
CMD ["uvicorn", "--factory", "sflow_rag.main:create_app", "--host", "0.0.0.0", "--port", "8086", "--workers", "1", \
     "--proxy-headers", "--forwarded-allow-ips", "*", "--timeout-graceful-shutdown", "20"]
