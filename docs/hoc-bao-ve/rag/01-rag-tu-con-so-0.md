# Chương 01 — RAG từ con số 0

> Chương nền: dựng đủ khái niệm để đọc các chương sau. Ví dụ lấy từ tài liệu hư cấu của dự án ([quy-che-nghi-phep.md](../../../sflow-rag/tests/fixtures/rag/source/minhlong/quy-che-nghi-phep.md)) và bộ câu hỏi vàng ([golden-set.json](../../../sflow-rag/tests/fixtures/rag/golden-set.json)).

## ⚡ Đọc nhanh

- Mô hình ngôn ngữ **đoán từ tiếp theo**, nên khi không biết vẫn trả lời trôi chảy nhưng sai — gọi là **ảo giác**.
- **RAG** = tìm đoạn tài liệu liên quan trước, dán vào lời nhắc, rồi mới hỏi mô hình → biến "thi đóng sách" thành "thi mở sách".
- Mỗi đoạn chữ được biến thành **véc-tơ 768 số**; hai đoạn gần nghĩa có véc-tơ gần nhau (đo bằng **cô-sin**).
- SFLOW không tin mô hình: đoạn gần nhất < **0,75** thì từ chối; câu trả lời không có trích dẫn `[n]` hợp lệ thì máy chủ thay bằng lời từ chối.
- Chọn RAG chứ không **fine-tune**: cập nhật tức thì, có nguồn, lọc được theo quyền, 0 đồng.
- HNSW là "bản đồ nhiều tầng" tìm láng giềng nhanh; đã đo không mất kết quả so với quét tuần tự.

---

## 📘 Kiến thức nền

### 1. Mô hình ngôn ngữ lớn (LLM) và ảo giác

**LLM** (Large Language Model) là chương trình được huấn luyện trên lượng chữ rất lớn để làm đúng một việc: **đoán từ tiếp theo**. Hỏi "Thủ đô Việt Nam là", nó đoán "Hà Nội" vì cụm này gặp rất nhiều lần. Gemini Flash-Lite — mô hình SFLOW dùng để trả lời — là một LLM như vậy.

> 💡 **Ví dụ đời thường:** LLM giống một người đọc rất nhiều sách nhưng **không được mở sách khi trả lời**. Hỏi "Quy chế nghỉ phép của Công ty Minh Long cho nghỉ mấy ngày?" — nó **chưa bao giờ đọc** quy chế đó, nhưng vẫn phải đoán, nên trả một số nghe hợp lý: "12 ngày" (mức Bộ luật Lao động). Quy chế thật ghi **14 ngày**. Câu trả lời trôi chảy, tự tin, nhưng sai và không có nguồn để kiểm — đó là **ảo giác** (hallucination).

Với trợ lý tra quy định nội bộ, ảo giác là lỗi nặng nhất: nhân viên tin "12 ngày" rồi lên kế hoạch nghỉ sai.

### 2. RAG — sinh câu trả lời có tăng cường truy xuất

**RAG** (Retrieval-Augmented Generation): đừng bắt mô hình nhớ. Trước khi hỏi, **tìm** đoạn tài liệu liên quan, **dán** vào lời nhắc, rồi dặn *"chỉ trả lời dựa trên các đoạn này, ghi số đoạn sau mỗi câu"*.

> 💡 **Ví dụ đời thường:** biến bài **thi đóng sách** thành **thi mở sách**. Thí sinh vẫn là người cũ (mô hình không đổi), nhưng được mở đúng trang cần đọc.

```mermaid
flowchart LR
    Q["Câu hỏi:<br/>Mỗi năm tôi được nghỉ phép bao nhiêu ngày?"] --> E["Nhúng câu hỏi<br/>→ véc-tơ 768 số"]
    E --> S["Tìm đoạn gần nhất<br/>trong kho đoạn"]
    S --> P["Ghép lời nhắc:<br/>quy tắc + các đoạn + câu hỏi"]
    P --> M["Gemini Flash-Lite<br/>trả lời"]
    M --> C["Máy chủ kiểm<br/>trích dẫn [n]"]
    C --> A["14 ngày làm việc … [1]"]
```

