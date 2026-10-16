/**
 * Dựng đường dẫn tới một màn của khu doanh nghiệp, tự điền mã doanh nghiệp đang mở — trang không phải tự đọc mã rồi
 * truyền vào `pathOf` ở từng liên kết.
 */
import { useCallback } from 'react';

import { pathOf, type ScreenCode } from '@/config/screens';

import { useTenantCode } from './useTenantCode';

/**
 * Trả hàm dựng đường dẫn màn của khu doanh nghiệp.
 * Ví dụ `screenPath('SCR-35')` → `/t/bcphong/users` khi đang ở doanh nghiệp `bcphong`.
 */
export function useTenantScreenPath(): (code: ScreenCode, params?: Record<string, string | number>) => string {
  const tenantCode = useTenantCode();
  return useCallback((code, params = {}) => pathOf(code, { tenantCode: tenantCode ?? '', ...params }, 'tenant'), [tenantCode]);
}
