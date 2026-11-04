/**
 * Trạng thái hiển thị của mẫu đơn và hạn mức xuất bản: phân biệt "đã thu hồi" với "lưu trữ do có phiên bản mới thay", và
 * mức hạn mức nào thì cảnh báo, chặn.
 */
import type { FormArchiveReason, FormStatus } from '@/types/enums';

import type { FormDetail, FormQuota, FormRow } from '../types/form';

/** Phần trăm hạn mức bắt đầu cảnh báo "sắp chạm". */
const QUOTA_WARNING_PERCENT = 90;

/** Nhãn trạng thái hiển thị: nháp · đang dùng · đã thu hồi · lưu trữ (bị phiên bản mới thay). */
type FormStatusKey = 'DRAFT' | 'PUBLISHED' | FormArchiveReason;

/** Nhãn trạng thái của một phiên bản theo trạng thái và lý do lưu trữ. */
export function statusKeyOf(status: FormStatus, archiveReason: FormArchiveReason | null): FormStatusKey {
  if (status !== 'ARCHIVED') return status;
  return archiveReason ?? 'WITHDRAWN';
}

/** Nhãn trạng thái của một dòng bảng mẫu đơn: có bản đang dùng thì là "đang dùng", dù đang soạn bản nháp mới. */
export function rowStatusKey(row: FormRow): FormStatusKey {
  if (row.publishedVersion !== null) return 'PUBLISHED';
  return statusKeyOf(row.status, row.archiveReason);
}

/** Trạng thái gốc ứng với một nhãn hiển thị — để chọn sắc thái thẻ. */
export function baseStatusOf(key: FormStatusKey): FormStatus {
  return key === 'DRAFT' || key === 'PUBLISHED' ? key : 'ARCHIVED';
}

/** `true` khi số mẫu đơn đang dùng đã chạm hạn mức — không xuất bản thêm mã mới được. */
export function isQuotaFull(quota: FormQuota): boolean {
  return quota.limit !== null && quota.published >= quota.limit;
}

/** `true` khi đã dùng từ 90 % hạn mức nhưng chưa chạm. */
export function isQuotaNear(quota: FormQuota): boolean {
  if (quota.limit === null || quota.limit === 0 || isQuotaFull(quota)) return false;
  return (quota.published / quota.limit) * 100 >= QUOTA_WARNING_PERCENT;
}

/** `true` khi phiên bản là bản cũ — đã có phiên bản mới hơn cùng mã, nên chỉ xem được. */
export function isOldVersion(form: Pick<FormDetail, 'id' | 'latestVersionId'>): boolean {
  return form.id !== form.latestVersionId;
}
