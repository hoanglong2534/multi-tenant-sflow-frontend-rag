/**
 * Nhấp một thông báo: đánh dấu đã đọc rồi mở thẳng đối tượng liên quan. Đối tượng không còn truy cập được — đường dẫn
 * không khớp màn nào, hoặc người dùng không còn quyền mở màn đó — thì sang trang Trạng thái hệ thống, biến thể `gone`
 * ("Nội dung của thông báo này không còn truy cập được"); thông báo VẪN được đánh dấu đã đọc.
 *
 * `link` do máy chủ ghi, tính từ GỐC CÂY của phạm vi (`/tickets/NGHIPHEP-202609-0001` ở cây doanh nghiệp, `/tenants/12` ở
 * cây quản trị) — tầng giao diện ghép tiền tố cây rồi đối chiếu danh mục màn (screens.ts), không tự đoán màn đích. `link`
 * có thể kèm tham số truy vấn (`/backups?tenantId=3` mở trang Sao lưu đã chọn sẵn doanh nghiệp) — chỉ phần đường dẫn dùng để
 * đối chiếu màn.
 */
import { pathOf, screenOf, screenOfPathname } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { checkAccess, useAccessSnapshot, type AccessSnapshot } from '@/hooks/usePermission';
import { goToStatusPage } from '@/lib/api/errorHandler';

import { useMarkRead } from './notificationQueries';

/** Kết quả giải đường dẫn của thông báo: mở được ở `path`, hoặc đối tượng không còn truy cập được. */
export type LinkTarget = { kind: 'open'; path: string } | { kind: 'gone' };

/** Phần thông báo cần để mở — dùng chung cho thông báo tenant và cảnh báo nền tảng. */
export interface OpenableNotification {
  /** Khoá thông báo; cảnh báo nền tảng không có. */
  id?: number;
  /** Đường dẫn tính từ gốc cây; `null` = không nhấp được. */
  link: string | null;
  /** `false` thì đánh dấu đã đọc khi mở; cảnh báo nền tảng không có trạng thái đọc. */
  isRead?: boolean;
}

/** Đường dẫn gốc của cây: `/t/<mã>` ở cây tenant, `/admin` ở cây admin — không có dấu `/` ở cuối. */
function treeRoot(tree: 'admin' | 'tenant', tenantCode: string | null): string {
  const root = tree === 'tenant' ? pathOf('SCR-29', { tenantCode: tenantCode ?? '' }, 'tenant') : pathOf('SCR-10', {}, 'admin');
  return root.replace(/\/$/, '');
}

/**
 * Giải đường dẫn của một thông báo thành màn đích trong ứng dụng.
 * @returns `null` khi thông báo không có đối tượng (dòng không nhấp được); `gone` khi không khớp màn nào hoặc thiếu quyền.
 */
export function resolveNotificationLink(
  link: string | null,
  tree: 'admin' | 'tenant',
  tenantCode: string | null,
  access: AccessSnapshot,
): LinkTarget | null {
  if (!link) {
    return null;
  }
  const relative = link.startsWith('/') ? link : `/${link}`;
  const queryStart = relative.indexOf('?');
  const relativePath = queryStart < 0 ? relative : relative.slice(0, queryStart);
  const query = queryStart < 0 ? '' : relative.slice(queryStart);
  const pathname = `${treeRoot(tree, tenantCode)}${relativePath}`.replace(/\/$/, '');
  const screen = screenOfPathname(pathname, tree);
  if (!screen) {
    return { kind: 'gone' };
  }
  const denied = checkAccess(screenOf(screen).access, access);
  if (denied) {
    return { kind: 'gone' };
  }
  return { kind: 'open', path: `${pathname}${query}` };
}

/**
 * Trả hàm "mở một thông báo": đánh dấu đã đọc (nếu chưa), rồi chuyển tới màn đích hoặc trang báo nội dung không còn truy cập được.
 * Dòng không có đường dẫn thì hàm không làm gì.
 */
export function useOpenNotification(tree: 'admin' | 'tenant', tenantCode: string | null) {
  const navigate = useAppNavigate();
  const access = useAccessSnapshot();
  const markRead = useMarkRead();

  return (item: OpenableNotification) => {
    const target = resolveNotificationLink(item.link, tree, tenantCode, access);
    if (!target) {
      return;
    }
    if (item.id !== undefined && item.isRead === false) {
      markRead.mutate(item.id);
    }
    if (target.kind === 'open') {
      navigate(target.path);
    } else {
      goToStatusPage('gone');
    }
  };
}
