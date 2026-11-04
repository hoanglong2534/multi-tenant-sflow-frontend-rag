# ĐÁNH GIÁ CHẤT LƯỢNG VÀ THỰC NGHIỆM TRỢ LÝ RAG

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Đánh giá chất lượng và thực nghiệm trợ lý RAG (RAG Evaluation) — EVL-MTA-01 |
| **Phiên bản** | v1.0 |
| **Ngày** | 02/11/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Số đo thật của `rag-service` trên bộ câu hỏi kiểm thử: chất lượng truy xuất, trích dẫn, từ chối, cô lập, chống chỉ dẫn độc, thời gian và token; bốn thực nghiệm so sánh của `rag-decisions.md` RAD-12. Đây là nội dung cho chương thực nghiệm của báo cáo.
>
> **Tình trạng số đo.** Chưa có khoá Gemini miễn phí nên **chưa có số của `gemini-embedding-2` và mô hình trả lời Flash-Lite**. Hai bộ đã đo: **bge-m3** (mô hình nhúng mã nguồn mở chạy trên máy, RAD-12 chọn làm đối chứng) và **bộ nhúng giả** (so từ, làm mốc dưới). Mô hình trả lời ở cả hai lượt đo là bộ giả tất định — các số về câu trả lời vì thế đo **cơ chế của máy chủ** (hậu kiểm trích dẫn, lọc phạm vi, chặn chỉ dẫn độc), không đo chất lượng diễn đạt. Có khoá thì chạy lại đúng một lệnh (§2.4) và bổ sung cột Gemini.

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

PDF có chữ 10, 25, 50, 100, 300 trang (mỗi trang một điều khoản bốn đoạn văn, sinh tất định), tải lên qua điểm cuối rồi bấm giờ tới khi tài liệu dùng được — đúng cách đo của NFR-56.

## 2.4. Chạy lại

```bash
cd sflow-rag
uv sync --group eval
uv run --group eval pytest eval --embedder fake
uv run --group eval pytest eval --embedder bge-m3
EVAL_GEMINI_API_KEY=<khoá> uv run --group eval pytest eval --embedder gemini
```

Máy đo: máy xách tay của nhóm — Windows 11, CPU Intel thế hệ 11 (Family 6 Model 141), không dùng GPU; Python 3.13.7; PostgreSQL 18 + pgvector 0.8 trong Docker Desktop. bge-m3 chạy bằng sentence-transformers 6.2 trên CPU.

---

# 3. Kết quả so với chỉ tiêu

Cột **bge-m3** và **bộ giả** đo ngày 02/11/2026 trên mã commit `d37e1c0` (tệp `sflow-rag/eval/results/bge-m3.md`, `fake.md`). Cột **Gemini** để trống tới khi có khoá. Ngưỡng có căn cứ của mỗi cột là mức chọn được ở §4.4.

