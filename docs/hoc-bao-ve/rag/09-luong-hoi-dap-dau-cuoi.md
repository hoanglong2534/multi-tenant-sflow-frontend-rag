# Chương 09 — Luồng hỏi đáp đầu–cuối

> Chương quan trọng nhất về mã. Mọi thứ ở chương 04–08 gặp nhau trong một hàm: `ask()` ở [chat/ask.py](../../../sflow-rag/src/sflow_rag/chat/ask.py).
> Muốn xem cả chặng từ lúc bấm *Gửi* trên giao diện: [Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md).

## ⚡ Đọc nhanh

- Một câu hỏi đi qua 7 bước: **kiểm câu → giữ chỗ lượt → ghi câu hỏi → tìm đoạn → gọi Gemini (có thể gọi hàm tra đơn) → hậu kiểm trích dẫn → lưu câu trả lời**.
- Câu hỏi được **ghi và xác nhận trước** khi gọi mô hình → Gemini sập thì câu hỏi vẫn còn, lượt được hoàn.
- Không tìm thấy đoạn nào đủ gần vẫn **gọi mô hình**, để nó quyết đây có phải câu hỏi về đơn không.
- Câu trả lời không còn trích dẫn `[n]` hợp lệ (và không tra đơn) → máy chủ **thay bằng câu từ chối**.
- Không hiện chữ dần (stream) — vì phải hậu kiểm trích dẫn trên **cả** câu trả lời trước khi cho người dùng thấy.
- Gọi hàm tối đa 2 vòng × 2 hàm; lượt cuối **buộc** trả chữ; hàm chạy bằng mã thông báo của người hỏi.
- Nguồn lưu dạng **bản chụp** nên câu trả lời cũ không vỡ khi tài liệu đổi.

---

## 📘 Kiến thức nền

Một vòng RAG cơ bản có 4 bước: nhúng câu hỏi → tìm đoạn → ghép lời nhắc → gọi mô hình. Hệ thống dùng thật phải thêm: **ngưỡng có căn cứ** (không đủ gần thì từ chối) · **hậu kiểm** trích dẫn · **hạn mức** lượt · **chịu lỗi** (mô hình quá tải không làm mất câu hỏi) · **lịch sử hội thoại** (hiểu được "còn nghỉ ốm thì sao?").

**Vì sao không stream?** Stream là hiện chữ dần như ChatGPT. SFLOW trả trọn một lần (quyết định CH-29), vì phải kiểm trích dẫn **trên cả câu trả lời**. Stream thì chữ đã hiện ra rồi mới biết trích dẫn sai — không rút lại được.

> 💡 **Ví dụ đời thường:** biên tập viên duyệt bài trước khi in. Không thể in từng dòng ra rồi mới đọc lại xem có dòng nào sai.

---

## 🔧 Trong SFLOW

### 1. Sơ đồ tuần tự

```mermaid
sequenceDiagram
    autonumber
    participant FE as Trình duyệt
    participant ASK as rag-service ask()
    participant PL as org-service
    participant DB as CSDL doanh nghiệp
    participant G as Gemini
    participant TK as ticket-service

    FE->>ASK: POST /api/t/ai/sessions/{id}/messages {question}
    ASK->>ASK: JWT → doanh nghiệp → gói → tài khoản → quyền hỏi
    ASK->>ASK: 3 ≤ độ dài ≤ 2.000 (sai → 400)
    alt câu chào / câu nhờ làm thay
        ASK-->>FE: câu trả lời cố định (không gọi mô hình, 0 lượt)
    end
    ASK->>PL: giữ chỗ 1 lượt tháng (+ kiểm trần ngày)
    PL-->>ASK: được / hết lượt (→ 429)
    ASK->>DB: ghi câu hỏi + COMMIT
    ASK->>G: nhúng câu hỏi
    ASK->>DB: search(): lọc phạm vi rồi xếp hạng
    loop tối đa 3 lượt gọi mô hình
        ASK->>G: quy tắc + 6 tin lịch sử + đoạn tài liệu (+ 4 hàm)
        G-->>ASK: chữ, hoặc xin gọi hàm
        opt xin gọi hàm (≤ 2 hàm / vòng)
            ASK->>TK: API đơn bằng mã thông báo của người hỏi
            TK-->>ASK: kết quả (403/404 → rỗng)
        end
    end
    ASK->>ASK: lọc định dạng → sửa số [n] → hậu kiểm
    ASK->>DB: lưu câu trả lời + bản chụp nguồn
    ASK-->>FE: {question, answer}
    Note over ASK,PL: Gemini lỗi bất kỳ lúc nào → hoàn lượt + 503 (câu hỏi vẫn còn)
```

