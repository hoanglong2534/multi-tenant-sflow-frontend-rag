/**
 * Tệp CSV cho các điểm cuối "xuất danh sách" ở mock (nhật ký, hoá đơn, nhân viên…). Máy chủ thật trả xlsx bằng Apache POI;
 * mock trả CSV dựng bằng hàm dùng chung của giao diện.
 */
export { toCsvFile } from '@/lib/export/csv';