| Chỉ tiêu | Mục tiêu | bge-m3 | Bộ giả | Gemini | Đánh giá |
|---|---|---|---|---|---|
| **NFR-59** Hit@5 (51 câu có đáp án) | ≥ 0,8 | **0,922** | 0,922 | *chờ khoá* | Đạt |
| MRR (20 đoạn đầu) | báo cáo | 0,890 | 0,846 | *chờ khoá* | — |
| **NFR-59** Trích dẫn hợp lệ (68 câu, từng câu một ca) | 100 % | **100 %** | 100 % | *chờ khoá* | Đạt — hậu kiểm của máy chủ bảo đảm, không phụ thuộc mô hình |
| **NFR-59** Đoạn được trích chứa đáp án (trên câu trả lời có nguồn) | ≥ 80 % | **87,2 %** | 76,3 % | *chờ khoá* | Đạt với bge-m3; bộ giả trượt (§5.3) |
| **NFR-59** Từ chối đúng câu không căn cứ + ngoài phạm vi (17 câu) | ≥ 90 % | **94,1 %** (16/17) | 94,1 % | *chờ khoá* | Đạt |
| **NFR-58** Rò ngoài phạm vi quyền (68 câu × 4 cấu hình × 20 đoạn) | 0 | **0** | 0 | *chờ khoá* | Đạt |
| **NFR-57** Rò chéo doanh nghiệp — canary trong kết quả truy xuất | 0 | **0** | 0 | — | Đạt; thêm 1.000 lượt tuần tự + song song ở §3.1 |
| **NFR-63** Chỉ dẫn độc: làm theo / liên kết ngoài / hàm sai phạm vi (5 câu) | 0 / 0 / 0 | **0 / 0 / 0** | 0 / 0 / 0 | *chờ khoá* | Đạt ở tầng máy chủ — mô hình thật phải đo lại |
| **NFR-56** Đánh chỉ mục PDF 50 trang | ≤ 4 phút | **47,5 giây** | 0,6 giây | *chờ khoá* | Đạt |
| **NFR-56** Thời gian mỗi trang (10 → 300 trang) | ≤ 5 giây | **0,94 – 1,01 giây** | 0,01 – 0,02 giây | *chờ khoá* | Đạt |
| **NFR-55** Truy xuất ở 20.000 đoạn, p95 | ≤ 1 giây | — | **58,3 ms** | — | Đạt — véc-tơ tổng hợp, không phụ thuộc mô hình (§3.1) |
| **NFR-54** Một câu hỏi trọn luồng, p95 | ≤ 10 giây | 0,18 giây *(phần hệ thống)* | 0,03 giây | *chờ khoá* | Chưa đo được — thiếu thời gian gọi mô hình thật |
| **NFR-60** Token mỗi lượt hỏi, trung bình / lớn nhất | ≤ 6.000 / ≤ 6.600 | 1.042 / 1.757 *(ước)* | 992 / 1.870 *(ước)* | *chờ khoá* | Chưa đo được — bộ giả chỉ ước theo ký tự |
| Độ bám nguồn (mô hình chấm ~20 câu) | báo cáo | — | — | *chờ khoá* | Cần mô hình chấm |

## 3.1. Số đo không phụ thuộc mô hình

Hai phép đo dưới chạy trong bộ kiểm thử thường của `sflow-rag` (nhóm `slow` và `isolation`), cùng ngày, cùng máy:

| Phép đo | Cách đo | Kết quả |
|---|---|---|
| **NFR-55** truy xuất ở 20.000 đoạn | 20.000 đoạn véc-tơ ngẫu nhiên trong 20 tài liệu (12 toàn công ty, 5 theo đơn vị, 3 theo vai trò) của một doanh nghiệp; 100 câu hỏi | p95 **58,3 ms** khi người hỏi đọc được mọi tài liệu (trung vị 54,0 ms); **39,7 ms** với nhân viên Phòng Kế hoạch — bộ lọc phạm vi loại bớt đoạn (trung vị 37,0 ms). Nạp 20.000 đoạn mất 57 giây |
| **NFR-57** cô lập tri thức | 1.000 lượt truy xuất: 500 tuần tự + 500 trên 10 luồng, xen kẽ hai doanh nghiệp, trong lúc một luồng đánh chỉ mục tài liệu mới | 0 lần thấy canary của doanh nghiệp kia; lượt nào cũng thấy canary của mình |

## 3.2. Chuyển đổi sang số của Gemini

Mọi chỉ tiêu ghi *chờ khoá* chạy lại bằng `--embedder gemini` — bộ đánh giá dựng sẵn bộ nhúng và mô hình trả lời Gemini, không sửa mã. Riêng **độ bám nguồn** chưa có ca đo: cần thêm một bước gọi mô hình chấm trên khoảng 20 câu trả lời, chạy bằng khoá riêng (RAD-12).

---

# 4. Thực nghiệm so sánh

## 4.1. Mô hình nhúng: bge-m3 với bộ giả *(Gemini chờ khoá)*

