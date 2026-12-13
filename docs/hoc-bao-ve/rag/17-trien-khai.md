# Chương 17 — Triển khai

## ⚡ Đọc nhanh

- Ảnh Docker **hai tầng**: tầng dựng cài thư viện bằng **uv** (ghim chính xác từng phiên bản), tầng chạy chỉ chép môi trường ảo — gọn, không có công cụ thừa.
- Pod chạy bằng **uid 10001**, hệ tệp gốc **chỉ đọc**, `APP_ENV=prod` (không có trang dev, không cho dùng bộ mô hình giả).
- **Một bản sao, chiến lược `Recreate`** vì ổ tệp chỉ gắn được một pod và bộ chạy nền nằm trong tiến trình — đã nói rõ, và hàng đợi sẵn sàng cho nhiều bản sao.
- RAM 256–512 MiB theo số đo; ba bí mật dùng chung với Java từ Secret chung, khoá Gemini ở Secret riêng.
- Trên `sflow.io.vn` chạy thật; ảnh đang chạy còn thiếu ba bản sửa mới, chờ nhóm backend dựng lại.
- Pod cứng: hệ tệp gốc chỉ đọc, bỏ quyền đặc biệt, seccomp, không token Kubernetes; RAM 256–512 MiB theo số đo.

---

## 📘 Kiến thức nền

### Ảnh Docker hai tầng (multi-stage build)

- **Tầng dựng**: có công cụ cài đặt, tải thư viện.
- **Tầng chạy**: chỉ chép **kết quả** sang ảnh gọn.

Ảnh chạy nhỏ hơn, ít phần mềm thừa → ít lỗ hổng.

> 💡 **Ví dụ đời thường:** nấu ăn trong bếp (đủ dao thớt, nồi niêu) rồi chỉ bưng **đĩa thức ăn** ra bàn — khách không cần thấy cái bếp.

### uv

Trình quản lý gói Python (viết bằng Rust), thay pip / venv. Tệp `uv.lock` **ghim chính xác** phiên bản mọi thư viện (cả thư viện con); `uv sync --frozen` cài đúng bản đó, tệp khoá lệch thì báo lỗi thay vì tự cập nhật.

### Kubernetes (K3s)

| Khái niệm | Là gì |
|---|---|
| **Deployment** | Khai pod chạy ảnh nào, bao nhiêu bản sao, tài nguyên, đầu dò |
| **Service** | Tên DNS ổn định trong cụm (`rag-service:8086`) |
| **ConfigMap / Secret** | Biến không bí mật / biến bí mật |
| **PVC** | Ổ đĩa bền gắn vào pod |
| **Kustomize** | Gom các tệp YAML, gắn namespace chung |

---

## 🔧 Trong SFLOW

### 1. Dockerfile hai tầng

```dockerfile
# sflow-rag/Dockerfile (rút gọn)
FROM ghcr.io/astral-sh/uv:0.11.3 AS uv                  # phiên bản ghim cứng
FROM python:3.13.18-slim-trixie AS build
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 ...
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project      # cài thư viện TRƯỚC: sửa mã không phải tải lại thư viện
COPY src ./src
RUN uv sync --frozen --no-dev --no-editable

FROM python:3.13.18-slim-trixie AS runtime
COPY --from=build /app/.venv /app/.venv                 # chỉ chép môi trường ảo
ENV APP_ENV=prod UPLOAD_DIR=/data/uploads ...
USER 10001                                              # không chạy bằng root
CMD ["uvicorn", "--factory", "sflow_rag.main:create_app", "--port", "8086", "--workers", "1",
     "--proxy-headers", "--forwarded-allow-ips", "*", "--timeout-graceful-shutdown", "20"]
```

| Điểm | Vì sao |
|---|---|
| Cài thư viện **trước** khi chép mã | Docker đệm từng bước; sửa mã chỉ dựng lại bước cuối, không tải lại thư viện |
| `UV_COMPILE_BYTECODE=1` | Biên dịch sẵn `.pyc`, vì pod chạy với hệ tệp gốc **chỉ đọc** — Python không ghi `.pyc` lúc chạy được |
| `APP_ENV=prod` mặc định | Không có `/dev/*`; thiếu khoá Gemini là **dừng lúc khởi động** |
| uid 10001 | Không chạy bằng root |
| `--workers 1` | Bộ chạy nền nằm trong tiến trình; nhiều tiến trình thì lúc khởi động mỗi cái sẽ "xếp lại việc bỏ dở" của cái kia |
| `--proxy-headers` | Đọc `X-Forwarded-For` từ Traefik để biết IP người thao tác |

Ảnh khoảng **330 MB**, trong đó môi trường ảo ~116 MB.

📂 Xem code: [Dockerfile](../../../sflow-rag/Dockerfile)

### 2. Manifest K3s

