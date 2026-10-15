/**
 * Thanh lọc dùng chung của màn danh sách: ô lọc của từng màn ở trái, nút phụ (xuất tệp…) ở phải; bộ lọc đang áp hiện thành
 * chip có nút xoá, kèm "Xoá bộ lọc".
 */
import { Button, Flex, Tag, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Một chip "Đang lọc". */
export interface FilterChip {
  /** Khoá duy nhất của chip trong thanh lọc. */
  key: string;
  /** Chữ hiện trên chip, ví dụ tên loại thao tác đang lọc. */
  label: ReactNode;
  /** Bỏ riêng bộ lọc này. */
  onRemove: () => void;
}

/** Props của `FilterBar`. */
interface FilterBarProps {
  /** Các ô lọc của màn. */
  children: ReactNode;
  /** Nút phụ đặt bên phải, ví dụ "Xuất tệp". */
  extra?: ReactNode;
  /** Bộ lọc đang áp — rỗng thì không hiện dòng "Đang lọc". */
  chips: FilterChip[];
  /** Bấm "Xoá bộ lọc". */
  onClearAll: () => void;
}

/** Thanh lọc của màn danh sách: ô lọc, nút phụ và dòng chip "Đang lọc". */
export function FilterBar({ children, extra, chips, onClearAll }: FilterBarProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginSM} style={{ marginBottom: token.margin }}>
      <Flex justify="space-between" align="flex-end" gap={token.margin} wrap>
        <Flex gap={token.marginSM} align="flex-end" wrap style={{ flex: 1, minWidth: 0 }}>
          {children}
        </Flex>
        {extra ? <Flex gap={token.marginSM}>{extra}</Flex> : null}
      </Flex>
      {chips.length > 0 ? (
        <Flex align="center" gap={token.marginXS} wrap aria-label={t('table.filtering')}>
          <Typography.Text type="secondary">{t('table.filtering')}:</Typography.Text>
          {chips.map((chip) => (
            <Tag
              key={chip.key}
              closable
              onClose={(event) => {
                // Chặn antd tự ẩn chip — chip biến mất khi địa chỉ đổi và màn vẽ lại
                event.preventDefault();
                chip.onRemove();
              }}
            >
              {chip.label}
            </Tag>
          ))}
          <Button type="link" size="small" onClick={onClearAll}>
            {t('action.clearFilters')}
          </Button>
        </Flex>
      ) : null}
    </Flex>
  );
}
