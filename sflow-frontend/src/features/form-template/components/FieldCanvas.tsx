/**
 * Cột "Bố cục mẫu đơn" của trình dựng: các thẻ trường theo thứ tự nhân viên sẽ thấy, kéo thả đổi thứ tự (chuột hoặc bàn
 * phím ở tay kéo), nhận kiểu trường thả từ cột trái. Thẻ hiện nhãn, kiểu, mã, dấu bắt buộc, cảnh báo khi đang bị điều kiện
 * quy trình tham chiếu, viền đỏ khi cấu hình sai; nút sửa, nhân bản, xoá. Trống thì là vùng thả lớn có gợi ý.
 */
import { CopyOutlined, DeleteOutlined, EditOutlined, HolderOutlined, WarningOutlined } from '@ant-design/icons';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Card, Flex, Space, Tag, theme, Typography } from 'antd';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import type { FieldReference } from '../types/form';
import type { DraftField, FieldErrorMap } from '../utils/fieldDraft';

import { FIELD_TYPE_ICONS } from './FieldPalette';

/** Khoá kéo thả của vùng bố cục — thả kiểu trường vào đây (không trúng thẻ nào) thì thêm vào cuối. */
export const CANVAS_DROP_ID = 'canvas';

/** Props của `FieldCanvas`. */
interface FieldCanvasProps {
  /** Các trường đang hiện (đã lọc theo ô tìm nếu có). */
  fields: DraftField[];
  /** Trường đang chọn. */
  selectedUid: string | null;
  /** Lỗi cấu hình theo trường. */
  errors: FieldErrorMap;
  /** Điều kiện quy trình đang tham chiếu từng trường, theo khoá tạm. */
  referencesOf: (field: DraftField) => FieldReference[];
  /** `false` khi chỉ được xem hoặc đang lọc — tắt kéo thả và nút. */
  editable: boolean;
  /** Chọn một trường. */
  onSelect: (uid: string) => void;
  /** Mở hộp sửa trường. */
  onEdit: (uid: string) => void;
  /** Nhân bản trường. */
  onDuplicate: (uid: string) => void;
  /** Xoá trường (trang tự hỏi khi trường đang bị tham chiếu). */
  onDelete: (uid: string) => void;
}

/** Một thẻ trường kéo thả được. */
function SortableFieldCard({ field, props }: { field: DraftField; props: FieldCanvasProps }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: field.uid, disabled: !props.editable });
  const references = props.referencesOf(field);
  const hasError = (props.errors[field.uid]?.length ?? 0) > 0;
  const isSelected = props.selectedUid === field.uid;
  const Icon = FIELD_TYPE_ICONS[field.fieldType];
  // Thẻ lỗi: viền và nền đỏ nhạt; thẻ đang chọn: viền đậm màu chủ đạo, nền xám nhạt — để hai trạng thái không lẫn nhau
  let background: string | undefined;
  if (hasError) background = token.colorErrorBg;
  else if (isSelected) background = token.colorFillAlter;
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    position: 'relative',
    zIndex: isDragging ? 1 : undefined,
    cursor: 'pointer',
    borderColor: hasError ? token.colorError : undefined,
    background,
    boxShadow: isSelected ? `0 0 0 2px ${token.colorPrimary}` : undefined,
  };

  return (
    <Card
      ref={setNodeRef}
      size="small"
      style={style}
      onClick={() => props.onSelect(field.uid)}
      data-testid="field-card"
      data-field-key={field.fieldKey}
      data-selected={isSelected || undefined}
      data-invalid={hasError || undefined}
    >
      <Flex gap={token.marginSM} align="flex-start">
        {props.editable ? (
          <Button
            type="text"
            size="small"
            icon={<HolderOutlined />}
            aria-label={t('builder.dragField', { name: field.fieldLabel })}
            style={{ cursor: 'grab' }}
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
          />
        ) : null}
        <Flex vertical gap={token.marginXXS} style={{ flex: 1, minWidth: 0 }}>
          <Typography.Text strong>
            {field.fieldLabel || t('builder.unnamed')}
            {field.validation.isRequired ? <span style={{ color: token.colorError }}> *</span> : null}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            <Icon /> {t(`fieldType.${field.fieldType}`)} · <code>{field.fieldKey}</code>
          </Typography.Text>
          {references.length > 0 ? (
            <Tag color="warning" icon={<WarningOutlined />} style={{ alignSelf: 'flex-start' }} data-testid="field-references">
              {t('builder.referencedBy', { n: references.length })}
            </Tag>
          ) : null}
          {hasError ? (
            <Typography.Text type="danger" style={{ fontSize: token.fontSizeSM }}>
              {t('builder.cardInvalid')}
            </Typography.Text>
          ) : null}
        </Flex>
        {props.editable ? (
          <Space size={0} onClick={(event) => event.stopPropagation()}>
            <Button type="text" size="small" icon={<EditOutlined />} aria-label={t('builder.editField', { name: field.fieldLabel })} onClick={() => props.onEdit(field.uid)} />
            <Button type="text" size="small" icon={<CopyOutlined />} aria-label={t('builder.duplicateField', { name: field.fieldLabel })} onClick={() => props.onDuplicate(field.uid)} />
            <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label={t('builder.deleteField', { name: field.fieldLabel })} onClick={() => props.onDelete(field.uid)} />
          </Space>
        ) : null}
      </Flex>
    </Card>
  );
}

/** Cột bố cục: danh sách thẻ trường, cũng là vùng nhận kiểu trường kéo từ cột trái. */
export function FieldCanvas(props: FieldCanvasProps) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const { setNodeRef, isOver } = useDroppable({ id: CANVAS_DROP_ID, disabled: !props.editable });
  const ids = props.fields.map((field) => field.uid);
  const dropZoneStyle: CSSProperties = {
    border: `1px dashed ${isOver ? token.colorPrimary : token.colorBorder}`,
    borderRadius: token.borderRadiusLG,
    padding: token.paddingLG,
    textAlign: 'center',
    background: isOver ? token.colorPrimaryBg : undefined,
  };

  return (
    <Flex ref={setNodeRef} vertical gap={token.marginXS} style={{ minHeight: 240 }} data-testid="field-canvas">
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {props.fields.map((field) => (
          <SortableFieldCard key={field.uid} field={field} props={props} />
        ))}
      </SortableContext>
      {props.editable ? (
        <div style={dropZoneStyle} data-testid="field-drop-zone">
          {props.fields.length === 0 ? (
            <Flex vertical gap={token.marginXS}>
              <Typography.Text strong>{t('builder.emptyTitle')}</Typography.Text>
              <Typography.Text type="secondary">{t('builder.emptyHint')}</Typography.Text>
            </Flex>
          ) : (
            <Typography.Text type="secondary">{t('builder.dropHere')}</Typography.Text>
          )}
        </div>
      ) : null}
    </Flex>
  );
}
