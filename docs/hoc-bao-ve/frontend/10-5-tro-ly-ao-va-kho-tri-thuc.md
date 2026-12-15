# Chương 10.5 — Trợ lý ảo và kho tri thức (phía giao diện của RAG)

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **cao** — phần "tích hợp RAG" trong tên đề tài
> Hành trình trọn một câu hỏi qua giao diện → backend → `rag-service` → Gemini, và bảng *lỗi ở chặng nào → người dùng thấy gì*: **[Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md)**. Chương này chỉ giữ phần **riêng của giao diện**.

## ⚡ Đọc nhanh

- Giao diện là **cửa ngõ** của RAG: gửi câu hỏi, hiện câu trả lời và nguồn, quản lý kho tài liệu. Truy xuất, lọc quyền, gọi mô hình, kiểm trích dẫn đều ở `rag-service`.
- Ô nhập **không gửi câu dở** khi đang gõ dấu tiếng Việt (`isComposing`).
- Câu trả lời được **tự dựng thành React** (đoạn, đậm, danh sách, bảng) — không HTML thô, không thư viện Markdown; `[n]` thành nút mở nguồn, **PDF mở đúng trang**.
- Tải tài liệu: kiểm loại tệp **theo nội dung** ngay khi chọn, thanh tiến trình từng tệp, bảng **hỏi lại 5 giây** chỉ khi còn tài liệu đang xử lý.
- Dải báo phía trên ô nhập: hết lượt tháng · **hết lượt chung hôm nay (kèm giờ mở lại)** · kho trống · tài liệu đang xử lý.
- **Tuỳ biến theo từng doanh nghiệp:** phạm vi đọc tài liệu, khoá mô hình riêng, cảnh báo mức dùng từ 90 %, dải báo hết lượt.

---

## 📘 Kiến thức nền

### RAG — nhắc lại một câu

Tìm đoạn tài liệu liên quan rồi đưa cho mô hình trả lời kèm trích dẫn; không huấn luyện lại mô hình. Chi tiết ở [bộ RAG chương 01](../rag/01-rag-tu-con-so-0.md).

> 💡 **Ví dụ đời thường:** học sinh làm bài **được mở sách** — lật đúng trang, viết câu trả lời có ghi "theo trang 12". Không có trong sách thì nói "không tìm thấy căn cứ".

### Bộ gõ tiếng Việt và `isComposing`

Bộ gõ (IME — Unikey, bộ gõ của hệ điều hành) gõ "tieengs" rồi mới **chốt** thành "tiếng". Trong lúc đang ghép chữ, phím Enter có thể là để chốt chữ chứ không phải để gửi. Trình duyệt báo trạng thái đó bằng `KeyboardEvent.isComposing = true`.

---

## 🔧 Trong SFLOW

### 1. Các màn (đều cần gói bật mô-đun trợ lý)

| Trang | Việc | Quyền |
|---|---|---|
| **Trợ lý ảo** | Hỏi đáp | Hỏi trợ lý |
| **Lịch sử hỏi đáp** | Tìm lại phiên cũ | Hỏi trợ lý |
| **Kho tri thức** | Bảng tài liệu, trạng thái đánh chỉ mục | Quản lý kho |
| **Tải tài liệu** | Tải lên / sửa, phạm vi đọc | Quản lý kho |
| **Chi tiết tài liệu** | Thông tin, các đoạn, lịch sử lần thử | Quản lý kho |
| **Khoá mô hình riêng** | Dán / thử / gỡ khoá Gemini riêng | Quản lý kho |
| **Mức dùng trợ lý** | Lượt hỏi, số đoạn, token, biểu đồ theo ngày | Quản lý kho |

Nhân viên thường (chỉ có quyền hỏi) thấy *Hỏi đáp* và *Lịch sử*; người quản lý kho thấy thêm 5 màn.

📂 Xem code: [features/assistant/pages/](../../../sflow-frontend/src/features/assistant/pages)

### 2. Luồng hỏi đáp phía giao diện

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant QC as Ô nhập
    participant P as AssistantChatPage
    participant RAG as rag-service
    U->>QC: gõ câu hỏi, Enter
    QC->>QC: kiểm 3–2.000 ký tự · bỏ qua Enter khi đang ghép dấu
    QC->>P: onSend(question)
    alt chưa có phiên
        P->>RAG: tạo phiên
        P->>P: ghi ?session=<id> lên địa chỉ
    end
    P->>P: ba chấm sau 0,6 s · "Đang tìm trong tài liệu nội bộ…" sau 5 s
    P->>RAG: gửi câu hỏi
    RAG-->>P: câu trả lời đã kiểm trích dẫn + nguồn → hiện MỘT LẦN
    alt bấm "Dừng chờ"
        P->>P: đổi số thứ tự lần gửi → kết quả về sau bị bỏ qua
    end
    alt 503
        P-->>U: câu hỏi "chưa hoàn tất" + nút Gửi lại
    else 429
        P-->>U: dải báo hết lượt, khoá ô nhập
    end
