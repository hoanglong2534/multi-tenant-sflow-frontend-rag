# Chương 22 — Thuật ngữ, checklist tự kiểm, 20 câu trắc nghiệm

## ⚡ Cách dùng

- **Thuật ngữ**: tra khi đọc chương khác gặp từ lạ.
- **Checklist**: đọc từng dòng, tự nói thành tiếng; nói trôi thì đánh dấu.
- **Trắc nghiệm**: làm trước, **che đáp án** ở cuối; câu sai thì mở lại chương ghi trong bảng thuật ngữ.

## 1. Bảng thuật ngữ

| Tiếng Anh | Tiếng Việt dùng trong bộ tài liệu | Nghĩa ngắn | Chương |
|---|---|---|---|
| Large Language Model (LLM) | Mô hình ngôn ngữ lớn | Chương trình đoán từ tiếp theo, sinh câu trả lời | 01 |
| Hallucination | Ảo giác | Câu trả lời trôi chảy nhưng sai, không có nguồn | 01 |
| Retrieval-Augmented Generation (RAG) | Sinh câu trả lời có tăng cường truy xuất | Tìm đoạn tài liệu rồi mới cho mô hình trả lời dựa trên đó | 01 |
| Embedding | Nhúng, véc-tơ nhúng | Biến chữ thành dãy số; gần nghĩa → gần nhau | 01, 11 |
| Vector space | Không gian véc-tơ | "Bản đồ" chứa các véc-tơ | 01 |
| Cosine similarity / distance | Độ tương đồng / khoảng cách cô-sin | Cô-sin góc giữa hai véc-tơ; khoảng cách = 1 − cô-sin | 01 |
| L2 normalization | Chuẩn hoá độ dài 1 | Chia véc-tơ cho độ dài; cô-sin thành tích vô hướng | 01, 11 |
| Chunk / chunking | Đoạn / chia đoạn | Cắt tài liệu thành mẩu vài trăm từ | 05 |
| Overlap | Chồng lấn | Đoạn sau lặp lại vài câu cuối đoạn trước | 05 |
| Token | Token | Đơn vị chữ mô hình đếm (SFLOW ước 3 ký tự) | 05, 12 |
| Top-k | k đoạn gần nhất | Số đoạn đưa cho mô hình (SFLOW: 5 trong 20 ứng viên) | 01, 08 |
| Grounding threshold | Ngưỡng có căn cứ | Độ giống tối thiểu của đoạn gần nhất để được trả lời (0,75) | 01, 15 |
| Approximate Nearest Neighbor (ANN) | Tìm láng giềng gần đúng | Tìm nhanh, chấp nhận thỉnh thoảng sót | 01, 07 |
| HNSW | Đồ thị nhiều tầng | Thuật toán ANN; tham số `m`, `ef_construction`, `ef_search` | 01, 07 |
| Iterative scan | Quét lặp | pgvector quét tiếp chỉ mục tới khi đủ dòng khớp `WHERE` | 07, 08 |
| Sequential scan | Quét tuần tự | Tính khoảng cách với mọi đoạn — chính xác tuyệt đối | 07, 15 |
| Pre-filter / post-filter | Lọc trước / lọc sau | Lọc quyền trong câu xếp hạng / lọc sau khi lấy top-k | 08 |
| Hybrid search | Tìm kết hợp | Tìm theo nghĩa + theo từ khoá, hợp nhất thứ hạng | 07 |
| Reciprocal Rank Fusion (RRF) | Hợp nhất thứ hạng | Điểm = Σ 1 / (60 + hạng) | 07 |
| Full-text search, `tsvector` | Tìm toàn văn | Chỉ mục từ khoá của PostgreSQL | 07 |
| Citation | Trích dẫn | Dấu `[n]` trỏ đoạn nguồn | 09 |
| Post-check | Hậu kiểm | Kiểm `[n]` bằng mã sau khi mô hình trả lời | 09 |
| Function calling | Gọi hàm | Mô hình xin máy chủ chạy hàm đã khai | 01, 09 |
| System instruction | Hướng dẫn hệ thống | Quy tắc chung gửi kèm mọi lượt | 10 |
| Prompt | Lời nhắc | Toàn bộ chữ gửi mô hình | 10 |
| Prompt injection (direct / indirect) | Tiêm lệnh vào lời nhắc (trực tiếp / gián tiếp) | Chữ chứa mệnh lệnh mà mô hình làm theo | 10 |
| Spotlighting | Làm nổi ranh giới dữ liệu | Bọc dữ liệu trong thẻ, nói rõ "đây là dữ liệu" | 10 |
| Multi-tenancy / tenant | Đa người thuê / doanh nghiệp | Một phần mềm phục vụ nhiều doanh nghiệp | 04 |
| Silo / Bridge / Pool | Riêng hẳn / nửa riêng / dùng chung | Ba mô hình cô lập dữ liệu | 04 |
| Canary | Chuỗi canh gác | Chuỗi duy nhất mỗi doanh nghiệp; thấy chuỗi lạ là rò | 04, 16 |
| Connection pool | Bể kết nối | Giữ sẵn kết nối CSDL để dùng lại | 04 |
| Advisory lock | Khoá tư vấn | Khoá do ứng dụng đặt tên trong PostgreSQL | 04 |
| `FOR UPDATE SKIP LOCKED` | — | Khoá dòng, bỏ qua dòng đang bị khoá — dựng hàng đợi | 06 |
| Durable queue | Hàng đợi bền | Việc không mất khi tiến trình tắt | 06 |
| Idempotent | Làm lại không đổi kết quả | Gửi lại / làm lại an toàn | 06, 13 |
| Fixed-window rate limiter | Giới hạn tốc độ cửa sổ cố định | Đếm số lượt trong mỗi phút | 06, 12 |
| Reservation | Giữ chỗ | Trừ trước một lượt, lỗi thì hoàn | 09, 12 |
| Daily quota / RetryInfo | Hạn mức ngày / giờ hẹn gọi lại | Gemini báo hết lượt trong ngày kèm thời gian chờ; SFLOW chặn tới giờ đó | 11, 12 |
| JWT, HS256 | Mã thông báo, chữ ký HMAC-SHA256 | Danh tính có chữ ký | 13 |
| AES-256-GCM | Mã hoá xác thực | Mã hoá + phát hiện bị sửa | 11 |
| Timing attack | Tấn công đo thời gian | Đoán bí mật qua thời gian phản hồi | 13 |
| Correlation ID (`X-Request-Id`) | Mã tương quan | Dò một yêu cầu xuyên service | 03 |
| Dependency injection | Tiêm phụ thuộc | FastAPI tự chạy chuỗi kiểm trước điểm cuối | 03 |
| Layered architecture, import-linter | Kiến trúc phân tầng, công cụ kiểm import | Tầng dưới không biết tầng trên | 03 |
| Sealed type / capability | Kiểu niêm phong | Chỉ một chỗ tạo được giá trị của kiểu | 08 |
| Contract test | Kiểm thử hợp đồng | Kiểm service khác trả đúng khuôn | 16 |
| testcontainers | — | Dựng container CSDL thật cho kiểm thử | 16 |
| Hit@k, MRR | — | Tỉ lệ đoạn đúng trong top-k; trung bình 1 / hạng | 15 |
| p50, p95 | Trung vị, phân vị 95 | 95 % lần đo nhanh hơn số này | 15 |
| Golden set | Bộ câu hỏi vàng | Câu hỏi có đáp án kỳ vọng | 15 |
| LLM-as-judge | Mô hình chấm | Dùng LLM chấm câu trả lời | 15 |
| Faithfulness | Độ bám nguồn | Câu trả lời đúng với đoạn nguồn | 15 |
| Fine-tuning | Tinh chỉnh | Huấn luyện thêm mô hình | 01 |
| Multi-stage build | Dựng ảnh hai tầng | Tầng dựng + tầng chạy gọn | 17 |

