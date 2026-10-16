/**
 * Nút "Cột" mở danh sách các cột ẩn bật được của một bảng (ví dụ thư điện tử, ngày tạo). Trang giữ danh sách cột đang bật
 * và tự lọc cột theo đó; nút này chỉ cho người dùng tích chọn.
 */
import { SettingOutlined } from '@ant-design/icons';
import { Button, Checkbox, Dropdown, Flex, theme } from 'antd';
import { useTranslation } from 'react-i18next';

/** Một cột ẩn bật được. */
export interface OptionalColumn {
  /** Khoá cột — trùng `key` của cột trong bảng. */
  key: string;
  /** Tên cột hiện trong danh sách. */
  label: string;
}

/** Props của `ColumnToggle`. */
interface ColumnToggleProps {
  /** Các cột ẩn bật được. */
  columns: OptionalColumn[];
  /** Khoá các cột đang bật. */
  visible: string[];
  /** Gọi khi người dùng bật hoặc tắt một cột. */
  onChange: (visible: string[]) => void;
}

/** Nút chọn cột ẩn hiện của bảng. */
export function ColumnToggle({ columns, visible, onChange }: ColumnToggleProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const toggle = (key: string, checked: boolean) => {
    onChange(checked ? [...visible, key] : visible.filter((candidate) => candidate !== key));
  };
  const panel = (
    <Flex
      vertical
      gap={token.marginXS}
      style={{ background: token.colorBgElevated, padding: token.paddingSM, borderRadius: token.borderRadiusLG, boxShadow: token.boxShadowSecondary }}
    >
      {columns.map((column) => (
        <Checkbox key={column.key} checked={visible.includes(column.key)} onChange={(event) => toggle(column.key, event.target.checked)}>
          {column.label}
        </Checkbox>
      ))}
    </Flex>
  );
  return (
    <Dropdown trigger={['click']} popupRender={() => panel}>
      <Button icon={<SettingOutlined />}>{t('table.columns')}</Button>
    </Dropdown>
  );
}
