# Bộ tài liệu học bảo vệ — RAG của SFLOW

> Phạm vi: `sflow-rag/` (Python 3.13, FastAPI, psycopg 3, pgvector, Gemini) và phần giao diện trợ lý trong `sflow-frontend/`. Số liệu trong mã đo ngày **30/11/2026**; số đánh giá lấy từ [eval/results/](../../../sflow-rag/eval/results) kèm ngày đo. **Mã là nguồn sự thật** — chỗ tài liệu `docs/` lệch mã được ghi ở mục 3.
>
> Đi cùng: [bộ frontend](../frontend/00-muc-luc.md) · [Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md) · [**Tóm tắt 1 trang**](00-tom-tat-1-trang.md) (đọc trước khi vào phòng).

## 1. Lộ trình học

Tổng thời gian ước tính: **khoảng 20–24 giờ**, chia 4 chặng. Chương **in đậm** là chương phải nắm chắc.

```mermaid
flowchart LR
    S1["Chặng 1 — Nền (4 giờ)<br/>01 · 02 · 03"] --> S2["Chặng 2 — Cô lập & nạp tài liệu (6 giờ)<br/>04 · 05 · 06 · 07"]
    S2 --> S3["Chặng 3 — Hỏi đáp có kiểm soát (7 giờ)<br/>08 · 09 · 10 · 11 · 12 · 13 · 14"]
    S3 --> S4["Chặng 4 — Chứng minh & bảo vệ (6 giờ)<br/>15 → 22 · Hành trình FE ↔ RAG"]
```

| Chương | Nội dung | Thời gian | Mức |
|---|---|---|---|
| [01](01-rag-tu-con-so-0.md) | **RAG từ con số 0**: ảo giác, véc-tơ nhúng, cô-sin tính tay, chia đoạn, top-k, HNSW, trích dẫn, gọi hàm, RAG so với fine-tune | 2 giờ | **Bắt buộc** |
| [02](02-vi-tri-rag-service.md) | **Vị trí `rag-service`**: 6 service, vì sao Python, ba bí mật dùng chung, hai kiểu gọi nội bộ, BE giả lập | 1 giờ | **Bắt buộc** |
| [03](03-kien-truc-ma-nguon.md) | Kiến trúc mã: 16 gói, 12 tầng + 5 luật import, chuỗi kiểm mỗi yêu cầu, mã tương quan | 1 giờ | Cao |
| [04](04-co-lap-da-tenant.md) | **Cô lập đa tenant**: silo, bể kết nối mỗi doanh nghiệp, mã tenant từ JWT, `search()` không tham số tenant, canary 1.000 lượt | 2 giờ | **Bắt buộc — quan trọng nhất** |
| [05](05-boc-tach-va-chia-doan.md) | Bóc tách và chia đoạn: kiểm tệp theo nội dung, ngăn xếp tiêu đề, chồng lấn, gắn cờ câu ra lệnh | 1,5 giờ | Cao |
| [06](06-pipeline-danh-chi-muc.md) | Quy trình đánh chỉ mục: 5 giai đoạn, hàng đợi `SKIP LOCKED`, thử lại, hết hạn mức ngày, kích hoạt một giao dịch | 1,5 giờ | Cao |
| [07](07-luu-tru-vec-to-pgvector.md) | Lưu trữ véc-tơ: 7 bảng, `vector(768)`, HNSW, quét lặp, vì sao không Qdrant | 1,5 giờ | **Bắt buộc** |
| [08](08-phan-quyen-o-tang-truy-xuat.md) | **Phân quyền ở tầng truy xuất**: lọc trong câu xếp hạng, `AuthorizedChunk` + dấu niêm phong, từ chối thống nhất | 1,5 giờ | **Bắt buộc** |
| [09](09-luong-hoi-dap-dau-cuoi.md) | **Luồng hỏi đáp đầu–cuối**: lần theo `ask()`, giữ chỗ / hoàn lượt, gọi hàm ≤ 2 vòng, hậu kiểm trích dẫn | 2 giờ | **Bắt buộc** |
| [10](10-prompt-va-chong-injection.md) | **Lời nhắc và chống tiêm lệnh**: 7 quy tắc, 6 lớp, 5 tài liệu độc thật | 1,5 giờ | **Bắt buộc** |
| [11](11-mo-hinh-va-khoa.md) | Mô hình và khoá: Flash-Lite, `gemini-embedding-2` tiền tố tác vụ, phân loại lỗi, AES-256-GCM, không lùi khoá | 1 giờ | Cao |
| [12](12-han-muc-va-do-luong.md) | Hạn mức và đo lường: 5 loại hạn mức, chặn theo giờ Gemini hẹn, nhật ký lượt gọi | 45 phút | Trung bình – cao |
| [13](13-bao-mat-service.md) | Bảo mật service: JWT, chuỗi kiểm, mã nội bộ, đầu vào, nhật ký | 45 phút | Cao |
| [14](14-tai-lieu-lien-quan.md) | Tài liệu liên quan khi soạn / xem đơn | 30 phút | Trung bình |
| [15](15-danh-gia-chat-luong.md) | **Đánh giá chất lượng**: bộ câu hỏi vàng, Hit@k, MRR, quét ngưỡng, so sánh bộ nhúng | 2 giờ | **Bắt buộc** |
| [16](16-kiem-thu.md) | Kiểm thử: 863 ca, một ca mẫu mỗi loại | 1 giờ | Cao |
| [17](17-trien-khai.md) | Triển khai: Dockerfile hai tầng, K3s một bản sao | 45 phút | Trung bình |
| [18](18-noi-fe-voi-rag.md) | Nối giao diện với RAG (phía máy chủ) | 30 phút | Trung bình |
| [Hành trình](../hanh-trinh-fe-rag.md) | **Hành trình FE ↔ RAG**: một câu hỏi, một lần tải tài liệu, lỗi ở chặng nào thấy gì | 45 phút | **Bắt buộc** |
| [19](19-kich-ban-demo.md) | **Kịch bản demo** 5 cảnh + dự phòng | 1 giờ tập | **Bắt buộc** |
| [20](20-ngan-hang-cau-hoi.md) | **Ngân hàng 70 câu hỏi** hội đồng (có câu bẫy, so sánh, "nếu … thì sao") | 2 giờ ôn | **Bắt buộc** |
| [21](21-gioi-han-va-huong-phat-trien.md) | **Giới hạn và hướng phát triển**, cách trả lời điểm yếu | 45 phút | **Bắt buộc** |
| [22](22-thuat-ngu-checklist-trac-nghiem.md) | Thuật ngữ, checklist tự kiểm, 20 câu trắc nghiệm | 1 giờ | Tự kiểm cuối |