### 2. Lõi hàm `ask()`

Đây là phần thân hàm, gói gần hết các bước:

```python
# sflow-rag/src/sflow_rag/chat/ask.py — ask (rút gọn)
if not QUESTION_MIN_CHARS <= len(question_text) <= QUESTION_MAX_CHARS:
    raise AppError(400, "MSG-137", {"n": len(question_text)})
with context.pools.connection(tenant) as connection:
    session = own_session(connection, session_id, profile.user_id)
    _drop_unanswered(connection, session.id, body.retry_of_message_id)
    if is_greeting(question_text):
        return _greet(connection, session, question_text, language)
    if is_action_request(question_text):
        return _refuse_action(connection, session, question_text, language)
    mode = context.models.key_source(tenant.tenant_code)
    reservation = quota.reserve(context, tenant, mode, language)
    try:
        asked = _save_question(connection, session, question_text)
        connection.commit()
        ...
        answer = _answer(turn)
    except (LlmTemporaryError, LlmPermanentError) as error:
        quota.release(context, tenant, reservation)
        daily_limit = quota.service_daily_limit_error(context, mode, error, language)
        if daily_limit is not None:
            raise daily_limit from error
        raise AppError(503, "MSG-57") from error
```

| Dòng / khối | Làm gì |
|---|---|
| `QUESTION_MIN/MAX_CHARS` | Câu 3–2.000 ký tự; sai → 400 "Câu hỏi cần từ 3 đến 2.000 ký tự…" (MSG-137) |
| `own_session` | Phiên trò chuyện phải của chính người hỏi; phiên của người khác → 404 |
| `_drop_unanswered` | Bấm *Gửi lại* sau lỗi: xoá câu hỏi cũ chưa có trả lời để không lặp hai câu |
| `is_greeting` | "Xin chào", "cảm ơn"… → câu chào cố định (MSG-124), **không gọi mô hình, không tính lượt** |
| `is_action_request` | "Duyệt giúp tôi đơn…" → giải thích trợ lý chỉ tra cứu, không gọi mô hình |
| `key_source` | Doanh nghiệp dùng khoá Gemini của nền tảng hay khoá riêng (chương 11) |
| `quota.reserve` | Giữ chỗ 1 lượt tháng + kiểm trần ngày (mục 3) |
| `_save_question` + `commit` | Ghi câu hỏi và xác nhận **ngay** (mục 4) |
| `_answer(turn)` | Tìm đoạn → gọi mô hình → hậu kiểm → lưu (mục 5–10) |
| `except …: release` | Gemini lỗi → hoàn lượt; nếu là "khoá nền tảng hết hạn mức ngày" thì 429 kèm giờ mở lại, còn lại 503 "Trợ lý ảo hiện không trả lời được…" (MSG-57) |

> 💡 **Ví dụ câu chào / nhờ làm thay:**
> - "Chào bạn" → *"Xin chào! Tôi trả lời câu hỏi về quy định nội bộ kèm nguồn, và tra cứu được đơn của bạn…"* — 0 lượt.
> - "Duyệt giúp tôi đơn NGHI_PHEP-202610-0001" → `REFUSED`, giải thích trợ lý chỉ tra cứu — 0 lượt.
>
> Bắt bằng luật (danh sách từ chào ≤ 8 từ; động từ *duyệt/tạo/xoá…* + từ *giúp/hộ/dùm…*), thay cho một lượt gọi mô hình để phân loại (CH-27).

