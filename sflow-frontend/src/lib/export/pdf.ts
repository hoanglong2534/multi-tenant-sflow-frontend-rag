/**
 * Sinh tệp PDF ở trình duyệt từ một khối giao diện: chụp khối bằng html2canvas rồi đặt ảnh vào trang
 * A4 của jsPDF. Hai thư viện chỉ NẠP LƯỜI khi người dùng bấm xuất, nên không nằm trong gói tải đầu.
 * Chụp ảnh giữ đúng phông và dấu tiếng Việt mà không phải nhúng phông TTF vào jsPDF; đổi lại chữ trong PDF là ảnh.
 * Dùng cho hoá đơn (trang thanh toán, kết quả thanh toán, hoá đơn của doanh nghiệp); sau này sơ đồ tổ chức, sơ đồ quy trình.
 */
import { saveFile } from '@/lib/api/download';

/** Khổ A4 dọc, mm. */
const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
/** Lề trang, mm. */
const PAGE_MARGIN_MM = 12;
/** Chụp gấp đôi độ phân giải màn hình cho chữ trong PDF đủ nét khi in. */
const CAPTURE_SCALE = 2;

/**
 * Chụp `element` và lưu thành tệp PDF một trang A4 dọc; khối cao hơn trang thì thu nhỏ cho vừa.
 * @param filename tên tệp tải về, có đuôi `.pdf`.
 */
export async function exportElementToPdf(element: HTMLElement, filename: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const canvas = await html2canvas(element, { scale: CAPTURE_SCALE, backgroundColor: '#ffffff', useCORS: true });

  const maxWidth = A4_WIDTH_MM - PAGE_MARGIN_MM * 2;
  const maxHeight = A4_HEIGHT_MM - PAGE_MARGIN_MM * 2;
  const ratio = Math.min(maxWidth / canvas.width, maxHeight / canvas.height);
  const imageWidth = canvas.width * ratio;
  const imageHeight = canvas.height * ratio;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', PAGE_MARGIN_MM, PAGE_MARGIN_MM, imageWidth, imageHeight);
  saveFile({ blob: pdf.output('blob'), filename });
}