RAG có hai pha:

| Pha | Khi nào | Làm gì | Chương |
|---|---|---|---|
| **Đánh chỉ mục** | Một lần, khi tải tài liệu lên | Bóc chữ → chia đoạn → nhúng từng đoạn → lưu véc-tơ | 05, 06, 07 |
| **Hỏi đáp** | Mỗi câu hỏi | Nhúng câu hỏi → tìm đoạn → ghép lời nhắc → gọi mô hình → kiểm trích dẫn | 08, 09, 10 |

### 3. Embedding — biến chữ thành toạ độ

**Mô hình nhúng** (embedding model) biến một đoạn chữ thành một dãy số cố định độ dài, gọi là **véc-tơ**. SFLOW dùng `gemini-embedding-2`, cắt còn **768 số** mỗi đoạn. Mô hình được huấn luyện sao cho **hai đoạn cùng nghĩa cho hai véc-tơ gần nhau**, kể cả khác chữ: "nghỉ phép năm" gần "phép hằng năm", xa "định mức nhiên liệu".

> 💡 **Ví dụ đời thường:** bản đồ. Mỗi đoạn văn là một điểm. Đoạn về nghỉ phép cụm ở một góc, đoạn về lương ở góc khác. Câu hỏi cũng được đặt lên bản đồ; muốn trả lời thì lấy các điểm **gần câu hỏi nhất**. Bản đồ thật có 768 chiều thay vì 2.

**Cơ sở dữ liệu véc-tơ** là nơi lưu các điểm và tìm nhanh điểm gần nhất. SFLOW dùng **pgvector** — phần mở rộng của PostgreSQL — nên kho véc-tơ nằm ngay trong CSDL của từng doanh nghiệp (chương 07).

### 4. Độ tương đồng cô-sin — tính tay

Hai véc-tơ "gần nhau" đo bằng **góc** giữa chúng: góc càng nhỏ, nghĩa càng giống.

$$\cos(\vec a,\vec b)=\frac{\vec a\cdot\vec b}{\lVert\vec a\rVert\,\lVert\vec b\rVert}=\frac{\sum a_i b_i}{\sqrt{\sum a_i^2}\,\sqrt{\sum b_i^2}}$$

Giá trị từ −1 (ngược hẳn) qua 0 (không liên quan) tới 1 (cùng hướng).

> 💡 **Ví dụ 3 chiều** — mỗi chiều đếm một ý (nghỉ, phép, lương):
>
> | Véc-tơ | Toạ độ | Ứng với |
> |---|---|---|
> | **q** câu hỏi | (1, 1, 0) | "nghỉ phép mấy ngày?" |
> | **D1** | (3, 2, 0) | Điều 4 *Quy chế nghỉ phép* |
> | **D2** | (1, 0, 2) | "nghỉ không lương thì trừ lương" |
> | **D3** | (0, 0, 4) | *Quy chế lương thưởng* |
>
> - ‖q‖ = √(1+1+0) = √2 ≈ 1,414
> - **q·D1** = 1·3 + 1·2 + 0 = 5; ‖D1‖ = √13 ≈ 3,606 → cos = 5 / 5,099 ≈ **0,981**
> - **q·D2** = 1; ‖D2‖ = √5 ≈ 2,236 → cos = 1 / 3,162 ≈ **0,316**
> - **q·D3** = 0 → cos = **0**
>
> Xếp hạng D1 > D2 > D3. Lấy **top-1** được đúng Điều 4.

