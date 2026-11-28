# Manifest Kubernetes đang dùng của `rag-service`

Manifest để chạy `rag-service` (Python, mã ở `sflow-rag/`) trong cụm K3s của SFLOW. Áp dụng từ thư mục này bằng Kustomize (`kubectl apply -k deploy/k8s`).

| Tệp | Nội dung |
|---|---|
| `kustomization.yaml` | Gom bốn tệp dưới, đặt namespace `sflow-app` và nhãn chung |
| `configmap.yaml` | Biến không bí mật: địa chỉ ba service Java, Redis, thư mục tệp, mô hình, truy xuất, bể kết nối |
| `deployment.yaml` | Một bản sao, kiểu thay `Recreate`, chạy uid 10001 với hệ tệp gốc chỉ đọc, ba bộ thăm dò `/health`, giới hạn 512 MiB |
| `pvc.yaml` | 10 GiB lớp `local-path` cho tệp tri thức gốc `/data/uploads` |
| `service.yaml` | `rag-service:8086` trong cụm |

**Không có ở đây:**

- **Secret** — tạo bằng lệnh ở bước 2, không bao giờ ghi vào Git. Ba bí mật dùng chung lấy từ Secret `sflow-backend-secrets` của các service Java; khoá Gemini ở Secret riêng `rag-service-secrets`.
- **Luật Traefik** cho `/api/t/ai`, `/api/t/knowledge` — chép từ `07` §1.14 vào `ingressroute.yaml` chung của cụm cùng các service khác: chuyển **nguyên đường dẫn** tới `rag-service:8086`, không viết lại sang `/api/assistant`. Đường `/internal/**` không có luật nào.
- **Địa chỉ điểm cuối nền tảng** — hệ thống hiện đặt các điểm cuối `/internal/tenants/…` ở `org-service:8082`; `configmap.yaml` đã trỏ `SFLOW_URL_PLATFORM` tới địa chỉ này.
- Thông số CSDL của từng doanh nghiệp — `rag-service` hỏi `org-service` lúc chạy (`docs/rag-service-contract.md`).

## Triển khai

**1. Dựng ảnh và nạp vào K3s.** Chưa có kho ảnh nên dựng ở máy rồi nạp thẳng vào containerd của K3s:

```bash
cd sflow-rag
docker build -t sflow/rag-service:0.1.0 .
docker save sflow/rag-service:0.1.0 | sudo k3s ctr images import -
```

Có kho ảnh rồi thì đổi dòng `image:` trong `deployment.yaml`.

**2. Tạo Secret.** Ba bí mật dùng chung đọc từ Secret `sflow-backend-secrets` mà các service Java đã dùng — cùng khoá ký mã thông báo, cùng khoá mã hoá AES, cùng mã gọi nội bộ (`docs/rag-service-contract.md` mục 2). Secret đó đã có `SFLOW_JWT_SECRET_BASE64`; thiếu hai khoá còn lại thì thêm vào (service Java cũng cần chúng):

```bash
AES_KEY=$(openssl rand -base64 32)
INTERNAL_TOKEN=$(openssl rand -hex 32)
kubectl -n sflow-app patch secret sflow-backend-secrets --type merge \
  -p "{\"stringData\":{\"SFLOW_APP_AES_KEY_BASE64\":\"$AES_KEY\",\"SFLOW_INTERNAL_TOKEN\":\"$INTERNAL_TOKEN\"}}"
```

Khoá Gemini chỉ rag-service dùng, để ở Secret riêng:

```bash
kubectl -n sflow-app create secret generic rag-service-secrets \
  --from-literal=GEMINI_API_KEY='<khoá Gemini của nền tảng>'
```

**3. Áp manifest:**

```bash
kubectl apply -k sflow-rag/deploy/k8s
kubectl -n sflow-app rollout status deploy/rag-service
```

Thiếu biến, khoá sai độ dài, hay thiếu `GEMINI_API_KEY` thì pod dừng ngay lúc khởi động và nhật ký (`kubectl -n sflow-app logs deploy/rag-service`) nói rõ biến nào.

