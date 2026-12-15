# Chương 21 — Giới hạn đã biết và hướng phát triển

> Hội đồng đánh giá cao người **biết rõ điểm yếu của mình**. Chương này gom mọi giới hạn: các mục đã ghi trong quyết định thiết kế, các điểm tìm thấy khi đọc mã, giới hạn của phép đo, trạng thái tích hợp — mỗi mục có **cách trả lời thẳng thắn**.

## ⚡ Đọc nhanh

- Ba bất biến cốt lõi **không có giới hạn nào chạm tới**: không rò giữa doanh nghiệp · không đưa đoạn ngoài phạm vi cho mô hình · không trả lời không có nguồn.
- Điểm yếu lớn nhất là **phép đo**: bộ dữ liệu nhỏ do nhóm viết, độ bám nguồn chưa có người chấm, độ trễ p95 dao động theo dịch vụ Gemini.
- Vài điểm vận hành còn thô: trần ngày kiểm rồi mới đếm (không nguyên tử), thông số bộ chạy nền viết cứng, hồ sơ quyền chỉ hết hạn theo thời gian.
- Tích hợp backend thật: trợ lý chạy trọn hành trình trên `sflow.io.vn` (30/11/2026: 68/69 phép kiểm API, 18/18 ca giao diện); còn phụ thuộc org-service — lúc nó ngừng ngắn thì trợ lý báo lỗi.
- Có danh sách hướng phát triển **theo thứ tự**, mỗi mục chỉ ra chỗ sửa trong mã.

---

## 📘 Cách trả lời một câu hỏi về điểm yếu

Khuôn 3 bước:
1. **Thừa nhận** — "Đúng, hệ thống hiện …".
2. **Lý do / phạm vi** — vì sao chấp nhận ở quy mô đồ án, đã giảm nhẹ thế nào.
3. **Hướng sửa cụ thể** — sửa ở đâu, tốn gì.

> 💡 **Ví dụ:** *"Trần ngày có chắc chặn được không?"* → (1) "Chưa chắc tuyệt đối — kiểm rồi mới đếm nên lúc đông có thể vượt vài lượt." (2) "Chấp nhận vì đây là lưới bảo vệ mềm; số tính tiền là lượt tháng, cái đó nguyên tử ở org-service; và khi Google thật sự báo hết hạn mức thì hệ thống chặn đúng giờ hẹn." (3) "Sửa bằng giữ chỗ `INCRBY` trước rồi trả phần thừa, trong `llm/daily_cap.py`."

Tránh: chối, nói chung chung "sẽ cải thiện sau", hay đưa số chưa đo.

---

## 🔧 Trong SFLOW

### 1. Chín giới hạn đã ghi trong quyết định thiết kế

| # | Giới hạn | Đã giảm nhẹ | Hướng tiếp |
|---|---|---|---|
| 1 | Hạn mức Gemini do bên thứ ba đặt, có thể bị siết | Khảo sát bằng script; trần ngày, giới hạn phút cấu hình được; **chặn đúng giờ hẹn khi Google báo hết hạn mức ngày** | Định kỳ chạy lại khảo sát; xét chuyển khoá trả phí |
| 2 | Gói miễn phí cho phép Google dùng nội dung | Tài liệu demo hư cấu; trang thông báo xử lý dữ liệu; khoá riêng cho doanh nghiệp thật | Khoá trả phí của nền tảng; mô hình chạy tại chỗ khi có GPU |
| 3 | Flash-Lite trả lời kém hơn Flash | Đo được: từ chối đúng 100 %, đoạn trích chứa đáp án 100 % | Đổi `CHAT_MODEL`, chạy lại bộ đánh giá |
| 4 | Tìm véc-tơ chung cụm PostgreSQL với nghiệp vụ đơn | Mỗi doanh nghiệp một cụm; p95 58 ms ở 20.000 đoạn | Đo dưới tải; tách kho nếu cần |
| 5 | Không OCR | Báo rõ "bản quét" trên màn kho tri thức | OCR bằng Gemini đọc ảnh (mức Could) |
| 6 | Không có benchmark tiếng Việt công khai | Tự dựng bộ đánh giá + thực nghiệm so sánh | Mở rộng bộ câu hỏi; người chấm |
| 7 | Không có từ điển tìm toàn văn tiếng Việt | Cấu hình `sflow_vi` bỏ dấu; tìm kết hợp chỉ mức Should | Tách từ tiếng Việt trước khi tạo `tsvector` |
| 8 | Hợp đồng Python ↔ Java lệch chỉ lộ lúc chạy | Hợp đồng viết rõ + bộ số kiểm + BE giả lập + 49 ca contract | Chạy contract tự động với service thật |
| 9 | Hồ sơ quyền đệm 30 giây | Ghi rõ là đánh đổi | org-service xoá khoá đệm hồ sơ khi đổi quyền |

