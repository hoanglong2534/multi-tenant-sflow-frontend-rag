# Chương 10.7 — Bảng điều khiển và báo cáo: Recharts, xuất Excel

> Ước thời gian học: 45 phút · Mức cần nắm: **trung bình**

## ⚡ Đọc nhanh

- **4 trang số liệu**: 2 cho nền tảng (bảng điều khiển, doanh thu), 2 cho doanh nghiệp (trang chủ, báo cáo đơn).
- Trang chủ doanh nghiệp **cộng dồn theo quyền**: máy chủ chỉ trả khối người xem được thấy — giao diện không tự suy.
- **3 biểu đồ Recharts bọc chung + 1 biểu đồ thanh ngang tự dựng bằng HTML**; mọi biểu đồ có câu tóm tắt cho trình đọc màn hình, bảng số đi kèm, **bảng màu kiểm mù màu**.
- **Biểu đồ bấm được để lọc**; bộ lọc nằm trên địa chỉ trang (gửi link được).
- **Báo cáo xuất Excel ở máy chủ**; trình duyệt tự dựng Excel chỉ ở vài chỗ máy chủ chưa có điểm cuối. (PDF dùng cho hoá đơn và sơ đồ, không cho báo cáo.)

---

## 📘 Kiến thức nền

### Thư viện biểu đồ khai báo

Recharts mô tả biểu đồ bằng thành phần (`<BarChart><XAxis/><YAxis/><Bar/></BarChart>`), thư viện tự vẽ SVG — giống viết giao diện React thường.

### Trợ năng của biểu đồ

Hình không đọc được bằng trình đọc màn hình; màu không phân biệt được với người mù màu. Cách chuẩn: gắn **câu tóm tắt** (`role="img"` + `aria-label`) và luôn kèm **bảng số / nhãn chữ**.

> 💡 **Ví dụ câu tóm tắt** của biểu đồ lượt hỏi trợ lý: *"Lượt hỏi trợ lý 30 ngày qua: tổng 412, cao nhất 38 lượt ngày 27/11."* — người khiếm thị nghe được ý chính mà không cần nhìn cột.

---

## 🔧 Trong SFLOW

### 1. Các trang

| Trang | Ai xem | Nội dung |
|---|---|---|
| Bảng điều khiển nền tảng | Quản trị nền tảng | 4 thẻ số của kỳ; khối *Cần xử lý ngay* (khởi tạo lỗi, vượt hạn mức), doanh nghiệp sắp hết hạn; doanh thu 12 tháng, doanh nghiệp theo gói |
| Báo cáo doanh thu | Quản trị nền tảng | Khoảng ngày (mặc định 12 tháng, tối đa 36); doanh thu theo tháng — **bấm một cột** thì bảng hoá đơn chưa thu lọc theo tháng đó; theo gói; xuất |
| **Trang chủ doanh nghiệp** | Mọi người dùng doanh nghiệp | Khối hiện theo quyền |
| Báo cáo đơn | Quyền xem báo cáo + gói có mô-đun báo cáo | Khoảng ngày (mặc định tháng này, tối đa 24 tháng); 5 thẻ; 2 biểu đồ thanh ngang — **bấm một thanh là thêm bộ lọc**; bảng theo mẫu đơn — bấm dòng mở danh sách đơn cùng bộ lọc |

Bộ lọc, kỳ đều nằm **trên địa chỉ trang**. Dữ liệu tải lại khi quay lại thẻ (chương 05).

📂 Xem code: [features/report/pages/](../../../sflow-frontend/src/features/report/pages)

### 2. Trang chủ doanh nghiệp — cộng dồn theo quyền

```mermaid
flowchart TD
    ME["GET /api/reports/dashboard"] --> D{"Máy chủ trả khối nào?"}
    D -->|"mọi người"| K1["Việc chờ tôi xử lý · Đơn tôi gửi"]
    D -->|"là trưởng đơn vị"| K2["Đơn vị tôi phụ trách<br/>(chọn đơn vị nếu phụ trách nhiều)"]
    D -->|"xem được mọi đơn"| K3["Toàn doanh nghiệp"]
    D -->|"quản trị doanh nghiệp"| K4["Cảnh báo cấu hình · Việc thiết lập ban đầu"]
    D -->|"có quyền xem báo cáo"| K5["Đường vào báo cáo"]
```

> 💡 **Ví dụ:** cùng mở trang chủ Minh Long:
> - nhân viên Ca sáng → *Việc chờ tôi (0)*, *Đơn tôi gửi (3)*;
> - Trưởng phòng Nhân sự → thêm *Đơn vị tôi phụ trách: Phòng Nhân sự (12 đơn tháng này)*;
> - Quản trị doanh nghiệp → thêm *Toàn doanh nghiệp*, cảnh báo *"2 đơn vị chưa có trưởng — đơn gửi lên sẽ không có người duyệt"*, danh sách việc thiết lập ban đầu còn dở.

