# Chương 13 — Bảo mật service

> Chương 04 (cô lập doanh nghiệp), 08 (phân quyền đọc), 10 (tiêm lệnh) là ba mảng bảo mật đặc thù của RAG. Chương này gom phần bảo mật **chung của một web service**: xác thực, phân quyền điểm cuối, lời gọi nội bộ, đầu vào, nhật ký.

## ⚡ Đọc nhanh

- JWT ký **HS256**, `rag-service` chỉ **kiểm** (không ký), **cố định thuật toán** — chặn trò đổi `alg` sang `none`.
- Sau JWT là chuỗi kiểm: doanh nghiệp còn phục vụ → gói có trợ lý → tài khoản còn hoạt động → có quyền. **401** = chưa biết bạn là ai; **403** = biết nhưng không cho.
- `/internal/**` có ba lớp: không đi qua Traefik · mã `X-Internal-Token` so **thời gian hằng** · JWT của người thao tác.
- Đầu vào: chặn thân > 21 MB **trước** xác thực, kiểm tệp theo nội dung, tên tệp trên đĩa do máy sinh, SQL tham số hoá.
- Không lộ gì thừa: lỗi 500 chỉ có mã tham chiếu; phiên người khác → 404; khoá luôn mã hoá.

---

## 📘 Kiến thức nền

### JWT (JSON Web Token)

Chuỗi ba phần `header.payload.signature`:
- **header** khai thuật toán, ví dụ `{"alg":"HS256"}`;
- **payload** chứa *claim*: `sub` (id người dùng), `tenant` (mã doanh nghiệp), `exp` (lúc hết hạn);
- **chữ ký** = HMAC-SHA256(header.payload, **khoá bí mật**).

Ai có khoá mới ký được; mọi service có cùng khoá kiểm được mà không cần hỏi auth-service.

> 💡 **Ví dụ payload** của nhân viên Minh Long: `{"sub": "10", "tenant": "minhlong", "iat": 1764380000, "exp": 1764408800}` — không có danh sách quyền.

**Tấn công nhầm thuật toán:** kẻ tấn công sửa header thành `{"alg":"none"}` rồi bỏ chữ ký. Thư viện nào **tin header** sẽ chấp nhận. Cách chống: **bên kiểm tự cố định thuật toán**.

### 401 và 403

- **401** — chưa xác thực được: không có mã, mã sai, hết hạn. Giao diện chuyển về trang đăng nhập.
- **403** — biết bạn là ai nhưng **không cho**: thiếu quyền, tài khoản khoá, gói không có trợ lý.

---

## 🔧 Trong SFLOW

### 1. Kiểm JWT

```python
# sflow-rag/src/sflow_rag/security/jwt.py — verify_token
try:
    # Thuật toán khai cố định — không tin phần đầu của mã thông báo
    claims = jwt.decode(token, key, algorithms=[ALGORITHM], options={"require": ["sub", "exp"]})
except jwt.InvalidTokenError as error:
    raise unauthorized() from error
return _caller_from_claims(claims, token)
```

| Kiểm | Trượt thì |
|---|---|
| Có tiêu đề `Authorization: Bearer …` | 401 *"Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."* (MSG-16) |
| Chữ ký HS256 đúng (khoá ≥ 32 byte), `ALGORITHM` cố định | 401 |
| Có `sub`, `exp`, chưa hết hạn | 401 |
| Có `tenant` (mã của quản trị nền tảng không có) | **403** — trợ lý chỉ phục vụ phạm vi doanh nghiệp |
| `tenant` đúng dạng `^[a-z0-9-]{3,30}$`; `sub` toàn chữ số | 401 |

> 💡 **Ví dụ thử ở máy:** `uv run python -m dev.mint_token minhlong 1 --hours -1` tạo mã đã hết hạn → gọi bất kỳ điểm cuối nào → 401.

📂 Xem code: [security/jwt.py](../../../sflow-rag/src/sflow_rag/security/jwt.py) · [dev/mint_token.py](../../../sflow-rag/dev/mint_token.py)

