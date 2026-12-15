# Chương 11 — Mô hình và khoá

## ⚡ Đọc nhanh

- Hai mô hình, chọn qua cấu hình: **`gemini-embedding-2`** @768 chiều (nhúng) + **`gemini-flash-lite-latest`** (trả lời). Lý do chính: hạn mức gói miễn phí.
- `gemini-embedding-2` nhận loại tác vụ bằng **tiền tố trong chữ** (`title: … | text: …`, `task: search result | query: …`), không phải trường `task_type`.
- Lỗi Gemini chia **tạm thời** (429, 408, 5xx) và **vĩnh viễn** (khoá sai, mô hình sai); 429 còn đọc thêm *hết hạn mức ngày hay phút* và *giờ hẹn gọi lại*.
- Doanh nghiệp dán **khoá Gemini riêng** được: mã hoá **AES-256-GCM**, giao diện chỉ thấy bản che.
- Khoá riêng hỏng thì **không lùi về khoá nền tảng** — công bằng hạn mức, lỗi phải lộ để sửa.

---

## 📘 Kiến thức nền

### Mô hình nhúng và mô hình trả lời là hai mô hình khác nhau

| | Mô hình nhúng | Mô hình trả lời |
|---|---|---|
| Vào | Một đoạn chữ | Quy tắc + lịch sử + lời nhắc |
| Ra | Một véc-tơ số cố định độ dài | Chữ (hoặc yêu cầu gọi hàm) |
| Gọi khi | Đánh chỉ mục (mỗi đoạn) và mỗi câu hỏi | Mỗi câu hỏi (1–3 lượt) |
| Đổi mô hình thì | Phải **nhúng lại toàn bộ kho** — véc-tơ hai mô hình không so được | Chỉ đổi cấu hình |

### Loại tác vụ khi nhúng

Mô hình nhúng được huấn luyện để biết **chữ này là tài liệu hay câu hỏi tìm kiếm**. Câu hỏi ngắn, đoạn tài liệu dài; báo đúng loại thì véc-tơ hai bên khớp nhau tốt hơn.

### Khoá API và gói miễn phí

Gọi Gemini cần một **khoá API**. Gói miễn phí giới hạn **số lượt mỗi phút và mỗi ngày theo từng project**. SFLOW có hai loại khoá:
- **khoá nền tảng** — của nhà vận hành SFLOW, dùng chung cho các doanh nghiệp;
- **khoá riêng** — doanh nghiệp tự dán khoá của mình, dùng hạn mức riêng.

---

## 🔧 Trong SFLOW

### 1. Hai mô hình mặc định — đổi bằng biến

Đổi mô hình **chỉ cần đổi biến** `EMBEDDING_MODEL`, `CHAT_MODEL`. Mã không gắn vào tên mô hình nào, trừ đúng một chỗ: cách gửi loại tác vụ cho `gemini-embedding-2` (mục 2).

Hạn mức gói miễn phí đo bằng script khảo sát:

| Mô hình | Hạn mức đo được |
|---|---|
| `gemini-flash-lite-latest` | **15 lượt / phút** (lượt thứ 15 bị 429, chờ 18 s); nhận tới ~1 triệu token vào |
| `gemini-embedding-2` | **100 lượt / phút**, **mỗi đoạn trong lô tính một lượt** |
| Hạn mức **ngày** | Chưa đo được chính xác — `AI_DAILY_CALL_CAP = 800` là số tạm (chương 12). Thực tế khoá đã từng hết hạn mức nhúng ngày khi chạy đánh giá liên tục |

📂 Xem code: [config.py](../../../sflow-rag/src/sflow_rag/config.py) · [eval/results/gemini-probes.md](../../../sflow-rag/eval/results/gemini-probes.md)

### 2. Gọi mô hình nhúng — tiền tố loại tác vụ

```python
# sflow-rag/src/sflow_rag/llm/gemini.py — _embedding_2_input
def _embedding_2_input(text: str, task_type: str) -> str:
    if task_type == DOCUMENT_TASK:
        title, separator, content = text.partition("\n")
        if not separator:
            title, content = "none", text
        return f"title: {title} | text: {content}"     # dòng đầu = "Tên tài liệu › Chương › Điều" (chương 05)
    return f"task: search result | query: {text}"
```

