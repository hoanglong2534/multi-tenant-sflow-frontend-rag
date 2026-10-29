/**
 * Thanh lọc dùng chung của màn danh sách: ô lọc của từng màn ở trái, nút phụ (xuất tệp…) ở phải; bộ lọc đang áp hiện thành
 * chip có nút xoá, kèm "Xoá bộ lọc". Trên điện thoại các ô lọc và nút phụ gom vào ngăn kéo trượt lên sau nút "Bộ lọc (n)";
 * ô tìm (nếu trang truyền riêng) và dòng chip vẫn ở ngoài.
 */
import { FilterOutlined } from '@ant-design/icons';
import { Badge, Button, Drawer, Flex, Tag, theme, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useViewport } from '@/hooks/useViewport';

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
  /** Ô tìm của màn — luôn nằm ngoài ngăn kéo trên điện thoại. Bỏ trống thì ô tìm (nếu có) nằm trong `children`. */
  search?: ReactNode;
  /** Nút phụ đặt bên phải, ví dụ "Xuất tệp". */
  extra?: ReactNode;
  /** Bộ lọc đang áp — rỗng thì không hiện dòng "Đang lọc". */
  chips: FilterChip[];
  /** Bấm "Xoá bộ lọc". */
  onClearAll: () => void;
}

/** Dòng chip "Đang lọc" kèm nút xoá hết; không có chip thì không vẽ gì. */
function ChipRow({ chips, onClearAll }: Pick<FilterBarProps, 'chips' | 'onClearAll'>) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  if (chips.length === 0) return null;
  return (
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
  );
}

/** Thanh lọc trên điện thoại: ô tìm + nút "Bộ lọc (n)" mở ngăn kéo chứa các ô lọc và nút phụ. */
function PhoneFilterBar({ children, search, extra, chips, onClearAll }: FilterBarProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Flex vertical gap={token.marginSM} style={{ marginBottom: token.margin }}>
      <Flex gap={token.marginSM} align="center">
        {search ? <div style={{ flex: 1, minWidth: 0 }}>{search}</div> : null}
        <Badge count={chips.length} size="small">
          <Button icon={<FilterOutlined />} onClick={() => setOpen(true)} data-testid="filter-drawer-open">
            {t('table.filters')}
          </Button>
        </Badge>
      </Flex>
      <ChipRow chips={chips} onClearAll={onClearAll} />
      <Drawer
        placement="bottom"
        height="auto"
        open={open}
        onClose={close}
        title={t('table.filters')}
        styles={{ wrapper: { maxHeight: '85dvh' } }}
        footer={
          <Flex justify="space-between" gap={token.marginSM}>
            <Button onClick={onClearAll} disabled={chips.length === 0}>
              {t('action.clearFilters')}
            </Button>
            <Button type="primary" onClick={close}>
              {t('table.showResults')}
            </Button>
          </Flex>
        }
      >
        <Flex vertical gap={token.margin} className="sflow-filter-drawer-fields">
          {children}
          {extra}
        </Flex>
      </Drawer>
    </Flex>
  );
}

/** Thanh lọc của màn danh sách: ô lọc, nút phụ và dòng chip "Đang lọc". */
export function FilterBar(props: FilterBarProps) {
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  if (isPhone) return <PhoneFilterBar {...props} />;

  const { children, search, extra, chips, onClearAll } = props;
  return (
    <Flex vertical gap={token.marginSM} style={{ marginBottom: token.margin }}>
      <Flex justify="space-between" align="flex-end" gap={token.margin} wrap>
        <Flex gap={token.marginSM} align="flex-end" wrap style={{ flex: 1, minWidth: 0 }}>
          {search}
          {children}
        </Flex>
        {extra ? <Flex gap={token.marginSM}>{extra}</Flex> : null}
      </Flex>
      <ChipRow chips={chips} onClearAll={onClearAll} />
    </Flex>
  );
}
