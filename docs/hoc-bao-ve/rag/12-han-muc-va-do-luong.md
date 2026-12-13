# Chương 12 — Hạn mức và đo lường

## ⚡ Đọc nhanh

- Năm hạn mức: **lượt hỏi tháng** (theo gói) · **trần ngày** toàn nền tảng · **90 đoạn/phút** khi nhúng · **trần số đoạn** · **dung lượng**. Token chỉ đo, không chặn.
- Lượt tháng **giữ chỗ nguyên tử** ở org-service; Gemini lỗi thì **hoàn** — người dùng không mất lượt oan.
- Trần ngày và giới hạn phút là **bộ đếm Redis** chung mọi bản sao; Redis hỏng thì không chặn.
- Gemini báo khoá nền tảng **hết hạn mức ngày** → chặn câu hỏi mới tới giờ Gemini hẹn, báo giờ mở lại.
- Khoá riêng thoát lượt tháng và trần ngày, **không** thoát trần đoạn và dung lượng.

---

## 📘 Kiến thức nền

### Vì sao cần hạn mức trong SaaS có LLM

Mỗi câu hỏi tốn tiền thật (hoặc hạn mức miễn phí có hạn) ở nhà cung cấp mô hình. Không có hạn mức thì:
1. một doanh nghiệp hỏi dồn dập làm **cạn hạn mức chung** của mọi doanh nghiệp khác;
2. không có cơ sở bán gói (gói cao hơn = nhiều lượt hơn).

### Giữ chỗ và bộ đếm

| Cách | Làm gì | Hợp khi |
|---|---|---|
| **Giữ chỗ / hoàn** | Trừ trước một lượt bằng câu lệnh nguyên tử; lỗi thì cộng lại | Hạn mức **phải chính xác** (tính tiền, theo gói) |
| **Bộ đếm theo cửa sổ** | Đếm số lượt trong phút / ngày hiện tại trên Redis | Bảo vệ hạ tầng; lệch vài lượt không sao |

> 💡 **Ví dụ đời thường:** *giữ chỗ* giống đặt vé máy bay — ghế bị giữ ngay khi đặt, huỷ thì trả lại. *Bộ đếm* giống bảo vệ đếm người vào toà nhà — sai một hai người cũng không sao, miễn không quá tải.

---

## 🔧 Trong SFLOW

### 1. Bảng tổng hợp

| Hạn mức | Giá trị | Lưu ở | Vượt thì người dùng thấy | Áp với khoá riêng? |
|---|---|---|---|---|
| **Lượt hỏi tháng** | Theo gói: Cơ bản 0 (tắt trợ lý) · Nâng cao 500 · Doanh nghiệp 2.000 | Master DB, bảng `tenant_usages` (org-service giữ) | *"Đã dùng hết lượt hỏi trợ lý ảo trong tháng. Gói … cho phép … lượt mỗi tháng."* (MSG-44) | **Không** |
| **Trần ngày toàn nền tảng** | 800 lượt gọi dịch vụ (số tạm) | Redis `rag:daily:<ngày>` | *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau HH:mm…"* (MSG-122) | **Không** |
| **Giới hạn phút của nhúng** | 90 **đoạn** / phút | Redis `rag:rate:embed:<phút>` | Không báo lỗi — chỉ chờ tới phút sau | **Không** |
| **Trần số đoạn tri thức** | Gói: 0 / 5.000 / 20.000 | Đếm trên `knowledge_chunks` của chính doanh nghiệp | *"Kho tri thức đã dùng …/… đoạn…"* (MSG-121) | **Có** |
| **Dung lượng** | GB theo gói, **chung** với tệp đính kèm đơn | Tổng cỡ tệp tri thức + hỏi ticket-service | *"Không tải tệp lên được. Gói … cho phép … GB…"* (MSG-41) | **Có** |
| **Token** | Không chặn; chỉ tiêu trung bình ≤ 6.000 mỗi câu (NFR-60) | `llm_usage_logs` | — | Đo cả hai |

Hai hàng trần đoạn và dung lượng áp cả với khoá riêng, vì kho tri thức và tệp nằm trên **hạ tầng của nền tảng**.

