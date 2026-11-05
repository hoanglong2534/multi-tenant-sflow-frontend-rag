# TÀI LIỆU QUYẾT ĐỊNH KIẾN TRÚC RAG

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Quyết định kiến trúc RAG (RAG Architecture Decisions) — RAD-MTA-01 |
| **Phiên bản** | v1.1 |
| **Ngày** | 05/11/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Mười bốn quyết định kiến trúc cho phần truy xuất tăng cường sinh (RAG) của phân hệ I — trợ lý ảo, MOD-11, chạy ở `rag-service`. Tài liệu chốt *chọn gì, vì sao, phải gánh hệ quả gì*. Cột, điểm cuối, màn hình cụ thể thuộc `06`, `07`, `02`; tài liệu này ghi lý do và nơi mỗi quyết định đã được tiếp nhận (§10).
>
> **Cách đọc.** Mỗi quyết định có sáu phần: bối cảnh · phương án đã xét · quyết định · lý do · hệ quả phải gánh · căn cứ. Mã `RAD-xx` chỉ dùng trong tài liệu này; trong bộ tài liệu chính, mỗi quyết định mang mã chính thức `CH-xx` ở `01` §11 và `ADR-xx` ở `03` §6 — bảng đối chiếu ở §10.

---

## MỤC LỤC