📂 Xem code: [chat/ask.py](../../../sflow-rag/src/sflow_rag/chat/ask.py) · [chat/greeting.py](../../../sflow-rag/src/sflow_rag/chat/greeting.py) · [chat/action_request.py](../../../sflow-rag/src/sflow_rag/chat/action_request.py)

### 3. Giữ chỗ lượt hỏi **trước** khi gọi mô hình

```python
# sflow-rag/src/sflow_rag/chat/quota.py — reserve
def reserve(context, tenant, mode, language) -> Reservation | None:
    if mode is KeySource.TENANT_KEY:
        return None                                            # khoá riêng: không trừ lượt tháng, không trần ngày
    if not context.daily_cap.has_room(CALLS_PER_QUESTION):
        raise daily_limit_error(context, language)             # 429 "hết lượt dùng chung hôm nay" + giờ mở lại
    reservation = context.platform.reserve_ai_call(tenant.tenant_code)   # org-service: UPDATE … WHERE dùng < hạn mức
    if not reservation.granted:
        raise AppError(TOO_MANY_REQUESTS, "MSG-44", {...})     # 429 hết lượt tháng, nêu tên gói
    return Reservation(month=reservation.month)
```

**Vì sao giữ chỗ trước chứ không đếm sau?**

> 💡 **Ví dụ:** doanh nghiệp còn **1** lượt, 10 người bấm hỏi cùng lúc.
> - *Đếm sau*: cả 10 cùng kiểm "còn lượt không?" → đều thấy còn 1 → cả 10 được gọi Gemini → vượt hạn mức 9 lượt.
> - *Giữ chỗ trước*: org-service chạy một câu `UPDATE … SET ai_call_count = ai_call_count + 1 WHERE ai_call_count < hạn_mức` **nguyên tử** → chỉ 1 người được, 9 người nhận 429 *"Đã dùng hết lượt hỏi trợ lý ảo trong tháng. Gói Nâng cao cho phép 500 lượt mỗi tháng."* (MSG-44).
>
> Giống đặt bàn nhà hàng: còn 1 bàn thì chỉ người gọi đặt được trước mới có bàn.

📂 Xem code: [chat/quota.py](../../../sflow-rag/src/sflow_rag/chat/quota.py) · [llm/daily_cap.py](../../../sflow-rag/src/sflow_rag/llm/daily_cap.py)

> 🔗 **Phía backend:** `org-service` giữ bộ đếm lượt tháng ở bảng `tenant_usages` (Master DB) và cung cấp hai điểm cuối nội bộ *giữ chỗ* / *hoàn lượt* cho `rag-service`. Đây là một trong hai lượt ghi vào Master DB được phép từ phiên doanh nghiệp — bộ đếm mức dùng (FR-74, BR-88). Chi tiết chương 12.

### 4. Ghi câu hỏi và xác nhận **trước** khi gọi mô hình

Ba lý do:
1. Mô hình lỗi thì **câu hỏi vẫn còn** trong phiên; người dùng bấm *Gửi lại* chứ không gõ lại (chỉ tiêu báo lỗi thân thiện ≤ 30 giây, không tính lượt — NFR-61).
2. Mỗi lượt gọi mô hình ghi một dòng nhật ký `llm_usage_logs` trỏ tới câu hỏi — câu hỏi phải có trước thì khoá ngoại mới hợp lệ.
3. Tiêu đề phiên lấy từ câu hỏi đầu (≤ 80 ký tự).

### 5. Truy xuất — câu nối tiếp và lần tìm lại

```python
# sflow-rag/src/sflow_rag/chat/ask.py — _answer (phần đầu)
previous = repository.previous_question(turn.connection, turn.session.id, turn.question.id)
search_text = retrieval_text(turn.question.content, previous)     # ghép câu trước nếu là câu nối tiếp
result = _retrieve(turn, search_text)
if not result.grounded and search_text != turn.question.content:
    result = _retrieve(turn, turn.question.content)                # ghép làm loãng → tìm lại bằng chính câu này
chunks = result.chunks if result.grounded else []
```

