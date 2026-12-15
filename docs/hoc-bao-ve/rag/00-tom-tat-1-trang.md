# Tóm tắt 1 trang — RAG của SFLOW

> Đọc lại ngay trước khi vào phòng bảo vệ. Mỗi dòng có chương để mở khi cần.

## 10 ý phải nói

1. **RAG, không fine-tune**: tìm đoạn tài liệu rồi mới hỏi Gemini → có nguồn, cập nhật tức thì, lọc theo quyền, quên được, 0 đồng. (01)
2. **`rag-service` Python** đứng ngang 5 service Java; Traefik đưa `/api/t/ai|knowledge` thẳng tới nó; chỉ sở hữu **7 bảng tri thức**, mọi dữ liệu khác lấy **qua API**. (02)
3. **Cô lập silo**: mỗi doanh nghiệp một CSDL; mã doanh nghiệp **chỉ từ JWT**; `search()` **không có tham số tenant** — không có `WHERE` nào để quên; `REVOKE CONNECT` chặn ở PostgreSQL. (04)
4. **Lọc quyền trước khi xếp hạng**, trong cùng một câu SQL; quét lặp HNSW để không hụt kết quả. (08)
5. **`AuthorizedChunk` + dấu niêm phong + luật import**: ngoài kho véc-tơ không ai tạo được đoạn "đã kiểm quyền" → không đường nào đưa đoạn chưa lọc cho mô hình. (08)
6. **Chống ảo giác bằng mã**: ngưỡng 0,75 + hậu kiểm `[n]`; không còn trích dẫn hợp lệ thì máy chủ thay bằng câu từ chối. (09)
7. **Ghi câu hỏi trước, giữ chỗ lượt trước** → Gemini sập thì câu hỏi còn, lượt được hoàn. (09, 12)
8. **Chống tiêm lệnh 6 lớp**; mạnh nhất là *không có hàm ghi* và *danh tính không thương lượng được*. (10)
9. **Hàng đợi = bảng `knowledge_files` + `SKIP LOCKED`**; kích hoạt một giao dịch — tệp cũ phục vụ tới phút cuối. (06)
10. **Đánh giá có quy tắc**: 68 câu vàng, chấm bằng so chữ, ngưỡng chọn bằng quét; nói thẳng giới hạn. (15, 21)

## 15 con số phải nhớ

| | |
|---|---|
| Hit@1 / Hit@5 / MRR | **0,961 / 0,961 / 0,967** |
| Từ chối đúng | **100 %** (17 câu) |
| Trả lời kèm nguồn | **93,2 %** |
| Đoạn trích chứa đáp án | **100 %** |
| Ngưỡng có căn cứ | **0,75** (0,70 lọt 2/17 câu) |
| Rò rỉ | **0** — canary 1.000 lượt, top-20 × 68 câu |
| p95 hỏi đáp | **1,5–5,2 s** (một lượt 11 s), chỉ tiêu 10 s |
| Token / câu | **≈ 1.750** (chỉ tiêu 6.000) |
| Truy xuất 20.000 đoạn | p95 **58 ms** (chỉ tiêu 1 s) |
| Véc-tơ | **768** chiều, `gemini-embedding-2` |
| Đoạn | **1.536** ký tự, chồng lấn 150, top **5** trong 20 |
| Hạn mức Gemini miễn phí | Flash-Lite **15** lượt/phút; nhúng **100** đoạn/phút (dùng 90) |
| Thử lại đánh chỉ mục | **1 rồi 5 phút, tối đa 3 lần** |
| Kiểm thử | **863 ca** (unit 662 · integration 136 · contract 49 · isolation 16) |
| Bể kết nối | **2** mỗi doanh nghiệp, đóng sau 30 phút rảnh |

## 5 câu hỏi khó nhất + ý trả lời

| Câu | Ý chính |
|---|---|
| Làm sao chắc không rò giữa doanh nghiệp? | 6 lớp: JWT → bể riêng → `search()` không tenant → CSDL riêng → `REVOKE CONNECT` → canary 0 rò. (04) |
| pgvector có "lọc sau" không? | Không — `WHERE` phạm vi nằm trong cùng câu với `ORDER BY <=>`, quét lặp tới khi đủ 20 đoạn được phép. (08) |
| Trích dẫn hợp lệ có chắc là đúng nội dung? | Bảo đảm trỏ đoạn đã cấp + đoạn chứa đáp án 100 %; đúng ý chấm thử 77 %, chưa có người chấm — nói thẳng. (15) |
| Tài liệu độc lọt bộ gắn cờ thì sao? | Vẫn trong thẻ dữ liệu, không có hàm ghi, hàm đọc bằng quyền người hỏi, liên kết bị lọc → tối đa "nói sai có trích nguồn". (10) |
| Khoá Gemini hết hạn mức ngày giữa demo? | Báo "hết lượt chung, quay lại sau HH:mm" với giờ Google hẹn, lượt tháng không trừ, tài liệu chờ không mất lần thử; dự phòng dán khoá riêng. (12, 19) |

## 3 điểm yếu + cách trả lời

| Điểm yếu | Thừa nhận → lý do → hướng sửa |
|---|---|
| Bộ đánh giá nhỏ, nhóm tự viết; độ bám nguồn chưa có người chấm | Đủ so sánh cấu hình, chưa đủ khẳng định trên dữ liệu thật; năm tiêu chí hợp lệ + so chữ chính xác → thêm người chấm ~20 câu, tài liệu thật ẩn danh |
| p95 dao động 1,5 → 11 s | Cùng mã, chất lượng không đổi → do dịch vụ Gemini miễn phí lúc đo → ghi thời gian từng bước để chứng minh |
| Trợ lý phụ thuộc org-service | Mỗi câu hỏi cần hồ sơ quyền của người hỏi (đệm 30 giây); org-service ngừng 1–2 phút (BE-106, gặp hai lần ngày 30/11/2026) thì báo lỗi **thay vì đoán quyền** — an toàn hơn trả lời sai phạm vi → backend làm org-service bền hơn; hành trình trọn vẹn trên bản thật đã đạt 68/69 API, 18/18 giao diện |

## Một câu kết

> *"Phần RAG của SFLOW không tin mô hình: quyền được lọc trong SQL trước khi xếp hạng, cô lập nằm ở cấu trúc CSDL, và mọi câu trả lời từ tài liệu đều phải có nguồn hợp lệ — ép bằng mã, có kiểm thử."*
