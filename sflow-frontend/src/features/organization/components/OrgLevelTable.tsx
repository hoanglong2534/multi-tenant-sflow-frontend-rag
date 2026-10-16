/**
 * Bảng cấp tổ chức kéo thả được của trang Cấu hình cấp tổ chức: kéo biểu tượng ⠿ (hoặc dùng nút lên, xuống bằng bàn phím)
 * để đổi thứ tự; mỗi dòng có nút sửa, xoá. Người chỉ có quyền xem thấy bảng nhưng không có tay kéo và nút.
 * Bảng chỉ báo thứ tự mới lên trang qua `onReorder` — việc gọi máy chủ do trang làm.
 */
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, EditOutlined, HolderOutlined } from '@ant-design/icons';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { createContext, useContext, type CSSProperties, type HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';

import type { OrgLevel } from '../types/organization';

/** Thuộc tính kéo của dòng đang vẽ — chuyển từ dòng xuống ô tay kéo qua context. */
type DragHandleProps = Pick<ReturnType<typeof useSortable>, 'attributes' | 'listeners' | 'setActivatorNodeRef'>;

const DragHandleContext = createContext<DragHandleProps | null>(null);

/** Props antd truyền cho một dòng của thân bảng; `data-row-key` là khoá dòng. */
interface SortableRowProps extends HTMLAttributes<HTMLTableRowElement> {
  /** Khoá dòng do antd gắn (khoá cấp, dạng chuỗi). */
  'data-row-key': string;
}

/** Một dòng bảng kéo thả được. */
function SortableRow(props: SortableRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props['data-row-key'],
  });
  const style: CSSProperties = {
    ...props.style,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(isDragging ? { position: 'relative', zIndex: 1 } : {}),
  };
  return (
    <DragHandleContext.Provider value={{ attributes, listeners, setActivatorNodeRef }}>
      <tr {...props} ref={setNodeRef} style={style} />
    </DragHandleContext.Provider>
  );
}

/** Tay kéo ⠿ ở đầu dòng. */
function DragHandle({ label }: { label: string }) {
  const handle = useContext(DragHandleContext);
  return (
    <Button
      type="text"
      size="small"
      icon={<HolderOutlined />}
      aria-label={label}
      style={{ cursor: 'grab' }}
      ref={handle?.setActivatorNodeRef}
      {...handle?.attributes}
      {...handle?.listeners}
    />
  );
}

/** Props của `OrgLevelTable`. */
interface OrgLevelTableProps {
  /** Các cấp theo thứ tự đang hiện. */
  levels: OrgLevel[];
  /** `true` khi người xem được sửa — hiện tay kéo, nút lên xuống, sửa, xoá. */
  canEdit: boolean;
  /** Đang lưu thứ tự — khoá thao tác kéo. */
  saving: boolean;
  /** Người dùng đổi thứ tự; nhận khoá các cấp theo thứ tự mới. */
  onReorder: (orderedIds: number[]) => void;
  /** Bấm sửa một cấp. */
  onEdit: (level: OrgLevel) => void;
  /** Bấm xoá một cấp (chỉ cấp chưa có đơn vị). */
  onDelete: (level: OrgLevel) => void;
}

/** Bảng cấp tổ chức có kéo thả đổi thứ tự. */
export function OrgLevelTable({ levels, canEdit, saving, onReorder, onEdit, onDelete }: OrgLevelTableProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = levels.map((level) => String(level.id));

  /** Dời cấp ở vị trí `from` tới vị trí `to` rồi báo thứ tự mới. */
  const move = (from: number, to: number) => {
    if (to < 0 || to >= levels.length || from === to) return;
    onReorder(arrayMove(levels, from, to).map((level) => level.id));
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  const columns: ColumnsType<OrgLevel> = [
    ...(canEdit
      ? [
          {
            key: 'drag',
            width: 48,
            render: (_value: unknown, level: OrgLevel) => <DragHandle label={t('levels.drag', { name: level.levelName })} />,
          },
        ]
      : []),
    { key: 'order', title: t('levels.order'), dataIndex: 'levelOrder', width: 96, align: 'center' },
    { key: 'name', title: t('levels.name'), dataIndex: 'levelName', render: (value: string) => <Typography.Text strong>{value}</Typography.Text> },
    {
      key: 'description',
      title: t('levels.descriptionField'),
      dataIndex: 'description',
      render: (value: string | null) => <Typography.Text type="secondary">{value ?? ''}</Typography.Text>,
    },
    { key: 'departmentCount', title: t('levels.departmentCount'), dataIndex: 'departmentCount', width: 96, align: 'right' },
  ];

  if (canEdit) {
    columns.push({
      key: 'actions',
      title: t('levels.actions'),
      width: 200,
      render: (_value, level, index) => {
        const isUsed = level.departmentCount > 0;
        const deleteButton = (
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            aria-label={`${t('common:action.delete')} ${level.levelName}`}
            disabled={isUsed}
            onClick={() => onDelete(level)}
          />
        );
        return (
          <Space size={0}>
            <Button
              type="text"
              size="small"
              icon={<ArrowUpOutlined />}
              aria-label={t('levels.moveUp', { name: level.levelName })}
              disabled={saving || index === 0}
              onClick={() => move(index, index - 1)}
            />
            <Button
              type="text"
              size="small"
              icon={<ArrowDownOutlined />}
              aria-label={t('levels.moveDown', { name: level.levelName })}
              disabled={saving || index === levels.length - 1}
              onClick={() => move(index, index + 1)}
            />
            <Button
              type="text"
              size="small"
              icon={<EditOutlined />}
              aria-label={`${t('common:action.edit')} ${level.levelName}`}
              onClick={() => onEdit(level)}
            />
            {isUsed ? (
              <DisabledReason reason={<MessageText code="MSG-74" params={{ tenCap: level.levelName, n: level.departmentCount }} />}>{deleteButton}</DisabledReason>
            ) : (
              deleteButton
            )}
          </Space>
        );
      },
    });
  }

  const table = (
    <Table<OrgLevel>
      rowKey={(level) => String(level.id)}
      size="middle"
      columns={columns}
      dataSource={levels}
      pagination={false}
      components={canEdit ? { body: { row: SortableRow } } : undefined}
    />
  );

  if (!canEdit) return table;
  return (
    <DndContext sensors={saving ? [] : sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {table}
      </SortableContext>
    </DndContext>
  );
}
