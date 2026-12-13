# Chương 16 — Kiểm thử

## ⚡ Đọc nhanh

- **863 ca** (đếm 30/11/2026): unit **662** · integration **136** · contract **49** · isolation **16**. Docker tắt thì 152 ca integration + isolation tự bỏ qua (cần PostgreSQL / Redis thật), còn 711 ca chạy. Cộng bộ đánh giá `eval/` chạy với Gemini thật (chương 15).
- Integration và isolation chạy trên **PostgreSQL 18 + pgvector thật** (testcontainers), không dùng CSDL giả.
- **Contract test** chạy được với cả BE giả lập lẫn service Java thật, đọc phản hồi bằng chính mô hình Pydantic của `rag-service` — lưới an toàn cho rủi ro hai ngôn ngữ.
- Mô hình trong kiểm thử là **bộ giả** cài được lỗi — kiểm logic, không tốn hạn mức Gemini.
- Kiểm tĩnh: **ruff** (có luật bảo mật), **mypy** strict, **import-linter** 5 luật.
- Canary: 1.000 lượt, 10 luồng, đánh chỉ mục đồng thời, tắt ngưỡng → **0 rò**.

---

## 📘 Kiến thức nền

| Loại | Kiểm | Phụ thuộc ngoài | Tốc độ |
|---|---|---|---|
| **Unit** (đơn vị) | Một hàm / lớp: đầu vào → đầu ra | Không | Rất nhanh |
| **Integration** (tích hợp) | Nhiều thành phần chạy cùng nhau qua HTTP, với **CSDL thật** | PostgreSQL + pgvector bằng Docker | Chậm hơn |
| **Contract** (hợp đồng) | Phản hồi của **service khác** đúng khuôn mình đọc | BE giả lập hoặc service Java thật | Nhanh |
| **Isolation** (cô lập) | Không rò dữ liệu giữa doanh nghiệp dưới tải song song | PostgreSQL thật | Chậm |

> 💡 **Ví dụ đời thường:** kiểm một chiếc xe. *Unit* = thử từng con ốc, từng bóng đèn. *Integration* = nổ máy chạy thử trong xưởng. *Contract* = kiểm phích sạc của xe khớp ổ sạc của trạm. *Isolation* = cho hai xe chạy song song xem có va nhau không.

**testcontainers**: thư viện dựng một container Docker (`pgvector/pgvector:pg18`) cho phiên kiểm thử rồi xoá. Nhờ vậy kiểm thử chạy trên **PostgreSQL thật** — CSDL giả kiểu SQLite / H2 không có pgvector, không có `FOR UPDATE SKIP LOCKED` giống hệt.

---

## 🔧 Trong SFLOW

### 1. Số lượng và lệnh chạy

| Thư mục | Số ca | Chạy riêng |
|---|---|---|
| `tests/unit/` | **662** | `uv run pytest tests/unit` |
| `tests/integration/` | **136** | `uv run pytest tests/integration` |
| `tests/contract/` | **49** | `uv run pytest -m contract` |
| `tests/isolation/` | **16** | `uv run pytest -m isolation` |
| **Tổng** | **863** | `uv run pytest` |
| `eval/` | theo 68 câu hỏi vàng | `uv run --group eval pytest eval --embedder gemini` |

Kiểm tĩnh: `uv run ruff check .` · `uv run mypy` · `uv run lint-imports`.

Tên ca viết bằng tiếng Việt không dấu, đọc như câu mô tả (ví dụ `test_khong_chong_lan_qua_ranh_gioi_muc`), nên báo cáo pytest tự là danh sách yêu cầu đã kiểm.

Docker tắt thì ca integration / isolation **tự bỏ qua kèm lý do**, không báo đỏ giả.

📂 Xem code: [tests/](../../../sflow-rag/tests) · [pyproject.toml](../../../sflow-rag/pyproject.toml)

### 2. Ca mẫu — Unit: ngăn xếp tiêu đề