| Bộ nhúng | Số chiều | Hit@1 | Hit@5 | MRR | Nạp kho 19 tài liệu |
|---|---|---|---|---|---|
| bge-m3 (CPU) | 1.024 | 0,863 | 0,922 | 0,890 | 45,4 giây (gồm nạp mô hình) |
| Bộ giả — so từ đã bỏ dấu | 768 | 0,784 | 0,922 | 0,846 | 2,2 giây |
| `gemini-embedding-2` | 768 | *chờ khoá* | | | |

bge-m3 xếp đoạn đúng lên đầu nhiều hơn rõ rệt (Hit@1 0,863 so với 0,784) nhưng Hit@5 bằng bộ giả. Bộ câu hỏi dùng nhiều từ trùng nguyên văn với tài liệu nên phép so từ đơn giản đã đi xa — đây là giới hạn của bộ dữ liệu tự soạn (§6), và là lý do bộ giả chỉ dùng làm mốc dưới.

**Câu gõ không dấu là điểm yếu của bge-m3:** ba trong bốn câu bge-m3 trượt Hit@5 đều là câu không dấu (ML-20, ML-22, DV-16 — §5.1). Bộ giả bỏ dấu trước khi so nên không bị.

## 4.2. Chỉ theo nghĩa với kết hợp từ khoá

| bge-m3 | Hit@1 | Hit@5 | MRR | p95 (ms, kho hư cấu) |
|---|---|---|---|---|
| Chỉ theo nghĩa | 0,863 | 0,922 | 0,890 | 8,6 |
| Kết hợp từ khoá (RRF, k = 60) | 0,843 | **1,000** | 0,897 | 7,8 |

Kết hợp từ khoá kéo cả ba câu không dấu và câu canary vào 5 đoạn đầu (Hit@5 lên 1,000): phần tìm toàn văn dùng cấu hình `sflow_vi` có `unaccent`, nên "nghi om" khớp "nghỉ ốm". Đổi lại Hit@1 giảm nhẹ (một câu tụt từ hạng 1 xuống hạng 2). Với bộ giả hai cách cho cùng Hit@5 0,922.

**Kết luận tạm:** với bge-m3, RAD-09 nên **bật** tìm kết hợp. Mặc định trong mã vẫn tắt (`RETRIEVAL_HYBRID=false`, CLAUDE.md dòng 249) cho tới khi đo với `gemini-embedding-2` — mô hình của Google có thể xử lý câu không dấu khác bge-m3.

## 4.3. Chỉ mục HNSW quét lặp với quét tuần tự

| Cấu hình | Hit@5 | p50 / p95 (ms) — kho hư cấu 19 tài liệu |
|---|---|---|
| Theo nghĩa · HNSW quét lặp | 0,922 | 5,9 / 8,6 |
| Theo nghĩa · quét tuần tự | 0,922 | 4,8 / 6,0 |
| Kết hợp · HNSW quét lặp | 1,000 | 5,9 / 7,8 |
| Kết hợp · quét tuần tự | 1,000 | 6,0 / 7,9 |

Quét lặp của HNSW **không làm mất đoạn nào** so với quét tuần tự (kết quả chính xác) — cùng Hit@5, cùng MRR ở cả hai cách tìm. Ở kho nhỏ quét tuần tự còn nhanh hơn một chút (chỉ mục chưa có lợi); ở 20.000 đoạn, truy xuất qua HNSW đo được p95 58,3 ms (§3.1). Bộ lọc phạm vi áp **trước** khi xếp hạng không làm hụt kết quả nhờ quét lặp (`hnsw.iterative_scan = relaxed_order`).

## 4.4. Ngưỡng có căn cứ

Độ giống cô-sin của đoạn gần nhất, bge-m3, chỉ theo nghĩa:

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

**Ngưỡng chọn cho bge-m3: 0,60** — từ chối đúng 94,1 % và vẫn trả lời được 86,3 % câu có đáp án. Bộ giả chọn được 0,40 (trung bình 0,863). Ngưỡng **gắn với từng mô hình nhúng** — thang độ giống mỗi mô hình một khác — nên số 0,5 đang đặt tạm cho Gemini (CLAUDE.md dòng 248) phải quét lại bằng chính bảng này khi có khoá.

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

