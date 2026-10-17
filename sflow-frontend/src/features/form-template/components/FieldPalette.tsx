/**
 * Cột "Kiểu trường" của trình dựng mẫu đơn: bảy kiểu trường kéo sang bố cục để thêm đúng vị trí thả, hoặc bấm (chuột, phím
 * Enter) để thêm vào cuối — người dùng bàn phím không cần kéo.
 */
import {
  AlignLeftOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  FontSizeOutlined,
  NumberOutlined,
  PaperClipOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useDraggable } from '@dnd-kit/core';
import { Button, Flex, theme, Typography } from 'antd';
import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';

import { FIELD_TYPES, type FieldType } from '@/types/enums';

/** Tiền tố khoá kéo thả của một kiểu trường — phân biệt với thẻ trường trên bố cục. */
export const PALETTE_PREFIX = 'palette:';

/** Hình vẽ của từng kiểu trường. */
export const FIELD_TYPE_ICONS: Record<FieldType, ComponentType> = {
  TEXT: FontSizeOutlined,
  TEXTAREA: AlignLeftOutlined,
  NUMBER: NumberOutlined,
  DATE: CalendarOutlined,
  SELECT: UnorderedListOutlined,
  CHECKBOX: CheckSquareOutlined,
  FILE: PaperClipOutlined,
};

/** Một kiểu trường kéo được. */
function PaletteItem({ type, onAdd }: { type: FieldType; onAdd: (type: FieldType) => void }) {
  const { t } = useTranslation('d_form');
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `${PALETTE_PREFIX}${type}`, data: { type } });
  const Icon = FIELD_TYPE_ICONS[type];
  return (
    <Button
      ref={setNodeRef}
      block
      icon={<Icon />}
      style={{ justifyContent: 'flex-start', cursor: 'grab', opacity: isDragging ? 0.5 : 1 }}
      aria-label={t('builder.addType', { type: t(`fieldType.${type}`) })}
      data-testid="palette-item"
      data-field-type={type}
      {...attributes}
      // Chỉ nhận kéo bằng chuột — phím Enter, Space giữ nghĩa "bấm để thêm vào cuối"
      onPointerDown={(event) => listeners?.onPointerDown?.(event)}
      onClick={() => onAdd(type)}
    >
      {t(`fieldType.${type}`)}
    </Button>
  );
}

/** Cột bảy kiểu trường. */
export function FieldPalette({ onAdd }: { onAdd: (type: FieldType) => void }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginXS}>
      <Typography.Text strong>{t('builder.paletteTitle')}</Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
        {t('builder.paletteHint')}
      </Typography.Text>
      {FIELD_TYPES.map((type) => (
        <PaletteItem key={type} type={type} onAdd={onAdd} />
      ))}
    </Flex>
  );
}