### 2. Điểm tìm thấy khi đọc mã

| # | Điểm | Ảnh hưởng | Hướng sửa |
|---|---|---|---|
| a | **Trần ngày giữ chỗ 2 lượt / câu**, nhưng một câu có thể tốn tới 5 lượt (2 nhúng + 3 trả lời khi tra đơn); kiểm rồi mới đếm — **không nguyên tử** | Trần 800 có thể bị vượt vài lượt lúc đông. Lượt **tháng** vẫn chính xác. Lớp chặn theo giờ Google hẹn bù cho trường hợp trần đặt sai | Giữ chỗ bằng `INCRBY` trước, trả phần thừa — `llm/daily_cap.py` |
| b | Giới hạn phút là **cửa sổ cố định**; lần xin bị từ chối vẫn cộng vào bộ đếm | Bảo thủ: chậm hơn cần, không vượt. Ở ranh giới hai phút có thể dồn ~2 lần | Cửa sổ trượt / thùng token bằng script Lua trên Redis — `llm/rate_limit.py` |
| c | Thông số bộ chạy nền (2 luồng, quét 2 phút, bỏ dở sau 15 phút) **viết cứng** | Muốn chỉnh phải sửa mã, dựng lại ảnh | Thêm ba biến vào `config.py` / ConfigMap |
| d | Bể kết nối rảnh **chỉ được dọn khi có yêu cầu chạm bể** | Không có yêu cầu thì bể rảnh vẫn mở (thường không giữ kết nối vì `min_size=0`) | Dọn định kỳ trong luồng điều phối — `tenancy/pools.py` |
| e | Câu SQL lọc phạm vi **không xét `scope_type`** ở nhánh đơn vị / vai trò; đúng nhờ bất biến "ô không dùng luôn `NULL`" | Hiện đúng; rủi ro nếu sau này có đường ghi mới bỏ qua kiểm đầu vào | Thêm `CHECK` ở CSDL bằng một migration mới (không sửa tệp cũ) |
| f | Giao diện tải tệp gốc **không gửi kèm thế hệ tệp** | Tệp bị thay **giữa** lúc kiểm và lúc bấm thì tải bản mới — rất hiếm | Gửi kèm `generation` khi tải — `knowledgeHttpApi.ts` |

### 3. Giới hạn của phép đo

| Giới hạn | Cách nói |
|---|---|
| Bộ dữ liệu nhỏ, nhóm tự viết (19 tài liệu, 68 câu) | Đủ so sánh cấu hình; chưa đủ khẳng định trên tài liệu thật |
| Độ bám nguồn mới chấm thử bằng chính Flash-Lite; chưa có người chấm đối chứng | "Đã có công cụ, chưa có số chính thức" |
| Đo trên một laptop, mạng gia đình, gói miễn phí; tên mô hình `-latest` | Số có dao động — luôn ghi ngày đo dưới mỗi bảng |
| **p95 dao động mạnh giữa các lượt cùng mã**: 11,15 s → 5,21 s → 1,51 s | Nêu cả dải; dao động do dịch vụ Gemini lúc đo — chưa có số đo từng bước để chứng minh |
| Hạn mức **ngày** của gói miễn phí chưa đo chính xác; 800 là số tạm | Nói rõ là số tạm; có lớp chặn theo giờ Google hẹn làm lưới an toàn |
| Gemini mới đo đánh chỉ mục tới 50 trang (giữ hạn mức) | 300 trang mới đo với bge-m3 (280,6 s) |
| Chưa đo tải trợ lý nhiều người đồng thời, chưa đo ở ≥ 10 doanh nghiệp | Đo tải k6 mới làm cho phần đơn từ |