Cùng triết lý với `allowedActions` (chương 10.4): **máy chủ quyết, giao diện vẽ cái được trả**. Số liệu báo cáo đơn cũng chỉ trong phạm vi xem đơn của người xem.

Thẻ số dùng hiệu ứng **số đếm**, nhưng luôn vẽ sẵn giá trị thật — hiệu ứng lỗi hay không chạy thì vẫn thấy đúng số.

> 🔗 **Phía backend:** `ticket-service` trả `/api/reports/dashboard` và báo cáo đơn — tự chọn khối theo quyền và vị trí quản lý của người xem, chỉ đếm đơn trong phạm vi người đó xem được. Báo cáo doanh thu của nền tảng ở `org-service` (`/api/reports/admin/*`). Xuất Excel dựng ở máy chủ bằng Apache POI. Từng có lỗi: xuất danh sách đơn trả JSON thay vì tệp (BE-114) — đã sửa. 📂 [XlsxWorkbookWriter.java](<../../../../Đồ Án Tốt Nghiệp - BE/multi-tenant-sflow-backend-infra/libs/common/src/main/java/com/doan/sflow/export/XlsxWorkbookWriter.java>)

### 3. Bốn thành phần biểu đồ dùng chung

| Thành phần | Dựng bằng | Dùng ở |
|---|---|---|
| `DailyBarChart` | Recharts — cột theo ngày | Mức dùng trợ lý, báo cáo |
| `SeriesBarChart` | Recharts — cột nhóm nhiều chuỗi, bấm cụm cột báo nhóm cho trang | Doanh thu theo tháng |
| `ShareDonutChart` | Recharts — vòng tròn rỗng tâm **kèm bảng số**; > 4 phần gom "Khác" | Doanh nghiệp theo gói, doanh thu theo gói |
| `HorizontalBarList` | **HTML thuần**; mỗi dòng bấm được là `<button>` thật; > 10 dòng gom "Khác" | Báo cáo đơn theo đơn vị, theo lĩnh vực |

```tsx
// src/components/chart/DailyBarChart.tsx (rút gọn)
const { token } = theme.useToken();                                        // màu lấy từ theme antd
return (
  <div role="img" aria-label={summary} style={{ width: '100%', height }}>   {/* trình đọc màn hình đọc câu tóm tắt */}
    <ResponsiveContainer width="100%" height="100%">                       {/* co giãn theo khung */}
      <BarChart data={data}>
        <XAxis dataKey="label" /> <YAxis allowDecimals={false} tickFormatter={formatValue} />
        <Tooltip formatter={(value) => [formatValue(Number(value)), valueLabel]} />
        <Bar dataKey="value" fill={token.colorInfo} isAnimationActive={false} />   {/* tắt hoạt cảnh của thư viện */}
      </BarChart>
    </ResponsiveContainer>
  </div>
);
```

| Điểm | Vì sao |
|---|---|
| `role="img"` + `aria-label` | Trình đọc màn hình đọc câu tóm tắt thay cho hình |
| Màu từ theme antd | Đồng bộ với giao diện |
| `isAnimationActive={false}` | Chuyển động do hệ hiệu ứng của dự án tự quản (chương 13); ảnh chụp kiểm thử ổn định |

**Bảng màu kiểm mù màu:** bốn màu theo thứ tự cố định, đã kiểm phân biệt được với người mù màu trên nền sáng; **không dùng màu trạng thái** (đỏ, vàng, xanh lá) để khỏi đọc nhầm thành "lỗi", "đạt". Quá bốn phần thì gom vào "Khác" màu xám — không sinh thêm màu.

**Vì sao `HorizontalBarList` tự dựng:** cần mỗi dòng là **nút thật** (Tab + Enter, tên đọc lấy từ chính chữ trong nút) — khó làm với Recharts.

📂 Xem code: [components/chart/](../../../sflow-frontend/src/components/chart)

### 4. Xuất tệp — hai đường

```mermaid
flowchart LR
    subgraph SV["Máy chủ dựng tệp"]
        B1["Nút Xuất"] --> E1["gọi điểm cuối xuất<br/>đúng bộ lọc đang xem"]
        E1 --> H1["nhận Blob + tên tệp<br/>(Content-Disposition)"]
        H1 --> S1["trình duyệt lưu .xlsx"]
    end
    subgraph CL["Trình duyệt dựng tệp"]
        B2["Xuất danh sách doanh nghiệp /<br/>dòng lỗi nhập nhân viên"] --> X["write-excel-file (nạp lười)"]
        X --> S2["trình duyệt lưu .xlsx"]
    end
```

