/**
 * Các tab của trang Danh sách doanh nghiệp: mỗi tab gom một nhóm trạng thái vòng đời để người quản trị nhìn theo việc cần
 * làm. Tệp chỉ chứa dữ liệu và hàm thuần — trang đọc tab trên địa chỉ trang rồi đổi thành bộ lọc trạng thái gửi máy chủ.
 */
import { TENANT_STATUSES, type TenantStatus } from '@/types/enums';

/** Khoá của các tab, theo thứ tự hiện trên trang. */
export const TENANT_TABS = ['all', 'attention', 'active', 'suspended', 'provisioning', 'terminated'] as const;

/** Khoá một tab. */
export type TenantTab = (typeof TENANT_TABS)[number];

/** Trạng thái thuộc từng tab; tab "Tất cả" để rỗng = không lọc. */
export const TENANT_TAB_STATUSES: Record<TenantTab, TenantStatus[]> = {
  all: [],
  attention: ['PROVISION_FAILED', 'EXPIRED'],
  active: ['ACTIVE'],
  suspended: ['SUSPENDED'],
  provisioning: ['PENDING', 'PROVISIONING'],
  terminated: ['TERMINATED'],
};

function isTenantTab(value: string | undefined): value is TenantTab {
  return (TENANT_TABS as readonly string[]).includes(value ?? '');
}

/** Các trạng thái của một tab; tab "Tất cả" trả đủ bảy trạng thái. */
function statusesOfTab(tab: TenantTab): readonly TenantStatus[] {
  return tab === 'all' ? TENANT_STATUSES : TENANT_TAB_STATUSES[tab];
}

/**
 * Tab đang mở. Địa chỉ không có `tab` nhưng có `status` (liên kết từ bảng điều khiển, ví dụ `?status=PROVISION_FAILED`)
 * thì mở tab đầu tiên chứa đủ các trạng thái đó; không tab nào chứa đủ thì mở "Tất cả".
 */
export function resolveTenantTab(tabOnUrl: string | undefined, statusesOnUrl: TenantStatus[]): TenantTab {
  if (isTenantTab(tabOnUrl)) return tabOnUrl;
  if (statusesOnUrl.length === 0) return 'all';
  const matching = TENANT_TABS.find(
    (tab) => tab !== 'all' && statusesOnUrl.every((status) => TENANT_TAB_STATUSES[tab].includes(status)),
  );
  return matching ?? 'all';
}

/**
 * Các trạng thái đang thu hẹp trong tab: phần `status` trên địa chỉ nằm trong tab và ít hơn cả tab. Trả rỗng khi không thu
 * hẹp gì (khi đó trang không hiện thẻ lọc trạng thái).
 */
export function narrowedStatuses(tab: TenantTab, statusesOnUrl: TenantStatus[]): TenantStatus[] {
  const inTab = statusesOfTab(tab);
  const narrowed = statusesOnUrl.filter((status) => inTab.includes(status));
  return narrowed.length < inTab.length ? narrowed : [];
}

/** Trạng thái gửi máy chủ: phần đang thu hẹp nếu có, không thì cả tab. */
export function statusQueryOf(tab: TenantTab, statusesOnUrl: TenantStatus[]): TenantStatus[] {
  const narrowed = narrowedStatuses(tab, statusesOnUrl);
  return narrowed.length > 0 ? narrowed : TENANT_TAB_STATUSES[tab];
}
