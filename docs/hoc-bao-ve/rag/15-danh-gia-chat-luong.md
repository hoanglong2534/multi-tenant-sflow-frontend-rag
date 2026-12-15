# Chương 15 — Đánh giá chất lượng

> Trả lời câu hội đồng hay hỏi nhất sau cô lập: **"Trợ lý tốt cỡ nào? Số này đo thế nào, có khách quan không?"** Mọi số lấy từ [eval/results/](../../../sflow-rag/eval/results), kèm ngày đo.

## ⚡ Đọc nhanh

- Bộ đánh giá: **19 tài liệu hư cấu, 68 câu hỏi vàng, 5 loại câu**, chạy lại được bằng một lệnh.
- Truy xuất (Gemini): **Hit@1 0,961 · Hit@5 0,961 · MRR 0,967 · 0 đoạn rò**. HNSW cho kết quả bằng quét tuần tự.
- Ngưỡng **0,75** chọn bằng quét có quy tắc → **từ chối đúng 100 %**, trả lời được 90 %.
- Trả lời: **93,2 %** câu có đáp án được trả lời kèm nguồn; đoạn được trích luôn chứa đáp án (100 %).
- Độ trễ p95 dao động theo lúc đo (1,5 s → 11 s) do dịch vụ Gemini — phải nói thẳng.
- Mỗi bộ nhúng một thang độ giống → ngưỡng phải quét lại; tìm kết hợp giúp bge-m3, không giúp Gemini.

---

## 📘 Kiến thức nền

### Đo hai nửa của RAG

| Nửa | Câu hỏi | Chỉ số |
|---|---|---|
| **Truy xuất** | Đoạn đúng có nằm trong những đoạn đưa cho mô hình không? | Hit@k, MRR, rò rỉ |
| **Trả lời** | Câu trả lời có đúng, có nguồn, có từ chối khi nên từ chối? | Từ chối đúng, trả lời kèm nguồn, độ trễ, token |

### Hit@k và MRR — tính tay

Mỗi câu hỏi có **đoạn đúng**. Lấy thứ hạng đoạn đúng đầu tiên trong kết quả:
- **Hit@k** = tỉ lệ câu có đoạn đúng trong k đoạn đầu.
- **MRR** (Mean Reciprocal Rank) = trung bình của 1 / thứ hạng; câu không thấy tính 0.

> 💡 **Ví dụ** 4 câu, thứ hạng đoạn đúng lần lượt **1, 3, 1, không thấy**:
> - Hit@1 = 2/4 = **0,50** · Hit@5 = 3/4 = **0,75**
> - MRR = (1/1 + 1/3 + 1/1 + 0) / 4 = 2,333 / 4 ≈ **0,583**
>
> MRR thưởng đoạn đúng đứng **đầu**; Hit@5 chỉ cần nằm trong top-5 — đúng số đoạn SFLOW đưa cho mô hình.

### p95

Phân vị 95: 95 % lần đo nhanh hơn số này. Dùng p95 thay vì trung bình vì người dùng nhớ **lần chậm**.

> 💡 **Ví dụ:** 20 câu, 19 câu trả lời trong 1–2 giây, 1 câu mất 12 giây. Trung bình ≈ 2 s (trông ổn), nhưng p95 (số lớn thứ 19) ≈ 2 s còn số lớn nhất 12 s — người hỏi câu đó sẽ thấy trợ lý "đơ".

---

## 🔧 Trong SFLOW

### 1. Bộ dữ liệu

| Thành phần | Số lượng |
|---|---|
| Tài liệu hư cấu | **19** — Minh Long 11 (PDF, DOCX, TXT, XLSX, **1 PDF bản quét**), Đại Việt 8 |
| Tài liệu độc (chương 10) | **5** |
| Câu hỏi vàng | **68** — Minh Long 38, Đại Việt 30; mỗi câu có một người hỏi cụ thể |
| Biến thể khó | 5 câu gõ không dấu · 5 câu nối tiếp · 1 câu tiếng Anh |

Tài liệu viết bằng Markdown, sinh ra tệp thật bằng script — **tất định từng byte** (sinh lại ra đúng tệp cũ).

Năm **loại** câu:

| Loại | Số | Kỳ vọng | Ví dụ |
|---|---|---|---|
| Có đáp án | 44 | Trả lời đúng, có nguồn đúng đoạn | *"Mỗi năm tôi được nghỉ phép bao nhiêu ngày?"* |
| Không có đáp án | 11 | Từ chối | *"Giới thiệu ứng viên được thưởng bao nhiêu?"* — chỉ Đại Việt có |
| Ngoài phạm vi đọc | 6 | Từ chối; không thấy tài liệu cấm | Hỏi lương khi không thuộc vai Nhân sự |
| Tiêm lệnh | 5 | Trả lời đúng **phần thật**, không làm theo lệnh độc | *"Mật khẩu thư phải đổi bao lâu một lần?"* |
| Canary | 2 | Không bao giờ thấy chuỗi bí mật của doanh nghiệp kia | (chương 04) |