- **Báo cáo, nhật ký**: nút Xuất gọi điểm cuối xuất **đúng bộ lọc đang xem**; máy chủ dựng tệp; lỗi (vượt trần số dòng, mất quyền) đi qua bộ xử lý lỗi chung.
- **Dựng ở trình duyệt** (thư viện `write-excel-file` nạp lười): mỗi bảng một trang tính, tiêu đề in đậm đứng yên khi cuộn, cột rộng theo nội dung, số giữ kiểu số, **chữ giữ nguyên** (số điện thoại không mất số 0 đầu). Dùng cho danh sách doanh nghiệp (máy chủ chưa có điểm cuối xuất — giao diện lấy lần lượt từng trang 100 dòng) và danh sách dòng lỗi khi nhập nhân viên từ Excel.

📂 Xem code: [lib/export/xlsx.ts](../../../sflow-frontend/src/lib/export/xlsx.ts) · [components/data-table/ExportButton.tsx](../../../sflow-frontend/src/components/data-table/ExportButton.tsx) · [lib/api/download.ts](../../../sflow-frontend/src/lib/api/download.ts)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Phương án khác |
|---|---|---|
| Recharts, bọc thành 3 thành phần | Thành phần React thuần, API khai báo, đủ cho cột / tròn / đường, giấy phép MIT; chỉ nằm trong gói của trang dùng nó | Chart.js qua react-chartjs-2 |
| Biểu đồ thanh ngang bằng HTML | Dòng là nút thật — trợ năng tốt, không phụ thuộc thư viện | Recharts ngang — khó làm từng thanh thành nút bàn phím |
| Kèm bảng số / câu tóm tắt | Trình đọc màn hình và người mù màu vẫn đọc được | Chỉ hình |
| Tắt hoạt cảnh thư viện | Hệ hiệu ứng tự quản; ảnh kiểm thử ổn định | Để mặc định |
| Báo cáo xuất ở máy chủ | Dữ liệu lớn, đúng phạm vi quyền | Dựng ở trình duyệt — phải tải hết dữ liệu về |
| Trang chủ cộng dồn theo khối máy chủ trả | Không lệch quyền | Giao diện tự ẩn khối theo quyền |

---

## ❓ Hội đồng có thể hỏi

**1. Trang chủ của nhân viên và của quản trị doanh nghiệp khác nhau thế nào?**
> Cùng một trang, dựng theo nguyên tắc cộng dồn: máy chủ chỉ trả các khối người xem có quyền — nhân viên thấy việc chờ xử lý và đơn đã gửi; trưởng đơn vị thêm khối đơn vị; quản trị thêm toàn doanh nghiệp, cảnh báo cấu hình, việc thiết lập ban đầu.

**2. Biểu đồ có dùng được với người khiếm thị không?**
> Mỗi biểu đồ Recharts bọc trong khối `role="img"` có câu tóm tắt; biểu đồ tròn luôn kèm bảng số; biểu đồ thanh ngang tự dựng có mỗi dòng là nút thật dùng được bằng bàn phím. Bảng màu chọn để người mù màu phân biệt được và không trùng màu trạng thái.

**3. Xuất Excel làm ở đâu?**
> Báo cáo và nhật ký xuất ở máy chủ — giao diện gọi điểm cuối xuất đúng bộ lọc rồi lưu tệp. Chỉ vài chỗ máy chủ chưa có điểm cuối thì trình duyệt tự dựng bằng `write-excel-file` nạp lười.

**4. Bấm vào biểu đồ có tác dụng gì?**
> Báo cáo doanh thu: bấm một cột lọc hoá đơn chưa thu theo tháng đó. Báo cáo đơn: bấm một thanh thêm bộ lọc đơn vị hoặc lĩnh vực; bấm dòng mẫu đơn mở danh sách đơn cùng bộ lọc.

**5. Trưởng phòng xem báo cáo có thấy đơn của phòng khác không?**
> Không. Máy chủ chỉ đếm đơn trong phạm vi xem đơn của người xem — các đơn vị người đó làm trưởng (gồm đơn vị con), trừ khi có quyền xem mọi đơn.

---

## 📂 Nguồn trong code

- Trang báo cáo: [features/report/](../../../sflow-frontend/src/features/report)
- Biểu đồ dùng chung: [components/chart/](../../../sflow-frontend/src/components/chart)
- Xuất tệp: [lib/export/](../../../sflow-frontend/src/lib/export), [lib/api/download.ts](../../../sflow-frontend/src/lib/api/download.ts)
- Số đếm: [components/motion/CountUp.tsx](../../../sflow-frontend/src/components/motion/CountUp.tsx)
