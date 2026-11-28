/**
 * Giá trị biểu mẫu khởi tạo doanh nghiệp: giá trị ban đầu, điền sẵn từ yêu cầu tư vấn, tính ngày hết hạn từ gói và
 * ngày hiệu lực, đổi giá trị biểu mẫu thành dữ liệu gửi máy chủ.
 */
import dayjs, { type Dayjs } from 'dayjs';

import type { Language } from '@/types/enums';
import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import type { ContactRequestRow } from '../types/contactRequest';
import type { TenantCreateInput } from '../types/tenant';

/** Giá trị biểu mẫu ba bước. */
export interface ProvisionFormValues {
  /** Mã doanh nghiệp — khoá định tuyến, không sửa được sau khi kích hoạt. */
  tenantCode: string;
  /** Tên pháp lý của doanh nghiệp. */
  tenantName: string;
  /** Mã số thuế, tuỳ chọn. */
  taxCode?: string;
  /** Thư điện tử nhận thông tin tài khoản quản trị đầu tiên. */
  adminEmail: string;
  /** Điện thoại, tuỳ chọn. */
  phone?: string;
  /** Địa chỉ, tuỳ chọn. */
  address?: string;
  /** Gói đang bán được chọn ở bước 2. */
  packageId?: number;
  /** Ngày hợp đồng có hiệu lực — từ hôm nay tới 90 ngày sau. */
  effectiveDate: Dayjs;
  /** Ngôn ngữ thư nền tảng gửi doanh nghiệp. */
  defaultLanguage: Language;
  /** Tên đăng nhập của quản trị đầu tiên. */
  adminUsername: string;
  /** Họ tên của quản trị đầu tiên. */
  adminFullName: string;
  /** Đã xác nhận điều khoản xử lý dữ liệu cá nhân — bắt buộc mới khởi tạo được. */
  termsAccepted: boolean;
}

const INITIAL_VALUES: Partial<ProvisionFormValues> = {
  effectiveDate: dayjs(),
  defaultLanguage: 'vi',
  adminUsername: 'admin',
  termsAccepted: false,
};

/** Ngày hết hạn tự tính = ngày hiệu lực + số tháng của gói − 1 ngày (01/09/2026 + 12 tháng → 31/08/2027). */
export function computeExpireDate(
  effectiveDate: Dayjs | undefined,
  durationMonths: number | undefined,
): Dayjs | null {
  if (!effectiveDate || durationMonths === undefined) return null;
  return effectiveDate.add(durationMonths, 'month').subtract(1, 'day');
}

/** Luật kiểm của ô điều khoản: phải được tích. */
export function requireChecked(message: string) {
  return {
    validator: (_rule: unknown, value: boolean) =>
      value ? Promise.resolve() : Promise.reject(new Error(message)),
  };
}

/** Đổi giá trị biểu mẫu thành thân yêu cầu khởi tạo doanh nghiệp. */
export function toCreateInput(values: ProvisionFormValues): TenantCreateInput {
  return {
    tenantCode: values.tenantCode.trim(),
    tenantName: values.tenantName.trim(),
    taxCode: values.taxCode?.trim() || null,
    adminEmail: values.adminEmail.trim().toLowerCase(),
    phone: values.phone?.trim() || null,
    address: values.address?.trim() || null,
    packageId: values.packageId ?? 0,
    effectiveDate: values.effectiveDate.format(API_DATE_FORMAT),
    defaultLanguage: values.defaultLanguage,
    adminUsername: values.adminUsername.trim(),
    adminFullName: values.adminFullName.trim(),
  };
}

/**
 * Giá trị ban đầu của biểu mẫu; mở từ yêu cầu tư vấn thì điền sẵn tên công ty, thư, điện thoại, người liên hệ (làm quản trị
 * đầu tiên) và gói quan tâm nếu gói đó còn bán.
 */
export function prefillFromRequest(
  request: ContactRequestRow | undefined,
  packagesOnSale: { id: number }[],
): Partial<ProvisionFormValues> {
  if (!request) return INITIAL_VALUES;
  const packageOnSale = packagesOnSale.some((item) => item.id === request.package?.id);
  return {
    ...INITIAL_VALUES,
    tenantName: request.companyName,
    adminEmail: request.email,
    phone: request.phone,
    adminFullName: request.contactName,
    packageId: packageOnSale ? request.package?.id : undefined,
  };
}
