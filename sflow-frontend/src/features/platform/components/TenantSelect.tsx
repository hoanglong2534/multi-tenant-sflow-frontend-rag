/**
 * Ô tìm doanh nghiệp có gợi ý (bộ lọc danh sách hoá đơn, popup lập hoá đơn, sao lưu, nhật ký nền tảng): gõ mã hoặc tên,
 * máy chủ trả tối đa 20 gợi ý. Là ô điều khiển của antd Form — giá trị là khoá doanh nghiệp.
 */
import { Select } from 'antd';
import { useEffect, useMemo, useState } from 'react';

import type { TenantStatus } from '@/types/enums';

import { useTenants } from '../api/platformQueries';
import type { TenantListItem } from '../types/tenant';

/** Số gợi ý tối đa một lần tìm. */
const SUGGESTION_LIMIT = 20;
/** Chờ người dùng ngừng gõ chừng này mới gọi máy chủ. */
const SEARCH_DEBOUNCE_MS = 300;
/** Bề rộng tối thiểu của ô khi đứng trong thanh lọc. */
const MIN_WIDTH_PX = 240;

/** Props của `TenantSelect` — `value`, `onChange`, `id` do Form.Item truyền vào. */
interface TenantSelectProps {
  /** `id` do Form.Item gán. */
  id?: string;
  /** Khoá tenant đang chọn. */
  value?: number;
  /** Đổi tenant; `undefined` khi xoá chọn. */
  onChange?: (value: number | undefined, tenant: TenantListItem | undefined) => void;
  /** Chữ gợi ý khi chưa chọn. */
  placeholder?: string;
  /** Nhãn cho trình đọc màn hình khi ô không có nhãn hiển thị. */
  ariaLabel?: string;
  /** Khoá ô. */
  disabled?: boolean;
  /** Cho xoá chọn bằng nút ×. */
  allowClear?: boolean;
  /** Chỉ gợi ý doanh nghiệp ở các trạng thái này; bỏ trống = mọi trạng thái (trang sao lưu chỉ nhận doanh nghiệp đã khởi tạo xong). */
  statuses?: TenantStatus[];
}

/** Ô chọn một doanh nghiệp, tìm theo mã hoặc tên. */
export function TenantSelect(props: TenantSelectProps) {
  const { id, value, onChange, placeholder, ariaLabel, disabled, allowClear, statuses } = props;
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const tenants = useTenants({ q: query || undefined, status: statuses, page: 0, size: SUGGESTION_LIMIT, sort: ['tenantCode,asc'] });
  const items = useMemo(() => tenants.data?.items ?? [], [tenants.data]);
  const options = items.map((tenant) => ({ value: tenant.id, label: `${tenant.tenantName} (${tenant.tenantCode})` }));

  return (
    <Select<number>
      id={id}
      showSearch
      filterOption={false}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      allowClear={allowClear}
      loading={tenants.isFetching}
      options={options}
      onSearch={setTyped}
      onChange={(next) => onChange?.(next, items.find((tenant) => tenant.id === next))}
      style={{ minWidth: MIN_WIDTH_PX }}
    />
  );
}
