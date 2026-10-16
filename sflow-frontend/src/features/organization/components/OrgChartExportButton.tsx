/**
 * Nút "Xuất sơ đồ" của trang Sơ đồ tổ chức: chọn ảnh PNG hoặc PDF khổ A4. Khi bấm, sơ đồ cây trên–xuống được vẽ ở một
 * khối ẩn ngoài màn hình, chụp lại rồi tải về; sơ đồ lớn được chia nhiều trang PDF và báo số trang.
 */
import { DownOutlined } from '@ant-design/icons';
import { Button, Dropdown, Flex, theme, Typography } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TreeDiagram, type DiagramNode } from '@/components/diagram/TreeDiagram';
import { exportElementToPdfPages, exportElementToPng } from '@/lib/export/pdf';

import type { DepartmentNode } from '../types/organization';

/** Định dạng tệp xuất. */
type ExportFormat = 'png' | 'pdf';

/**
 * Khối vẽ sơ đồ nằm SAU nội dung trang (lớp âm): trình duyệt vẫn dựng đủ để chụp, người dùng không thấy. Không đẩy ra ngoài
 * màn hình vì html2canvas chụp theo khung nhìn — khối nằm ngoài khung nhìn sẽ ra ảnh trắng.
 */
const HIDDEN_LAYER_STYLE = { position: 'fixed', left: 0, top: 0, zIndex: -1, pointerEvents: 'none' } as const;

/** Props của `OrgChartExportButton`. */
interface OrgChartExportButtonProps {
  /** Cây đơn vị cần xuất. */
  tree: DepartmentNode[];
  /** Tên doanh nghiệp in ở đầu sơ đồ. */
  title: string;
}

/** Nút thả xuống xuất sơ đồ tổ chức ra PNG hoặc PDF. */
export function OrgChartExportButton({ tree, title }: OrgChartExportButtonProps) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const diagramRef = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<ExportFormat | null>(null);
  // Câu báo cạnh nút sau lần xuất gần nhất: số trang khi PDF bị chia trang, hoặc lỗi; `null` = không có gì để báo
  const [status, setStatus] = useState<{ type: 'secondary' | 'danger'; text: string } | null>(null);

  /** Nội dung ô của một đơn vị: tên, mã và cấp, trưởng đơn vị. */
  const toDiagramNode = (department: DepartmentNode): DiagramNode => ({
    id: String(department.id),
    accent: token.colorPrimary,
    content: (
      <>
        <div style={{ fontWeight: 600 }}>{department.deptName}</div>
        <div style={{ color: token.colorTextSecondary, fontSize: token.fontSizeSM }}>
          {department.deptCode} · {department.level.levelName}
        </div>
        <div style={{ color: department.manager ? token.colorTextSecondary : token.colorWarningText, fontSize: token.fontSizeSM }}>
          {department.manager ? t('chart.manager', { name: department.manager.fullName }) : t('chart.noManager')}
        </div>
      </>
    ),
    children: department.children.map(toDiagramNode),
  });

  useEffect(() => {
    const element = diagramRef.current;
    if (!format || !element) return;
    const stamp = dayjs().format('YYYYMMDD-HHmm');
    const run = async () => {
      if (format === 'png') {
        await exportElementToPng(element, `so-do-to-chuc-${stamp}.png`);
        return;
      }
      const pageCount = await exportElementToPdfPages(element, `so-do-to-chuc-${stamp}.pdf`);
      if (pageCount > 1) setStatus({ type: 'secondary', text: t('chart.exportPages', { n: pageCount }) });
    };
    setStatus(null);
    run()
      .catch(() => setStatus({ type: 'danger', text: t('chart.exportFailed') }))
      .finally(() => setFormat(null));
  }, [format, t]);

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
            { key: 'png', label: t('chart.exportPng') },
            { key: 'pdf', label: t('chart.exportPdf') },
          ],
          onClick: ({ key }) => setFormat(key === 'pdf' ? 'pdf' : 'png'),
        }}
      >
        <Button loading={format !== null}>
          {t('chart.export')} <DownOutlined />
        </Button>
      </Dropdown>
      {format ? (
        <div style={HIDDEN_LAYER_STYLE} aria-hidden="true">
          <TreeDiagram ref={diagramRef} roots={tree.map(toDiagramNode)} title={title} />
        </div>
      ) : null}
    </Flex>
  );
}