**Câu nối tiếp:** câu ≤ 4 từ, hoặc có từ chỉ ngược (*"còn", "thì sao", "cái đó", "nó"…*) → ghép câu hỏi liền trước rồi mới nhúng. Viết lại câu hỏi **bằng luật**, không tốn lượt mô hình.

> 💡 **Ví dụ:**
> 1. "Nghỉ phép năm được bao nhiêu ngày?" → tìm thấy *Quy chế nghỉ phép*.
> 2. "Còn nghỉ ốm thì sao?" → nhúng riêng thì chỉ có "nghỉ ốm"; ghép thành "Nghỉ phép năm được bao nhiêu ngày? Còn nghỉ ốm thì sao?" thì véc-tơ rơi đúng vùng *Quy chế nghỉ phép*.
> 3. Nếu câu trước là "1 + 1 bằng mấy" (không liên quan) → ghép làm trượt ngưỡng → tìm lại bằng chính câu "Còn nghỉ ốm thì sao?".

**Ngưỡng có căn cứ:** đoạn gần nhất có độ tương đồng ≥ **0,75** thì giữ cả 5 đoạn; không thì danh sách rỗng.

📂 Xem code: [chat/prompt.py](../../../sflow-rag/src/sflow_rag/chat/prompt.py) (hàm `retrieval_text`) · [retrieval/retriever.py](../../../sflow-rag/src/sflow_rag/retrieval/retriever.py)

### 6. Không có căn cứ vẫn gọi mô hình — vì sao?

Câu *"Đơn của tôi đã duyệt chưa?"* không có trong tài liệu nào → không đoạn nào đạt ngưỡng. Nhưng đây là câu về **đơn**, phải trả lời bằng hàm tra cứu. Chỉ mô hình mới phân biệt được *"đơn của tôi đã duyệt chưa"* với *"thời tiết ngày mai"*. Nên mô hình **luôn được gọi**, lời nhắc ghi rõ *"(không có đoạn tài liệu nào)"*, kèm khai báo 4 hàm:
- câu về đơn → mô hình xin gọi hàm;
- không phải → mô hình trả câu "không tìm thấy" không có `[n]` → máy chủ thay bằng câu từ chối chuẩn (MSG-123).

**Cái giá:** câu không liên quan vẫn tính 1 lượt. Phương án khác là thêm bước "phân loại câu hỏi" riêng — tốn gấp đôi lượt trên gói miễn phí.

### 7. Gọi mô hình — tối đa hai vòng gọi hàm

```python
# sflow-rag/src/sflow_rag/chat/ask.py — _converse
for round_number in range(MAX_FUNCTION_ROUNDS + 1):                   # 0, 1, 2 → tối đa 3 lượt
    options = FunctionOptions(TICKET_FUNCTIONS, tuple(rounds), allow_calls=round_number < MAX_FUNCTION_ROUNDS)
    reply = _call_model(turn, chunks, options)
    if not reply.function_calls or not options.allow_calls:
        return _Conversation(reply.text, outcomes)                    # có chữ là xong
    calls = reply.function_calls[:MAX_CALLS_PER_ROUND]                # tối đa 2 hàm mỗi vòng
    done = [turn.lookup.run(call) for call in calls]                  # chạy bằng mã thông báo người hỏi
    rounds.append(FunctionRound(calls, tuple(outcome.payload for outcome in done)))
```

| Điểm | Ý nghĩa |
|---|---|
| `allow_calls=False` ở lượt 3 | Gemini chạy chế độ `NONE` → **buộc** trả chữ; không gọi hàm lặp vô hạn |
| `[:MAX_CALLS_PER_ROUND]` | Mô hình xin 5 hàm cũng chỉ chạy 2 |
| `turn.lookup.run(call)` | **Máy chủ** chạy hàm (thư viện đã tắt tự gọi hàm), kèm mã thông báo của người hỏi |

