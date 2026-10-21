# TÀI LIỆU NGÔN NGỮ CHUYỂN ĐỘNG GIAO DIỆN

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Tài liệu Ngôn ngữ chuyển động giao diện (Motion Language) — MOT-MTA-01 |
| **Phiên bản** | v1.0 |
| **Ngày** | 13/10/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Hiệu ứng chuyển động của giao diện web `sflow-frontend/`, cho cả phạm vi nền tảng (System Admin) và phạm vi tenant. Tài liệu ghi: hiệu ứng nào được chọn và vì sao, mỗi hiệu ứng hoạt động thế nào, **muốn chỉnh thì sửa ở đâu**, quy tắc khi thêm hiệu ứng mới, và kết quả đo.
>
> **Hiện trạng.** Tầng 1 (Nền) đã dựng và kiểm: HU-01, HU-03, HU-10. Tầng 2 (Chữ) đã dựng và kiểm: HU-04, HU-05. Tầng 5 (Micro-interaction) đã dựng và kiểm: HU-12. Tầng 3, 4 để sau (§11). Nội dung màn hình vẫn theo `02` Phần II; tài liệu này chỉ nói về chuyển động.
>
> **Cách đọc.** Cần chỉnh nhanh một hiệu ứng: đọc §6. Cần hiểu một hiệu ứng: đọc mục của nó ở §5. Sắp thêm hiệu ứng mới: đọc §7 và §8 trước.

---

## MỤC LỤC