```python
# sflow-rag/tests/unit/test_chunker.py
def test_ngan_xep_tieu_de_dung_cap_va_dong_muc_cu() -> None:
    """Điều nằm dưới chương đang mở; sang chương mới thì điều cũ và chương cũ đóng lại."""
    chunks = _chunk([
        _heading("Chương I. Quy định chung", 2),
        _heading("Điều 1. Phạm vi", 4),           _text("Áp dụng cho mọi người."),
        _heading("Điều 2. Giải thích", 4),        _text("Ngày làm việc là thứ Hai đến thứ Sáu."),
        _heading("Chương II. Nghỉ phép", 2),
        _heading("Điều 3. Số ngày nghỉ", 4),      _text("Được nghỉ 14 ngày."),
    ])
    assert [chunk.section_path for chunk in chunks] == [
        "Chương I. Quy định chung › Điều 1. Phạm vi",
        "Chương I. Quy định chung › Điều 2. Giải thích",
        "Chương II. Nghỉ phép › Điều 3. Số ngày nghỉ",     # Chương I và Điều 2 đã bị đóng
    ]
```

| Phần | Làm gì |
|---|---|
| Chuẩn bị | Dựng tay danh sách khối — không cần tệp PDF, không cần CSDL |
| Hành động | Gọi bộ chia đoạn |
| Khẳng định | Đúng 3 đoạn, mỗi đoạn đúng vị trí mục → chứng minh ngăn xếp bỏ cấp cũ và mỗi Điều một đoạn |

Chạy dưới 1 mili-giây. Các unit khác đáng xem: sửa số `[n]` (`test_citation_support.py`), `AuthorizedChunk` thiếu dấu → `TypeError` (`test_vectorstore.py`), bộ số kiểm AES chung với Java (`test_crypto.py`), nhận biết hết hạn mức ngày từ lỗi 429 của Gemini (`test_llm.py`).

### 3. Ca mẫu — Integration: Gemini sập thì hoàn lượt, giữ câu hỏi, gửi lại được

```python
# sflow-rag/tests/integration/test_chat.py (rút gọn)
def test_dich_vu_mo_hinh_sap_tra_503_hoan_luot_giu_cau_hoi_roi_gui_lai(client, context, db_server, library,
                                                                       break_model, expected_result) -> None:
    _model(context).fail_next(LlmTemporaryError("hết giờ", timed_out=True))     # cài lỗi vào bộ giả
    session_id = _new_session(client)
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)                # gọi qua HTTP thật của ứng dụng
    assert (status_code, body["error"]["code"]) == (503, "MSG-57")
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH                           # lượt tháng đã được hoàn
    # ... câu hỏi vẫn còn trong phiên, llm_usage_logs ghi đúng loại lỗi ...
    retry_status, retry = _ask(client, session_id, LEAVE_QUESTION, retryOfMessageId=stranded_id)
    assert retry_status == 200
    # ... phiên chỉ còn [USER, ASSISTANT] — không lặp câu hỏi ...
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH + 1                       # lần thành công mới tính 1 lượt
```

| Điểm | Ý nghĩa |
|---|---|
| Ba biến thể (tham số hoá) | Mô hình hết giờ · mô hình từ chối khoá · dịch vụ nhúng quá tốc độ |
| Đi qua toàn bộ ứng dụng | `TestClient` → chuỗi kiểm → `ask()` → PostgreSQL thật → BE giả lập (giữ chỗ / hoàn lượt) → bộ giả có cài lỗi |
| Khẳng định 4 hành vi + gửi lại | 503 · hoàn lượt · giữ câu hỏi · nhật ký ghi lượt lỗi · gửi lại không lặp câu |
| Đọc thẳng CSDL | Kiểm cả thứ người dùng không thấy (`llm_usage_logs`) |