| Tệp | Nội dung |
|---|---|
| `deployment.yaml` | Pod rag-service |
| `service.yaml` | `rag-service:8086` trong cụm |
| `configmap.yaml` | Địa chỉ service Java, Redis, mô hình, hạn mức |
| `pvc.yaml` | Ổ tệp tri thức 10 GiB, gắn một pod (`ReadWriteOnce`) |

> 🔗 **Phía backend:** thư mục `deploy/k8s/` trong `sflow-rag` là **bản tham khảo**. Cụm thật dùng manifest ở repo backend — `infra/apps/rag-service.yaml`, cùng nội dung chính — do thành viên backend dựng ảnh và triển khai. 📂 [rag-service.yaml](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/infra/apps/rag-service.yaml>)

**Vì sao một bản sao + `Recreate`:**
- Ổ `local-path` chỉ gắn được vào **một pod**.
- Lúc khởi động, bộ chạy nền xếp lại mọi tệp đang xử lý dở; hai bản cùng chạy sẽ xếp lại việc của nhau.
- `Recreate` = dừng hẳn bản cũ rồi mới chạy bản mới. Đổi lại vài giây gián đoạn khi nâng cấp.

**Tài nguyên** (theo số đo khi đóng gói):

| | Giá trị | Căn cứ |
|---|---|---|
| Yêu cầu | CPU 100m, RAM 256 MiB | Rảnh ~98 MiB |
| Trần | CPU 1, RAM 512 MiB | 3 PDF 300 trang ~153 MiB; 6 tệp 19 MB tải cùng lúc ~382 MiB |
| `/tmp` | 512 MiB **trên đĩa** | Chứa phần tệp đang tải lên — không chiếm RAM |

**Bảo mật pod:** không chạy root · hệ tệp gốc chỉ đọc · bỏ mọi quyền đặc biệt (capability) · seccomp mặc định · **không gắn token** gọi API Kubernetes (pod không cần).

**Đầu dò** — đều gọi `GET /health`:

| Đầu dò | Mục đích |
|---|---|
| Khởi động | Chờ tối đa 60 giây (máy chạy cụm có thể bận) |
| Sẵn sàng | Chỉ nhận lưu lượng khi sẵn sàng |
| Còn sống | Treo thì khởi động lại |

**Secret:** ba bí mật dùng chung với Java lấy từ Secret chung của cụm; `GEMINI_API_KEY` ở Secret riêng vì chỉ rag-service dùng.

```mermaid
flowchart LR
    subgraph NS["namespace sflow-app"]
        CM["ConfigMap"] --> P
        S1["Secret chung<br/>(với service Java)"] --> P
        S2["Secret riêng<br/>GEMINI_API_KEY"] --> P
        P["Pod rag-service<br/>1 bản sao · uid 10001"] --- PVC[("PVC 10 GiB<br/>/data/uploads")]
        SV["Service rag-service:8086"] --> P
    end
    T["Traefik"] --> SV
    P --> ORG["org-service"]
    P --> TK["ticket-service"]
    P --> RD[("Redis")]
    P --> TDB[("Cụm PostgreSQL<br/>từng doanh nghiệp")]
    P --> G["Gemini API"]
```

📂 Xem code: [deploy/k8s/](../../../sflow-rag/deploy/k8s)

### 3. Biến môi trường — dev và cụm

| Biến | Máy dev | Trong cụm |
|---|---|---|
| `APP_ENV` | `dev` | `prod` |
| Địa chỉ backend | `http://localhost:9000` (BE giả lập) | `http://org-service:8082`, `http://ticket-service:8085` |
| `REDIS_URL` | `redis://localhost:6390/0` | Redis chung của cụm |
| Mô hình | có khoá → Gemini, không → bộ giả | luôn Gemini |
| Ba bí mật, khoá Gemini | `.env` ở máy | Secret |

Máy dev chạy PostgreSQL 18 + pgvector và Redis bằng `docker-compose.dev.yml`; lệnh `uv run python -m dev.reset_db` dựng mỗi doanh nghiệp mẫu một CSDL + tài khoản riêng.

📂 Xem code: [docker-compose.dev.yml](../../../sflow-rag/docker-compose.dev.yml) · [.env.example](../../../sflow-rag/.env.example)

### 4. Thử nhanh bản đang chạy

```bash
uv run python -m dev.smoke_image --rag-url http://localhost:18086
```

Đi hết hành trình qua HTTP: kiểm sức khoẻ, Swagger → chặn khi thiếu mã thông báo, khi gói tắt trợ lý → tải tài liệu, chờ đánh chỉ mục → doanh nghiệp khác không thấy → hỏi có trích dẫn → dọn dữ liệu thử.

📂 Xem code: [dev/smoke_image.py](../../../sflow-rag/dev/smoke_image.py)

