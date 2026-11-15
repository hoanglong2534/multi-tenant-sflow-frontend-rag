/** Kiểu dữ liệu của trang Kiểm chứng cô lập, viết tay theo tài liệu API. */
import type { TenantStatus } from '@/types/enums';

/** Khối ① khu doanh nghiệp: CSDL đang phục vụ phiên. */
export interface IsolationStatus {
  /** Mã tenant đọc từ mã thông báo của phiên. */
  tenantCodeInToken: string;
  /** Tên vùng dữ liệu mà kết nối thật đang trỏ tới. */
  connectedDatabase: string;
  /** Tên vùng dữ liệu ghi ở Master cho tenant này. */
  expectedDatabase: string;
  /** Tên đăng nhập của phiên. */
  sessionUsername: string;
  /** Số kết nối đang mở cho tenant này. */
  openConnections: number;
  /** Trần kết nối mỗi tenant. */
  maxConnections: number;
  /** `true` khi CSDL đang kết nối khớp CSDL ghi cho doanh nghiệp ở Master; `false` là sự cố nghiêm trọng (lộ dữ liệu sang doanh nghiệp khác). */
  match: boolean;
  /** Thời điểm kiểm, ISO 8601. */
  checkedAt: string;
}

/** Năm loại đối tượng để thử truy cập chéo. Tài liệu API mới có 3 loại đầu — giao diện theo tài liệu đặc tả, chờ duyệt (EP-01-02). */
export const PROBE_TYPES = ['TICKET', 'USER', 'DEPARTMENT', 'FORM_TEMPLATE', 'DOCUMENT'] as const;
/** Một loại đối tượng, lấy từ `PROBE_TYPES`. */
export type ProbeType = (typeof PROBE_TYPES)[number];

/** Khối ②: kết quả đọc một định danh — luôn trả về, kể cả khi không thấy. */
export interface ProbeResult {
  /** Loại đối tượng đã thử. */
  type: ProbeType;
  /** Định danh đã thử. */
  id: number;
  /** `true` khi định danh tồn tại TRONG CHÍNH vùng dữ liệu của phiên. */
  found: boolean;
  /** Tên ngắn của đối tượng khi tìm thấy; `null` khi không thấy. */
  label: string | null;
  /** Vùng dữ liệu truy vấn đã chạy trên đó. */
  queriedDatabase: string;
  /** Số vùng dữ liệu khác đã bị chạm — luôn 0 nếu cô lập đúng. */
  otherDatabasesTouched: number;
}

/** Khối ③: kết quả gọi lại với mã doanh nghiệp giả trên đường dẫn. */
export interface PathOverrideResult {
  /** Mã tenant trên đường dẫn. */
  tenantCodeInPath: string;
  /** Mã tenant trong mã thông báo. */
  tenantCodeInToken: string;
  /** Tenant thực sự được phục vụ. */
  servedTenant: string;
  /** Vùng dữ liệu thực sự dùng. */
  connectedDatabase: string;
  /** `true` khi máy chủ bỏ qua mã trên đường dẫn. */
  pathIgnored: boolean;
}

/** Khối ① khu nền tảng: một bể kết nối tới CSDL doanh nghiệp đang mở. */
export interface TenantPool {
  /** Mã tenant của bể. */
  tenantCode: string;
  /** Trạng thái doanh nghiệp; `ORPHAN` khi CSDL còn trên máy chủ mà Master DB không còn doanh nghiệp nào trỏ tới. */
  status: TenantStatus | 'ORPHAN';
  /** Tên CSDL của doanh nghiệp. */
  database: string;
  /** Dung lượng CSDL, byte — giao diện tự định dạng, không dùng chuỗi `databaseSize` máy chủ dựng sẵn. */
  databaseSizeBytes: number | null;
  /** Số kết nối đang dùng. */
  activeConnections: number;
  /** Số kết nối nhàn rỗi. */
  idleConnections: number;
  /** Trần kết nối của tài khoản CSDL doanh nghiệp; số âm = không đặt trần. */
  maxConnections: number;
  /** Lần dùng gần nhất, ISO 8601; rỗng khi chưa có kết nối nào. */
  lastUsedAt: string;
  /** Mốc bể bị thu hồi nếu vẫn nhàn rỗi, ISO 8601; rỗng khi máy chủ không thu hồi theo thời gian. */
  evictAfter: string;
}

/** Khối ④: một doanh nghiệp trong phép đối chiếu trùng tên. */
export interface NameCollisionRow {
  /** Mã tenant. */
  tenantCode: string;
  /** `true` khi tenant có đơn vị mang mã đã nhập; `null` khi không đối chiếu mã đơn vị. */
  deptCodeExists: boolean | null;
  /** `true` khi tenant có tài khoản mang tên đăng nhập đã nhập; `null` khi không đối chiếu tên đăng nhập. */
  usernameExists: boolean | null;
}

/** Tham số đối chiếu trùng tên — cần ít nhất một trong hai. */
export interface NameCollisionQuery {
  /** Mã đơn vị, ≤ 30 ký tự. */
  deptCode?: string;
  /** Tên đăng nhập, ≤ 50 ký tự. */
  username?: string;
}