1. [Mục đích và nguyên tắc](#1-mục-đích-và-nguyên-tắc)
2. [Quyết định đã chốt](#2-quyết-định-đã-chốt)
3. [Mười hai hiệu ứng](#3-mười-hai-hiệu-ứng)
4. [Token chuyển động](#4-token-chuyển-động)
5. [Hiệu ứng đã dựng](#5-hiệu-ứng-đã-dựng)
6. [Muốn chỉnh gì thì sửa ở đâu](#6-muốn-chỉnh-gì-thì-sửa-ở-đâu)
7. [Quy tắc khi thêm hoặc sửa hiệu ứng](#7-quy-tắc-khi-thêm-hoặc-sửa-hiệu-ứng)
8. [Bài học đã đo — đừng làm lại](#8-bài-học-đã-đo--đừng-làm-lại)
9. [Kiểm thử và soát](#9-kiểm-thử-và-soát)
10. [Giới hạn và nợ](#10-giới-hạn-và-nợ)
11. [Tầng 2 → 5 dự kiến](#11-tầng-2--5-dự-kiến)

---

# 1. Mục đích và nguyên tắc

SFLOW là **ứng dụng nghiệp vụ**: người dùng duyệt đơn, cấu hình quy trình, đọc bảng số liệu nhiều giờ mỗi ngày. Chuyển động phải giúp việc đó, không phải để trình diễn:

- **Có mục đích.** Mỗi chuyển động dẫn mắt (đâu là màn mới, cái gì vừa đổi), phản hồi thao tác, hoặc giải thích một cơ chế (HU-11 trình diễn cô lập dữ liệu). Không nhấp nháy, không xoay vòng, không nảy.
- **Một nhịp thở.** Mọi hiệu ứng, kể cả modal và dropdown của antd, dùng chung một bộ token (§4).
- **Không cản việc.** Chuyển màn thường ngắn (0,35 s) vì trong lúc chuyển, trang không nhận thao tác. Không có chuyển động nào tự chạy quá 5 giây.
- **Tôn trọng cài đặt người dùng.** Bật *giảm chuyển động* ở hệ điều hành thì chỉ còn mờ dần hoặc hiện ngay. Bật *giảm hiệu ứng trong suốt* thì bỏ kính mờ.
- **Không làm chậm lần tải đầu.** Thư viện chuyển động không nằm trong gói tải đầu (§8).

---

# 2. Quyết định đã chốt

| Quyết định | Nội dung | Lý do |
|---|---|---|
| Chỉ làm hiệu ứng có chỗ dùng thật | 12 hiệu ứng HU-01 → HU-12 (§3) | Bộ hiệu ứng ban đầu viết cho website giới thiệu doanh nghiệp; SFLOW không có trang nào như vậy |
| Thư viện | **Motion** (`motion@13.4.4`, giấy phép MIT) + CSS + View Transitions API. Không GSAP, không Lenis | Một thư viện đủ cho 12 hiệu ứng; có sẵn layout animation và tự xử lý giảm chuyển động |
| Phiên bản ghim | `package.json` mục `overrides`: `framer-motion` 13.4.4, `motion-dom` 13.4.4, `motion-utils` 13.3.0 | Chỉ dùng bản đã phát hành quá 2 tuần |
| Thứ tự | Dựng trước các lô màn hình, chia 5 tầng: Nền · Chữ · Hình · Bố cục · Micro-interaction | Mỗi lô màn hình sau đó chỉ việc gắn hiệu ứng có sẵn |
| Thiết bị | **Chỉ máy tính.** Không làm, không kiểm bố cục điện thoại | Quyết định của nhóm 13/10/2026; `NFR-30` để sau (§10) |

**Không làm, kèm lý do:**

| Hiệu ứng | Lý do |
|---|---|
| Cuộn mượt (Lenis) | Xung đột với con lăn phóng to sơ đồ SCR-31, SCR-49, bảng có thanh cuộn riêng, danh sách thả xuống của antd. Mỗi vùng cuộn lồng nhau phải gắn `data-lenis-prevent`, quên một chỗ là lăn chuột cuộn nhầm cả trang |
| Ẩn thanh trên khi cuộn xuống | Trái `02` SCR-08 mục c: chuông và menu tài khoản luôn nhìn thấy |
| Parallax, hero thu nhỏ khi cuộn, gallery ngang ghim, marquee logo, card chồng nhau, đổi màu nền theo section, kể chuyện ghim theo cuộn, chữ mờ → đậm theo cuộn, thanh tiến trình đọc bài, biến dạng ảnh WebGL | Không có màn nào để gắn: 68 màn đều là danh sách, biểu mẫu, bảng điều khiển, sơ đồ, hội thoại |
| Nút hút theo chuột, thẻ nghiêng 3D, con trỏ tuỳ biến | Ở màn thao tác nhiều (duyệt đơn, cấu hình), nút và thẻ trôi theo chuột làm bấm trượt; con trỏ riêng che con trỏ nhập chữ |
| Nhãn nổi trong ô nhập | Figma mẫu dùng nhãn cố định phía trên ô; antd đặt dấu `*` bắt buộc ở nhãn |

---

# 3. Mười hai hiệu ứng

| Mã | Hiệu ứng | Tầng | Dùng ở | Kỹ thuật | Trạng thái |
|---|---|---|---|---|---|
| **HU-01** | Chuyển màn: vùng nội dung mờ dần và trồi lên, thanh bên và thanh trên đứng yên | 1 | Mọi màn | View Transitions API; dự phòng bằng CSS | ✅ Đã dựng |
| HU-02 | Phần tử chung danh sách → chi tiết | 4 | SCR-13→15 · 40→41 · 51→52 · 53→54 · 61→67 | `view-transition-name` gán lúc bấm | Chưa |
| **HU-03** | Màn chờ khởi động có thanh tiến trình theo bước thật | 1 | Lần tải đầu, F5 | CSS thuần | ✅ Đã dựng |
| **HU-04** | Tiêu đề trượt lên từ mặt nạ, tách theo từ | 2 | Khẩu hiệu khung màn trước đăng nhập (SCR-01 → 05) · tiêu đề SCR-09 · tiêu đề SCR-10, lời chào SCR-29 | CSS thuần, tự tách từ, mặt nạ chừa đệm cho dấu tiếng Việt | ✅ Đã dựng |
| **HU-05** | Số đếm tăng khi vào khung nhìn | 2 | Thẻ số SCR-10, 26, 27, 29, 59, 60 · ô số SCR-69 | Motion `animate()` + `inView` (bản cho DOM) | ✅ Đã dựng |
| HU-06 | Hiện lệch nhịp cho ô, thẻ, hàng | 4 | Bảng điều khiển · lưới thẻ SCR-11, 51, 61 | Motion `stagger()` | Chưa |
| HU-07 | Tự sắp xếp mượt khi lọc, thêm, bớt | 4 | SCR-07, chuông · SCR-46 · SCR-51 · SCR-61 · SCR-64 | Motion `layout` + `AnimatePresence` | Chưa |
| HU-08 | Vẽ nét SVG | 3 | Minh hoạ màn đăng nhập · dấu tích thành công · trạng thái rỗng · SCR-31, 49, 54 | `pathLength` / `stroke-dashoffset` | Chưa |
| HU-09 | Hé lộ bằng clip-path, phóng 1.2 → 1, trôi nhẹ một lượt dưới 5 s | 3 | Khối minh hoạ SCR-01/02 · xem trước logo SCR-37 | CSS `clip-path` + transform | Chưa |
| **HU-10** | Thanh trên đổi sang nền kính mờ có bóng khi nội dung cuộn dưới nó | 1 | Thanh trên SCR-08 (hai cây) | CSS scroll-driven; dự phòng bằng JS | ✅ Đã dựng |
| HU-11 | Hoạt cảnh trình diễn cô lập dữ liệu theo bước | 4 | SCR-28 | Timeline nhiều đoạn, bấm *Bước tiếp* | Chưa |
| **HU-12** | Micro-interaction: thẻ hover, nút có mũi tên, gạch chân, lỗi và thành công, vòng focus | 5 | Thẻ số bấm được · ô mức dùng SCR-69 · thẻ mẫu đơn SCR-51 · nút *Đăng nhập* · liên kết màn trước đăng nhập · chuông, menu tài khoản · mọi ô nhập lỗi · mọi hộp báo thành công | CSS transitions dùng token; ô lỗi rung bằng một bộ theo dõi DOM | ✅ Đã dựng |

---

# 4. Token chuyển động

**Nguồn duy nhất:** `sflow-frontend/src/lib/motion/tokens.ts`. Không viết con số thời lượng hay đường cong ở nơi khác.

| Token | Giá trị | Dùng cho |
|---|---|---|
| `motionDuration.micro` | 0,2 s | Hover, nhấn, focus · màn cũ mờ đi khi chuyển màn · mờ dần khi giảm chuyển động |
| `motionDuration.ui` | 0,35 s | Popup, ngăn kéo · **màn mới trồi lên khi chuyển màn** · thanh trên đổi nền (dự phòng) · màn chờ mờ đi |
| `motionDuration.reveal` | 0,8 s | Chữ thương hiệu ở màn chờ · mỗi từ của tiêu đề tách từ (HU-04) · số đếm (HU-05) · tầng 3: hé lộ, vẽ nét |
| `motionDuration.page` | 0,6 s | Dành cho HU-02 (danh sách → chi tiết), chưa dùng |
| `motionEase.out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Chuyển động đi vào, tương đương expo.out |
| `motionEase.inOut` | `cubic-bezier(0.45, 0, 0.55, 1)` | Chuyển cảnh, tương đương power2.inOut |
| `motionStagger` | 0,06 s mỗi phần tử, tổng tối đa 0,5 s | Từng từ của HU-04 · tầng 4 |
| `motionDistance` | trồi lên 8 px · micro 4 px · nhấc thẻ 2 px | Khoảng dịch; micro dùng cho mũi tên của nút và biên độ rung của ô lỗi |
| `bootSplashTiming` | hiện sau 300 ms · giữ tối thiểu 400 ms | Màn chờ (HU-03) |

**Ánh xạ sang antd** (`antdMotionTokens`, ghép trong `lib/theme/tenantTheme.ts`): `motionDurationFast` 0,15 s · `motionDurationMid` 0,25 s · `motionDurationSlow` 0,35 s · `motionEaseOut`, `motionEaseOutCirc` = đường cong `out` · `motionEaseInOut` = đường cong `inOut`. Người xem bật giảm chuyển động thì `token.motion = false`, antd tắt hẳn chuyển động.

**Ba cách hiệu ứng đọc token:**

| Nơi đọc | Cách đọc |
|---|---|
| CSS (`lib/motion/motion.css`) | Biến `--motion-micro`, `--motion-ui`, `--motion-reveal`, `--motion-page`, `--motion-ease-out`, `--motion-ease-in-out`, `--motion-distance-enter`, `--motion-distance-micro`, `--motion-distance-lift`, `--motion-stagger-step`, `--motion-stagger-max`. Do `lib/motion/core/cssVariables.ts` ghi lên `<html>` lúc khởi động |
| Mã JS và Motion | `motionSeconds()`, `motionMs()`, `motionTransition()` ở `lib/motion/core/timing.ts` — đã nhân hệ số chậm của trang demo |
| antd | `antdMotionTokens` |

Màu nền của thanh trên cũng đi qua biến CSS (`--sflow-surface`, `--sflow-surface-glass`, `--sflow-shadow-raised`), do `lib/theme/cssVariables.ts` ghi từ `lib/theme/tokens.ts`. Màu chủ đạo của doanh nghiệp đang hiện đi qua `--sflow-accent` và nền nhạt của nó `--sflow-accent-soft` (`applyAccentCssVariables()`, gọi ở `App.tsx` mỗi khi bộ giao diện antd đổi) — lớp màu của thẻ khi rê chuột và vòng focus đổi theo doanh nghiệp.

**Cờ trên `<html>`:**
- `data-motion="full|reduce"` — do `lib/motion/core/preferences.ts` ghi, nguồn duy nhất cho trạng thái giảm chuyển động; cập nhật ngay khi người dùng đổi cài đặt hệ điều hành.
- `data-vt-active` — có mặt trong lúc một View Transition đang chạy.

---

# 5. Hiệu ứng đã dựng

## HU-01 · Chuyển màn

**Người dùng thấy:** bấm menu hoặc liên kết → vùng nội dung cũ mờ đi, màn mới trồi lên 8 px và rõ dần trong 0,35 s. Thanh bên và thanh trên đứng yên; mục menu đang chọn đổi bằng một lần mờ chéo rất nhanh.

**Cách chạy:**
1. Mọi lần chuyển màn đi qua `useAppNavigate()` (`src/hooks/useAppNavigate.ts`) hoặc `<TransitionLink>` (`src/components/motion/TransitionLink.tsx`). Cả hai gọi `navigateWithTransition()` ở `src/lib/motion/core/viewTransition.ts`.
2. Nạp trước mã của màn đích, tối đa 400 ms (`PRELOAD_WAIT_MS`), để ảnh chụp màn mới là màn thật chứ không phải khung xương. Hàm nạp trước do `src/routes/index.tsx` đăng ký: đường dẫn → mã màn (`screenOfPathname` ở `config/screens.ts`) → `PAGES[mã].preload()`.
3. Gắn `data-vt-active`, gọi `document.startViewTransition`. Trong lần cập nhật: điều hướng, chờ màn mới gắn xong, tối đa 400 ms (`PAGE_WAIT_MS`, tín hiệu từ `PageMountSignal`).
4. Trình duyệt chạy hoạt cảnh theo `motion.css`:

| Phần | Tên View Transition | Hoạt cảnh |
|---|---|---|
| Cả trang (thanh bên…) | `root` | Cũ mờ đi trong `micro`, mới hiện dần trong `ui` |
| Vùng nội dung (`Layout.Content`) | `sflow-content` | Cũ mờ đi trong `micro`; mới trồi lên trong `ui`. Nhóm không nội suy vị trí — nếu không, cuộn dở 2000 px rồi chuyển màn thì nội dung trượt cả 2000 px |
| Thanh trên | `sflow-topbar` | Không hoạt cảnh; luôn vẽ trên vùng nội dung |

**Khi không chạy View Transitions** (trình duyệt không hỗ trợ · bật giảm chuyển động · tab đang ẩn · chỉ đổi tham số trên cùng một màn · nút Quay lại/Tiếp · chuyển hướng bằng `<Navigate>`): màn mới vẫn có hiệu ứng vào dự phòng bằng CSS. Lớp `sflow-page-enter` do `src/components/motion/PageEnter.tsx` gắn:
- trồi lên trong `ui`, hoặc chỉ mờ dần trong `micro` khi giảm chuyển động;
- **không gắn** cho màn đầu tiên của lần tải trang, và không gắn khi màn được gắn trong lúc View Transition đang chạy;
- gỡ lớp khi hoạt cảnh xong.

**Sau mỗi lần chuyển màn trong khung SCR-08** (`src/components/layout/useRouteFocus.ts`):
- cuộn về đầu trang, trừ khi đi bằng nút Quay lại/Tiếp;
- đưa focus vào tiêu đề màn mới (`[data-page-title]` do `PageHeader` gắn). Vòng focus chỉ hiện khi người dùng đi bằng bàn phím.

**Đo trên Edge (13/10/2026):** từ lúc bấm tới lúc hoạt cảnh bắt đầu khoảng 0,1 s (chụp màn cũ và vẽ màn mới); hoạt cảnh kéo dài 0,35 s; sau đó không còn hoạt cảnh nào.

**Trình duyệt hỗ trợ View Transitions:** Chrome/Edge 111+, Safari 18+, Firefox 144+. Đã chạy thật trên Edge và Firefox 148.

## HU-03 · Màn chờ khởi động

**Người dùng thấy:** khi tải trang lâu hơn 300 ms, một lớp phủ hiện ra với chữ thương hiệu (màu chủ đạo của tenant đang áp), thanh tiến trình mảnh và dòng *"Đang tải…"*. Tải xong thì lớp phủ mờ đi, lộ màn đầu tiên đã vẽ sẵn bên dưới. Tải nhanh hơn 300 ms thì không hiện gì.

**Cách chạy:**
- **Thành phần:** `src/components/motion/BootSplash.tsx`, gắn ở `App.tsx`. **CSS thuần**, không dùng thư viện Motion — màn chờ nằm trong gói tải đầu.
- **Tiến trình theo bước thật** (`src/lib/motion/core/bootProgress.ts`):

| Nấc | Thanh tiến trình | Khi nào |
|---|---|---|
| Bắt đầu | 15% | Mở trang |
| Một mốc xong | 60% | Phiên đã kiểm xong (`bootstrapSession`, có hoặc không có mã đăng nhập) **hoặc** màn đầu đã gắn |
| Sẵn sàng | 100% | Cả hai mốc |

- **Vòng đời:** ẩn → hiện (sau 300 ms nếu chưa sẵn sàng) → rời đi (khi sẵn sàng và đã hiện đủ 400 ms) → ẩn (sau thời lượng `ui`).
- **Chuyển động:** lớp phủ hiện **ngay**, không mờ dần vào (§8). Chữ thương hiệu trồi lên trong `reveal`, hoặc chỉ mờ dần khi giảm chuyển động. Thanh tiến trình đổi bằng `transform: scaleX`. Rời đi thì mờ dần trong `ui`.
- **Khi đang kiểm phiên:** `FullPageLoading` không còn vẽ vòng quay — nếu tải nhanh, người dùng chỉ thấy một khoảng trống rất ngắn thay vì vòng quay nháy lên rồi tắt.
- **Truy cập:** `role="status"` + `aria-live="polite"`; thanh tiến trình có `role="progressbar"`, `aria-valuenow`, nhãn `common:boot.loading`.

## HU-10 · Thanh trên phản hồi cuộn

**Người dùng thấy:** ở đầu trang, thanh trên nền trắng đặc. Cuộn xuống quá 48 px thì thanh trên chuyển dần sang nền kính mờ (nội dung phía sau nhoè mềm) và có bóng nhẹ. Thanh trên **không ẩn đi**.

**Cách chạy** (`motion.css` phần HU-10, `ShellLayout.tsx`):
- **Làm mờ:** `backdrop-filter: blur(12px) saturate(1.4)` đặt **trên chính thanh trên**, tĩnh, không animate.
- **Hai lớp nền**, chỉ đổi `opacity`:
  - `::before` nền đặc (`--sflow-surface`), 1 → 0;
  - `::after` nền kính 82% độ đặc (`--sflow-surface-glass`) kèm bóng (`--sflow-shadow-raised`), 0 → 1.
- **Trình duyệt có CSS scroll-driven:** gắn thẳng vào vị trí cuộn, `animation-timeline: scroll(root block)`, quãng `0 → 48px`.
- **Trình duyệt chưa có** (Firefox bản chính thức, 13/10/2026): `useScrolledFlag()` (`lib/motion/core/scrollFlag.ts`) gắn `data-scrolled="true"` khi đã cuộn quá 4 px; CSS chuyển bằng transition trong `ui`.
- **Bật giảm hiệu ứng trong suốt:** bỏ làm mờ, lớp kính thành nền đặc, giữ bóng.
- **Không phụ thuộc giảm chuyển động:** chỉ đổi độ đậm của nền, không có gì dịch chuyển.
- **Phần tử khác muốn dùng:** thêm lớp `sflow-topbar` (phần tử phải tự có `position` + `z-index`) và gọi `useScrolledFlag(ref)`.

## HU-04 · Tiêu đề tách từ

**Người dùng thấy:** khi mở màn, từng từ của tiêu đề trượt lên từ một khe ẩn bên dưới, lần lượt từ trái sang phải (mỗi từ trễ hơn từ trước 0,06 s, cả câu xong trong khoảng 1 giây). Chỗ có: khẩu hiệu *"Tối ưu hoá quy trình làm việc"* ở dải trái các màn trước đăng nhập (chỉ chạy lần đầu mỗi lần tải trang — đi từ đăng nhập sang quên mật khẩu không chạy lại), tiêu đề trang trạng thái (không có quyền, không tìm thấy…), tiêu đề bảng điều khiển nền tảng, lời chào *"Chào buổi sáng, …"* ở bảng điều khiển doanh nghiệp.

**Cách chạy:**
- **Thành phần:** `src/components/motion/SplitText.tsx` — `<SplitText text="…" playOnceKey="…" />` (`playOnceKey` tuỳ chọn), đặt **bên trong** thẻ tiêu đề có sẵn, nên tiêu đề giữ cấp, giữ `data-page-title` và vẫn nhận focus sau khi chuyển màn. Đầu trang dùng `<PageHeader splitTitle>` (chỉ áp khi tiêu đề là chuỗi). **CSS thuần**, không dùng thư viện Motion — màn đăng nhập dùng nó mà phải nhẹ.
- **Tách từ:** tách theo khoảng trắng; mỗi từ là `<span class="sflow-split-mask"><span class="sflow-split-word">từ</span></span>`, khoảng trắng giữ nguyên là chữ thường. Nhờ vậy chữ của tiêu đề y nguyên câu cũ: trình đọc màn hình đọc liền câu, ô tìm theo chữ và kiểm thử vẫn khớp. Không dùng cách "chữ ẩn cho trình đọc + từ tách `aria-hidden`" vì chữ sẽ lặp hai lần.
- **Mặt nạ** (`.sflow-split-mask`, `motion.css`): `overflow: hidden`, **đệm 0,22 em phía trên và 0,12 em phía dưới cho dấu tiếng Việt** (dấu mũ chồng dấu sắc trên chữ hoa như *Ấ*, *Ứ*; dấu nặng dưới chân chữ), trừ lại bằng lề âm để dòng không cao thêm. Đệm luôn có, kể cả khi không chạy, nên bố cục không đổi.
- **Hoạt cảnh** (`.sflow-split-play`): `sflow-split-rise` — từ `translateY(110%)` về vị trí cuối trong `reveal`, đường cong `out`, `backwards`. Trễ của từ thứ *n* (đếm từ 0): `min(n × --motion-stagger-step, --motion-stagger-max)`.
- **Quyết một lần lúc gắn** có chạy hay không; từ cuối nhận `animationend` thì gỡ lớp `.sflow-split-play`, vẽ lại sau đó (đổi ngôn ngữ, đổi tên) không chạy lại (bài học §8 số 4).
- **Giảm chuyển động:** cả câu chỉ mờ dần trong `micro`, không trượt, không trễ.
- **Màn đầu của lần tải:** chỉ khẩu hiệu trượt lên từ sau mặt nạ; biểu mẫu đăng nhập vẫn vẽ ngay nên trình duyệt ghi nhận lần vẽ có nội dung như cũ (§8 số 2, §9).

## HU-05 · Số đếm

**Người dùng thấy:** con số trên thẻ số chạy từ 0 lên giá trị thật trong 0,8 s, chậm dần về cuối, khi thẻ lần đầu hiện trong khung nhìn. Thẻ ở dưới màn thì cuộn tới mới đếm. Đổi kỳ báo cáo (số mới) thì số hiện ngay, không đếm lại. Chỗ có: thẻ số bảng điều khiển nền tảng, bảng điều khiển doanh nghiệp, báo cáo doanh thu, tăng trưởng, đơn, thời gian xử lý; ô số trang mức dùng trợ lý.

**Cách chạy:**
- **Thành phần:** `src/components/motion/CountUp.tsx` — `value={<CountUp value={n} format={(current) => formatNumber(current, language)} />}`. `format` dùng chung hàm định dạng của trang (số, tiền `formatVnd`, phần trăm), được gọi cả với giá trị trung gian. Giá trị thật là số nguyên thì giá trị trung gian được làm tròn.
- **Không gắn cho** chuỗi ghép (`18/20` người dùng / hạn mức), thời lượng (`2 ngày 3 giờ`), ô `—` và thanh mức dùng (`UsageBar`). Bảng giám sát mức dùng (SCR-21) không có ô số lớn nên không gắn.
- **Luôn vẽ sẵn số thật:** hiệu ứng lỗi hay không chạy thì vẫn đúng số. Trong `useLayoutEffect` (trước lần vẽ đầu): thẻ đang trong khung nhìn thì bắt đầu ngay — nếu chờ bộ quan sát (chạy sau lần vẽ), người xem thấy số thật nháy lên rồi về 0; thẻ ở dưới màn thì `inView` chờ cuộn tới.
- **Không xô bố cục:** trước khi đếm, giữ `min-width` bằng bề rộng của số thật (số nhỏ ngắn hơn, ví dụ *"8"* so với *"1.234"*); chữ số dùng `tabular-nums`. Đếm xong thì bỏ `min-width`.
- **Motion bản cho DOM:** `animate(0, value, { duration: motionSeconds('reveal'), ease: motionEase.out, onUpdate, onComplete })`. Bản này không đọc `MotionConfig` nên `CountUp` không bọc `MotionScope`; giảm chuyển động đọc từ `useReducedMotion()`.
- **Trong lúc đếm** phần tử mang `data-counting` — kiểm thử chờ thuộc tính này biến mất rồi mới đọc số.
- **Dọn sạch:** hàm dọn dừng hoạt cảnh, thôi theo dõi khung nhìn và hiện lại số thật; React StrictMode gắn lại thì đếm lại từ đầu, không nhân đôi.
- **Giảm chuyển động:** hiện ngay số thật, không đếm.

## HU-12 · Vi tương tác

**Người dùng thấy:**

| Vi tương tác | Người dùng thấy | Chỗ có |
|---|---|---|
| Thẻ nhấc lên | Rê chuột vào thẻ bấm được: thẻ nhấc lên 2 px, lớp màu chủ đạo nhạt trượt vào từ trái sang phải, bóng nhẹ hiện dần. Đi bằng phím Tab tới thẻ (hoặc tới nút trong thẻ) cũng vậy | Thẻ số bấm được ở bảng điều khiển, báo cáo, danh sách hoá đơn (`StatCard` có `to` hoặc `onClick`) · ô mức dùng có đích ở trang mức dùng trợ lý · thẻ mẫu đơn ở trang chọn mẫu đơn |
| Mũi tên của nút chính | Nút *Đăng nhập* có mũi tên bên phải; rê chuột hoặc Tab tới nút thì mũi tên dịch sang phải 4 px | Hai màn đăng nhập |
| Gạch chân chạy | Rê chuột vào liên kết chữ: gạch chân chạy từ trái sang phải | *Quên mật khẩu?*, *Quay lại đăng nhập* ở các màn trước đăng nhập |
| Vòng focus | Đi bằng bàn phím tới thẻ hoặc liên kết trên: viền 2 px màu chủ đạo, cách 2 px | Như hai dòng trên |
| Nút lún khi nhấn | Nhấn giữ chuông hoặc menu tài khoản: biểu tượng (tên, ảnh đại diện) trong nút thu lại 92 %, khung nút đứng yên | Thanh trên, cả hai khu |
| Ô lỗi rung | Bấm *Gửi* (hoặc *OK* của hộp) khi còn ô sai: mỗi ô sai rung ngang một nhịp. Đang gõ vào ô thì không rung, dù câu báo lỗi đổi. Bấm gửi lại khi vẫn sai thì rung lại | Mọi biểu mẫu antd — ô chữ, ô mật khẩu, ô có biểu tượng hoặc phần gắn kèm, ô số, ô chọn, ô ngày, ô ghi chú |
| Thành công | Hộp báo thành công hiện ra: biểu tượng dấu tích bật nhẹ từ 60 % lên đủ cỡ | Mọi hộp báo thành công của antd (ví dụ *đã gửi thư đặt lại mật khẩu*) |

**Cách chạy:**
- **CSS** ở `lib/motion/motion.css` mục *Vi tương tác*. Lớp gắn tay: `sflow-lift` (thẻ), `sflow-btn-arrow` (đặt trên biểu tượng mũi tên của nút, kèm `iconPosition="end"` và `aria-hidden` để tên nút giữ nguyên *"Đăng nhập"*), `sflow-link-underline` (bật bằng `<TransitionLink underline>`), `sflow-press` (nút biểu tượng). Hộp báo thành công tự chạy theo lớp `ant-alert-success` của antd.
- **Thẻ nhấc lên:** lớp màu (`::before`, nền `--sflow-accent-soft`, `transform: scaleX(0 → 1)` từ mép trái) và bóng (`::after`, `opacity`) nằm dưới chữ nhờ `isolation: isolate` + `z-index: -1`. Hai lớp phải gắn trên **chính phần tử có nền** của thẻ, không thì nền che mất — vì vậy ô mức dùng có đích chuyển viền, nền lên liên kết bọc ngoài.
- **Rê chuột chỉ có tác dụng ở máy có chuột thật:** mọi luật `:hover` nằm trong `@media (hover: hover) and (pointer: fine)` — màn cảm ứng không bị kẹt trạng thái rê.
- **Ô lỗi rung — bằng JavaScript, không bằng CSS** (`lib/motion/core/fieldErrorShake.ts`, bật một lần ở `main.tsx`): antd đổi ô qua lại *đang kiểm* ↔ *lỗi* sau mỗi phím, nên luật CSS theo lớp lỗi sẽ rung theo từng phím. Một `MutationObserver` nhìn lớp trạng thái lỗi của antd trên cả trang; lớp lỗi vừa xuất hiện trên ô **không chứa chỗ đang gõ** (`document.activeElement`) thì ô rung bằng `Element.animate()` — 5 nhịp trái, phải, trái nửa, phải nửa, về giữa; biên độ `motionDistance.micro`, thời lượng `ui`. Chỉ rung lớp ngoài cùng: ô bên trong lớp bọc (ô có biểu tượng, ô số có phần gắn kèm) cũng mang trạng thái lỗi, bị bỏ qua để không rung chồng.
- **Giảm chuyển động:** thẻ không nhấc, lớp màu không trượt mà chỉ hiện dần; mũi tên đứng yên; gạch chân hiện dần tại chỗ; nút không lún; ô lỗi không rung (viền đỏ đã đủ báo); biểu tượng thành công chỉ hiện dần. Vòng focus giữ nguyên.
- **Màu theo doanh nghiệp:** lớp màu và vòng focus đọc `--sflow-accent`, `--sflow-accent-soft` — đăng nhập vào doanh nghiệp màu xanh thì lớp màu xanh nhạt.
- **Không làm:** *mô tả của thẻ mẫu đơn hiện khi rê chuột* (có trong kế hoạch tầng 5) — mô tả luôn hiện: ẩn tới khi rê thì người dùng bàn phím, màn cảm ứng không đọc được. Vòng focus không chuyển dần `outline-offset` (không phải `transform`/`opacity`).

---

# 6. Muốn chỉnh gì thì sửa ở đâu

Đường dẫn tính từ `sflow-frontend/src/`.

| Muốn | Sửa ở đâu |
|---|---|
| Nhanh hay chậm cả hệ thống | `lib/motion/tokens.ts` → `motionDuration` |
| Chuyển màn thường dài 0,6 s thay vì 0,35 s | `lib/motion/motion.css` → `::view-transition-new(sflow-content)` và `::view-transition-new(root)`: đổi `--motion-ui` thành `--motion-page`. Nhớ: trong lúc chuyển, trang không nhận thao tác |
| Màn mới chỉ mờ dần, không trồi lên | `motion.css` → đổi `sflow-rise-in` thành `sflow-fade-in` ở `::view-transition-new(sflow-content)` và `.sflow-page-enter` |
| Khoảng trồi lên | `tokens.ts` → `motionDistance.enter` |
| Đường cong | `tokens.ts` → `motionEase` |
| Tắt View Transitions, chỉ giữ hiệu ứng vào bằng CSS | `lib/motion/core/viewTransition.ts` → `canUseViewTransition()` trả `false` |
| Tắt hẳn hiệu ứng vào khi chuyển màn | `components/motion/PageEnter.tsx` → khởi tạo `entering` bằng `false`, và tắt View Transitions như dòng trên |
| Chờ nạp màn đích lâu hơn hay ngắn hơn trước khi chuyển | `viewTransition.ts` → `PRELOAD_WAIT_MS`, `PAGE_WAIT_MS` |
| Không cuộn lên đầu hoặc không chuyển focus sau khi chuyển màn | `components/layout/useRouteFocus.ts` (gọi ở `ShellLayout.tsx`) |
| Màn chờ hiện sớm hơn hoặc muộn hơn, giữ lâu hơn | `tokens.ts` → `bootSplashTiming.showAfterMs`, `minVisibleMs` |
| Kích thước thanh tiến trình của màn chờ | `lib/theme/tokens.ts` → `layoutSize.bootProgressWidth`, `bootProgressHeight` |
| Nấc phần trăm của thanh tiến trình | `lib/motion/core/bootProgress.ts` → `toSnapshot()` |
| Bỏ màn chờ | `App.tsx` → bỏ `<BootSplash />` |
| Độ mờ của kính ở thanh trên | `motion.css` → `.sflow-topbar` `backdrop-filter` |
| Độ trong của kính, độ đậm của bóng | `lib/theme/tokens.ts` → `elevation.surfaceGlass` (82%), `elevation.raised` |
| Phải cuộn bao xa thì thanh trên đổi hết | `motion.css` → `animation-range: 0 48px` (hai chỗ); đường dự phòng: `scrollFlag.ts` → `SCROLLED_AFTER_PX` |
| Nhịp chuyển động của modal, dropdown antd | `tokens.ts` → `antdMotionTokens` |
| Mỗi từ của tiêu đề tách từ trượt nhanh hay chậm | `motion.css` → `.sflow-split-play`: đổi `--motion-reveal` (ví dụ thành `--motion-ui`) |
| Khoảng trễ giữa các từ, tổng trễ tối đa | `tokens.ts` → `motionStagger.step`, `motionStagger.max` (dùng chung cho tầng 4) |
| Dấu tiếng Việt bị cắt khi đổi phông chữ | `motion.css` → `.sflow-split-mask` `padding-block` và `margin-block` (hai cặp số phải bằng nhau, trái dấu) |
| Từ trượt lên từ sâu hơn hay nông hơn | `motion.css` → `@keyframes sflow-split-rise` `translateY(110%)` |
| Bỏ tiêu đề tách từ ở một chỗ | Bỏ `<SplitText>` (để chữ thường) hoặc bỏ `splitTitle` ở `<PageHeader>` của trang đó |
| Khẩu hiệu chạy lại mỗi lần đổi màn trước đăng nhập | `features/auth/components/AuthShell.tsx` → bỏ `playOnceKey` |
| Số đếm nhanh hay chậm | `components/motion/CountUp.tsx` → `motionSeconds('reveal')` đổi nhóm token |
| Bỏ số đếm ở một thẻ | Trang đó: đổi `value={<CountUp value={n} format={…} />}` về `value={format(n)}` |
| Thẻ ở dưới màn phải hiện quá nửa mới đếm | `CountUp.tsx` → thêm `{ amount: 0.5 }` (hoặc `'all'`) làm tham số thứ ba của `inView` |
| Thẻ nhấc cao hơn hay thấp hơn | `tokens.ts` → `motionDistance.lift` |
| Màu lớp nhạt khi rê thẻ | `lib/theme/cssVariables.ts` → `applyAccentCssVariables()` (`colorPrimaryBg` của antd; ví dụ đổi sang `colorPrimaryBgHover` cho đậm hơn) |
| Bỏ lớp màu trượt, chỉ giữ nhấc và bóng | `motion.css` → bỏ luật `.sflow-lift::before` |
| Gắn hiệu ứng thẻ cho một thẻ khác | Thêm `className="sflow-lift"` vào **phần tử có nền** của thẻ |
| Mũi tên dịch xa hơn, gắn mũi tên cho nút khác | `tokens.ts` → `motionDistance.micro` (dùng chung với ô lỗi rung) · nút khác: `icon={<ArrowRightOutlined className="sflow-btn-arrow" aria-hidden />}` `iconPosition="end"` |
| Gạch chân cho liên kết khác | `<TransitionLink to={…} underline>` |
| Độ dày, màu của vòng focus | `motion.css` → `.sflow-lift:focus-visible, .sflow-link-underline:focus-visible` |
| Nút lún sâu hơn | `motion.css` → `.sflow-press:active > *` `scale(0.92)` |
| Ô lỗi rung mạnh hơn, lâu hơn, số nhịp | `lib/motion/core/fieldErrorShake.ts` → `SHAKE_STEPS` (tỷ lệ của từng nhịp), `motionMs('ui')`; biên độ: `motionDistance.micro` |
| Ô lỗi rung cả khi đang gõ | `fieldErrorShake.ts` → bỏ dòng kiểm `document.activeElement` (sẽ rung theo từng phím) |
| Thêm loại ô mới cho hiệu ứng rung | `fieldErrorShake.ts` → `FIELD_ERROR_CLASSES`; nếu ô có lớp bọc ngoài, thêm lớp bọc vào `FIELD_WRAPPER_SELECTOR` |
| Tắt hẳn ô lỗi rung | `main.tsx` → bỏ `startFieldErrorShake()` |
| Biểu tượng thành công bật mạnh hơn | `motion.css` → `@keyframes sflow-pop` `scale(0.6)` |

Sửa xong thì chạy lại §9.

---

# 7. Quy tắc khi thêm hoặc sửa hiệu ứng

**Ép bằng ESLint** (`eslint.config.js`, lint thất bại nếu vi phạm):

| Luật | Nội dung |
|---|---|
| Chuyển màn một đường | Không import `useNavigate`, `Link`, `NavLink` của React Router — dùng `useAppNavigate()` hoặc `<TransitionLink>`. Ngoại lệ: `hooks/useAppNavigate.ts`, `components/motion/TransitionLink.tsx`, `routes/`. `<Navigate>` (chuyển hướng khai báo) vẫn dùng được |
| Motion chỉ ở một chỗ | Chỉ `components/motion/` (và `lib/motion/core/features.ts`) được import `motion/react`, `motion`, `framer-motion`. Màn và feature dùng thành phần dựng sẵn ở đó |
| Luôn qua `m` | Trong `components/motion/`, dùng `m.div`, `m.span`…, không dùng `motion.div` |
| Trang demo cách ly | Không phần nào của sản phẩm được import `src/dev/` |

**Theo quy ước:**
- **Bật hiệu ứng bằng thành phần, không bằng thuộc tính quét DOM.** Kế hoạch ban đầu bật bằng thuộc tính `data-split`, `data-counter` và một hook quét vùng trang; đã bỏ khi dựng tầng 2 vì bộ quét sửa chữ sau lưng React — React mất tham chiếu tới nút chữ, lần cập nhật số sau đó không hiện. Dùng `<SplitText>`, `<CountUp>`.
- **Bọc Motion từng chỗ.** Thành phần dùng phần React của Motion (`m.div`…) phải bọc trong `<MotionScope>` (`components/motion/MotionScope.tsx`). `MotionScope` gồm `LazyMotion` (tính năng tải lười) + `MotionConfig` (giảm chuyển động, nhịp `ui`). Không bọc cả ứng dụng. Bản cho DOM (`animate`, `inView` từ `motion`) không cần bọc — tự đọc `useReducedMotion()` và token.
- **Chỉ animate `transform`, `opacity`, `clip-path`.** Không animate `width`, `height`, `top`, `left`, `margin`; hạn chế `filter`. Ngoại lệ chấp nhận: antd Collapse tự animate chiều cao.
- **Không ẩn sẵn nội dung bằng CSS.** Trạng thái đầu do hoạt cảnh đặt, và hoạt cảnh luôn kết thúc ở trạng thái hiện đủ.
- **Hoạt cảnh CSS dùng `animation-fill-mode: backwards`, không `both`.**
- **Màn đầu tiên của lần tải trang không đi lên từ `opacity: 0`.**
- **Có phương án khi giảm chuyển động.** Dùng `useReducedMotion()` hoặc bộ chọn `:root[data-motion='reduce']` — chỉ mờ dần hoặc hiện ngay.
- **Tính năng CSS mới bọc `@supports`** và có đường dự phòng. `NFR-32` bắt buộc Firefox.
- **Chuyển động tự chạy quá 5 giây** phải có nút tạm dừng.
- **Không làm mất focus bàn phím.**
- **Dọn sạch khi gỡ màn:** hiệu ứng nào gắn bộ nghe hay hẹn giờ phải gỡ khi gỡ màn; React StrictMode chạy effect hai lần, không được nhân đôi hiệu ứng.
- **Thời lượng lấy từ token** (§4) — không viết số.
- **Hiệu ứng rê chuột** đặt trong `@media (hover: hover) and (pointer: fine)` và luôn có bản tương đương cho bàn phím (`:focus-visible`).
- **Luật hiện của chế độ thường phải thắng luật ẩn của chế độ giảm chuyển động.** Luật `:root[data-motion='reduce'] …` có độ ưu tiên cao hơn luật `.lớp:hover`; luật hiện cần gắn kèm `:root[data-motion]` (đã gặp ở gạch chân liên kết, tầng 5).

---

# 8. Bài học đã đo — đừng làm lại

Mỗi dòng là một lỗi đã gặp khi dựng tầng 1 (13/10/2026), đã sửa và có ca kiểm thử chặn tái phát.

| # | Đã làm thử | Chuyện xảy ra | Cách đúng |
|---|---|---|---|
| 1 | Bọc Motion cho cả ứng dụng ở `App.tsx` | Gói tải đầu +16,8 kB gzip; Lighthouse khổ điện thoại của SCR-02 tụt 75 → 73 | Bọc `MotionScope` quanh từng thành phần; màn chờ viết bằng CSS thuần |
| 2 | Màn đầu tiên trồi lên từ `opacity: 0` | Trình duyệt chỉ ghi `first-paint`, không ghi `first-contentful-paint`. Lighthouse báo `NO_FCP`, chỉ số FCP/LCP của người dùng thật hỏng theo | Màn đầu hiện ngay; màn chờ hiện ngay, chỉ mờ khi rời đi |
| 3 | `animation-fill-mode: both` | Sau khi chạy xong, phần tử giữ mãi `transform: matrix(1,0,0,1,0,0)` → thành khối chứa cho mọi phần tử `position: fixed` bên trong màn (nút nổi, thanh nút dính đáy bị đặt sai chỗ) | `backwards` |
| 4 | Tắt hiệu ứng vào bằng bộ chọn CSS theo `data-vt-active` | Gỡ cờ thì bộ chọn khớp lại, trình duyệt chạy hoạt cảnh từ đầu → nội dung trồi lên hai lần | Quyết một lần lúc gắn (`PageEnter`), gỡ lớp khi xong |
| 5 | `backdrop-filter` đặt ở `::after` bên trong phần tử có `z-index` | Lớp kính không thấy nội dung trang phía sau; chữ phía sau không bị mờ | Đặt `backdrop-filter` trên chính thanh trên |
| 6 | Dùng cờ "lần đầu" để bỏ qua lần gắn đầu trong `useRouteFocus` | StrictMode chạy effect hai lần; lần thứ hai tưởng vừa chuyển màn → tải lại trang thì tiêu đề tự nhận focus và hiện viền | So với đường dẫn trước |

---

# 9. Kiểm thử và soát

**Lệnh** (trong `sflow-frontend/`):

| Việc | Lệnh |
|---|---|
| Kiểm kiểu, lint, dựng | `npm run typecheck && npm run lint && npm run build` |
| e2e trên Edge, chế độ thường + giảm chuyển động | `npx playwright test` |
| e2e trên Firefox | `npx playwright install firefox` một lần, rồi `PW_FIREFOX=1 npx playwright test --project=firefox` |
| Mã trang demo, mã mock không lọt bản dựng | `grep -rlE 'sflow\.mock\|Sflow@2026\|/dev/motion\|MotionDemoPage' dist/` phải rỗng |
| Lighthouse khổ máy tính | `npm run build && npx vite preview`, rồi `npx lighthouse@13.5.0 http://localhost:4173/t/bcphong/login --preset=desktop`. Trên Windows chỉ có Edge thì đặt biến `CHROME_PATH` trỏ tới `msedge.exe` |

**Trang demo** `http://localhost:5173/dev/motion`, chỉ có khi `npm run dev`:
- liệt kê 12 hiệu ứng, có ô bấm thử cho hiệu ứng đã dựng;
- bảng token đang áp;
- trình duyệt hiện tại có hỗ trợ View Transitions và CSS scroll-driven không;
- công tắc *Giả lập giảm chuyển động*, nút *Chậm ×5*.

Bản dựng production không có trang này (`/dev/motion` dẫn tới trang không tìm thấy).

**Ca e2e của tầng 1** (`e2e/journeys/motion-foundation.spec.ts`, chạy ở cả hai chế độ):
1. Chuyển màn bằng menu: màn mới hiện đủ, focus ở tiêu đề; tải lại trang thì tiêu đề không tự nhận focus.
2. Mỗi lần chuyển màn chỉ có **một** hiệu ứng vào.
3. Nút Quay lại: màn cũ hiện lại đủ, không còn `transform` bám vào.
4. Liên kết ở màn công khai: đăng nhập → quên mật khẩu → quay lại.
5. Cờ `data-motion` khớp cài đặt hệ điều hành.
6. Màn chờ: khởi động xong thì không còn; phát lại ở trang demo thì hiện rồi tự tắt.
7. Thanh trên: cuộn xuống thì lớp kính hiện, về đầu trang thì trở lại nền đặc.
8. Trang demo đủ 12 hiệu ứng; công tắc giả lập giảm chuyển động hoạt động.

**Ca e2e của tầng 2** (`e2e/journeys/motion-text.spec.ts`, chạy ở cả hai chế độ):
1. Khẩu hiệu màn đăng nhập đủ câu; đúng 7 từ, mỗi từ chạy một hoạt cảnh trượt lên (giảm chuyển động: mờ dần); chạy xong không còn `transform`; sang trang quên mật khẩu không chạy lại.
2. Mặt nạ chừa ít nhất 0,2 em phía trên và 0,1 em phía dưới mỗi từ (câu thử nhiều dấu chồng ở trang demo).
3. Số đếm ở trang demo kết thúc đúng `1.234.567`, `25.500.000`, `87,5%`; trong lúc đếm, ô số không hẹp hơn lúc xong; giảm chuyển động thì không đếm.
4. Bảng điều khiển doanh nghiệp: lời chào đủ câu, tách thành từ; thẻ số có đếm (giảm chuyển động: không); quay lại bảng điều khiển bằng menu thì lời chào nhận focus.

Hàm `waitForMotionSettled` (`e2e/fixtures/session.ts`) chờ mọi hoạt cảnh theo thời gian kết thúc. Nó bỏ qua hoạt cảnh gắn theo vị trí cuộn (HU-10), vì loại đó luôn ở trạng thái đang chạy, và bỏ qua hoạt cảnh lặp vô hạn (vòng quay đang tải). Từ tầng 2 nó chờ thêm tới khi không còn phần tử nào mang `data-counting` — số đếm chạy bằng JavaScript nên không nằm trong `document.getAnimations()`. Hàm đọc số `numberIn` của bộ kiểm báo cáo cũng chờ như vậy trước khi đọc.

**Ca e2e của tầng 5** (`e2e/journeys/motion-micro.spec.ts`, chạy ở cả hai chế độ):
1. Thẻ bấm được ở trang demo: rê chuột thì nhấc 2 px (giảm chuyển động: 0), lớp màu hiện đủ; Tab tới thẻ kế thì có vòng focus 2 px, liền nét, đúng màu chủ đạo.
2. Màn đăng nhập: nút tìm theo tên đúng *"Đăng nhập"*; rê chuột thì mũi tên dịch 4 px (giảm chuyển động: đứng yên); liên kết *Quên mật khẩu?* hiện gạch chân khi rê.
3. Quên mật khẩu: gửi khi trống thì ô thư rung một lần (giảm chuyển động: không); gõ từng phím khi đang lỗi không rung; gửi lại khi vẫn sai thì rung lần hai; gửi đúng thì biểu tượng hộp thành công chạy `sflow-pop` (giảm chuyển động: `sflow-fade-in`).
4. Bảng điều khiển doanh nghiệp: thẻ số mở danh sách đơn nhấc khi rê; biểu tượng chuông thu còn 92 % khi nhấn giữ, khung nút giữ nguyên; màn đăng nhập của doanh nghiệp màu xanh đổi `--sflow-accent` theo.
5. Trang demo: bỏ trống sáu loại ô rồi bấm *Kiểm tra* thì đúng sáu lần rung — không rung chồng lớp bọc và ô bên trong.

Bộ kiểm đếm số lần rung bằng cách bọc `Element.prototype.animate` trong `addInitScript` — hiệu ứng rung chạy bằng JavaScript nên không phát sự kiện `animationstart`.

**Kết quả ngày 13/10/2026:**

| Phép kiểm | Kết quả |
|---|---|
| Kiểm kiểu · lint · dựng | Sạch |
| e2e Edge | 32/32 (16 ca × 2 chế độ) |
| e2e Firefox 148 | 16/16. Lần chạy đầu hỏng 1 ca chập chờn; chạy riêng 6 lần và chạy lại cả bộ đều qua. Nghi do máy chủ dev tối ưu lại thư viện sau khi cài gói — chưa chứng minh chắc |
| Gói tải đầu (gzip) | 378,1 kB; bản nền trước tầng 1 là 377,1 kB |
| Lighthouse khổ máy tính | SCR-02 = 99 · SCR-01 = 99 · CLS = 0 |
| Chạy production không có backend | Đăng nhập báo MSG-59, không lộ vết lỗi kỹ thuật; không lỗi JavaScript |

**Kết quả tầng 2, ngày 20/10/2026:**

| Phép kiểm | Kết quả |
|---|---|
| Kiểm kiểu · lint · dựng | Sạch; mã mock, trang demo không lọt bản dựng |
| e2e tầng 2 Edge | 8/8 (4 ca × 2 chế độ); chạy lặp 3 lần 24/24. Lần chạy đầu tiên sau khi thêm thư viện vào mã hỏng ca mặt nạ một lần — máy chủ dev tối ưu lại thư viện Motion rồi tải lại trang; các lần sau đều qua |
| e2e toàn bộ Edge (hai chế độ) | 388/392 (55 phút). 4 ca hỏng không liên quan chữ, số: hai ca (kiểm chứng cô lập, điều kiện áp dụng bước) chạy lại riêng thì qua — chập chờn do máy tải nặng; ca *nền tảng hết lượt chung trong ngày* của hỏi đáp hỏng ở cả hai chế độ — gốc: ca kiểm bật giả lập sự cố trước khi số liệu lượt hỏi về, nên trang khoá ô nhập trước cả khi hỏi. Đã sửa ca kiểm (chờ dòng lượt hỏi hiện rồi mới bật giả lập): bộ hỏi đáp 30/30, ca đó lặp 8/8 |
| e2e Firefox | 68/68 — tầng 1, tầng 2, đăng nhập, báo cáo, nghiệm thu xuyên module, kho tri thức, hỏi đáp |
| Gói | Khối chính 346,8 kB gzip (trước tầng 2: 347 kB). Motion vào một khối riêng 20,5 kB gzip, chỉ nạp khi mở màn có ô số; màn đăng nhập không nạp |
| Lighthouse khổ máy tính | `/login` 98 · `/t/bcphong/login` 97; trợ năng 100; FCP 0,9 s, LCP 1,0 s; CLS 0 và 0,002 — có ghi nhận lần vẽ có nội dung (không `NO_FCP`) |
| Ảnh 1440 px | Ba màn đăng nhập, ảnh giữa chừng (từ *Tối* đang trượt, dấu không bị cắt), hai bảng điều khiển, trang trạng thái, trang mức dùng, trang demo — xem bằng mắt ổn |
| Chạy http không backend | Hai cửa đăng nhập: khẩu hiệu hiện đủ, đăng nhập báo MSG-59, không lỗi JavaScript |
| Không animate thuộc tính bố cục | Grep `motion.css`, `components/motion`: chỉ `transform`, `opacity` |

**Kết quả tầng 5, ngày 21/10/2026:**

| Phép kiểm | Kết quả |
|---|---|
| Kiểm kiểu · lint · dựng | Sạch; mã mock, trang demo không lọt bản dựng; tệp ngôn ngữ khớp |
| e2e tầng 5 | Edge 10/10 (5 ca × 2 chế độ); Firefox 5/5 |
| e2e toàn bộ Edge (hai chế độ) | 401/402 (1 giờ). Ca hỏng: ca hỏi đáp đòi thấy chỉ báo "đang soạn" trong lúc nó đang hiện — có khi chưa tới một giây, máy nặng thì không kịp thấy. Sửa ca: ghi lại việc chỉ báo từng hiện bằng bộ theo dõi DOM; bộ hỏi đáp 30/30 |
| e2e toàn bộ Firefox | 196/201 (42 phút). 5 ca hỏng đều do Firefox nuốt cú bấm khi bảng thả xuống, hộp còn đang mở — có từ trước: tắt hẳn hiệu ứng lún của nút vẫn hỏng 1/10 lần. Sửa gốc ở bộ kiểm: ba bộ tự viết bước đăng xuất chuyển sang hàm `logout` dùng chung (bấm lại tới khi chuyển trang); hàm chọn doanh nghiệp `pickTenant` chỉ bấm mục trong bảng đang mở và bấm lại tới khi bảng đóng. Chạy lại: ba bộ thông báo, gói, hoá đơn 33/33; bộ vận hành 10/10, ca phục hồi lặp 6/6; hai ca còn lại chạy lại riêng đều qua |
| Ảnh 1440 px | Nút *Đăng nhập* khi rê (mũi tên dịch), liên kết khi rê (gạch chân), quên mật khẩu lỗi và thành công, thẻ bảng điều khiển khi rê và khi Tab tới (vòng focus), thẻ mẫu đơn khi rê, ô mức dùng của doanh nghiệp màu xanh (lớp xanh nhạt), khu thử trang demo — xem bằng mắt ổn |
| Chạy lại sau các bản sửa | Edge hai chế độ: bốn bộ dùng hàm đăng xuất, hàm chọn doanh nghiệp + bộ vi tương tác 96/96 |
| Lighthouse khổ máy tính | `/login` 98 · `/t/bcphong/login` 97; trợ năng 100; FCP 0,9 s, LCP 1,0 s; CLS 0 và 0,002 — như trước tầng 5 |
| Chạy http không backend | Hai cửa đăng nhập báo MSG-59, không lỗi JavaScript |
| Không animate thuộc tính bố cục | Grep `motion.css`, `fieldErrorShake.ts`: chỉ `transform`, `opacity` |

---

# 10. Giới hạn và nợ

- **Chưa kiểm:** Safari (máy phát triển là Windows); chưa đo khung hình mỗi giây (60 fps).
- **Giao diện điện thoại để sau.** `NFR-30` (4 màn dùng được trên điện thoại) và dấu 📱 ở `02` chưa làm. Lighthouse khổ điện thoại của SCR-02: bản nền 75 điểm, sau tầng 1 dao động 74–76 — điểm thấp do gói antd 284 kB gzip, không do chuyển động. Nghi cấu hình `manualChunks` gom cả antd và mọi biểu tượng vào một gói. Ngày 14/10/2026 (lô L01) đã bỏ gom antd: gói tải đầu còn 369 kB gzip, so với 385 kB trước đó, đo bằng cùng một cách. Chưa đo lại điểm khổ điện thoại.
- **Lô màn hình đã dựng nhưng chưa gắn hiệu ứng:** L01 — danh sách thông báo SCR-07 và bảng thả xuống của chuông chưa có HU-07 (tự sắp xếp mượt khi đánh dấu đã đọc, khi có thông báo mới). Lý do: nhóm chọn làm các lô màn hình trước, tầng 2 → 5 làm xen sau. HU-07 được gắn khi dựng tầng 4. L02 — SCR-13 → SCR-15 chưa có HU-02 (phần tử chung danh sách → chi tiết), bảng gói SCR-11 chưa có HU-06 (lệch nhịp). Tiến trình khởi tạo SCR-14 bước 3 chỉ dùng biểu tượng xoay sẵn có của antd, không thêm hoạt cảnh riêng. Cả ba gắn khi dựng tầng 4. L04 — bảng giám sát SCR-21 không có ô số lớn (chỉ một câu tóm tắt và bảng) nên không gắn HU-05; màn kiểm chứng cô lập SCR-28 chưa có HU-11 (hoạt cảnh trình diễn theo bước), bốn khối hiện tĩnh và chạy bằng nút bấm, gắn khi dựng tầng 4. Chỉ báo "đang chạy" từng dòng ở SCR-22 và thanh tiến trình sao lưu SCR-23 dùng thành phần sẵn có của antd, không thêm hoạt cảnh riêng. L05 — sơ đồ tổ chức SCR-31 chưa có HU-08 (vẽ nét đường nối), khối xem trước logo SCR-37 chưa có HU-09 (hé lộ bằng clip-path); cả hai gắn khi dựng tầng 3. Cây đơn vị SCR-31 dùng hoạt cảnh mở, thu nhánh sẵn có của antd `Tree`; kéo thả đổi thứ tự cấp SCR-30 dùng hoạt cảnh dời dòng sẵn có của dnd-kit (`transform` + `transition` của `useSortable`), không thêm token riêng. L07 — danh sách bước SCR-46 chưa có HU-07 (tự sắp xếp mượt khi thêm, xoá bước), gắn khi dựng tầng 4; kéo thả đổi thứ tự bước dùng hoạt cảnh sẵn có của dnd-kit như SCR-30. Sơ đồ quy trình SCR-49 chưa có HU-08 (vẽ nét đường nối), gắn khi dựng tầng 3; thu phóng, kéo khung nhìn đổi `transform` tức thì, không có hoạt cảnh. L08 — mở mẫu đơn từ danh sách SCR-40 sang thông tin chung SCR-41 chưa có HU-02 (phần tử chung danh sách → chi tiết), gắn khi dựng tầng 4. Kéo thả ở trình dựng SCR-42 (đổi thứ tự trường, thả kiểu trường vào bố cục) và đổi thứ tự lĩnh vực SCR-39 dùng hoạt cảnh dời sẵn có của dnd-kit như SCR-30; thẻ trường đang chọn chỉ đổi viền, nền, không có hoạt cảnh riêng. L09 — thẻ mẫu đơn SCR-51 chưa có HU-06 (hiện lệch nhịp lần nạp đầu) và HU-07 (tự sắp xếp khi lọc lĩnh vực, tìm); mở đơn từ thẻ mẫu đơn sang trang soạn SCR-52 và từ danh sách SCR-53 sang chi tiết SCR-54 chưa có HU-02; dòng thời gian SCR-54 chưa có HU-08 (vẽ nét đường nối các bước) — HU-08 gắn khi dựng tầng 3, còn lại tầng 4. Dòng thời gian dùng thành phần `Timeline` của antd, tab, hộp, chú giải dùng hoạt cảnh sẵn có của antd theo token chuyển động. L10 — thẻ đề nghị ở SCR-56 và thẻ việc ở hàng đợi SCR-58 biến mất ngay khi đề nghị đã được quyết, việc đã có người nhận, chưa có HU-07 (tự sắp xếp mượt khi bớt thẻ), gắn khi dựng tầng 4. Các popup xử lý đơn (duyệt, từ chối, hiệu chỉnh, chuyển tiếp, ghi đè, xin chuyển việc, chấp thuận, uỷ quyền) và dải "đang thay mặt" dùng hoạt cảnh sẵn có của antd, không thêm hiệu ứng riêng. L11 — bảng kho tri thức SCR-61 chưa có HU-06 (hiện lệch nhịp lần nạp đầu), mở tài liệu từ bảng sang chi tiết SCR-67 chưa có HU-02 — cả hai gắn khi dựng tầng 4. Các ô số ở trang mức dùng SCR-69 đã có HU-05 từ tầng 2 (thanh mức dùng thì không). Biểu đồ cột lượt hỏi theo ngày tắt hoạt cảnh vẽ cột sẵn có của thư viện biểu đồ (không phải một trong 12 hiệu ứng); chuỗi năm giai đoạn đánh chỉ mục dùng biểu tượng xoay sẵn có của antd cho giai đoạn đang chạy, thanh tiến trình tải từng tệp dùng `Progress` của antd. L12 — các lượt hỏi đáp ở trang Hỏi đáp trợ lý ảo SCR-64 hiện ra ngay, chưa có HU-07 (tự sắp xếp mượt khi thêm câu hỏi, câu trả lời), gắn khi dựng tầng 4. Chỉ báo "đang soạn câu trả lời" là ba chấm sáng lần lượt bằng CSS (`.sflow-typing-dot` ở `lib/motion/motion.css`, chỉ đổi `opacity`, nhịp lấy từ `--motion-ui` và `--motion-micro`) — là chỉ báo đang tải, không phải một trong 12 hiệu ứng; lặp tới khi câu trả lời về nên được quá 5 giây, đã có nút *Dừng chờ*; giảm chuyển động thì ba chấm đứng yên. Popup nguồn trích dẫn, khối tài liệu liên quan (nút thu gọn) dùng hoạt cảnh sẵn có của antd. L13 — lời chào SCR-29, tiêu đề SCR-10 đã có HU-04 và các thẻ số SCR-10, 26, 27, 29, 59, 60 đã có HU-05 từ tầng 2 (thẻ dạng *đã dùng / hạn mức* và thẻ thời lượng thì không); các khối, thẻ số của hai bảng điều khiển chưa có HU-06 (hiện lệch nhịp lần nạp đầu), gắn khi dựng tầng 4. Ba loại biểu đồ (cột theo tháng, tròn, thanh ngang tự dựng) đều không chạy hoạt cảnh vẽ: Recharts tắt bằng `isAnimationActive={false}`, thanh ngang hiện thẳng bề rộng cuối; cột không thuộc tháng đang chọn chỉ đổi độ mờ tức thì, không chuyển dần.
- **Tài liệu chưa cập nhật:** `03` §3.1 chưa ghi thư viện Motion; `11` §7.1 chưa có `lib/motion/`, `components/motion/`, `src/dev/` và tệp CSS đầu tiên của dự án (`lib/motion/motion.css`).
- **Chờ nhóm quyết:** chuyển màn thường dùng nhịp `ui` (0,35 s) thay cho `page` (0,6 s) — chọn tạm, chờ nhóm bấm thử.
- **Màn đăng nhập thiếu `<main>`** (Lighthouse `landmark-one-main`) — đã sửa trong đợt rà soát toàn bộ 20/10/2026 (`AuthShell` dựng vùng nội dung bằng `main`).
- **Vi tương tác chưa gắn:** nút chính có mũi tên mới ở hai màn đăng nhập (các nút gửi khác chưa); gạch chân chạy chỉ ở liên kết chữ của màn trước đăng nhập (liên kết trong bảng, trong đoạn văn giữ kiểu antd); thẻ mẫu đơn không ẩn mô tả tới khi rê chuột (§5 HU-12). Ô lỗi rung khi nhấn Enter để gửi: ô đang có con trỏ không rung (vẫn là ô đang gõ), các ô sai khác vẫn rung.

---

# 11. Tầng 2 → 5 dự kiến

| Tầng | Dựng | Gắn ngay vào |
|---|---|---|
| 2. Chữ ✅ | HU-04 `SplitText`, HU-05 `CountUp` (bỏ cách bật bằng thuộc tính — §7) | Khẩu hiệu màn trước đăng nhập · SCR-09 · SCR-10, 29 · thẻ số bảng điều khiển, báo cáo, SCR-69 |
| 3. Hình | HU-09 hé lộ bằng clip-path, HU-08 `DrawPath` | Minh hoạ màn đăng nhập vẽ lại theo Figma mẫu bằng SVG, tô màu tenant · dấu tích thành công SCR-04/05 · trạng thái rỗng |
| 4. Bố cục | HU-06 lệch nhịp, HU-07 `AnimatedList`, HU-02 phần tử chung trong `TransitionLink`, khung timeline của HU-11 | Trang demo; màn thật gắn ở các lô màn hình |
| 5. Micro ✅ | HU-12 — lớp CSS `sflow-lift`, `sflow-btn-arrow`, `sflow-link-underline`, `sflow-press`; ô lỗi rung bằng `fieldErrorShake.ts` | Thẻ số, ô mức dùng, thẻ mẫu đơn · màn đăng nhập · thanh trên · mọi ô lỗi, mọi hộp thành công |

Hiệu ứng nào dựng xong thì cập nhật §3 (trạng thái), §5 (cách chạy), §6 (chỗ chỉnh) và §9 (ca kiểm, kết quả).

---

**Lịch sử phiên bản:** v1.0 — 13/10/2026 — Bản nháp đầu: quyết định, token, tầng 1 (HU-01, HU-03, HU-10); 14/10/2026 bổ sung nợ ở §10 (HU-07 chưa gắn ở lô L01, bỏ gom antd; HU-02, HU-06 chưa gắn ở lô L02); 16/10/2026 bổ sung nợ ở §10 cho lô L05 (HU-08 ở SCR-31, HU-09 ở SCR-37 chưa gắn; hoạt cảnh sẵn có của antd Tree và dnd-kit); 17/10/2026 bổ sung nợ ở §10 cho lô L07 (HU-07 ở SCR-46, HU-08 ở SCR-49 chưa gắn) và lô L08 (HU-02 ở SCR-40 → 41 chưa gắn; kéo thả SCR-39, SCR-42 dùng hoạt cảnh sẵn có của dnd-kit), lô L09 (HU-06, HU-07 ở SCR-51; HU-02 ở SCR-51 → 52, SCR-53 → 54; HU-08 ở dòng thời gian SCR-54 chưa gắn); 18/10/2026 bổ sung nợ ở §10 cho lô L10 (HU-07 ở SCR-56, SCR-58 chưa gắn), lô L11 (HU-06 ở SCR-61, HU-02 ở SCR-61 → 67, HU-05 ở SCR-69 chưa gắn), lô L12 (HU-07 ở SCR-64 chưa gắn; chỉ báo ba chấm "đang soạn" bằng CSS), lô L13 (HU-04 ở SCR-29, HU-05 ở SCR-10, 26, 27, 29, 59, 60, HU-06 ở SCR-10, 29 chưa gắn; biểu đồ không chạy hoạt cảnh vẽ); 20/10/2026 tầng 2 (Chữ): dựng HU-04 tiêu đề tách từ, HU-05 số đếm — §3, §4, §5, §6, §7, §9, §10, §11; bỏ cách bật hiệu ứng bằng thuộc tính quét DOM; 21/10/2026 tầng 5 (Micro-interaction): dựng HU-12 — thẻ nhấc, mũi tên nút, gạch chân, vòng focus, nút lún, ô lỗi rung, biểu tượng thành công; token `motionDistance.lift`, biến màu chủ đạo — §3, §4, §5, §6, §7, §9, §10, §11.

*Hết tài liệu MOT-MTA-01 v1.0.*