### 5. Trạng thái trên `sflow.io.vn` (30/11/2026)

- ✅ rag-service chạy trên cụm, gọi Gemini bằng khoá thật, đánh chỉ mục và trả lời có trích dẫn.
- ✅ Đã có mã tương quan ở phản hồi thường và chặn thân > 21 MB.
- ✅ Ảnh dựng lại chiều 30/11/2026 **gồm đủ** các bản sửa mới: mã tương quan ở phản hồi lỗi 500 · bỏ ghi chú khỏi tên tài liệu khi nhúng · xử lý khoá hết hạn mức ngày · phân biệt *đơn của tôi* với *việc chờ tôi*. Kiểm: gây một lỗi 500 → phản hồi có `X-Request-Id`.
- ⚠️ Lúc org-service ngừng ngắn (BE-106), trợ lý trả 500 cho mọi câu hỏi vì phải hỏi org-service hồ sơ quyền — gặp hai lần ngày 30/11/2026, mỗi lần 1–2 phút.

Cụm K3s chạy trên **laptop của thành viên backend** — chỉ phục vụ khi máy bật (rủi ro RR-19).

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Thay vì | Lý do |
|---|---|---|
| uv + `uv.lock` | pip + `requirements.txt` | Khoá cả thư viện con, cài nhanh, `--frozen` bắt lệch |
| `python:3.13-slim` | `alpine` | Thư viện có phần biên dịch sẵn (psycopg, cryptography, pydantic-core) chạy thẳng trên glibc; alpine hay phải biên dịch lại |
| Một bản sao + `Recreate` | Nhiều bản sao + cập nhật cuốn chiếu | Ổ chỉ gắn một pod; bộ chạy nền trong tiến trình |
| Bộ chạy nền trong tiến trình | Tiến trình worker riêng | Đơn giản ở quy mô đồ án; tách sau được vì hàng đợi nằm trong CSDL |
| Tệp tri thức trên PVC | Kho đối tượng S3 / MinIO | Không thêm dịch vụ, 0 đồng. Đánh đổi: không chia sẻ được giữa nhiều pod |

---

## ❓ Hội đồng có thể hỏi

**1. Sao chỉ chạy một bản sao? Có điểm lỗi đơn không?**
> Có, và đã ghi. Lý do: ổ tệp chỉ gắn một pod, bộ chạy nền chạy trong tiến trình. Thiết kế không khoá chết ở một bản: hàng đợi dùng `FOR UPDATE SKIP LOCKED` nên nhiều bản không nhận trùng việc; giới hạn tốc độ và trần ngày trên Redis dùng chung. Muốn nhiều bản sao thì đổi ổ sang loại gắn được nhiều pod (hoặc kho đối tượng) và tách bước "xếp lại việc bỏ dở" khỏi từng bản.

**2. Pod bị khởi động lại giữa lúc đánh chỉ mục thì sao?**
> Kubernetes gửi tín hiệu dừng; uvicorn chờ tối đa 20 giây cho yêu cầu dở; bộ chạy nền dừng. Tệp đang xử lý vẫn ở `PROCESSING` trong CSDL; pod mới khởi động thì đưa nó về hàng đợi (tính một lần thử).

**3. Ảnh có bí mật nào bên trong không?**
> Không. Khoá và mã vào qua biến môi trường từ Secret. Thiếu bí mật thì service dừng ngay lúc khởi động và nói rõ thiếu biến nào.

**4. 512 MiB RAM có đủ không?**
> Số đo: rảnh ~98 MiB; 3 PDF 300 trang ~153 MiB; 6 tệp 19 MB tải cùng lúc ~382 MiB. Tệp đang tải lên nằm ở `/tmp` trên đĩa. 512 MiB chừa khoảng an toàn cho các đỉnh đó.

**5. Cập nhật phiên bản mới thì người dùng có bị gián đoạn không?**
> Có vài giây vì `Recreate` dừng bản cũ trước. Câu hỏi đang gửi trong lúc đó nhận lỗi, giao diện hiện nút *Gửi lại*; tài liệu đang đánh chỉ mục được xếp lại tự động.

---

## 📂 Nguồn trong code

- Ảnh: [Dockerfile](../../../sflow-rag/Dockerfile)
- Manifest: [deploy/k8s/](../../../sflow-rag/deploy/k8s)
- Môi trường dev: [docker-compose.dev.yml](../../../sflow-rag/docker-compose.dev.yml), [dev/reset_db.py](../../../sflow-rag/dev/reset_db.py)
- Thử nhanh: [dev/smoke_image.py](../../../sflow-rag/dev/smoke_image.py)
- Khởi động, dừng: [main.py](../../../sflow-rag/src/sflow_rag/main.py), [context.py](../../../sflow-rag/src/sflow_rag/context.py)
