/**
 * Sinh tệp PDF ở trình duyệt từ một khối giao diện: chụp khối bằng html2canvas rồi đặt ảnh vào trang
 * A4 của jsPDF. Hai thư viện chỉ NẠP LƯỜI khi người dùng bấm xuất, nên không nằm trong gói tải đầu.
 * Chụp ảnh giữ đúng phông và dấu tiếng Việt mà không phải nhúng phông TTF vào jsPDF; đổi lại chữ trong PDF là ảnh.
 * Dùng cho hoá đơn (một trang dọc) và sơ đồ tổ chức (nhiều trang ngang, chia ô khi sơ đồ lớn); kèm xuất ảnh PNG.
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

/** Khổ A4 ngang, mm — sơ đồ thường rộng hơn cao. */
const A4_LANDSCAPE_WIDTH_MM = A4_HEIGHT_MM;
const A4_LANDSCAPE_HEIGHT_MM = A4_WIDTH_MM;
/**
 * Tỷ lệ in nhỏ nhất, mm cho mỗi điểm ảnh của khối gốc. Ở 0,2 mm/điểm ảnh, chữ 14 px in ra khoảng 8 pt — còn đọc được.
 * Sơ đồ rộng hơn khổ giấy ở tỷ lệ này thì chia thành nhiều trang thay vì thu nhỏ thêm.
 */
const MIN_MM_PER_PX = 0.2;

/** Chụp `element` thành ảnh nền trắng ở độ phân giải gấp đôi màn hình. */
async function captureElement(element: HTMLElement): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import('html2canvas');
  // Khối rộng hơn cửa sổ (sơ đồ lớn) vẫn được chụp trọn: dựng bản sao với cửa sổ ảo đủ rộng, đủ cao
  return html2canvas(element, {
    scale: CAPTURE_SCALE,
    backgroundColor: '#ffffff',
    useCORS: true,
    windowWidth: Math.max(window.innerWidth, element.scrollWidth),
    windowHeight: Math.max(window.innerHeight, element.scrollHeight),
  });
}

/**
 * Chụp `element` và lưu thành ảnh PNG.
 * @param filename tên tệp tải về, có đuôi `.png`.
 */
export async function exportElementToPng(element: HTMLElement, filename: string): Promise<void> {
  const canvas = await captureElement(element);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(`Trình duyệt không tạo được ảnh PNG cho tệp ${filename}`);
  saveFile({ blob, filename });
}

/**
 * Chụp `element` và lưu thành PDF khổ A4 (mặc định ngang, cho sơ đồ; dọc cho bản in đơn). Khối vừa một trang ở tỷ lệ đọc
 * được thì đặt trọn một trang; lớn hơn thì giữ tỷ lệ đọc được và chia thành nhiều trang theo hàng, cột.
 * @param filename tên tệp tải về, có đuôi `.pdf`.
 * @param orientation hướng trang: `landscape` ngang, `portrait` dọc.
 * @returns số trang đã tạo — trang gọi dùng để báo người dùng khi sơ đồ bị chia trang.
 */
export async function exportElementToPdfPages(element: HTMLElement, filename: string, orientation: 'landscape' | 'portrait' = 'landscape'): Promise<number> {
  const [canvas, { jsPDF }] = await Promise.all([captureElement(element), import('jspdf')]);
  const isLandscape = orientation === 'landscape';
  const paperWidth = isLandscape ? A4_LANDSCAPE_WIDTH_MM : A4_LANDSCAPE_HEIGHT_MM;
  const paperHeight = isLandscape ? A4_LANDSCAPE_HEIGHT_MM : A4_LANDSCAPE_WIDTH_MM;
  const pageWidth = paperWidth - PAGE_MARGIN_MM * 2;
  const pageHeight = paperHeight - PAGE_MARGIN_MM * 2;
  // Ảnh chụp gấp đôi điểm ảnh của khối gốc — đổi về điểm ảnh gốc để tính tỷ lệ in
  const sourceWidth = canvas.width / CAPTURE_SCALE;
  const sourceHeight = canvas.height / CAPTURE_SCALE;
  const fitScale = Math.min(pageWidth / sourceWidth, pageHeight / sourceHeight);
  const mmPerPx = Math.max(fitScale, MIN_MM_PER_PX);
  // Mỗi trang chứa được bao nhiêu điểm ảnh của ảnh chụp
  const sliceWidth = Math.floor((pageWidth / mmPerPx) * CAPTURE_SCALE);
  const sliceHeight = Math.floor((pageHeight / mmPerPx) * CAPTURE_SCALE);
  const columns = Math.ceil(canvas.width / sliceWidth);
  const rows = Math.ceil(canvas.height / sliceHeight);

  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (row > 0 || column > 0) pdf.addPage('a4', orientation);
      const slice = document.createElement('canvas');
      slice.width = Math.min(sliceWidth, canvas.width - column * sliceWidth);
      slice.height = Math.min(sliceHeight, canvas.height - row * sliceHeight);
      slice.getContext('2d')?.drawImage(canvas, column * sliceWidth, row * sliceHeight, slice.width, slice.height, 0, 0, slice.width, slice.height);
      const imageWidth = (slice.width / CAPTURE_SCALE) * mmPerPx;
      const imageHeight = (slice.height / CAPTURE_SCALE) * mmPerPx;
      pdf.addImage(slice.toDataURL('image/png'), 'PNG', PAGE_MARGIN_MM, PAGE_MARGIN_MM, imageWidth, imageHeight);
    }
  }
  saveFile({ blob: pdf.output('blob'), filename });
  return rows * columns;
}