> 💡 **Ví dụ thật** — câu hỏi gửi đi:
> ```text
> task: search result | query: Mỗi năm tôi được nghỉ phép bao nhiêu ngày?
> ```
> Đoạn Điều 4 gửi đi:
> ```text
> title: Quy chế nghỉ phép › Chương II. Nghỉ hằng năm › Điều 4. Số ngày nghỉ hằng năm | text: Người lao động làm đủ 12 tháng …
> ```

Véc-tơ trả về được **chuẩn hoá về độ dài 1** và kiểm **đúng 768 số** — sai chiều là lỗi vĩnh viễn, để không bao giờ ghi véc-tơ lệch vào cột `vector(768)`.

> 💡 **Bài học có thật:** bản đầu gửi trường `task_type` cho `gemini-embedding-2` → dịch vụ trả **400**, trợ lý trên bản chạy thật báo *"Trợ lý ảo hiện không trả lời được"* với mọi câu hỏi. Sửa sang tiền tố rồi **đo lại toàn bộ** — chính lần đo lại đó chọn ra ngưỡng mới **0,75** (chương 15). Tài liệu công nghệ của dự án vẫn ghi `task_type`; mã chỉ dùng trường đó cho mô hình **khác** `gemini-embedding-2`.

📂 Xem code: [llm/gemini.py](../../../sflow-rag/src/sflow_rag/llm/gemini.py)

### 3. Gọi mô hình trả lời

- Hướng dẫn hệ thống tách riêng;
- nhiệt độ **0,2** — thấp để bám tài liệu, ít "sáng tạo";
- tối đa **800 token** ra; chờ tối đa **20 giây**;
- khai 4 hàm; lượt cuối buộc trả chữ; tắt tự gọi hàm của thư viện (chương 09);
- token vào / ra lấy từ dịch vụ báo; không có thì ước 3 ký tự / token.

Mức "suy nghĩ" (thinking) để mặc định: khảo sát cho thấy đặt ngân sách suy nghĩ = 0 bị từ chối 400, và dịch vụ không báo số token suy nghĩ.

### 4. Phân loại lỗi

```python
# sflow-rag/src/sflow_rag/llm/gemini.py — _classify
if error.code == TOO_MANY_REQUESTS:                                 # 429
    details = _error_details(error)
    return LlmTemporaryError(detail, rate_limited=True,
                             daily_quota=_is_daily_quota(details),  # hạn mức bị vượt có "PerDay" không
                             retry_after=_retry_delay(details))     # giờ dịch vụ hẹn, ví dụ "18607s"
if error.code == REQUEST_TIMEOUT:
    return LlmTemporaryError(detail, timed_out=True)                # 408
if isinstance(error, errors.ServerError):
    return LlmTemporaryError(detail)                                # 5xx, ví dụ 503 "high demand"
return LlmPermanentError(detail)                                    # 400, 401, 403: khoá sai, mô hình sai
```

> 💡 **Ví dụ thân lỗi 429 hết hạn mức ngày** (rút gọn) mà mã đọc:
> ```json
> {"error": {"code": 429, "details": [
>   {"@type": "…QuotaFailure", "violations": [{"quotaId": "EmbedContentRequestsPerDayPerProjectPerModel-FreeTier"}]},
>   {"@type": "…RetryInfo", "retryDelay": "18607s"}]}}
> ```
> → `daily_quota = True` (có chữ `PerDay`), `retry_after` ≈ 5 giờ 10 phút.

Lỗi quyết định hành vi ở hai nơi:

