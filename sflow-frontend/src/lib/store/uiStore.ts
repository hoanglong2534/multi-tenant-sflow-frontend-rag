/**
 * Trạng thái giao diện tạm: menu bên thu gọn, ngăn kéo menu trên điện thoại.
 * Dọn cùng phiên khi đăng nhập, đăng xuất, hết hạn — không để lại dấu vết của doanh nghiệp trước.
 */
import { create } from 'zustand';

interface UiState {
  siderCollapsed: boolean;
  mobileMenuOpen: boolean;
  setSiderCollapsed(collapsed: boolean): void;
  setMobileMenuOpen(open: boolean): void;
  reset(): void;
}

const initial = { siderCollapsed: false, mobileMenuOpen: false };

/** Hook đọc và ghi trạng thái giao diện tạm. */
export const useUiStore = create<UiState>()((set) => ({
  ...initial,
  setSiderCollapsed: (siderCollapsed) => set({ siderCollapsed }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  reset: () => set(initial),
}));
