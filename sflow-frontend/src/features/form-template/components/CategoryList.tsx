/**
 * Danh sách lĩnh vực mẫu đơn kéo thả đổi thứ tự (chuột hoặc bàn phím ở tay kéo): biểu tượng, mã, tên, mô tả, số mẫu đơn
 * (nhấp mở danh sách mẫu đơn đã lọc) và nút sửa, xoá. Thứ tự ở đây là thứ tự nhân viên thấy khi chọn loại đơn.
 */
import { DeleteOutlined, EditOutlined, HolderOutlined } from '@ant-design/icons';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Card, Flex, Space, theme, Typography } from 'antd';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { CategoryIcon } from '@/components/form-category/CategoryIcon';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import type { FormCategory } from '../types/form';

/** Bề rộng cột mã lĩnh vực. */
const CODE_WIDTH = 140;

/** Props của `CategoryList`. */
interface CategoryListProps {
  /** Lĩnh vực theo thứ tự đang hiện. */
  categories: FormCategory[];
  /** `true` khi đang lưu thứ tự — khoá kéo thả. */
  saving: boolean;
  /** Đổi thứ tự; nhận khoá các lĩnh vực theo thứ tự mới. */
  onReorder: (orderedIds: number[]) => void;
  /** Mở hộp sửa. */
  onEdit: (category: FormCategory) => void;
  /** Xoá (trang tự hỏi xác nhận). */
  onDelete: (category: FormCategory) => void;
}

/** Ô số mẫu đơn: liên kết sang danh sách mẫu đơn đã lọc theo lĩnh vực khi được xem mẫu đơn. */
function FormCountLink({ category }: { category: FormCategory }) {
  const { t } = useTranslation('d_form');
  const screenPath = useTenantScreenPath();
  const canViewForms = usePermission('FORM_VIEW');
  const text = t('categories.formCount', { n: category.formCount });
  if (!canViewForms || category.formCount === 0) return <Typography.Text type="secondary">{text}</Typography.Text>;
  return (
    <TransitionLink to={`${screenPath('SCR-40')}?categoryId=${category.id}&status=DRAFT&status=PUBLISHED&status=ARCHIVED`} aria-label={t('categories.viewForms', { n: category.formCount, name: category.categoryName })}>
      {text}
    </TransitionLink>
  );
}

/** Một dòng lĩnh vực kéo thả được. */
function SortableCategoryRow({ category, props }: { category: FormCategory; props: CategoryListProps }) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: String(category.id),
    disabled: props.saving,
  });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 1 : undefined };

  return (
    <Card ref={setNodeRef} size="small" style={style} data-testid="category-row" data-category-code={category.categoryCode}>
      <Flex gap={token.marginSM} align="center">
        <Button
          type="text"
          size="small"
          icon={<HolderOutlined />}
          aria-label={t('categories.drag', { name: category.categoryName })}
          style={{ cursor: 'grab' }}
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
        />
        <Typography.Text style={{ fontVariantNumeric: 'tabular-nums', minWidth: token.marginLG }}>{category.orderIndex}.</Typography.Text>
        <span style={{ fontSize: token.fontSizeLG, color: token.colorPrimary }}>
          <CategoryIcon icon={category.icon} />
        </span>
        <Typography.Text style={{ fontFamily: token.fontFamilyCode, width: CODE_WIDTH }}>{category.categoryCode}</Typography.Text>
        <Flex vertical style={{ flex: 1, minWidth: 0 }}>
          <Typography.Text strong>{category.categoryName}</Typography.Text>
          {category.description ? (
            <Typography.Text type="secondary" ellipsis>
              {category.description}
            </Typography.Text>
          ) : null}
        </Flex>
        <FormCountLink category={category} />
        <Space size={0}>
          <Button type="text" size="small" icon={<EditOutlined />} aria-label={t('categories.editLabel', { name: category.categoryName })} onClick={() => props.onEdit(category)} />
          {category.formCount === 0 ? (
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              aria-label={t('categories.deleteLabel', { name: category.categoryName })}
              onClick={() => props.onDelete(category)}
            />
          ) : null}
        </Space>
      </Flex>
    </Card>
  );
}

/** Danh sách lĩnh vực kéo thả đổi thứ tự. */
export function CategoryList(props: CategoryListProps) {
  const { categories, onReorder } = props;
  const { token } = theme.useToken();
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = categories.map((category) => String(category.id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    onReorder(arrayMove(categories, from, to).map((category) => category.id));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <Flex vertical gap={token.marginXS}>
          {categories.map((category) => (
            <SortableCategoryRow key={category.id} category={category} props={props} />
          ))}
        </Flex>
      </SortableContext>
    </DndContext>
  );
}
