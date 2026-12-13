# Chương 13 — Giao diện, chuyển động và khả năng tiếp cận

> Ước thời gian học: 1,5 giờ · Mức cần nắm: **trung bình** (điểm cộng khi demo; hội đồng ít hỏi sâu)

## ⚡ Đọc nhanh

- Theme dựng từ **một bộ token** (màu, phông, bo góc, kích thước); màu doanh nghiệp đi vào `colorPrimary` của antd (chương 09).
- **11 hiệu ứng có mục đích**, chung một bộ token thời lượng, phần lớn viết bằng **CSS** — không làm chậm lần tải đầu.
- Chuyển màn bằng **View Transitions API** do dự án **tự gọi** (vì dùng React Router chế độ khai báo).
- **Giảm chuyển động một nguồn** cho CSS, Motion, antd; toàn bộ e2e chạy lại ở chế độ này.
- **Trợ năng**: focus vào tiêu đề sau chuyển màn, chữ ẩn cho trình đọc màn hình, kéo thả / sơ đồ dùng được bằng phím, tương phản ≥ 4,5, vùng chạm 44 px.

---

## 📘 Kiến thức nền

### Design token

Giá trị thiết kế được đặt tên (màu chủ đạo, bo góc, thời lượng chuyển động) để mọi chỗ dùng chung; đổi một chỗ là đổi toàn bộ.

### View Transitions API

`document.startViewTransition(callback)`: trình duyệt **chụp** màn cũ, chạy `callback` để đổi DOM, chụp màn mới, rồi tự chạy hiệu ứng chuyển giữa hai ảnh theo CSS. Đặt `view-transition-name` cho một phần tử ở cả hai màn thì phần tử đó "bay" từ chỗ cũ sang chỗ mới.

> 💡 **Ví dụ đời thường:** lật trang sách — trang cũ mờ đi, trang mới hiện lên, còn tấm ảnh có ở cả hai trang thì trượt từ góc này sang góc kia.

> 💡 **Ví dụ trong SFLOW:** bấm mã đơn `NGHI_PHEP-202611-0007` ở danh sách → nội dung danh sách mờ đi, trang chi tiết trồi lên, còn **chính dòng mã đơn** trượt lên thành tiêu đề trang chi tiết.

### `prefers-reduced-motion`

Cài đặt hệ điều hành cho người dễ chóng mặt khi nhìn chuyển động. Trang web đọc bằng media query `(prefers-reduced-motion: reduce)`.

---

## 🔧 Trong SFLOW

### 1. Theme — một nguồn token

`lib/theme/tokens.ts`: bảng màu (màu chủ đạo mặc định `#C8102E`, thang xám Slate, màu trạng thái), phông Inter, bo góc 8 / 6 / 12, kích thước khung (thanh bên, khổ điện thoại 768, khổ máy tính tối thiểu 1280, vùng chạm 44 px). Thành phần tô màu chủ đạo bằng token của antd, không đọc thẳng mã màu.

`buildTheme()` ghép: token nền + **màu doanh nghiệp** vào `colorPrimary` + token chuyển động + `motion: !reducedMotion` + vùng chạm 44 px khi là điện thoại. Phong cách lấy theo mẫu Figma (Inter 14 px, màu chủ đạo, bo 8 px); nội dung và hành vi theo tài liệu đặc tả.

> 💡 **Ví dụ bài học tương phản** (đo bằng Lighthouse): chữ gợi ý dùng `#64748B` (tương phản **4,76**) thay màu Figma `#94A3B8` (chỉ **2,56** — khó đọc); chữ nhãn *chờ*, *thành công* dùng `#B45309`, `#047857` (≥ 4,8).

📂 Xem code: [lib/theme/](../../../sflow-frontend/src/lib/theme)

### 2. Ngôn ngữ chuyển động — 11 hiệu ứng

