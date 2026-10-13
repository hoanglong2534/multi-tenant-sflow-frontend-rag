/**
 * HÀM DUY NHẤT đọc mã tenant từ địa chỉ trình duyệt (TD-35, NFR-50).
 * Đổi định tuyến từ đường dẫn `/t/:tenantCode` sang tên miền con là sửa ĐÚNG tệp này (và tiền tố tuyến).
 *
 * Mã trên địa chỉ chỉ để biết hiển thị logo, màu nào và gọi nhóm điểm cuối trước đăng nhập (07 §1.1).
 * Sau đăng nhập, máy chủ KHÔNG BAO GIỜ tin nó — mã tenant đến từ claim `tenant` của mã thông báo (BR-16).
 * Không nơi nào khác được đọc `useParams().tenantCode`.
 */
import { useLocation } from 'react-router-dom';

/** 3–30 ký tự, `^[a-z0-9][a-z0-9-]*$` — 02 SCR-02 mục d */
const TENANT_CODE = /^[a-z0-9][a-z0-9-]{2,29}$/;
const TENANT_PATH = /^\/t\/([^/]+)(?:\/|$)/;

/** Trả null khi không có mã hoặc mã sai định dạng — không đưa chuỗi lạ vào đường dẫn API */
export function readTenantCodeFromPath(pathname: string): string | null {
  const raw = TENANT_PATH.exec(pathname)?.[1];
  return raw && TENANT_CODE.test(raw) ? raw : null;
}

export function useTenantCode(): string | null {
  return readTenantCodeFromPath(useLocation().pathname);
}
