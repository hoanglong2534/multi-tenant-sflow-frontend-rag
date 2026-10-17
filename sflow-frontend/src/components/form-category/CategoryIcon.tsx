/**
 * Biểu tượng của lĩnh vực mẫu đơn: đổi tên biểu tượng lưu trong dữ liệu thành hình vẽ của bộ biểu tượng antd. Dùng ở trang
 * lĩnh vực, bảng mẫu đơn và sau này ở trang chọn mẫu đơn để gửi đơn.
 */
import {
  BookOutlined,
  CalendarOutlined,
  CarOutlined,
  CustomerServiceOutlined,
  FileTextOutlined,
  FolderOutlined,
  HomeOutlined,
  LaptopOutlined,
  MedicineBoxOutlined,
  SafetyOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
  ToolOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import type { ComponentType } from 'react';

import type { FormCategoryIcon } from '@/types/enums';

/** Hình vẽ ứng với từng tên biểu tượng. */
const ICONS: Record<FormCategoryIcon, ComponentType> = {
  folder: FolderOutlined,
  team: TeamOutlined,
  wallet: WalletOutlined,
  file: FileTextOutlined,
  laptop: LaptopOutlined,
  car: CarOutlined,
  calendar: CalendarOutlined,
  tool: ToolOutlined,
  shopping: ShoppingCartOutlined,
  medicine: MedicineBoxOutlined,
  book: BookOutlined,
  home: HomeOutlined,
  safety: SafetyOutlined,
  support: CustomerServiceOutlined,
};

/** Biểu tượng một lĩnh vực; `null` dùng biểu tượng thư mục mặc định. Chỉ để trang trí — không đọc ra cho trình đọc màn hình. */
export function CategoryIcon({ icon }: { icon: FormCategoryIcon | null }) {
  const Icon = ICONS[icon ?? 'folder'];
  return (
    <span aria-hidden="true">
      <Icon />
    </span>
  );
}
