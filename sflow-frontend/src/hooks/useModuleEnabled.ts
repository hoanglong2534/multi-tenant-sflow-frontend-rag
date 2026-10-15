/**
 * Hook cho biết gói dịch vụ của doanh nghiệp có bật một mô-đun không. Chỉ để trải nghiệm — máy chủ vẫn chặn bằng 403.
 * Phạm vi nền tảng không có khái niệm mô-đun theo gói → luôn trả true.
 */
import type { ModuleCode } from '@/config/modules';
import { useSessionStore } from '@/lib/store/sessionStore';

/** `true` khi mô-đun đang bật (luôn `true` ở phạm vi nền tảng). */
export function useModuleEnabled(module: ModuleCode): boolean {
  return useSessionStore((s) => (s.modules ? s.modules[module] : true));
}