```

Hai chi tiết đáng nói:
- **Phiên mới chỉ tạo khi gửi câu đầu tiên** — mở trang hỏi đáp không sinh phiên rỗng.
- **"Dừng chờ" không huỷ yêu cầu HTTP** mà đổi số thứ tự lần gửi; kết quả về sau mang số cũ nên bị bỏ qua. Máy chủ vẫn lưu câu trả lời nếu nó về — tải lại phiên là thấy.

```ts
// src/features/assistant/pages/AssistantChatPage.tsx — xử lý lỗi khi gửi (rút gọn)
} catch (error) {
  if (sendCounter.current !== current.token || !isAppError(error)) return;   // lần gửi đã bị dừng chờ → bỏ qua
  if (error.status === 503) setFailure({ sessionId: targetSession, afterMessageId: current.afterMessageId });
  else if (error.status === 429) setBlockedError(error);
  else setSendError(error);
}
```

> 💡 **Ví dụ "Dừng chờ":** Gemini chậm, 12 giây chưa có trả lời → người dùng bấm *Dừng chờ* → câu hỏi hiện nhãn *"Câu trả lời chưa hoàn tất vì kết nối bị gián đoạn hoặc bạn đã dừng chờ. Câu hỏi vẫn được giữ — bấm Gửi lại để thử lần nữa."* Nếu 3 giây sau câu trả lời về, giao diện bỏ qua; mở lại phiên thì vẫn thấy câu trả lời đã lưu.

**Dải báo phía trên ô nhập** — đọc từ thông tin hạn mức trả kèm danh sách phiên:

| Tình huống | Dải báo |
|---|---|
| Hết lượt tháng | Đỏ: *"Đã dùng hết lượt hỏi trợ lý ảo trong tháng. Gói … cho phép … lượt mỗi tháng."* — khoá ô nhập |
| Nền tảng hết lượt chung hôm nay | Vàng: *"Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau 15:00…"* — khoá ô nhập |
| Kho chưa có tài liệu dùng được | Xanh: kho trống |
| Có tài liệu đang xử lý | Vàng: số tài liệu chưa tham gia câu trả lời |

Ghép tin nhắn thành lượt hỏi–đáp đúng thứ tự (kể cả khi câu trả lời về muộn sau câu hỏi kế) là hàm thuần `utils/chatThread.ts`. Cuộn lên đầu khung để tải tin cũ hơn.

📂 Xem code: [AssistantChatPage.tsx](../../../sflow-frontend/src/features/assistant/pages/AssistantChatPage.tsx) · [utils/chatThread.ts](../../../sflow-frontend/src/features/assistant/utils/chatThread.ts)

### 3. Ô nhập — không gửi câu dở khi gõ dấu

```tsx
// src/features/assistant/components/chat/QuestionComposer.tsx (rút gọn)
const QUESTION_MIN = 3;
const QUESTION_MAX = 2_000;
const COUNTER_THRESHOLD = 200;           // còn dưới 200 ký tự mới hiện bộ đếm

