/**
 * Trạng thái giao diện tạm: menu bên thu gọn, ngăn kéo menu trên điện thoại.
 * Dọn cùng phiên khi đăng nhập, đăng xuất, hết hạn — không để lại dấu vết của doanh nghiệp trước.
 */
import { create } from 'zustand';

/** Trạng thái giao diện của khung trang. */
interface UiState {
  /** Thanh bên đang thu gọn. */
  siderCollapsed: boolean;
  /** Menu dạng ngăn kéo đang mở (màn hẹp). */
  mobileMenuOpen: boolean;
  /** Thu gọn hoặc mở rộng thanh bên. */
  setSiderCollapsed(collapsed: boolean): void;
  /** Mở hoặc đóng menu dạng ngăn kéo. */
  setMobileMenuOpen(open: boolean): void;
  /** Về trạng thái ban đầu (khi kết thúc phiên). */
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