| | Lỗi tạm thời | Hết hạn mức **ngày** | Lỗi vĩnh viễn |
|---|---|---|---|
| Đánh chỉ mục (chương 06) | Lùi 2, 4 giây rồi hẹn lại 1, 5 phút | Chờ đúng giờ hẹn, **không** tính lần thử | Cũng hẹn lại (khoá sai thì quản trị sửa được); khoá riêng thì ghi nhật ký |
| Hỏi đáp (chương 09) | 503 *"Trợ lý ảo hiện không trả lời được…"*, hoàn lượt | Khoá nền tảng: 429 *"hết lượt dùng chung của hôm nay… quay lại sau HH:mm"*, chặn câu hỏi mới tới giờ đó | 503, hoàn lượt; khoá riêng thì ghi nhật ký "khoá bị từ chối" |

### 5. Bộ giả — chỉ cho môi trường dev

- **Bộ nhúng giả**: véc-tơ băm từ (chương 01). Tất định, không gọi mạng.
- **Mô hình trả lời giả**: chọn đoạn chung nhiều từ nhất với câu hỏi, trả câu gần nhất kèm `[n]`; có mã đơn trong câu thì giả vờ xin gọi hàm tra đơn.
- Có móc cho kiểm thử: cài lỗi lần gọi tới, cài câu trả lời, cài yêu cầu gọi hàm → kiểm được nhánh 503, nhánh trích dẫn sai, nhánh gọi hàm mà không cần mạng.

Ràng buộc: **bộ giả chỉ được dùng khi `APP_ENV=dev`**. Chạy thật mà thiếu khoá Gemini là dừng lúc khởi động — người dùng thật không bao giờ nhận câu trả lời của bộ giả. Phiên bản chỉ mục của bộ giả khác Gemini, nên véc-tơ hai bên không bao giờ bị so lẫn.

📂 Xem code: [llm/fake.py](../../../sflow-rag/src/sflow_rag/llm/fake.py)

### 6. Khoá riêng của doanh nghiệp

**Luồng** khi quản trị doanh nghiệp dán khoá ở trang *Khoá mô hình riêng*:
1. Kiểm 20–340 ký tự, không khoảng trắng.
2. **Mã hoá AES-256-GCM** bằng khoá dùng chung của cụm.
3. Gửi **bản mã** cho org-service lưu ở bảng `tenant_settings` của CSDL doanh nghiệp.
4. Ghi nhật ký hoạt động *"Đặt khoá riêng…"* — không chứa khoá.
5. Trả bản che: chỉ 4 ký tự đầu + 4 ký tự cuối, ví dụ `AIza••••••••••••-000`.

Có nút **Thử khoá**: gọi Gemini một lượt nhỏ, trả hợp lệ hay không kèm độ trễ.

```python
# sflow-rag/src/sflow_rag/security/crypto.py — encrypt_text
used_nonce = nonce if nonce is not None else os.urandom(NONCE_BYTES)                   # 12 byte ngẫu nhiên mỗi lần
cipher_and_tag = AESGCM(key).encrypt(used_nonce, plain_text.encode("utf-8"), None)      # bản mã ‖ thẻ 16 byte
return base64.b64encode(used_nonce + cipher_and_tag).decode("ascii")                    # base64(nonce ‖ bản mã ‖ thẻ)
```

| Thành phần | Ý nghĩa |
|---|---|
| **nonce** 12 byte ngẫu nhiên | Cùng một khoá Gemini mã hoá hai lần ra hai chuỗi khác nhau — không đoán được hai doanh nghiệp dùng chung khoá |
| **thẻ xác thực** 16 byte | Sửa một byte của chuỗi lưu → giải mã báo lỗi "sai khoá hoặc chuỗi đã bị sửa" |
| `base64(nonce ‖ bản mã ‖ thẻ)` | Định dạng khớp Java `AES/GCM/NoPadding` — kiểm bằng bộ số kiểm dùng chung |

Cùng hàm này giải **mật khẩu CSDL** của doanh nghiệp (chương 04).

**Chọn bộ mô hình theo khoá:** mỗi câu hỏi, `ModelKeys.resolve` xem doanh nghiệp có khoá riêng không:
- không có → bộ nhúng + mô hình trả lời của khoá nền tảng;
- có → giải mã **ngay lúc dùng**, dựng bộ mô hình riêng cho khoá đó.