**Ôn nước rút (1 ngày trước bảo vệ):**
1. đọc [Tóm tắt 1 trang](00-tom-tat-1-trang.md);
2. đọc khối ⚡ *Đọc nhanh* đầu mọi chương;
3. làm 20 câu trắc nghiệm chương 22 (che đáp án);
4. đọc chương 21;
5. tập demo chương 19 hai lần;
6. ôn 7 câu "phải trôi nhất" + các câu ⭐ của chương 20.

**Mỗi chương** theo khuôn: ⚡ Đọc nhanh (cũng là các ý chính để nói khi thuyết trình) · 📘 Kiến thức nền · 🔧 Trong SFLOW · ⚖️ Vì sao chọn & phương án đã loại · ❓ Hội đồng có thể hỏi · 📂 Nguồn trong code. Các chương demo, giới hạn và ngân hàng câu hỏi có thêm mục 📝 *ý phải nói*.

**Ký hiệu trong bài:**
- `> 💡 Ví dụ:` — tình huống cụ thể, thường là thứ thấy được khi demo.
- `> 🔗 Phía backend:` — service Java nào tham gia ở bước này, làm gì.
- `📂 Xem code:` — liên kết bấm được tới tệp / thư mục mã (mở trong VS Code).
- Mã tài liệu đặt **sau** lời giải nghĩa, trong ngoặc: *mỗi doanh nghiệp một CSDL (ADR-01)*, *câu từ chối chuẩn (MSG-123)* — để tra khi hội đồng hỏi theo mã.
- ✅ chạy thật (Gemini thật hoặc trên `sflow.io.vn`) · 🧪 chạy với BE giả lập · ⚠️ chưa xác minh.

## 2. Số liệu chuẩn (tra bảng này, đừng nhớ từ trí nhớ)

**Tham số trong mã:**

| Hạng mục | Giá trị |
|---|---|
| Ngưỡng có căn cứ | **Gemini 0,75**; bộ giả 0,05 |
| top-k / ứng viên | 5 / 20 |
| Tìm kết hợp từ khoá | tắt; RRF k = 60 |
| HNSW | `m` 16 / `ef_construction` 64 (mặc định); `ef_search = 100`; quét lặp `relaxed_order` |
| Véc-tơ / phiên bản chỉ mục | 768 chiều / `gemini-embedding-2@768/c1` |
| Đoạn | 1.536 ký tự (≈ 512 token), chồng lấn ≤ 150, bảng ≤ 20 dòng |
| Tệp | 20 MB; PDF ≤ 300 trang; bảng tính ≤ 10.000 dòng; bản quét < 32 ký tự / trang có ảnh |
| Hàng đợi | 3 lần thử; chờ 1 rồi 5 phút; lùi 2, 4 s khi chạm hạn mức phút; hết hạn mức ngày thì chờ giờ hẹn (1–25 giờ), không tính lần thử; 2 luồng; quét 2 phút; bỏ dở sau 15 phút |
| Hỏi đáp | câu hỏi 3–2.000 ký tự; 6 tin lịch sử ≤ 1.500 ký tự; ≤ 2 vòng × 2 hàm; ≤ 800 token ra; nhiệt độ 0,2; chờ 20 s |
| Bộ đệm | hồ sơ quyền 30 s; thông số doanh nghiệp 300 s; khoá riêng 30 s; véc-tơ tài liệu liên quan 1 ngày |
| Hạn mức | trần ngày 800 (số tạm); 90 đoạn nhúng / phút; giữ chỗ 2 lượt / câu |
| Bể kết nối | **2** mỗi doanh nghiệp; đóng sau 30 phút rảnh |
| Gói mẫu | Cơ bản tắt trợ lý · Nâng cao 500 lượt / 5.000 đoạn · Doanh nghiệp 2.000 lượt / 20.000 đoạn |
| Kiểm thử | **863 ca**: unit 662 · integration 136 · contract 49 · isolation 16 |
| Mã nguồn | 16 gói; 12 tầng + 5 luật import |

