/**
 * Gói dịch vụ có bật mô-đun không (FR-75). Lớp TRẢI NGHIỆM — máy chủ chặn bằng 403 MSG-31 (07 §1.11).
 * Phạm vi nền tảng không có khái niệm mô-đun theo gói → luôn trả true.
 */
import type { ModuleCode } from '@/config/modules';
import { useSessionStore } from '@/lib/store/sessionStore';

export function useModuleEnabled(module: ModuleCode): boolean {
  return useSessionStore((s) => (s.modules ? s.modules[module] : true));
}