Hai chi tiết SFLOW dùng thật:
1. **Khoảng cách cô-sin** = 1 − cos. Toán tử `<=>` của pgvector trả **khoảng cách**, nên câu SQL viết `1 - distance AS similarity`.
2. **Chuẩn hoá về độ dài 1.** Véc-tơ đã chuẩn hoá thì cô-sin chính là tích vô hướng — tính nhanh hơn. SFLOW chuẩn hoá mọi véc-tơ Gemini trả về.

**Bộ nhúng giả** (dùng ở máy phát triển và kiểm thử, khi chưa có khoá Gemini) chính là ví dụ 3 chiều phóng to: mỗi từ (đã bỏ dấu) cộng 1 vào một chiều chọn theo mã băm của từ, rồi chuẩn hoá. Hai câu **chung nhiều từ** thì cô-sin cao — nhưng nó **không hiểu nghĩa** ("nghỉ ốm" và "ốm đau" khác từ thì không gần). Vì vậy chạy thật phải dùng Gemini.

📂 Xem code: [llm/fake.py](../../../sflow-rag/src/sflow_rag/llm/fake.py) (hàm `fake_vector`) · [llm/gemini.py](../../../sflow-rag/src/sflow_rag/llm/gemini.py) (hàm `_normalize`)

### 5. Chia đoạn (chunking)

Không nhúng cả tệp 50 trang thành một véc-tơ — véc-tơ "trung bình" của 50 trang không gần câu hỏi nào. Tài liệu được cắt thành **đoạn** (chunk) cỡ vài trăm từ, mỗi đoạn một véc-tơ. Chia tốt là:
- **theo cấu trúc** — không cắt giữa Điều 4 và Điều 5;
- **có chồng lấn** — đoạn sau lặp vài câu cuối đoạn trước, để câu ở ranh giới không mất ngữ cảnh;
- **mang theo vị trí** — đoạn nhớ mình thuộc "Chương II › Điều 4" để trích dẫn nói được nguồn.

SFLOW cắt khoảng **512 token ≈ 1.536 ký tự**, chồng lấn **≈ 150 ký tự**, theo tiêu đề *Chương / Mục / Điều…* (chương 05).

> **Token** là đơn vị chữ mô hình đếm, cỡ một mẩu từ. Gemini không có bộ đếm token chạy trên máy, nên SFLOW ước **3 ký tự ≈ 1 token**.

### 6. top-k và ngưỡng có căn cứ

- **top-k**: lấy k đoạn gần nhất. SFLOW lấy **20 ứng viên rồi giữ 5**.
- **Ngưỡng có căn cứ**: nếu đoạn gần nhất vẫn **không đủ gần**, coi như "không có tài liệu nào nói tới" và từ chối, thay vì để mô hình bịa. SFLOW đặt **0,75**, chọn bằng cách quét trên bộ câu hỏi vàng (chương 15).

> 💡 **Ví dụ:** câu *"Thời tiết Hà Nội ngày mai thế nào?"* vẫn có một đoạn "gần nhất", vì mọi câu tiếng Việt văn phong hành chính đều "hơi giống" nhau. Đo bằng Gemini:
> - câu **không có** đáp án: độ giống đoạn đầu trung vị **0,683**, cao nhất **0,715**;
> - câu **có** đáp án: thấp nhất **0,712**, trung vị **0,795**.
>
> Ngưỡng 0,75 nằm giữa hai đám. Không có ngưỡng thì *luôn* có 5 đoạn để mô hình bám vào mà bịa.

### 7. Tìm láng giềng gần đúng (ANN) và HNSW

Có 20.000 đoạn. Tính cô-sin với **cả 20.000** rồi sắp xếp là **quét tuần tự** — đúng tuyệt đối nhưng chậm dần khi kho lớn. **ANN** (Approximate Nearest Neighbor) chấp nhận *thỉnh thoảng bỏ sót* để nhanh hơn nhiều lần.