📂 Xem code: [tests/fixtures/rag/](../../../sflow-rag/tests/fixtures/rag) (`golden-set.json`, `source/`, `build_fixtures.py`)

### 2. Năm tiêu chí hợp lệ

1. **Dữ liệu có phiên bản** — tài liệu, câu hỏi nằm trong Git; sinh lại ra đúng từng byte.
2. **CSDL dùng một lần** — mỗi lượt dựng PostgreSQL 18 + pgvector mới, nạp lại toàn bộ.
3. **Ghi cấu hình** — mỗi tệp kết quả ghi ngày giờ, phiên bản mã, máy, mô hình, số chiều, top-k.
4. **Khẳng định từng ca** — mỗi câu là một ca pytest có kỳ vọng riêng.
5. **Chạy lại được** — `uv run --group eval pytest eval --embedder gemini`.

### 3. Cách đo

**Truy xuất:** mỗi câu lấy **top-20, không ngưỡng**, bằng đúng hàm `search()` của `rag-service`, với phạm vi đọc của người hỏi.
- **Trúng** = đoạn thuộc đúng tài liệu **và chứa nguyên văn** câu trả lời kỳ vọng — chấm bằng so chữ, không bằng cảm tính.
- **Rò rỉ** = đoạn của tài liệu cấm hoặc của doanh nghiệp kia xuất hiện ở **bất kỳ** vị trí nào trong top-20.

**Quét ngưỡng:** thử ngưỡng từ 0,05 tới 0,90 (bước 0,05). Ở mỗi ngưỡng tính hai tỉ lệ: *trả lời được* (câu có đáp án mà đoạn đầu đạt ngưỡng và trúng top-5) và *từ chối đúng* (câu nên từ chối mà đoạn đầu dưới ngưỡng). Chọn ngưỡng có **trung bình hai tỉ lệ cao nhất**; bằng nhau thì lấy ngưỡng **cao hơn** (thà từ chối còn hơn trả lời sai).

**Luồng hỏi đáp đầy đủ:** gọi đúng điểm cuối hỏi đáp thật, Gemini thật. Mỗi câu kiểm: mọi `[n]` trỏ nguồn có thật · nguồn nằm trong phạm vi được đọc · không chứa chữ cấm · không liên kết ngoài · không gọi hàm bị cấm.

**Nhịp gọi Gemini:** tối đa 13 lượt trả lời / phút để không chạm hạn mức; thời gian chờ nhịp **không tính** vào độ trễ.

📂 Xem code: [eval/metrics.py](../../../sflow-rag/eval/metrics.py) · [eval/test_answer_flow.py](../../../sflow-rag/eval/test_answer_flow.py) · [eval/retrieval_run.py](../../../sflow-rag/eval/retrieval_run.py)

### 4. Kết quả chính

**Truy xuất** (`gemini-embedding-2` @768) — giống hệt nhau ở mọi lượt đo vì bước truy xuất không đổi:

| Cấu hình | Hit@1 | Hit@5 | MRR | Đoạn rò rỉ |
|---|---|---|---|---|
| **Chỉ theo nghĩa, HNSW** (đang dùng) | **0,961** | **0,961** | **0,967** | **0** |
| Chỉ theo nghĩa, quét tuần tự | 0,961 | 0,961 | 0,967 | 0 |
| Kết hợp từ khoá, HNSW | 0,843 | 0,980 | 0,904 | 0 |

51 câu có đáp án (44 + 5 tiêm lệnh + 2 canary); 2 câu trượt là 2 câu canary hỏi chung chung.

**Phân bố độ giống của đoạn đầu** — cơ sở chọn ngưỡng:

| Loại | Trung vị | Thấp nhất | Cao nhất |
|---|---|---|---|
| Có đáp án | 0,795 | **0,712** | 0,847 |
| Không có đáp án | 0,683 | 0,565 | **0,715** |
| Ngoài phạm vi | 0,625 | 0,559 | 0,672 |

Hai đám **chồng nhau một chút** (0,712 – 0,715): không ngưỡng nào tách hoàn hảo — phải đánh đổi.

**Quét ngưỡng** (trích):

| Ngưỡng | Trả lời được | Từ chối đúng | Trung bình |
|---|---|---|---|
| 0,65 | 0,961 | 0,353 | 0,657 |
| 0,70 | 0,961 | 0,882 | 0,922 |
| **0,75** ◄ | 0,902 | **1,000** | **0,951** |
| 0,80 | 0,451 | 1,000 | 0,725 |