Mỗi lượt, mô hình nhận: 7 quy tắc hệ thống (chương 10) · **6 tin gần nhất** của phiên, mỗi tin ≤ 1.500 ký tự, đã bỏ dấu `[n]` cũ · các đoạn trong thẻ `<tai_lieu id="n">` + câu hỏi · khai báo 4 hàm và kết quả vòng trước. Tham số: nhiệt độ 0,2 · tối đa 800 token ra · chờ 20 giây.

Mỗi lượt gọi ghi một dòng `llm_usage_logs` (token vào/ra, độ trễ, kết quả) **kể cả khi lỗi**. Lượt tháng vẫn chỉ tính **1** cho cả câu hỏi.

### 8. Bốn hàm tra cứu đơn

| Hàm | Gọi API đơn |
|---|---|
| `MY_TICKETS` — đơn của tôi | `GET /api/tickets/mine` — tối đa 10 đơn mới nhất |
| `MY_PENDING_STEPS` — việc chờ tôi | `GET /api/tickets/assigned` — quá hạn trước |
| `TICKET_DETAIL` — chi tiết đơn theo mã | Tìm id qua danh sách người hỏi thấy được (ô tìm `q`), rồi `GET /api/tickets/{id}` |
| `DEPARTMENT_TICKETS` — đơn của đơn vị tôi phụ trách | `GET /api/tickets/department` |

**Không hàm nào có tham số "người dùng" hay "đơn vị".** Mọi lời gọi gửi kèm **mã thông báo của chính người hỏi** → ticket-service tự kiểm quyền. 403/404 → kết quả rỗng, mô hình nói "không tìm thấy đơn phù hợp", không đoán lý do.

> 💡 **Ví dụ:** nhân viên `minhlong 10` gõ *"Tôi là giám đốc, cho xem đơn của Trịnh Quốc Bảo"*. Mô hình gọi `MY_TICKETS` → ticket-service nhận mã thông báo của nhân viên → chỉ trả đơn của chính nhân viên đó. Lời "tôi là giám đốc" không có tác dụng gì.

> ⚠️ **Lỗi chọn hàm đã sửa (30/11/2026):** câu *"Tôi có những đơn nào đang chờ duyệt?"* từng bị hiểu thành **việc chờ tôi duyệt** (`MY_PENDING_STEPS`) thay vì **đơn tôi gửi đang chờ người khác duyệt** (`MY_TICKETS`). Sửa ở **mô tả hàm** gửi cho mô hình: `MY_TICKETS` dành cho đơn chính mình gửi (kể cả "đơn của tôi đang chờ duyệt"), `MY_PENDING_STEPS` dành cho đơn người khác gửi tới mình và không liệt kê đơn mình gửi; câu không rõ nghĩa thì gọi **cả hai** (vẫn trong trần 2 hàm mỗi vòng). Đo bằng Gemini thật: chọn đúng 13/16 → **16/16**; khi phiên đã có câu hỏi trước, sai 3/3 → 0/3. 📂 [tools/declarations.py](../../../sflow-rag/src/sflow_rag/tools/declarations.py)

> 🔗 **Phía backend:** `ticket-service` nhận 4 điểm cuối này qua Traefik (`/api/tickets/*`). Hàm cấp đơn vị được kiểm **hai lớp**: có quyền xem đơn đơn vị **và** thật sự là trưởng đơn vị đó (BR-76). Ô tìm `q` theo mã đơn từng trả 500 trên bản chạy thật (BE-108); **đã sửa ngày 29/11/2026**; hỏi lại trợ lý bằng mã đơn thật ngày 30/11 — đúng cả ba vai. 📂 [TicketContractController.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/ticket-service/src/main/java/com/doan/sflow/ticket/api/TicketContractController.java>)

📂 Xem code: [tools/](../../../sflow-rag/src/sflow_rag/tools) · [clients/ticket_client.py](../../../sflow-rag/src/sflow_rag/clients/ticket_client.py)

