/**
 * Phần dùng chung của hai trang nhật ký (nhật ký doanh nghiệp, nhật ký nền tảng): cột thời điểm, cột địa chỉ truy cập,
 * công tắc hiện địa chỉ truy cập và khối chi tiết khi mở rộng một dòng.
 */
import { Flex, Switch, theme, Typography, type TableProps } from 'antd';
import type { ColumnType } from 'antd/es/table';

import { formatDateTime } from '@/utils/format/dateTime';

/** Đủ rộng cho `dd/MM/yyyy HH:mm:ss` với chữ số đều nhau. */
const TIME_COLUMN_WIDTH = 190;

/** Phần chung của một dòng nhật ký mà các cột dùng chung cần. */
interface AuditRowBase {
  /** Thời điểm ghi, chuỗi ISO 8601. */
  createdAt: string;
  /** Địa chỉ truy cập; `null` khi không ghi. */
  ipAddress: string | null;
  /** Nội dung chi tiết của thao tác; `null` khi không có. */
  detail: string | null;
}

/** Cột thời điểm, hiện tới giây. */
export function auditTimeColumn<T extends AuditRowBase>(title: string): ColumnType<T> {
  return {
    key: 'time',
    title,
    dataIndex: 'createdAt',
    width: TIME_COLUMN_WIDTH,
    render: (value: string) => (
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(value, { seconds: true })}</span>
    ),
  };
}

/** Cột địa chỉ truy cập — chỉ thêm vào bảng khi người xem bật công tắc. */
export function auditIpColumn<T extends AuditRowBase>(title: string): ColumnType<T> {
  return { key: 'ip', title, dataIndex: 'ipAddress', render: (value: string | null) => value ?? '—' };
}

/**
 * Cấu hình mở rộng dòng của bảng nhật ký: dòng có chi tiết thì bấm mở ra xem.
 * @param label nhãn đặt trên nội dung chi tiết.
 */
export function useAuditDetailExpandable<T extends AuditRowBase>(label: string): TableProps<T>['expandable'] {
  const { token } = theme.useToken();
  return {
    rowExpandable: (row) => Boolean(row.detail),
    expandedRowRender: (row) => (
      <Flex vertical gap={token.marginXXS} style={{ paddingInlineStart: token.paddingLG }}>
        <Typography.Text type="secondary">{label}</Typography.Text>
        <Typography.Text>{row.detail}</Typography.Text>
      </Flex>
    ),
  };
}

/** Props của `IpToggle`. */
interface IpToggleProps {
  /** Đang hiện cột địa chỉ truy cập. */
  checked: boolean;
  /** Bật / tắt cột. */
  onChange: (checked: boolean) => void;
  /** Chữ cạnh công tắc, cũng là nhãn cho trình đọc màn hình. */
  label: string;
}

/** Công tắc bật / tắt cột địa chỉ truy cập trên thanh lọc. */
export function IpToggle({ checked, onChange, label }: IpToggleProps) {
  const { token } = theme.useToken();
  return (
    <Flex align="center" gap={token.marginXS} style={{ height: token.controlHeight }}>
      <Switch size="small" checked={checked} onChange={onChange} aria-label={label} />
      <Typography.Text>{label}</Typography.Text>
    </Flex>
  );
}
