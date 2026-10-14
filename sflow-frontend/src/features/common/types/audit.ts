/** Hợp đồng dữ liệu của nhật ký tenant (MOD-02) — viết tay từ 07 §5 EP-02-01, EP-02-02. */
import type { PageQuery } from '@/lib/api/pagination';
import type { AuditAction } from '@/types/enums';

/** Người thực hiện một thao tác. */
export interface AuditActor {
  /** Khoá người dùng. */
  id: number;
  /** Họ tên — hiện dạng ẩn danh nếu người đó đã được ẩn danh hoá (FR-79). */
  fullName: string;
}

/** Một dòng của bảng nhật ký hoạt động tenant (EP-02-01). */
export interface AuditLogRow {
  /** Khoá dòng nhật ký. */
  id: number;
  /** Thời điểm xảy ra, chuỗi ISO 8601 theo UTC. */
  createdAt: string;
  /** Người thực hiện; `null` khi do hệ thống tự chạy (06 §3.3.28). */
  actor: AuditActor | null;
  /** Loại thao tác. */
  action: AuditAction;
  /** Loại đối tượng bị tác động, ví dụ `USER`, `ROLE`; `null` khi thao tác không nhắm đối tượng nào. */
  targetType: string | null;
  /** Mã của đối tượng bị tác động. */
  targetId: string | null;
  /** Tên đối tượng; `null` khi đối tượng đã bị xoá — dòng nhật ký vẫn giữ (02 SCR-38 mục e). */
  targetLabel: string | null;
  /** Nội dung thay đổi dạng *trước → sau*. */
  detail: string | null;
  /** Địa chỉ IP của người thực hiện. */
  ipAddress: string | null;
}

/**
 * Bộ lọc nhật ký (EP-02-01, EP-02-02). Khoảng ngày LUÔN gửi tường minh: 02 SCR-38 mặc định 7 ngày còn 07 ghi mặc định
 * 30 ngày — giao diện theo 02 và không dựa vào mặc định của máy chủ. Không có `q` vì 02 SCR-38 không có ô tìm kiếm tự do.
 */
export interface AuditLogFilter {
  /** Ngày đầu, dạng `yyyy-MM-dd` theo giờ Việt Nam. */
  from: string;
  /** Ngày cuối (tính trọn ngày), dạng `yyyy-MM-dd`; cách ngày đầu tối đa 12 tháng (NFR-42). */
  to: string;
  /** Chỉ lấy thao tác của người này; bỏ trống = mọi người. */
  actorUserId?: number;
  /** Chỉ lấy các loại thao tác này; rỗng hoặc bỏ trống = mọi loại. */
  action?: AuditAction[];
}

/** Bộ lọc nhật ký kèm trang và cỡ trang. */
export type AuditLogQuery = AuditLogFilter & Pick<PageQuery, 'page' | 'size'>;