| Hiệu ứng | Dựng bằng | Mã |
|---|---|---|
| Chuyển màn: nội dung mờ dần và trồi lên, khung trang đứng yên | View Transitions; dự phòng CSS | HU-01 |
| Phần tử chung danh sách → chi tiết | View Transitions + `view-transition-name` | HU-02 |
| Màn chờ khởi động có thanh tiến trình theo bước thật | CSS | HU-03 |
| Tiêu đề trượt lên từ mặt nạ, tách theo từ (chừa chỗ cho dấu tiếng Việt) | CSS | HU-04 |
| Số đếm khi vào khung nhìn | Motion | HU-05 |
| Hiện lệch nhịp ô, thẻ, hàng | Web Animations API | HU-06 |
| Tự sắp xếp mượt khi lọc / thêm / bớt | Motion `layout` | HU-07 |
| Vẽ nét SVG (dấu tích, sơ đồ quy trình, dòng thời gian) | CSS `stroke-dashoffset` | HU-08 |
| Hé lộ bằng `clip-path` | CSS | HU-09 |
| Thanh trên đổi nền kính mờ khi cuộn | CSS cuộn; dự phòng JS | HU-10 |
| Vi tương tác: hover thẻ, ô lỗi rung, vòng focus | CSS | HU-12 |

(Mã HU-11 đã loại cùng một màn bị gỡ — **không cấp lại**.)

**Nguyên tắc:** có mục đích · một nhịp thở (chung token) · **không cản việc** (chuyển màn 0,35 s) · tôn trọng cài đặt người dùng · không làm chậm lần tải đầu.

**Đã cân nhắc và không làm:** cuộn mượt kiểu Lenis (xung đột vùng cuộn lồng nhau), parallax, con trỏ tuỳ biến.

**Token thời lượng:** micro 0,2 s · giao diện 0,35 s · trang 0,6 s · hé lộ 0,8 s; đường cong `cubic-bezier(0.16, 1, 0.3, 1)`; lệch nhịp 0,06 s / phần tử (tối đa 0,5 s). Ba nơi đọc chung: CSS (biến `--motion-*`), JS / Motion, antd.

📂 Xem code: [lib/motion/](../../../sflow-frontend/src/lib/motion) · [components/motion/](../../../sflow-frontend/src/components/motion) · [docs/motion-language.md](../../motion-language.md)

### 3. Chuyển màn bằng View Transitions

React Router chỉ hỗ trợ chuyển màn có hiệu ứng ở chế độ *data router*; SFLOW dùng chế độ khai báo nên **tự gọi** `document.startViewTransition`.

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant N as useAppNavigate / TransitionLink
    participant VT as navigateWithTransition
    participant B as Trình duyệt
    participant R as Router + trang
    U->>N: bấm liên kết
    N->>VT: navigateWithTransition(go, to, {sharedElement})
    alt không hỗ trợ · giảm chuyển động · thẻ ẩn · chỉ đổi tham số
        VT->>R: go() — trang mới tự có hiệu ứng vào bằng CSS
    else
        VT->>R: nạp trước mã màn đích (≤ 400 ms)
        VT->>B: document.startViewTransition(...)
        B->>B: chụp màn cũ (phần tử vừa bấm mang tên chung)
        B->>R: go(), chờ trang gắn xong (≤ 400 ms) và phần tử đích (≤ 600 ms)
        B->>B: chụp màn mới · chạy hiệu ứng theo CSS
    end
