/**
 * Thanh bên: vẽ cây menu ĐÃ LỌC theo quyền. Mục cấp một: bảng điều khiển; còn lại gom theo nhóm chức năng.
 * Nhãn lấy từ tên màn ở tệp dịch — không viết cứng. Khu quản trị nền tảng có thêm mục cuối mở Grafana (giám sát nhật ký
 * của cụm) ở thẻ mới; mục này chỉ hiện khi chạy với máy chủ thật, vì dữ liệu giả không có Grafana.
 */
import {
  AppstoreOutlined,
  ApartmentOutlined,
  BarChartOutlined,
  BranchesOutlined,
  CloudServerOutlined,
  DashboardOutlined,
  DollarOutlined,
  FileTextOutlined,
  FormOutlined,
  RobotOutlined,
  SettingOutlined,
  LineChartOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import { Menu } from 'antd';
import type { MenuProps } from 'antd';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { pathOf, type MenuGroup } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { GRAFANA_URL } from '@/lib/monitoring/grafana';

import type { MenuEntry } from './menu/menuTypes';

const GROUP_ICONS: Record<MenuGroup, ReactNode> = {
  packages: <AppstoreOutlined />,
  tenants: <ShopOutlined />,
  finance: <DollarOutlined />,
  operations: <CloudServerOutlined />,
  platformReports: <BarChartOutlined />,
  platformSystem: <SettingOutlined />,
  organization: <ApartmentOutlined />,
  forms: <FormOutlined />,
  workflows: <BranchesOutlined />,
  tickets: <FileTextOutlined />,
  reports: <BarChartOutlined />,
  assistant: <RobotOutlined />,
  system: <SettingOutlined />,
};

/** Khoá của mục mở Grafana — không phải mã màn nên không đi qua `pathOf`. */
const GRAFANA_KEY = 'external:grafana';

/** Tham số của thanh bên. */
interface SidebarProps {
  /** Cây menu của khu quản trị nền tảng hay khu doanh nghiệp. */
  tree: 'admin' | 'tenant';
  /** Các mục menu người dùng được thấy (đã lọc theo quyền và mô-đun). */
  entries: readonly MenuEntry[];
  /** Mã doanh nghiệp để dựng đường dẫn; `null` ở khu quản trị nền tảng. */
  tenantCode: string | null;
  /** Mã màn của mục đang chọn; `null` khi trang hiện tại không có trên menu. */
  selected: string | null;
  /** Gọi sau khi bấm một mục (đóng menu dạng ngăn kéo). */
  onNavigate?: () => void;
}

/** Menu bên của khung trang. */
export function Sidebar({ tree, entries, tenantCode, selected, onNavigate }: SidebarProps) {
  const { t } = useTranslation();
  const navigate = useAppNavigate();

  const items = useMemo<MenuProps['items']>(() => {
    const label = (entry: MenuEntry) => t(`common:screens.${entry.code}`);
    const top = entries
      .filter((entry) => entry.group === null)
      .map((entry) => ({ key: entry.code, icon: <DashboardOutlined />, label: label(entry) }));
    const groups = [...new Set(entries.flatMap((entry) => (entry.group ? [entry.group] : [])))];
    const monitoringItem =
      tree === 'admin' && GRAFANA_URL !== null ? [{ key: GRAFANA_KEY, icon: <LineChartOutlined />, label: t('common:menu.monitoringLogs') }] : [];
    return [
      ...top,
      ...groups.map((group) => ({
        key: `group:${group}`,
        icon: GROUP_ICONS[group],
        label: t(`common:menu.group.${group}`),
        children: entries.filter((entry) => entry.group === group).map((entry) => ({ key: entry.code, label: label(entry) })),
      })),
      ...monitoringItem,
    ];
  }, [entries, t, tree]);

  const openGroup = entries.find((entry) => entry.code === selected)?.group;

  return (
    <Menu
      mode="inline"
      className="sflow-sidebar-menu"
      items={items}
      selectedKeys={selected ? [selected] : []}
      defaultOpenKeys={openGroup ? [`group:${openGroup}`] : []}
      style={{ borderInlineEnd: 'none' }}
      onClick={({ key }) => {
        if (key === GRAFANA_KEY && GRAFANA_URL !== null) {
          window.open(GRAFANA_URL, '_blank', 'noopener,noreferrer');
          onNavigate?.();
          return;
        }
        const code = key as MenuEntry['code'];
        navigate(pathOf(code, { tenantCode: tenantCode ?? '' }, tree));
        onNavigate?.();
      }}
    />
  );
}