const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
  // Enter gửi; Shift+Enter xuống dòng; đang ghép dấu (isComposing) thì Enter là chốt chữ, không gửi
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
  event.preventDefault();
  send();
};
```

> 💡 **Ví dụ:** gõ "nghỉ phép" bằng bộ gõ ghép chữ, tới "nghỉ phe" bấm Enter để chốt chữ "phép". Không có kiểm `isComposing` → câu "nghỉ phe" bị gửi đi dở dang. Có kiểm → Enter chỉ chốt chữ, phải bấm Enter thêm lần nữa mới gửi.

### 4. Hiển thị câu trả lời — `AnswerContent`

Câu trả lời chỉ dùng bốn dạng: đoạn văn, chữ đậm `**…**`, danh sách (dòng bắt đầu `- `), bảng (dòng `| … |`). Giao diện tự tách thành thành phần React:

```ts
// src/features/assistant/components/chat/AnswerContent.tsx — parseBlocks (rút gọn)
for (const rawLine of content.split('\n')) {
  const line = rawLine.trimEnd();
  if (line.trim() === '') { blocks.push({ kind: 'paragraph', lines: [] }); continue; }   // dòng trống: ngắt đoạn
  if (line.startsWith('- ')) { /* gom vào danh sách */ continue; }
  if (line.startsWith('|')) {
    if (TABLE_SEPARATOR.test(line)) continue;                                           // bỏ dòng | --- |
    /* gom vào bảng */ continue;
  }
  /* gom vào đoạn văn */
}
```

Trong từng dòng, một biểu thức chính quy tách các mẩu:

| Mẩu | Thành |
|---|---|
| `**…**` | `<strong>` |
| `[n]` | Nút có nhãn đọc màn hình *"nguồn n: tên tài liệu"*; bấm thì mở popup nguồn, **tô câu của đoạn khớp với ý đứng trước dấu** |
| Mã đơn có trong danh sách mã đơn của câu trả lời | Liên kết tới trang chi tiết đơn |
| Còn lại | Chữ thường — React tự thoát ký tự, **không có đường nào biến chữ thành HTML** |

```mermaid
flowchart LR
    T["Chuỗi trả lời"] --> PB["tách khối: đoạn / danh sách / bảng"]
    PB --> IL["tách mẩu trong dòng: **đậm** · [n] · mã đơn"]
    IL --> R1["<strong>"]
    IL --> R2["Nút [n] → popup nguồn"]
    IL --> R3["Liên kết chi tiết đơn"]
    IL --> R4["chữ thường (React tự thoát)"]
```

**Vì sao không dùng thư viện Markdown** (`react-markdown`, `marked`): chúng hiểu đủ cú pháp — liên kết, ảnh, HTML thô — rộng hơn mức cho phép, lại thêm một thư viện vào gói. Câu trả lời chỉ dùng bốn dạng nên tự dựng vừa đủ và không có đường chèn mã.

📂 Xem code: [components/chat/AnswerContent.tsx](../../../sflow-frontend/src/features/assistant/components/chat/AnswerContent.tsx)

### 5. Popup nguồn và mở PDF đúng trang

Popup hiện tên tài liệu, vị trí (mục, trang), đoạn trích có câu tô sáng. Mỗi lần mở đều hỏi lại máy chủ — tài liệu đã xoá, đã thay bản khác hay người xem hết quyền thì báo *"không còn mở được"* nhưng vẫn hiện đoạn trích đã chụp.

```ts
// src/components/knowledge/SourceModal.tsx — openOriginal (rút gọn)
const isPdfPage = source.fileType === 'PDF' && source.page !== null;
const tab = isPdfPage ? window.open('', '_blank') : null;   // mở thẻ mới NGAY trong cú bấm
if (tab) tab.opener = null;                                  // cắt đường thẻ mới với ngược về ứng dụng
try {
  const file = await download.mutateAsync({ documentId: source.documentId, fileName: availability.fileName });
  if (!tab) { saveFile(file); return; }                     // không phải PDF: tải về
  const url = URL.createObjectURL(file.blob);               // tệp tải bằng mã đăng nhập → Blob URL
  tab.location.href = `${url}#page=${source.page ?? 1}`;    // trình xem PDF của trình duyệt nhảy đúng trang
} catch {
  tab?.close();                                             // tài liệu vừa mất → đóng thẻ, báo "không còn mở được"
}
```

| Kỹ thuật | Vì sao |
|---|---|
| Mở thẻ **đồng bộ** trong cú bấm | Mở sau khi chờ tải thì trình duyệt coi là cửa sổ tự bật và chặn |
| `opener = null` | Trang trong thẻ mới không với ngược về ứng dụng (tabnabbing) |
| Blob URL | Tệp gốc phải tải kèm JWT — không mở thẳng địa chỉ API được |
| `#page=n` | Tham số chuẩn của trình xem PDF tích hợp trong trình duyệt |

📂 Xem code: [components/knowledge/SourceModal.tsx](../../../sflow-frontend/src/components/knowledge/SourceModal.tsx)

### 6. Tải tài liệu

Chọn hoặc kéo tối đa **10 tệp một lượt**; mỗi tệp được kiểm loại thật và dung lượng **ngay khi chọn**, có tên sửa được, tiến trình và kết quả riêng — **tệp lỗi không chặn tệp khác**; một phạm vi đọc áp cho cả lượt.

**Kiểm loại tệp theo nội dung** (dùng chung với bộ mock):