```

**Bốn trường hợp không dùng View Transitions:** trình duyệt không hỗ trợ · người xem bật giảm chuyển động · thẻ đang ẩn · chỉ đổi tham số trên cùng một màn.

> 💡 **Bài học ghi trong mã:** chờ phần tử đích bằng **hẹn giờ**, không bằng `requestAnimationFrame` — trong lúc chuyển màn trình duyệt tạm dừng vẽ nên khung hình không tới, vòng chờ treo.

ESLint ép mọi chuyển màn đi qua `useAppNavigate()` hoặc `<TransitionLink>` (chương 03).

📂 Xem code: [lib/motion/core/viewTransition.ts](../../../sflow-frontend/src/lib/motion/core/viewTransition.ts)

### 4. Giảm chuyển động — một nguồn

`lib/motion/core/preferences.ts` là **một chỗ** đọc `prefers-reduced-motion`, khả năng hover và màn hẹp; ghi kết quả lên `<html>` dạng `data-motion="full|reduce"`, cập nhật ngay khi người dùng đổi cài đặt.

| Nơi | Cách tôn trọng |
|---|---|
| CSS | Bộ chọn `:root[data-motion='reduce'] …` — chỉ còn mờ dần |
| Motion | `MotionConfig reducedMotion="always"` |
| antd | `token.motion = false` |
| View Transitions | Không dùng |
| Kính mờ | Bỏ `backdrop-filter` khi người dùng giảm trong suốt |

**Kiểm thử:** Playwright có project chạy lại **toàn bộ** ca với giảm chuyển động — nội dung phải hiện đủ, không phần tử nào kẹt ở trạng thái ẩn.

### 5. Thư viện Motion không vào gói tải đầu

- `MotionScope` bọc **từng** thành phần chuyển động, không bọc cả ứng dụng — đo được: bọc cả ứng dụng làm điểm Lighthouse điện thoại của màn đăng nhập tụt 75 → 73.
- `LazyMotion` + `m.div`: bộ tính năng tải lười khi có thành phần chuyển động đầu tiên.
- ESLint: chỉ `components/motion/**` được import Motion, cấm `motion.div` (kéo cả thư viện vào).
- Phần lớn hiệu ứng viết bằng **CSS** — không tốn JavaScript.

### 6. Khả năng tiếp cận (a11y)

| Biện pháp | Ví dụ |
|---|---|
| **Focus vào tiêu đề màn mới** sau chuyển màn; vòng focus chỉ vẽ khi đi bằng bàn phím (`:focus-visible`) | Người dùng trình đọc màn hình nghe *"Danh sách đơn, tiêu đề cấp 1"* ngay khi sang màn |
| **Chữ chỉ trình đọc màn hình nghe** thay cho thông tin chỉ bằng màu / hình | Chấm tròn xanh của thông báo kèm chữ ẩn *"Chưa đọc"* |
| **Biểu đồ có câu tóm tắt**, kèm bảng số; bảng màu kiểm mù màu | chương 10.7 |
| **Kéo thả bằng bàn phím** | Trình dựng mẫu đơn (chương 10.1) |
| **Thu phóng sơ đồ bằng phím** `+ - 0` và mũi tên | Sơ đồ quy trình |
| **Vùng chạm 44 px** trên điện thoại | Nút, ô nhập |
| **Tương phản** chữ ≥ 4,5; nhắc doanh nghiệp khi màu chủ đạo < 4,5 | chương 09 |
| **`aria-label` có ngữ nghĩa** cho nút biểu tượng | Nút xoá đơn vị đọc *"Xoá đơn vị Phòng Nhân sự"*, dấu `[1]` đọc *"nguồn 1: Quy chế nghỉ phép"* |
| Ô nhập tiếng Việt không gửi nhầm khi đang ghép dấu | `isComposing` (chương 10.5) |

Đo bằng **axe-core** (bộ luật trợ năng của Lighthouse): màn đăng nhập, bảng điều khiển, danh sách đơn ở 1440 px **không vi phạm**; còn một chỗ của thư viện (thanh `Tabs` của antd tràn trên điện thoại).

📂 Xem code: [components/a11y/](../../../sflow-frontend/src/components/a11y) · [components/layout/useRouteFocus.ts](../../../sflow-frontend/src/components/layout/useRouteFocus.ts)

### 7. Giao diện điện thoại

**21 màn** dùng được từ 360 px (đăng nhập, gửi đơn, duyệt đơn, trợ lý, bảng điều khiển…). Màn còn lại hẹp hơn 1280 px hiện dải *"nên dùng máy tính"* nhưng vẫn dùng được. Kỹ thuật: `useViewport()` (chương 02), ngăn kéo antd cho menu và bộ lọc, thanh nút dính đáy màn, đơn vị `dvh` (chiều cao thật của khung nhìn trên điện thoại).

> 💡 **Ví dụ:** trên điện thoại, danh sách đơn đổi từ bảng thành **thẻ ba tầng** (mã + trạng thái · tên mẫu · người gửi + ngày), bộ lọc gom vào ngăn kéo trượt từ dưới lên; trang soạn đơn có hàng nút *Huỷ · Lưu nháp · Gửi* neo đáy màn.

📂 Xem code: [lib/theme/responsive.css](../../../sflow-frontend/src/lib/theme/responsive.css) · [components/layout/DesktopOnlyNotice.tsx](../../../sflow-frontend/src/components/layout/DesktopOnlyNotice.tsx)

---

## ⚖️ Vì sao chọn & phương án đã loại

| Chọn | Vì sao | Đã loại |
|---|---|---|
| Motion + CSS + View Transitions | Một thư viện đủ cho 11 hiệu ứng; layout animation có sẵn; giấy phép MIT | **GSAP** — trùng việc, giấy phép riêng; hiệu ứng cần ScrollTrigger không có chỗ dùng |
| Không cuộn mượt | Xung đột con lăn phóng to sơ đồ, bảng cuộn riêng, dropdown antd | **Lenis** |
| Tự gọi `startViewTransition` | Giữ router khai báo | Chuyển sang data router chỉ để có hiệu ứng |
| Một nguồn giảm chuyển động | CSS, Motion, antd luôn thống nhất | Mỗi nơi tự đọc media query |
| Ant Design | `Tree`, `Transfer`, `Table`, `Steps` khớp yêu cầu; `colorPrimary` = cơ chế đổi màu doanh nghiệp | **MUI** — đẹp hơn nhưng phải tự dựng Tree, Transfer, tốn ~1–2 tuần công |

---

## ❓ Hội đồng có thể hỏi

**1. Hiệu ứng chuyển màn làm thế nào khi React Router không hỗ trợ?**
> Dự án dùng router khai báo nên tự gọi `document.startViewTransition`: nạp trước mã màn đích, để trình duyệt chụp màn cũ, đổi tuyến, chờ màn mới gắn xong rồi trình duyệt chạy hiệu ứng theo CSS. Không hỗ trợ hoặc người xem giảm chuyển động thì chỉ có hiệu ứng vào bằng CSS.

**2. Người dễ chóng mặt thì sao?**
> Bật giảm chuyển động ở hệ điều hành: một hàm đọc, ghi `data-motion="reduce"` lên `<html>`; CSS chỉ còn mờ dần, Motion và antd tắt chuyển động, không dùng View Transitions. Toàn bộ e2e chạy lại ở chế độ này.

**3. Thư viện chuyển động có làm chậm trang không?**
> Không vào gói tải đầu: phần lớn hiệu ứng bằng CSS; Motion chỉ nằm trong gói của màn dùng nó và tải lười; ESLint chặn import Motion ở nơi khác.

**4. Giao diện có hỗ trợ người dùng bàn phím, trình đọc màn hình không?**
> Có: sau chuyển màn focus vào tiêu đề; kéo thả, thu phóng sơ đồ làm được bằng phím; thông tin chỉ bằng màu có chữ ẩn đi kèm; biểu đồ có câu tóm tắt. Đã đo bằng axe-core trên các màn chính.

**5. Sao chọn Ant Design chứ không MUI?**
> Bốn thành phần của antd khớp thẳng yêu cầu: `Tree` cho cây tổ chức, `Transfer` cho gán quyền, `Table` có sẵn phân trang / lọc, `Steps` cho dòng thời gian; và token `colorPrimary` chính là cơ chế đổi màu theo doanh nghiệp. MUI phải tự dựng Tree, Transfer.

---

## 📂 Nguồn trong code

- Theme: [lib/theme/](../../../sflow-frontend/src/lib/theme)
- Chuyển động: [lib/motion/](../../../sflow-frontend/src/lib/motion), [components/motion/](../../../sflow-frontend/src/components/motion)
- Trợ năng, khung trang: [components/a11y/](../../../sflow-frontend/src/components/a11y), [components/layout/](../../../sflow-frontend/src/components/layout)
- Điều hướng có hiệu ứng: [hooks/useAppNavigate.ts](../../../sflow-frontend/src/hooks/useAppNavigate.ts)