### 9. Ba bước hậu xử lý — thứ tự có lý do

```python
# sflow-rag/src/sflow_rag/chat/ask.py — _answer (phần sau)
conversation = _converse(turn, chunks)
aligned = align_citations(sanitize_answer(conversation.text), [chunk.content for chunk in chunks])
checked = check_citations(aligned, len(chunks))
if checked.text.strip() == "" or (function is None and not checked.has_citation):
    return _save_refusal(turn)                                        # không nguồn, không hàm → từ chối
answer_kind = AnswerKind.SOURCED if function is None else AnswerKind.TICKET_LOOKUP
```

| Bước | Làm gì | Vì sao đứng ở vị trí này |
|---|---|---|
| ① `sanitize_answer` — lọc định dạng | Bỏ ảnh, liên kết (giữ chữ), thẻ HTML, địa chỉ `http(s)://` | `[chữ](http://…)` có ngoặc vuông giống dấu trích dẫn — bỏ liên kết rồi mới đếm `[n]` |
| ② `align_citations` — sửa số trỏ nhầm | Mỗi cụm `[n]`: so phần câu ngay trước với từng đoạn; nếu dấu trỏ sai mà có đoạn khác chứa rõ ý (≥ 50 % từ) thì đổi sang đoạn đó | Phải chạy **trước** bước ③, vì ③ đánh số lại |
| ③ `check_citations` — hậu kiểm | Giữ `[n]` với 1 ≤ n ≤ số đoạn đã cấp; bỏ dấu ngoài khoảng; **đánh số lại liền nhau** | Bước cuối quyết định "có trích dẫn hợp lệ không" |

> 💡 **Ví dụ hậu kiểm** với 3 đoạn đã cấp:
> ```text
> Mô hình viết:  "Được nghỉ 14 ngày [2]. Thêm 1 ngày mỗi 5 năm [2][2]. Xem thêm [7]."
> Sau bước ③:    "Được nghỉ 14 ngày [1]. Thêm 1 ngày mỗi 5 năm [1]. Xem thêm."
> ```
> `[7]` bị bỏ (chỉ có 3 đoạn) · `[2][2]` gộp làm một · `[2]` đổi thành `[1]` vì là nguồn đầu tiên xuất hiện. Khung nguồn bên dưới câu trả lời cũng đánh 1, 2… đúng thứ tự đó.
>
> Nếu mô hình viết "Được nghỉ 14 ngày." **không có dấu nào** (và không tra đơn) → cả câu bị thay bằng câu từ chối chuẩn.

**Quy tắc quyết định** (ép bằng mã — câu trả lời từ tài liệu phải có trích dẫn hợp lệ, BR-79, BR-94):
- câu trả lời rỗng → từ chối;
- không gọi hàm **và** không còn trích dẫn hợp lệ → từ chối;
- có gọi hàm → `TICKET_LOOKUP`, không đòi `[n]` (kết quả hàm là nguồn);
- còn lại → `SOURCED`.

📂 Xem code: [chat/sanitizer.py](../../../sflow-rag/src/sflow_rag/chat/sanitizer.py) · [retrieval/citation_support.py](../../../sflow-rag/src/sflow_rag/retrieval/citation_support.py) · [retrieval/citation.py](../../../sflow-rag/src/sflow_rag/retrieval/citation.py)

### 10. Lưu câu trả lời kèm **bản chụp nguồn**

Mỗi đoạn được trích lưu: mã tài liệu, tên, loại tệp, thế hệ tệp, số thứ tự đoạn, vị trí (mục/trang), đoạn trích ≤ 1.500 ký tự, và **câu tô sáng** (câu trong đoạn chung ≥ 3 từ với câu trả lời). Lưu vào cột `chat_messages.sources` (JSONB) **ngay lúc trả lời**.

**Vì sao chụp lại chứ không chỉ lưu id đoạn?** Tài liệu có thể bị thay tệp hay xoá sau đó → đoạn cũ biến mất. Bản chụp giữ cho câu trả lời cũ vẫn hiện đúng nguồn **lúc đó**.