**Số đánh giá** (Gemini thật, 68 câu, ngưỡng 0,75, đo lại 28/11/2026 trên mã hiện hành):

| Chỉ số | Giá trị |
|---|---|
| Hit@1 / Hit@5 / MRR | **0,961 / 0,961 / 0,967** (HNSW = quét tuần tự) |
| Đoạn rò ngoài phạm vi / chéo doanh nghiệp (top-20) | **0** |
| Từ chối đúng (17 câu) | **100 %** |
| Câu có đáp án được trả lời kèm nguồn | **93,2 %** |
| Đoạn được trích chứa đáp án | **100 %** |
| p95 mỗi câu | **5,21 s** và **1,51 s** (hai lượt); một lượt 23/11 cùng mã 11,15 s |
| Token trung bình / lớn nhất | ≈ 1.754 / 2.545 |
| Mô hình chấm "đúng đủ ý" | 77,3 % (chạy thử) |
| bge-m3 / bộ giả: Hit@5 | 0,922 / 0,922 |
| Truy xuất 20.000 đoạn p95 | 58,3 ms (thấy hết) · 39,7 ms (phạm vi hẹp) |
| Gemini gói miễn phí | Flash-Lite 15 lượt / phút; nhúng 100 lượt / phút, mỗi đoạn một lượt |
| Canary | 1.000 lượt, 0 rò |

## 3. Chỗ tài liệu `docs/` lệch mã — chỉ giữ chỗ hội đồng có thể hỏi

| Tài liệu nói | Mã làm | Chương |
|---|---|---|
| Ngưỡng Gemini **0,70** (tài liệu đánh giá, quyết định RAG) | **0,75** — đo lại sau khi sửa cách gửi loại tác vụ | 15 |
| Nhúng gửi trường `task_type` | Với `gemini-embedding-2`: **tiền tố trong chữ** (`title: … \| text: …`) | 11 |
| Cổng `VectorStorePort` / lớp `PgVectorStore` | Một hàm `search()` ở mức mô-đun — cùng ý "một cửa, không tham số tenant" | 04 |
| Tám service, có `platform-service` | **Sáu** service; phần nền tảng nằm ở org-service | 02 |
| Đặt `enable_seqscan = off` cho người quản lý kho | Không có trong mã — kết quả vẫn đúng, chỉ có thể chậm hơn (~82 ms) | 07 |
| Tên gói: Tiêu chuẩn / Chuyên nghiệp / Doanh nghiệp | Dữ liệu mẫu của BE giả lập trong `sflow-rag` gọi là Cơ bản / Nâng cao / Doanh nghiệp (dữ liệu giả của giao diện dùng đúng tên tài liệu) | 12 |

## 4. Mục còn mở / chưa xác minh (30/11/2026)

| Mục | Chương |
|---|---|
| Nguyên nhân p95 dao động 1,5 → 11 s giữa các lượt cùng mã — suy ra do dịch vụ Gemini, chưa có số đo từng bước để chứng minh | 09, 15, 21 |
| Hạn mức **ngày** của gói miễn phí chưa đo chính xác; 800 là số tạm (đã có lớp chặn theo giờ Gemini hẹn làm lưới an toàn) | 11, 12 |
| Kết luận "đạt hết" ca tiêm lệnh dựa vào lệnh chạy không báo ca trượt — tệp kết quả không in số ca đạt | 10 |
| Bộ contract chưa chạy trực tiếp với service Java trong cụm (máy phát triển không có quyền nối vào cụm); với BE giả lập 49/49 đạt | 16 |
| Trợ lý trả 500 trong lúc org-service ngừng ngắn (phải hỏi org-service hồ sơ quyền) — lỗi vận hành phía backend (BE-106), gặp hai lần ngày 30/11/2026 | 02, 17, 21 |
| Độ bám nguồn chưa có người chấm đối chứng | 15, 21 |
