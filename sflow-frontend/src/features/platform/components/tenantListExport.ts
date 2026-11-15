/**
 * Xuất danh sách doanh nghiệp ra tệp Excel ở trình duyệt: lấy lần lượt từng trang của đúng bộ lọc đang áp rồi dựng tệp
 * .xlsx. Máy chủ chưa có điểm cuối xuất cho danh sách này nên giao diện tự dựng (EP-03-08).
 */
import type { TFunction } from 'i18next';

import type { DownloadedFile } from '@/lib/api/download';
import { toXlsxFile, type XlsxCell } from '@/lib/export/xlsx';
import { formatDate, toApiDate } from '@/utils/format/dateTime';

import { tenantApi } from '../api/tenantApi';
import type { TenantListItem, TenantListQuery } from '../types/tenant';

/** Số dòng mỗi lần lấy — cỡ trang lớn nhất máy chủ nhận. */
const EXPORT_PAGE_SIZE = 100;
/** Chặn trên số trang lấy (10.000 doanh nghiệp), phòng máy chủ trả tổng số trang sai mà vòng lặp không dừng. */
const MAX_EXPORT_PAGES = 100;

/** Lấy toàn bộ doanh nghiệp khớp bộ lọc, mỗi lần một trang. */
async function fetchAllTenants(query: TenantListQuery): Promise<TenantListItem[]> {
  const rows: TenantListItem[] = [];
  for (let page = 0; page < MAX_EXPORT_PAGES; page += 1) {
    const result = await tenantApi.listTenants({ ...query, page, size: EXPORT_PAGE_SIZE });
    rows.push(...result.items);
    const isLastPage = result.items.length === 0 || page + 1 >= result.meta.totalPages;
    if (isLastPage) break;
  }
  return rows;
}

/** Ô "người dùng / hạn mức"; chưa có số liệu thì để trống. */
function usersCell(row: TenantListItem): XlsxCell {
  if (row.userCount === null) return null;
  const limit = row.maxUsers === null ? '∞' : String(row.maxUsers);
  return `${row.userCount}/${limit}`;
}

/** Một dòng của tệp, cùng thứ tự cột với tiêu đề. */
function toCells(row: TenantListItem, t: TFunction<'a_platform'>): XlsxCell[] {
  return [
    row.tenantCode,
    row.tenantName,
    row.package?.packageName ?? null,
    usersCell(row),
    row.effectiveDate ? formatDate(row.effectiveDate) : null,
    row.expireDate ? formatDate(row.expireDate) : null,
    t(`tenantStatus.${row.status}`),
    row.schemaVersion,
    row.provisionError,
  ];
}

/**
 * Dựng tệp Excel danh sách doanh nghiệp theo bộ lọc đang áp (bỏ phân trang của trang đang xem).
 * Tên tệp `doanh-nghiep-<yyyy-MM-dd>.xlsx`; nhãn cột và trạng thái theo ngôn ngữ giao diện.
 */
export async function exportTenantList(query: TenantListQuery, t: TFunction<'a_platform'>): Promise<DownloadedFile> {
  const rows = await fetchAllTenants(query);
  const header = [
    t('tenants.column.code'),
    t('tenants.column.name'),
    t('tenants.column.package'),
    t('tenants.column.users'),
    t('tenants.column.effective'),
    t('tenants.column.expire'),
    t('tenants.column.status'),
    t('tenants.column.schema'),
    t('tenants.column.provisionError'),
  ];
  const sheet = { name: t('common:screens.SCR-13'), header, rows: rows.map((row) => toCells(row, t)) };
  return toXlsxFile([sheet], `doanh-nghiep-${toApiDate(new Date())}.xlsx`);
}