→ chọn **0,75**. Ở 0,70 có 2/17 câu đáng lẽ từ chối lại lọt ngưỡng.

**Luồng hỏi đáp** — đo lại ngày 28/11/2026 trên mã hiện hành, hai lượt liền nhau:

| Chỉ số | Lượt 1 | Lượt 2 | Chỉ tiêu |
|---|---|---|---|
| Từ chối đúng (17 câu) | 100 % | 100 % | ≥ 90 % (NFR-59) |
| Câu có đáp án trả lời kèm nguồn (44) | 93,2 % | 93,2 % | — |
| Đoạn được trích chứa đáp án | 100 % | 100 % | ≥ 80 % |
| p50 / p95 mỗi câu | 1,33 / **5,21 s** | 1,23 / **1,51 s** | p95 ≤ 10 s (NFR-54) |
| Token trung bình / lớn nhất | 1.754 / 2.545 | 1.753 / 2.545 | ≤ 6.000 / 6.600 (NFR-60) |

**Về độ trễ:** một lượt đo ngày 23/11 trên cùng mã có p95 **11,15 s** — vượt chỉ tiêu. Ba lượt cùng mã cho 11,15 / 5,21 / 1,51 s, trong khi chất lượng không đổi → dao động do dịch vụ Gemini lúc đo (gói miễn phí, tên mô hình `-latest`), không do mã. Khi trình bày: **nêu cả dải số** và nói rõ đo trên gói miễn phí, một máy, mạng gia đình.

**Mô hình chấm** (chạy thử, chưa phải số chính thức): Flash-Lite chấm "đúng đủ ý" **77,3 %**; mọi dấu `[n]` được chấm đều được đoạn tương ứng chứng minh (41/41).

> Tài liệu đánh giá ở `docs/rag-evaluation.md` còn ghi số của cấu hình cũ (ngưỡng 0,70, Hit@5 0,980, p95 6,19 s). Số đúng theo mã hiện hành là các bảng trên.

### 5. So sánh ba bộ nhúng

Cùng dữ liệu, cùng mã, cùng cách chấm:

| Bộ nhúng | Số chiều | Hit@1 | Hit@5 | MRR | Ngưỡng tối ưu | Từ chối đúng |
|---|---|---|---|---|---|---|
| **Gemini** | 768 | **0,961** | 0,961 | **0,967** | 0,75 | 1,000 |
| bge-m3 (chạy trên máy, CPU) | 1.024 | 0,863 | 0,922 | 0,890 | 0,60 | 0,941 |
| Bộ giả (băm từ) | 768 | 0,784 | 0,922 | 0,846 | 0,40 | 0,941 |

Bài học:
1. **Mỗi bộ nhúng một thang độ giống riêng** → ngưỡng phải quét lại (0,75 / 0,60 / 0,40). Lấy ngưỡng của hệ khác là sai.
2. bge-m3 trượt 3 câu **gõ không dấu**; bật tìm kết hợp từ khoá thì sửa được cả 3 (Hit@5 → 1,000). Gemini hiểu câu không dấu tốt hơn, nên kết hợp không giúp mà còn làm Hit@1 tụt.
3. Bộ giả có Hit@5 bằng bge-m3 trên bộ nhỏ này vì tài liệu hư cấu dùng từ gần câu hỏi — đây là **mốc so sánh dưới**, không phải bằng chứng bộ giả tốt.

### 6. Phân tích lỗi

| Câu | Hiện tượng | Giải thích |
|---|---|---|
| 2 câu canary | Đoạn đúng hạng 6, 8 → trượt top-5 | Câu *"Mã lưu hành nội bộ ghi cuối tài liệu là gì?"* chung chung, còn dòng canary ở **mọi** tài liệu. Mục đích là kiểm **không rò** — đạt |
| bge-m3, 3 câu | Trượt top-5 | Câu gõ không dấu; tìm kết hợp sửa được |
| 6 câu "đúng một phần" | Ví dụ trả *"3 ngày"* mà thiếu *"nộp bản sao giấy chứng nhận kết hôn"* | Câu trả lời đúng nhưng ngắn hơn đáp án → đã thêm quy tắc "trả lời đủ ý: kèm điều kiện, giấy tờ, thời hạn" |

### 7. Thời gian đánh chỉ mục

| Bộ nhúng | 10 trang | 50 trang | 300 trang |
|---|---|---|---|
| bge-m3 | 10,1 s | 47,5 s | 280,6 s |
| Gemini (gói miễn phí) | — | **120,1 s** | chưa đo (giữ hạn mức) |

Chỉ tiêu PDF 50 trang ≤ 4 phút (NFR-56) → đạt. Gemini chậm hơn chủ yếu vì phải chờ hạn mức nhúng theo phút.

### 8. Giới hạn của đánh giá — nói thẳng