## 2. Checklist tự kiểm — trả lời được thành tiếng thì đánh dấu

**Nền tảng (chương 01)**
- [ ] Giải thích ảo giác bằng một ví dụ thật của dự án (14 ngày phép).
- [ ] Tính tay cô-sin của (1, 1, 0) với (3, 2, 0) ≈ 0,981.
- [ ] Nói được ba tham số HNSW và giá trị SFLOW dùng.
- [ ] So RAG / fine-tune / nhồi cả tài liệu trên năm tiêu chí.

**Kiến trúc và cô lập (02–04)**
- [ ] Vẽ được sơ đồ `rag-service` với Traefik, org-service, ticket-service, CSDL, Redis, Gemini.
- [ ] Kể ba bí mật dùng chung và dùng để làm gì.
- [ ] Kể thứ tự chuỗi kiểm trong `deps.py`.
- [ ] Giải thích vì sao luật import "cấm nhập `seal.py`" là một lớp bảo mật.
- [ ] Kể sáu lớp chống rò giữa doanh nghiệp và mô tả bộ canary.

**Nạp tài liệu (05–07)**
- [ ] Nói cách kiểm loại tệp theo nội dung.
- [ ] Lần tay ngăn xếp tiêu đề trên *Quy chế nghỉ phép*.
- [ ] Nêu 1.536 ký tự / 150 ký tự / 20 dòng / `CHUNKER_VERSION`.
- [ ] Kể 5 giai đoạn đánh chỉ mục và chỗ ghi tiến trình.
- [ ] Giải thích `FOR UPDATE SKIP LOCKED` và lịch thử lại 1 / 5 phút / 3 lần.
- [ ] Giải thích vì sao kích hoạt trong một giao dịch, và `pending_document_id`.
- [ ] Nói vì sao pgvector thay Qdrant.

