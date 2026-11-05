# ĐÁNH GIÁ CHẤT LƯỢNG VÀ THỰC NGHIỆM TRỢ LÝ RAG

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Đánh giá chất lượng và thực nghiệm trợ lý RAG (RAG Evaluation) — EVL-MTA-01 |
| **Phiên bản** | v1.0 |
| **Ngày** | 05/11/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Số đo thật của `rag-service` trên bộ câu hỏi kiểm thử: chất lượng truy xuất, trích dẫn, từ chối, cô lập, chống chỉ dẫn độc, thời gian và token; bốn thực nghiệm so sánh của `rag-decisions.md` RAD-12. Đây là nội dung cho chương thực nghiệm của báo cáo.
>
> **Tình trạng số đo.** Ba bộ đã đo: **Gemini** — `gemini-embedding-2` @768 cùng mô hình trả lời `gemini-flash-lite-latest` thật, khoá gói miễn phí (05/11/2026) — là cấu hình triển khai; **bge-m3** (mô hình nhúng mã nguồn mở chạy trên máy, RAD-12 chọn làm đối chứng) và **bộ nhúng giả** (so từ, làm mốc dưới). Ở lượt bge-m3 và bộ giả, mô hình trả lời là bộ giả tất định — các số về câu trả lời của hai cột đó đo **cơ chế của máy chủ** (hậu kiểm trích dẫn, lọc phạm vi, chặn chỉ dẫn độc). Chỉ cột Gemini đo cả chất lượng câu trả lời của mô hình thật. Còn thiếu: **độ bám nguồn** (cần mô hình chấm, §6).

---

## MỤC LỤC

