/**
 * Trạng thái giao diện tạm (04 §5.3): menu bên thu gọn, ngăn kéo menu trên điện thoại.
 * Dọn cùng phiên khi đăng nhập, đăng xuất, hết hạn — không để lại dấu vết của tenant trước.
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

export const useUiStore = create<UiState>()((set) => ({
  ...initial,
  setSiderCollapsed: (siderCollapsed) => set({ siderCollapsed }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  reset: () => set(initial),
}));