```mermaid
flowchart TB
    Q["Câu hỏi mới"] --> K{"Khoá riêng?"}
    K -->|có| GO["Gọi Gemini bằng khoá riêng<br/>không trừ lượt, không trần ngày"]
    K -->|không| B{"Đang bị Gemini chặn<br/>hết hạn mức ngày?"}
    B -->|có| E0["429 hết lượt chung<br/>kèm giờ Gemini hẹn"]
    B -->|không| D{"Bộ đếm ngày<br/>đã dùng + 2 ≤ 800?"}
    D -->|không| E1["429 hết lượt chung<br/>mở lại 0:00"]
    D -->|có| R["org-service giữ chỗ<br/>UPDATE … WHERE dùng < hạn mức"]
    R -->|hết| E2["429 hết lượt tháng"]
    R -->|được| GO2["Gọi Gemini bằng khoá nền tảng<br/>mỗi lượt gọi: đếm +1"]
    GO2 -->|lỗi| REL["Hoàn lượt → 503<br/>(hết hạn mức ngày → 429 + chặn)"]
    GO2 -->|xong| OK["Đã tính 1 lượt tháng"]
```

### 2. Lượt hỏi tháng — giữ chỗ và hoàn ở org-service

- `reserve` gọi `POST /internal/tenants/{mã}/usage/ai-calls/reserve`. Phía Java chạy `UPDATE … SET ai_call_count = ai_call_count + 1 WHERE ai_call_count < hạn mức` — **nguyên tử**.
- Hết lượt trả `200 {granted: false}` (không phải lỗi HTTP); `rag-service` đổi thành 429.
- `release` gọi `…/release` khi Gemini lỗi.

> 💡 **Ví dụ:** doanh nghiệp còn 1 lượt, 10 người bấm hỏi cùng lúc → 1 người được `granted: true`, 9 người nhận 429. Người được gọi Gemini, nếu Gemini lỗi thì lượt được hoàn → doanh nghiệp lại còn 1 lượt.

**Cái gì tính 1 lượt** (BR-80):
- câu hỏi có gọi mô hình trả lời — kể cả bị từ chối vì không có căn cứ;
- tra đơn qua 3 lượt gọi mô hình vẫn chỉ tính 1.

**Cái gì không tính:** câu chào, câu nhờ làm thay, câu bị chặn vì hết lượt, câu mà Gemini lỗi (đã hoàn), tài liệu liên quan (chương 14).

📂 Xem code: [chat/quota.py](../../../sflow-rag/src/sflow_rag/chat/quota.py)

> 🔗 **Phía backend:** `org-service` giữ bộ đếm ở bảng `tenant_usages` (Master DB). Đây là một trong **hai lượt ghi vào Master DB** được phép từ phiên doanh nghiệp — siêu dữ liệu vận hành (BR-88); lượt kia là tự chuyển trạng thái hết hạn. Câu SQL nguyên tử nằm ở tầng truy vấn Master của org-service. 📂 [OrganizationService.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/org-service/src/main/java/com/doan/sflow/org/service/OrganizationService.java>)

### 3. Trần ngày toàn nền tảng — hai lớp

Bảo vệ **khoá nền tảng** khỏi hạn mức **ngày** của Google (mọi doanh nghiệp dùng khoá nền tảng chung một project).

**Lớp 1 — bộ đếm của chính `rag-service`:**

```python
# sflow-rag/src/sflow_rag/llm/daily_cap.py — DailyCallCap (rút gọn)
CALLS_PER_QUESTION = 2      # một câu tốn ít nhất 2 lượt: nhúng câu hỏi + trả lời

def has_room(self, calls: int) -> bool:
    if self._blocked_until() is not None:              # lớp 2 đang chặn
        return False
    stored = self._cache.get(self._key())              # "rag:daily:2026-11-29" (giờ Việt Nam)
    used = int(stored) if stored is not None and stored.isdigit() else 0
    return used + calls <= self._cap

def count_call(self) -> None:                          # gọi sau MỖI lượt gọi Gemini, kể cả lượt lỗi
    self._cache.increment(self._key(), self._seconds_to_expiry())
```

