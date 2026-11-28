/**
 * Bảng màu của biểu đồ có nhiều chuỗi hoặc nhiều phần (cột nhóm, biểu đồ tròn). Bốn màu theo thứ tự cố định, đã kiểm phân
 * biệt được với người mù màu trên nền sáng; không dùng màu trạng thái (đỏ, vàng cảnh báo, xanh thành công) để khỏi đọc nhầm
 * thành "lỗi", "đạt". Hai màu nhạt (xanh ngọc, vàng) tương phản thấp với nền nên biểu đồ luôn kèm bảng số hoặc nhãn chữ.
 * Quá bốn phần thì gom phần còn lại vào "Khác" màu xám — không sinh thêm màu.
 */

/** Bốn màu chuỗi theo thứ tự: xanh dương · cam · xanh ngọc · vàng. Chuỗi thứ n luôn lấy màu thứ n. */
export const CHART_SERIES_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100'] as const;

/** Màu của phần gom "Khác". */
export const CHART_OTHER_COLOR = '#a3a3a3';

/** Số phần tối đa có màu riêng; phần thứ năm trở đi gom vào "Khác". */
export const CHART_MAX_SERIES = CHART_SERIES_COLORS.length;

/** Màu của chuỗi thứ `index` (đếm từ 0); vượt quá bốn chuỗi thì dùng màu "Khác". */
export function seriesColor(index: number): string {
  return CHART_SERIES_COLORS[index] ?? CHART_OTHER_COLOR;
}
