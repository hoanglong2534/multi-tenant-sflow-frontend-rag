/**
 * Tệp mẫu của dữ liệu mock: nội dung trả về khi tải một tệp của dữ liệu mẫu (không có tệp thật) hoặc tệp không còn trong
 * kho trình duyệt. Chỉ chạy ở chế độ mock.
 */
/** Một tệp PDF tối giản một trang ghi tên tệp — nội dung của tệp mẫu và tệp không còn trong kho. */
export function placeholderPdf(fileName: string): Blob {
  const text = `Tep mau cua du lieu mock: ${fileName.replace(/[^\x20-\x7E]/g, '?')}`;
  const stream = `BT /F1 12 Tf 40 780 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${stream.length} >> stream`,
    stream,
    'endstream endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'trailer << /Root 1 0 R >>',
    '%%EOF',
  ].join('\n');
  return new Blob([pdf], { type: 'application/pdf' });
}
