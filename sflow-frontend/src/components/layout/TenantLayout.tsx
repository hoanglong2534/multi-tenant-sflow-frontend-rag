/**
 * Khung trang của khu doanh nghiệp: logo + tên doanh nghiệp, màu chủ đạo của đúng doanh nghiệp (qua ConfigProvider ở
 * App.tsx); menu sinh từ TẬP QUYỀN ∩ MÔ-ĐUN GÓI, không từ tên vai trò. Mã doanh nghiệp lấy từ PHIÊN, không từ địa chỉ.
 * Đầu vùng nội dung có dải báo đang xử lý thay theo uỷ quyền khi người khác uỷ quyền cho người đăng nhập.
 */
import { useMemo } from 'react';

import { TenantLogo } from '@/components/brand/TenantLogo';
import { useAccessSnapshot } from '@/hooks/usePermission';
import { useSessionStore } from '@/lib/store/sessionStore';

import { ActingForBanner } from './ActingForBanner';
import { filterMenu } from './menu/filterMenu';
import { tenantMenu } from './menu/tenantMenu';
import { ShellLayout } from './ShellLayout';

/** Khung trang khu doanh nghiệp. */
export function TenantLayout() {
  const snapshot = useAccessSnapshot();
  const branding = useSessionStore((s) => s.branding);
  const tenantCode = useSessionStore((s) => s.tenantCode);
  const menu = useMemo(() => filterMenu(tenantMenu, snapshot), [snapshot]);
  return <ShellLayout tree="tenant" tenantCode={tenantCode} menu={menu} brand={<TenantLogo branding={branding} />} notice={<ActingForBanner />} />;
}