> 🔗 **Phía backend:** `auth-service` ký JWT (`JwtService`) khi đăng nhập; còn có bộ lọc giới hạn tần suất đăng nhập (`RateLimitFilter`) chống dò mật khẩu. Các service Java khác kiểm JWT bằng Spring Security với cùng khoá. 📂 [auth-service/security/](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/services/auth-service/src/main/java/com/doan/sflow/auth/security>)

### 2. Sau JWT: doanh nghiệp, gói, tài khoản, quyền

| Bước | Trượt thì người dùng thấy |
|---|---|
| **Doanh nghiệp còn được phục vụ** (so ngày theo giờ Việt Nam) | Tạm khoá: *"Doanh nghiệp … đang tạm khoá…"* · Hết hạn: *"Dịch vụ của doanh nghiệp … đã hết hạn ngày …"* · Chấm dứt · Chưa tới ngày hiệu lực: *"… bắt đầu từ ngày …"* |
| **Gói có trợ lý** | *"Gói dịch vụ của doanh nghiệp không bao gồm mô-đun …"* (MSG-31) |
| **Tài khoản** | Bị khoá: *"Tài khoản của bạn đang bị khoá…"* (403) · ngừng / xoá: 401 · phải đổi mật khẩu: 403 |
| **Quyền** | *"Bạn không có quyền truy cập chức năng này. Chức năng yêu cầu quyền Hỏi trợ lý ảo…"* (MSG-30) — tên quyền bằng lời |

Hai mã quyền của RAG (nằm trong danh mục 37 quyền seed sẵn):

| Quyền | Cho phép |
|---|---|
| `KNOWLEDGE_QUERY` — hỏi trợ lý | Hỏi trợ lý, xem phiên của mình, xem nguồn, tài liệu liên quan; tải tệp gốc **trong phạm vi đọc** |
| `KNOWLEDGE_MANAGE` — quản lý kho | Tải, sửa, đổi phạm vi, xoá, đánh chỉ mục lại; khoá riêng; trang mức dùng; **đọc mọi tài liệu** |

**Phiên của chính mình:** mọi điểm cuối phiên và tin nhắn kiểm phiên thuộc người gọi. Phiên của người khác trả **404**, không phải 403 — không lộ phiên đó có tồn tại.

> 💡 **Ví dụ** dữ liệu mẫu có đủ ca để thử: `anphat 1` → gói không có trợ lý · `tamkhoa 1`, `hethan 1`, `chuamo 1` → ba trạng thái doanh nghiệp · `minhlong 13`, `14`, `15` → tài khoản khoá / phải đổi mật khẩu / ngừng · `minhlong 9` mở phiên của `minhlong 10` → 404.

📂 Xem code: [security/guards.py](../../../sflow-rag/src/sflow_rag/security/guards.py) · [security/permissions.py](../../../sflow-rag/src/sflow_rag/security/permissions.py)

### 3. Lời gọi nội bộ — mã `X-Internal-Token`

```python
# sflow-rag/src/sflow_rag/deps.py — require_internal_token
expected = context.settings.sflow_internal_token.get_secret_value()
if x_internal_token is None or not hmac.compare_digest(x_internal_token.encode(), expected.encode()):
    raise forbidden()                     # thiếu hay sai → 403, không nói lý do
```

**So thời gian hằng** (`hmac.compare_digest`): phép so chuỗi thường (`==`) dừng ngay ở ký tự sai đầu tiên.

> 💡 **Ví dụ tấn công đo thời gian:** mã thật là `K7x…`. Kẻ tấn công thử `A…`, `B…`, … và đo thời gian phản hồi: thử `K…` chậm hơn một chút (vì so tới ký tự thứ 2 mới sai) → đoán được ký tự đầu là `K`. Lặp lại từng ký tự là dò ra cả mã. `compare_digest` luôn so hết chuỗi → thời gian như nhau.

Điểm cuối nội bộ đòi **cả** mã nội bộ **lẫn** JWT người thao tác, và Traefik không định tuyến `/internal/` ra ngoài — ba lớp.

### 4. Các biện pháp khác