```ts
// src/lib/knowledge/fileRules.ts — detectType
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];          // "PK.." — DOCX, XLSX thực chất là tệp nén
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];    // "%PDF-"
if (startsWith(bytes, PDF_SIGNATURE)) return 'PDF';
if (startsWith(bytes, ZIP_SIGNATURE)) {
  const text = asLatin1(bytes);                           // tên mục trong tệp nén không bị nén → đọc thẳng
  if (text.includes('word/document.xml')) return 'DOCX';
  if (text.includes('xl/workbook.xml')) return 'XLSX';
  return null;
}
return looksLikeText(bytes.subarray(0, TEXT_SNIFF_BYTES)) ? 'TXT' : null;
```

Giới hạn: PDF / DOCX / TXT / XLSX · ≤ 20 MB một tệp · ≤ 10 tệp và 100 MB mỗi lượt · PDF ≤ 300 trang · tệp rỗng bị loại · PDF chỉ có ảnh quét được đánh dấu sớm. **Kiểm ở trình duyệt chỉ để báo sớm — máy chủ kiểm lại.**

> 💡 **Ví dụ:** đổi tên `video.mp4` thành `quy-che.pdf` rồi chọn → dòng tệp đỏ ngay: *"Tệp không hợp lệ. Chỉ chấp nhận PDF, DOCX, TXT, XLSX… Tệp bạn chọn là không rõ loại…"* — chưa gửi gì lên máy chủ.

**Gửi kèm tiến trình:**

```ts
// src/features/assistant/api/knowledgeHttpApi.ts — uploadDocument
const body = new FormData();
body.append('file', file);
body.append('meta', new Blob([JSON.stringify(meta)], { type: 'application/json' }));   // phần JSON trong multipart
return http.post<KnowledgeRow>('EP-11-02', apiPaths.tenant('/knowledge/documents'), body, {
  onUploadProgress: progressListener(file, onProgress),                                 // Axios báo byte đã gửi
});
```

Tệp gửi **lần lượt từng tệp**, mỗi tệp một thanh tiến trình. Kiểm thêm theo gói (dung lượng còn lại, trần số đoạn) ở `utils/uploadChecks.ts`.

📂 Xem code: [lib/knowledge/fileRules.ts](../../../sflow-frontend/src/lib/knowledge/fileRules.ts) · [api/knowledgeHttpApi.ts](../../../sflow-frontend/src/features/assistant/api/knowledgeHttpApi.ts)

### 7. Theo dõi đánh chỉ mục

Bảng tài liệu và trang chi tiết **tự hỏi lại mỗi 5 giây chỉ khi còn tài liệu đang xử lý** (chương 05, mục 3); hiện 5 giai đoạn *bóc chữ → chia đoạn → nhúng → ghi chỉ mục → kích hoạt*, số lần thử, giờ thử lại kế. Thay tệp: bản cũ vẫn dùng được tới khi bản mới xử lý xong.

### 8. Phạm vi đọc, khoá riêng, mức dùng

- **Phạm vi đọc:** toàn doanh nghiệp · theo đơn vị (gồm đơn vị con) · theo vai trò, kèm câu nhắc *"người ngoài phạm vi chỉ nhận câu 'không tìm thấy căn cứ'"*. **Thu hẹp** phạm vi phải xác nhận. Việc **lọc** là của `rag-service`.
- **Khoá mô hình riêng:** chọn dùng khoá của nền tảng (trừ lượt của gói) hay khoá riêng (không trừ). Khoá đã lưu chỉ hiện **dạng che**; nút *Thử khoá*; gỡ khoá để về khoá nền tảng. Giao diện không bao giờ nhận lại khoá đầy đủ.
- **Mức dùng:** lượt hỏi, số đoạn, tài liệu theo trạng thái, dung lượng, token, biểu đồ lượt hỏi theo ngày (Recharts). Từ **90 %** viền vàng + dải cảnh báo; hết lượt viền đỏ; có dải báo *hết lượt chung hôm nay* khi nền tảng bị chặn.

📂 Xem code: [components/ScopeFields.tsx](../../../sflow-frontend/src/features/assistant/components/ScopeFields.tsx) · [pages/LlmKeyPage.tsx](../../../sflow-frontend/src/features/assistant/pages/LlmKeyPage.tsx) · [pages/AssistantUsagePage.tsx](../../../sflow-frontend/src/features/assistant/pages/AssistantUsagePage.tsx)

### 9. Mock của trợ lý

Bộ mock mô phỏng: chia đoạn, tìm theo từ, lọc theo phạm vi, đánh chỉ mục qua các giai đoạn, câu trả lời kèm `[n]`, lỗi giả (503, 429). Mock **không** gọi mô hình thật — chỉ để giao diện chạy được và kiểm mọi nhánh; chất lượng trả lời thật đo ở `rag-service` ([bộ RAG chương 15](../rag/15-danh-gia-chat-luong.md)).

