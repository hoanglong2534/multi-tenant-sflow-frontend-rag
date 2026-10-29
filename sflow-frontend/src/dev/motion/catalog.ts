/**
 * Danh mục 12 hiệu ứng chuyển động cho trang demo — mã `HU-xx` trùng mã trong tài liệu chuyển động (docs/motion-language.md).
 * `ready` = đã dựng và có thể bấm thử; còn lại hiện "dựng ở tầng n".
 */
/** Tầng của hiệu ứng: 1 Nền · 2 Chữ · 3 Hình · 4 Bố cục · 5 Micro-interaction. */
export type MotionLayer = 1 | 2 | 3 | 4 | 5;

/** Một hiệu ứng trong danh mục. */
export interface MotionEffect {
  /** Mã hiệu ứng, ví dụ `HU-01`. */
  code: string;
  /** Tên và mô tả ngắn. */
  name: string;
  /** Tầng của hiệu ứng. */
  layer: MotionLayer;
  /** Chỗ dùng trong sản phẩm */
  usedAt: string;
  /** Cách dùng cho người viết mã */
  usage: string;
  /** `true` khi đã dựng và bấm thử được. */
  ready: boolean;
}

/** Tên hiển thị của từng tầng. */
export const LAYER_NAMES: Record<MotionLayer, string> = {
  1: 'Nền',
  2: 'Chữ',
  3: 'Hình',
  4: 'Bố cục',
  5: 'Micro-interaction',
};