Redis chỉ đệm **bản đã mã hoá** (30 giây); bộ mô hình dựng sẵn cho mỗi khoá giữ tối đa 32 bộ, đánh dấu bằng **dấu vân tay SHA-256** của khoá, không bằng khoá rõ. Khoá riêng dùng cho cả nhúng lẫn trả lời, cùng mô hình nhúng → đổi qua lại hai loại khoá **không** phải đánh chỉ mục lại.

📂 Xem code: [security/crypto.py](../../../sflow-rag/src/sflow_rag/security/crypto.py) · [llm/keys.py](../../../sflow-rag/src/sflow_rag/llm/keys.py) · [knowledge/ai_key.py](../../../sflow-rag/src/sflow_rag/knowledge/ai_key.py)

> 🔗 **Phía backend:** `org-service` lưu bản mã khoá ở bảng `tenant_settings` **trong CSDL của doanh nghiệp** (không phải Master DB — cấu hình do doanh nghiệp tự quản, CH-15), qua điểm cuối nội bộ `/internal/tenants/{mã}/settings/llm-key`. Backend không bao giờ thấy khoá rõ. Bảng `tenant_settings` cũng giữ logo, màu chủ đạo, tên hiển thị.

### 7. Vì sao khoá riêng lỗi **không** lùi về khoá nền tảng

Khi Gemini từ chối khoá riêng giữa lúc trả lời: hoàn lượt, ghi nhật ký báo quản trị, trả 503 — **không** đổi sang khoá nền tảng.

Bốn lý do:
1. **Công bằng hạn mức:** khoá riêng **không bị trừ lượt tháng, không bị trần ngày** của nền tảng. Lùi về khoá nền tảng tức là dùng hạn mức chung **không tính tiền**, lấy phần của doanh nghiệp khác.
2. **Lỗi phải lộ ra để được sửa:** lặng lẽ lùi thì quản trị không biết khoá mình đã hỏng, tới khi khoá nền tảng cạn và mọi doanh nghiệp cùng lỗi.
3. **Ý định của doanh nghiệp:** dùng khoá riêng có thể vì lý do dữ liệu (project Google riêng, điều khoản riêng). Lùi về khoá chung là gửi dữ liệu qua project khác mà họ không đồng ý.
4. **Dò lỗi rõ ràng:** mỗi dòng nhật ký lượt gọi ghi nguồn khoá, không có trạng thái "nửa nọ nửa kia".

Bù lại: nhật ký hoạt động *"Dịch vụ mô hình ngôn ngữ từ chối khoá riêng…"* (tối đa **một dòng mỗi 10 phút** để không ngập nhật ký); câu hỏi vẫn lưu, lượt được hoàn; quản trị gỡ khoá là về khoá nền tảng ngay.

> 💡 **Ví dụ:** Đại Việt dán khoá riêng rồi khoá bị Google thu hồi. Nhân viên hỏi → *"Trợ lý ảo hiện không trả lời được…"*; quản trị Đại Việt thấy trong Nhật ký hoạt động dòng *"khoá riêng bị từ chối"*. Quản trị gỡ khoá → câu hỏi kế tiếp chạy bằng khoá nền tảng và bắt đầu trừ lượt tháng của gói.

---

## ⚖️ Vì sao chọn & phương án đã loại

**Mô hình nhúng:**

| Phương án | Vì sao |
|---|---|
| **`gemini-embedding-2` @768** ✔ | Bản ổn định mới nhất, có trong gói miễn phí, nhận tới 8.192 token; cắt 768 chiều giảm dung lượng mà vẫn tốt (Hit@5 0,961) |
| `gemini-embedding-001` | Chỉ 2.048 token; có ngày ngừng hoạt động |
| bge-m3 tự chạy | 1.024 chiều; tốn RAM / CPU của cụm (đang chạy trên laptop). Đo đối chứng: Hit@5 0,922 |

**Mô hình trả lời:**

