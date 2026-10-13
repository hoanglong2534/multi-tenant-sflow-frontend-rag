# DANH MỤC CÔNG NGHỆ FRONTEND

**SFLOW — Nền tảng SaaS Multi-tenant tích hợp RAG cho số hóa quy trình nghiệp vụ doanh nghiệp**

| | |
|---|---|
| **Tên tài liệu** | Danh mục công nghệ frontend (Frontend Technology Catalog) — TEC-MTA-01 |
| **Phiên bản** | v1.0 |
| **Ngày** | 13/10/2026 |
| **Trạng thái** | Draft |

> **Phạm vi.** Mỗi công nghệ mà mã `sflow-frontend/` thật sự dùng — thư viện, API của trình duyệt, tính năng CSS, công cụ kiểm thử — được ghi một mục gồm: **tên · công dụng · cách dùng trong dự án** (tệp nào, gọi API nào, quy tắc gì). Lý do *chọn* công nghệ vẫn thuộc `03-tech-stack.md`; tài liệu này trả lời *đang dùng nó ở đâu và như thế nào*.
>
> **Hiện có.** Nhóm 1 — Chuyển động (§2 → §4). Nhóm khác được thêm khi lô màn hình đưa công nghệ đó vào mã (§5).
>
> **Cách đọc.** Tra nhanh ở bảng tổng hợp §1. Chi tiết từng công nghệ ở §2 → §4. Hiệu ứng `HU-xx` được nói tới ở đây đặc tả trong `motion-language.md`.

---

## MỤC LỤC