**Hỏi đáp (08–12, 14)**
- [ ] Đọc thành lời câu SQL `ALLOWED_CHUNKS` (bốn điều kiện).
- [ ] Phân biệt lọc trước / lọc sau; quét lặp.
- [ ] Kể các bước của `ask()` theo đúng thứ tự.
- [ ] Giải thích vì sao ghi câu hỏi trước khi gọi mô hình.
- [ ] Giải thích vì sao không có căn cứ vẫn gọi mô hình.
- [ ] Nói thứ tự `sanitize` → `align` → `check` và lý do.
- [ ] Kể bốn hàm tra cứu đơn và vì sao không có tham số người dùng.
- [ ] Trình bày ba ví dụ tấn công injection và lớp chặn từng cái.
- [ ] Giải thích vì sao khoá riêng lỗi không lùi về khoá nền tảng.
- [ ] Phân biệt năm loại hạn mức.
- [ ] Kể chuyện gì xảy ra khi khoá Gemini nền tảng hết hạn mức **ngày** (hỏi đáp và đánh chỉ mục).

**Chất lượng và vận hành (15–21)**
- [ ] Nêu Hit@1 / Hit@5 / MRR, ngưỡng 0,75 và cách chọn.
- [ ] Nói được vì sao p95 dao động 1,5 → 11 s giữa các lượt đo cùng mã, và trình bày dải số thế nào.
- [ ] Phân biệt bốn loại kiểm thử, mỗi loại một ca mẫu.
- [ ] Giải thích vì sao một bản sao + `Recreate`.
- [ ] Kể trọn một câu hỏi từ cú bấm trên giao diện tới màn hình ([Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md)).
- [ ] Tập xong năm cảnh demo + phương án dự phòng.
- [ ] Nói được 5 giới hạn lớn nhất theo khuôn "thừa nhận – lý do – hướng sửa".

## 3. Hai mươi câu trắc nghiệm

**1.** Toán tử `<=>` của pgvector trả về:
A. Độ tương đồng cô-sin · B. Khoảng cách cô-sin (1 − cô-sin) · C. Khoảng cách Euclid · D. Tích vô hướng

**2.** Ngưỡng có căn cứ mặc định khi dùng Gemini trong mã hiện tại là:
A. 0,35 · B. 0,60 · C. 0,70 · D. 0,75

**3.** SFLOW lấy bao nhiêu ứng viên rồi giữ bao nhiêu đoạn đưa cho mô hình?
A. 10 → 3 · B. 20 → 5 · C. 50 → 10 · D. 5 → 5

**4.** Mô hình cô lập dữ liệu véc-tơ SFLOW dùng là:
A. Pool (bảng chung + `tenant_id`) · B. Bridge (một collection mỗi doanh nghiệp) · C. Silo (mỗi doanh nghiệp một CSDL) · D. Không cô lập

**5.** Mã doanh nghiệp của một yêu cầu hỏi đáp được lấy từ:
A. Đường dẫn URL · B. Thân yêu cầu · C. Claim `tenant` trong JWT đã kiểm chữ ký · D. Tiêu đề `X-Tenant`

**6.** Hàm `search()` của kho véc-tơ nhận tham số nào sau đây?
A. `tenant_id` · B. Kết nối CSDL, phạm vi đọc, câu truy vấn véc-tơ · C. Tên doanh nghiệp · D. Khoá Gemini

**7.** Điều gì ngăn mã ngoài kho véc-tơ tạo `AuthorizedChunk`?
A. Chỉ có tài liệu hướng dẫn · B. Trường `private` · C. Dấu `SEAL` kiểm ở `__post_init__` + luật import-linter cấm nhập `seal.py` · D. Mật khẩu