**HNSW** (Hierarchical Navigable Small World) dựng một **đồ thị nhiều tầng**: mỗi đoạn là một đỉnh nối với vài đỉnh gần nó; tầng trên thưa, tầng dưới dày. Tìm từ tầng trên, mỗi bước nhảy sang láng giềng gần câu hỏi hơn, rồi xuống tầng.

> 💡 **Ví dụ đời thường:** tìm một địa chỉ bằng bản đồ nhiều tầng — đi cao tốc tới thành phố gần nhất, xuống quốc lộ tới thị xã, cuối cùng đi phố.

```mermaid
flowchart TB
    subgraph L2["Tầng 2 — rất thưa"]
        A2((A)) --- F2((F))
    end
    subgraph L1["Tầng 1"]
        A1((A)) --- C1((C)) --- F1((F)) --- H1((H))
    end
    subgraph L0["Tầng 0 — mọi đoạn"]
        A0((A)) --- B0((B)) --- C0((C)) --- D0((D)) --- E0((E)) --- F0((F)) --- G0((G)) --- H0((H))
    end
    A2 -.xuống.-> A1
    F2 -.xuống.-> F1
    C1 -.xuống.-> C0
    F1 -.xuống.-> F0
```

| Tham số | Nghĩa | Mặc định | SFLOW |
|---|---|---|---|
| `m` | Mỗi đỉnh nối tối đa bao nhiêu láng giềng | 16 | mặc định |
| `ef_construction` | Lúc dựng, xét bao nhiêu ứng viên | 64 | mặc định |
| `ef_search` | Lúc tìm, giữ bao nhiêu ứng viên | 40 | **100** |

`ef_search` lớn hơn thì ít bỏ sót hơn nhưng chậm hơn; SFLOW tăng lên 100 vì bộ lọc quyền loại bớt kết quả (chương 08). Đã đo: HNSW và quét tuần tự cho **cùng Hit@5 = 0,961** trên bộ thử — không mất kết quả ở quy mô này.

### 8. Trả lời có căn cứ và trích dẫn

**Có căn cứ** nghĩa là mọi ý trong câu trả lời phải lấy được từ đoạn tài liệu đã cấp. Cách làm:
1. Đánh số các đoạn `[1]`, `[2]`… trong lời nhắc.
2. Dặn mô hình ghi `[n]` sau mỗi câu lấy từ đoạn n.
3. **Kiểm bằng mã** sau khi mô hình trả lời: dấu `[n]` trỏ ra ngoài bị xoá; không còn dấu hợp lệ nào thì **máy chủ thay cả câu trả lời bằng lời từ chối**. Mô hình "hứa" là chưa đủ (chương 09).

### 9. Gọi hàm (function calling)

Có câu hỏi không nằm trong tài liệu mà trong **dữ liệu nghiệp vụ**: *"Đơn nghỉ phép của tôi duyệt chưa?"*. Gọi hàm cho phép mô hình **xin** máy chủ chạy một hàm đã khai báo:

```mermaid
sequenceDiagram
    participant S as rag-service
    participant M as Gemini
    participant T as ticket-service
    S->>M: Lời nhắc + khai báo 4 hàm
    M-->>S: Xin gọi MY_TICKETS(statuses=[PENDING])
    S->>T: GET đơn của tôi (mã thông báo của chính người hỏi)
    T-->>S: 3 đơn
    S->>M: Kết quả hàm
    M-->>S: "Bạn có 3 đơn, NGHI_PHEP-202610-0003 đang chờ duyệt…"
```

**Mô hình không tự chạy được gì.** Nó chỉ trả về *tên hàm + tham số*; máy chủ quyết có chạy không và chạy với quyền của ai. Bốn hàm của SFLOW đều **chỉ đọc** và **không có tham số "người dùng"**, nên mô hình không thể xin "xem đơn của người khác".

### 10. RAG so với fine-tune và "nhồi cả tài liệu"