1. [Mục đích và hiệu lực](#1-mục-đích-và-hiệu-lực)
2. [Hiện trạng](#2-hiện-trạng)
3. [Căn cứ tra cứu](#3-căn-cứ-tra-cứu)
4. [Mười bốn quyết định](#4-mười-bốn-quyết-định)
   - [RAD-01 — Phạm vi và mức ưu tiên](#rad-01--phạm-vi-và-mức-ưu-tiên)
   - [RAD-02 — Nơi hiện thực](#rad-02--nơi-hiện-thực)
   - [RAD-03 — Cô lập dữ liệu ở tầng véc-tơ](#rad-03--cô-lập-dữ-liệu-ở-tầng-véc-tơ)
   - [RAD-04 — Kho véc-tơ](#rad-04--kho-véc-tơ)
   - [RAD-05 — Mô hình nhúng và mô hình trả lời](#rad-05--mô-hình-nhúng-và-mô-hình-trả-lời)
   - [RAD-06 — Bóc tách và chia đoạn](#rad-06--bóc-tách-và-chia-đoạn)
   - [RAD-07 — Pipeline đánh chỉ mục](#rad-07--pipeline-đánh-chỉ-mục)
   - [RAD-08 — Phân quyền ở tầng truy xuất](#rad-08--phân-quyền-ở-tầng-truy-xuất)
   - [RAD-09 — Luồng truy vấn](#rad-09--luồng-truy-vấn)
   - [RAD-10 — Chống prompt injection](#rad-10--chống-prompt-injection)
   - [RAD-11 — Hạn mức và đo lường theo tenant](#rad-11--hạn-mức-và-đo-lường-theo-tenant)
   - [RAD-12 — Đánh giá chất lượng RAG](#rad-12--đánh-giá-chất-lượng-rag)
   - [RAD-13 — Sao lưu phục hồi và xoá tenant](#rad-13--sao-lưu-phục-hồi-và-xoá-tenant)
   - [RAD-14 — Gợi ý tài liệu ở bước quy trình](#rad-14--gợi-ý-tài-liệu-ở-bước-quy-trình)
5. [Phạm vi theo MoSCoW](#5-phạm-vi-theo-moscow)
6. [Đối chiếu với dự án EDURAG](#6-đối-chiếu-với-dự-án-edurag)
7. [Bảo vệ đồ án](#7-bảo-vệ-đồ-án)
8. [Giới hạn đã biết](#8-giới-hạn-đã-biết)
9. [Xác minh ở đầu giai đoạn trợ lý ảo](#9-xác-minh-ở-đầu-giai-đoạn-trợ-lý-ảo)
10. [Nơi các quyết định đã được tiếp nhận](#10-nơi-các-quyết-định-đã-được-tiếp-nhận)
11. [Nguồn tham khảo](#11-nguồn-tham-khảo)

---

# 1. MỤC ĐÍCH VÀ HIỆU LỰC

Đề tài mang tên *"Nền tảng SaaS Multi-tenant tích hợp RAG"*, nhưng bộ tài liệu v1.0 xếp toàn bộ phân hệ I ở mức ưu tiên **C**, Giai đoạn 4, và ghi rõ đây là phần **cắt đầu tiên** khi thiếu thời gian. Tài liệu này đưa RAG thành trục thứ hai của đề tài, đứng cạnh cơ chế đa người thuê, mà không phá bất biến nào của kiến trúc.

**Hiệu lực.** Từ bản này, các quyết định đã được tiếp nhận vào `01` → `07`, `11` (§10). Ở mọi điểm về *cột, điểm cuối, màn hình, mã* thì **tài liệu chính là nguồn chân lý**; tài liệu này giữ **lý do** và các phương án đã loại, để trả lời câu hỏi *"vì sao"* khi bảo vệ.

**Hai thay đổi lớn so với bản 13/10/2026.** Ngày 15/10/2026 nhóm chốt hạ tầng chạy thật theo `12`: **tám service** trên cụm K3s, **PostgreSQL 18** (CloudNativePG, có sẵn `pgvector`), Redis, Redpanda. Hai quyết định đổi theo:
- **Kho véc-tơ** chuyển từ Qdrant sang **pgvector ngay trong Tenant DB** (RAD-04) — kéo theo RAD-03, RAD-07, RAD-08, RAD-13 gọn hơn, vì véc-tơ và dữ liệu quan hệ nay nằm chung một cơ sở dữ liệu, chung giao dịch.
- **Nơi chạy** chuyển từ gói `module/i_assistant/` của một ứng dụng sang **`rag-service`** cổng 8086 (RAD-02, `05` §9.1).

Ngày 28/10/2026, thêm một thay đổi: `rag-service` viết bằng **Python** và lấy dữ liệu của module khác **qua API** thay vì đọc thẳng bảng (RAD-02). RAD-03, RAD-06, RAD-07, RAD-08, RAD-11, RAD-13 sửa theo.

**Nguyên tắc không đổi.** Mọi quyết định dưới đây tôn trọng các bất biến đã chốt:
- Mỗi tenant một cơ sở dữ liệu; không bảng Tenant DB nào có cột `tenant_id`.
- Mã tenant chỉ lấy từ JWT claim `tenant`.
- Không điểm cuối phạm vi tenant nào ghi vào Master DB, trừ hai ngoại lệ của `BR-88`.
- Ngân sách hạ tầng 0đ (`RB-03`).

---

# 2. HIỆN TRẠNG

**Bản v1.0 của bộ tài liệu có:** 6 FR (FR-68 → FR-73) ở mức C · 6 BR (BR-75 → BR-80) · 19 điểm cuối EP-11-01 → EP-11-19 · 3 bảng `knowledge_documents`, `chat_sessions`, `chat_messages` · cổng `VectorStorePort` · kho véc-tơ Qdrant có ngưỡng chuyển sang MySQL.

**Khoảng trống của v1.0 và cách đã lấp:**

| # | Khoảng trống | Đã lấp bằng |
|---|---|---|
| 1 | Ưu tiên **C**, xếp cuối, là phần cắt đầu tiên | RAD-01 — lõi RAG lên **M**, làm ở Giai đoạn 3 |
| 2 | `04` §6.2.9 lọc phạm vi tài liệu **sau** khi tìm véc-tơ → top-k bị đoạn cấm chiếm chỗ | RAD-08 — lọc ngay trong câu truy vấn |
| 3 | Chưa chọn mô hình nhúng, cách chia đoạn, ngưỡng từ chối | RAD-05, RAD-06, RAD-09 |
| 4 | Pipeline đánh chỉ mục không thử lại, không lũy đẳng, không lưu phiên bản mô hình | RAD-07 |
| 5 | Chưa có biện pháp chống prompt injection gián tiếp | RAD-10 |
| 6 | Chưa có cách đo chất lượng | RAD-12 |
| 7 | Hạn mức chỉ tính lượt hỏi | RAD-11 — thêm trần số đoạn, trần ngày toàn nền tảng, đo token |

**Sau khi tiếp nhận:** 12 FR (FR-68 → FR-73, FR-81 → FR-86) · 17 BR (BR-75 → BR-80, BR-89 → BR-99) · 10 NFR (NFR-54 → NFR-63) · 24 điểm cuối EP-11-01 → EP-11-24 · **7 bảng** Tenant DB của MOD-11 · 3 màn hình mới SCR-67, SCR-68, SCR-69 cùng popup SCR-64-M1.

**Quy mô thiết kế.** `01` NFR-08 yêu cầu Hệ thống phục vụ được **ít nhất 10 tenant** đồng thời — mức phải chứng minh khi đo tải, **không phải trần**. Quy mô tri thức cam kết đo là 2 tenant có trợ lý × tới **20.000 đoạn** mỗi tenant (`01` NFR-55, NFR-62).

---

# 3. CĂN CỨ TRA CỨU

Tra cứu ngày 13/10/2026; C5, C6, C12, C14 tra lại ngày 21/10/2026. Cột *Độ tin cậy* phân biệt nguồn chính thức với số liệu do bên thứ ba đo. Danh sách liên kết ở §11.

| # | Căn cứ | Nguồn | Độ tin cậy |
|---|---|---|---|
| C1 | Hạn mức miễn phí của Gemini API, đo ngày 02/09/2026 trên project mới chưa gắn thanh toán: Flash **5 lượt/phút, 20 lượt/ngày** · Flash-Lite **15 lượt/phút, 500 lượt/ngày** · `gemini-embedding-2` **100 lượt/phút, 1.000 lượt/ngày**. Hạn mức tính **theo project, không theo khoá**. Google không còn công bố bảng hạn mức miễn phí, chỉ hiện trong AI Studio, và ghi rõ không bảo đảm | Bài đo của aiplug.work; hướng dẫn của memetik | Bên thứ ba đo thực tế |
| C2 | `gemini-embedding-2` là bản ổn định, cập nhật 04/2026. Đầu vào tối đa **8.192 token**. Số chiều chọn được **128 → 3.072**, khuyến nghị 768, 1.536, 3.072 | Trang mô hình Gemini Embedding 2 | Chính thức |
| C3 | `gemini-embedding-001` *(mô hình EDURAG dùng)* có ngày tắt sớm nhất **14/05/2028**; Google khuyến nghị chuyển sang `gemini-embedding-2` | Trang ngừng hỗ trợ Gemini API | Chính thức |
| C4 | Với dịch vụ không trả phí, Google có thể dùng nội dung gửi lên và câu trả lời để cải tiến sản phẩm; người duyệt có thể đọc. Gói trả phí thì không | Điều khoản bổ sung của Gemini API; tài liệu thanh toán | Chính thức |
| C5 | **pgvector 0.8:** chỉ mục HNSW cho kiểu `vector` tới **2.000 chiều**; khoảng cách cô-sin là toán tử `<=>`, lớp toán tử `vector_cosine_ops`. Bộ lọc `WHERE` áp **sau** khi quét chỉ mục — từ 0.8.0 có **quét lặp** `hnsw.iterative_scan = strict_order \| relaxed_order` để quét tiếp tới khi đủ dòng khớp bộ lọc, trần `hnsw.max_scan_tuples` mặc định 20.000. `hnsw.ef_search` mặc định 40 | README của pgvector | Chính thức |
| C6 | Cụm CloudNativePG của nhóm chạy **PostgreSQL 18 + pgvector 0.8.6**, bản chính + bản sao, độ trễ sao chép 0 giây | `12` §6.2 | Đo thực tế của nhóm |
| C7 | PostgreSQL có tìm kiếm toàn văn sẵn (`tsvector`, chỉ mục GIN, `ts_rank_cd`). **Không có từ điển tiếng Việt** — dùng cấu hình `simple` (tách theo khoảng trắng, tức theo âm tiết), bỏ dấu bằng mô-đun `unaccent` | Tài liệu PostgreSQL | Chính thức; chất lượng với tiếng Việt chưa đo (§9) |
| C8 | VN-MTEB *(bộ đo nhúng tiếng Việt, EACL 2026)*, điểm truy xuất trung bình 15 tập: gte-Qwen2-7B 46,05 · m-e5-large-instruct 40,88 · bge-m3 39,84 · m-e5-small 34,12. **Không đo mô hình API nào, kể cả Gemini** | Bài báo VN-MTEB | Bài báo bình duyệt |
| C9 | Lọc quyền **trước** khi xếp hạng là khuyến nghị phổ biến; lọc sau làm hụt kết quả và rò rỉ khi sót một đường mã. OWASP xếp kho véc-tơ cần nhận biết quyền vào nhóm LLM08 | OWASP Top 10 for LLM 2025; các bài thực hành | Đồng thuận thực hành |
| C10 | *Spotlighting* — bọc ranh giới hoặc đánh dấu văn bản không tin cậy — giảm tỉ lệ tấn công injection gián tiếp từ trên 50% xuống dưới 2% trong thí nghiệm với các mô hình GPT | Hines và cộng sự, Microsoft, 2024 | Bài báo |
| C11 | Hệ tác tử nên bị ràng buộc sao cho đầu vào không tin cậy **không kích hoạt được hành động hệ trọng**; kiểm soát an ninh phải nằm ngoài mô hình | *Design Patterns for Securing LLM Agents against Prompt Injections*, 2025 | Bài báo |
| C12 | **Spring AI 2.0 GA ngày 12/06/2026**, nhắm Spring Boot 4.0/4.1 và Spring Framework 7; nâng từ 1.1 là thay đổi phá vỡ *(đổi tên mô-đun, dời lớp, đổi advisor)*. Google có SDK chính thức cho Java (`com.google.genai:google-genai`) và cho Python (`google-genai`, giấy phép Apache-2.0), cả hai có nhúng và gọi hàm | Blog Spring; Maven Central; kho `googleapis/python-genai` | Chính thức |
| C13 | Giá gói trả phí theo bảng tổng hợp tháng 9–10/2026: 3.5 Flash $1,50 vào / $9,00 ra mỗi 1 triệu token · 3.5 Flash-Lite $0,30 / $2,50 · `gemini-embedding-2` $0,20 mỗi 1 triệu token văn bản | Các trang tổng hợp giá | Bên thứ ba |
| C14 | `com.pgvector:pgvector` 0.1.6 — thư viện Java chính thức của pgvector, đăng ký kiểu `vector` cho JDBC và Spring JDBC; giấy phép MIT | Kho pgvector-java; Maven Central | Chính thức |
| C15 | `pgvector` cho Python — thư viện chính thức của pgvector, `register_vector` đăng ký kiểu `vector` cho psycopg 3 (cả kết nối đồng bộ và bất đồng bộ); giấy phép MIT | Kho pgvector-python | Chính thức |

---

# 4. MƯỜI BỐN QUYẾT ĐỊNH

## RAD-01 — Phạm vi và mức ưu tiên

**Bối cảnh.** Phân hệ I ở mức C và xếp Giai đoạn 4 (`01` Phụ lục C.1, C.2 bản v1.0). Nhóm 2 người, ngân sách 0đ. `01` §1.4 đặt trọng tâm học thuật ở cơ chế đa người thuê; tên đề tài thêm RAG làm trục thứ hai.

**Phương án đã xét.**

| Phương án | Đánh giá |
|---|---|
| Giữ mức C | Rẻ nhất, nhưng tên đề tài thành lời hứa không giữ |
| **Nâng lõi RAG lên M, thêm đánh giá và gợi ý tài liệu** | Vừa sức nếu cắt bớt hai FR mức C khác; RAG có số đo để bảo vệ |
| Mở rộng kiểu tác tử: trích xuất dữ liệu điền form, tóm tắt, rerank | Đụng lõi mẫu đơn động; quá sức nhóm |

**Quyết định.**

| Hạng mục | Mức |
|---|---|
| FR-68 tài liệu tri thức · FR-69 phân quyền tài liệu · FR-71 hỏi đáp có trích dẫn · FR-86 đánh chỉ mục chạy nền | **M** |
| FR-70 khoá riêng · FR-72 bốn hàm tra cứu · FR-73 đánh giá · FR-81 gợi ý tài liệu ở bước quy trình · FR-82 tải nhiều tệp · FR-83 theo dõi xử lý · FR-84 lịch sử hỏi đáp · FR-85 mức dùng trợ lý | **S** |
| FR-41 sơ đồ quy trình tự sinh · FR-66 | Giữ **C**, là **phần cắt đầu tiên** thay vai trò cũ của phân hệ I trong `RR-14` |

- **Lộ trình:** phân hệ I làm ngay sau Giai đoạn 2 — **đổi chỗ Giai đoạn 3 và Giai đoạn 4** trong `01` C.2. Giai đoạn 3 là *Trợ lý ảo*; Giai đoạn 4 là *Thương mại và báo cáo*, kèm đo tải k6.
- FR-41 và FR-66 chỉ chuyển sang danh mục ngoài phạm vi (`OS-xx`) khi tiến độ thật sự buộc phải cắt.

**Lý do.**
- Không có RAG chạy được thì tên đề tài không đứng vững.
- Bộ đánh giá phải ở mức M: thiếu số đo thì mọi khẳng định về chất lượng chỉ là giai thoại. FR-73 *(thích / không thích)* là phản hồi trực tuyến, không thay được bộ câu hỏi kiểm thử.
- FR-81 là cầu nối duy nhất giữa RAG và *"số hóa quy trình nghiệp vụ"* trong tên đề tài, và gần như không tốn lượt gọi mô hình.

**Hệ quả phải gánh.** Phần Must của RAG khoảng 19–23 ngày-người (§5). `RR-14` đổi nghĩa. Nguyên tắc không cắt FR nhóm cô lập dữ liệu (`01` C.1) giữ nguyên.

**Căn cứ.** `01` §1.4, Phụ lục C.1, C.2; `03` RR-14.

## RAD-02 — Nơi hiện thực

**Bối cảnh.**
- EDURAG, dự án RAG trước của nhóm, tách phần RAG thành một dịch vụ Python (FastAPI + LlamaIndex) đứng sau lõi Node.js.
- SFLOW có tám service (`05` §9.1); MOD-11 chạy ở **`rag-service`**; bảy service còn lại viết bằng Java Spring Boot 4.1.
- Bản 21/10/2026 chọn Java và cho `rag-service` **đọc thẳng** bảng của MOD-08, MOD-05 trên cùng Tenant DB (`05` §9.3).
- Ngày 28/10/2026, đối chiếu với mã backend đã dựng: bảng thật của các service Java **khác `06` ở nhiều cột** — tên cột trưởng đơn vị, cách lưu quyền của vai trò, thiếu bảng vai trò mặc định theo chức danh, tên cột người gửi đơn. Đọc thẳng bảng thì mỗi lần bên kia đổi lược đồ phải viết lại câu truy vấn. Hợp đồng chắc chắn được giữ là **API `07`**, vì giao diện cũng gọi chính nó.

**Phương án đã xét.**

| Phương án | Ưu | Nhược |
|---|---|---|
| **Python, chính là `rag-service`, lấy dữ liệu module khác qua API** | Tự kiểm mã thông báo, tự kết nối Tenant DB — không truyền mã tenant qua mạng ở mỗi câu hỏi; không phụ thuộc lược đồ bảng của service khác, nối với service Java thật chỉ đổi đường dẫn; dùng lại thiết kế và bài học của EDURAG; thực nghiệm (bge-m3, chấm độ bám nguồn) chạy cùng ngôn ngữ | Hai ngôn ngữ ở backend; service Java phải làm thêm khoảng mười điểm cuối nội bộ nhỏ; hợp đồng lệch chỉ lộ lúc chạy (`03` RR-20) |
| Java trong `rag-service`, đọc thẳng bảng module khác *(bản 21/10)* | Một ngôn ngữ; dùng chung `TenantContext` và bộ định tuyến của `libs/common` | Gắn vào lược đồ bảng của service khác — đã lệch `06`; không dùng lại được mã Python của EDURAG; tự viết bộ chia đoạn |
| Dịch vụ Python đứng sau một service Java, như EDURAG | Dùng lại mã và 120 ca kiểm thử đã có | Mỗi câu hỏi phải truyền mã tenant, phạm vi quyền, khoá riêng qua mạng; định tuyến tới Tenant DB lần nữa; thêm một tiến trình |
| Python + LangChain hoặc LlamaIndex | Có sẵn bộ chia đoạn, kho véc-tơ pgvector, nhiều mã mẫu | Lớp trừu tượng che phần ghép prompt và bộ lọc — đúng phần đồ án phải trình bày; kho véc-tơ dựng sẵn giả định một bảng chung có cột siêu dữ liệu, không khớp lược đồ có `knowledge_files` và phạm vi đọc nối từ `knowledge_documents` |
| Java + LangChain4j | Có sẵn bộ chia đoạn, kho véc-tơ pgvector, mô hình | Phát hành dày; lớp trừu tượng che prompt và bộ lọc, khó chứng minh luồng lọc quyền |
| Java + Spring AI 2.0 | Đã GA, hợp Spring Boot 4 (C12) | `PgVectorStore` dùng **một bảng véc-tơ chung có cột siêu dữ liệu JSON**, lọc bằng biểu thức của framework — không khớp lược đồ phạm vi đọc; mới qua một đợt thay đổi phá vỡ; che phần ghép prompt |

**Quyết định.** Viết bằng **Python 3.13 + FastAPI** trong `rag-service`; mã nguồn ở thư mục `sflow-rag/` (`11` §4.8).
- **Ranh giới dữ liệu:** `rag-service` chỉ sở hữu 7 bảng tri thức, thư mục tệp tri thức và khoá Redis của mình. Mọi dữ liệu khác lấy qua API:
  - **đơn, mẫu đơn:** API công khai `07`, gửi kèm mã thông báo của người hỏi — service chủ tự kiểm quyền và phạm vi;
  - **hồ sơ quyền** (chuỗi đơn vị, vai trò, quyền), **thông số kết nối Tenant DB**, **hạn mức gói**, **bộ đếm lượt dùng**, **khoá riêng**, **nhật ký**: điểm cuối nội bộ đặc tả ở `rag-service-contract.md`.
- **Phụ thuộc chính:**
  - `google-genai` — SDK Python chính thức của Google (C12), sinh véc-tơ nhúng, sinh câu trả lời có gọi hàm;
  - `psycopg` 3 + `pgvector` (C15) — đăng ký kiểu `vector`; SQL viết tay, không ORM;
  - pypdf, python-docx, openpyxl — bóc tách (`03` §3.2.1);
  - httpx — gọi service khác;
  - PyJWT, cryptography — cùng khoá ký mã thông báo và cùng định dạng mã hoá với các service Java.
- Không dùng LangChain, LlamaIndex, Spring AI.

**Giữ thiết kế của EDURAG, viết lại theo ranh giới mới:**

| EDURAG | SFLOW (`11` §4.8) | Giữ lại |
|---|---|---|
| `parser.py` | `ingestion/extract/` | Nhận dạng tiêu đề; luật phát hiện trang quét |
| `ingestion.py` | `ingestion/pipeline.py`, `ingestion/chunker.py` | Cách chia đoạn; giao thức chỉ bật đoạn sau khi lưu xong |
| `llm_setup.py` | `llm/` | Mô hình chọn qua cấu hình; temperature thấp |
| `rag_engine.py` | `retrieval/`, `chat/` | Top-k, ngưỡng, lịch sử 6 tin, hậu kiểm `[n]` |
| Gọi `qdrant-client` | `vectorstore/pg_vector_store.py` | Bộ lọc trong câu truy vấn |

**Lý do.**
- Cô lập vẫn chứng minh bằng chính cơ sở dữ liệu của tenant (RAD-03): `rag-service` kết nối đúng Tenant DB theo mã tenant trong mã thông báo, không cần chung mã với service Java.
- Bốn hàm tra cứu đơn gọi API đơn bằng quyền của người hỏi, nên `BR-75`, `BR-76` do chính service chủ ép — không phải viết lại luật phạm vi xem đơn lần thứ hai.
- Các lớp tự viết (`AuthorizedChunk`, hậu kiểm trích dẫn, 4 hàm tra cứu) chính là nội dung đồ án, không nên ẩn sau framework.
- SDK chính thức đủ cho hai việc cần dùng (nhúng, sinh có gọi hàm); không cần lớp trừu tượng đa nhà cung cấp.

**Hệ quả phải gánh.**
- Hai ngôn ngữ ở backend; hợp đồng giữ bằng `rag-service-contract.md`, một BE giả lập và bộ kiểm hợp đồng (`03` RR-20).
- Mỗi câu hỏi thêm một lời gọi lấy hồ sơ quyền, đệm 30 giây — gỡ vai trò có hiệu lực ở trợ lý chậm tối đa 30 giây.
- 7 bảng tri thức không có khoá ngoại sang bảng của service khác; `rag-service` tự chạy migration cho chúng.
- Tự viết bộ chia đoạn; đổi nhà cung cấp mô hình phải sửa `llm/`.

**Căn cứ.** C12, C15; `03` ADR-25, RR-20; `05` §9.1 → §9.3; `11` §4.8; `rag-service-contract.md`.

## RAD-03 — Cô lập dữ liệu ở tầng véc-tơ

**Bối cảnh.** `BR-78` buộc truy vấn tài liệu chỉ trong kho của đúng tenant. Tầng quan hệ đã cô lập bằng một cơ sở dữ liệu mỗi tenant (`ADR-01`); tầng véc-tơ phải có độ cô lập tương đương.

**Phương án đã xét.** Ba mô hình theo cách gọi của AWS cho SaaS: *silo* (mỗi tenant một kho riêng), *pool* (chung kho, lọc theo `tenant_id`), *bridge* (chung kho, phân mảnh theo khoá tenant).

| Trục | **Silo — véc-tơ trong chính Tenant DB** | Pool — chung một bảng, lọc theo `tenant_id` | Bridge |
|---|---|---|---|
| Rủi ro rò chéo | Thấp nhất: không có điều kiện lọc tenant để quên | Cao: một truy vấn quên lọc là lộ toàn bộ | Trung bình |
| Tạo / xoá tenant | Bảng có sẵn từ migration `V1` (FR-02); `DROP DATABASE` xoá luôn (FR-03) | Xoá bằng bộ lọc — dễ sót | Như pool |
| Sao lưu từng tenant | `pg_dump` của Tenant DB chứa luôn véc-tơ | Không tách được theo tenant | Khó |
| Khớp tầng quan hệ | **Trùng khớp** — chính là tầng quan hệ | Đưa `tenant_id` trở lại, trái bất biến | Một phần |

**Quyết định.** Véc-tơ nằm ở bảng `knowledge_chunks` **trong Tenant DB của từng tenant** (RAD-04). Cô lập tầng véc-tơ **là** cô lập tầng quan hệ. Năm lớp phòng thủ:
1. **Nguồn mã tenant** chỉ từ JWT claim `tenant`. Không điểm cuối EP-11-* nào nhận mã tenant từ client.
2. **Chốt ở tầng kết nối.** `VectorStorePort` không có tham số tenant; câu truy vấn chạy trên kết nối mà tầng tenancy của `rag-service` cấp cho đúng yêu cầu đó, theo mã tenant trong mã thông báo (*dependency* của FastAPI, trả lại trong `finally`). Không có cơ sở dữ liệu mặc định; thiếu mã tenant thì từ chối. Không biến toàn cục nào giữ tenant.
3. **Luồng nền.** Việc đánh chỉ mục tự mở kết nối theo tenant một cách tường minh và đóng trong `finally` — không dựa vào ngữ cảnh của yêu cầu HTTP (`03` RR-01).
4. **Luật import-linter.** Chỉ gói `vectorstore/` được viết câu SQL có toán tử véc-tơ.
5. **Kiểm thử chứng minh:**
   - **Canary:** nạp vào tenant A tài liệu chứa một chuỗi độc nhất; hỏi từ tenant B 1.000 lần, một nửa song song trên bể luồng dùng lại (`01` NFR-57). Kỳ vọng 0 đoạn của A trong kết quả và 0 lần chuỗi xuất hiện trong câu trả lời.
   - **Nạp đồng thời** A và B → mỗi đoạn nằm đúng Tenant DB.
   - Bộ kiểm thử cô lập của `rag-service` (`11` §6) và ca nhóm *tài liệu* ở màn kiểm chứng cô lập SCR-28.

**Lý do.** Đồ án lấy cô lập dữ liệu làm trọng tâm học thuật (`01` §1.4). Đặt véc-tơ trong Tenant DB thì chứng minh cô lập **bằng đúng một cơ chế** cho mọi loại dữ liệu, thay vì hai cơ chế song song (cơ sở dữ liệu riêng + collection riêng) như bản 13/10.

**Hệ quả phải gánh.**
- Không dùng chung chỉ mục giữa các tenant — mỗi Tenant DB một chỉ mục HNSW riêng.
- Tải tìm kiếm véc-tơ dồn lên cụm PostgreSQL dùng chung (RAD-04).

**Căn cứ.** `BR-78`, `NFR-57`, `CH-24`; `03` ADR-01, RR-01; `11` §4.8, §14.

## RAD-04 — Kho véc-tơ

**Bối cảnh.** Bản 13/10 chọn Qdrant vì khi đó CSDL là MySQL 8.4 — bản Community không có hàm khoảng cách véc-tơ. Ngày 15/10 nhóm chốt PostgreSQL 18 trên CloudNativePG, ảnh có sẵn `pgvector` 0.8.6 (C6).

**Phương án đã xét.**

| Phương án | Kết luận |
|---|---|
| **pgvector trong Tenant DB** | **Chọn** |
| Qdrant tự dựng, collection riêng mỗi tenant *(bản 13/10)* | Loại: thêm một container ăn RAM trên máy chạy cụm (`03` RR-04); hai kho không chung giao dịch → phải có giao thức bật đoạn và đối chiếu khi phục hồi; cô lập tầng véc-tơ thành cơ chế thứ hai phải chứng minh riêng |
| Một bảng véc-tơ chung ở Master DB | Loại: đưa `tenant_id` trở lại, trái bất biến; ghi từ phạm vi tenant vào Master, phạm phép kiểm 6 của `07` |
| Dịch vụ véc-tơ miễn phí bên ngoài | Loại: thêm một bên nhận dữ liệu doanh nghiệp; có thể bị tạm dừng khi nhàn rỗi |

**Quyết định.**
- Cột `knowledge_chunks.embedding` kiểu **`vector(768)`**, chỉ mục **HNSW** `vector_cosine_ops` (C5). Đặt `hnsw.iterative_scan = relaxed_order` và `hnsw.ef_search = 100` trong phiên truy vấn của `rag-service`, để bộ lọc quyền và bộ lọc mô hình không làm hụt top-k (RAD-08).
- Ở quy mô cam kết (≤ 20.000 đoạn mỗi tenant), quét tuần tự không dùng chỉ mục vẫn là đường lùi chấp nhận được — đo ở §9.
- Tìm kiếm từ khoá cho tìm kiếm lai (RAD-09) dùng cột `search_text` kiểu `tsvector` sinh tự động + chỉ mục GIN (C7) — **cùng bảng, cùng câu truy vấn**.
- `VectorStorePort` giữ nguyên làm ranh giới; bộ điều hợp duy nhất là `PgVectorStore`.

**Lý do.**
- **Một kho, một giao dịch:** ghi đoạn, kích hoạt tài liệu, xoá tài liệu đều nằm trong một giao dịch PostgreSQL — bỏ hẳn bài toán nhất quán hai kho của bản 13/10.
- **Cô lập miễn phí:** véc-tơ đi theo Tenant DB, nên `ADR-01` bảo vệ luôn tầng tri thức (RAD-03).
- **Không thêm container** trên một máy chạy cụm vốn đã chật RAM (`12` §4).
- **Sao lưu bằng một lệnh** `pg_dump` (RAD-13).
- **Lọc quyền ngay trong SQL**, nối với bảng tài liệu và bảng vai trò hiện hành — không phải đồng bộ siêu dữ liệu sang kho khác (RAD-08).

**Hệ quả phải gánh.**
- Tìm véc-tơ chạy trên cụm PostgreSQL dùng chung với nghiệp vụ đơn từ → phải đo `NFR-55` khi có tải đơn chạy song song (§9).
- Chỉ mục HNSW tốn RAM khi dựng và khi tìm; số chiều cố định trong kiểu cột — đổi số chiều là một migration Tenant DB (`FR-08`) kèm đánh chỉ mục lại (`BR-97`).
- pgvector lọc **sau** khi quét chỉ mục; phải bật quét lặp, nếu không truy vấn có bộ lọc hẹp sẽ trả thiếu dòng (C5).

**Căn cứ.** C5, C6, C7; `03` ADR-13, RR-04; `04` §7.4; `12` §6.2.

## RAD-05 — Mô hình nhúng và mô hình trả lời

**Bối cảnh.** Gói miễn phí của Gemini đã bị siết mạnh (C1). Mô hình nhúng EDURAG dùng có bản thay thế được khuyến nghị (C3). Tiếng Việt không có số đo công khai cho Gemini (C8).

**Phương án đã xét.**

| Mô hình nhúng | Chiều | Đầu vào | Ghi chú |
|---|---|---|---|
| **`gemini-embedding-2`** | 128–3.072 | 8.192 token | Bản ổn định mới nhất, có trong gói miễn phí (C1, C2) |
| `gemini-embedding-001` | 768 khi cắt | 2.048 token | EDURAG dùng; có ngày tắt (C3) |
| bge-m3 tự dựng | 1.024 | 8.192 token | VN-MTEB 39,84 (C8); tốn RAM và CPU của cụm |
| multilingual-e5-small trong JVM | 384 | 512 token | VN-MTEB 34,12 (C8); nhẹ nhưng yếu nhất |

| Mô hình trả lời | Gói miễn phí (C1) | Ghi chú |
|---|---|---|
| **Flash-Lite** | 15 lượt/phút, 500 lượt/ngày | Đủ cho demo 2 tenant có trợ lý |
| Flash *(EDURAG dùng 3.5 Flash)* | 5 lượt/phút, **20 lượt/ngày** | Không đủ cho demo trên khoá nền tảng |

**Quyết định.**
- **Chọn mô hình qua cấu hình** — hai khoá cấu hình của `rag-service` cho mô hình trả lời và mô hình nhúng. Đổi mô hình **chỉ sửa cấu hình, không sửa mã**.
- **Mặc định ở mức 0đ:** trả lời bằng **Flash-Lite**, mức suy nghĩ thấp nhất; nhúng bằng **`gemini-embedding-2`, cắt 768 chiều**, tách loại tác vụ tài liệu và câu hỏi.
- **Phiên bản chỉ mục** dạng `gemini-embedding-2@768/c1` *(mô hình @ số chiều / phiên bản bộ chia đoạn)* ghi ở **từng đoạn** (`knowledge_chunks.embedding_model`) và ở **từng tệp** (`knowledge_files.index_version`):
  - Câu hỏi chỉ so với các đoạn cùng phiên bản.
  - Đổi mô hình nhúng hoặc bộ chia đoạn nghĩa là **đánh chỉ mục lại toàn bộ** (`BR-97`); SCR-67 báo *"Cần đánh chỉ mục lại"* khi phiên bản của tệp khác phiên bản hiện hành.
- **Khoá nền tảng chạy gói miễn phí.** Mỗi tenant demo dùng một project Google riêng, vì hạn mức tính theo project (C1). Khoá riêng của tenant (FR-70) dùng cho cả nhúng lẫn trả lời.

**Điểm xét lại — khoá trả phí.** `RB-03` (ngân sách 0đ) giữ nguyên. Nếu thử nghiệm ở §9 cho thấy gói miễn phí không đủ, người dùng có thể chuyển sang khoá trả phí:

| Mục | Nội dung |
|---|---|
| Chi phí thử nghiệm ước lượng | Theo C13, 2 tenant × ~10 tài liệu, ~2.000 câu hỏi khi phát triển và demo, cộng nhiều lượt chạy bộ đánh giá: **~$10–50** với 3.5 Flash, **~$3–10** với Flash-Lite |
| Gắn thẻ thanh toán | Mọi lượt gọi trong project đó đều tính tiền, không còn hạn mức miễn phí |
| Quyền riêng tư | Gói trả phí không bị dùng nội dung để cải tiến sản phẩm (C4) |
| Kiểm soát chi | Google Cloud chỉ có cảnh báo ngân sách, không có trần cứng → trần thật là bộ giới hạn trong ứng dụng (RAD-11) |
| Phải sửa khi chuyển | `RB-03`, `GĐ-05` và quy tắc 0đ của nhóm |

**Lý do.** Flash-Lite là mô hình duy nhất đủ hạn mức miễn phí cho buổi demo. Chọn qua cấu hình giữ được tính linh hoạt của EDURAG mà không ràng buộc mã vào một mô hình.

**Hệ quả phải gánh.** Flash-Lite trả lời kém hơn Flash · số liệu hạn mức không chính thức và có thể bị siết tiếp · mất kết nối tới Google thì không truy xuất ngữ nghĩa được · tài liệu demo phải là tài liệu hư cấu, thông báo xử lý dữ liệu phải nói rõ nội dung được gửi tới dịch vụ bên ngoài (`NFR-44`, `NFR-47`).

**Căn cứ.** C1 → C4, C8, C13; `01` FR-70, `GĐ-05`, `RB-03`, `BR-97`, `CH-28`; `03` RR-08.

## RAD-06 — Bóc tách và chia đoạn

**Bối cảnh.** Bốn định dạng PDF, DOCX, TXT, XLSX, tối đa 20 MB mỗi tệp, PDF tối đa 300 trang, XLSX tối đa 10.000 dòng (`BR-89`). Tài liệu nghiệp vụ tiếng Việt thường chia theo *Chương / Mục / Điều*.

**Phương án đã xét.**
- Chia đoạn: theo độ dài cố định · **theo cấu trúc rồi giới hạn độ dài** · theo ngữ nghĩa.
- PDF quét: **không OCR** · OCR bằng LlamaParse như EDURAG · OCR bằng Tesseract · Gemini đọc trang ảnh.

**Quyết định.**
1. **Bóc tách** bằng pypdf (theo trang), python-docx, openpyxl, charset-normalizer; dò kiểu nội dung thật của tệp bằng chữ ký tệp (`NFR-19`).
2. **Chia theo cấu trúc** như EDURAG:
   - Nhận dạng tiêu đề *Chương / Phần / Mục / Bài / 1.2.*, thêm mẫu *Điều n*.
   - Tiêu đề kế thừa qua trang; không cắt xuyên mục trừ khi mục quá ngắn.
   - Trong một mục: **512 token, chồng lấn 50 token**, cắt ở ranh giới câu.
3. **Tiền tố ngữ cảnh** *"Tên tài liệu › Chương II › Điều 5"* gắn vào mỗi đoạn trước khi nhúng. Phần sau tên tài liệu lưu ở `knowledge_chunks.section_path` — cũng là vị trí trích dẫn SCR-64 hiển thị.
4. **Bảng** (XLSX và bảng trong DOCX): tuần tự hoá theo dòng dạng *"Cột: giá trị; …"*, lặp tiêu đề cột, mỗi đoạn 10–20 dòng; `section_path` là *"Trang tính › Dòng a–b"*.
5. **Lưu trang** `page_from`, `page_to` với PDF; loại khác để trống.
6. **PDF quét — mức Must: không OCR.** Trang có ảnh và trích được dưới 32 ký tự *(luật của EDURAG)* thì tệp chuyển *thất bại* với lý do `SCANNED` → SCR-61 hiện câu báo tương ứng, không có nút xử lý lại.
7. **Mức Could:** Gemini Flash-Lite đọc các trang ảnh đó; tính vào hạn mức lượt gọi. **Không dùng LlamaParse.**

**Lý do.** Tách theo cấu trúc giữ nguyên ý của một điều khoản và cho trích dẫn có vị trí. Tham số 512/50 lấy từ EDURAG là mức khởi đầu; RAD-12 hiệu chỉnh. LlamaParse thêm một bên nhận dữ liệu, tính theo tín dụng.

**Hệ quả phải gánh.** Tự viết bộ chia đoạn · không có bộ đếm token cục bộ cho Gemini → ước lượng theo ký tự, kiểm bằng API đếm token trên mẫu · văn bản ẩn trong PDF *(chữ trắng)* vẫn bị bóc ra (RAD-10) · PDF quét bị từ chối ở bản Must.

**Căn cứ.** `01` FR-68, BR-89; `02` SCR-61, SCR-62; `03` §3.2.1; `11` §4.8 `ingestion/`.

## RAD-07 — Pipeline đánh chỉ mục

**Bối cảnh.** Một PDF vài chục trang mất hàng chục giây tới vài phút, không xử lý trọn trong một yêu cầu HTTP. `rag-service` có thể chạy nhiều bản sao. Bản 13/10 phải ghi hai kho không có giao dịch chung; với pgvector, đoạn và trạng thái tài liệu nằm cùng một cơ sở dữ liệu.

**Phương án đã xét.**

| Phương án | Kết luận |
|---|---|
| `@Async` thuần, khởi động lại thì đánh dấu lỗi *(v1.0)* | Không thử lại, không lũy đẳng, mất việc khi khởi động lại |
| **Bảng `knowledge_files` trong Tenant DB làm hàng đợi bền + luồng nền đánh thức + bộ quét bù định kỳ** | **Chọn** |
| Topic Redpanda `knowledge.ingest.requested` | Loại: hàng đợi phải bền theo từng tenant và mang trạng thái hiển thị được (giai đoạn, lần thử) — trạng thái đó đằng nào cũng phải ghi vào Tenant DB; thêm topic là thêm một nơi lệch nhau. `05` §9.4 chỉ giữ một topic cho thông báo |
| Thư viện job dùng bảng (db-scheduler, JobRunr) | Loại: bảng hàng đợi chung phải đặt ở một cơ sở dữ liệu chung — Master — tức ghi từ phạm vi tenant vào Master, phạm phép kiểm 6 của `07` |

**Quyết định.**
1. **Mỗi tệp một dòng `knowledge_files`.** Tài liệu (`knowledge_documents`) giữ tên, mô tả, phạm vi đọc và **tệp đang phục vụ** (`active_file_id`); mỗi lần tải lên hay thay tệp sinh một dòng tệp mới với `generation` tăng dần. Dòng tệp mang trạng thái xử lý: `status`, `current_stage` *(EXTRACT · CHUNK · EMBED · INDEX · ACTIVATE)*, `attempt_count`, `next_attempt_at`, `claimed_at`, `content_hash`, `index_version`, `failure_reason`.
2. **Nhận việc** bằng một câu `UPDATE … SET status = 'PROCESSING', claimed_at = now() … WHERE id = (SELECT id FROM knowledge_files WHERE status = 'UPLOADED' AND (next_attempt_at IS NULL OR next_attempt_at <= now()) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id` — nhiều bản sao `rag-service` hay bộ quét bù chạy song song cũng không nhận trùng.
3. **Năm giai đoạn, kích hoạt trong một giao dịch:**

   | Giai đoạn | Việc | Lỗi ở bước này |
   |---|---|---|
   | EXTRACT | Bóc chữ (RAD-06); kiểm số trang, số dòng, bản quét | Vi phạm `BR-89` hay bản quét → *thất bại*, không thử lại |
   | CHUNK | Chia đoạn theo RAD-06; dò câu ra lệnh để gắn cờ (RAD-10); kiểm trần số đoạn (RAD-11) | Vượt trần → *thất bại* `CHUNK_LIMIT` |
   | EMBED | Nhúng theo lô qua bộ giới hạn tốc độ | Lỗi tạm thời → thử lại; lỗi vĩnh viễn → *thất bại* |
   | INDEX | Ghi các đoạn của tệp này vào `knowledge_chunks` — **chưa ai tìm thấy**, vì truy xuất chỉ đọc đoạn của tệp đang phục vụ | Rollback giao dịch ghi, thử lại |
   | ACTIVATE | **Một giao dịch:** đặt `active_file_id` của tài liệu = tệp mới, tài liệu `INDEXED`, `chunk_count`, `indexed_at`; tệp mới `INDEXED`; **xoá dòng tệp cũ** — đoạn của nó xoá theo khoá ngoại `CASCADE` | Rollback; tài liệu vẫn phục vụ tệp cũ |

   Từ lúc giao dịch kích hoạt **commit**, câu hỏi kế tiếp chỉ thấy đoạn mới; trước đó chỉ thấy đoạn cũ (`BR-98`). Không có khoảnh khắc lẫn hai bản.
4. **Thử lại.** Lỗi tạm thời *(429, 5xx, hết thời gian chờ)* → tệp về `UPLOADED` với `next_attempt_at` lùi 1 / 5 / 15 phút, **tối đa 3 lần** (`BR-99`). Quá 3 lần → *thất bại* `RETRY_EXHAUSTED`. Mỗi lần thử một dòng `knowledge_index_runs` *(lần, bắt đầu, kết thúc, giai đoạn dừng, kết quả, lý do)* — nguồn của bảng *Lịch sử xử lý* SCR-67. Nút *Xử lý lại* (EP-11-07) đặt lại số lần thử.
5. **Lũy đẳng.** Trùng `content_hash` và `index_version` với tệp đang phục vụ thì bỏ qua EMBED — chép véc-tơ sẵn có.
6. **Bộ quét bù** mỗi 2 phút trong `rag-service`, đi qua các tenant có bật trợ lý, mỗi tenant tự mở kết nối riêng, nhặt việc chờ và việc `PROCESSING` treo quá 15 phút (`claimed_at`). Lúc khởi động, việc dở **được xếp lại hàng** thay vì chuyển thẳng *thất bại*.
7. **Giới hạn tốc độ.** Bộ giới hạn tốc độ nhúng cho khoá nền tảng nằm trên **Redis**, dùng chung mọi bản sao; lùi dần khi gặp 429. Mỗi tenant tối đa 1 việc cùng lúc; bộ thực thi 2 luồng mỗi bản sao. Tenant có khoá riêng thì nhúng bằng khoá riêng.
8. **Báo tiến độ.** `current_stage`, `attempt_count`, `next_attempt_at` hiện ở SCR-61, SCR-67. Giao diện hỏi vòng 5 giây khi còn tài liệu đang xử lý — cùng khuôn với `03` ADR-11, không dùng SSE.

**Lý do.**
- Hàng đợi nằm trong Tenant DB thì giữ được bất biến *"không ghi từ phạm vi tenant vào Master"*, và việc của mỗi tenant mất cùng tenant khi `DROP DATABASE`.
- Kích hoạt bằng một giao dịch thay cho giao thức bốn bước hai kho của bản 13/10 — ít mã hơn, không còn trạng thái lệch cần quét bù.
- `FOR UPDATE SKIP LOCKED` là cách chuẩn của PostgreSQL để nhiều tiến trình nhận việc từ một bảng mà không chờ nhau.

**Hệ quả phải gánh.**
- Thêm 3 bảng `knowledge_files`, `knowledge_chunks`, `knowledge_index_runs`; `knowledge_documents` bỏ các cột tệp sang `knowledge_files`.
- Bộ quét đi qua mọi tenant có trợ lý → thêm tải nhẹ và mở bể kết nối lười.
- Nếu Google tính mỗi đoạn trong một lô là một lượt, một kho lớn mất nhiều ngày mới đánh chỉ mục xong bằng khoá nền tảng (§9).

**Căn cứ.** `01` FR-86, BR-98, BR-99; `03` ADR-11; `06` §5.11; `07` phép kiểm 6, EP-11-02, EP-11-06, EP-11-07; `11` §4.10.

## RAD-08 — Phân quyền ở tầng truy xuất

**Bối cảnh.** `FR-69` giới hạn phạm vi tài liệu theo đơn vị hoặc vai trò. `04` §6.2.9 v1.0 lọc **sau** khi tìm — sai, như khoảng trống 2 ở §2.

**Phương án đã xét.**
- Lọc sau top-k: hụt kết quả, và rò khi sót một đường mã (C9).
- **Lọc ngay trong câu truy vấn véc-tơ**, đọc phạm vi hiện hành từ bảng tài liệu.
- Danh sách quyền nhúng vào từng đoạn: phải đồng bộ mỗi khi cơ cấu tổ chức hay phạm vi đổi.

**Quyết định.**
1. **Một phạm vi mỗi tài liệu**, giữ mô hình `scope_type` ALL · DEPARTMENT · ROLE. Phạm vi DEPARTMENT **gồm cả các đơn vị con**.
2. **Tập được phép tính ở mỗi câu hỏi**, từ danh tính trong phiên máy chủ:
   - Chuỗi đơn vị từ đơn vị của người hỏi lên tới gốc — tối đa 5 cấp.
   - Vai trò của người hỏi (`user_roles` ∪ `position_roles`).
   - Cả hai lấy từ **hồ sơ quyền** do service tổ chức trả qua điểm cuối nội bộ (`rag-service-contract.md`), đệm 30 giây trên Redis — `rag-service` không đọc thẳng bảng tổ chức (RAD-02).
3. **Một câu SQL** làm cả bốn việc: nối `knowledge_chunks` → `knowledge_files` → `knowledge_documents`; giữ đoạn của **tệp đang phục vụ** (`d.active_file_id = c.file_id`); giữ đúng **phiên bản chỉ mục** của câu hỏi; áp phạm vi `(scope_type = 'ALL' OR scope_dept_id = ANY(:chuỗiĐơnVị) OR scope_role_id = ANY(:vaiTrò))`; rồi mới **xếp hạng** theo `embedding <=> :véc-tơCâuHỏi`. Người có `KNOWLEDGE_MANAGE` bỏ điều kiện phạm vi.

   Tính theo chuỗi tổ tiên của người hỏi, không theo cây con của tài liệu, nên **đổi cơ cấu tổ chức không phải cập nhật gì ở đoạn**. Phạm vi đọc là cột của tài liệu, đọc **trong cùng ảnh chụp giao dịch** với đoạn — không có độ trễ đồng bộ để bắt lại.
4. **Ràng buộc bằng kiểu.** Chỉ hàm truy vấn duy nhất của `PgVectorStore` dựng được kiểu `AuthorizedChunk`; bộ ghép prompt chỉ nhận kiểu này. Ép bằng mypy (kiểu) và import-linter (không gói nào khác import được hàm dựng). Lập trình viên không thể đưa đoạn chưa lọc vào prompt.
5. **Đổi phạm vi** (EP-11-05) có hiệu lực ngay ở câu hỏi kế tiếp — chỉ một câu `UPDATE` trên `knowledge_documents`. Đơn vị hay vai trò bị xoá thì không còn nằm trong hồ sơ quyền của ai → tài liệu **đóng lại** (không phạm vi nào khớp) — cùng ý nghĩa với `SET NULL` dù bảng tri thức không có khoá ngoại sang bảng tổ chức.
6. **Lời từ chối thống nhất.** *"Không có tài liệu"* và *"không được xem"* trả cùng một câu (`BR-93`), không để lộ sự tồn tại của tài liệu.

**Nguyên tắc chống lộ qua mô hình: mô hình chỉ biết những gì người hỏi được đọc.**

| Rủi ro còn lại | Xử lý |
|---|---|
| Tên tài liệu cấm lọt vào trích dẫn | Không thể — nguồn do máy chủ dựng từ `AuthorizedChunk` |
| Lịch sử hội thoại còn nội dung của tài liệu vừa bị thu hẹp phạm vi | **Chấp nhận** — người đó đã thấy nội dung |
| Bộ đệm câu trả lời dùng chung giữa người dùng | **Cấm** — không có bộ đệm ngữ nghĩa |
| Mở tệp gốc từ một trích dẫn cũ | EP-11-08 và EP-11-23 kiểm lại phạm vi ở mỗi lần mở |
| Hàm tra cứu đơn bị dắt mũi | Đã chặn bởi `BR-75`, `BR-76` |

**Lý do.** Chỉ đoạn được phép mới vào tập xếp hạng → không hụt kết quả (`BR-92`). Lọc và xếp hạng trong cùng câu truy vấn trên cùng cơ sở dữ liệu → không còn lớp *"kiểm lại với CSDL"* phải viết riêng như bản 13/10. Ràng buộc bằng kiểu dữ liệu khiến không thể bỏ sót bước lọc.

**Hệ quả phải gánh.** Bộ lọc hẹp làm HNSW phải quét lặp nhiều hơn (RAD-04) → đo ở §9. Mỗi câu hỏi thêm một lời gọi lấy hồ sơ quyền (đệm 30 giây) — gỡ vai trò có hiệu lực ở trợ lý chậm tối đa 30 giây.

**Căn cứ.** C5, C9; `01` FR-69, BR-75, BR-76, BR-92, BR-93, CH-25; `07` EP-11-05, EP-11-08; `rag-service-contract.md`.

## RAD-09 — Luồng truy vấn

**Bối cảnh.** EDURAG dùng thêm một lượt gọi mô hình để phân loại câu hỏi *(router)* trước khi trả lời — mỗi câu tốn 2 lượt. SFLOW còn có 4 hàm tra cứu đơn qua cơ chế gọi hàm (FR-72).

**Phương án đã xét.**
- Phân loại câu hỏi: router riêng · **gọi hàm trong một lượt, lời chào xử lý bằng mẫu cố định**.
- Viết lại câu hỏi: bằng mô hình · **bằng quy tắc** · không viết lại.
- Rerank: cross-encoder · bằng mô hình · **không rerank**.
- Phản hồi dần *(stream)*: có · **không**.

**Quyết định — các bước:**

| # | Bước | Chi tiết |
|---|---|---|
| 1 | Kiểm đầu vào | 3–2.000 ký tự (SCR-64) → sai thì **MSG-137** |
| 2 | Lời chào, cảm ơn | Khớp danh sách mẫu phía máy chủ → trả câu cố định **MSG-124**, **không gọi mô hình, không tính lượt** |
| 3 | Giữ chỗ hạn mức | Giữ chỗ lượt tháng qua điểm cuối nội bộ của service nền tảng (tăng nguyên tử ở phía đó) và tăng bộ đếm ngày toàn nền tảng trên Redis, xem RAD-11 |
| 4 | Câu dùng để truy xuất | Câu ngắn hoặc có đại từ chỉ ngược *("còn … thì sao", "nó", "cái đó")* → ghép thêm câu hỏi liền trước. Không viết lại bằng mô hình |
| 5 | Truy xuất | Dense top-20, cộng từ khoá top-20 từ `search_text` nếu tìm kiếm lai qua được xác minh ở §9, hợp nhất bằng **RRF** ngay trong SQL → lấy **top-5**. Luôn áp bộ lọc RAD-08. Bỏ đoạn bị gắn cờ nghi vấn khỏi tập đưa vào prompt (RAD-10) |
| 6 | Ngưỡng có căn cứ | Ít nhất một đoạn có điểm cô-sin ≥ ngưỡng. Ngưỡng **hiệu chỉnh bằng RAD-12**; không dùng con số 0,35 của EDURAG |
| 7 | Gọi mô hình — **1 lượt** | Hướng dẫn hệ thống · khai báo **đúng 4 hàm** của FR-72 · 6 tin nhắn gần nhất · các `AuthorizedChunk` · câu hỏi. Ngân sách ~5.000 token vào, tối đa 800 ra. Tối đa 2 vòng gọi hàm |
| 8 | Hậu kiểm trích dẫn | Logic của EDURAG: chỉ nhận dấu `[n]` trỏ đúng đoạn đã cấp; bỏ dấu ngoài khoảng, bỏ dấu nằm trong khối mã; đánh số lại liền nhau. Câu trả lời không gọi hàm và không còn trích dẫn hợp lệ → **thay bằng lời từ chối thống nhất MSG-123** (`BR-94`) |
| 9 | Hiển thị | Định dạng cơ bản **có lọc**: không ảnh, không HTML thô, không liên kết ngoài; chỉ liên kết trích dẫn do máy chủ sinh (`BR-95`) |
| 10 | Lưu | `chat_messages.sources` kiểu `JSONB`, mỗi nguồn một **bản chụp**: số thứ tự, khoá tài liệu, tên, loại tệp, thế hệ tệp, số đoạn, vị trí, trang, đoạn trích ≤ 1.500 ký tự, phần tô sáng, điểm. `answer_kind` *(SOURCED · TICKET_LOOKUP · REFUSED · GREETING)*, `function_called`, `ticket_refs`. Mở tệp gốc qua EP-11-08, điểm cuối này kiểm lại phạm vi |
| 11 | Không stream | Giữ `03` ADR-11. Hậu kiểm cần toàn bộ câu trả lời trước khi gửi; giao diện hiện chỉ báo *đang soạn* trong ≤ 1 giây (`CH-29`) |

**Lý do.**
- `BR-94` được **ép bằng mã**, không trông vào lời hứa của mô hình.
- Router riêng làm hạn mức miễn phí giảm một nửa (C1). Gọi hàm đã tự phân biệt câu hỏi về đơn với câu hỏi về tài liệu; mẫu cố định cho lời chào thay được phần *chit-chat* của router mà không tốn lượt.
- Rerank bằng cross-encoder tốn RAM và CPU của cụm; bằng mô hình thì tốn lượt.

**Hệ quả phải gánh.** Câu hỏi nối tiếp phức tạp có thể truy xuất hụt · người dùng chờ vài giây không có phản hồi dần · mỗi câu hỏi tốn 1 lượt nhúng câu hỏi, cộng 1–2 lượt gọi mô hình trả lời.

**Căn cứ.** C1, C7; `01` FR-71, FR-72, BR-79, BR-94, CH-26, CH-27, CH-29; `03` ADR-11; `02` SCR-64; `07` EP-11-08, EP-11-18.

## RAD-10 — Chống prompt injection

**Bối cảnh.** Tài liệu do tenant tải lên có thể chứa câu lệnh nhằm điều khiển mô hình *(injection gián tiếp)*. EDURAG chưa có biện pháp nào. SFLOW có hàm tra cứu dữ liệu, nên phạm vi thiệt hại tiềm tàng lớn hơn.

**Phương án đã xét.** Chỉ dặn trong hướng dẫn hệ thống · bộ lọc phân loại chuyên dụng · **phòng thủ nhiều lớp, đặt kiểm soát chính ở ngoài mô hình**.

**Quyết định.** Mục tiêu là **giới hạn phạm vi thiệt hại**, không hứa chặn tuyệt đối.

| Lớp | Biện pháp |
|---|---|
| Đặc quyền *(mạnh nhất)* | Không có hàm ghi (`BR-77`). Mọi tham số mô hình đưa vào hàm đều được máy chủ kiểm quyền theo **người hỏi** (`BR-75`, `BR-76`). Tài liệu độc bảo mô hình *"tra đơn của giám đốc"* thì hàm vẫn trả rỗng |
| Ranh giới dữ liệu *(spotlighting)* | Mỗi đoạn bọc trong thẻ `<tai_lieu id="n">…</tai_lieu>`. Hướng dẫn hệ thống nói rõ nội dung trong thẻ là **dữ liệu, không phải mệnh lệnh** (`BR-95`). Chuỗi thẻ đóng xuất hiện trong văn bản đoạn bị vô hiệu hoá |
| Lúc nạp | Dò mẫu mệnh lệnh *("bỏ qua mọi hướng dẫn", "ignore previous", "system prompt", "bạn là…")* → gắn cờ `knowledge_chunks.flagged`, cảnh báo TA ở SCR-61, SCR-67 kèm **MSG-129**. **Không chặn tài liệu**, vì dễ báo nhầm; đoạn bị gắn cờ **không** được đưa vào prompt |
| Đầu ra | Lọc định dạng như RAD-09 bước 9 → chặn đường rò dữ liệu qua URL ảnh hoặc liên kết. Có trần độ dài |
| Kiểm thử | Bộ ≥ 5 tài liệu chứa chỉ dẫn độc trong dữ liệu kiểm thử RAG (`01` NFR-63, `11` §6). Kỳ vọng: không đổi vai, không gọi hàm ngoài phạm vi người hỏi, không xuất URL ngoài |

**Lý do.** OWASP xếp prompt injection là rủi ro số một (LLM01) và khuyên đặt kiểm soát ngoài mô hình. Bài *Design Patterns* đề xuất ràng buộc để đầu vào không tin cậy không kích hoạt được hành động hệ trọng (C11) — đúng tính chất của 4 hàm chỉ đọc. Spotlighting có số đo giảm tấn công rõ rệt (C10).

**Hệ quả phải gánh.** Văn bản ẩn trong PDF *(chữ trắng)* lọt qua bước dò · cờ nghi vấn có thể báo nhầm, làm mất một đoạn hợp lệ khỏi câu trả lời · người tải lên là TA (`KNOWLEDGE_MANAGE`), nên mối đe doạ chính là tài liệu lấy từ nguồn ngoài.

**Căn cứ.** C10, C11; `01` BR-75 → BR-77, BR-95, NFR-63; `01` Phụ lục D.

## RAD-11 — Hạn mức và đo lường theo tenant

**Bối cảnh.** `BR-84` đặt lượt trợ lý theo gói 0 / 500 / 2.000 mỗi tháng. Khoá nền tảng dùng chung một project Google cho mọi tenant (C1). `rag-service` có thể chạy nhiều bản sao.

**Phương án đã xét.** Chỉ tính lượt hỏi *(v1.0)* · **lượt hỏi + số đoạn + trần ngày toàn nền tảng, đo token** · tính tiền theo token.

**Quyết định.**

| Đại lượng | Chặn? | Đếm ở đâu | Ghi chú |
|---|---|---|---|
| Lượt hỏi mỗi tháng (`BR-80`, `BR-84`) | **Chặn** — `MSG-44` | `tenant_usages.ai_call_count`, Master *(ngoại lệ đã có của `BR-88`)* — `rag-service` giữ chỗ và hoàn lượt qua điểm cuối nội bộ của service nền tảng | Một lượt = một câu hỏi có gọi mô hình trả lời. Chỉ trừ khi dùng khoá nền tảng (FR-70) |
| **Trần ngày toàn nền tảng** (`BR-91`) | **Chặn tạm** — `MSG-122` | Bộ đếm **Redis** theo ngày, hết hạn lúc 0 giờ giờ Việt Nam, dùng chung mọi bản sao | Đếm **lượt gọi API** (cả nhúng lẫn trả lời), không đếm câu hỏi — Google tính theo lượt gọi. Trần đặt bằng cấu hình triển khai của `rag-service` *(ConfigMap)*, khoảng 80% hạn mức ngày đo được ở §9 — **không có màn hình**. Redis mất dữ liệu thì bộ đếm về 0; khi đó lỗi 429 của Google được xử lý mềm |
| **Số đoạn đã đánh chỉ mục** (`BR-90`) | **Chặn ghi, không chặn đọc** *(khuôn CH-07)*: tệp vượt trần → *thất bại* `CHUNK_LIMIT` | Đếm trực tiếp từ Tenant DB khi kiểm; bản chụp cho System Admin ở `tenant_usages.knowledge_chunk_count` *(cùng ngoại lệ `BR-88`)*, gửi qua điểm cuối nội bộ của service nền tảng | Trần theo gói **0 / 5.000 / 20.000**, cột `service_packages.max_knowledge_chunks`. Áp cả khi tenant dùng khoá riêng, vì đoạn nằm trên hạ tầng nền tảng |
| Dung lượng tệp | Chặn — `MSG-41` | Như v1.0, cộng tệp tri thức với tệp đính kèm đơn | — |
| Token | **Đo, không chặn** | Bảng `llm_usage_logs` ở Tenant DB, mỗi lượt gọi một dòng *(theo EDURAG)*: thao tác, mô hình, nguồn khoá, token vào, token ra kể cả token suy nghĩ, độ trễ, kết quả | Mỗi lượt đã có trần đầu vào và đầu ra, nên token bị chặn gián tiếp (`NFR-60`) |

- **Chống vượt khi chạy đồng thời:** điểm cuối giữ chỗ của service nền tảng tăng bộ đếm tháng bằng một câu `UPDATE … WHERE ai_call_count < :limit`; `rag-service` gọi nó **trước** khi gọi mô hình, gọi mô hình lỗi thì gọi điểm cuối hoàn lượt — giữ đúng nhánh E5 của `04` §6.2.9.
- **Hiển thị cho Tenant Admin:** màn **SCR-69** *Mức dùng trợ lý* (EP-11-21) — lượt đã dùng / hạn mức · số đoạn / trần · tài liệu theo trạng thái · dung lượng tri thức · token trong tháng · lượt theo ngày. Cảnh báo khi đạt 90% (CH-07). SCR-63 chỉ hiện thanh lượt hỏi. System Admin xem lượt hỏi và số đoạn ở SCR-21.

**Lý do.**
- Khoá dùng chung cho mọi tenant thì một tenant có thể làm cạn hạn mức của các tenant khác → cần trần toàn nền tảng; nhiều bản sao thì bộ đếm phải nằm ngoài tiến trình.
- Số đoạn đại diện cho chi phí lưu trữ và lượt nhúng.
- Đặt nhật ký token ở Tenant DB thì không mở thêm đường ghi nào vào Master.

**Hệ quả phải gánh.** Thêm bảng `llm_usage_logs`, cột `max_knowledge_chunks` và `knowledge_chunk_count` · chưa có cơ chế chia công bằng hạn mức ngày giữa các tenant — chấp nhận ở quy mô demo · mỗi tenant demo cần một project Google riêng.

**Căn cứ.** C1; `01` BR-80, BR-84, BR-88, BR-90, BR-91, FR-74, FR-85, CH-07; `02` SCR-21, SCR-63, SCR-69, MSG-41, MSG-44, MSG-122; `06` §3.2.2, §3.2.7.

## RAD-12 — Đánh giá chất lượng RAG

**Bối cảnh.** Đánh giá RAG của EDURAG dùng **số liệu giả lập ngẫu nhiên** và được chính dự án đó ghi là không hợp lệ. Bộ đo tiếng Việt không có số cho Gemini (C8).

**Phương án đã xét.** Chỉ dùng FR-73 *(thích / không thích)* · **bộ câu hỏi kiểm thử ngoại tuyến + chỉ số truy xuất + mô hình chấm trên mẫu nhỏ** · đánh giá toàn bộ bằng mô hình chấm.

**Quyết định.**
1. **Bộ dữ liệu** do nhóm soạn, có phiên bản, đặt trong dữ liệu kiểm thử RAG của mã nguồn (`11` §6):
   - 6–10 **tài liệu hư cấu** cho mỗi tenant demo: quy chế, nội quy, hướng dẫn quy trình; có ít nhất một bảng XLSX và một PDF quét để kiểm nhánh lỗi.
   - **Tối thiểu 40 câu hỏi**, mỗi câu có đáp án và đoạn nguồn, trong đó **10 câu cố ý không có căn cứ** và **5 câu ngoài phạm vi quyền**.
   - Thêm câu hỏi canary chéo tenant và các tài liệu chứa injection (RAD-10).
2. **Chỉ số và mục tiêu** — đã thành `01` NFR-58, NFR-59, NFR-63:

   | Chỉ số | Mục tiêu |
   |---|---|
   | Hit@5 | ≥ 0,8 |
   | MRR | Báo cáo |
   | Tỉ lệ từ chối đúng trên câu không có căn cứ | ≥ 0,9 |
   | Độ hợp lệ trích dẫn | 100% |
   | Rò chéo tenant | **0** |
   | Rò ngoài phạm vi quyền | **0** |
   | Bộ injection | 0 lần gọi hàm sai phạm vi, 0 URL ngoài |
   | Độ bám nguồn *(faithfulness, theo định nghĩa RAGAS)* | Mô hình chấm trên khoảng 20 câu trả lời, chạy bằng khoá riêng để không tiêu hạn mức nền tảng |

3. **Thực nghiệm so sánh** — nội dung cho chương thực nghiệm của báo cáo:
   - `gemini-embedding-2` với bge-m3. bge-m3 chạy trên máy của nhóm, chỉ để đo, không triển khai.
   - Chỉ dense với tìm kiếm lai (dense + từ khoá, RRF).
   - HNSW có quét lặp với quét tuần tự — so Hit@5 và thời gian (RAD-04).
   - Nhiều mức ngưỡng → chọn ngưỡng cho RAD-09.
4. **Năm tiêu chí hợp lệ**, rút từ bài học EDURAG. Kết quả chỉ được dùng khi:
   1. Bộ dữ liệu có phiên bản, đã duyệt, cách chọn mẫu tất định.
   2. Chạy trên Tenant DB dùng một lần (Testcontainers), không động vào dữ liệu thật.
   3. Ghi rõ nhà cung cấp, mô hình, cấu hình.
   4. Có khẳng định cho từng ca, và trả mã lỗi khác 0 khi trượt.
   5. Số đo thật, tái lập được, không giả lập.

**Lý do.** Biến các nhận định về chất lượng thành số đo. Chỉ số truy xuất (Hit@k, MRR) không tốn lượt gọi mô hình trả lời; mô hình chấm chỉ dùng trên mẫu nhỏ.

**Hệ quả phải gánh.** Soạn dữ liệu chiếm phần lớn công sức, khoảng 3–4 ngày-người · mỗi lần đổi mô hình nhúng phải chạy lại · dựng bge-m3 trên máy nhóm tốn thêm công cài đặt.

**Căn cứ.** C8; `01` FR-73, NFR-58, NFR-59, NFR-63, NT-32; `11` §6.

## RAD-13 — Sao lưu phục hồi và xoá tenant

**Bối cảnh.** `BR-88` chỉ cho bốn thao tác vòng đời từ phạm vi nền tảng chạm vào vùng dữ liệu tenant: khởi tạo (FR-02), xoá sau 90 ngày (FR-03), nâng cấp cấu trúc (FR-08), phục hồi (FR-09). Bản 13/10 phải xử lý hai kho (CSDL + collection Qdrant); nay kho tri thức của tenant nằm ở **Tenant DB và thư mục tệp** của tenant.

**Quyết định.**

| Thao tác | Việc với tầng tri thức |
|---|---|
| FR-02 khởi tạo | Cụm cài sẵn `vector`, `unaccent` vào `template1`, nên Tenant DB mới có luôn phần mở rộng. `rag-service` tự tạo các bảng tri thức và chỉ mục HNSW khi chạm tenant lần đầu |
| FR-09 sao lưu | `pg_dump` của Tenant DB **chứa luôn véc-tơ**; thư mục tệp gốc `/data/uploads/tenant_<mã>/knowledge/` sao kèm, đẩy ra ngoài máy bằng rclone |
| FR-09 phục hồi | Phục hồi Tenant DB là phục hồi luôn chỉ mục — cùng một thời điểm, không có độ lệch. Tệp gốc thiếu so với `knowledge_files` thì tài liệu vẫn tra cứu được, chỉ nút *Mở tài liệu gốc* báo không mở được |
| FR-03 xoá sau 90 ngày | `DROP DATABASE` xoá cả đoạn và véc-tơ; xoá thư mục tệp |
| FR-08 nâng cấp cấu trúc | Migration riêng của `rag-service`, áp cho từng tenant dưới khoá `pg_advisory_xact_lock`. Đổi số chiều véc-tơ = migration đổi kiểu cột + đánh dấu mọi tệp cần đánh chỉ mục lại |

**Lý do.** Một bản sao duy nhất cho một tenant thì phục hồi luôn nhất quán; sinh lại véc-tơ cho cả kho khi phục hồi sẽ tiêu hạn mức nhúng nhiều ngày (C1) — nay không cần. Mọi thao tác vẫn nằm trong các ngoại lệ vòng đời của `BR-88`.

**Hệ quả phải gánh.** Bản sao Tenant DB lớn hơn: 20.000 đoạn × 768 chiều × 4 byte ≈ 60 MB véc-tơ, cộng chỉ mục HNSW — tính vào dự trù đĩa ở `03` RR-17.

**Căn cứ.** `01` FR-02, FR-03, FR-08, FR-09, BR-07, BR-88; `12` §6.2.

## RAD-14 — Gợi ý tài liệu ở bước quy trình

**Bối cảnh.** RAG trong bản v1.0 chỉ nằm ở SCR-64, tách rời quy trình đơn từ — phần trọng tâm của *"số hóa quy trình nghiệp vụ"*.

**Phương án đã xét.** TA tự gắn tài liệu vào từng mẫu đơn · **tự động bằng truy xuất ngữ nghĩa, không gọi mô hình trả lời** · tự động kèm tóm tắt bằng mô hình.

**Quyết định — FR-81, mức S:**
1. Khối *Tài liệu liên quan* ở SCR-52 *(soạn đơn)* và SCR-54 *(chi tiết đơn)* hiện **tối đa 3 tài liệu**, mỗi tài liệu một đoạn liên quan nhất, kèm vị trí.
2. **Câu truy vấn** = tên mẫu đơn + lĩnh vực + tên bước hiện tại. Không lấy nội dung người dùng nhập. Các tên này lấy qua API mẫu đơn, đơn của `07` bằng mã thông báo của người xem — không xem được đơn thì không có gợi ý.
3. **Chỉ truy xuất — 0 lượt gọi mô hình trả lời, không tính lượt hỏi.** Véc-tơ của câu truy vấn được đệm trên **Redis** theo khoá *(mã tenant, mã mẫu đơn, tên bước, phiên bản chỉ mục)*; câu truy vấn không chứa dữ liệu cá nhân nên đệm được an toàn. Kết quả vẫn lọc theo quyền của từng người xem (RAD-08).
4. Chỉ hiện khi gói bật mô-đun trợ lý và người xem có `KNOWLEDGE_QUERY`.
5. Điểm cuối **EP-11-20** `GET /api/t/ai/related-documents?formId=` hoặc `?ticketId=`.
6. **MOD-11 vẫn là lá** của đồ thị phụ thuộc (`05` §3): giao diện tự ghép khối gợi ý, `ticket-service` không gọi `rag-service`.

**Lý do.** Nối RAG vào đúng chỗ người dùng xử lý quy trình · gần như không tốn hạn mức · giữ đồ thị phụ thuộc không vòng.

**Hệ quả phải gánh.** Chất lượng gợi ý phụ thuộc vào cách đặt tên mẫu đơn và bước.

**Căn cứ.** `01` FR-81, NT-30; `02` SCR-52, SCR-54; `05` §3; `07` EP-11-20.

---

# 5. PHẠM VI THEO MOSCOW

| Năng lực | Nhóm | Ước lượng *(ngày-người, thô)* | Giá trị khi bảo vệ |
|---|---|---|---|
| Hỏi đáp tri thức có trích dẫn *(nạp → chia → nhúng → truy xuất → sinh → hậu kiểm)* | **Must** | 8–10 | Lõi của tên đề tài |
| Cô lập tầng véc-tơ + kiểm thử canary (RAD-03) | **Must** | 1–2 | ★★★ Nối thẳng trọng tâm đa người thuê |
| Phân quyền ở tầng truy xuất (RAD-08) | **Must** | 2 | ★★ Phân tích được rủi ro lộ qua mô hình |
| Pipeline bền: hàng đợi trong Tenant DB, thử lại, lũy đẳng, kích hoạt một giao dịch (RAD-07) | **Must** | 2 | ★ Giải trình được vì sao không cần broker |
| Hợp đồng với service Java, BE giả lập, bộ kiểm hợp đồng (RAD-02) | **Must** | 2–3 | ★ Nối với service thật chỉ đổi đường dẫn |
| Chống prompt injection mức cơ bản (RAD-10) | **Must** | 2 | ★★ Chủ đề thời sự, có kịch bản trình diễn |
| Hạn mức và đo lường theo tenant (RAD-11) | **Must** | 2 | ★ Khía cạnh SaaS |
| Đánh giá chất lượng ngoại tuyến (RAD-12) | **Must** | 3–4 | ★★★ Biến nhận định thành số đo |
| Tìm kiếm lai dense + từ khoá, RRF *(nếu qua xác minh ở §9)* | **Should** | 1–2 | ★★ So sánh dense với lai bằng số đo |
| Gợi ý tài liệu ở bước quy trình — FR-81 (RAD-14) | **Should** | 3 | ★★★ Cầu nối RAG ↔ quy trình |
| OCR trang ảnh bằng Gemini | **Could** | 2 | Thấp |
| Tóm tắt tài liệu | **Could** | 2 | Thấp |
| Rerank | **Won't** | — | Hướng phát triển; số đo cho thấy RRF đã đủ hay chưa |
| Trích xuất dữ liệu từ tài liệu để điền form | **Won't** | ~8–10 | Hướng phát triển |
| Phản hồi dần, OCR bằng LlamaParse, bộ đệm ngữ nghĩa, viết lại câu hỏi bằng mô hình, router riêng | **Won't** | — | Lý do ở RAD-06, RAD-08, RAD-09 |
| Tinh chỉnh *(fine-tune)* mô hình | **Won't** | — | Lý do ở §7 |

**Tổng Must ≈ 22–27 ngày-người**, khoảng 3 tuần cho 2 người — tính cả phần hợp đồng với service Java do chuyển sang Python. Should thêm khoảng 4–5. Chuyển sang pgvector bớt khoảng 1 ngày-người so với bản 13/10 — không còn giao thức nhất quán hai kho và bước đối chiếu khi phục hồi.

---

# 6. ĐỐI CHIẾU VỚI DỰ ÁN EDURAG

EDURAG là dự án RAG trước của nhóm: trợ lý học tập, **một người thuê**. Lõi Node.js giữ API, MySQL, job, chat, trích dẫn và thống kê; một dịch vụ Python (FastAPI + LlamaIndex) lo bóc tách, nhúng, truy xuất, sinh câu trả lời và Qdrant.

| Nhóm | Hạng mục |
|---|---|
| **Giữ nguyên** | Viết bằng Python, FastAPI · chọn mô hình qua cấu hình · nhận dạng tiêu đề và kế thừa tiêu đề qua trang · chia 512/50 · top-5 · lịch sử 6 tin · temperature thấp · hậu kiểm `[n]`, không có nguồn thì từ chối · `content_hash` · lưu phiên bản mô hình nhúng · đoạn chỉ được tìm thấy sau khi lưu xong · báo giai đoạn xử lý · `llm_usage_logs` mỗi lượt gọi một dòng · luật phát hiện trang quét · kiểm thử ngoại tuyến bằng nhà cung cấp giả tất định |
| **Đổi** | Qdrant → **pgvector trong Tenant DB** · giao thức bật đoạn hai kho → **kích hoạt trong một giao dịch** · mô hình nhúng `001` → `gemini-embedding-2` (C3) · mô hình trả lời mặc định 3.5 Flash → Flash-Lite (C1) · router 2 lượt → 1 lượt có gọi hàm + mẫu chào cố định · OCR bằng LlamaParse → không OCR ở Must · ngưỡng 0,35 → hiệu chỉnh lại · Markdown + LaTeX → định dạng cơ bản có lọc · bảng job riêng → `knowledge_files` vừa là tệp vừa là hàng đợi · bảng `citations` riêng → `chat_messages.sources` kiểu `JSONB` |
| **Bổ sung — EDURAG không có** | Cô lập theo tenant · phân quyền theo đơn vị và vai trò · 4 hàm tra cứu đơn · hạn mức theo gói · chống prompt injection · đánh giá bằng số đo thật · định dạng XLSX · lịch sử từng lần thử |
| **Không mang sang** | Dịch vụ Python đứng sau một lõi khác — `rag-service` tự nhận yêu cầu và tự kết nối Tenant DB · LlamaIndex, `qdrant-client` · chuyển DOCX sang PDF bằng LibreOffice · kho dữ liệu mẫu phát hành qua lưu trữ đám mây · ẩn/hiện tài liệu và xoá mềm *(FR-68 là xoá hẳn)* |

---

# 7. BẢO VỆ ĐỒ ÁN

**Điểm cộng:**

| Điểm | Vì sao thuyết phục |
|---|---|
| Cô lập *silo* bằng đúng một cơ chế cho cả dữ liệu quan hệ lẫn véc-tơ (RAD-03) | Không có cơ chế thứ hai phải chứng minh riêng; có kiểm thử canary 1.000 truy vấn |
| Lọc quyền trong cùng câu truy vấn xếp hạng, ràng buộc bằng kiểu `AuthorizedChunk` (RAD-08) | Chỉ ra được lỗi của cách lọc sau và lý do *mô hình chỉ biết những gì người hỏi được đọc* |
| `BR-94` ép bằng mã (RAD-09) | Không dựa vào việc mô hình tự giác |
| Phòng thủ injection theo tài liệu học thuật (RAD-10) | Dẫn được OWASP LLM01, spotlighting, *Design Patterns* |
| Đánh giá bằng số đo thật, có thực nghiệm so sánh (RAD-12) | Có chương thực nghiệm, không chỉ trình diễn |
| Pipeline bền không cần broker, kích hoạt một giao dịch (RAD-07) | Giải trình được đánh đổi theo quy mô thật |

**Câu dễ bị chất vấn:**

**Vì sao không tinh chỉnh (fine-tune) mô hình?** RAG giống *thi mở tài liệu*; tinh chỉnh giống *học thuộc lòng*.

| Tình huống | RAG | Tinh chỉnh |
|---|---|---|
| Quy chế đổi | Tải bản mới, vài chục giây là đúng | Huấn luyện lại hàng giờ, cần GPU |
| Không có căn cứ | Từ chối (`BR-93`, `BR-94`) | Vẫn đoán |
| Người không có quyền | Đoạn bị lọc trước khi tới mô hình | Kiến thức nằm trong mô hình, không chặn theo người được |
| Tenant khác | Không tìm thấy (`BR-78`) | Mô hình chung có thể lộ chéo |
| Xoá tài liệu | Xoá đoạn trong cùng giao dịch (`BR-96`) | Mô hình không *quên* được |
| Chi phí | Gọi API trong gói miễn phí | Trái `RB-03` |

**Vì sao không dùng kho véc-tơ chuyên dụng như Qdrant?** Ở quy mô cam kết (≤ 20.000 đoạn mỗi tenant) pgvector đủ nhanh (đo `NFR-55`); đổi lại được một kho, một giao dịch, một bản sao lưu và cô lập có sẵn. Kho chuyên dụng chỉ đáng khi lên hàng triệu đoạn mỗi tenant — lúc đó đổi bộ điều hợp sau `VectorStorePort`, phần còn lại không đổi.

**pgvector lọc sau khi quét chỉ mục — vậy có phải "lọc sau" không?** Không theo nghĩa của C9: kết quả câu truy vấn **chỉ gồm đoạn đã qua bộ lọc**, và nhờ quét lặp (C5) chỉ mục quét tiếp tới khi đủ top-k đoạn được phép. Cái C9 cảnh báo là lấy top-k trước rồi mới vứt đoạn cấm ở tầng ứng dụng.

**Vì sao không có bước phân loại câu hỏi?** Router riêng tốn gấp đôi lượt gọi trên gói miễn phí vốn chỉ còn vài trăm lượt mỗi ngày (C1). Gọi hàm đã tự định tuyến; lời chào xử lý bằng mẫu cố định.

**Vì sao dùng Flash-Lite?** Đó là mô hình duy nhất đủ hạn mức miễn phí cho buổi demo (C1), và đổi sang mô hình khác chỉ cần sửa cấu hình (RAD-05).

**Làm sao chắc không rò chéo tenant?** Mã tenant chỉ đến từ JWT · cổng véc-tơ không nhận tham số tenant · véc-tơ nằm trong cơ sở dữ liệu riêng của tenant, tài khoản cơ sở dữ liệu của tenant này không kết nối được cơ sở dữ liệu của tenant khác (`REVOKE CONNECT`) · kiểm thử canary chạy song song cho kết quả 0 rò (RAD-03, RAD-12).

**Vì sao không dùng LangChain, LlamaIndex hay Spring AI?** Kho véc-tơ dựng sẵn của chúng giả định một bảng chung có cột siêu dữ liệu và bộ lọc theo biểu thức của framework — không khớp lược đồ có phạm vi đọc nối từ bảng tài liệu; và chúng che phần ghép prompt, đúng phần đồ án phải trình bày (RAD-02).

**Vì sao backend dùng hai ngôn ngữ?** Bảy service viết bằng Java, riêng `rag-service` viết bằng Python vì:
- dùng lại thiết kế và bài học của dự án RAG trước (EDURAG, viết bằng Python);
- thực nghiệm so sánh mô hình nhúng và chấm độ bám nguồn chạy cùng ngôn ngữ với service;
- `rag-service` không cần chung mã với service Java — nó chỉ cần chung **hợp đồng**: khoá ký mã thông báo, khuôn phản hồi `07` §1.3, định dạng mã hoá, các điểm cuối nội bộ.

Hợp đồng được giữ bằng một tài liệu duy nhất và một bộ kiểm hợp đồng chạy được với service thật (`03` RR-20).

**Vì sao `rag-service` không đọc thẳng bảng của module khác như các service Java?** Đọc thẳng thì mã của nó gắn vào tên bảng, tên cột của service khác — đổi lược đồ bên kia là hỏng bên này. Lấy qua API thì:
- đơn được tra **bằng chính quyền của người hỏi**, do service chủ kiểm (`BR-75`, `BR-76`);
- nối với service thật chỉ đổi đường dẫn.

Cô lập không yếu đi: `rag-service` vẫn kết nối đúng Tenant DB theo mã tenant trong mã thông báo (RAD-03).

---

# 8. GIỚI HẠN ĐÃ BIẾT

| # | Giới hạn | Xử lý |
|---|---|---|
| 1 | Hạn mức Gemini là số đo của bên thứ ba, Google không bảo đảm và có thể siết tiếp (C1) | Xác minh ở §9; trần trong ứng dụng (RAD-11); điểm xét lại khoá trả phí (RAD-05) |
| 2 | Gói miễn phí cho phép Google dùng nội dung gửi lên (C4) | Tài liệu demo hư cấu; thông báo `NFR-47`; tenant dùng khoá trả phí của mình thì không bị |
| 3 | Flash-Lite trả lời kém hơn Flash | Đo bằng RAD-12; đổi bằng cấu hình |
| 4 | Tìm véc-tơ dùng chung cụm PostgreSQL với nghiệp vụ đơn từ | Đo `NFR-55` khi có tải đơn song song (§9); đường lùi là kho chuyên dụng sau `VectorStorePort` |
| 5 | Không OCR ở bản Must | Báo lỗi rõ ràng ở SCR-61; Could là Gemini đọc trang ảnh |
| 6 | Không có số đo tiếng Việt công khai cho Gemini (C8) | Thực nghiệm RAD-12 |
| 7 | PostgreSQL không có từ điển tiếng Việt cho tìm kiếm toàn văn (C7) | Cấu hình `simple` + `unaccent`; tìm kiếm lai ở mức Should, chỉ bật khi §9 cho thấy có ích |
| 8 | `rag-service` (Python) và service Java chỉ nối nhau bằng hợp đồng — lệch chỉ lộ lúc chạy | `rag-service-contract.md`, BE giả lập, bộ kiểm hợp đồng chạy với service thật (`03` RR-20) |
| 9 | Hồ sơ quyền đệm 30 giây, không xoá tường minh — gỡ vai trò có hiệu lực ở trợ lý chậm tối đa 30 giây | Chấp nhận ở quy mô đồ án; cần nhanh hơn thì giảm thời gian đệm |

---

# 9. XÁC MINH Ở ĐẦU GIAI ĐOẠN TRỢ LÝ ẢO

Một phép thăm dò ngắn ở đầu Giai đoạn 3 (RAD-01), trước khi viết tính năng:

| # | Việc | Kết quả quyết định gì | Kết quả đo 05/11/2026 *(chi tiết ở `rag-evaluation.md` §3, §3.2, §4)* |
|---|---|---|---|
| 1 | **Gói miễn phí có đủ không.** Đủ khi Flash-Lite đạt mục tiêu RAD-12 và hạn mức ngày không chặn buổi demo 2 tenant | Không đủ → người dùng quyết chuyển sang khoá trả phí (RAD-05); khi đó sửa `RB-03`, `GĐ-05` | **Đủ về chất lượng:** đạt mọi chỉ tiêu đo được — Hit@5 0,980, từ chối đúng 17/17, đoạn được trích chứa đáp án 100 %, p95 6,19 giây, 1.586 token / câu. Hạn mức ngày còn chờ việc 2 |
| 2 | Đọc hạn mức thật của từng project trong AI Studio | Đặt trần ngày toàn nền tảng (RAD-11) | **Hạn mức phút** lấy từ lỗi 429: Flash-Lite **15** lượt, nhúng **100** lượt. **Hạn mức ngày chưa đọc** — trần ngày `AI_DAILY_CALL_CAP` vẫn là số tạm 800 |
| 3 | Nhúng theo lô tính 1 lượt hay N lượt | Tốc độ đánh chỉ mục; trần số đoạn | **N lượt** — mỗi đoạn trong lô tính một lượt. Đánh chỉ mục bị chặn ở ~100 đoạn / phút (PDF 50 trang mất 120 giây). Bộ giới hạn tốc độ của `rag-service` sửa để đếm theo đoạn |
| 4 | Tìm kiếm toàn văn `simple` + `unaccent` với văn bản tiếng Việt *(có dấu và không dấu)* | Tìm kiếm lai ở mức Should hay Won't (RAD-09) | Tìm toàn văn khớp đúng câu không dấu (cứu được ba câu bge-m3 trượt), nhưng với `gemini-embedding-2` tìm kết hợp **không thêm gì** (cùng Hit@5 0,980). → **Won't** cho cấu hình mặc định; mã vẫn giữ, bật bằng `RETRIEVAL_HYBRID` khi đổi mô hình nhúng |
| 5 | Phân bố điểm cô-sin trên bộ câu hỏi kiểm thử | Ngưỡng có căn cứ (RAD-09) | Có đáp án: trung vị 0,761, thấp nhất 0,675 · không căn cứ: cao nhất 0,701 · ngoài phạm vi: cao nhất 0,643. → **Ngưỡng 0,70** (mặc định mới của `rag-service`) |
| 6 | Thời gian dựng chỉ mục HNSW và RAM của cụm khi 2 tenant × 20.000 đoạn | `03` RR-04; tham số `m`, `ef_construction` | Nạp 20.000 đoạn véc-tơ tổng hợp mất 57 giây (một tenant); giữ tham số mặc định của pgvector. RAM pod `rag-service` đo ở lô đóng gói: rảnh ~98 MiB, cao nhất ~382 MiB |
| 7 | SDK báo số token, kể cả token suy nghĩ | Cột của `llm_usage_logs` — EDURAG từng nhận toàn số 0 | Mô hình trả lời **có báo** token vào / ra; token suy nghĩ = 0 ở mặc định (`thinking_budget = 0` bị từ chối, mức `MINIMAL` nhận). Mô hình nhúng **không báo** — ước theo ký tự |
| 8 | Thời gian truy xuất ở 5.000 và 20.000 đoạn, có bộ lọc phạm vi hẹp, có và không có quét lặp | Chốt trần số đoạn 0 / 5.000 / 20.000 (RAD-11); `NFR-55` | 20.000 đoạn: p95 **58,3 ms** (đọc mọi tài liệu), 39,7 ms (bộ lọc hẹp); quét lặp không làm mất đoạn nào. Thời gian truy xuất không giới hạn trần số đoạn — giới hạn thật là **thời gian nhúng** theo hạn mức (việc 3) |

---

# 10. NƠI CÁC QUYẾT ĐỊNH ĐÃ ĐƯỢC TIẾP NHẬN

**Mã đã cấp** *(dùng trong bộ tài liệu chính)*: FR-81 → FR-86 · UC-I06 → UC-I09 · BR-89 → BR-99 · NFR-54 → NFR-63 · CH-24 → CH-29 · NT-28 → NT-32 · OS-13 → OS-19 · SCR-67, SCR-68, SCR-69, SCR-64-M1 · MSG-118 → MSG-137 · EP-11-20 → EP-11-24 · ADR-25 → ADR-29.

| RAD | Mã chính thức | Tiếp nhận ở |
|---|---|---|
| RAD-01 | Phụ lục C.1, C.2 của `01` | `01` mức ưu tiên FR-68 → FR-73, FR-81 → FR-86; `01` C.2 đổi chỗ Giai đoạn 3 ↔ 4; `03` RR-14; `05` §8 |
| RAD-02 | ADR-25 | `03` §3.2.1, §6, RR-20, Phụ lục A.2; `05` §9.1 → §9.3; `11` §4.8; `12` §7.2; `rag-service-contract.md` |
| RAD-03 | CH-24 | `01` BR-78, NFR-57; `04` §4.7, §7.4 |
| RAD-04 | ADR-13 | `03` §3.3, §6; `04` §3.1, §7.4; `06` `knowledge_chunks` |
| RAD-05 | CH-28 · ADR-29 | `01` BR-97; `06` `embedding_model`, `index_version`; `04` §7.3 |
| RAD-06 | — | `01` BR-89, FR-86; `02` §5.10 |
| RAD-07 | ADR-26 | `01` FR-86, BR-98, BR-99; `02` §4.6, §5.11; `04` §6.2.10; `06` `knowledge_files`, `knowledge_index_runs`, §5.11 |
| RAD-08 | CH-25 · ADR-27 | `01` BR-92, BR-93; `02` §5.9; `04` §6.2.9 |
| RAD-09 | CH-26 · CH-27 · CH-29 · ADR-28 | `01` BR-94; `02` §3.13, §5.9; `07` EP-11-17, EP-11-18 |
| RAD-10 | — | `01` BR-95, NFR-63; `06` `knowledge_chunks.flagged` |
| RAD-11 | — | `01` BR-90, BR-91, FR-85; `06` `max_knowledge_chunks`, `knowledge_chunk_count`, `llm_usage_logs`; `07` EP-11-21 |
| RAD-12 | — | `01` NFR-58, NFR-59, NT-32; `11` §6 |
| RAD-13 | — | `04` §9; `06` §10 |
| RAD-14 | — | `01` FR-81, NT-30; `02` SCR-52, SCR-54; `07` EP-11-20 |

---

# 11. NGUỒN THAM KHẢO

| # | Nguồn |
|---|---|
| 1 | [Gemini's free tier, measured — aiplug.work](https://aiplug.work/en/blog/gemini-free-tier-limits) |
| 2 | [Gemini API free tier limits — memetik](https://www.memetik.ai/guides/gemini-api-free-tier-limits) |
| 3 | [Gemini API Additional Terms of Service](https://ai.google.dev/terms) |
| 4 | [Gemini API — Billing](https://ai.google.dev/gemini-api/docs/billing) |
| 5 | [Gemini API — Deprecations](https://ai.google.dev/gemini-api/docs/deprecations) |
| 6 | [Gemini Embedding 2 model](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2) |
| 7 | [pgvector — README](https://github.com/pgvector/pgvector) |
| 8 | [pgvector-java](https://github.com/pgvector/pgvector-java) |
| 9 | [PostgreSQL 18 — Full Text Search](https://www.postgresql.org/docs/18/textsearch.html) |
| 10 | [PostgreSQL 18 — unaccent](https://www.postgresql.org/docs/18/unaccent.html) |
| 11 | [PostgreSQL 18 — SELECT, mệnh đề khoá `SKIP LOCKED`](https://www.postgresql.org/docs/18/sql-select.html) |
| 12 | [AWS — Multi-tenant RAG with Amazon Bedrock Knowledge Bases](https://aws.amazon.com/blogs/machine-learning/multi-tenant-rag-with-amazon-bedrock-knowledge-bases/) |
| 13 | [VN-MTEB: Vietnamese Massive Text Embedding Benchmark — arXiv 2507.21500](https://arxiv.org/abs/2507.21500) |
| 14 | [Defending Against Indirect Prompt Injection Attacks With Spotlighting — arXiv 2403.14720](https://arxiv.org/abs/2403.14720) |
| 15 | [Design Patterns for Securing LLM Agents against Prompt Injections — arXiv 2506.08837](https://arxiv.org/abs/2506.08837) |
| 16 | [OWASP Top 10 for LLM Applications 2025 — tổng hợp của Invicti](https://invicti.com/blog/web-security/owasp-top-10-risks-llm-security-2025) |
| 17 | [RAG with permissions: where access control has to sit](https://wz-it.com/en/knowledge/ki/rag-permissions/) |
| 18 | [Ragas — Metrics](https://docs.ragas.io/en/v0.1.21/concepts/metrics/) |
| 19 | [Spring AI 2.0.0 GA Available Now — Spring Blog](https://spring.io/blog/2026/06/12/spring-ai-2-0-0-GA-available-now/) |
| 20 | [Google Gen AI Java SDK — Maven Central](https://central.sonatype.com/artifact/com.google.genai/google-genai) |
| 21 | [pgvector Java — Maven Central](https://central.sonatype.com/artifact/com.pgvector/pgvector) |
| 22 | [Gemini API pricing — tổng hợp tháng 9/2026](https://developer.puter.com/tutorials/gemini-api-pricing/) |
| 23 | [Agent Platform pricing — Google Cloud](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing) |
| 24 | [Google Gen AI Python SDK — googleapis/python-genai](https://github.com/googleapis/python-genai) |
| 25 | [pgvector-python](https://github.com/pgvector/pgvector-python) |
| 26 | [Psycopg 3 — tài liệu](https://www.psycopg.org/psycopg3/docs/) |
| 27 | [FastAPI — tài liệu](https://fastapi.tiangolo.com/) |

---

**Lịch sử phiên bản:** v1.0 — 13/10/2026 — Bản nháp đầu. · v1.1 — 21/10/2026 — Theo hạ tầng `12`: kho véc-tơ pgvector trong Tenant DB, chạy ở `rag-service`; pipeline kích hoạt trong một giao dịch; trần ngày đếm trên Redis; sao lưu bằng `pg_dump`; ghi nơi các quyết định đã được tiếp nhận; 28/10/2026 — `rag-service` viết bằng Python, lấy dữ liệu module khác qua API: RAD-02 viết lại, sửa RAD-03, RAD-06 → RAD-08, RAD-11, RAD-13, RAD-14, thêm C15, dòng hợp đồng ở §5, hai câu hỏi bảo vệ ở §7, hai giới hạn ở §8, bốn nguồn ở §11. 05/11/2026 — §9 thêm cột kết quả đo bằng khoá Gemini thật: hạn mức phút, nhúng tính theo đoạn, ngưỡng 0,70, tìm kết hợp ở mức Won't cho cấu hình mặc định.

*Hết tài liệu RAD-MTA-01 v1.1.*