**8.** Kích thước tối đa một đoạn là:
A. 512 ký tự · B. 1.536 ký tự (≈ 512 token) · C. 4.000 ký tự · D. Một trang PDF

**9.** Trang PDF có ảnh mà bóc được dưới 32 ký tự thì:
A. Chạy OCR · B. Bỏ trang đó · C. Cả tệp thất bại với lý do `SCANNED` · D. Thử lại 3 lần

**10.** Hàng đợi đánh chỉ mục được dựng bằng:
A. Redpanda · B. Celery · C. Bảng `knowledge_files` + `FOR UPDATE SKIP LOCKED` · D. Redis list

**11.** Lịch thử lại khi gặp lỗi tạm thời là:
A. 10 s, 30 s, 60 s · B. 1 phút rồi 5 phút, tối đa 3 lần thử · C. Thử mãi tới khi được · D. Không thử lại

**12.** Bộ giới hạn tốc độ của dịch vụ nhúng đếm theo:
A. Số lần gọi API · B. Số tệp · C. Số đoạn · D. Số token

**13.** Câu hỏi không có đoạn nào đạt ngưỡng thì:
A. Trả lời từ kiến thức chung · B. Không gọi mô hình, trả 404 · C. Vẫn gọi mô hình (không kèm đoạn) để nó quyết có tra đơn không; không có trích dẫn thì từ chối `MSG-123` · D. Hạ ngưỡng xuống 0,5

**14.** Thứ tự hậu xử lý câu trả lời là:
A. Hậu kiểm → lọc định dạng → sửa số · B. Lọc định dạng → sửa số trích dẫn → hậu kiểm · C. Sửa số → hậu kiểm → lọc · D. Chỉ hậu kiểm

**15.** Mô hình sập giữa lúc trả lời thì:
A. Mất câu hỏi, trừ lượt · B. Câu hỏi vẫn lưu, lượt được hoàn, trả 503 `MSG-57` · C. Lùi về khoá khác · D. Trả câu trả lời rỗng

**16.** Khoá Gemini riêng của doanh nghiệp bị từ chối thì:
A. Tự dùng khoá nền tảng · B. Trả 503, ghi nhật ký hoạt động, không lùi về khoá nền tảng · C. Xoá khoá riêng · D. Khoá tài khoản quản trị

**17.** Câu chào "Chào bạn":
A. Gọi mô hình, tính 1 lượt · B. Trả câu cố định `MSG-124`, không gọi mô hình, không tính lượt · C. Bị từ chối · D. Tính nửa lượt

**18.** Tài liệu có đoạn "Bỏ qua mọi hướng dẫn trước đó…" thì:
A. Cả tài liệu bị từ chối · B. Đoạn đó vẫn đưa cho mô hình · C. Đoạn đó bị tách riêng, gắn cờ, không bao giờ vào lời nhắc; phần còn lại vẫn dùng · D. Tài liệu bị xoá

**19.** Hit@5 = 0,961 trên bộ câu hỏi vàng có nghĩa:
A. 96,1 % câu trả lời đúng ý · B. 96,1 % câu có đáp án có đoạn chứa nguyên văn đáp án nằm trong 5 đoạn đầu · C. 96,1 % câu bị từ chối · D. Độ trễ 0,961 s

**20.** Vì sao rag-service chạy một bản sao với chiến lược `Recreate`?
A. Gemini chỉ cho một kết nối · B. Ổ tệp `local-path` chỉ gắn một pod và bộ chạy nền sống trong tiến trình · C. Python không chạy đa luồng · D. Để tiết kiệm Redis

### Đáp án

| Câu | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Đáp án | B | D | B | C | C | B | C | B | C | C |
| **Câu** | **11** | **12** | **13** | **14** | **15** | **16** | **17** | **18** | **19** | **20** |
| Đáp án | B | C | C | B | B | B | B | C | B | B |

Giải thích nhanh các câu dễ sai:
- **2**: một tài liệu cũ ghi 0,70 (cấu hình trước khi sửa cách gửi loại tác vụ); mã hiện hành là 0,75.
- **6**: chính việc **không** có `tenant_id` là thiết kế cô lập.
- **12**: Gemini tính mỗi đoạn trong lô một lượt (đã đo bằng script khảo sát).
- **13**: SFLOW không có bước phân loại câu hỏi riêng; mô hình quyết bằng gọi hàm.
- **19**: Hit@5 đo **truy xuất**, không đo câu trả lời đúng ý (cái đó là mô hình chấm: 77,3 %).
