/**
 * Ghi nhật ký tenant — như `TenantAuditService.record(action, target, detail)` của MOD-02 (11 §4.4).
 * Chỉ ghi thêm (BR-52): mock không có hàm sửa hay xoá dòng nhật ký nào.
 */
import type { AuditAction } from '@/types/enums';

import type { MasterDb, MockAuditLog, MockPlatformAuditLog, TenantDb } from './model';

/** Địa chỉ IP giả của trình duyệt đang chạy mock. */
export const MOCK_CLIENT_IP = '10.0.0.24';

/** Đối tượng bị một thao tác tác động. */
export interface AuditTarget {
  /** Loại đối tượng, ví dụ `USER`, `ROLE`, `DEPARTMENT`. */
  type: string;
  /** Mã của đối tượng. */
  id: string;
  /** Tên đối tượng; `null` khi đối tượng đã bị xoá. */
  label: string | null;
}

/** Dữ liệu cần để ghi một dòng nhật ký. */
export interface AuditInput {
  /** Người thực hiện; `null` khi do hệ thống tự chạy. */
  actorUserId: number | null;
  /** Loại thao tác. */
  action: AuditAction;
  /** Đối tượng bị tác động; bỏ trống khi thao tác không nhắm đối tượng nào (đăng nhập, dọn nhật ký). */
  target?: AuditTarget | null;
  /** Nội dung thay đổi dạng *trước → sau*. */
  detail?: string | null;
  /** Địa chỉ IP; bỏ trống thì dùng `MOCK_CLIENT_IP`, truyền `null` cho thao tác của hệ thống. */
  ipAddress?: string | null;
  /** Thời điểm ghi; bỏ trống = bây giờ. Seed truyền vào để rải dữ liệu theo thời gian. */
  createdAt?: string;
}

/** Ghi thêm một dòng vào nhật ký của tenant và trả lại dòng vừa ghi. */
export function recordAudit(db: TenantDb, input: AuditInput): MockAuditLog {
  db.seq.auditLog += 1;
  const row: MockAuditLog = {
    id: db.seq.auditLog,
    actorUserId: input.actorUserId,
    action: input.action,
    targetType: input.target?.type ?? null,
    targetId: input.target?.id ?? null,
    targetLabel: input.target?.label ?? null,
    detail: input.detail ?? null,
    ipAddress: input.ipAddress === undefined ? MOCK_CLIENT_IP : input.ipAddress,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  db.auditLogs.push(row);
  return row;
}

/** Dữ liệu cần để ghi một dòng nhật ký nền tảng. */
export interface PlatformAuditInput {
  /** System Admin thực hiện; `null` khi do hệ thống tự chạy. */
  actorAdminId: number | null;
  /** Loại thao tác, ví dụ `TENANT_SUSPEND` (06 §5.12). */
  action: string;
  /** Loại đối tượng, ví dụ `TENANT`, `PACKAGE`. */
  targetType: string;
  /** Mã đối tượng. */
  targetId: string;
  /** Nội dung, ví dụ lý do. */
  detail?: string | null;
}

/** Ghi thêm một dòng vào nhật ký nền tảng (`system_audit_logs`) — chỉ ghi thêm, không sửa, không xoá (BR-52). */
export function recordPlatformAudit(master: MasterDb, input: PlatformAuditInput): MockPlatformAuditLog {
  master.seq.platformAuditLog += 1;
  const row: MockPlatformAuditLog = {
    id: master.seq.platformAuditLog,
    actorAdminId: input.actorAdminId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    detail: input.detail ?? null,
    createdAt: new Date().toISOString(),
  };
  master.platformAuditLogs.push(row);
  return row;
}