- Khoá theo **ngày giờ Việt Nam**, hết hạn sau nửa đêm + 1 giờ (lượt sát nửa đêm vẫn vào đúng ngày).
- **Mọi lượt gọi đều đếm**, kể cả lượt lỗi, vì dịch vụ vẫn tính.
- Redis hỏng thì **không chặn**.

**Lớp 2 — khi chính Gemini báo hết hạn mức ngày.** Bộ đếm của mình có thể chưa chạm 800 mà Gemini đã báo hết (khoá còn bị nơi khác dùng chung, hoặc hạn mức thật thấp hơn 800). Khi đó `block_on_daily_quota` ghi mốc vào khoá Redis `rag:daily:blocked-until`:

| Bước | Làm gì |
|---|---|
| Đọc lỗi 429 | Có hạn mức tên chứa `PerDay` → hết hạn mức **ngày** (chương 11) |
| Tính mốc mở lại | Giờ Gemini hẹn; không có thì 1 giờ; tối đa 25 giờ; **làm tròn lên phút** để giờ hiện trong câu báo không sớm hơn mốc thật |
| Chặn | Mọi câu hỏi mới bằng khoá nền tảng bị từ chối tới mốc đó — **không gọi Gemini thừa** |
| Báo | 429 *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau 15:00. Lượt hỏi trong tháng của doanh nghiệp không bị trừ."* |

> 💡 **Ví dụ:** 09:50 sáng, Gemini báo khoá nền tảng hết hạn mức nhúng ngày, hẹn gọi lại sau 18.607 giây (≈ 5 giờ 10 phút). `rag-service` ghi mốc 15:01. Từ 09:50 tới 15:01, mọi nhân viên dùng khoá nền tảng nhận câu báo trên ngay, không tốn thời gian chờ Gemini. Doanh nghiệp có khoá riêng vẫn hỏi bình thường. Trang trợ lý đọc cờ *hết lượt chung hôm nay* để hiện dải cảnh báo.

**Số 800 lấy ở đâu?** Định là ≈ 80 % hạn mức ngày đo được — nhưng hạn mức ngày của gói miễn phí **chưa đo được chính xác** (thông báo lỗi chỉ cho biết hạn mức phút). 800 là **số tạm**, đổi bằng biến `AI_DAILY_CALL_CAP`. Lớp 2 chính là lưới an toàn cho việc số tạm này sai.

> **Giới hạn đã biết:** kiểm ở lớp 1 là **kiểm rồi đếm**, không nguyên tử. Mỗi câu kiểm còn 2 chỗ, nhưng một câu có thể tốn tới 5 lượt (2 nhúng khi phải tìm lại + 3 trả lời khi tra đơn). Nên trần có thể bị vượt vài lượt khi nhiều người hỏi cùng lúc sát ngưỡng. Chấp nhận vì đây là lưới bảo vệ mềm — số tính tiền dùng lượt tháng, cái đó nguyên tử.

📂 Xem code: [llm/daily_cap.py](../../../sflow-rag/src/sflow_rag/llm/daily_cap.py)

### 4. Giới hạn phút của dịch vụ nhúng

Chi tiết ở chương 06 mục 9. Tóm tắt: cửa sổ cố định theo phút trên Redis, **đếm theo đoạn** vì Gemini tính mỗi đoạn trong lô một lượt; 90 đoạn / phút để chừa 10 % so với 100; chỉ áp khoá nền tảng.

Trả lời không có bộ giới hạn phút riêng: 15 lượt / phút của Flash-Lite được bảo vệ gián tiếp bởi lượt tháng + trần ngày. Chạm 429 theo phút thì người hỏi nhận 503 "thử lại sau ít phút", lượt được hoàn.

### 5. Trần số đoạn và dung lượng — kiểm hai lần

