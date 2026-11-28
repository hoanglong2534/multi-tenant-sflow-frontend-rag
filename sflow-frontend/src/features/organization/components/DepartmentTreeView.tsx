/**
 * Chế độ "Cây" của trang Sơ đồ tổ chức: cây đơn vị thụt lề, mỗi nút hiện tên, mã, cấp, số người, trưởng và phó — đơn vị
 * chưa gán trưởng có cảnh báo. Người có quyền sửa kéo một đơn vị thả lên đơn vị khác để chuyển cả nhánh. Tìm kiếm tô nổi
 * nút khớp (trang tự mở rộng tới nút đó). Cây chỉ báo thao tác lên trang qua các hàm `on…`.
 */
import { ApartmentOutlined, DeleteOutlined, EditOutlined, UserOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Flex, Space, Tag, theme, Tree, Typography } from 'antd';
import type { DataNode, TreeProps } from 'antd/es/tree';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { matchesQuery } from '@/utils/text/search';

import type { DepartmentNode } from '../types/organization';

import { findById } from './departmentTree';

/** Một nút của antd Tree mang theo dữ liệu đơn vị. */
interface DepartmentDataNode extends DataNode {
  /** Dữ liệu đơn vị của nút. */
  department: DepartmentNode;
  /** Các nút con. */
  children: DepartmentDataNode[];
}

/** Props của `DepartmentTreeView`. */
interface DepartmentTreeViewProps {
  /** Cây đơn vị. */
  tree: DepartmentNode[];
  /** Từ khoá tìm đang gõ — nút khớp được tô nổi. */
  search: string;
  /** Khoá các nút đang mở. */
  expandedKeys: string[];
  /** Người dùng mở hoặc thu một nút. */
  onExpandedKeysChange: (keys: string[]) => void;
  /** `true` khi được thêm, sửa, xoá, kéo thả. */
  canEdit: boolean;
  /** `true` khi được xem danh sách nhân viên — số người thành liên kết. */
  canViewUsers: boolean;
  /** Bấm sửa một đơn vị. */
  onEdit: (department: DepartmentNode) => void;
  /** Bấm xoá một đơn vị. */
  onDelete: (department: DepartmentNode) => void;
  /** Kéo `department` thả vào làm con của `newParent`. */
  onMove: (department: DepartmentNode, newParent: DepartmentNode) => void;
}

/** Đổi cây đơn vị sang dạng nút của antd Tree. */
function toDataNodes(tree: DepartmentNode[]): DepartmentDataNode[] {
  return tree.map((department) => ({
    key: String(department.id),
    department,
    children: toDataNodes(department.children),
  }));
}

/** Dòng trưởng, phó của một đơn vị, hoặc cảnh báo khi chưa gán trưởng. */
function ManagerLine({ department }: { department: DepartmentNode }) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  if (!department.manager) {
    return (
      <Typography.Text type="warning" style={{ fontSize: token.fontSizeSM }}>
        <WarningOutlined /> {t('chart.noManager')}
      </Typography.Text>
    );
  }
  const parts = [t('chart.manager', { name: department.manager.fullName })];
  if (department.deputyManager) parts.push(t('chart.deputy', { name: department.deputyManager.fullName }));
  return (
    <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
      <UserOutlined /> {parts.join(' · ')}
    </Typography.Text>
  );
}

/** Cây đơn vị có kéo thả và tô nổi kết quả tìm. */
export function DepartmentTreeView(props: DepartmentTreeViewProps) {
  const { tree, search, expandedKeys, onExpandedKeysChange, canEdit, canViewUsers, onEdit, onDelete, onMove } = props;
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const hasSearch = search.trim() !== '';
  const screenPath = useTenantScreenPath();

  const renderTitle = (node: DepartmentDataNode) => {
    const department = node.department;
    const isMatch = hasSearch && matchesQuery(search, department.deptCode, department.deptName);
    const people = t('chart.people', { n: department.memberCount });
    return (
      <Flex
        vertical
        gap={2}
        data-testid={`dept-node-${department.deptCode}`}
        data-dept-id={department.id}
        style={{
          padding: `${token.paddingXXS}px ${token.paddingXS}px`,
          borderRadius: token.borderRadiusSM,
          background: isMatch ? token.colorWarningBg : undefined,
        }}
      >
        <Flex align="center" gap={token.marginSM} wrap>
          <ApartmentOutlined style={{ color: token.colorPrimary }} />
          <Typography.Text strong={isMatch || department.parent === null}>{department.deptName}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontFamily: token.fontFamilyCode, fontSize: token.fontSizeSM }}>
            {department.deptCode}
          </Typography.Text>
          <Tag style={{ marginInlineEnd: 0 }}>{department.level.levelName}</Tag>
          {canViewUsers ? (
            <TransitionLink
              to={`${screenPath('SCR-35')}?departmentId=${department.id}`}
              aria-label={t('chart.viewMembers', { n: department.memberCount, name: department.deptName })}
              onClick={(event) => event.stopPropagation()}
            >
              {people}
            </TransitionLink>
          ) : (
            <Typography.Text type="secondary">{people}</Typography.Text>
          )}
          {canEdit ? (
            <Space size={0} onClick={(event) => event.stopPropagation()}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label={`${t('common:action.edit')} ${department.deptName}`}
                onClick={() => onEdit(department)}
              />
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label={`${t('common:action.delete')} ${department.deptName}`}
                onClick={() => onDelete(department)}
              />
            </Space>
          ) : null}
        </Flex>
        <ManagerLine department={department} />
      </Flex>
    );
  };

  /**
   * Thả lên đơn vị nào thì làm con đơn vị đó. Đơn vị đích lấy theo phần tử nằm dưới con trỏ lúc thả, không theo cách antd
   * tự suy "thả vào khe, lùi lên một bậc" từ khoảng kéo ngang — cây sắp theo tên nên thứ tự anh em không có nghĩa, một quy
   * tắc duy nhất dễ đoán hơn. antd đã tự chặn thả một đơn vị vào chính nhánh con của nó.
   */
  const handleDrop: TreeProps<DepartmentDataNode>['onDrop'] = (info) => {
    const targetElement = (info.event.target as HTMLElement).closest('[data-dept-id]');
    const targetId = Number(targetElement?.getAttribute('data-dept-id'));
    const target = findById(tree, targetId) ?? info.node.department;
    if (target.id === info.dragNode.department.id) return;
    onMove(info.dragNode.department, target);
  };

  return (
    <Tree<DepartmentDataNode>
      blockNode
      showLine
      treeData={toDataNodes(tree)}
      titleRender={renderTitle}
      expandedKeys={expandedKeys}
      onExpand={(keys) => onExpandedKeysChange(keys.map(String))}
      draggable={canEdit ? { icon: false } : false}
      onDrop={handleDrop}
      selectable={false}
    />
  );
}