1. [Bảng tổng hợp](#1-bảng-tổng-hợp)
2. [Chuyển động — thư viện và API đang dùng](#2-chuyển-động--thư-viện-và-api-đang-dùng)
3. [Chuyển động — công cụ kiểm thử](#3-chuyển-động--công-cụ-kiểm-thử)
4. [Chuyển động — đã xét, không dùng](#4-chuyển-động--đã-xét-không-dùng)
5. [Cách thêm một công nghệ vào danh mục](#5-cách-thêm-một-công-nghệ-vào-danh-mục)

---

# 1. Bảng tổng hợp

Trạng thái: **Đang dùng** — có trong mã đang chạy · **Đã cài, chờ dùng** — đã cài và dựng khung, chưa thành phần nào gọi · **Không dùng** — đã xét và loại.

| # | Tên | Loại | Công dụng một dòng | Trạng thái |
|---|---|---|---|---|
| 1 | Motion (`motion`) | Thư viện JavaScript | Hoạt cảnh khai báo trong React: vào/ra, sắp xếp lại, đếm số, vẽ nét | Đã cài, chờ dùng (từ tầng 2) |
| 2 | View Transitions API | API trình duyệt | Chuyển màn mượt giữa hai trạng thái giao diện | Đang dùng — HU-01 |
| 3 | CSS Animations và Transitions | CSS | Hoạt cảnh khai báo bằng `@keyframes` và `transition` | Đang dùng — HU-01, HU-03, HU-10 |
| 4 | CSS Scroll-driven Animations | CSS | Gắn hoạt cảnh vào vị trí cuộn, không cần JavaScript | Đang dùng — HU-10 |
| 5 | `backdrop-filter` | CSS | Làm mờ nội dung phía sau một phần tử (kính mờ) | Đang dùng — HU-10 |
| 6 | Media query ưu tiên người dùng | CSS + JS | Đọc cài đặt giảm chuyển động, giảm trong suốt, có chuột thật | Đang dùng |
| 7 | Biến CSS ghi từ JavaScript | Kỹ thuật | Đưa token chuyển động sang CSS mà không viết số lần hai | Đang dùng |
| 8 | `requestAnimationFrame` | API trình duyệt | Gộp việc theo khung hình | Đang dùng |
| 9 | Token chuyển động của Ant Design | Cấu hình thư viện | Cho modal, dropdown, menu của antd chạy cùng nhịp | Đang dùng |
| 10 | Playwright | Công cụ kiểm thử | Kiểm hành vi chuyển động, giả lập giảm chuyển động, chạy Firefox | Đang dùng |
| 11 | Lighthouse | Công cụ đo | Đo hiệu năng lần tải trang, phát hiện xô lệch bố cục | Dùng khi cần, không cài vào dự án |
| 12 | GSAP | Thư viện JavaScript | — | Không dùng |
| 13 | Lenis | Thư viện JavaScript | — | Không dùng |
| 14 | Three.js / OGL (WebGL) | Thư viện JavaScript | — | Không dùng |

---

# 2. Chuyển động — thư viện và API đang dùng

## 2.1. Motion

| | |
|---|---|
| **Tên gói** | `motion` 13.4.4 — tên cũ Framer Motion. `package.json` mục `overrides` ghim gói con: `framer-motion` 13.4.4, `motion-dom` 13.4.4, `motion-utils` 13.3.0 |
| **Giấy phép** | MIT, miễn phí |
| **Công dụng** | Hoạt cảnh khai báo cho React: phần tử xuất hiện và biến mất (`AnimatePresence`), tự hoạt cảnh khi bố cục đổi (`layout`, `layoutId`), hoạt cảnh theo thời gian cho số và phần tử (`animate`), lệch nhịp (`stagger`), vẽ nét SVG (`pathLength`). Tự bỏ phần dịch chuyển khi người xem bật giảm chuyển động |
| **Cách dùng trong dự án** | Chỉ thư mục `src/components/motion/` được import thư viện này (ESLint chặn mọi chỗ khác). Mọi thành phần dùng Motion bọc trong `<MotionScope>` (`components/motion/MotionScope.tsx`), gồm hai lớp: `LazyMotion` tải lười bộ tính năng `domMax` (`lib/motion/core/features.ts`) và `MotionConfig` đặt giảm chuyển động + nhịp mặc định `ui`. Bên trong dùng `m.div`, `m.span`…, không dùng `motion.div` (ESLint chặn) |
| **API đang gọi** | `LazyMotion`, `MotionConfig`, `domMax` — khung đã sẵn, **chưa thành phần nào dùng**, nên thư viện chưa vào gói nào của bản dựng |
| **API dự kiến** | `m`, `AnimatePresence`, `animate`, `inView`, `stagger`, `layout`/`layoutId`, `pathLength` — HU-05, HU-06, HU-07, HU-08 (tầng 2 → 4) |
| **Lưu ý** | Bọc cả ứng dụng bằng Motion từng làm gói tải đầu nặng thêm 16,8 kB gzip — đã bỏ (`motion-language.md` §8) |
| **Tài liệu** | https://motion.dev/docs |

## 2.2. View Transitions API

| | |
|---|---|
| **Loại** | API của trình duyệt, không cần cài |
| **Công dụng** | Trình duyệt chụp giao diện cũ, cho mã cập nhật giao diện, rồi tự hoạt cảnh từ ảnh cũ sang giao diện mới. Phần tử mang `view-transition-name` được hoạt cảnh riêng |
| **Hỗ trợ** | Chrome/Edge 111+, Safari 18+, Firefox 144+. Không hỗ trợ thì cập nhật diễn ra ngay, không hoạt cảnh |
| **Cách dùng trong dự án** | HU-01 chuyển màn. `lib/motion/core/viewTransition.ts` gọi `document.startViewTransition()` trong `navigateWithTransition()`; hàm này được `useAppNavigate()` (`hooks/useAppNavigate.ts`) và `<TransitionLink>` (`components/motion/TransitionLink.tsx`) gọi. Ba tên trong `lib/motion/motion.css`: `root` (cả trang), `sflow-content` (vùng nội dung), `sflow-topbar` (thanh trên đứng yên). Hoạt cảnh viết ở `::view-transition-old(...)`, `::view-transition-new(...)`, `::view-transition-group(...)`. Trong lúc chạy, `<html>` mang `data-vt-active` |
| **Vì sao không dùng sẵn của React Router** | `<Link viewTransition>` của React Router 6 chỉ chạy với data router; dự án dùng `BrowserRouter` khai báo, nên tự gọi API |
| **Không dùng khi** | Bật giảm chuyển động · tab đang ẩn · chỉ đổi tham số trên cùng màn · nút Quay lại/Tiếp · chuyển hướng `<Navigate>` |
| **Dự kiến** | HU-02 phần tử chung danh sách → chi tiết: gán `view-transition-name` lúc bấm |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API |

## 2.3. CSS Animations và Transitions

| | |
|---|---|
| **Loại** | Tính năng CSS chuẩn |
| **Công dụng** | `@keyframes` + `animation` cho hoạt cảnh tự chạy; `transition` cho chuyển đổi giữa hai trạng thái. Chạy trên luồng hiển thị, không tốn JavaScript |
| **Cách dùng trong dự án** | Tất cả ở `lib/motion/motion.css`, thời lượng lấy từ biến `--motion-*`. Năm khung hình dùng chung: `sflow-rise-in` (trồi lên 8 px và rõ dần), `sflow-fade-in`, `sflow-fade-out`, `sflow-show`, `sflow-hide` |
| **Nơi dùng** | Hiệu ứng vào dự phòng của màn (`.sflow-page-enter`, do `components/motion/PageEnter.tsx` gắn và gỡ khi nhận sự kiện `animationend`) · hoạt cảnh của View Transitions · màn chờ (`.sflow-boot`, `.sflow-boot-brand`, `.sflow-boot-progress`) · thanh trên khi trình duyệt chưa có scroll-driven |
| **Quy tắc** | Dùng `animation-fill-mode: backwards`, không `both` — `both` để lại `transform` vĩnh viễn. Chỉ animate `transform`, `opacity`, `clip-path`. Phương án giảm chuyển động viết bằng bộ chọn `:root[data-motion='reduce']` |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_animations |

## 2.4. CSS Scroll-driven Animations

| | |
|---|---|
| **Loại** | Tính năng CSS mới |
| **Công dụng** | Cho hoạt cảnh chạy theo vị trí cuộn thay cho thời gian: `animation-timeline: scroll()`, đoạn cuộn tác dụng `animation-range`. Không cần lắng nghe sự kiện cuộn |
| **Hỗ trợ** | Có trên Chromium. Firefox bản chính thức chưa bật mặc định (13/10/2026) → luôn bọc `@supports` |
| **Cách dùng trong dự án** | HU-10 thanh trên: hai lớp nền `::before`, `::after` của `.sflow-topbar` đổi `opacity` theo `scroll(root block)`, `animation-range: 0 48px`. Trình duyệt chưa có thì `useScrolledFlag()` (`lib/motion/core/scrollFlag.ts`) gắn `data-scrolled` khi cuộn quá 4 px, CSS chuyển bằng `transition`. `supportsScrollTimeline()` dùng `CSS.supports('animation-timeline: scroll()')` để chọn đường |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations |

## 2.5. `backdrop-filter`

| | |
|---|---|
| **Loại** | Thuộc tính CSS |
| **Công dụng** | Áp bộ lọc (làm mờ, tăng bão hoà) cho phần nội dung nằm *phía sau* một phần tử — hiệu ứng kính mờ |
| **Cách dùng trong dự án** | HU-10: `.sflow-topbar { backdrop-filter: blur(12px) saturate(1.4) }` ở `motion.css`, tĩnh, không animate. Lớp phủ đặc che kín khi chưa cuộn |
| **Lưu ý** | Phải đặt **trên chính thanh trên**. Đặt ở `::after` bên trong phần tử có `z-index` thì không làm mờ được nội dung trang (đã thử trên Edge 13/10/2026). Tạo khối chứa cho phần tử `position: fixed` bên trong — popup antd gắn ra `body` nên không bị ảnh hưởng |
| **Tài liệu** | https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter |

## 2.6. Media query ưu tiên người dùng

| | |
|---|---|
| **Loại** | Media query CSS, đọc trong JavaScript bằng `window.matchMedia` |
| **Công dụng** | Biết cài đặt của người xem để đổi hành vi |
| **Cách dùng trong dự án** | `lib/motion/core/preferences.ts` là chỗ **duy nhất** đọc ba truy vấn, cập nhật ngay khi người dùng đổi cài đặt (sự kiện `change`), rồi ghi `data-motion="full\|reduce"` lên `<html>` cho CSS. React đọc qua `useMotionPreferences()` / `useReducedMotion()` (`useSyncExternalStore`) |

| Truy vấn | Dùng để |
|---|---|
| `(prefers-reduced-motion: reduce)` | Bỏ View Transitions; màn mới chỉ mờ dần; antd `token.motion = false`; Motion `reducedMotion="always"` |
| `(hover: hover) and (pointer: fine)` | Chỉ bật hiệu ứng hover khi có chuột thật (HU-12, tầng 5) |
| `(prefers-reduced-transparency: reduce)` | Viết thẳng trong `motion.css`: bỏ kính mờ ở thanh trên, giữ bóng |

Trang demo ghi đè tạm được: `setReducedMotionOverride()`, `setMotionTimeScale()`.

## 2.7. Biến CSS ghi từ JavaScript

| | |
|---|---|
| **Loại** | Kỹ thuật dùng CSS Custom Properties + `element.style.setProperty()` |
| **Công dụng** | Một nguồn token trong TypeScript, CSS đọc lại qua `var(--...)` — không viết con số hai lần |
| **Cách dùng trong dự án** | `lib/motion/core/cssVariables.ts` ghi `--motion-micro\|ui\|reveal\|page`, `--motion-ease-out\|in-out`, `--motion-distance-enter\|micro` từ `lib/motion/tokens.ts` (có nhân hệ số chậm của trang demo). `lib/theme/cssVariables.ts` ghi `--sflow-surface`, `--sflow-surface-glass`, `--sflow-shadow-raised`, `--sflow-layout-bg` từ `lib/theme/tokens.ts`. Cả hai chạy ở `main.tsx` **trước khi gắn React**, để khung hình đầu đã có biến |

## 2.8. `requestAnimationFrame`

| | |
|---|---|
| **Loại** | API của trình duyệt |
| **Công dụng** | Hẹn một việc vào ngay trước khung hình kế tiếp — gộp nhiều sự kiện thành một lần xử lý mỗi khung hình |
| **Cách dùng trong dự án** | `scrollFlag.ts`: gộp sự kiện cuộn (lắng nghe dạng `passive`) thành một lần cập nhật `data-scrolled` mỗi khung hình. `components/layout/useRouteFocus.ts`: sau khi chuyển màn, thử tìm tiêu đề `[data-page-title]` tối đa 30 khung hình (màn tải lười nên tiêu đề có thể chưa có ngay). Cả hai huỷ bằng `cancelAnimationFrame` khi gỡ |

## 2.9. Token chuyển động của Ant Design

| | |
|---|---|
| **Loại** | Cấu hình theme của antd 5.29.3 (`ConfigProvider theme.token`) |
| **Công dụng** | antd tự hoạt cảnh modal, ngăn kéo, dropdown, menu, Collapse. Token quyết định thời lượng và đường cong; `motion: false` tắt hết |
| **Cách dùng trong dự án** | `antdMotionTokens` ở `lib/motion/tokens.ts`: `motionDurationFast` 0,15 s, `motionDurationMid` 0,25 s, `motionDurationSlow` 0,35 s, ba đường cong theo token chung. Ghép vào theme ở `buildTheme()` (`lib/theme/tenantTheme.ts`), cùng `motion: !reducedMotion` do `App.tsx` truyền vào |
| **Lưu ý** | antd Collapse tự animate chiều cao — ngoại lệ được chấp nhận của luật "chỉ animate transform, opacity, clip-path" |
| **Tài liệu** | https://ant.design/docs/react/customize-theme |

---

# 3. Chuyển động — công cụ kiểm thử

## 3.1. Playwright

| | |
|---|---|
| **Tên gói** | `@playwright/test` 1.59.1, giấy phép Apache-2.0 |
| **Công dụng** | Chạy trình duyệt thật để kiểm hành trình người dùng đầu–cuối |
| **Cách dùng cho chuyển động** | `playwright.config.ts` có ba project: `edge` · `edge-reduced-motion` (giả lập giảm chuyển động bằng `contextOptions: { reducedMotion: 'reduce' }`, chạy lại toàn bộ ca) · `firefox` (bật bằng `PW_FIREFOX=1`, cần `npx playwright install firefox` một lần). Firefox chạy đường dự phòng của HU-10, Edge không kiểm được đường này |
| **Hàm hỗ trợ** | `waitForMotionSettled()` ở `e2e/fixtures/session.ts` chờ mọi hoạt cảnh theo thời gian kết thúc. Nó dùng `document.getAnimations()` (Web Animations API) và bỏ qua hoạt cảnh theo vị trí cuộn, vì loại đó luôn ở trạng thái đang chạy |
| **Ca kiểm** | `e2e/journeys/motion-foundation.spec.ts` — 8 ca của tầng 1 (`motion-language.md` §9) |

## 3.2. Lighthouse

| | |
|---|---|
| **Phiên bản đã dùng** | 13.5.0, gọi bằng `npx`, **không cài vào dự án** |
| **Công dụng** | Đo điểm hiệu năng, FCP, LCP, TBT, CLS của một lần tải trang; phát hiện lỗi truy cập |
| **Cách dùng** | Dựng bản production (`npm run build && npx vite preview`), rồi `npx lighthouse@13.5.0 http://localhost:4173/t/bcphong/login --preset=desktop`. Máy chỉ có Edge thì đặt `CHROME_PATH` trỏ tới `msedge.exe`. Không đo trên máy chủ dev — mã chưa nén cho điểm sai |
| **Đã phát hiện** | Màn đầu đi lên từ `opacity: 0` khiến trình duyệt không ghi `first-contentful-paint` (lỗi `NO_FCP`) — đã sửa (`motion-language.md` §8) |

---

# 4. Chuyển động — đã xét, không dùng

| Tên | Công dụng | Vì sao không dùng |
|---|---|---|
| **GSAP** (kèm ScrollTrigger, SplitText, Flip, DrawSVG) | Bộ hoạt cảnh mạnh nhất cho chuỗi phức tạp theo thời gian và theo cuộn. Miễn phí từ 2025 theo giấy phép riêng của Webflow | Trùng việc với Motion; Motion khớp React hơn ở phần thêm, bớt, sắp xếp lại. Các hiệu ứng cần ScrollTrigger (ghim section, kể chuyện theo cuộn) không có chỗ dùng trong 68 màn |
| **Lenis** | Cuộn mượt toàn trang | Xung đột với con lăn phóng to sơ đồ SCR-31, SCR-49, bảng có thanh cuộn riêng, danh sách thả xuống của antd; mỗi vùng cuộn lồng nhau phải gắn `data-lenis-prevent` |
| **Three.js / OGL** | Biến dạng ảnh bằng WebGL khi hover | Không có ảnh lớn để biến dạng; tốn GPU |

Chi tiết lý do ở `motion-language.md` §2.

---

# 5. Cách thêm một công nghệ vào danh mục

Khi một lô màn hình đưa vào mã một thư viện, API trình duyệt, tính năng CSS hay công cụ chưa có ở đây:

1. **Bảng tổng hợp §1:** thêm một dòng — tên · loại · công dụng một dòng · trạng thái.
2. **Mục chi tiết** trong nhóm phù hợp. Nhóm chưa có thì tạo nhóm mới, ví dụ *Biểu đồ*, *Sơ đồ*, *Kéo thả*, *Xuất tệp*. Mỗi mục có tối thiểu:

| Dòng | Ghi gì |
|---|---|
| Tên gói / Loại | Tên chính xác, phiên bản ghim, giấy phép |
| Công dụng | Nó làm được gì, bằng lời thường |
| Cách dùng trong dự án | Tệp nào dùng, gọi API nào, bọc qua thành phần dùng chung nào |
| Quy tắc / Lưu ý | Luật ESLint, giới hạn đã đo, cách tắt, phương án dự phòng |
| Tài liệu | Liên kết tài liệu chính thức |

3. Công nghệ chưa có trong `03` §3.1 thì ghi vào phần nợ để cập nhật `03` sau.
4. Công nghệ đã xét mà loại thì ghi vào bảng *đã xét, không dùng* kèm lý do — tránh đề xuất lại.

---

**Lịch sử phiên bản:** v1.0 — 13/10/2026 — Bản nháp đầu: nhóm Chuyển động.

*Hết tài liệu TEC-MTA-01 v1.0.*
