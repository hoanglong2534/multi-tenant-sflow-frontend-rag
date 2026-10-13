/**
 * SCR-08 · Khung ứng dụng phạm vi TENANT · FR-78, FR-75, FR-27, FR-14, FR-59
 * Logo + tên doanh nghiệp, màu chủ đạo của đúng tenant (qua ConfigProvider ở App.tsx); menu sinh từ TẬP QUYỀN ∩ MÔ-ĐUN GÓI,
 * không từ tên vai trò (04 §5.2). Mã tenant lấy từ PHIÊN, không từ địa chỉ (BR-16).
 */
import { useMemo } from 'react';

import { TenantLogo } from '@/components/brand/TenantLogo';
import { useAccessSnapshot } from '@/hooks/usePermission';
import { useSessionStore } from '@/lib/store/sessionStore';

import { filterMenu } from './menu/filterMenu';
import { tenantMenu } from './menu/tenantMenu';
import { ShellLayout } from './ShellLayout';

export function TenantLayout() {
  const snapshot = useAccessSnapshot();
  const branding = useSessionStore((s) => s.branding);
  const tenantCode = useSessionStore((s) => s.tenantCode);
  const menu = useMemo(() => filterMenu(tenantMenu, snapshot), [snapshot]);
  return <ShellLayout tree="tenant" tenantCode={tenantCode} menu={menu} brand={<TenantLogo branding={branding} />} />;
}
