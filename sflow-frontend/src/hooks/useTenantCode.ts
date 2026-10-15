/**
 * Hàm DUY NHẤT đọc mã doanh nghiệp từ địa chỉ trình duyệt.
 * Đổi định tuyến từ đường dẫn `/t/:tenantCode` sang tên miền con là sửa ĐÚNG tệp này (và tiền tố tuyến).
 *
 * Mã trên địa chỉ chỉ để biết hiển thị logo, màu nào và gọi nhóm điểm cuối trước đăng nhập.
 * Sau đăng nhập, máy chủ KHÔNG BAO GIỜ tin nó — mã doanh nghiệp đến từ claim `tenant` của mã đăng nhập.
 * Không nơi nào khác được đọc `useParams().tenantCode`.
 */
import { useLocation } from 'react-router-dom';

/** Mã doanh nghiệp hợp lệ: 3–30 ký tự chữ thường, số, gạch ngang; không bắt đầu bằng gạch ngang. */
const TENANT_CODE = /^[a-z0-9][a-z0-9-]{2,29}$/;
const TENANT_PATH = /^\/t\/([^/]+)(?:\/|$)/;

/** Trả null khi không có mã hoặc mã sai định dạng — không đưa chuỗi lạ vào đường dẫn API */
export function readTenantCodeFromPath(pathname: string): string | null {
  const raw = TENANT_PATH.exec(pathname)?.[1];
  return raw && TENANT_CODE.test(raw) ? raw : null;
}

/** Hook trả mã doanh nghiệp trên địa chỉ; `null` khi không ở khu doanh nghiệp hoặc mã sai định dạng. */
export function useTenantCode(): string | null {
  return readTenantCodeFromPath(useLocation().pathname);
}
