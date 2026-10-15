/** Hợp đồng dữ liệu của màn kiểm chứng cô lập (MOD-01, SCR-28) — viết tay từ 07 §4, EP-01-01 → 05. */

/** Khối ① phạm vi tenant: vùng dữ liệu đang phục vụ phiên (EP-01-01). */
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
  /** `true` khi vùng dữ liệu đang kết nối khớp vùng ghi ở Master; `false` là sự cố nghiêm trọng (RR-01). */
  match: boolean;
  /** Thời điểm kiểm, ISO 8601. */
  checkedAt: string;
}

/** Năm loại đối tượng để thử truy cập chéo (02 SCR-28 mục d; 07 EP-01-02 mới có 3 loại đầu — nợ tài liệu). */
export const PROBE_TYPES = ['TICKET', 'USER', 'DEPARTMENT', 'FORM_TEMPLATE', 'DOCUMENT'] as const;
/** Một loại đối tượng, lấy từ `PROBE_TYPES`. */
export type ProbeType = (typeof PROBE_TYPES)[number];

/** Khối ②: kết quả đọc một định danh — luôn trả về, kể cả khi không thấy (EP-01-02). */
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

/** Khối ③: gọi lại với mã tenant giả trên đường dẫn (EP-01-03). */
export interface PathOverrideResult {
  /** Mã tenant trên đường dẫn. */
  tenantCodeInPath: string;
  /** Mã tenant trong mã thông báo. */
  tenantCodeInToken: string;
  /** Tenant thực sự được phục vụ. */
  servedTenant: string;
  /** Vùng dữ liệu thực sự dùng. */
  connectedDatabase: string;
  /** `true` khi mã trên đường dẫn bị bỏ qua (BR-16). */
  pathIgnored: boolean;
}

/** Khối ① phạm vi nền tảng: một bể kết nối tenant đang mở (EP-01-04). */
export interface TenantPool {
  /** Mã tenant của bể. */
  tenantCode: string;
  /** Số kết nối đang dùng. */
  activeConnections: number;
  /** Số kết nối nhàn rỗi. */
  idleConnections: number;
  /** Trần kết nối mỗi tenant. */
  maxConnections: number;
  /** Lần dùng gần nhất, ISO 8601. */
  lastUsedAt: string;
  /** Mốc bể bị thu hồi nếu vẫn nhàn rỗi (30 phút — NFR-06), ISO 8601. */
  evictAfter: string;
}

/** Khối ④: một tenant trong phép đối chiếu trùng tên (EP-01-05). */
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