| Mối đe doạ | Biện pháp |
|---|---|
| Đổi doanh nghiệp bằng cách sửa địa chỉ | Mã doanh nghiệp chỉ từ JWT có chữ ký |
| Đẩy thân yêu cầu khổng lồ (làm đầy RAM / đĩa) | Lớp chặn từ chối > 21 MB **trước bước xác thực**; thân gửi từng khúc thì đếm dần và cắt |
| Tệp giả loại (`.exe` đổi đuôi) | Kiểm loại theo nội dung (chương 05) |
| Đi vòng đường dẫn (`../../etc/passwd`) | Tên tệp trên đĩa do máy chủ sinh ngẫu nhiên; mã doanh nghiệp chỉ `a-z0-9-`; đọc thì kiểm đường dẫn nằm trong thư mục gốc |
| Tải tệp gốc bị trình duyệt chạy như trang web | Trả kèm `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff` |
| Chèn SQL | Mọi giá trị đi qua tham số của psycopg; chỗ phải ghép dùng `sql.Literal` |
| Chèn ký tự xuống dòng vào nhật ký | Mã tương quan chỉ nhận ký tự an toàn |
| Lộ chi tiết lỗi | 500 chỉ trả mã tham chiếu 8 ký tự; vết lỗi đầy đủ ở nhật ký kỹ thuật |
| Lộ khoá, mật khẩu | Biến cấu hình kiểu `SecretStr` (không in ra nhật ký); khoá riêng và mật khẩu CSDL mã hoá AES-256-GCM |
| Lộ tên máy chủ CSDL | 503 *"Không kết nối được tới dữ liệu doanh nghiệp…"* chung chung |

> 💡 **Ví dụ lỗi 500 người dùng thấy** vs **người vận hành thấy**:
> - Màn hình: *"Không tải được dữ liệu. Vui lòng thử lại."* + mã tham chiếu `3fa9c21b`.
> - Nhật ký: `Lỗi không lường trước GET /api/t/knowledge/documents · tham chiếu 3fa9c21b · doanh nghiệp minhlong` + vết lỗi đầy đủ + `requestId=…`.

📂 Xem code: [knowledge/upload_limit.py](../../../sflow-rag/src/sflow_rag/knowledge/upload_limit.py) · [storage/file_store.py](../../../sflow-rag/src/sflow_rag/storage/file_store.py) · [common/errors.py](../../../sflow-rag/src/sflow_rag/common/errors.py)

### 5. Nhật ký hoạt động

Thao tác nhạy cảm với **khoá mô hình riêng** được ghi vào nhật ký hoạt động của doanh nghiệp (org-service lưu, quản trị xem ở trang *Nhật ký hoạt động*):

| Hành động | Khi nào |
|---|---|
| Đổi khoá (`LLM_KEY_CHANGE`) | Đặt, đổi, gỡ khoá riêng — không chứa khoá |
| Khoá bị từ chối (`LLM_KEY_INVALID`) | Thử khoá thất bại; khoá bị Gemini từ chối khi đang trả lời hay đánh chỉ mục — **tối đa một dòng mỗi 10 phút** để không ngập nhật ký |

Ghi nhật ký lỗi thì chỉ cảnh báo trong nhật ký kỹ thuật, không làm hỏng thao tác chính. Địa chỉ IP lấy từ `X-Forwarded-For` do cổng vào gắn.

📂 Xem code: [security/audit.py](../../../sflow-rag/src/sflow_rag/security/audit.py)

### 6. Dữ liệu cá nhân — xuất và ẩn danh

Theo yêu cầu bảo vệ dữ liệu cá nhân, org-service gọi hai điểm cuối nội bộ của rag:
- **xuất** phiên và tin nhắn trợ lý của một người;
- **ẩn danh** — xoá phiên, tin nhắn; gọi lại lần hai trả `0, 0` (an toàn khi thử lại).

Hai điểm cuối **không** đòi gói có trợ lý: doanh nghiệp đã tắt trợ lý vẫn phải xuất, xoá được dữ liệu cũ. Trên bản chạy thật, đã được service Java gọi thành công.