### 4. Trạng thái tích hợp với backend thật (30/11/2026)

| Việc | Trạng thái |
|---|---|
| Trợ lý trên `sflow.io.vn`: đánh chỉ mục, trả lời có trích dẫn bằng Gemini thật | ✅ |
| Mọi điểm cuối nội bộ phía Java | ✅ |
| Xuất / ẩn danh dữ liệu cá nhân gọi sang rag | ✅ |
| Lọc tài liệu theo vai trò lấy từ chức danh | ✅ trưởng phòng hỏi ba lần đều có nguồn đúng, nhân viên khác vai bị từ chối |
| Tra *đơn của tôi*, *đơn của đơn vị* | ✅ |
| Tra chi tiết đơn **theo mã** | ✅ hỏi lại 30/11: đúng cả ba vai, người ngoài phạm vi nhận "không tìm thấy" |
| Ảnh rag trên bản chạy thật | ✅ dựng lại chiều 30/11, đủ các bản sửa mới |
| Hành trình xuyên suốt trên backend thật | ✅ 68/69 phép kiểm API (phép trượt: câu sát ngưỡng lúc có nguồn lúc từ chối — dao động của mô hình), 18/18 ca giao diện |
| org-service ngừng ngắn (BE-106) | ⚠️ trợ lý trả 500 trong 1–2 phút đó vì phải hỏi hồ sơ quyền |
| Cụm chạy trên laptop thành viên backend | ⚠️ chỉ phục vụ khi máy bật |

### 5. Giới hạn có chủ đích (ngoài phạm vi)

Không phải "chưa làm kịp" — đã cân nhắc và loại:

| Mục | Vì sao |
|---|---|
| Không fine-tune (OS-13) | RAG có nguồn, lọc quyền, cập nhật tức thì, 0 đồng (chương 01) |
| Chỉ tệp chữ; không OCR ở mức bắt buộc (OS-14) | OCR ở mức Could |
| Không hiện chữ dần (OS-15) | Phải hậu kiểm trích dẫn trên cả câu (chương 09) |
| Không xếp hạng lại (OS-16) | Thêm lượt gọi; Hit@1 đã 0,961 |
| Không điền đơn hộ, không có hàm ghi (OS-17, BR-77) | Trợ lý chỉ tra cứu — giới hạn thiệt hại khi bị tiêm lệnh |
| Không chia sẻ câu trả lời giữa người dùng (OS-18) | Mỗi người một phạm vi đọc khác nhau |
| Một kho tri thức mỗi doanh nghiệp (OS-19) | Phạm vi đọc đã chia nhỏ được bên trong |
| Không tóm tắt cả tài liệu | Top-5 đoạn không hợp câu "tóm tắt toàn bộ quy chế" |

### 6. Hướng phát triển — theo thứ tự đáng làm

1. **Ghi thời gian từng bước** (truy xuất, gọi mô hình, gọi backend) để giải thích được độ trễ dao động.
2. **Hoàn tất hành trình trên backend thật**: dựng lại ảnh rag, hỏi lại tra đơn theo mã, chạy bộ contract với service trong cụm.
3. **Nguyên tử hoá trần ngày** (a) và đưa thông số bộ chạy nền ra cấu hình (c).
4. **Xoá đệm hồ sơ quyền** khi org-service đổi quyền.
5. **Người chấm** độ bám nguồn trên ~20 câu, so với mô hình chấm.
6. **Mở rộng bộ câu hỏi**: tài liệu thật đã ẩn danh, câu đa bước.
7. **Tách từ tiếng Việt** cho tìm toàn văn, rồi đo lại tìm kết hợp.
8. **OCR** bằng mô hình đọc ảnh.
9. **Nhiều bản sao**: ổ dùng chung hoặc kho đối tượng; tách bước xếp lại khi khởi động.
10. **Quy mô lớn**: chỉnh HNSW, `halfvec`, hoặc kho chuyên dụng — chỉ sửa `vectorstore/pg_vector_store.py`.

---

## ⚖️ Vì sao chấp nhận các giới hạn này