| Tiêu chí | **RAG** (SFLOW chọn) | **Fine-tune** | **Nhồi cả tài liệu** |
|---|---|---|---|
| Cách làm | Tìm đoạn liên quan, dán vào lời nhắc | Huấn luyện thêm mô hình | Dán toàn bộ kho vào mỗi lời nhắc |
| Cập nhật quy chế mới | Tải lên, vài phút là hỏi được | Huấn luyện lại | Tức thì |
| Trích dẫn nguồn | Có — đoạn nào, trang nào | Không | Khó kiểm |
| Phân quyền theo người | Lọc đoạn **trước** khi đưa mô hình | Không làm được | Phải dựng kho riêng mỗi người |
| Quên tài liệu đã xoá | Xoá đoạn là xong | Không quên được | Tức thì |
| Chi phí | ~1.750 token mỗi câu | Tốn GPU | Hàng trăm nghìn token mỗi câu |
| Từ chối khi không có căn cứ | Có | Không chắc | Không chắc |

> 💡 **Ví dụ số:** Flash-Lite nhận tới ~1 triệu token đầu vào, nên về lý thuyết nhồi được cả kho. Nhưng chỉ tiêu trung bình ≤ 6.000 token mỗi câu (NFR-60) và gói miễn phí giới hạn số lượt mỗi phút. Một câu hỏi của SFLOW thực tế dùng trung bình **≈ 1.750 token**.

---

## 🔧 Trong SFLOW — nhìn tổng thể

Một vòng hỏi đáp trên dữ liệu mẫu (doanh nghiệp `minhlong`, người hỏi là nhân viên Nhóm Ca sáng):

1. Câu hỏi: *"Mỗi năm tôi được nghỉ phép bao nhiêu ngày?"*
2. Nhúng câu hỏi → tìm trong kho đoạn của **CSDL riêng** Minh Long, chỉ trong các đoạn người này **được đọc**.
3. Đoạn gần nhất là Điều 4 *Quy chế nghỉ phép*, có câu *"được nghỉ hằng năm 14 ngày làm việc"*.
4. Độ giống ≥ 0,75 → có căn cứ → ghép lời nhắc, gọi Flash-Lite.
5. Trả lời *"14 ngày làm việc, hưởng nguyên lương [1]; cứ đủ 5 năm được thêm 1 ngày [1]."* → máy chủ kiểm `[1]` hợp lệ → lưu kèm **bản chụp nguồn** (tên tài liệu, "Chương II › Điều 4", đoạn trích).

Câu *"Thời tiết Hà Nội ngày mai thế nào?"*: đoạn gần nhất dưới 0,75 → mô hình được gọi **không kèm đoạn nào** (để nó quyết có cần tra đơn không) → không có trích dẫn → máy chủ trả câu từ chối chuẩn *"Tôi không tìm thấy căn cứ trong các tài liệu nội bộ bạn được xem…"*.

Trạng thái: ✅ đã đo bằng Gemini thật trên bộ 68 câu và đã chạy trên bản thật `sflow.io.vn` với khoá Gemini thật.

---

## ⚖️ Vì sao chọn & phương án đã loại

- **RAG, không fine-tune** (mục ngoài phạm vi OS-13): cập nhật nhanh, có nguồn, lọc quyền được, quên được, không tốn tiền. Fine-tune còn trái ràng buộc ngân sách 0 đồng.
- **Không nhồi cả kho** vào lời nhắc: vượt trần token, vượt hạn mức gói miễn phí, và quan trọng nhất là không lọc được theo quyền từng người.
- **Có ngưỡng có căn cứ** thay vì luôn lấy top-5 — chọn bằng số đo trên bộ câu hỏi vàng.
- **Đánh đổi:** RAG chỉ tốt bằng bước tìm kiếm — tìm trượt thì mô hình không có gì để trả lời (Hit@5 là chỉ số cần theo dõi). Câu cần **tổng hợp cả tài liệu** ("tóm tắt toàn bộ quy chế") không hợp với top-5 đoạn — giới hạn cố ý (chương 21).