1. **Lúc tải lên:** kho đã chạm trần đoạn → không nhận tài liệu mới; tệp mới cộng dung lượng đang dùng vượt gói → từ chối. Dung lượng **chung** với tệp đính kèm đơn: rag-service hỏi ticket-service, và ticket-service hỏi ngược lại rag-service.
2. **Lúc đánh chỉ mục:** chia đoạn xong mới biết tệp cần bao nhiêu đoạn → đoạn đang dùng (trừ chính tài liệu đang thay) + đoạn mới > trần → thất bại, ghi cả số đoạn cần để giao diện báo cụ thể.

> 💡 **Ví dụ:** gói Nâng cao, kho đang 4.900/5.000 đoạn. Tải tệp 80 trang cần khoảng 240 đoạn → lúc tải lên vẫn nhận (chưa chạm trần), nhưng lúc đánh chỉ mục báo *"Kho tri thức đã dùng 4.900/5.000 đoạn của gói Nâng cao. Tài liệu … cần thêm khoảng 240 đoạn nên chưa đưa vào kho được. Các tài liệu đã có vẫn dùng bình thường."*

Sau mỗi lần kích hoạt hay xoá, rag-service báo **tổng số đoạn** cho org-service (giá trị tuyệt đối, gửi lại an toàn) để màn giám sát của quản trị nền tảng hiển thị.

📂 Xem code: [knowledge/quota.py](../../../sflow-rag/src/sflow_rag/knowledge/quota.py)

### 6. Nhật ký lượt gọi — `llm_usage_logs`

Mỗi lượt gọi dịch vụ mô hình **một dòng**, trong CSDL của doanh nghiệp:

| Cột | Ý nghĩa |
|---|---|
| `operation` | Trả lời · nhúng câu hỏi · nhúng tài liệu · thử khoá |
| `model`, `key_source` | Mô hình nào; khoá nền tảng hay khoá riêng |
| `user_id`, `chat_message_id`, `file_id` | Ai hỏi, câu hỏi nào; tệp nào |
| `input_tokens`, `output_tokens` | Token (dịch vụ nhúng không báo — ghi theo ước lượng) |
| `latency_ms` | Độ trễ |
| `result` | Thành công · lỗi · chạm hạn mức · quá giờ |

Ghi **kể cả khi lỗi**, trước khi ném lỗi lên — không mất dấu lượt hỏng.

**Trang Mức dùng trợ lý** (quyền quản lý kho) hiển thị: lượt hỏi / hạn mức · số đoạn / trần · tài liệu theo trạng thái · token tháng · lượt hỏi từng ngày · cờ *nền tảng hết lượt chung hôm nay*. Giao diện cảnh báo khi dùng tới 90 %.

📂 Xem code: [tenancy/llm_usage_log.py](../../../sflow-rag/src/sflow_rag/tenancy/llm_usage_log.py) · [knowledge/ai_usage.py](../../../sflow-rag/src/sflow_rag/knowledge/ai_usage.py)

### 7. Số đo token

Đo bằng Gemini trên 68 câu: trung bình **≈ 1.750**, lớn nhất **≈ 2.550** token mỗi câu — dưới xa chỉ tiêu 6.000 / 6.600.

> 💡 **Ví dụ ước ngân sách:** gói Nâng cao 500 lượt × 1.750 ≈ **0,9 triệu token / tháng**; gói Doanh nghiệp 2.000 lượt ≈ 3,5 triệu. Chỉ khoảng một phần tư mức trần theo chỉ tiêu.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Thay vì | Lý do |
|---|---|---|
| Lượt tháng **giữ chỗ nguyên tử ở org-service** | Đếm trên Redis | Là số theo gói (tính tiền) → phải chính xác, bền, cùng Master DB với hợp đồng gói |
| Trần ngày, giới hạn phút **trên Redis** | Bảng CSDL | Phải chung mọi bản sao và mọi doanh nghiệp, ghi rất nhiều lần, lệch vài lượt chấp nhận được |
| Chặn theo **giờ Gemini hẹn** khi hết hạn mức ngày | Cứ gọi Gemini rồi báo "thử lại sau ít phút" | Người dùng biết chính xác khi nào quay lại; không tốn lượt gọi và thời gian chờ vô ích |
| Token **chỉ đo, không chặn** | Hạn mức token | Số lượt đã giới hạn chi phí; chặn theo token khó giải thích cho người dùng |
| Khoá riêng **không** trừ lượt tháng / trần ngày | Trừ như nhau | Doanh nghiệp tự trả hạn mức của họ ở Google |
| Câu không căn cứ **vẫn tính lượt** | Không tính | Đã gọi mô hình thật — dịch vụ đã tính |