Trọng tâm đồ án là **cơ chế đa người thuê** và **RAG có kiểm soát**. Các giới hạn ở mục 2 đều là chi tiết vận hành (hạn mức mềm, cấu hình, dọn bể), không chạm ba bất biến cốt lõi:
1. không rò giữa doanh nghiệp;
2. không đưa đoạn ngoài phạm vi cho mô hình;
3. không trả lời không có nguồn.

Ba bất biến đó được ép bằng **cấu trúc mã** (kiểu niêm phong, SQL không có tham số tenant, hậu kiểm) và có kiểm thử riêng.

---

## ❓ Hội đồng có thể hỏi

**1. Điểm yếu lớn nhất của phần RAG là gì?**
> Phép đo: bộ dữ liệu nhỏ do nhóm viết, độ bám nguồn chưa có người chấm, độ trễ p95 dao động theo lúc đo. Kiến trúc cô lập và lọc quyền thì có kiểm thử chặt; phần còn yếu là bằng chứng chất lượng trên dữ liệu thật.

**2. Trần ngày có chắc chặn được không?**
> Là lưới mềm: kiểm rồi đếm, có thể vượt vài lượt lúc đông. Lượt tháng — thứ gắn với gói — thì nguyên tử. Thêm nữa, khi Google báo hết hạn mức ngày, hệ thống đọc giờ hẹn và chặn đúng tới giờ đó. Sửa triệt để bằng giữ chỗ `INCRBY` trước.

**3. Đã nối xong với backend thật chưa?**
> Rồi. Ngày 30/11/2026 chạy trọn hành trình trên bản thật với Gemini thật: kho tri thức, hỏi đáp có trích dẫn, lọc theo vai, bốn hàm tra cứu đơn (kể cả tra theo mã), tài liệu liên quan — 68/69 phép kiểm API, 18/18 ca giao diện; ảnh rag đã dựng lại đủ bản sửa mới. Điểm còn phụ thuộc: org-service thỉnh thoảng ngừng ngắn thì trợ lý báo lỗi trong lúc đó.

**4. Nếu có thêm 3 tháng, làm gì trước?**
> Đo độ bám nguồn có người chấm và ghi thời gian từng bước (bằng chứng chất lượng); chạy bộ kiểm hợp đồng thẳng với service Java trong cụm; nguyên tử hoá trần ngày; xoá đệm quyền khi đổi quyền. Sau đó mới mở rộng: tách từ tiếng Việt, OCR, nhiều bản sao.

**5. Hệ thống phụ thuộc Google quá nhiều không?**
> Có — cả nhúng lẫn trả lời. Đã giảm: mô hình chọn qua cấu hình; đã đo đối chứng bge-m3 chạy trên máy (Hit@5 0,922) như phương án dự phòng; khoá riêng cho doanh nghiệp muốn project riêng. Đổi nhà cung cấp cần viết thêm một bộ điều hợp trong `llm/` và quét lại ngưỡng.

---

## 📝 5 ý chính để nói khi thuyết trình

1. **Chín giới hạn đã ghi** trong thiết kế, mỗi cái có cách giảm nhẹ.
2. Vài điểm vận hành còn thô — **không chạm ba bất biến cốt lõi**.
3. Phép đo còn yếu: dữ liệu nhỏ, độ bám nguồn chưa người chấm, p95 dao động.
4. Tích hợp backend thật: chạy được, còn dựng lại ảnh và hỏi lại tra đơn theo mã.
5. Hướng phát triển có thứ tự, chỉ ra **chỗ sửa trong mã**.

---

## 📂 Nguồn

- Mã các điểm mục 2: [llm/daily_cap.py](../../../sflow-rag/src/sflow_rag/llm/daily_cap.py), [llm/rate_limit.py](../../../sflow-rag/src/sflow_rag/llm/rate_limit.py), [indexing/worker.py](../../../sflow-rag/src/sflow_rag/indexing/worker.py), [tenancy/pools.py](../../../sflow-rag/src/sflow_rag/tenancy/pools.py), [vectorstore/pg_vector_store.py](../../../sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py)
- Kết quả đo: [eval/results/](../../../sflow-rag/eval/results)
- Trạng thái backend: [docs/rag-backend-issues.md](../../rag-backend-issues.md)
