/**
 * Địa chỉ Grafana (giám sát nhật ký của cụm) cho mục cuối thanh bên quản trị nền tảng. Traefik đưa `/admin/grafana`
 * tới Grafana trên cùng tên miền với ứng dụng; khi phát triển, máy chủ dev chuyển tiếp đường này như `/api`.
 * Chạy dữ liệu giả thì không có Grafana nào — trả `null` để giao diện ẩn mục, giao diện không tự đọc chế độ chạy.
 */
import { env } from '@/config/env';

/** Đường dẫn mở Grafana ở thẻ mới; `null` khi chạy dữ liệu giả. */
export const GRAFANA_URL: string | null = env.apiMode === 'http' ? '/admin/grafana/' : null;
