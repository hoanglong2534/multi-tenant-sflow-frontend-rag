/**
 * Nút "Xuất sơ đồ" của trang Sơ đồ tổ chức: dựng sơ đồ cây trên–xuống từ cây đơn vị rồi giao cho nút xuất dùng chung (ảnh
 * PNG hoặc PDF khổ A4, sơ đồ lớn tự chia trang).
 */
import { theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { DiagramExportButton } from '@/components/diagram/DiagramExportButton';
import { TreeDiagram, type DiagramNode } from '@/components/diagram/TreeDiagram';

import type { DepartmentNode } from '../types/organization';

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

  return (
    <DiagramExportButton
      fileBaseName="so-do-to-chuc"
      renderDiagram={(ref) => <TreeDiagram ref={ref} roots={tree.map(toDiagramNode)} title={title} />}
    />
  );
}
