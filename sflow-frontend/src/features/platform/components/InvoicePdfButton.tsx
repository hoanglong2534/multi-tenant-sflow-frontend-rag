/**
 * Nút *Tải hoá đơn dạng PDF* (trang thanh toán, kết quả thanh toán, hoá đơn của doanh nghiệp). Bấm thì dựng mẫu in ngoài
 * vùng nhìn thấy, chụp thành PDF ở trình duyệt, rồi gỡ mẫu in đi. Lỗi khi sinh tệp hiện một dòng chữ cạnh nút.
 */
import { FilePdfOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { exportElementToPdf } from '@/lib/export/pdf';

import { InvoicePrintView, PRINT_WIDTH_PX, type InvoicePrintData } from './InvoicePrintView';

/** Vị trí đặt mẫu in: ngoài màn hình, vẫn được trình duyệt dựng để chụp. */
const OFFSCREEN_LEFT_PX = -10_000;

/** Props của `InvoicePdfButton`. */
interface InvoicePdfButtonProps {
  /** Hoá đơn cần xuất; `undefined` khi chưa tải xong thì nút khoá. */
  data: InvoicePrintData | undefined;
  /** Kiểu nút; mặc định nút thường. */
  type?: 'default' | 'link';
  /** Cỡ nút. */
  size?: 'small' | 'middle';
}

/** Nút tải hoá đơn PDF. */
export function InvoicePdfButton({ data, type = 'default', size = 'middle' }: InvoicePdfButtonProps) {
  const { t } = useTranslation('a_platform');
  const [printing, setPrinting] = useState(false);
  const [failed, setFailed] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // Mẫu in chỉ có trong DOM sau lần dựng kế tiếp — chụp trong effect, khi phần tử đã gắn
  useEffect(() => {
    const element = printRef.current;
    if (!printing || !element || !data) return;
    exportElementToPdf(element, `${data.invoiceNo}.pdf`)
      .catch(() => setFailed(true))
      .finally(() => setPrinting(false));
  }, [printing, data]);

  const start = () => {
    setFailed(false);
    setPrinting(true);
  };

  return (
    <Flex align="center" gap={8} wrap>
      <Button type={type} size={size} icon={<FilePdfOutlined />} loading={printing} disabled={!data} onClick={start}>
        {t('invoicePrint.download')}
      </Button>
      {failed ? <Typography.Text type="danger">{t('invoicePrint.failed')}</Typography.Text> : null}
      {printing && data
        ? createPortal(
            <div ref={printRef} aria-hidden style={{ position: 'fixed', top: 0, left: OFFSCREEN_LEFT_PX, width: PRINT_WIDTH_PX }}>
              <InvoicePrintView data={data} />
            </div>,
            document.body,
          )
        : null}
    </Flex>
  );
}
