/**
 * Dựng địa chỉ trang Danh sách đơn đã áp sẵn bộ lọc — đích khi bấm một dòng, một thanh trên hai trang báo cáo đơn. Người
 * xem được mọi đơn mở tab "Toàn bộ đơn"; người chỉ xem đơn đơn vị mở tab "Đơn của đơn vị".
 */

/** Bộ lọc gắn vào địa chỉ danh sách đơn; giá trị rỗng thì bỏ. */
export type TicketListLinkFilters = Record<string, string | number | (string | number)[] | undefined>;

/**
 * Địa chỉ danh sách đơn kèm bộ lọc.
 * @param listPath đường dẫn trang Danh sách đơn của doanh nghiệp.
 * @param canViewAll người xem có quyền xem mọi đơn — chọn tab mở ra.
 */
export function ticketListLink(listPath: string, canViewAll: boolean, filters: TicketListLinkFilters): string {
  const params = new URLSearchParams();
  params.set('tab', canViewAll ? 'all' : 'department');
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, String(item)));
    else if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return `${listPath}?${params.toString()}`;
}