Ca mới cùng tệp kiểm nhánh **hết hạn mức ngày**: bộ giả ném lỗi 429 có `daily_quota` → trả 429 kèm giờ mở lại, câu hỏi kế tiếp bị chặn mà không gọi mô hình. Tương tự `test_indexing_pipeline.py` kiểm tệp chờ đúng mốc hẹn, không mất lần thử.

📂 Xem code: [tests/integration/test_chat.py](../../../sflow-rag/tests/integration/test_chat.py) · [tests/integration/](../../../sflow-rag/tests/integration)

### 4. Ca mẫu — Contract: hồ sơ quyền của org-service

```python
# sflow-rag/tests/contract/test_org_access_profile.py
def test_ho_so_quyen_doc_duoc_bang_mo_hinh_cua_rag(org_target: ContractTarget) -> None:
    token = sign_token({"sub": "1", "tenant": "minhlong"})                    # ký bằng khoá dùng chung
    response = org_target.client.get(PROFILE_PATH, headers=_headers(org_target, token))
    assert response.status_code == 200, response.text
    profile = AccessProfile.model_validate(response.json()["data"])           # đọc bằng ĐÚNG mô hình rag dùng
    assert profile.user_id == 1
    assert "KNOWLEDGE_MANAGE" in profile.permissions
```

- **Không** truyền `--org-url` → kiểm BE giả lập ngay trong tiến trình; **có** thì kiểm service Java thật.
- `AccessProfile.model_validate` là **chính mô hình** `rag-service` dùng lúc chạy: thiếu trường, sai kiểu → ca đỏ.

> 💡 **Ví dụ lỗi contract bắt được:** backend đổi `departmentChain` từ mảng số sang chuỗi `"6,3,1"` → lúc chạy, trợ lý sẽ lỗi khó hiểu khi lọc phạm vi. Contract test báo ngay *"departmentChain: Input should be a valid list"*.

Các ca anh em kiểm nhánh lỗi của hợp đồng: thiếu mã thông báo → 401; ký sai khoá → 401; mã của quản trị nền tảng → 403; thiếu `X-Internal-Token` → 403. Các tệp contract phủ mọi điểm cuối nội bộ: giữ chỗ lượt, số đoạn, dung lượng, khoá riêng, mẫu đơn, tra cứu đơn, thông số doanh nghiệp.

📂 Xem code: [tests/contract/](../../../sflow-rag/tests/contract)

### 5. Ca mẫu — Isolation: canary 1.000 lượt

Đã phân tích kỹ ở chương 04 mục 8. Điều kiện "khó nhất": tắt ngưỡng · câu hỏi nhắm thẳng dòng canary · 500 lượt tuần tự + 500 lượt trên 10 luồng · bộ chạy nền đánh chỉ mục đồng thời. Khẳng định: 0 lượt thấy canary lạ.

Thêm hai góc: 500 lời gọi luân phiên hai doanh nghiệp phải trả đúng tên CSDL; tài khoản Minh Long mở CSDL Đại Việt → PostgreSQL báo `permission denied`.

📂 Xem code: [tests/isolation/](../../../sflow-rag/tests/isolation)

### 6. Kiểm tĩnh

| Công cụ | Cấu hình | Bắt được |
|---|---|---|
| **ruff** | Dòng 120 ký tự; nhiều nhóm luật, có nhóm **bảo mật** (bandit) | Import thừa, mẫu mã nguy hiểm (SQL ghép chuỗi, mật khẩu viết cứng…) |
| **mypy** | `strict = true` + plugin Pydantic | Sai kiểu — ví dụ tạo `AuthorizedChunk` thiếu `seal` |
| **import-linter** | 5 hợp đồng | Gói dưới nhập gói trên; điểm cuối chạm SQL; gói ngoài kho véc-tơ nhập `seal.py` |

### 7. Kiểm với backend thật — đến đâu rồi

