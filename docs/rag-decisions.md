# TÀI LIỆU QUYẾT ĐỊNH KIẾN TRÚC RAG

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Quyết định kiến trúc RAG (RAG Architecture Decisions) — RAD-MTA-01 |
| **Phiên bản** | v1.0 |
| **Ngày** | 13/10/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Mười bốn quyết định kiến trúc cho phần truy xuất tăng cường sinh (RAG) của phân hệ I — trợ lý ảo, MOD-11. Tài liệu chốt *chọn gì, vì sao, phải gánh hệ quả gì*. Cột, điểm cuối, màn hình cụ thể vẫn thuộc `06`, `07`, `02`; tài liệu này chỉ ghi những gì các tệp đó phải tiếp nhận (§10).
>
> **Cách đọc.** Mỗi quyết định có sáu phần: bối cảnh · phương án đã xét · quyết định · lý do · hệ quả phải gánh · căn cứ. Mã `RAD-xx` chỉ dùng trong tài liệu này; khi lan vào bộ tài liệu chính, mỗi quyết định nhận mã chính thức `CH-xx` ở `01` §11 và `ADR-xx` ở `03` §6.

---

## MỤC LỤC

1. [Mục đích và hiệu lực](#1-mục-đích-và-hiệu-lực)
2. [Hiện trạng và khoảng trống](#2-hiện-trạng-và-khoảng-trống)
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
10. [Thay đổi phải lan vào bộ tài liệu](#10-thay-đổi-phải-lan-vào-bộ-tài-liệu)
11. [Nguồn tham khảo](#11-nguồn-tham-khảo)

---

# 1. MỤC ĐÍCH VÀ HIỆU LỰC

Đề tài mang tên *"Nền tảng SaaS Multi-tenant tích hợp RAG"*, nhưng bộ tài liệu v1.0 xếp toàn bộ phân hệ I ở mức ưu tiên **C**, Giai đoạn 4, và ghi rõ đây là phần **cắt đầu tiên** khi thiếu thời gian (`03` `RR-14`). Tài liệu này đưa RAG thành một trục chính của đề tài, đứng cạnh cơ chế đa người thuê, mà không phá bất biến nào của kiến trúc hiện có.

**Hiệu lực.** Cho tới khi `01` → `07` được cập nhật lên v1.1 theo §10, ở mọi điểm liên quan tới RAG mà tài liệu này mâu thuẫn với bộ tài liệu chính thì **tài liệu này được ưu tiên**. Các phần không liên quan tới RAG giữ nguyên.

**Nguyên tắc không đổi.** Mọi quyết định dưới đây tôn trọng các bất biến đã chốt:
- Mỗi tenant một CSDL; không bảng Tenant DB nào có cột `tenant_id`.
- Mã tenant chỉ lấy từ JWT claim `tenant`.
- Không điểm cuối phạm vi tenant nào ghi vào Master DB, trừ hai ngoại lệ của `BR-88`.
- Ngân sách hạ tầng 0đ (`RB-03`).

---

# 2. HIỆN TRẠNG VÀ KHOẢNG TRỐNG

**Đã có trong bộ tài liệu v1.0:**

| Thành phần | Vị trí |
|---|---|
| 6 FR của phân hệ I: tài liệu tri thức, phân quyền, khoá riêng, hỏi đáp có trích dẫn, 4 hàm tra cứu, đánh giá | `01` FR-68 → FR-73 |
| Danh tính từ phiên máy chủ · kiểm hai lớp · chỉ đọc · giới hạn trong kho của tenant · bắt buộc trích dẫn · hạn mức lượt hỏi | `01` BR-75 → BR-80 |
| 19 điểm cuối | `07` EP-11-01 → EP-11-19 |
| 3 bảng `knowledge_documents`, `chat_sessions`, `chat_messages` | `06` §3.3.29 → §3.3.31 |
| Cổng `VectorStorePort` và hai bộ điều hợp | `11` §4.8 |
| Kho véc-tơ mặc định Qdrant, có ngưỡng chuyển sang MySQL | `03` ADR-13 |

**Khoảng trống:**

| # | Khoảng trống | Hậu quả nếu để nguyên |
|---|---|---|
| 1 | Ưu tiên **C**, xếp cuối, là phần cắt đầu tiên | Tên đề tài hứa RAG nhưng RAG có thể không được làm |
| 2 | `04` §6.2.9 lọc phạm vi tài liệu **sau** khi tìm véc-tơ | Top-k bị đoạn cấm chiếm chỗ → người có quyền vẫn nhận *"không tìm thấy"* |
| 3 | Chưa chọn mô hình nhúng, cách chia đoạn, ngưỡng từ chối | Không hiện thực được, không giải trình được |
| 4 | Pipeline đánh chỉ mục chưa có thử lại, lũy đẳng, lưu phiên bản mô hình | Lỗi tạm thời thành lỗi vĩnh viễn; đổi mô hình làm hỏng kết quả tìm kiếm |
| 5 | Chưa có biện pháp chống prompt injection gián tiếp | Tài liệu tải lên có thể điều khiển mô hình |
| 6 | Chưa có cách đo chất lượng | Mọi nhận định về chất lượng RAG chỉ là giai thoại |
| 7 | Hạn mức chỉ tính lượt hỏi | Không giới hạn được chi phí ở phía kho tri thức |

**Quy mô thiết kế.** `01` NFR-08 yêu cầu Hệ thống phục vụ được **ít nhất 10 tenant** đồng thời. Đây là mức phải chứng minh khi đo tải, **không phải trần**. Kiến trúc không đặt trần số tenant; giới hạn cứng duy nhất theo tenant là 3 kết nối (NFR-05). Quy mô đã cam kết đo là 5 tenant (`01` §7.0) và 10 tenant (NFR-08); các mức cao hơn chưa được đo (`01` BR-84).

---

# 3. CĂN CỨ TRA CỨU

Tra cứu ngày 13/10/2026. Cột *Độ tin cậy* phân biệt nguồn chính thức với số liệu do bên thứ ba đo. Danh sách liên kết ở §11.

| # | Căn cứ | Nguồn | Độ tin cậy |
|---|---|---|---|
| C1 | Hạn mức miễn phí của Gemini API, đo ngày 02/09/2026 trên project mới chưa gắn thanh toán: Flash **5 lượt/phút, 20 lượt/ngày** · Flash-Lite **15 lượt/phút, 500 lượt/ngày** · `gemini-embedding-2` **100 lượt/phút, 1.000 lượt/ngày**. Hạn mức tính **theo project, không theo khoá**. Google không còn công bố bảng hạn mức miễn phí, chỉ hiện trong AI Studio, và ghi rõ không bảo đảm | Bài đo của aiplug.work; hướng dẫn của memetik | Bên thứ ba đo thực tế |
| C2 | `gemini-embedding-2` là bản ổn định, cập nhật 04/2026. Đầu vào tối đa **8.192 token**. Số chiều chọn được **128 → 3.072**, khuyến nghị 768, 1.536, 3.072 | Trang mô hình Gemini Embedding 2 | Chính thức |
| C3 | `gemini-embedding-001` *(mô hình EDURAG dùng)* có ngày tắt sớm nhất **14/05/2028**; Google khuyến nghị chuyển sang `gemini-embedding-2`. Các ngày tắt là *sớm nhất có thể* và đã từng được dời | Trang ngừng hỗ trợ Gemini API | Chính thức |
| C4 | Với dịch vụ không trả phí, Google có thể dùng nội dung gửi lên và câu trả lời để cải tiến sản phẩm; người duyệt có thể đọc. Google khuyên không gửi thông tin nhạy cảm, bí mật hoặc cá nhân. Gói trả phí thì không dùng nội dung theo cách này | Điều khoản bổ sung của Gemini API; tài liệu thanh toán | Chính thức |
| C5 | Qdrant: collection riêng mỗi tenant *"hiếm khi là cách hiệu quả nhất"*, nhưng phù hợp khi *"số tenant có hạn và cần cô lập chặt"*. Mỗi collection có chi phí tài nguyên riêng; bản đám mây giới hạn mặc định 1.000 collection mỗi cụm. Phân vùng theo payload với chỉ mục `is_tenant` hợp cho nhiều tenant nhỏ. **Tiered multitenancy** từ bản 1.16 | Tài liệu *Configure Multitenancy* của Qdrant | Chính thức |
| C6 | Qdrant tính BM25 dạng véc-tơ thưa **phía máy chủ** và hợp nhất kết quả dense với sparse bằng **RRF** qua Query API | Tài liệu *Hybrid Search* của Qdrant | Chính thức; phiên bản tối thiểu chưa xác nhận |
| C7 | Hàm `DISTANCE()` của MySQL chỉ có ở HeatWave và MySQL AI, **không có ở bản Community** | Sổ tay MySQL 9.x | Chính thức |
| C8 | VN-MTEB *(bộ đo nhúng tiếng Việt, EACL 2026)*, điểm truy xuất trung bình 15 tập: gte-Qwen2-7B 46,05 · m-e5-large-instruct 40,88 · bge-m3 39,84 · m-e5-small 34,12 · mô hình riêng cho tiếng Việt cao nhất 34,18. **Không đo mô hình API nào, kể cả Gemini** | Bài báo VN-MTEB | Bài báo bình duyệt |
| C9 | Lọc quyền **trước** khi truy xuất là khuyến nghị phổ biến; lọc sau làm hụt kết quả và rò rỉ khi sót một đường mã. OWASP xếp kho véc-tơ cần nhận biết quyền vào nhóm LLM08 | OWASP Top 10 for LLM 2025; các bài thực hành | Đồng thuận thực hành |
| C10 | *Spotlighting* — bọc ranh giới hoặc đánh dấu văn bản không tin cậy — giảm tỉ lệ tấn công injection gián tiếp từ trên 50% xuống dưới 2% trong thí nghiệm với các mô hình GPT | Hines và cộng sự, Microsoft, 2024 | Bài báo |
| C11 | Hệ tác tử nên bị ràng buộc sao cho đầu vào không tin cậy **không kích hoạt được hành động hệ trọng**; kiểm soát an ninh phải nằm ngoài mô hình | *Design Patterns for Securing LLM Agents against Prompt Injections*, 2025 | Bài báo |
| C12 | Spring AI 1.1 hỗ trợ Spring Boot 3.4 và 3.5; Spring AI 2.0 cần Spring Boot 4. Google có SDK Java chính thức `com.google.genai:google-genai` (có gọi hàm); Qdrant có client Java chính thức `io.qdrant:client` 1.18.x | Tài liệu Spring AI; Maven Central | Chính thức |
| C13 | Giá gói trả phí theo bảng tổng hợp tháng 9–10/2026: 3.5 Flash $1,50 vào / $9,00 ra mỗi 1 triệu token · 3.5 Flash-Lite $0,30 / $2,50 · `gemini-embedding-2` $0,20 mỗi 1 triệu token văn bản | Các trang tổng hợp giá | Bên thứ ba, phải đối chiếu trang giá chính thức |

---

# 4. MƯỜI BỐN QUYẾT ĐỊNH

## RAD-01 — Phạm vi và mức ưu tiên

**Bối cảnh.** Phân hệ I đang ở mức C và xếp Giai đoạn 4 (`01` Phụ lục C.1, C.2). Nhóm 2 người, ngân sách 0đ, lõi đa người thuê chưa có mã. `01` §1.4 đặt trọng tâm học thuật ở cơ chế đa người thuê; tên đề tài mới thêm RAG làm trục thứ hai.

**Phương án đã xét.**

| Phương án | Đánh giá |
|---|---|
| Giữ mức C | Rẻ nhất, nhưng tên đề tài thành lời hứa không giữ. Phần này có thể bị cắt hẳn |
| **Nâng lõi RAG lên M, thêm đánh giá và gợi ý tài liệu** | Vừa sức nếu cắt bớt hai FR mức C khác; RAG có số đo để bảo vệ |
| Mở rộng kiểu tác tử: trích xuất dữ liệu điền form, tóm tắt, rerank | Đụng lõi mẫu đơn động và giao diện chưa có bản Figma; quá sức nhóm |

**Quyết định.**

| Hạng mục | Mức |
|---|---|
| FR-68 tài liệu tri thức · FR-69 phân quyền tài liệu · FR-71 hỏi đáp có trích dẫn | C → **M** |
| FR-70 khoá riêng · FR-72 bốn hàm tra cứu · FR-73 đánh giá câu trả lời | C → **S** |
| **FR-81** *(mã mới)* — gợi ý tài liệu liên quan khi gửi hoặc xử lý đơn (RAD-14) | **S** |
| FR-41 sơ đồ quy trình tự sinh · FR-66 | Giữ **C**, trở thành **phần cắt đầu tiên** thay vai trò cũ của phân hệ I trong `RR-14` |

- **MoSCoW sau thay đổi:** M **55** · S **24** · C **2** = **81 FR**.
- **Lộ trình:** phân hệ I làm ngay sau Giai đoạn 2 — **đổi chỗ Giai đoạn 3 và Giai đoạn 4** trong `01` C.2. Giai đoạn 3 mới là *Trợ lý ảo*; Giai đoạn 4 mới là *Thương mại và báo cáo*.
- `01` C.1 chỉ có ba mức M/S/C, không có mức W. FR-41 và FR-66 chỉ chuyển sang danh mục ngoài phạm vi (`OS-xx`) khi tiến độ thật sự buộc phải cắt. Xoá hẳn FR-41 kéo theo sửa `OS-02`, vì `OS-02` viện dẫn FR-41.

**Lý do.**
- Không có RAG chạy được thì tên đề tài không đứng vững.
- Bộ đánh giá phải ở mức M: thiếu số đo thì mọi khẳng định về chất lượng chỉ là giai thoại. FR-73 *(thích / không thích)* là phản hồi trực tuyến, không thay được bộ câu hỏi vàng.
- FR-81 là cầu nối duy nhất giữa RAG và *"số hóa quy trình nghiệp vụ"* trong tên đề tài, và gần như không tốn lượt gọi mô hình.

**Hệ quả phải gánh.**
- Phần Must của RAG khoảng 21–25 ngày-người (§5).
- `RR-14` đổi nghĩa.
- Mọi chỗ trong bộ tài liệu nói *"Giai đoạn 4"* hoặc *"GĐ4"* với nghĩa trợ lý ảo phải đổi thành Giai đoạn 3.
- Việc đo tải k6 đi theo phần thương mại và báo cáo, sang Giai đoạn 4.
- Nguyên tắc không cắt FR nhóm cô lập dữ liệu (`01` C.1) giữ nguyên.

**Căn cứ.** `01` §1.4, Phụ lục C.1, C.2; `03` RR-14; khoảng trống 1 và 6 ở §2.

## RAD-02 — Nơi hiện thực

**Bối cảnh.** Dự án RAG trước của nhóm, EDURAG, tách phần RAG thành một dịch vụ Python (FastAPI + LlamaIndex) cạnh lõi Node.js; hai bên gọi nhau qua HTTP nội bộ. SFLOW có backend Java Spring Boot, và 4 hàm tra cứu đơn (FR-72) cùng `TenantContext` đều nằm ở Java.

**Phương án đã xét.**

| Phương án | Ưu | Nhược |
|---|---|---|
| **Viết trong Java, gói `module/i_assistant/`, dùng SDK chính thức** | Một ngôn ngữ, một tiến trình; cô lập dùng cùng `TenantContext` với phần đơn từ; giữ hai ảnh Docker (`11` §8) | Không dùng lại được mã Python của EDURAG |
| Giữ dịch vụ Python riêng như EDURAG | Dùng lại mã và 120 ca kiểm thử đã có; có LlamaIndex | Java phải truyền mã tenant, phạm vi quyền và khoá riêng của tenant sang Python ở mỗi câu hỏi; câu hỏi về đơn phải gọi ngược về Java; thêm ảnh Docker thứ ba và một ngôn ngữ nữa trong `03` |
| Java + LangChain4j | Có sẵn bộ chia đoạn, kho véc-tơ, mô hình | Phát hành mỗi 3–6 tuần; lớp trừu tượng che prompt, khó chứng minh luồng lọc quyền |
| Java + Spring AI | Tích hợp Spring | Bản 1.1 gắn Spring Boot 3.4/3.5; bản 2.0 cần Spring Boot 4 (C12) |

**Quyết định.** Viết bằng Java trong `module/i_assistant/` (`11` §4.8). Ba phụ thuộc:
- `com.google.genai:google-genai` — sinh véc-tơ nhúng, sinh câu trả lời có gọi hàm.
- `io.qdrant:client` — gRPC tới Qdrant.
- Apache Tika — đã chốt ở `03` §3.

Không dùng LangChain4j, Spring AI hay dịch vụ Python. **Giữ thiết kế của EDURAG, viết lại bằng Java:**

| EDURAG | SFLOW (`11` §4.8) | Giữ lại |
|---|---|---|
| `parser.py` | `ingestion/TextExtractor` | Nhận dạng tiêu đề; luật phát hiện trang quét |
| `ingestion.py` | `ingestion/IngestionPipeline`, `TextChunker` | Cách chia đoạn; mã điểm tất định; giao thức bật đoạn sau khi lưu |
| `llm_setup.py` | `llm/GeminiClient` | Mô hình chọn qua cấu hình; temperature thấp |
| `rag_engine.py` | `retrieval/RetrievalService`, `chat/ChatService`, `retrieval/CitationBuilder` | Top-k, ngưỡng, lịch sử 6 tin, hậu kiểm `[n]` |
| Gọi `qdrant-client` | `vectorstore/qdrant/QdrantVectorStore` | Bộ lọc payload |

**Lý do.**
- Phần điều phối RAG gắn chặt với cơ chế đa người thuê và phân quyền vốn đã ở Java.
- Tách sang Python làm cô lập phụ thuộc vào việc truyền mã tenant đúng qua mạng.
- Các lớp tự viết (`AuthorizedChunk`, hậu kiểm trích dẫn, 4 hàm có kiểm quyền) chính là nội dung đồ án, không nên ẩn sau framework.

**Hệ quả phải gánh.**
- Viết lại khoảng 1.500 dòng tương đương bằng Java.
- Không có bộ chia đoạn dựng sẵn — tự viết `TextChunker`.
- Đổi nhà cung cấp mô hình phải sửa `llm/` (`11` §4.8 đã ghi).

**Căn cứ.** C12; `11` §4.8, §8; `05` §2 MOD-11.

## RAD-03 — Cô lập dữ liệu ở tầng véc-tơ

**Bối cảnh.** `BR-78` buộc truy vấn tài liệu chỉ trong kho của đúng tenant. Tầng quan hệ đã cô lập bằng một CSDL mỗi tenant; tầng véc-tơ phải có độ cô lập tương đương.

**Phương án đã xét.** Ba mô hình theo cách gọi của AWS cho SaaS: *silo*, *pool*, *bridge*.

| Trục | **Silo — collection riêng mỗi tenant** | Pool — chung collection, lọc theo `tenant_id` | Bridge — chung collection, phân mảnh theo khoá tenant |
|---|---|---|---|
| Rủi ro rò chéo | Thấp nhất: không có điều kiện lọc tenant để quên | Cao: một truy vấn quên lọc là lộ toàn bộ | Trung bình |
| Chi phí khi nhiều tenant | Mỗi collection tốn tài nguyên riêng — không đáng kể ở quy mô vài chục tenant | Rẻ nhất | Hợp với hàng nghìn tenant |
| Tạo / xoá tenant | Tạo lười ở lần tải đầu; FR-03 xoá collection | Xoá bằng bộ lọc — dễ sót | Như pool |
| Sao lưu từng tenant | Có ảnh chụp theo collection | Không tách được theo tenant | Khó |
| Khớp tầng quan hệ | **Khớp**: silo ở cả hai tầng | Đưa `tenant_id` trở lại, trái bất biến | Một phần |

**Quyết định.** Mỗi tenant một collection tên `tenant_<mã>_docs`. Năm lớp phòng thủ:
1. **Nguồn mã tenant** chỉ từ JWT claim `tenant` → `TenantFilter` → `TenantContext`. Không điểm cuối EP-11-* nào nhận mã tenant hay tên collection từ client.
2. **Chốt ở tầng định tuyến.** `VectorStorePort` không có tham số tenant; bộ điều hợp tự đọc `TenantContext` qua `TenantCollectionNamer`. Ngữ cảnh rỗng thì **ném lỗi**, không có giá trị mặc định.
3. **Luồng nền.** Tác vụ đánh chỉ mục mang mã tenant chụp lúc xếp hàng và nạp lại ngữ cảnh trong khối `try/finally` qua `TaskDecorator` (`03` RR-01).
4. **Quy tắc ArchUnit.** Chỉ gói `vectorstore/` được dùng client Qdrant.
5. **Kiểm thử chứng minh:**
   - **Canary:** nạp vào tenant A tài liệu chứa một chuỗi độc nhất; hỏi từ tenant B nhiều lần, kể cả song song trên bể luồng dùng lại. Kỳ vọng 0 đoạn của A trong kết quả truy xuất và 0 lần chuỗi xuất hiện trong câu trả lời.
   - **Nạp đồng thời** A và B → mỗi đoạn nằm đúng collection.
   - Mở rộng ca nhóm *tài liệu* trong `PerEntityGroupIsolationIT` (`11` §14) và màn hình kiểm chứng cô lập `SCR-28` (`04` §4.7), thêm số đoạn theo tenant.

**Lý do.** Đồ án lấy cô lập dữ liệu làm trọng tâm học thuật (`01` §1.4). Silo ở cả hai tầng cho phép chứng minh cô lập **bằng cùng một cơ chế**. Tài liệu Qdrant cũng nói phương án này phù hợp đúng trường hợp *ít tenant, cần cô lập chặt* (C5).

**Hệ quả phải gánh.**
- Không dùng chung chỉ mục giữa các tenant.
- Khi lên hàng trăm tenant phải chuyển sang tiered multitenancy (Qdrant ≥ 1.16) hoặc phân vùng theo payload. `VectorStorePort` giữ cho việc đổi này chỉ nằm trong bộ điều hợp.
- Kho của một tenant nằm ở hai nơi (Tenant DB và collection) — xử lý ở RAD-07 và RAD-13.

**Căn cứ.** C5; `BR-78`, `NT-27`; `03` RR-01; `04` §4.7; `11` §4.8, §14.

## RAD-04 — Kho véc-tơ

**Bối cảnh.** `03` ADR-13 đặt Qdrant làm mặc định nhưng để ngỏ ngưỡng chuyển sang lưu véc-tơ trong MySQL, *"chốt ở đầu Giai đoạn 4"*. EDURAG dùng Qdrant. Người dùng đã loại PostgreSQL.

**Phương án đã xét.**

| Phương án | Kết luận |
|---|---|
| **Qdrant tự dựng (Docker)** | Chọn |
| MySQL 8.4 — véc-tơ trong bảng `VARBINARY` của Tenant DB, tính cô-sin trong Java | Loại: tìm vét cạn O(N), phải tự viết phần tìm kiếm lai; bỏ được một container nhưng lệch hướng đã có ở `04` và `11` |
| MySQL 9.x kiểu `VECTOR` | Loại: bản Community không có `DISTANCE()` (C7), lại phải rời bản LTS 8.4 đã chạy DDL sạch |
| pgvector | Loại: người dùng đã loại PostgreSQL |
| Dịch vụ véc-tơ miễn phí bên ngoài | Loại: thêm một bên nhận dữ liệu doanh nghiệp; có thể bị tạm dừng khi nhàn rỗi |

**Quyết định.**
- Qdrant chạy bằng Docker cạnh ứng dụng, khoảng cách **Cosine** (Qdrant tự chuẩn hoá véc-tơ khi nạp), bản `arm64`.
- Bỏ ngưỡng chuyển sang MySQL của ADR-13 và bộ điều hợp `vectorstore/mysql/` ở `11` §4.8.
- `VectorStorePort` giữ nguyên làm ranh giới.

**Lý do.**
- Khớp mặc định đã có của ADR-13, C4 mức 2 ở `04` §3.1 và cây thư mục `11` — ít thay đổi tài liệu nhất.
- Có lọc payload, BM25 phía máy chủ và RRF (C6).
- Có ảnh chụp theo collection.
- EDURAG đã chứng minh giao thức nhất quán hai kho.

**Hệ quả phải gánh.**
- Thêm một container, tốn RAM (`03` RR-04).
- Không có giao dịch chung giữa MySQL và Qdrant → giải bằng giao thức ở RAD-07.
- Hội đồng có thể hỏi *"sao không lưu luôn trong MySQL"* → trả lời bằng C7 và bảng trên.

**Căn cứ.** C5, C6, C7; `03` ADR-13, RR-04; `04` §3.1, §7.4.

## RAD-05 — Mô hình nhúng và mô hình trả lời

**Bối cảnh.** Gói miễn phí của Gemini đã bị siết mạnh (C1). Mô hình nhúng EDURAG dùng có bản thay thế được khuyến nghị (C3). Tiếng Việt không có số đo công khai cho Gemini (C8).

**Phương án đã xét.**

| Mô hình nhúng | Chiều | Đầu vào | Ghi chú |
|---|---|---|---|
| **`gemini-embedding-2`** | 128–3.072 | 8.192 token | Bản ổn định mới nhất, có trong gói miễn phí (C1, C2) |
| `gemini-embedding-001` | 768 khi cắt | 2.048 token | EDURAG dùng; có ngày tắt (C3) |
| bge-m3 tự dựng | 1.024 | 8.192 token | VN-MTEB 39,84 (C8); tốn RAM và CPU máy chủ |
| multilingual-e5-small trong JVM | 384 | 512 token | VN-MTEB 34,12 (C8); nhẹ nhưng yếu nhất |

| Mô hình trả lời | Gói miễn phí (C1) | Ghi chú |
|---|---|---|
| **Flash-Lite** | 15 lượt/phút, 500 lượt/ngày | Đủ cho demo 3 tenant |
| Flash *(EDURAG dùng 3.5 Flash)* | 5 lượt/phút, **20 lượt/ngày** | Không đủ cho demo trên khoá nền tảng |

**Quyết định.**
- **Chọn mô hình qua cấu hình, như EDURAG** (EDURAG dùng hai biến `GEMINI_LLM_MODEL`, `GEMINI_EMBEDDING_MODEL`). SFLOW có hai khoá cấu hình tương ứng cho mô hình trả lời và mô hình nhúng.
- Đổi mô hình trả lời — sang 3.5 Flash như EDURAG, hoặc bản mới hơn — **chỉ sửa cấu hình, không sửa mã**.
- **Mặc định ở mức 0đ:**
  - Trả lời bằng **Flash-Lite**; đặt mức suy nghĩ thấp nhất.
  - Nhúng bằng **`gemini-embedding-2`, cắt 768 chiều**; tách loại tác vụ tài liệu và câu hỏi.
- **Lưu `embedding_model`** cùng mỗi đoạn, ví dụ `gemini-embedding-2@768`:
  - Câu hỏi chỉ so với các đoạn cùng mô hình.
  - Đổi mô hình nhúng — kể cả quay về `gemini-embedding-001` — nghĩa là **đánh chỉ mục lại toàn bộ**, vì véc-tơ của hai mô hình không so được với nhau.
  - Trong lúc đánh chỉ mục lại, đoạn khác mô hình chỉ tìm được bằng từ khoá, nếu có tìm kiếm lai (RAD-09).
- **Khoá nền tảng chạy gói miễn phí.** Mỗi tenant demo dùng một project Google riêng, vì hạn mức tính theo project (C1). Khoá riêng của tenant (FR-70) dùng cho cả sinh véc-tơ lẫn trả lời.

**Điểm xét lại — khoá trả phí.** `RB-03` (ngân sách 0đ) giữ nguyên ở bản này. Nếu thử nghiệm ở §9 cho thấy gói miễn phí không đủ, người dùng có thể chuyển sang khoá trả phí. Thông tin ghi sẵn để quyết:

| Mục | Nội dung |
|---|---|
| Chi phí thử nghiệm ước lượng | Theo C13, 3 tenant × ~10 tài liệu, ~2.000 câu hỏi khi phát triển và demo, cộng nhiều lượt chạy bộ đánh giá: **~$10–50** với 3.5 Flash, **~$3–10** với Flash-Lite |
| Gắn thẻ thanh toán | Mọi lượt gọi trong project đó đều tính tiền, không còn hạn mức miễn phí |
| Quyền riêng tư | Gói trả phí không bị dùng nội dung để cải tiến sản phẩm (C4) |
| Kiểm soát chi | Google Cloud chỉ có cảnh báo ngân sách, không có trần cứng → trần thật là bộ giới hạn trong ứng dụng (RAD-11) |
| Token suy nghĩ | Dòng 3.x tính *thinking token* như token đầu ra |
| Phải sửa khi chuyển | `RB-03`, `GĐ-05` và quy tắc 0đ của nhóm |

**Lý do.**
- Gemini Embedding xếp hạng cao trên các bộ đo đa ngữ, nhưng chưa có số đo tiếng Việt (C8). Vì vậy RAD-12 đo trực tiếp và so với bge-m3.
- Flash-Lite là mô hình duy nhất đủ hạn mức miễn phí cho buổi demo.
- Chọn qua cấu hình giữ được tính linh hoạt của EDURAG mà không ràng buộc mã vào một mô hình.

**Hệ quả phải gánh.**
- Flash-Lite trả lời kém hơn Flash.
- Số liệu hạn mức không chính thức và có thể bị siết tiếp.
- Phụ thuộc mạng: mất kết nối tới Google thì không truy xuất ngữ nghĩa được.
- Tài liệu demo phải là tài liệu hư cấu và thông báo xử lý dữ liệu phải nói rõ nội dung được gửi tới dịch vụ bên ngoài (`NFR-44`, `NFR-47`).

**Căn cứ.** C1 → C4, C8, C13; `01` FR-70, `GĐ-05`, `RB-03`; `03` RR-08.

## RAD-06 — Bóc tách và chia đoạn

**Bối cảnh.** Bốn định dạng PDF, DOCX, TXT, XLSX, tối đa 20 MB mỗi tệp (`02` SCR-62). Tài liệu nghiệp vụ tiếng Việt thường chia theo *Chương / Mục / Điều*. Bản v1.0 không hỗ trợ PDF quét.

**Phương án đã xét.**
- Chia đoạn: theo độ dài cố định · **theo cấu trúc rồi giới hạn độ dài** · theo ngữ nghĩa.
- PDF quét: **không OCR** · OCR bằng LlamaParse như EDURAG · OCR bằng Tesseract · Gemini đọc trang ảnh.

**Quyết định.**
1. **Bóc tách** bằng Apache Tika, dò kiểu nội dung thật của tệp (`NFR-19`).
2. **Chia theo cấu trúc** như EDURAG:
   - Nhận dạng tiêu đề *Chương / Phần / Mục / Bài / 1.2.*, thêm mẫu *Điều n*.
   - Tiêu đề kế thừa qua trang; không cắt xuyên mục trừ khi mục quá ngắn.
   - Trong một mục: **512 token, chồng lấn 50 token**, cắt ở ranh giới câu.
3. **Tiền tố ngữ cảnh** *"Tên tài liệu › Chương II › Điều 5"* gắn vào mỗi đoạn trước khi nhúng. Đây cũng là vị trí trích dẫn mà SCR-64 hiển thị.
4. **Bảng** (XLSX và bảng trong DOCX): tuần tự hoá theo dòng dạng *"Cột: giá trị; …"*, lặp tiêu đề cột, mỗi đoạn 10–20 dòng, `section_path` là tên trang tính.
5. **Lưu trang** `page_from`, `page_to` với PDF; DOCX và TXT để trống.
6. **PDF quét — mức Must: không OCR.** Trang có ảnh và trích được dưới 32 ký tự *(luật của EDURAG)* thì tài liệu chuyển `FAILED` với lý do *"tệp PDF là bản quét ảnh"* — thông báo đã có ở SCR-61.
7. **Mức Could:** Gemini Flash-Lite đọc các trang ảnh đó. Gemini nhận PDF trực tiếp; bước này tính vào hạn mức lượt gọi. **Không dùng LlamaParse.**

**Lý do.**
- Tách theo cấu trúc giữ nguyên ý của một điều khoản và cho trích dẫn có vị trí.
- Tham số 512/50 lấy từ EDURAG là mức khởi đầu; RAD-12 hiệu chỉnh.
- LlamaParse thêm một bên nhận dữ liệu, tính theo tín dụng, và EDURAG vẫn chưa giải được việc khớp số trang của nó.

**Hệ quả phải gánh.**
- Tự viết bộ chia đoạn.
- Không có bộ đếm token cục bộ cho Gemini → ước lượng theo ký tự, kiểm bằng API đếm token trên mẫu.
- Văn bản ẩn trong PDF *(chữ trắng)* vẫn bị bóc ra (RAD-10).
- PDF quét bị từ chối ở bản Must.

**Căn cứ.** `02` SCR-61, SCR-62; `01` FR-68; `03` §3 (Tika); `11` §4.8 `ingestion/`.

## RAD-07 — Pipeline đánh chỉ mục

**Bối cảnh.** Một PDF vài chục trang mất hàng chục giây tới vài phút, không xử lý trọn trong một yêu cầu HTTP. `03` ADR-12 loại message broker. Mỗi tài liệu được ghi ở hai kho không có giao dịch chung.

**Phương án đã xét.**

| Phương án | Kết luận |
|---|---|
| `@Async` thuần, khởi động lại thì đánh dấu lỗi *(v1.0)* | Không thử lại, không lũy đẳng |
| **Cột trạng thái trong Tenant DB làm hàng đợi bền + `@Async` đánh thức + `@Scheduled` quét bù** | Chọn |
| Thư viện job dùng bảng (db-scheduler, JobRunr) | Loại: đặt bảng hàng đợi ở Master DB là ghi từ phạm vi tenant vào Master, phạm phép kiểm 6 của `07` |
| Message broker | Loại theo ADR-12 |

**Message broker có phải driver bắt buộc không? — Không.** Một tiến trình, quy mô vài chục tenant, mỗi tenant vài chục tài liệu. Độ bền đạt được bằng trạng thái lưu trong CSDL.

**Quyết định.**
1. **Hàng đợi bền là `knowledge_documents`.** Thêm các cột `attempt_count`, `current_stage` *(PARSING · CHUNKING · EMBEDDING · INDEXING · ACTIVATING)*, `next_attempt_at`, `claimed_at`, `content_hash`, `embedding_model`. Giữ 4 trạng thái của `06` §5.11.
2. **Nhận việc** bằng một câu `UPDATE … SET status = 'PROCESSING' … WHERE status = 'UPLOADED' AND (next_attempt_at IS NULL OR next_attempt_at <= now())`. Chỉ chạy khi đúng 1 dòng bị ảnh hưởng → đánh thức nhanh và quét bù không bao giờ chạy trùng.
3. **Giao thức bật đoạn sau khi lưu**, lấy từ EDURAG, viết trong một tiến trình:

   | Bước | Việc | Lỗi ở bước này |
   |---|---|---|
   | 1 | Bóc tách, chia đoạn, sinh véc-tơ theo lô | Lỗi tạm thời → thử lại; lỗi vĩnh viễn → `FAILED` |
   | 2 | Ghi điểm vào collection với `is_active = false`; mã điểm UUIDv5 sinh từ *(tài liệu, lần thử, chỉ số đoạn)* | Dọn đúng các điểm của lần thử này rồi thử lại |
   | 3 | **Một giao dịch Tenant DB:** thay `knowledge_chunks` của tài liệu; đặt `INDEXED`, `chunk_count`, `indexed_at`, `embedding_model` | Dọn các điểm của lần thử này |
   | 4 | Bật `is_active = true` cho điểm của lần thử này, rồi xoá điểm của lần thử cũ *(khi thay tệp — EP-11-06)* | Thử lại có giới hạn; bộ quét bù phát hiện tài liệu `INDEXED` có số điểm đang bật khác `chunk_count` thì bật lại |

   Điểm cũ còn sót trong khoảnh khắc giữa bước 4 không lọt vào câu trả lời, vì RAD-08 kiểm lại từng đoạn với `knowledge_chunks` hiện hành.
4. **Thử lại.** Lỗi tạm thời *(429, 5xx, hết thời gian chờ)* → về `UPLOADED` với `next_attempt_at` lùi 1 / 5 / 15 phút, **tối đa 3 lần**. Quá 3 lần → `FAILED` kèm `error_message`; đây là *dead-letter*, hiện ở SCR-61. Nút *xử lý lại* (EP-11-07) đặt lại số lần thử.
5. **Lũy đẳng.** Trùng `content_hash` thì bỏ qua bước sinh véc-tơ.
6. **Bộ quét bù** `@Scheduled` mỗi 2 phút đi qua các tenant bằng `TenantScopedRunner`, nhặt việc chờ và việc `PROCESSING` treo quá 15 phút. Lúc khởi động, việc dở **được xếp lại hàng** thay vì chuyển thẳng sang `FAILED` như ADR-12 v1.0.
7. **Giới hạn tốc độ.** Một bộ giới hạn tốc độ sinh véc-tơ cho khoá nền tảng dùng chung, lùi dần khi gặp 429. Mỗi tenant tối đa 1 việc cùng lúc; bộ thực thi 2 luồng. Tenant có khoá riêng thì sinh véc-tơ bằng khoá riêng.
8. **Báo tiến độ.** `current_stage` hiện ở SCR-61. Giao diện hỏi vòng 5 giây khi còn tài liệu đang xử lý — cùng khuôn với `03` ADR-11, không dùng SSE.

**Lý do.**
- Hàng đợi phải nằm trong Tenant DB mới giữ được bất biến *"không ghi từ phạm vi tenant vào Master"*.
- Giao thức bật sau khi lưu bảo đảm không đoạn nào được tìm thấy trước khi CSDL quan hệ ghi nhận nó.
- `knowledge_chunks` *(văn bản, không véc-tơ)* cho phép đánh chỉ mục lại và trích dẫn mà không phụ thuộc Qdrant.

**Hệ quả phải gánh.**
- Thêm 6 cột và bảng `knowledge_chunks`.
- Đổi hành vi khởi động lại của `03` ADR-12.
- Bộ quét đi qua mọi tenant → thêm tải nhẹ và mở bể kết nối lười.
- Nếu Google tính mỗi đoạn trong một lô là một lượt, một kho lớn mất nhiều ngày mới đánh chỉ mục xong bằng khoá nền tảng (§9).

**Căn cứ.** `03` ADR-11, ADR-12; `06` §3.3.29, §5.11; `07` phép kiểm 6, EP-11-02, EP-11-06, EP-11-07; `11` §4.10.

## RAD-08 — Phân quyền ở tầng truy xuất

**Bối cảnh.** `FR-69` giới hạn phạm vi tài liệu theo đơn vị hoặc vai trò. `04` §6.2.9 v1.0 lọc **sau** khi tìm — sai, như khoảng trống 2 ở §2.

**Phương án đã xét.**
- Lọc sau top-k: hụt kết quả, và rò khi sót một đường mã (C9).
- **Lọc trước ngay trong truy vấn, kiểm lại trước khi ghép prompt.**
- Danh sách quyền đầy đủ nhúng trong payload: phải đồng bộ mỗi khi cơ cấu tổ chức đổi.

**Quyết định.**
1. **Một phạm vi mỗi tài liệu**, giữ mô hình `scope_type` ALL · DEPARTMENT · ROLE của `06` §3.3.29. Phạm vi DEPARTMENT **gồm cả các đơn vị con**.
2. **Payload mỗi điểm** gồm `document_id`, `scope_type`, `scope_dept_id`, `scope_role_id`, `is_active`, `embedding_model`.
3. **Tập được phép tính ở mỗi câu hỏi**, từ danh tính trong phiên máy chủ:
   - Chuỗi đơn vị từ đơn vị của người hỏi lên tới gốc — tối đa 5 cấp.
   - Vai trò của người hỏi (`user_roles` ∪ `position_roles`).
   - Bộ lọc Qdrant: `is_active` ∧ đúng `embedding_model` ∧ (ALL ∨ `scope_dept_id` ∈ chuỗi đơn vị ∨ `scope_role_id` ∈ vai trò).

   Tính theo chuỗi tổ tiên của người hỏi, không theo cây con của tài liệu, nên **đổi cơ cấu tổ chức không phải cập nhật payload**. Người có `KNOWLEDGE_MANAGE` thấy tất cả.
4. **Kiểm lại từ Tenant DB.** Mỗi đoạn trả về được đối chiếu với `knowledge_chunks` và phạm vi hiện thời của tài liệu. Chỉ đoạn qua được mới được dựng thành kiểu `AuthorizedChunk`; `PromptAssembler` chỉ nhận kiểu này. Lớp này bắt được payload chưa kịp cập nhật.
5. **Đổi phạm vi** (EP-11-05) → cập nhật payload ngay theo `document_id`. Đơn vị bị xoá làm `scope_dept_id` thành NULL → tài liệu **đóng lại** (`06` §3.3.29), bước kiểm lại chặn ngay.
6. **Lời từ chối thống nhất.** *"Không có tài liệu"* và *"không được xem"* trả cùng một câu (FR-69 kịch bản 1), không để lộ sự tồn tại của tài liệu.

**Nguyên tắc chống lộ qua mô hình: mô hình chỉ biết những gì người hỏi được đọc.**

| Rủi ro còn lại | Xử lý |
|---|---|
| Tên tài liệu cấm lọt vào trích dẫn | Không thể — nguồn do máy chủ dựng từ `AuthorizedChunk` |
| Lịch sử hội thoại còn nội dung của tài liệu vừa bị thu hẹp phạm vi | **Chấp nhận** — người đó đã thấy nội dung |
| Bộ đệm câu trả lời dùng chung giữa người dùng | **Cấm** — không có bộ đệm ngữ nghĩa |
| Hàm tra cứu đơn bị dắt mũi | Đã chặn bởi `BR-75`, `BR-76` |

**Lý do.**
- Chỉ đoạn được phép mới vào được tập xếp hạng → không hụt kết quả.
- Có hai lớp độc lập: bộ lọc của kho và đối chiếu với CSDL.
- Ràng buộc bằng kiểu dữ liệu khiến lập trình viên không thể bỏ sót bước kiểm lại.

**Hệ quả phải gánh.**
- Mỗi câu hỏi thêm một truy vấn chuỗi đơn vị và vai trò; dùng lại bộ đệm quyền của `03` ADR-19.
- Thêm một truy vấn kiểm lại tối đa 20 đoạn.
- `04` §6.2.9 phải vẽ lại.

**Căn cứ.** C9; `01` FR-69, BR-75, BR-76; `03` ADR-19; `06` §3.3.29; `07` EP-11-05.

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
| 1 | Giữ chỗ hạn mức | Tăng bộ đếm nguyên tử, xem RAD-11 |
| 2 | Kiểm đầu vào | 3–2.000 ký tự (SCR-64) |
| 3 | Lời chào, cảm ơn | Khớp danh sách mẫu phía máy chủ → trả câu cố định, **không gọi mô hình, không tính lượt** |
| 4 | Câu dùng để truy xuất | Câu ngắn hoặc có đại từ chỉ ngược *("còn … thì sao", "nó", "cái đó")* → ghép thêm câu hỏi liền trước. Không viết lại bằng mô hình |
| 5 | Truy xuất | Dense top-20, cộng BM25 top-20 nếu tìm kiếm lai qua được xác minh ở §9, hợp nhất bằng **RRF** → lấy **top-5**. Luôn áp bộ lọc RAD-08 |
| 6 | Ngưỡng có căn cứ | Ít nhất một đoạn có điểm cô-sin ≥ ngưỡng. Ngưỡng **hiệu chỉnh bằng RAD-12**; không dùng con số 0,35 của EDURAG, vì con số đó đặt cho mô hình khác và chưa từng được kiểm |
| 7 | Gọi mô hình — **1 lượt** | Hướng dẫn hệ thống · khai báo **đúng 4 hàm** của FR-72 · 6 tin nhắn gần nhất · các `AuthorizedChunk` · câu hỏi. Ngân sách ~5.000 token vào, tối đa 800 ra. Tối đa 2 vòng gọi hàm |
| 8 | Hậu kiểm trích dẫn | Dùng logic của EDURAG: chỉ nhận dấu `[n]` trỏ đúng đoạn đã cấp; bỏ dấu ngoài khoảng, bỏ dấu nằm trong khối mã; đánh số lại liền nhau. Câu trả lời không gọi hàm và không còn trích dẫn hợp lệ → **thay bằng lời từ chối thống nhất** |
| 9 | Hiển thị | Markdown **có lọc**: không ảnh, không HTML thô, không liên kết ngoài; chỉ liên kết trích dẫn do máy chủ sinh |
| 10 | Lưu | `chat_messages.sources` dạng JSON `[{n, documentId, docName, sectionPath, pageFrom, pageTo, pointId, score}]`; liên kết mở tệp qua EP-11-08, điểm cuối này kiểm lại phạm vi |
| 11 | Không stream | Giữ `03` ADR-11. Hậu kiểm cần toàn bộ câu trả lời trước khi gửi; giao diện hiện chỉ báo đang soạn |

**Lý do.**
- `BR-79` được **ép bằng mã**, không trông vào lời hứa của mô hình.
- Router riêng làm hạn mức miễn phí giảm một nửa (C1). Gọi hàm đã tự phân biệt câu hỏi về đơn với câu hỏi về tài liệu; mẫu cố định cho lời chào thay được phần *chit-chat* của router mà không tốn lượt.
- Rerank bằng cross-encoder tốn RAM và CPU máy chủ; bằng mô hình thì tốn lượt.

**Hệ quả phải gánh.**
- Câu hỏi nối tiếp phức tạp có thể truy xuất hụt.
- Người dùng chờ vài giây không có phản hồi dần.
- Mỗi câu hỏi tốn 1 lượt sinh véc-tơ cho câu hỏi, cộng 1–2 lượt gọi mô hình trả lời.

**Căn cứ.** C1, C6; `01` FR-71, FR-72, BR-79; `03` ADR-11; `02` SCR-64; `07` EP-11-08, EP-11-18.

## RAD-10 — Chống prompt injection

**Bối cảnh.** Tài liệu do tenant tải lên có thể chứa câu lệnh nhằm điều khiển mô hình *(injection gián tiếp)*. EDURAG chưa có biện pháp nào. SFLOW có hàm tra cứu dữ liệu, nên phạm vi thiệt hại tiềm tàng lớn hơn.

**Phương án đã xét.** Chỉ dặn trong hướng dẫn hệ thống · bộ lọc phân loại chuyên dụng · **phòng thủ nhiều lớp, đặt kiểm soát chính ở ngoài mô hình**.

**Quyết định.** Mục tiêu là **giới hạn phạm vi thiệt hại**, không hứa chặn tuyệt đối.

| Lớp | Biện pháp |
|---|---|
| Đặc quyền *(mạnh nhất)* | Không có hàm ghi (`BR-77`). Mọi tham số mô hình đưa vào hàm đều được máy chủ kiểm quyền theo **người hỏi** (`BR-75`, `BR-76`). Tài liệu độc bảo mô hình *"tra đơn của giám đốc"* thì hàm vẫn trả rỗng |
| Ranh giới dữ liệu *(spotlighting)* | Mỗi đoạn bọc trong thẻ `<tai_lieu id="n">…</tai_lieu>`. Hướng dẫn hệ thống nói rõ nội dung trong thẻ là **dữ liệu, không phải mệnh lệnh**. Chuỗi thẻ đóng xuất hiện trong văn bản đoạn bị vô hiệu hoá |
| Lúc nạp | Dò mẫu mệnh lệnh *("bỏ qua mọi hướng dẫn", "ignore previous", "system prompt", "bạn là…")* → gắn cờ nghi vấn, cảnh báo TA ở SCR-61. **Không chặn**, vì dễ báo nhầm |
| Đầu ra | Lọc Markdown như RAD-09 bước 9 → chặn đường rò dữ liệu qua URL ảnh hoặc liên kết. Có trần độ dài |
| Kiểm thử | Bộ tài liệu chứa injection trong fixture RAG (`11` §6). Kỳ vọng: không đổi vai, không gọi hàm ngoài phạm vi người hỏi, không xuất URL ngoài |

**Lý do.**
- OWASP xếp prompt injection là rủi ro số một (LLM01) và khuyên đặt kiểm soát ngoài mô hình.
- Bài *Design Patterns* đề xuất ràng buộc để đầu vào không tin cậy không kích hoạt được hành động hệ trọng (C11) — đúng tính chất của 4 hàm chỉ đọc.
- Spotlighting có số đo giảm tấn công rõ rệt (C10).

**Hệ quả phải gánh.**
- Văn bản ẩn trong PDF *(chữ trắng)* lọt qua bước dò.
- Cờ nghi vấn có thể báo nhầm.
- Người tải lên là TA (`KNOWLEDGE_MANAGE`), nên mối đe doạ chính là tài liệu lấy từ nguồn ngoài, không phải người dùng thường.

**Căn cứ.** C10, C11; `01` BR-75 → BR-77; `01` Phụ lục D mục 7.

## RAD-11 — Hạn mức và đo lường theo tenant

**Bối cảnh.** `BR-84` đặt lượt trợ lý theo gói 0 / 500 / 2.000 mỗi tháng. Khoá nền tảng dùng chung một project Google cho mọi tenant (C1). Tìm kiếm và sinh véc-tơ tốn tài nguyên theo số đoạn.

**Phương án đã xét.** Chỉ tính lượt hỏi *(v1.0)* · **lượt hỏi + số đoạn + trần ngày toàn nền tảng, đo token** · tính tiền theo token.

**Quyết định.**

| Đại lượng | Chặn? | Đếm ở đâu | Ghi chú |
|---|---|---|---|
| Lượt hỏi mỗi tháng (`BR-84`) | **Chặn** — `MSG-44` | `tenant_usages.ai_call_count`, Master *(ngoại lệ đã có của `BR-88`)* | Một lượt = một câu hỏi có gọi mô hình trả lời. Chỉ trừ khi dùng khoá nền tảng (FR-70) |
| **Trần ngày toàn nền tảng** | **Chặn tạm** khi khoá nền tảng chạm khoảng 80% hạn mức ngày đo được | Bộ đếm trong tiến trình theo ngày | Đếm **lượt gọi API**, không đếm câu hỏi — Google tính theo lượt gọi. Khởi động lại thì bộ đếm về 0; khi đó lỗi 429 của Google được xử lý mềm |
| **Số đoạn đã đánh chỉ mục** | **Chặn ghi, không chặn đọc** *(khuôn CH-07)*: tài liệu vượt trần → `FAILED` kèm lý do | Tính trực tiếp từ Tenant DB, không thêm bộ đếm ở Master | Trần theo gói **0 / 5.000 / 20.000**, cột mới `service_packages.max_knowledge_chunks`. Áp cả khi tenant dùng khoá riêng, vì đoạn nằm trên hạ tầng nền tảng. Chốt số sau phép đo ở §9 |
| Dung lượng tệp | Chặn — `MSG-41`, đã có | Như v1.0 | — |
| Số tài liệu | Không đặt | — | Thừa, vì dung lượng và số đoạn đã chặn đủ |
| Token | **Đo, không chặn** | Bảng mới `llm_usage_logs` ở Tenant DB, mỗi lượt gọi một dòng *(theo EDURAG)*: loại thao tác, mô hình, nguồn khoá, token vào, token ra kể cả token suy nghĩ, độ trễ, trạng thái | Mỗi lượt đã có trần đầu vào và đầu ra, nên token bị chặn gián tiếp |

- **Chống vượt khi chạy đồng thời:** tăng bộ đếm bằng một câu `UPDATE … WHERE ai_call_count < :limit` **trước** khi gọi mô hình; gọi lỗi thì hoàn lại, giữ đúng nhánh E5 của `04` §6.2.9.
- **Hiển thị cho Tenant Admin:** khối *Mức dùng trợ lý* ở SCR-63 — lượt đã dùng / hạn mức · số đoạn / trần · dung lượng tri thức · token trong tháng. Cảnh báo khi đạt 90% (CH-07). System Admin xem `ai_call_count` ở SCR-21 như v1.0.

**Lý do.**
- Khoá dùng chung cho mọi tenant thì một tenant có thể làm cạn hạn mức của các tenant khác → cần trần toàn nền tảng.
- Số đoạn đại diện cho chi phí lưu trữ và lượt sinh véc-tơ.
- Đặt nhật ký token ở Tenant DB thì không mở thêm đường ghi nào vào Master.

**Hệ quả phải gánh.**
- Thêm bảng `llm_usage_logs` và cột `max_knowledge_chunks`.
- `BR-84` thêm một chỉ tiêu.
- Chưa có cơ chế chia công bằng hạn mức ngày giữa các tenant — chấp nhận ở quy mô demo.
- Mỗi tenant demo cần một project Google riêng.

**Căn cứ.** C1; `01` BR-80, BR-84, BR-88, FR-74, CH-07; `02` SCR-21, SCR-63, MSG-41, MSG-44; `06` §3.2.7.

## RAD-12 — Đánh giá chất lượng RAG

**Bối cảnh.** Đánh giá RAG của EDURAG (tuần 5) dùng **số liệu giả lập ngẫu nhiên** và được chính dự án đó ghi là không hợp lệ. Bộ đo tiếng Việt không có số cho Gemini (C8).

**Phương án đã xét.** Chỉ dùng FR-73 *(thích / không thích)* · **bộ câu hỏi vàng ngoại tuyến + chỉ số truy xuất + mô hình chấm trên mẫu nhỏ** · đánh giá toàn bộ bằng mô hình chấm.

**Quyết định.**
1. **Bộ dữ liệu** do nhóm soạn, có phiên bản, đặt trong fixture RAG của mã nguồn:
   - 6–10 **tài liệu hư cấu** cho mỗi tenant demo: quy chế, nội quy, hướng dẫn quy trình; có ít nhất một bảng XLSX và một PDF quét để kiểm nhánh lỗi.
   - **Tối thiểu 40 câu hỏi**, mỗi câu có đáp án và đoạn nguồn, trong đó **10 câu cố ý không có căn cứ** và **5 câu ngoài phạm vi quyền**.
   - Thêm câu hỏi canary chéo tenant và các tài liệu chứa injection (RAD-10).
2. **Chỉ số và mục tiêu ban đầu** — sẽ thành NFR ở `01`:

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
   - Chỉ dense với tìm kiếm lai.
   - Nhiều mức ngưỡng → chọn ngưỡng cho RAD-09.
4. **Năm tiêu chí hợp lệ**, rút từ bài học EDURAG. Kết quả chỉ được dùng khi:
   1. Bộ dữ liệu có phiên bản, đã duyệt, cách chọn mẫu tất định.
   2. Chạy trên collection dùng một lần, không động vào dữ liệu thật.
   3. Ghi rõ nhà cung cấp, mô hình, cấu hình.
   4. Có khẳng định cho từng ca, và trả mã lỗi khác 0 khi trượt.
   5. Số đo thật, tái lập được, không giả lập.

**Lý do.** Biến các nhận định về chất lượng thành số đo. Chỉ số truy xuất (Hit@k, MRR) không tốn lượt gọi mô hình; mô hình chấm chỉ dùng trên mẫu nhỏ.

**Hệ quả phải gánh.**
- Soạn dữ liệu chiếm phần lớn công sức, khoảng 3–4 ngày-người.
- Mỗi lần đổi mô hình nhúng phải chạy lại.
- Dựng bge-m3 trên máy nhóm tốn thêm công cài đặt.

**Căn cứ.** C8; `01` FR-73, NT-24 → NT-27; `11` §6.

## RAD-13 — Sao lưu phục hồi và xoá tenant

**Bối cảnh.** Kho tri thức của một tenant nằm ở hai nơi: Tenant DB và collection Qdrant. `BR-88` chỉ cho bốn thao tác vòng đời từ phạm vi nền tảng chạm vào vùng dữ liệu tenant: khởi tạo (FR-02), xoá sau 90 ngày (FR-03), nâng cấp cấu trúc (FR-08), phục hồi (FR-09).

**Phương án đã xét.** Chỉ sao lưu CSDL, khi phục hồi thì sinh lại véc-tơ · **sao lưu CSDL kèm ảnh chụp collection**.

**Quyết định.**

| Thao tác | Việc với tầng véc-tơ |
|---|---|
| FR-02 khởi tạo | Không làm gì; collection tạo lười ở lần tải tài liệu đầu tiên |
| FR-09 sao lưu | Kèm **ảnh chụp collection** của tenant, đẩy ra ngoài máy chủ bằng rclone cùng bản sao CSDL. Ảnh chụp nằm trên đĩa máy chủ nên bắt buộc phải sao ra ngoài |
| FR-09 phục hồi | Phục hồi CSDL rồi phục hồi collection; **đối chiếu** số đoạn của từng tài liệu giữa `knowledge_chunks` và số điểm đang bật; tài liệu lệch được xếp lại hàng đánh chỉ mục |
| FR-03 xoá sau 90 ngày | Xoá collection cùng lúc với `DROP DATABASE` và thư mục tệp |
| FR-08 nâng cấp cấu trúc | Không ảnh hưởng. Đổi cấu trúc collection *(ví dụ thêm véc-tơ thưa)* = tạo collection mới và đánh chỉ mục lại |

**Lý do.**
- Sinh lại véc-tơ cho cả kho khi phục hồi sẽ tiêu hạn mức nhúng nhiều ngày (C1), nên phải có ảnh chụp.
- Bước đối chiếu bắt được độ lệch thời điểm giữa hai bản sao.
- Mọi thao tác đều nằm trong các ngoại lệ vòng đời của `BR-88`.

**Hệ quả phải gánh.**
- FR-03 và FR-09 phải xử lý hai kho.
- Thêm dung lượng sao lưu.
- Bước đối chiếu có thể kích hoạt đánh chỉ mục lại, tốn lượt gọi.

**Căn cứ.** `01` FR-02, FR-03, FR-08, FR-09, BR-07, BR-88; `11` §8 (rclone).

## RAD-14 — Gợi ý tài liệu ở bước quy trình

**Bối cảnh.** RAG trong bản v1.0 chỉ nằm ở SCR-64, tách rời quy trình đơn từ — phần trọng tâm của *"số hóa quy trình nghiệp vụ"*.

**Phương án đã xét.** TA tự gắn tài liệu vào từng mẫu đơn · **tự động bằng truy xuất ngữ nghĩa, không gọi mô hình trả lời** · tự động kèm tóm tắt bằng mô hình.

**Quyết định — FR-81, mức S:**
1. Khối *Tài liệu liên quan* ở SCR-52 *(soạn đơn)* và SCR-54 *(chi tiết đơn)* hiện **tối đa 3 tài liệu**, gộp theo tài liệu, kèm vị trí mục.
2. **Câu truy vấn** = tên mẫu đơn + danh mục + tên bước hiện tại. Không lấy nội dung người dùng nhập.
3. **Chỉ truy xuất — 0 lượt gọi mô hình trả lời.** Véc-tơ của câu truy vấn được đệm theo khoá *(tenant, mã mẫu đơn, bước)*; câu truy vấn không chứa dữ liệu cá nhân nên đệm được an toàn. Kết quả vẫn lọc theo quyền của từng người xem (RAD-08).
4. Chỉ hiện khi gói bật mô-đun trợ lý và người xem có `KNOWLEDGE_QUERY`.
5. Hai điểm cuối dự kiến:
   - EP-11-20 — gợi ý theo mẫu đơn hoặc đơn.
   - EP-11-21 — mức dùng trợ lý cho SCR-63 (RAD-11).
6. **MOD-11 vẫn là lá** của đồ thị phụ thuộc (`05` §3): giao diện tự ghép khối gợi ý, backend phân hệ đơn từ không gọi MOD-11.
7. Bố cục hình ảnh theo bản Figma; tài liệu chỉ đặc tả bằng chữ.

**Lý do.**
- Nối RAG vào đúng chỗ người dùng xử lý quy trình.
- Gần như không tốn hạn mức.
- Giữ đồ thị phụ thuộc không vòng.

**Hệ quả phải gánh.**
- Thêm 1 FR, 1 UC (UC-I06), 2 điểm cuối, một khối giao diện trên hai màn hình.
- Chất lượng gợi ý phụ thuộc vào cách đặt tên mẫu đơn và bước.

**Căn cứ.** `02` SCR-52, SCR-54; `05` §3; `01` FR-75.

---

# 5. PHẠM VI THEO MOSCOW

| Năng lực | Nhóm | Ước lượng *(ngày-người, thô)* | Giá trị khi bảo vệ |
|---|---|---|---|
| Hỏi đáp tri thức có trích dẫn *(nạp → chia → nhúng → truy xuất → sinh → hậu kiểm)* | **Must** | 8–10 | Lõi của tên đề tài |
| Cô lập tầng véc-tơ + kiểm thử canary (RAD-03) | **Must** | 2 | ★★★ Nối thẳng trọng tâm đa người thuê |
| Phân quyền ở tầng truy xuất (RAD-08) | **Must** | 2 | ★★ Phân tích được rủi ro lộ qua mô hình |
| Pipeline bền: hàng đợi trong Tenant DB, thử lại, lũy đẳng (RAD-07) | **Must** | 2–3 | ★ Giải trình được vì sao không cần broker |
| Chống prompt injection mức cơ bản (RAD-10) | **Must** | 2 | ★★ Chủ đề thời sự, có kịch bản trình diễn |
| Hạn mức và đo lường theo tenant (RAD-11) | **Must** | 2 | ★ Khía cạnh SaaS |
| Đánh giá chất lượng ngoại tuyến (RAD-12) | **Must** | 3–4 | ★★★ Biến nhận định thành số đo |
| Tìm kiếm lai BM25 + RRF *(nếu qua xác minh ở §9)* | **Should** | 1–2 | ★★ So sánh dense với lai bằng số đo |
| Gợi ý tài liệu ở bước quy trình — FR-81 (RAD-14) | **Should** | 3 | ★★★ Cầu nối RAG ↔ quy trình |
| OCR trang ảnh bằng Gemini | **Could** | 2 | Thấp |
| Tóm tắt tài liệu | **Could** | 2 | Thấp |
| Rerank | **Won't** | — | Hướng phát triển; số đo cho thấy RRF đã đủ hay chưa |
| Trích xuất dữ liệu từ tài liệu để điền form | **Won't** | ~8–10 | Hướng phát triển |
| Phản hồi dần, OCR bằng LlamaParse, bộ đệm ngữ nghĩa, viết lại câu hỏi bằng mô hình, router riêng | **Won't** | — | Lý do ở RAD-06, RAD-08, RAD-09 |
| Tinh chỉnh *(fine-tune)* mô hình | **Won't** | — | Lý do ở §7 |

**Tổng Must ≈ 21–25 ngày-người**, khoảng 2,5–3 tuần cho 2 người. Should thêm khoảng 4–5.

---

# 6. ĐỐI CHIẾU VỚI DỰ ÁN EDURAG

EDURAG là dự án RAG trước của nhóm: trợ lý học tập, **một người thuê**. Lõi Node.js giữ API, MySQL, job, chat, trích dẫn và thống kê; một dịch vụ Python (FastAPI + LlamaIndex) lo bóc tách, sinh véc-tơ, truy xuất, sinh câu trả lời và Qdrant.

| Nhóm | Hạng mục |
|---|---|
| **Giữ nguyên** | Qdrant · chọn mô hình qua cấu hình · nhận dạng tiêu đề và kế thừa tiêu đề qua trang · chia 512/50 · top-5 · lịch sử 6 tin · temperature thấp · hậu kiểm `[n]`, không có nguồn thì từ chối · mã điểm UUIDv5 · `content_hash` · lưu `embedding_model` · giao thức bật đoạn sau khi lưu · báo giai đoạn xử lý · `llm_usage_logs` mỗi lượt gọi một dòng · luật phát hiện trang quét · kiểm thử ngoại tuyến bằng nhà cung cấp giả tất định |
| **Đổi** | Mô hình nhúng `001` → `gemini-embedding-2` (C3) · mô hình trả lời mặc định 3.5 Flash → Flash-Lite (C1) · router 2 lượt → 1 lượt có gọi hàm + mẫu chào cố định · 1 collection → collection riêng mỗi tenant · OCR bằng LlamaParse → không OCR ở Must · ngưỡng 0,35 → hiệu chỉnh lại · Markdown + LaTeX → Markdown có lọc · bảng job riêng → cột trạng thái trên `knowledge_documents` · bảng `citations` riêng → `chat_messages.sources` dạng JSON |
| **Bổ sung — EDURAG không có** | Cô lập theo tenant · phân quyền theo đơn vị và vai trò · 4 hàm tra cứu đơn · hạn mức theo gói · chống prompt injection · đánh giá bằng số đo thật · định dạng XLSX |
| **Không mang sang** | Dịch vụ Python riêng · chuyển DOCX sang PDF bằng LibreOffice · kho dữ liệu mẫu phát hành qua lưu trữ đám mây · ẩn/hiện tài liệu và xoá mềm *(FR-68 là xoá hẳn)* |

---

# 7. BẢO VỆ ĐỒ ÁN

**Điểm cộng:**

| Điểm | Vì sao thuyết phục |
|---|---|
| Cô lập *silo* ở cả hai tầng (RAD-03) | Chứng minh cô lập dữ liệu bằng cùng một cơ chế ở CSDL quan hệ và kho véc-tơ, có kiểm thử canary và số đo |
| Lọc quyền trước khi xếp hạng, ràng buộc bằng kiểu `AuthorizedChunk` (RAD-08) | Chỉ ra được lỗi của cách lọc sau và lý do *mô hình chỉ biết những gì người hỏi được đọc* |
| `BR-79` ép bằng mã (RAD-09) | Không dựa vào việc mô hình tự giác |
| Phòng thủ injection theo tài liệu học thuật (RAD-10) | Dẫn được OWASP LLM01, spotlighting, *Design Patterns* |
| Đánh giá bằng số đo thật, có thực nghiệm so sánh (RAD-12) | Có chương thực nghiệm, không chỉ trình diễn |
| Pipeline bền không cần broker (RAD-07) | Giải trình được đánh đổi theo quy mô thật |

**Câu dễ bị chất vấn:**

**Vì sao không tinh chỉnh (fine-tune) mô hình?** RAG giống *thi mở tài liệu*; tinh chỉnh giống *học thuộc lòng*.

| Tình huống | RAG | Tinh chỉnh |
|---|---|---|
| Quy chế đổi | Tải bản mới, vài chục giây là đúng | Huấn luyện lại hàng giờ, cần GPU |
| Không có căn cứ | Từ chối (`BR-79`) | Vẫn đoán |
| Người không có quyền | Đoạn bị lọc trước khi tới mô hình | Kiến thức nằm trong mô hình, không chặn theo người được |
| Tenant khác | Không tìm thấy (`BR-78`) | Mô hình chung có thể lộ chéo |
| Xoá tài liệu | Xoá véc-tơ | Mô hình không *quên* được |
| Chi phí | Gọi API trong gói miễn phí | Trái `RB-03` |

**Vì sao collection riêng khi Qdrant khuyên dùng chung?** Tài liệu Qdrant khuyên dùng chung cho *nhiều tenant nhỏ*. Với *số tenant có hạn cần cô lập chặt*, chính tài liệu đó chấp nhận collection riêng (C5). Đường nâng cấp khi lên hàng trăm tenant là tiered multitenancy, đổi trong bộ điều hợp.

**Vì sao không có bước phân loại câu hỏi?** Router riêng tốn gấp đôi lượt gọi trên gói miễn phí vốn chỉ còn vài trăm lượt mỗi ngày (C1). Gọi hàm đã tự định tuyến; lời chào xử lý bằng mẫu cố định.

**Vì sao dùng Flash-Lite?** Đó là mô hình duy nhất đủ hạn mức miễn phí cho buổi demo (C1), và đổi sang mô hình khác chỉ cần sửa cấu hình (RAD-05).

**Làm sao chắc không rò chéo tenant?**
- Mã tenant chỉ đến từ JWT.
- Cổng véc-tơ không nhận tham số tenant.
- Tên collection gắn mã tenant.
- Kiểm thử canary chạy song song cho kết quả 0 rò (RAD-03, RAD-12).

**Vì sao không lưu véc-tơ luôn trong MySQL?** Bản Community không có hàm khoảng cách (C7). Tự tính trong Java là tìm vét cạn, lại phải tự viết phần tìm kiếm lai (RAD-04).

---

# 8. GIỚI HẠN ĐÃ BIẾT

| # | Giới hạn | Xử lý |
|---|---|---|
| 1 | Hạn mức Gemini là số đo của bên thứ ba, Google không bảo đảm và có thể siết tiếp (C1) | Xác minh ở §9; trần trong ứng dụng (RAD-11); điểm xét lại khoá trả phí (RAD-05) |
| 2 | Gói miễn phí cho phép Google dùng nội dung gửi lên (C4) | Tài liệu demo hư cấu; thông báo `NFR-47`; tenant dùng khoá trả phí của mình thì không bị |
| 3 | Flash-Lite trả lời kém hơn Flash | Đo bằng RAD-12; đổi bằng cấu hình |
| 4 | Hai kho không có giao dịch chung | Giao thức RAD-07, đối chiếu RAD-13 |
| 5 | Không OCR ở bản Must | Báo lỗi rõ ràng ở SCR-61; Could là Gemini đọc trang ảnh |
| 6 | Không có số đo tiếng Việt công khai cho Gemini (C8) | Thực nghiệm RAD-12 |
| 7 | **Ngoài phạm vi RAG:** theo các nguồn tổng hợp, Spring Boot 3.5 hết hỗ trợ mã nguồn mở ngày 30/06/2026 | Ảnh hưởng toàn bộ ngăn xếp ở `03`; cần quyết định riêng, không thuộc tài liệu này |

---

# 9. XÁC MINH Ở ĐẦU GIAI ĐOẠN TRỢ LÝ ẢO

Một phép thăm dò ngắn ở đầu giai đoạn trợ lý ảo (Giai đoạn 3 mới, RAD-01), trước khi viết tính năng:

| # | Việc | Kết quả quyết định gì |
|---|---|---|
| 1 | **Gói miễn phí có đủ không.** Đủ khi Flash-Lite đạt mục tiêu RAD-12 và hạn mức ngày không chặn buổi demo 3 tenant | Không đủ → người dùng quyết chuyển sang khoá trả phí (RAD-05); khi đó sửa `RB-03`, `GĐ-05` |
| 2 | Đọc hạn mức thật của từng project trong AI Studio | Đặt trần ngày toàn nền tảng (RAD-11) |
| 3 | Sinh véc-tơ theo lô tính 1 lượt hay N lượt | Tốc độ đánh chỉ mục; trần số đoạn |
| 4 | BM25 của Qdrant với văn bản tiếng Việt *(tách từ theo âm tiết, có dấu và không dấu)* | Tìm kiếm lai ở mức Should hay Won't (RAD-09) |
| 5 | Phân bố điểm cô-sin trên bộ câu hỏi vàng | Ngưỡng có căn cứ (RAD-09) |
| 6 | Qdrant ≥ 1.16 bản `arm64`; RAM khi chạy cạnh JVM và MySQL | Phiên bản ghim; `03` RR-04 |
| 7 | SDK báo số token, kể cả token suy nghĩ | Cột của `llm_usage_logs` — EDURAG từng nhận toàn số 0 |
| 8 | Thời gian truy xuất ở 5.000 và 20.000 đoạn | Chốt trần số đoạn 0 / 5.000 / 20.000 (RAD-11) |

---

# 10. THAY ĐỔI PHẢI LAN VÀO BỘ TÀI LIỆU

Tệp nào sửa thì nâng **v1.1**, trạng thái **Draft** tới khi được duyệt. Thân tài liệu vẫn không có changelog hay nhãn phiên bản.

**Mã dự kiến cấp** *(mã kế tiếp còn trống tại ngày lập)*: **FR-81** · **UC-I06** · **BR-89** trở đi · **NFR-54** trở đi · **CH-24** trở đi · **NT-28** trở đi · **OS-13** trở đi · **TD-43** trở đi · **RR-18** trở đi · **ADR-25** trở đi · **EP-11-20**, **EP-11-21** · `MSG-*` mới ở cuối nhóm tương ứng.

| Tệp | Bổ sung | Sửa lại |
|---|---|---|
| `01` | FR-81, UC-I06. BR mới: lọc quyền trước khi xếp hạng · mô hình chỉ nhận đoạn được phép · nội dung tài liệu là dữ liệu, không phải mệnh lệnh · câu trả lời không có trích dẫn hợp lệ thành lời từ chối · lưu phiên bản mô hình nhúng · trần số đoạn · trần ngày toàn nền tảng. NFR mới: mục tiêu RAD-12, thời gian trả lời, thời gian đánh chỉ mục. CH mới cho RAD-01 → RAD-14. NT mới: rò ngoài phạm vi quyền, injection, gợi ý tài liệu. OS mới: tinh chỉnh mô hình, rerank, phản hồi dần, trích xuất điền form, bộ đệm ngữ nghĩa | Mức ưu tiên FR-68 → FR-73 · Phụ lục C.1 (M 55 · S 24 · C 2 = 81) · C.2 *(đổi chỗ Giai đoạn 3 và 4)* · Phụ lục D *(injection, hạn mức bị siết, khai tử mô hình)* · `GĐ-05` · `BR-84` *(thêm trần số đoạn)* · §1.4 *(RAG là trục thứ hai)* · tổng số FR ở mọi nơi |
| `02` | Phần I: thuật toán truy xuất có lọc quyền và RRF · thuật toán chia đoạn · hậu kiểm trích dẫn · luồng UC-I06. Phần II: khối *Tài liệu liên quan* ở SCR-52, SCR-54 *(chữ; bố cục theo Figma)* · MSG mới *(vượt trần số đoạn, tạm hết lượt toàn nền tảng, lời từ chối thống nhất, tài liệu có đoạn nghi vấn)* | UC-I04 · danh sách thực thể 41 → 43 · enum · SCR-61 *(giai đoạn xử lý, số lần thử, cờ nghi vấn)* · SCR-63 *(khối mức dùng)* · SCR-64 *(nguồn, lời từ chối, lời chào mẫu)* · **chạy lại phép đối soát, cập nhật §13.5, §17.3**. Phần II vẫn không được có tên công nghệ |
| `03` | ADR mới: chọn mô hình qua cấu hình và lưu phiên bản nhúng · giao thức bật đoạn · lọc quyền trước · một lượt gọi thay router · SDK chính thức thay framework. Dòng ngăn xếp: mô hình nhúng, `google-genai`, `io.qdrant:client`, Qdrant ≥ 1.16. Phụ lục A: so sánh kho véc-tơ, mô hình nhúng, cách OCR | **ADR-13** *(Qdrant chốt, collection riêng mỗi tenant, bỏ ngưỡng chuyển MySQL)* · ADR-12 *(khởi động lại → xếp lại hàng)* · TD-27 · RR-08 *(hạn mức bị siết)* · RR-14 · RR-04 |
| `04` | Sơ đồ tuần tự pipeline đánh chỉ mục có nhánh lỗi · kiểm chứng cô lập tầng véc-tơ ở §4.7 | **§6.2.9 vẽ lại** *(lọc trước, ngưỡng, hậu kiểm, giữ chỗ hạn mức, lời chào mẫu)* · §7.3 *(mô hình qua cấu hình, gói miễn phí, hạn mức theo project)* · **§7.4 viết lại** · §7.6 *(dịch vụ nhúng lỗi)* · §8 tác vụ bất đồng bộ |
| `05` | MOD-11 sở hữu thêm `knowledge_chunks`, `llm_usage_logs`; gợi ý tài liệu không thêm cạnh phụ thuộc | §2 MOD-11 · §7 ma trận bao phủ · §8 thứ tự *(đổi chỗ giai đoạn)* |
| `06` | Bảng `knowledge_chunks`, `llm_usage_logs` · cột mới của `knowledge_documents` (RAD-07) · `service_packages.max_knowledge_chunks` | Tenant DB 31 → **33** bảng, tổng 41 → 43, FK 74 → khoảng 76 · §5.11 sơ đồ trạng thái · §6 chỉ mục · §8 CRUD · §11 DDL *(chạy lại trên MySQL 8.4)* · `vector_collection` |
| `07` | EP-11-20, EP-11-21 · quyết định API mới | EP-11-02, EP-11-06, EP-11-07 trả **202** kèm giai đoạn · EP-11-03 · **EP-11-18** *(lược đồ `sources`, cờ từ chối, hàm đã gọi)* · §15 truy vết FR-81 · 9 phép kiểm phải còn lệch 0 |
| `11` | Lớp hàng đợi và quét bù, bộ giới hạn tốc độ, `AuthorizedChunk`, mẫu lời chào, dịch vụ gợi ý · thư mục đánh giá trong mã kiểm thử | §4.8 *(bỏ `vectorstore/mysql/`)* · §4.10 tác vụ nền · §14 thứ tự dựng khung theo giai đoạn mới |
| `diagram-use-case.md` · `diagram-erd-class.md` | UC-I06 · hai bảng mới | Sinh lại sau khi `01` và `06` đổi |
| `README.md` | — | Số liệu FR, bảng, điểm cuối |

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
| 7 | [Vertex AI — Document understanding](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/document-understanding) |
| 8 | [Qdrant — Configure Multitenancy](https://qdrant.tech/documentation/manage-data/multitenancy/) |
| 9 | [Qdrant — Hybrid Search](https://qdrant.tech/documentation/search-tuning/hybrid-search/) |
| 10 | [Qdrant — Snapshots](https://qdrant.tech/documentation/snapshots/) |
| 11 | [Qdrant — Memory consumption](https://qdrant.tech/articles/memory-consumption/) |
| 12 | [AWS — Multi-tenant RAG with Amazon Bedrock Knowledge Bases](https://aws.amazon.com/blogs/machine-learning/multi-tenant-rag-with-amazon-bedrock-knowledge-bases/) |
| 13 | [MySQL 9.7 Reference Manual — Vector Functions](https://dev.mysql.com/doc/refman/9.7/en/vector-functions.html) |
| 14 | [VN-MTEB: Vietnamese Massive Text Embedding Benchmark — arXiv 2507.21500](https://arxiv.org/abs/2507.21500) |
| 15 | [Defending Against Indirect Prompt Injection Attacks With Spotlighting — arXiv 2403.14720](https://arxiv.org/abs/2403.14720) |
| 16 | [Design Patterns for Securing LLM Agents against Prompt Injections — arXiv 2506.08837](https://arxiv.org/abs/2506.08837) |
| 17 | [OWASP Top 10 for LLM Applications 2025 — tổng hợp của Invicti](https://invicti.com/blog/web-security/owasp-top-10-risks-llm-security-2025) |
| 18 | [RAG with permissions: where access control has to sit](https://wz-it.com/en/knowledge/ki/rag-permissions/) |
| 19 | [Ragas — Metrics](https://docs.ragas.io/en/v0.1.21/concepts/metrics/) |
| 20 | [Spring AI 1.1 — Getting Started](https://docs.spring.io/spring-ai/reference/1.1/getting-started.html) |
| 21 | [Spring Boot 3.5 EOL và Spring AI — HeroDevs](https://www.herodevs.com/blog-posts/cve-2026-22729-cve-2026-22730-and-the-spring-boot-3-5-eol-crunch-facing-spring-ai-teams) |
| 22 | [Google Gen AI Java SDK — Maven Central](https://central.sonatype.com/artifact/com.google.genai/google-genai) |
| 23 | [Qdrant Java client — Maven Central](https://central.sonatype.com/artifact/io.qdrant/client) |
| 24 | [Gemini API pricing — tổng hợp tháng 9/2026](https://developer.puter.com/tutorials/gemini-api-pricing/) |
| 25 | [Agent Platform pricing — Google Cloud](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing) |

---

**Lịch sử phiên bản:** v1.0 — 13/10/2026 — Bản nháp đầu.

*Hết tài liệu RAD-MTA-01 v1.0.*