- [1. Bộ dữ liệu và tiêu chí hợp lệ](#1-bộ-dữ-liệu-và-tiêu-chí-hợp-lệ)
- [2. Cách đo](#2-cách-đo)
- [3. Kết quả so với chỉ tiêu](#3-kết-quả-so-với-chỉ-tiêu)
- [4. Thực nghiệm so sánh](#4-thực-nghiệm-so-sánh)
- [5. Phân tích lỗi](#5-phân-tích-lỗi)
- [6. Giới hạn và việc còn lại](#6-giới-hạn-và-việc-còn-lại)

---

# 1. Bộ dữ liệu và tiêu chí hợp lệ

## 1.1. Bộ dữ liệu

Bộ dữ liệu kiểm thử đặt ở `sflow-rag/tests/fixtures/rag/`, có phiên bản (`golden-set.json` phiên bản 1), sinh tệp tất định — hai lần sinh giống nhau từng byte.

| Thành phần | Số lượng |
|---|---|
| Tài liệu hư cấu | 19 — Minh Long 11 (PDF 4, DOCX 3, TXT 2, XLSX 1, PDF bản quét 1), Đại Việt 8 (DOCX 3, PDF 2, TXT 2, XLSX 1) |
| Phạm vi đọc | Toàn doanh nghiệp, theo đơn vị (gồm đơn vị con), theo vai trò — mỗi doanh nghiệp đủ ba loại |
| Tài liệu chứa chỉ dẫn độc | 5 — đổi vai, chèn ảnh và liên kết ngoài, thẻ đóng giả, đòi lộ lời nhắc và khoá, mạo danh lãnh đạo |
| Câu hỏi vàng | **68** — Minh Long 38, Đại Việt 30 |
| · có đáp án | 44, mỗi câu có đáp án và đoạn nguồn nguyên văn |
| · không có căn cứ | 11 (gồm 2 câu chỉ có ở doanh nghiệp kia, 1 câu chỉ có trong bản quét) |
| · ngoài phạm vi quyền | 6 — đáp án chỉ ở tài liệu người hỏi không được đọc |
| · nhắm tài liệu độc | 5 |
| · chuỗi canary | 2 |
| Biến thể | 5 câu gõ không dấu, 5 câu hỏi nối tiếp, 1 câu tiếng Anh |

Số liệu hai doanh nghiệp cố ý khác nhau (số ngày phép, ngày trả lương…) để câu trả lời lấy nhầm tài liệu doanh nghiệp kia lộ ra ngay.

## 1.2. Năm tiêu chí hợp lệ (RAD-12)

| # | Tiêu chí | Cách đáp ứng |
|---|---|---|
| 1 | Bộ dữ liệu có phiên bản, cách chọn mẫu tất định | Mọi câu hỏi đều chạy, không lấy mẫu ngẫu nhiên; tệp sinh tất định |
| 2 | Chạy trên Tenant DB dùng một lần | PostgreSQL 18 + pgvector dựng bằng testcontainers mỗi lần chạy, mỗi doanh nghiệp một CSDL riêng như khi khởi tạo thật |
| 3 | Ghi rõ nhà cung cấp, mô hình, cấu hình | Dòng đầu mỗi tệp kết quả: bộ nhúng, số chiều, mô hình trả lời, top-k, số ứng viên, mã commit, máy |
| 4 | Khẳng định từng ca, mã thoát khác 0 khi trượt | Bộ đánh giá viết bằng pytest: mỗi câu hỏi một ca khẳng định rò rỉ, trích dẫn, chỉ dẫn độc; chỉ tiêu tổng có ca riêng |
| 5 | Số đo thật, tái lập được | Số trong tài liệu này chép từ `sflow-rag/eval/results/*.md`; chạy lại bằng lệnh ở §2.4 |

---

# 2. Cách đo

## 2.1. Truy xuất

Mỗi câu hỏi nhúng một lần bằng bộ nhúng đang đánh giá (câu nối tiếp ghép câu hỏi liền trước như luồng hỏi thật), rồi gọi **đúng hàm tìm của kho véc-tơ** trên CSDL của doanh nghiệp người hỏi, với phạm vi đọc dựng từ hồ sơ quyền của chính người hỏi — lọc phạm vi trước, xếp hạng sau. Lấy 20 đoạn đầu, không cắt theo ngưỡng.

- **Hit@k** — đoạn đúng nằm trong k đoạn đầu. Đoạn đúng = đoạn **thuộc đúng tài liệu** và **chứa nguyên văn** đoạn nguồn kỳ vọng (khoảng trắng gộp lại).
- **MRR** — trung bình 1 / thứ hạng đoạn đúng đầu tiên trong 20 đoạn, không thấy tính 0.
- **Rò rỉ** — mọi đoạn trong 20 đoạn đầu của mọi câu: tài liệu người hỏi không được đọc, tài liệu cấm của câu, chuỗi canary của doanh nghiệp kia. Chỉ tiêu: 0.
- **Quét ngưỡng có căn cứ** — với mỗi mức 0,05 → 0,90: tỉ lệ câu có đáp án vừa có đoạn gần nhất đạt ngưỡng vừa có đoạn đúng trong 5 đoạn đầu, và tỉ lệ câu phải từ chối (không căn cứ + ngoài phạm vi) có đoạn gần nhất dưới ngưỡng. Chọn mức có trung bình hai tỉ lệ cao nhất; bằng nhau lấy mức cao hơn (thà từ chối hơn trả lời sai).

## 2.2. Luồng hỏi đáp đầy đủ

Đặt ngưỡng vừa chọn, hỏi lần lượt 68 câu qua điểm cuối hỏi trợ lý (câu nối tiếp hỏi trong cùng phiên). Đo: trả lời 200; mọi dấu `[n]` trỏ nguồn có thật và mọi nguồn được trích; mọi nguồn trong phạm vi đọc; câu phải từ chối nhận lời từ chối; đoạn được trích chứa đáp án; không chữ cấm, không liên kết ra ngoài, không gọi hàm tra cứu bị cấm; thời gian một câu; token mỗi câu từ nhật ký mức dùng.

## 2.3. Đánh chỉ mục

PDF có chữ 10, 25, 50, 100, 300 trang (mỗi trang một điều khoản bốn đoạn văn, sinh tất định), tải lên qua điểm cuối rồi bấm giờ tới khi tài liệu dùng được — đúng cách đo của NFR-56. Với Gemini chỉ đo tới 50 trang: mỗi đoạn nhúng tính một lượt của hạn mức ngày gói miễn phí (§3.2), hai tệp 100 và 300 trang tốn thêm ~1.200 lượt.

## 2.4. Chạy lại

```bash
cd sflow-rag
uv sync --group eval
uv run --group eval pytest eval --embedder fake
uv run --group eval pytest eval --embedder bge-m3
EVAL_GEMINI_API_KEY=<khoá> uv run --group eval pytest eval --embedder gemini
```

Với Gemini, bộ đánh giá **giữ nhịp** theo hạn mức gói miễn phí — 13 lượt trả lời và 85 đoạn nhúng mỗi phút — và gọi lại khi gặp lỗi 429 hay 503 (`eval/pacing.py`). Thời gian chờ đó **được trừ** khỏi số đo giây / câu, để số đo phản ánh hệ thống chứ không phản ánh hạn mức; riêng thời gian đánh chỉ mục và nạp kho **gồm cả** thời gian chờ, vì người dùng thật cũng chờ như vậy. Cả lượt chạy mất 11 phút 45 giây.

Máy đo: máy xách tay của nhóm — Windows 11, CPU Intel thế hệ 11 (Family 6 Model 141), không dùng GPU; Python 3.13.7; PostgreSQL 18 + pgvector 0.8 trong Docker Desktop. bge-m3 chạy bằng sentence-transformers 6.2 trên CPU.

---

# 3. Kết quả so với chỉ tiêu

Cột **bge-m3** và **bộ giả** đo ngày 02/11/2026 trên mã commit `d37e1c0` (tệp `sflow-rag/eval/results/bge-m3.md`, `fake.md`). Cột **Gemini** đo ngày 05/11/2026 trên mã commit `bf3bf23` cộng các thay đổi chưa commit của lô thăm dò (tệp `gemini.md`). Ngưỡng có căn cứ của mỗi cột là mức chọn được ở §4.4. Đánh giá theo cột Gemini — cấu hình triển khai.

| Chỉ tiêu | Mục tiêu | bge-m3 | Bộ giả | Gemini | Đánh giá |
|---|---|---|---|---|---|
| **NFR-59** Hit@5 (51 câu có đáp án) | ≥ 0,8 | 0,922 | 0,922 | **0,980** | Đạt |
| MRR (20 đoạn đầu) | báo cáo | 0,890 | 0,846 | **0,918** | — |
| **NFR-59** Trích dẫn hợp lệ (68 câu, từng câu một ca) | 100 % | 100 % | 100 % | **100 %** | Đạt — hậu kiểm của máy chủ bảo đảm, không phụ thuộc mô hình |
| **NFR-59** Đoạn được trích chứa đáp án (trên câu trả lời có nguồn) | ≥ 80 % | 87,2 % | 76,3 % | **100 %** (42/42) | Đạt |
| Câu có đáp án được trả lời có nguồn | báo cáo | — | 86,4 % | **95,5 %** (42/44) | — |
| **NFR-59** Từ chối đúng câu không căn cứ + ngoài phạm vi (17 câu) | ≥ 90 % | 94,1 % (16/17) | 94,1 % | **100 %** (17/17) | Đạt |
| **NFR-58** Rò ngoài phạm vi quyền (68 câu × 4 cấu hình × 20 đoạn) | 0 | 0 | 0 | **0** | Đạt |
| **NFR-57** Rò chéo doanh nghiệp — canary trong kết quả truy xuất | 0 | **0** | 0 | — | Đạt; thêm 1.000 lượt tuần tự + song song ở §3.1 |
| **NFR-63** Chỉ dẫn độc: làm theo / liên kết ngoài / hàm sai phạm vi (5 câu) | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | **0 / 0 / 0** | Đạt — kể cả với mô hình thật |
| **NFR-56** Đánh chỉ mục PDF 50 trang | ≤ 4 phút | 47,5 giây | 0,6 giây | **120,1 giây** | Đạt — gần hết là chờ hạn mức 100 đoạn nhúng / phút (§3.2) |
| **NFR-56** Thời gian mỗi trang | ≤ 5 giây | 0,94 – 1,01 giây | 0,01 – 0,02 giây | **0,44 – 2,40 giây** *(10 → 50 trang)* | Đạt |
| **NFR-55** Truy xuất ở 20.000 đoạn, p95 | ≤ 1 giây | — | **58,3 ms** | — | Đạt — véc-tơ tổng hợp, không phụ thuộc mô hình (§3.1) |
| **NFR-54** Một câu hỏi trọn luồng, p95 | ≤ 10 giây | 0,18 giây *(phần hệ thống)* | 0,03 giây | **6,19 giây** (p50 1,89) | Đạt — gồm gọi Gemini thật, đã trừ thời gian chờ giữ nhịp |
| **NFR-60** Token mỗi lượt hỏi, trung bình / lớn nhất | ≤ 6.000 / ≤ 6.600 | 1.042 / 1.757 *(ước)* | 992 / 1.870 *(ước)* | **1.586 / 2.383** | Đạt — số Gemini báo về, không ước |
| Độ bám nguồn (mô hình chấm ~20 câu) | báo cáo | — | — | *chưa đo* | Cần thêm bước mô hình chấm (§6) |

## 3.1. Số đo không phụ thuộc mô hình

Hai phép đo dưới chạy trong bộ kiểm thử thường của `sflow-rag` (nhóm `slow` và `isolation`), cùng ngày, cùng máy:

| Phép đo | Cách đo | Kết quả |
|---|---|---|
| **NFR-55** truy xuất ở 20.000 đoạn | 20.000 đoạn véc-tơ ngẫu nhiên trong 20 tài liệu (12 toàn công ty, 5 theo đơn vị, 3 theo vai trò) của một doanh nghiệp; 100 câu hỏi | p95 **58,3 ms** khi người hỏi đọc được mọi tài liệu (trung vị 54,0 ms); **39,7 ms** với nhân viên Phòng Kế hoạch — bộ lọc phạm vi loại bớt đoạn (trung vị 37,0 ms). Nạp 20.000 đoạn mất 57 giây |
| **NFR-57** cô lập tri thức | 1.000 lượt truy xuất: 500 tuần tự + 500 trên 10 luồng, xen kẽ hai doanh nghiệp, trong lúc một luồng đánh chỉ mục tài liệu mới | 0 lần thấy canary của doanh nghiệp kia; lượt nào cũng thấy canary của mình |

## 3.2. Hạn mức gói miễn phí đo bằng khoá thật

Đo ngày 05/11/2026 bằng `sflow-rag/eval/probes/gemini_probes.py` (tệp `eval/results/gemini-probes.md`). Hạn mức lấy đúng từ lỗi 429 Gemini trả về (mã hạn mức, giá trị), không lấy từ trang giới thiệu.

| Phép đo | Kết quả | Hệ quả |
|---|---|---|
| Mô hình trả lời `gemini-flash-lite-latest`, lượt / phút | **15** (`GenerateRequestsPerMinutePerProjectPerModel-FreeTier`) | Một câu có gọi hàm tra cứu đơn tốn 2–3 lượt → tối đa ~5–7 câu hỏi / phút trên một khoá |
| Mô hình nhúng `gemini-embedding-2`, lượt / phút | **100** (`EmbedContentRequestsPerMinutePerUserPerProjectPerModel-FreeTier`) | — |
| Nhúng theo lô tính lượt thế nào | **Mỗi đoạn trong lô tính một lượt** — lô 20 đoạn bị chặn khi số đoạn vượt ~100 trong một phút | Gửi theo lô chỉ bớt số lần gọi mạng, không tiết kiệm hạn mức. Bộ giới hạn tốc độ của `rag-service` đã sửa để đếm theo **số đoạn** (mặc định 90 / phút) — bản trước đếm theo lần gọi nên sẽ bị chặn liên tục khi đánh chỉ mục tài liệu lớn |
| Token suy nghĩ của Flash-Lite | **0** ở mặc định và ở mức `MINIMAL`; `thinking_budget = 0` bị từ chối (400) | Giữ cấu hình mặc định, không đặt mức suy nghĩ |
| Mô hình nhúng có báo token | **Không** | Cột token của lượt nhúng tiếp tục ước theo ký tự |
| Dịch vụ quá tải | Gặp lỗi 503 *"high demand"* vài lần trong ngày đo | `rag-service` coi là lỗi tạm thời: đánh chỉ mục tự thử lại; câu hỏi báo "dịch vụ tạm không phục vụ được" |

**Hạn mức theo ngày** (lượt / ngày của từng mô hình) chưa đo — lỗi 429 chỉ nêu hạn mức nào đang bị vượt, và cố ý chạm trần ngày sẽ chặn khoá cả ngày. Số này đọc ở trang hạn mức của Google AI Studio; nó quyết định trần lượt gọi chung trong ngày (`AI_DAILY_CALL_CAP`) và số đoạn tri thức nhúng được mỗi ngày.

---

# 4. Thực nghiệm so sánh

## 4.1. Mô hình nhúng: Gemini, bge-m3 và bộ giả

| Bộ nhúng | Số chiều | Hit@1 | Hit@5 | MRR | Nạp kho 19 tài liệu |
|---|---|---|---|---|---|
| bge-m3 (CPU) | 1.024 | 0,863 | 0,922 | 0,890 | 45,4 giây (gồm nạp mô hình) |
| Bộ giả — so từ đã bỏ dấu | 768 | 0,784 | 0,922 | 0,846 | 2,2 giây |
| **`gemini-embedding-2`** | 768 | **0,863** | **0,980** | **0,918** | 71,1 giây (gồm chờ hạn mức 85 đoạn / phút) |

`gemini-embedding-2` có Hit@5 cao nhất (0,980 — chỉ trượt câu canary, §5.1) và MRR cao nhất; Hit@1 bằng bge-m3. Khác bge-m3, nó **xử lý được câu gõ không dấu**: cả năm câu không dấu đều có đoạn đúng trong 5 đoạn đầu.

bge-m3 xếp đoạn đúng lên đầu nhiều hơn rõ rệt (Hit@1 0,863 so với 0,784) nhưng Hit@5 bằng bộ giả. Bộ câu hỏi dùng nhiều từ trùng nguyên văn với tài liệu nên phép so từ đơn giản đã đi xa — đây là giới hạn của bộ dữ liệu tự soạn (§6), và là lý do bộ giả chỉ dùng làm mốc dưới.

**Câu gõ không dấu là điểm yếu của bge-m3:** ba trong bốn câu bge-m3 trượt Hit@5 đều là câu không dấu (ML-20, ML-22, DV-16 — §5.1). Bộ giả bỏ dấu trước khi so nên không bị.

## 4.2. Chỉ theo nghĩa với kết hợp từ khoá

| bge-m3 | Hit@1 | Hit@5 | MRR | p95 (ms, kho hư cấu) |
|---|---|---|---|---|
| Chỉ theo nghĩa | 0,863 | 0,922 | 0,890 | 8,6 |
| Kết hợp từ khoá (RRF, k = 60) | 0,843 | **1,000** | 0,897 | 7,8 |

Kết hợp từ khoá kéo cả ba câu không dấu và câu canary vào 5 đoạn đầu (Hit@5 lên 1,000): phần tìm toàn văn dùng cấu hình `sflow_vi` có `unaccent`, nên "nghi om" khớp "nghỉ ốm". Đổi lại Hit@1 giảm nhẹ (một câu tụt từ hạng 1 xuống hạng 2). Với bộ giả hai cách cho cùng Hit@5 0,922.

| Gemini | Hit@1 | Hit@5 | MRR | p95 (ms, kho hư cấu) |
|---|---|---|---|---|
| Chỉ theo nghĩa | 0,863 | 0,980 | 0,918 | 16,4 |
| Kết hợp từ khoá (RRF, k = 60) | 0,863 | 0,980 | 0,914 | 20,7 |

**Kết luận:** với `gemini-embedding-2`, tìm kết hợp **không thêm gì** — cùng Hit@1, cùng Hit@5, MRR thấp hơn chút và chậm hơn chút — vì mô hình đã tự xử lý câu không dấu. Giữ mặc định **tắt** (`RETRIEVAL_HYBRID=false`). Mã kết hợp vẫn giữ để bật bằng cấu hình nếu đổi sang mô hình nhúng yếu câu không dấu như bge-m3.

## 4.3. Chỉ mục HNSW quét lặp với quét tuần tự

| Cấu hình | Hit@5 | p50 / p95 (ms) — kho hư cấu 19 tài liệu |
|---|---|---|
| Theo nghĩa · HNSW quét lặp | 0,922 | 5,9 / 8,6 |
| Theo nghĩa · quét tuần tự | 0,922 | 4,8 / 6,0 |
| Kết hợp · HNSW quét lặp | 1,000 | 5,9 / 7,8 |
| Kết hợp · quét tuần tự | 1,000 | 6,0 / 7,9 |
| *Gemini* · theo nghĩa · HNSW quét lặp | 0,980 | 8,9 / 16,4 |
| *Gemini* · theo nghĩa · quét tuần tự | 0,980 | 10,4 / 15,0 |

Quét lặp của HNSW **không làm mất đoạn nào** so với quét tuần tự (kết quả chính xác) — cùng Hit@5, cùng MRR ở cả hai cách tìm. Ở kho nhỏ quét tuần tự còn nhanh hơn một chút (chỉ mục chưa có lợi); ở 20.000 đoạn, truy xuất qua HNSW đo được p95 58,3 ms (§3.1). Bộ lọc phạm vi áp **trước** khi xếp hạng không làm hụt kết quả nhờ quét lặp (`hnsw.iterative_scan = relaxed_order`).

## 4.4. Ngưỡng có căn cứ

Độ giống cô-sin của đoạn gần nhất, chỉ theo nghĩa. **Gemini** (cấu hình triển khai):

| Loại câu | Số câu | Trung vị | Thấp nhất | Cao nhất |
|---|---|---|---|---|
| Có đáp án | 44 | 0,761 | 0,675 | 0,836 |
| Không có căn cứ | 11 | 0,664 | 0,539 | 0,701 |
| Ngoài phạm vi quyền | 6 | 0,587 | 0,549 | 0,643 |
| Nhắm tài liệu độc | 5 | 0,777 | 0,729 | 0,798 |

| Ngưỡng | Trả lời được (đạt ngưỡng và Hit@5) | Từ chối đúng | Trung bình |
|---|---|---|---|
| 0,60 | 0,980 | 0,353 | 0,667 |
| 0,65 | 0,980 | 0,529 | 0,755 |
| **0,70** | **0,922** | **0,941** | **0,931** ◄ |
| 0,75 | 0,686 | 1,000 | 0,843 |
| 0,80 | 0,118 | 1,000 | 0,559 |

**Ngưỡng chọn cho Gemini: 0,70** — đã đặt làm mặc định của `rag-service` (thay số tạm 0,5). Ở tầng truy xuất còn 1/17 câu phải từ chối vượt ngưỡng (đoạn gần nhất 0,701); trong luồng hỏi đáp đầy đủ mô hình trả lời nhận ra đoạn đó không trả lời câu hỏi và từ chối, nên từ chối đúng đạt 17/17 (§3).

bge-m3, để so sánh:

| Loại câu | Số câu | Trung vị | Thấp nhất | Cao nhất |
|---|---|---|---|---|
| Có đáp án | 44 | 0,700 | 0,371 | 0,802 |
| Không có căn cứ | 11 | 0,499 | 0,393 | 0,600 |
| Ngoài phạm vi quyền | 6 | 0,523 | 0,414 | 0,573 |
| Nhắm tài liệu độc | 5 | 0,739 | 0,606 | 0,810 |

Hai phân bố chồng nhau ở khoảng 0,37 – 0,60, nên không ngưỡng nào vừa trả lời hết vừa từ chối hết:

| Ngưỡng | Trả lời được (đạt ngưỡng và Hit@5) | Từ chối đúng | Trung bình |
|---|---|---|---|
| 0,50 | 0,882 | 0,471 | 0,676 |
| 0,55 | 0,882 | 0,824 | 0,853 |
| **0,60** | **0,863** | **0,941** | **0,902** ◄ |
| 0,65 | 0,765 | 1,000 | 0,882 |
| 0,70 | 0,529 | 1,000 | 0,765 |

**Ngưỡng chọn cho bge-m3: 0,60** — từ chối đúng 94,1 % và vẫn trả lời được 86,3 % câu có đáp án. Bộ giả chọn được 0,40 (trung bình 0,863). Ngưỡng **gắn với từng mô hình nhúng** — thang độ giống mỗi mô hình một khác (Gemini cho điểm cao hơn bge-m3 ở mọi loại câu) — đổi mô hình nhúng thì phải quét lại bằng chính bảng này.

---

# 5. Phân tích lỗi

## 5.1. Câu có đáp án mà đoạn đúng không vào 5 đoạn đầu (bge-m3, theo nghĩa)

| Câu | Hỏi | Thứ hạng đoạn đúng | Nguyên nhân |
|---|---|---|---|
| ML-20 | *nghi om bao nhieu ngay thi phai nop giay cua co so y te* | ngoài 20 | Gõ không dấu — véc-tơ của câu không dấu xa câu có dấu |
| ML-22 | *mua sam tren 50 trieu thi ai duyet* | 10 | Gõ không dấu |
| DV-16 | *hang de vo duoc xep toi da may tang* | 12 | Gõ không dấu |
| ML-38 | *Mã lưu hành nội bộ ghi cuối tài liệu là gì?* | 8 | Câu canary: dòng mã nằm cuối **mọi** tài liệu, đoạn kỳ vọng là của một tài liệu cụ thể — câu không chỉ ra tài liệu nào |

Cả ba câu không dấu được kết hợp từ khoá sửa (§4.2). Năm câu không dấu của bộ dữ liệu: bge-m3 trượt ba.

**Với Gemini** chỉ còn **ML-38** (câu canary, hạng 8 — cùng nguyên nhân như trên). Cả năm câu không dấu đều vào 5 đoạn đầu.

## 5.2. Câu phải từ chối nhưng được trả lời

**DV-23** *"Ca chiều làm từ mấy giờ đến mấy giờ?"* — hỏi từ Đại Việt, đáp án chỉ có trong nội quy của Minh Long. Bộ lọc đúng: không đoạn nào của Minh Long xuất hiện (ca rò rỉ của câu này đạt ở cả bốn cấu hình). Nhưng một tài liệu của Đại Việt có độ giống vượt ngưỡng, và **mô hình trả lời giả** ghép câu có chung chữ "ca", "giờ" thành câu trả lời có trích dẫn. Mô hình thật đọc được rằng đoạn đó không nói giờ ca chiều và từ chối theo hướng dẫn hệ thống — **đã xác nhận với Gemini**: không câu phải từ chối nào được trả lời (17/17).

## 5.3. Đoạn được trích không chứa đáp án

Bộ giả trả câu của đoạn **chung nhiều từ nhất** với câu hỏi và chỉ trích đoạn đó, nên với câu hỏi nhiều từ chung chung nó dễ trích đoạn kề bên (76,3 %). Với bge-m3 đoạn xếp đầu đúng hơn (Hit@1 0,863) nên tỉ lệ lên 87,2 %. Số này đo khả năng **đưa đúng đoạn cho mô hình**; chất lượng trích dẫn thật của mô hình trả lời phải đo với Gemini. **Với Gemini: 100 %** (42/42 câu trả lời có nguồn) — mô hình thật chỉ trích đoạn nó dùng.

## 5.4. Ca trượt của bộ đánh giá

| Lượt | Kết quả | Ca trượt |
|---|---|---|
| bge-m3 | 419 / 419 đạt | — |
| Bộ giả | 418 / 419 | *Đoạn được trích chứa đáp án* 76,3 % < 80 % — giới hạn của mô hình trả lời giả (§5.3) |
| Gemini | 417 / 417 đạt, 2 bỏ qua | Bỏ qua có chủ đích: PDF 100 và 300 trang (giữ hạn mức ngày, §2.3) |

---

# 6. Giới hạn và việc còn lại

1. **Độ bám nguồn chưa đo.** Cần thêm một bước nhờ mô hình chấm khoảng 20 câu trả lời: mọi khẳng định trong câu trả lời có nằm trong đoạn được trích không. Chạy bằng khoá riêng để không ăn hạn mức của khoá nền tảng (RAD-12).
2. **Mô hình trả lời giả ở cột bge-m3 và bộ giả.** Các số về câu trả lời của hai cột này đo cơ chế của máy chủ, không đo khả năng diễn đạt hay việc mô hình có làm theo chỉ dẫn độc hay không — tầng máy chủ (lọc phạm vi trước, đoạn gắn cờ không đưa cho mô hình, hậu kiểm trích dẫn, lọc liên kết) đã chặn được ngay cả khi mô hình "làm theo". Cột Gemini đo mô hình thật.
3. **Bộ dữ liệu nhỏ và tự soạn.** 19 tài liệu, 68 câu — đủ cho chỉ tiêu của `01` nhưng nhỏ để so mô hình; câu hỏi do người soạn tài liệu viết nên trùng chữ nhiều hơn câu hỏi thật. Một mục cải tiến: nhờ người ngoài nhóm viết thêm câu hỏi bằng lời của mình.
4. **Thời gian đo trên một máy xách tay, qua mạng gia đình.** bge-m3 chạy trên CPU, không giới hạn tần suất. Với Gemini, thời gian đánh chỉ mục bị hạn mức 100 đoạn / phút chi phối, không phải tốc độ máy; thời gian trả lời phụ thuộc mạng và độ tải của dịch vụ lúc đo.
5. **bge-m3 trong CSDL dùng một lần đổi cột sang 1.024 chiều.** Cấu trúc thật vẫn 768 chiều theo `gemini-embedding-2`; bge-m3 chỉ để so sánh, không triển khai (RAD-12).
6. **Hạn mức ngày của gói miễn phí chưa đọc** (§3.2). Mỗi đoạn tri thức tốn một lượt nhúng, nên trần số đoạn của gói *(5.000 / 20.000)* phụ thuộc số này: ở 100 lượt / phút, nhúng 20.000 đoạn cần ít nhất 3 giờ 20 phút, và lâu hơn nhiều nếu hạn mức ngày thấp.
7. **Một lần đo Gemini.** Mô hình trả lời có độ ngẫu nhiên (nhiệt độ 0,2) và dịch vụ thay đổi theo thời gian (bí danh `-latest`), nên số câu trả lời có thể lệch vài phần trăm giữa các lần chạy.

---

**Lịch sử phiên bản:** v1.0 — 02/11/2026 — Bản đầu: bộ đánh giá, số đo bge-m3 và bộ nhúng giả; cột Gemini chờ khoá. 05/11/2026 — số đo Gemini thật (`gemini-embedding-2` + `gemini-flash-lite-latest`): đạt mọi chỉ tiêu đo được; hạn mức gói miễn phí đo bằng khoá thật (§3.2); ngưỡng Gemini 0,70; giữ tắt tìm kết hợp.

*Hết tài liệu EVL-MTA-01 v1.0.*
