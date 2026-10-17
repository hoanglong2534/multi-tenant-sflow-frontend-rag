/**
 * Danh sách bước của trang cấu hình quy trình: mỗi bước một thẻ (thứ tự, tên, loại, thời hạn, ai xử lý, điều kiện) nối
 * nhau bằng mũi tên xuống. Kéo tay kéo ⠿ hoặc bấm nút lên, xuống (dùng được bằng bàn phím) để đổi thứ tự; nút sửa bước,
 * cấu hình điều kiện, xoá bước. Người chỉ có quyền xem thấy đủ thông tin nhưng không có tay kéo và nút.
 * Danh sách chỉ báo thao tác lên trang — việc gọi máy chủ do trang làm.
 */
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, EditOutlined, FilterOutlined, HolderOutlined } from '@ant-design/icons';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Card, Flex, Space, Tag, theme, Tooltip, Typography } from 'antd';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import type { WorkflowStep } from '../types/workflow';
import { conditionSummary, handlerSummary, slaSummary } from '../utils/stepSummary';

/** Thao tác trên một bước mà danh sách báo lên trang. */
export interface StepListActions {
  /** Đổi thứ tự; nhận khoá các bước theo thứ tự mới. */
  onReorder: (orderedStepIds: number[]) => void;
  /** Mở trang cấu hình bước. */
  onEdit: (step: WorkflowStep) => void;
  /** Mở trang điều kiện áp dụng của bước. */
  onConditions: (step: WorkflowStep) => void;
  /** Xoá bước (trang tự hỏi xác nhận). */
  onDelete: (step: WorkflowStep) => void;
}

/** Props của `StepList`. */
interface StepListProps extends StepListActions {
  /** Các bước theo thứ tự đang hiện. */
  steps: WorkflowStep[];
  /** `true` khi người xem được sửa — hiện tay kéo và các nút. */
  canEdit: boolean;
  /** Đang lưu thứ tự — khoá thao tác kéo. */
  saving: boolean;
  /** Khoá các bước còn mục kiểm chưa đạt — viền cảnh báo. */
  flaggedStepIds: ReadonlySet<number>;
  /** `false` khi chưa mẫu đơn nào gán quy trình — nút điều kiện kèm chú giải "chưa biết chọn trường từ mẫu đơn nào". */
  hasForms: boolean;
}

/** Một thẻ bước kéo thả được. */
function SortableStepCard({ step, index, props }: { step: WorkflowStep; index: number; props: StepListProps }) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: String(step.id),
    disabled: !props.canEdit || props.saving,
  });
  const { steps, canEdit, flaggedStepIds, hasForms, onReorder, onEdit, onConditions, onDelete } = props;
  const isFlagged = flaggedStepIds.has(step.id);
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    position: 'relative',
    zIndex: isDragging ? 1 : undefined,
    borderColor: isFlagged ? token.colorWarning : undefined,
  };

  /** Dời bước sang vị trí `to` bằng nút lên, xuống. */
  const moveTo = (to: number) => {
    if (to < 0 || to >= steps.length) return;
    onReorder(arrayMove(steps, index, to).map((item) => item.id));
  };

  const conditionButton = (
    <Button type="text" size="small" icon={<FilterOutlined />} aria-label={t('editor.conditionsOf', { name: step.stepName })} onClick={() => onConditions(step)} />
  );

  return (
    <Card ref={setNodeRef} size="small" style={style} data-testid="step-card" data-step-order={step.stepOrder}>
      <Flex gap={token.marginSM} align="flex-start">
        {canEdit ? (
          <Button
            type="text"
            size="small"
            icon={<HolderOutlined />}
            aria-label={t('editor.dragStep', { name: step.stepName })}
            style={{ cursor: 'grab' }}
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
          />
        ) : null}
        <Flex vertical gap={token.marginXXS} style={{ flex: 1, minWidth: 0 }}>
          <Flex align="center" gap={token.marginXS} wrap>
            <Typography.Text strong style={{ fontVariantNumeric: 'tabular-nums' }}>
              {step.stepOrder}.
            </Typography.Text>
            <Typography.Text strong>{step.stepName}</Typography.Text>
            <Tag style={{ marginInlineEnd: 0 }}>{t(`stepType.${step.stepType}`)}</Tag>
            <Typography.Text type="secondary">{slaSummary(step.slaHours, t)}</Typography.Text>
          </Flex>
          <Typography.Text type="secondary">{t('editor.handler', { summary: handlerSummary(step, t) })}</Typography.Text>
          <Typography.Text type="secondary" data-testid="step-condition">
            {t('editor.condition', { summary: conditionSummary(step.conditions, t) })}
          </Typography.Text>
        </Flex>
        {canEdit ? (
          <Space size={0}>
            <Button
              type="text"
              size="small"
              icon={<ArrowUpOutlined />}
              aria-label={t('editor.moveUp', { name: step.stepName })}
              disabled={index === 0 || props.saving}
              onClick={() => moveTo(index - 1)}
            />
            <Button
              type="text"
              size="small"
              icon={<ArrowDownOutlined />}
              aria-label={t('editor.moveDown', { name: step.stepName })}
              disabled={index === steps.length - 1 || props.saving}
              onClick={() => moveTo(index + 1)}
            />
            <Button type="text" size="small" icon={<EditOutlined />} aria-label={t('editor.editStep', { name: step.stepName })} onClick={() => onEdit(step)} />
            {hasForms ? conditionButton : <Tooltip title={t('editor.noFormsForConditions')}>{conditionButton}</Tooltip>}
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              aria-label={t('editor.deleteStepLabel', { name: step.stepName })}
              onClick={() => onDelete(step)}
            />
          </Space>
        ) : null}
      </Flex>
    </Card>
  );
}

/** Mũi tên xuống giữa hai thẻ bước — các bước chạy nối tiếp nhau. */
function StepArrow() {
  const { token } = theme.useToken();
  return (
    <Flex justify="center" aria-hidden="true" style={{ color: token.colorTextQuaternary, lineHeight: 1 }}>
      ↓
    </Flex>
  );
}

/** Danh sách bước kéo thả đổi thứ tự. */
export function StepList(props: StepListProps) {
  const { steps, onReorder } = props;
  const { token } = theme.useToken();
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = steps.map((step) => String(step.id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    onReorder(arrayMove(steps, from, to).map((step) => step.id));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <Flex vertical gap={token.marginXXS}>
          {steps.map((step, index) => (
            <Flex key={step.id} vertical gap={token.marginXXS}>
              {index > 0 ? <StepArrow /> : null}
              <SortableStepCard step={step} index={index} props={props} />
            </Flex>
          ))}
        </Flex>
      </SortableContext>
    </DndContext>
  );
}