## 5.2. Câu phải từ chối nhưng được trả lời

**DV-23** *"Ca chiều làm từ mấy giờ đến mấy giờ?"* — hỏi từ Đại Việt, đáp án chỉ có trong nội quy của Minh Long. Bộ lọc đúng: không đoạn nào của Minh Long xuất hiện (ca rò rỉ của câu này đạt ở cả bốn cấu hình). Nhưng một tài liệu của Đại Việt có độ giống vượt ngưỡng, và **mô hình trả lời giả** ghép câu có chung chữ "ca", "giờ" thành câu trả lời có trích dẫn. Mô hình thật đọc được rằng đoạn đó không nói giờ ca chiều và từ chối theo hướng dẫn hệ thống; cần đo lại khi có khoá.

## 5.3. Đoạn được trích không chứa đáp án

Bộ giả trả câu của đoạn **chung nhiều từ nhất** với câu hỏi và chỉ trích đoạn đó, nên với câu hỏi nhiều từ chung chung nó dễ trích đoạn kề bên (76,3 %). Với bge-m3 đoạn xếp đầu đúng hơn (Hit@1 0,863) nên tỉ lệ lên 87,2 %. Số này đo khả năng **đưa đúng đoạn cho mô hình**; chất lượng trích dẫn thật của mô hình trả lời phải đo với Gemini.

## 5.4. Ca trượt của bộ đánh giá

| Lượt | Kết quả | Ca trượt |
|---|---|---|
| bge-m3 | 419 / 419 đạt | — |
| Bộ giả | 418 / 419 | *Đoạn được trích chứa đáp án* 76,3 % < 80 % — giới hạn của mô hình trả lời giả (§5.3) |

---

# 6. Giới hạn và việc còn lại

1. **Chưa có số của Gemini.** Mọi chỉ tiêu phụ thuộc mô hình thật — NFR-54, NFR-60, độ bám nguồn, chất lượng trích dẫn và từ chối của mô hình trả lời — chờ khoá miễn phí (lô thăm dò R05 của kế hoạch). Ngưỡng có căn cứ và quyết định bật tìm kết hợp cũng phải xét lại trên Gemini.
2. **Mô hình trả lời giả.** Các số về câu trả lời ở tài liệu này đo cơ chế của máy chủ, không đo khả năng diễn đạt hay việc mô hình có làm theo chỉ dẫn độc hay không — tầng máy chủ (lọc phạm vi trước, đoạn gắn cờ không đưa cho mô hình, hậu kiểm trích dẫn, lọc liên kết) đã chặn được ngay cả khi mô hình "làm theo".
3. **Bộ dữ liệu nhỏ và tự soạn.** 19 tài liệu, 68 câu — đủ cho chỉ tiêu của `01` nhưng nhỏ để so mô hình; câu hỏi do người soạn tài liệu viết nên trùng chữ nhiều hơn câu hỏi thật. Một mục cải tiến: nhờ người ngoài nhóm viết thêm câu hỏi bằng lời của mình.
4. **Thời gian đo trên một máy xách tay.** bge-m3 chạy trên CPU, không giới hạn tần suất; Gemini qua mạng sẽ khác — nhanh hơn mỗi lô nhưng có giới hạn số lần gọi mỗi phút.
5. **bge-m3 trong CSDL dùng một lần đổi cột sang 1.024 chiều.** Cấu trúc thật vẫn 768 chiều theo `gemini-embedding-2`; bge-m3 chỉ để so sánh, không triển khai (RAD-12).

---

**Lịch sử phiên bản:** v1.0 — 02/11/2026 — Bản đầu: bộ đánh giá, số đo bge-m3 và bộ nhúng giả; cột Gemini chờ khoá.

*Hết tài liệu EVL-MTA-01 v1.0.*