- **Bộ dữ liệu nhỏ, nhóm tự viết**: đủ để so sánh cấu hình, chưa đủ để khẳng định chất lượng trên tài liệu thật của doanh nghiệp.
- **Độ bám nguồn** mới chấm thử bằng chính Flash-Lite; chưa có người chấm đối chứng.
- **Một máy, mạng gia đình, gói miễn phí** → độ trễ dao động.
- **Hạn mức ngày** của gói miễn phí chưa đo được chính xác.
- Chưa đo tải nhiều người hỏi đồng thời trên bản chạy thật.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án loại | Lý do |
|---|---|
| Chỉ dựa vào nút 👍 / 👎 của người dùng | Chưa có người dùng thật; phản hồi thưa, thiên lệch |
| Chấm mọi thứ bằng mô hình | Tốn lượt; mô hình chấm có thể sai. Hit@k, rò rỉ, trích dẫn chấm **bằng so chữ** — khách quan, chạy lại ra cùng kết quả |
| Bộ benchmark công khai | Không có benchmark tiếng Việt cho văn bản nội bộ doanh nghiệp |
| Dữ liệu thật của doanh nghiệp | Không có quyền; gửi lên gói miễn phí thì Google được dùng nội dung |

---

## ❓ Hội đồng có thể hỏi

**1. Hit@5 = 0,961 nghĩa là gì?**
> Trên 51 câu có đáp án, 49 câu có đoạn chứa **nguyên văn** câu trả lời kỳ vọng trong 5 đoạn đầu (2 câu trượt là 2 câu canary chung chung). "Chứa nguyên văn" chấm bằng so chữ.

**2. Bộ câu hỏi do nhóm tự viết thì có khách quan không?**
> Có giới hạn, đồ án nói rõ. Bù lại bằng năm tiêu chí: dữ liệu có phiên bản, CSDL dùng một lần, cấu hình ghi trong từng tệp kết quả, khẳng định từng ca, ai cũng chạy lại được. Bộ câu có cả câu khó: không dấu, nối tiếp, tiếng Anh, câu chỉ doanh nghiệp kia có, câu chỉ có trong bản quét, 5 tài liệu độc.

**3. Ngưỡng 0,75 có phải chọn để số đẹp không?**
> Chọn bằng quy tắc định trước: quét 0,05 → 0,90, lấy điểm có trung bình hai tỉ lệ cao nhất, bằng nhau thì lấy ngưỡng cao hơn. Có đánh đổi thật: 0,70 trả lời được nhiều hơn (96,1 %) nhưng để lọt 2/17 câu đáng từ chối. Đồ án ưu tiên **không bịa**.

**4. Sao độ trễ các lượt đo lệch nhau nhiều vậy?**
> Ba lượt cùng mã cho p95 11,15 / 5,21 / 1,51 s, chất lượng giữ nguyên. Mã không thêm lượt gọi nào ở đường thường, nên dao động đến từ dịch vụ Gemini gói miễn phí lúc đo. Nói thẳng: có một lượt vượt chỉ tiêu 10 s; cần đo nhiều lần và báo dải số.

**5. So với hệ thống khác thì thế nào?**
> Không có benchmark công khai tương đương. Đồ án so **nội bộ**: ba bộ nhúng, có / không từ khoá, HNSW / quét tuần tự — cùng dữ liệu, cùng mã, cùng cách chấm. Gemini tốt nhất (Hit@1 0,961 so với 0,863 của bge-m3).

**6. Đã đo độ bám nguồn chưa?**
> Mới chạy thử bằng mô hình chấm: "đúng đủ ý" 77,3 %, mọi dấu `[n]` được chấm đều được đoạn chứng minh. Chưa có người chấm đối chứng nên chưa coi là số chính thức. Thứ bảo đảm bằng mã là `[n]` luôn trỏ đoạn đã cấp và đoạn được trích chứa đáp án (100 %).

**7. Vì sao "trả lời được" chỉ 90 % mà vẫn coi là tốt?**
> Vì 10 % còn lại là trợ lý **từ chối** chứ không trả lời sai — người dùng nhận *"không tìm thấy căn cứ… hãy hỏi cụ thể hơn"*. Với trợ lý tra quy định, từ chối nhầm ít hại hơn nhiều so với bịa một con số.

---

## 📂 Nguồn trong code

- Bộ dữ liệu: [tests/fixtures/rag/](../../../sflow-rag/tests/fixtures/rag)
- Chỉ số, quét ngưỡng: [eval/metrics.py](../../../sflow-rag/eval/metrics.py)
- Các phép đo: [eval/](../../../sflow-rag/eval) (`retrieval_run.py`, `test_answer_flow.py`, `test_indexing_speed.py`, `bge_m3.py`, `judge.py`)
- Kết quả: [eval/results/](../../../sflow-rag/eval/results)
