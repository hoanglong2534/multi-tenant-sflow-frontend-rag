/**
 * Nút "Xuất sơ đồ" dùng chung: chọn ảnh PNG hoặc PDF khổ A4. Khi bấm, sơ đồ được vẽ ở một khối ẩn sau nội dung trang, chụp
 * lại rồi tải về; sơ đồ lớn được chia nhiều trang PDF và báo số trang. Trang chỉ cần đưa hàm vẽ sơ đồ và tên tệp.
 */
import { DownOutlined } from '@ant-design/icons';
import { Button, Dropdown, Flex, theme, Typography } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { exportElementToPdfPages, exportElementToPng } from '@/lib/export/pdf';

/** Định dạng tệp xuất. */
type ExportFormat = 'png' | 'pdf';

/**
 * Khối vẽ sơ đồ nằm SAU nội dung trang (lớp âm): trình duyệt vẫn dựng đủ để chụp, người dùng không thấy. Không đẩy ra ngoài
 * màn hình vì html2canvas chụp theo khung nhìn — khối nằm ngoài khung nhìn sẽ ra ảnh trắng.
 */
const HIDDEN_LAYER_STYLE = { position: 'fixed', left: 0, top: 0, zIndex: -1, pointerEvents: 'none' } as const;

/** Props của `DiagramExportButton`. */
interface DiagramExportButtonProps {
  /** Vẽ bản sơ đồ để chụp; gắn `ref` vào khối ngoài cùng của sơ đồ. */
  renderDiagram: (ref: Ref<HTMLDivElement>) => ReactNode;
  /** Phần đầu tên tệp, ví dụ `so-do-to-chuc` — mốc ngày giờ được thêm vào sau. */
  fileBaseName: string;
}

/** Nút thả xuống xuất sơ đồ ra PNG hoặc PDF. */
export function DiagramExportButton({ renderDiagram, fileBaseName }: DiagramExportButtonProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const diagramRef = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<ExportFormat | null>(null);
  // Câu báo cạnh nút sau lần xuất gần nhất: số trang khi PDF bị chia trang, hoặc lỗi; `null` = không có gì để báo
  const [status, setStatus] = useState<{ type: 'secondary' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    const element = diagramRef.current;
    if (!format || !element) return;
    const stamp = dayjs().format('YYYYMMDD-HHmm');
    const run = async () => {
      if (format === 'png') {
        await exportElementToPng(element, `${fileBaseName}-${stamp}.png`);
        return;
      }
      const pageCount = await exportElementToPdfPages(element, `${fileBaseName}-${stamp}.pdf`);
      if (pageCount > 1) setStatus({ type: 'secondary', text: t('diagramExport.pages', { n: pageCount }) });
    };
    setStatus(null);
    run()
      .catch(() => setStatus({ type: 'danger', text: t('diagramExport.failed') }))
      .finally(() => setFormat(null));
  }, [format, fileBaseName, t]);

  return (
    <Flex align="center" gap={token.marginXS}>
      {status ? (
        <Typography.Text type={status.type} role="status">
          {status.text}
        </Typography.Text>
      ) : null}
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            { key: 'png', label: t('diagramExport.png') },
            { key: 'pdf', label: t('diagramExport.pdf') },
          ],
          onClick: ({ key }) => setFormat(key === 'pdf' ? 'pdf' : 'png'),
        }}
      >
        <Button loading={format !== null}>
          {t('diagramExport.button')} <DownOutlined />
        </Button>
      </Dropdown>
      {format ? (
        <div style={HIDDEN_LAYER_STYLE} aria-hidden="true">
          {renderDiagram(diagramRef)}
        </div>
      ) : null}
    </Flex>
  );
}