---

## ❓ Hội đồng có thể hỏi

**1. Hai người cùng hỏi khi doanh nghiệp còn đúng 1 lượt thì sao?**
> Giữ chỗ ở org-service là một câu `UPDATE … WHERE ai_call_count < hạn mức` nguyên tử: chỉ một người được, người kia nhận 429. Người được gọi Gemini; Gemini lỗi thì lượt được hoàn.

**2. Một doanh nghiệp hỏi dồn dập có làm hết hạn mức của doanh nghiệp khác không?**
> Lượt tháng tách theo từng doanh nghiệp. Nhưng hạn mức của Google tính theo project của khoá nền tảng — chung. Lưới bảo vệ là trần ngày + giới hạn phút trên Redis, và chặn đúng giờ khi Google báo hết hạn mức ngày. Doanh nghiệp lớn nên dùng khoá riêng. Đây là giới hạn của gói miễn phí (chương 21).

**3. Số 800 lượt / ngày có căn cứ không?**
> Chưa: hạn mức ngày của gói miễn phí không đọc được trước. 800 là số tạm, đổi bằng biến. Bù lại có lớp 2: khi Google thật sự báo hết hạn mức ngày thì `rag-service` đọc giờ hẹn và chặn đúng tới giờ đó, nên số tạm sai cũng không làm người dùng nhận thông báo sai.

**4. Sao trần số đoạn vẫn áp khi doanh nghiệp tự trả tiền Gemini?**
> Khoá riêng chỉ trả tiền **mô hình**. Đoạn và véc-tơ nằm trong CSDL trên hạ tầng của nền tảng, nên trần số đoạn là giới hạn lưu trữ của gói, độc lập với nơi gọi mô hình.

**5. Ghi một dòng nhật ký mỗi lượt gọi có làm chậm không?**
> Một câu `INSERT` nhỏ vào CSDL đang mở sẵn, so với lượt gọi Gemini 1–2 giây thì không đáng kể. Đổi lại có số liệu token, độ trễ, tỉ lệ lỗi cho trang mức dùng.

**6. Nhân viên có biết vì sao trợ lý không trả lời không?**
> Có — mỗi loại hạn mức một câu báo riêng: hết lượt tháng nêu tên gói và hạn mức; hết lượt chung hôm nay nêu giờ mở lại và nói rõ lượt tháng không bị trừ; Gemini lỗi tạm thì "thử lại sau ít phút" kèm nút *Gửi lại*.

---

## 📂 Nguồn trong code

- Giữ chỗ / hoàn lượt tháng: [chat/quota.py](../../../sflow-rag/src/sflow_rag/chat/quota.py), [clients/platform_client.py](../../../sflow-rag/src/sflow_rag/clients/platform_client.py)
- Trần ngày, giới hạn phút: [llm/daily_cap.py](../../../sflow-rag/src/sflow_rag/llm/daily_cap.py), [llm/rate_limit.py](../../../sflow-rag/src/sflow_rag/llm/rate_limit.py)
- Trần đoạn, dung lượng: [knowledge/quota.py](../../../sflow-rag/src/sflow_rag/knowledge/quota.py)
- Nhật ký lượt gọi, mức dùng: [tenancy/llm_usage_log.py](../../../sflow-rag/src/sflow_rag/tenancy/llm_usage_log.py), [knowledge/ai_usage.py](../../../sflow-rag/src/sflow_rag/knowledge/ai_usage.py)
- Kiểm thử: [tests/integration/test_redis_counter.py](../../../sflow-rag/tests/integration/test_redis_counter.py), [tests/contract/](../../../sflow-rag/tests/contract)