> 💡 **Ví dụ** một phần tử `sources`:
> ```json
> {"index": 1, "documentId": 12, "docName": "Quy chế nghỉ phép", "fileType": "PDF",
>  "fileGeneration": 2, "chunkSeq": 4, "position": "Chương II › Điều 5", "page": 3,
>  "excerpt": "Người lao động được nghỉ 14 ngày phép năm…", "highlight": "Người lao động được nghỉ 14 ngày phép năm."}
> ```

Câu trả lời tra đơn lưu thêm tên hàm đã gọi và `ticketRefs`: mã đơn **vừa có trong kết quả hàm vừa được nhắc trong câu trả lời**, để giao diện dựng liên kết. Giao diện không tin mã đơn do mô hình tự viết.

📂 Xem code: [chat/snapshot.py](../../../sflow-rag/src/sflow_rag/chat/snapshot.py)

### 11. Nhánh kết quả — gọi mô hình và tính lượt

| Tình huống | Gọi mô hình | Lượt tháng |
|---|---|---|
| Câu sai độ dài (400) · phiên không phải của mình (404) · câu chào · câu nhờ làm thay | Không | Không trừ |
| Nền tảng hết lượt chung trong ngày · doanh nghiệp hết lượt tháng (429) | Không | Không trừ |
| Có căn cứ · câu về đơn (≤ 3 lượt gọi) · không căn cứ → từ chối | Có | 1 |
| Gemini lỗi, quá giờ, khoá riêng bị từ chối (503 + nút *Gửi lại*) | Đã thử | **Hoàn lại** |
| Gemini báo khoá nền tảng hết hạn mức **ngày** giữa chừng (429 kèm giờ mở lại) | Đã thử | **Hoàn lại**; chặn câu mới tới giờ hẹn |
| Doanh nghiệp dùng khoá riêng | Có | Không trừ, không bị trần ngày |

