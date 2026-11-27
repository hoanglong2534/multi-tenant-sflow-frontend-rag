/** Khoá truy vấn phải làm mới sau mọi thao tác ghi của cơ cấu tổ chức, vai trò, nhân viên. */
import { queryKeys } from '@/lib/query/queryKeys';

/**
 * Nhóm cơ cấu tổ chức của trang quản lý và danh mục rút gọn mà ô chọn đơn vị, vai trò, chức danh, người ở feature khác
 * dùng — thiếu nhóm sau thì ô chọn ở trang khác còn hiện tên cũ tới khi bộ đệm hết hạn.
 */
export const ORGANIZATION_WRITE_KEYS = [queryKeys.organization.all, queryKeys.directory.all];