**Phát hành cùng các service Java.** Các script trong `infra/apps/` của repo backend (`build-images.sh`, `release.sh`, `build-and-deploy-all.sh`) cũng dựng ảnh này: chúng đọc thư mục `sflow-rag/` theo biến `RAG_ROOT` (mặc định là bản sao repo tài liệu đặt cạnh repo backend, `../SaaS-Multi-tenant-SFLOW/sflow-rag`), đặt tên ảnh `<kho ảnh>/sflow-rag-service:<thẻ>`, và tạo Secret `rag-service-secrets` từ tệp `.env.rag` (một dòng `GEMINI_API_KEY=…`, tệp do `create-dev-secrets-env.sh` tạo, không vào Git). Ba bí mật dùng chung vẫn lấy từ `sflow-backend-secrets` như bước 2. Đi theo đường này thì bỏ qua bước 1 và lệnh tạo `rag-service-secrets` ở bước 2.

## Vì sao một bản sao

- Lớp `local-path` của K3s chỉ cho một pod gắn ổ tệp tri thức.
- Lúc khởi động, bộ chạy nền xếp lại **mọi** tệp đang xử lý dở — đúng khi chỉ có một bản. Hai bản cùng chạy sẽ xếp lại việc của nhau.

Muốn nhiều bản phải đổi ổ sang loại nhiều pod gắn được và chỉ dựa vào mốc "treo quá 15 phút" để xếp lại việc.

## Giới hạn tài nguyên — số đo

Đo bằng `docker stats` trên ảnh này, mô hình nhúng giả (không gọi mạng), 03/11/2026:

| Tình huống | RAM |
|---|---|
| Rảnh, đã mở bể kết nối hai doanh nghiệp | ~98 MiB |
| Đánh chỉ mục 3 PDF 300 trang cùng lúc | đỉnh ~153 MiB |
| Đánh chỉ mục 3 bảng tính 10.000 dòng cùng lúc | đỉnh ~185 MiB |
| 6 tệp 19 MB tải lên cùng lúc | đỉnh ~382 MiB, sau đó giữ ~362 MiB |

Vì vậy yêu cầu 256 MiB, giới hạn 512 MiB. Gọi Gemini thật thêm phần nhận phản hồi mạng, không đáng kể so với tệp tải lên. `/tmp` giữ phần tệp đang tải lên nên đặt trên đĩa, giới hạn 512 MiB (khoảng 25 tệp 20 MB cùng lúc).

## Thử trước khi chép

Trong `sflow-rag/`, với CSDL dev, Redis dev và BE giả lập đang chạy (README của `sflow-rag/`):

```bash
kubectl kustomize deploy/k8s                       # xem bốn đối tượng sẽ áp
kubectl kustomize deploy/k8s | docker run -i --rm ghcr.io/yannh/kubeconform:v0.6.7 -strict -summary -kubernetes-version 1.32.0 -
```

Chạy thử trong một K3s dùng một lần trên Docker:

```bash
docker run -d --name k3s-test --privileged --network sflow-rag-dev_default -p 28086:8086 \
  rancher/k3s:v1.32.9-k3s1 server --disable traefik --disable metrics-server
docker save sflow/rag-service:0.1.0 | docker exec -i k3s-test ctr images import -
kubectl kustomize deploy/k8s | docker exec -i k3s-test kubectl apply -f -   # cần namespace sflow-app có sẵn
```

Rồi tạo Secret bằng giá trị dev trong `.env.example`, sửa ConfigMap trỏ về BE giả lập và Redis dev **bằng địa chỉ IP** (pod trong K3s không phân giải được tên container của Docker Compose), đặt `APP_ENV=dev` khi chưa có khoá Gemini, mở cổng bằng `kubectl port-forward --address 0.0.0.0 svc/rag-service 8086:8086` trong container, và chạy:

```bash
uv run python -m dev.smoke_image --rag-url http://localhost:28086
```

Xong thì `docker rm -f k3s-test`.