---

## ❓ Hội đồng có thể hỏi

**1. RAG khác gì "đưa tài liệu cho ChatGPT đọc"?**
> Ý tưởng là một, nhưng SFLOW làm ba việc mà dán tay không làm được: chỉ đưa **đoạn người hỏi được đọc** (lọc trong câu SQL), chỉ trả lời khi đoạn **đủ gần** (ngưỡng 0,75), và **kiểm trích dẫn bằng mã** rồi thay bằng lời từ chối nếu không hợp lệ. Ba việc này nằm ở máy chủ, không phụ thuộc mô hình có "ngoan" hay không.

**2. Sao không fine-tune cho mô hình "hiểu" doanh nghiệp?**
> Fine-tune làm kiến thức tan vào trọng số: không trích được nguồn, không lọc theo quyền từng người, không quên được tài liệu đã xoá, phải huấn luyện lại mỗi lần sửa quy chế, tốn GPU. RAG dùng nguyên mô hình đã huấn luyện sẵn, chỉ đổi phần dữ liệu đưa vào.

**3. Cô-sin 0,75 nghĩa là gì?**
> Là cô-sin góc giữa véc-tơ câu hỏi và véc-tơ đoạn gần nhất. Câu có đáp án có độ giống đoạn đầu từ 0,712 tới 0,847 (trung vị 0,795), câu không có đáp án cao nhất 0,715. Quét ngưỡng 0,05 → 0,90 rồi chọn điểm cân bằng nhất ra 0,75. Con số này chỉ đúng cho `gemini-embedding-2` @768; đổi mô hình nhúng thì phải quét lại.

**4. HNSW là gần đúng, có bỏ sót tài liệu không?**
> Về lý thuyết có. SFLOW đo trực tiếp: HNSW và quét tuần tự cho Hit@5 bằng nhau 0,961. Ngoài ra đặt `ef_search = 100` và bật quét lặp, để bộ lọc quyền không làm hụt kết quả.

**5. Mô hình gọi hàm có tự truy cập dữ liệu được không?**
> Không. Mô hình chỉ trả tên hàm và tham số. `rag-service` chạy hàm bằng **mã thông báo của chính người hỏi**, nên ticket-service chỉ trả đơn người đó được xem.

**6. Embedding có phải là "mã hoá" dữ liệu không? Lộ véc-tơ có lộ nội dung không?**
> Không phải mã hoá: véc-tơ là toạ độ ngữ nghĩa, không giải ngược chính xác ra chữ, nhưng vẫn có thể suy ra phần nào nội dung. Vì vậy véc-tơ được bảo vệ như dữ liệu gốc: nằm trong CSDL riêng của doanh nghiệp, cùng lớp cô lập với tài liệu (chương 04).

---

## 📂 Nguồn trong code

- Véc-tơ 768, bộ nhúng giả, chuẩn hoá: [llm/](../../../sflow-rag/src/sflow_rag/llm)
- Kích thước đoạn, chồng lấn: [ingestion/limits.py](../../../sflow-rag/src/sflow_rag/ingestion/limits.py)
- top-k, ngưỡng: [config.py](../../../sflow-rag/src/sflow_rag/config.py)
- `<=>`, `ef_search`: [vectorstore/pg_vector_store.py](../../../sflow-rag/src/sflow_rag/vectorstore/pg_vector_store.py)
- Kiểm trích dẫn: [retrieval/citation.py](../../../sflow-rag/src/sflow_rag/retrieval/citation.py)
- Bốn hàm tra cứu đơn: [tools/declarations.py](../../../sflow-rag/src/sflow_rag/tools/declarations.py)
- Tài liệu mẫu, câu hỏi vàng: [tests/fixtures/rag/](../../../sflow-rag/tests/fixtures/rag)