- Đối chiếu với backend thật làm bằng: đọc mã controller của repo backend + gọi thử điểm cuối trên `sflow.io.vn`. Phần lớn lỗi tìm ra đã được nhóm backend sửa.
- Bộ contract với service Java: **chưa chạy được trên cụm thật** — phải gọi thẳng service trong cụm (qua `kubectl`) kèm mã nội bộ, mà máy phát triển không có quyền nối vào cụm. Với BE giả lập: **49/49 đạt**.
- Hành trình xuyên suốt trên backend thật: **xong ngày 30/11/2026** — 68/69 phép kiểm API (phép trượt là dao động của mô hình ở câu sát ngưỡng), 18/18 ca giao diện chạy trên chính bản deploy.

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Thay vì | Lý do |
|---|---|---|
| PostgreSQL thật qua testcontainers | SQLite / CSDL trong bộ nhớ | Cần pgvector, HNSW, `SKIP LOCKED`, `tsvector`, `REVOKE CONNECT` — chỉ PostgreSQL thật có |
| Bộ giả tất định cho mô hình | Gọi Gemini trong kiểm thử | Không tốn hạn mức, chạy offline, cài được lỗi theo ý |
| Bộ contract chạy được hai đích | Chỉ kiểm với BE giả lập | Cùng ca kiểm cả BE giả lập lẫn service Java thật |
| Tách `eval/` khỏi `tests/` | Gộp | `eval/` cần Gemini, tốn hạn mức, chạy lâu; `tests/` phải chạy được mọi lúc |

---

## ❓ Hội đồng có thể hỏi

**1. Kiểm thử dùng mô hình giả thì có ý nghĩa gì?**
> Kiểm thử kiểm **logic của rag-service**: lọc quyền, hậu kiểm trích dẫn, giữ chỗ / hoàn lượt, hàng đợi, cô lập — không phụ thuộc mô hình thông minh hay không. Chất lượng mô hình đo riêng ở `eval/` bằng Gemini thật. Bộ giả còn cho cài lỗi đúng lúc để kiểm nhánh 503, điều khó làm với dịch vụ thật.

**2. Có bao nhiêu ca, phủ những gì?**
> 863 ca: 662 unit, 136 integration với PostgreSQL thật, 49 contract, 16 isolation. Cộng bộ đánh giá `eval/` chạy 68 câu hỏi vàng với Gemini.

**3. Contract test khác integration test chỗ nào?**
> Integration kiểm rag-service chạy đúng **khi** service khác trả đúng (dùng BE giả lập). Contract kiểm **service khác có trả đúng không** — chạy được với service Java thật, đọc bằng chính mô hình của rag-service.

**4. Đã chạy toàn bộ với backend thật chưa?**
> Chưa trọn. Đối chiếu bằng đọc mã backend và gọi thử trên bản chạy thật; phần lớn lỗi đã được sửa. Bộ contract chưa chạy trực tiếp trên service trong cụm vì máy phát triển không có quyền nối vào cụm; với BE giả lập 49/49 đạt. Nói thẳng ở chương 21.

**5. Có đo độ phủ mã (coverage) không?**
> Không đặt chỉ tiêu phần trăm độ phủ. Thay vào đó mỗi quy tắc nghiệp vụ quan trọng có ca riêng mang tên bằng lời (đọc báo cáo pytest là thấy danh sách), và các nhánh lỗi được cài lỗi để kiểm.

---

## 📂 Nguồn trong code

- Cấu hình pytest, ruff, mypy, import-linter: [pyproject.toml](../../../sflow-rag/pyproject.toml)
- CSDL kiểm thử: [tests/db_server.py](../../../sflow-rag/tests/db_server.py)
- Bốn loại kiểm thử: [tests/unit/](../../../sflow-rag/tests/unit), [tests/integration/](../../../sflow-rag/tests/integration), [tests/contract/](../../../sflow-rag/tests/contract), [tests/isolation/](../../../sflow-rag/tests/isolation)
- Đánh giá: [eval/](../../../sflow-rag/eval)