> 🔗 **Phía backend:** khi quản trị bấm *Xuất dữ liệu cá nhân* hoặc *Ẩn danh* một nhân viên trên trang Hồ sơ nhân viên, `org-service` gom dữ liệu của mình rồi gọi thêm `rag-service` để gom/xoá phần trợ lý. 📂 [internal/](../../../sflow-rag/src/sflow_rag/internal)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Thay vì | Lý do |
|---|---|---|
| JWT HS256 khoá chung, mỗi service tự kiểm | Hỏi auth-service mỗi yêu cầu | Không thêm lượt gọi; cùng cách các service Java làm |
| JWT chỉ mang danh tính, quyền tra qua API đệm 30 giây | Nhúng danh sách quyền vào JWT | JWT sống 8 giờ: gỡ quyền thì người đó vẫn thao tác được tới 8 giờ (CH-13). Rag chỉ chậm tối đa 30 giây |
| Mã nội bộ + JWT cho `/internal/**` | Chỉ tin mạng nội bộ cụm | Một pod bị chiếm vẫn không gọi được nếu không có mã; biết ai thao tác |
| Chặn cỡ thân trước xác thực | Chỉ kiểm trong điểm cuối | Thân đã đọc vào bộ nhớ / đĩa tạm thì đã muộn |

---

## ❓ Hội đồng có thể hỏi

**1. Ai đó tự ký JWT với `"tenant": "daiviet"` thì sao?**
> Không có khoá bí mật thì chữ ký sai → 401. Đổi header sang `alg: none` cũng không qua vì thuật toán được cố định HS256.

**2. Nhân viên bị khoá tài khoản lúc đang dùng trợ lý thì sao?**
> Hồ sơ quyền đệm 30 giây; sau tối đa 30 giây, yêu cầu kế tiếp thấy tài khoản bị khoá → 403. JWT còn hạn cũng không giúp, vì trạng thái tài khoản không nằm trong JWT.

**3. Sao điểm cuối nội bộ cần cả mã nội bộ lẫn JWT?**
> Mã nội bộ chứng minh "lời gọi từ một service SFLOW". JWT cho biết **thay mặt ai** và **doanh nghiệp nào** — rag mở đúng CSDL theo claim `tenant`, không tin tham số đường dẫn.

**4. Tải tệp 2 GB để làm sập service được không?**
> Lớp chặn thấy `Content-Length` > 21 MB thì trả 400 ngay, chưa đọc thân; gửi từng khúc thì đếm dần và cắt. Chạy trước cả kiểm mã thông báo. Trong cụm, thư mục tạm của pod còn giới hạn 512 MiB.

**5. Lỗi 500 có lộ thông tin gì không?**
> Không. Người dùng chỉ thấy câu báo chung và mã tham chiếu 8 ký tự; người vận hành tra mã đó trong nhật ký để thấy vết lỗi đầy đủ.

**6. Có giới hạn tần suất gọi trợ lý không, chống spam thế nào?**
> Không có bộ giới hạn theo người ở `rag-service`; thay vào đó lượt hỏi tháng theo gói (giữ chỗ nguyên tử), trần ngày toàn nền tảng và giới hạn phút khi nhúng (chương 12). Đăng nhập có bộ giới hạn tần suất ở auth-service. Giới hạn theo từng người là hướng mở rộng.

---

## 📂 Nguồn trong code

- JWT, tài khoản, quyền, mã hoá, nhật ký: [security/](../../../sflow-rag/src/sflow_rag/security)
- Chuỗi kiểm, mã nội bộ: [deps.py](../../../sflow-rag/src/sflow_rag/deps.py)
- Chặn cỡ thân: [knowledge/upload_limit.py](../../../sflow-rag/src/sflow_rag/knowledge/upload_limit.py) · kho tệp: [storage/file_store.py](../../../sflow-rag/src/sflow_rag/storage/file_store.py)
- Lỗi, mã tham chiếu: [common/errors.py](../../../sflow-rag/src/sflow_rag/common/errors.py)
- Dữ liệu cá nhân: [internal/](../../../sflow-rag/src/sflow_rag/internal)
- Kiểm thử: [tests/unit/test_jwt.py](../../../sflow-rag/tests/unit/test_jwt.py), [tests/unit/test_upload_limit.py](../../../sflow-rag/tests/unit/test_upload_limit.py)