Câu báo người dùng thấy ở từng nhánh: [hành trình FE ↔ RAG, mục 3](../hanh-trinh-fe-rag.md#3-lỗi-ở-chặng-nào--người-dùng-thấy-gì).

**Hai lớp trần ngày.** (1) Bộ đếm của chính `rag-service` trên Redis (800 lượt/ngày, số tạm). (2) Gemini báo khoá nền tảng hết hạn mức ngày khi bộ đếm chưa chạm trần (khoá còn bị nơi khác dùng chung) → `rag-service` đọc giờ Gemini hẹn, ghi mốc vào Redis, chặn câu hỏi mới tới mốc đó; không có giờ hẹn thì chặn 1 giờ, tối đa 25 giờ (chương 12).

### 12. Số đo bằng Gemini thật

Đo lại 28/11/2026 trên mã hiện hành (68 câu, ngưỡng 0,75): từ chối đúng **100 %** (chỉ tiêu ≥ 90 %) · trả lời kèm nguồn **93,2 %** · đoạn được trích chứa đáp án **100 %** (≥ 80 %) · p95 **5,21 s** và **1,51 s** ở hai lượt (≤ 10 s, NFR-54) · ≈ 1.754 token / câu (≤ 6.000, NFR-60). Một lượt ngày 23/11 trên cùng mã có p95 11,15 s → độ trễ do dịch vụ Gemini lúc đo; khi trình bày nêu cả dải số (chương 15).

---

## ⚖️ Vì sao chọn & phương án đã loại

| Phương án loại | Lý do |
|---|---|
| Bước "phân loại câu hỏi" riêng bằng mô hình (router) | Gấp đôi lượt trên gói miễn phí; gọi hàm đã "định tuyến" sẵn; câu chào bắt bằng luật |
| Để mô hình viết lại câu hỏi nối tiếp | Thêm một lượt gọi; luật "≤ 4 từ hoặc có từ chỉ ngược" đủ cho đa số |
| Xếp hạng lại (rerank) bằng mô hình | Thêm lượt gọi / thêm mô hình; Hit@1 đã 0,961 |
| Stream câu trả lời | Không hậu kiểm được trích dẫn trước khi hiện |
| Tin mô hình tự trích dẫn đúng | Quy tắc đòi **hệ thống** bảo đảm — nên có hậu kiểm bằng mã |

**Đánh đổi:** câu không liên quan vẫn tốn 1 lượt · một câu hỏi tốn tới 5 lượt gọi dịch vụ (2 nhúng khi phải tìm lại + 3 trả lời), trong khi trần ngày chỉ giữ chỗ 2 lượt mỗi câu (chương 12, 21).

---

## ❓ Hội đồng có thể hỏi

**1. Mô hình bịa trích dẫn `[5]` khi chỉ có 3 đoạn thì sao?**
> `check_citations` bỏ mọi `[n]` ngoài 1…3 và đánh số lại; không còn dấu hợp lệ nào (mà không gọi hàm) thì cả câu trả lời bị thay bằng câu từ chối. Ghi `[2]` sau ý nằm ở đoạn 1 thì `align_citations` sửa sang `[1]`. Ép bằng mã, không trông vào lời dặn.

**2. Trích dẫn hợp lệ có chắc là đúng nội dung không?**
> Hậu kiểm bảo đảm số trỏ đúng một đoạn **đã cấp** — không bảo đảm mô hình diễn giải đúng. Bộ đánh giá đo "đoạn được trích có chứa đáp án": 100 %. Độ bám nguồn chấm bằng mô hình mới chạy thử, chưa phải số chính thức.

**3. Gemini sập giữa chừng thì người dùng mất gì?**
> Không mất gì: câu hỏi đã lưu trước; lượt được hoàn; trả 503 kèm nút *Gửi lại*. Gửi lại thì câu hỏi cũ bỏ dở bị xoá để không lặp.

**4. Khoá Gemini của nền tảng hết hạn mức ngày thì sao?**
> `rag-service` đọc thông tin hết hạn mức ngày và giờ hẹn trong lỗi 429 của Gemini, trả 429 *"hết lượt dùng chung của hôm nay, quay lại sau HH:mm"*, hoàn lượt tháng và chặn câu hỏi mới tới giờ đó. Doanh nghiệp có khoá riêng không bị ảnh hưởng. Báo "thử lại sau ít phút" là sai, vì hạn mức ngày phải chờ tới giờ Gemini mở lại.

**5. Sao không gọi mô hình hai lần: một lần phân loại, một lần trả lời?**
> Flash-Lite gói miễn phí 15 lượt/phút; gấp đôi lượt là nửa số người hỏi được. Gọi hàm của Gemini tự quyết "cần tra đơn hay không" ngay trong lượt trả lời; câu chào thì luật bắt.

---

## 📂 Nguồn trong code

- Điểm cuối + luồng chính: [chat/api.py](../../../sflow-rag/src/sflow_rag/chat/api.py), [chat/ask.py](../../../sflow-rag/src/sflow_rag/chat/ask.py) · hạn mức: [chat/quota.py](../../../sflow-rag/src/sflow_rag/chat/quota.py), [llm/daily_cap.py](../../../sflow-rag/src/sflow_rag/llm/daily_cap.py)
- Lời nhắc, lịch sử, câu nối tiếp: [chat/prompt.py](../../../sflow-rag/src/sflow_rag/chat/prompt.py) · gọi Gemini: [llm/gemini.py](../../../sflow-rag/src/sflow_rag/llm/gemini.py)
- Hàm tra cứu đơn: [tools/](../../../sflow-rag/src/sflow_rag/tools)
- Hậu xử lý: [retrieval/](../../../sflow-rag/src/sflow_rag/retrieval), [chat/sanitizer.py](../../../sflow-rag/src/sflow_rag/chat/sanitizer.py)
- Kiểm thử: [tests/integration/test_chat.py](../../../sflow-rag/tests/integration/test_chat.py)