| Phương án | Vì sao |
|---|---|
| **Flash-Lite** ✔ | Duy nhất có hạn mức miễn phí đủ cho demo (15 lượt / phút) |
| Flash | Gói miễn phí chỉ ~20 lượt / ngày — không đủ demo. Đã thử một mô hình mạnh hơn qua tuỳ chọn của bộ đánh giá: kết quả không ổn định nên giữ Flash-Lite |
| Mô hình chạy trên máy | Không có GPU; cụm chạy trên laptop |

---

## ❓ Hội đồng có thể hỏi

**1. Vì sao Flash-Lite mà không phải mô hình mạnh hơn?**
> Gói miễn phí của Flash chỉ khoảng 20 lượt / ngày — không đủ một buổi demo; Flash-Lite có 15 lượt / phút. Chất lượng đo được: từ chối đúng 100 %, trả lời kèm nguồn 93,2 %, đoạn trích chứa đáp án 100 %. Đổi mô hình chỉ đổi biến `CHAT_MODEL`.

**2. Gửi tài liệu nội bộ lên Google có lộ dữ liệu không?**
> Có rủi ro, đồ án nói thẳng: gói miễn phí cho phép Google dùng nội dung để cải thiện dịch vụ. Vì vậy dữ liệu demo là **tài liệu hư cấu**; có trang thông báo xử lý dữ liệu nói rõ nội dung gửi tới dịch vụ ngoài; doanh nghiệp thật có thể **dùng khoá riêng** thuộc project trả phí của mình (điều khoản không dùng dữ liệu để huấn luyện).

**3. Khoá riêng lưu ở đâu, có ai đọc được không?**
> Mã hoá AES-256-GCM với nonce ngẫu nhiên, lưu trong CSDL của chính doanh nghiệp. Redis chỉ giữ bản mã. Giao diện chỉ thấy bản che. Nhật ký không chứa khoá. Bản rõ chỉ tồn tại trong bộ nhớ tiến trình khi dựng client.

**4. Khoá riêng hỏng thì sao không tự dùng khoá nền tảng cho đỡ lỗi?**
> Công bằng hạn mức, lỗi phải lộ để quản trị sửa, tôn trọng ý định dùng project riêng, nhật ký rõ ràng. Bù lại có nhật ký báo quản trị, và gỡ khoá là về khoá nền tảng ngay.

**5. Đổi sang mô hình nhúng khác có khó không?**
> Đổi biến → phiên bản chỉ mục đổi → mọi đoạn cũ tự bị loại khỏi tìm kiếm cho tới khi đánh chỉ mục lại. Phải **quét lại ngưỡng** (bge-m3 0,60, Gemini 0,75). Khác 768 chiều thì thêm một migration đổi cột `vector`.

**6. Khoá nền tảng hết hạn mức ngày giữa buổi demo thì sao?**
> Người dùng nhận *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau 15:00. Lượt hỏi trong tháng của doanh nghiệp không bị trừ."* — giờ lấy từ chính Gemini. Doanh nghiệp có khoá riêng vẫn hỏi bình thường. Phương án dự phòng khi demo: dán khoá riêng thứ hai cho doanh nghiệp demo (chương 19).

---

## 📂 Nguồn trong code

- Cấu hình mô hình: [config.py](../../../sflow-rag/src/sflow_rag/config.py)
- Gọi Gemini, lỗi, bộ giả, chọn khoá: [llm/](../../../sflow-rag/src/sflow_rag/llm) (`gemini.py`, `embedding.py`, `chat.py`, `fake.py`, `keys.py`)
- Mã hoá: [security/crypto.py](../../../sflow-rag/src/sflow_rag/security/crypto.py) · nhật ký khoá: [security/audit.py](../../../sflow-rag/src/sflow_rag/security/audit.py)
- Điểm cuối khoá riêng: [knowledge/ai_api.py](../../../sflow-rag/src/sflow_rag/knowledge/ai_api.py)
- Khảo sát hạn mức: [eval/probes/](../../../sflow-rag/eval/probes)
- Kiểm thử: [tests/unit/test_llm.py](../../../sflow-rag/tests/unit/test_llm.py), [test_crypto.py](../../../sflow-rag/tests/unit/test_crypto.py)