📂 Xem code: [testing/mocks/chatMockApi.ts](../../../sflow-frontend/src/testing/mocks/chatMockApi.ts) · [testing/mocks/engine/](../../../sflow-frontend/src/testing/mocks/engine)

> 🔗 **Phía backend:** Traefik đưa thẳng `/api/t/ai/**`, `/api/t/knowledge/**` tới **rag-service** (Python), không qua service Java. Các service Java chỉ tham gia gián tiếp: org-service cấp hồ sơ quyền và giữ lượt tháng, ticket-service trả đơn khi trợ lý tra đơn. Chi tiết: [Hành trình FE ↔ RAG](../hanh-trinh-fe-rag.md).

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Hiện câu trả lời **một lần** khi máy chủ kiểm trích dẫn xong | Máy chủ phải thay câu không có `[n]` hợp lệ bằng lời từ chối — hiện chữ dần thì không kịp kiểm | Hiện chữ dần (stream) |
| Tự dựng định dạng | Không HTML thô; đủ đoạn / đậm / danh sách / bảng | `react-markdown`, `marked` |
| Kiểm loại tệp theo nội dung | Bắt tệp đổi đuôi; báo sớm | Chỉ theo đuôi |
| Hỏi vòng có điều kiện | Không hỏi khi không có gì đang xử lý | WebSocket |
| Dừng chờ bằng bộ đếm | Đơn giản; câu trả lời vẫn được máy chủ lưu nên huỷ không có lợi | `AbortController` huỷ yêu cầu |

---

## ❓ Hội đồng có thể hỏi

**1. Giao diện làm gì trong RAG?**
> Gửi câu hỏi, hiện câu trả lời kèm trích dẫn, mở đoạn nguồn, và quản lý kho tài liệu (tải lên, phạm vi đọc, theo dõi đánh chỉ mục). Truy xuất, lọc quyền, gọi mô hình và kiểm trích dẫn đều ở `rag-service`; người hỏi được xác định từ JWT, không từ nội dung câu hỏi.

**2. Câu trả lời của mô hình có thể chứa mã độc HTML không?**
> Không gây hại được: `AnswerContent` tự tách chuỗi thành đoạn, danh sách, bảng và chỉ dựng thành phần React; chữ còn lại React tự thoát. Không có `dangerouslySetInnerHTML` (ESLint cấm), không ảnh, không liên kết ra ngoài. Máy chủ cũng đã lọc ảnh / liên kết trước khi lưu.

**3. `isComposing` để làm gì?**
> Khi gõ tiếng Việt bằng bộ gõ ghép chữ, Enter có thể là để chốt chữ đang ghép. Ô nhập bỏ qua Enter khi `isComposing` là `true` để không gửi câu dở dang.

**4. Bấm `[2]` thì chuyện gì xảy ra?**
> Mở popup nguồn thứ 2: hỏi lại máy chủ tài liệu còn mở được không, hiện đoạn trích và tô câu khớp với ý đứng trước dấu. Nút mở tài liệu gốc mở PDF ở thẻ mới đúng trang bằng `#page=n`; loại khác thì tải về.

**5. Làm sao biết tệp tải lên đúng là PDF?**
> Đọc byte đầu: PDF bắt đầu bằng `%PDF-`; DOCX / XLSX là tệp nén bắt đầu `PK`, bên trong có `word/document.xml` hoặc `xl/workbook.xml`; TXT phải là chữ UTF-8 hợp lệ. Máy chủ kiểm lại.

**6. Hết lượt chung trong ngày thì nhân viên thấy gì?**
> Dải vàng phía trên ô nhập với giờ mở lại lấy từ máy chủ (máy chủ lấy từ chính Gemini), ô nhập bị khoá — không phải gửi rồi mới bị từ chối. Lượt hỏi trong tháng của doanh nghiệp không bị trừ.

---

## 📂 Nguồn trong code

- Trang: [features/assistant/pages/](../../../sflow-frontend/src/features/assistant/pages)
- Ô nhập, hiện câu trả lời: [features/assistant/components/chat/](../../../sflow-frontend/src/features/assistant/components/chat)
- Gọi API, hỏi vòng: [features/assistant/api/](../../../sflow-frontend/src/features/assistant/api)
- Popup nguồn, khối tài liệu liên quan: [components/knowledge/](../../../sflow-frontend/src/components/knowledge)
- Kiểm tệp: [lib/knowledge/fileRules.ts](../../../sflow-frontend/src/lib/knowledge/fileRules.ts)
- Mock: [testing/mocks/](../../../sflow-frontend/src/testing/mocks)