/** 12 hiệu ứng, theo thứ tự mã. */
export const MOTION_EFFECTS: readonly MotionEffect[] = [
  {
    code: 'HU-01',
    name: 'Chuyển màn — vùng nội dung mờ dần và trồi lên, thanh bên và thanh trên đứng yên',
    layer: 1,
    usedAt: 'Mọi màn trong khung SCR-08 (hai cây) và các màn công khai',
    usage:
      'Tự có: điều hướng bằng useAppNavigate() hoặc <TransitionLink to={pathOf(...)}>. ESLint chặn useNavigate/Link của React Router. Đi bằng nút Quay lại hoặc chuyển hướng thì màn mới vẫn trồi lên nhờ lớp .sflow-page-enter.',
    ready: true,
  },
  {
    code: 'HU-02',
    name: 'Phần tử chung danh sách → chi tiết',
    layer: 4,
    usedAt: 'SCR-13→15 · 40→41 · 51→52 · 53→54 · 61→67',
    usage:
      'Nguồn: <TransitionLink to={…} shared> hoặc navigate(to, { sharedElement: phần tử vừa bấm }). Đích: data-shared-target trên tên trong tiêu đề trang chi tiết. Nhịp page; chờ đích hiện tối đa 600 ms.',
    ready: true,
  },
  {
    code: 'HU-03',
    name: 'Màn chờ khởi động có thanh tiến trình theo bước thật',
    layer: 1,
    usedAt: 'Lần tải đầu và F5 — chỉ hiện nếu khởi động quá 300 ms',
    usage: 'Tự có (BootSplash ở App.tsx). Hai mốc: bootstrapSession xong · màn đầu tiên gắn xong.',
    ready: true,
  },
  {
    code: 'HU-04',
    name: 'Tiêu đề trượt lên từ mặt nạ, tách theo từ',
    layer: 2,
    usedAt: 'Khẩu hiệu khung màn trước đăng nhập (SCR-01 → 05) · tiêu đề SCR-09 · tiêu đề mọi màn sau đăng nhập (PageHeader, đầu trang soạn mẫu đơn)',
    usage:
      'PageHeader tự gắn: tiêu đề chữ thuần tách theo từ (<SplitText>), tiêu đề kèm nhãn trượt cả khối (<TitleRise>, bỏ qua khi tên đang bay từ danh sách sang). Chỗ khác: đặt <SplitText text="…" /> bên trong thẻ tiêu đề có sẵn. playOnceKey = chỉ chạy một lần mỗi lần tải trang. CSS thuần (.sflow-split-* ở motion.css).',
    ready: true,
  },
  {
    code: 'HU-05',
    name: 'Số đếm tăng khi vào khung nhìn',
    layer: 2,
    usedAt: 'Thẻ số SCR-10, 26, 27, 29, 59, 60 · ô số SCR-69 (SCR-21 không có ô số lớn)',
    usage:
      'value={<CountUp value={248} format={(current) => formatNumber(current, language)} />} — chạy một lần khi vào khung nhìn; trong lúc đếm có data-counting.',
    ready: true,
  },
  {
    code: 'HU-06',
    name: 'Hiện lệch nhịp cho ô, thẻ, hàng',
    layer: 4,
    usedAt: 'Khối bảng điều khiển SCR-10, 29 · lưới thẻ SCR-51 · hàng bảng SCR-11, 61 (lần nạp đầu)',
    usage:
      'const ref = useStaggerReveal<HTMLDivElement>(data !== undefined, { selector? }) rồi <div ref={ref}>; bảng: <ServerTable staggerRows>. Chỉ chạy một lần; Web Animations API, không cần Motion.',
    ready: true,
  },
  {
    code: 'HU-07',
    name: 'Tự sắp xếp mượt khi lọc, thêm, bớt',
    layer: 4,
    usedAt: 'SCR-07, chuông · SCR-51 · SCR-64 (SCR-46 đã có hoạt cảnh kéo thả; SCR-61 là bảng antd)',
    usage:
      '<AnimatedList items getKey renderItem style /> — layout "position" mặc định, false cho khung hội thoại. Trong khung ứng dụng (gói tải đầu) dùng <LazyAnimatedList>.',
    ready: true,
  },
  {
    code: 'HU-08',
    name: 'Vẽ nét SVG',
    layer: 3,
    usedAt: 'Minh hoạ màn đăng nhập · dấu tích thành công SCR-03, 04, 14, 20 · trạng thái rỗng · SCR-49 · dòng thời gian SCR-54',
    usage:
      '<path className="sflow-draw" pathLength={1} style={drawIndexStyle(n)} /> trong phần tử mang sflow-draw-play; dấu tích: <DrawnCheck />; sơ đồ: <FlowDiagram drawEdges>; dòng thời gian: lớp sflow-timeline-draw.',
    ready: true,
  },
  {
    code: 'HU-09',
    name: 'Hé lộ bằng clip-path, phóng 1.2 → 1, trôi nhẹ một lượt',
    layer: 3,
    usedAt: 'Hình minh hoạ các màn trước đăng nhập · logo trong khối xem trước SCR-37',
    usage: '<ClipReveal playOnceKey?>…</ClipReveal> — đổi key để chạy lại (ví dụ khi đổi logo). CSS thuần.',
    ready: true,
  },
  {
    code: 'HU-10',
    name: 'Thanh trên đổi sang nền kính mờ có bóng khi nội dung cuộn dưới nó',
    layer: 1,
    usedAt: 'Thanh trên SCR-08 (hai cây) — không ẩn khi cuộn (02 SCR-08 mục c)',
    usage:
      'Tự có ở khung. Phần tử khác muốn dùng: thêm lớp .sflow-topbar và gọi useScrolledFlag(ref) (chỉ gắn khi trình duyệt chưa có CSS scroll-driven).',
    ready: true,
  },
  {
    code: 'HU-11',
    name: 'Hoạt cảnh trình diễn cô lập theo bước',
    layer: 4,
    usedAt: 'SCR-28 phía quản trị doanh nghiệp — khối trình diễn đường đi của một yêu cầu',
    usage:
      '<StepSequence stage initial steps labels /> — mỗi bước là các đoạn { target, keyframes, at, speed } chạy chung một dòng thời gian; người xem bấm Bước tiếp.',
    ready: true,
  },
  {
    code: 'HU-12',
    name: 'Micro-interaction: thẻ hover, nút có mũi tên, gạch chân, lỗi/thành công, vòng focus',
    layer: 5,
    usedAt:
      'Thẻ số bấm được (bảng điều khiển, báo cáo, danh sách hoá đơn) · ô mức dùng SCR-69 · thẻ mẫu đơn SCR-51 · nút Đăng nhập · liên kết màn trước đăng nhập · chuông, menu tài khoản · mọi ô nhập lỗi · mọi hộp báo thành công',
    usage:
      'Lớp CSS ở motion.css: sflow-lift (thẻ), sflow-btn-arrow (biểu tượng mũi tên, iconPosition="end", aria-hidden), <TransitionLink underline>, sflow-press (nút biểu tượng). Ô lỗi và hộp báo thành công tự chạy theo lớp trạng thái của antd.',
    ready: true,
  },
];
