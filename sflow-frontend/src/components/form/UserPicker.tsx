/**
 * Ô tìm người có gợi ý (02 SCR-38 mục d "Bộ lọc người thực hiện") — dùng chung cho mọi chỗ chọn một người trong tenant.
 * Gõ để tìm trên họ tên, tên đăng nhập, thư (EP-05-22); chờ 400 ms sau phím cuối như ô tìm kiếm chuẩn (02 §13.4 mục g).
 * Thiếu quyền `USER_VIEW` thì ô không có gợi ý — không báo lỗi chen ngang màn đang dùng.
 * Chỉ gọi danh bạ khi người dùng mở ô lần đầu — mở màn không tốn thêm lượt gọi.
 */
import { useQuery } from '@tanstack/react-query';
import { Select } from 'antd';
import { useEffect, useState } from 'react';

import { userDirectoryApi } from '@/lib/directory/userDirectoryApi';
import { queryKeys } from '@/lib/query/queryKeys';
import type { UserStatus } from '@/types/enums';

const SEARCH_DEBOUNCE_MS = 400;
const SUGGESTION_SIZE = 20;
const ALL_STATUSES: UserStatus[] = ['ACTIVE', 'INACTIVE', 'LOCKED'];

/** Props của `UserPicker`. */
interface UserPickerProps {
  /** `id` của ô — để nhãn `<label htmlFor>` trỏ tới. */
  id?: string;
  /** Người đang chọn; `undefined` = chưa chọn ai. */
  value?: number;
  /** Người dùng chọn hoặc xoá lựa chọn. */
  onChange: (userId: number | undefined) => void;
  /** Chữ mờ khi chưa chọn. */
  placeholder?: string;
  /** Gồm cả người đã khoá, đã ngừng — bộ lọc nhật ký cần tra cả người không còn hoạt động. */
  includeInactive?: boolean;
  /** Tên của người đang chọn khi danh sách gợi ý chưa có người đó (ví dụ mở lại từ địa chỉ). */
  selectedLabel?: string;
  /** Bề rộng tối thiểu của ô, đơn vị px. */
  width?: number;
}

/** Ô chọn một người trong tenant, gõ để tìm, gợi ý tối đa 20 người. */
export function UserPicker({ id, value, onChange, placeholder, includeInactive, selectedLabel, width }: UserPickerProps) {
  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query = { q: debouncedSearch, status: includeInactive ? ALL_STATUSES : undefined, size: SUGGESTION_SIZE };
  const users = useQuery({
    queryKey: queryKeys.directory.users(query),
    queryFn: () => userDirectoryApi.searchUsers(query),
    enabled: opened,
    meta: { errorMode: 'silent' },
  });

  const options = (users.data?.items ?? []).map((user) => ({ value: user.id, label: `${user.fullName} (${user.username})` }));
  // Người đang chọn chưa có trong gợi ý thì thêm vào đầu, để ô vẫn hiện tên thay vì hiện số
  const selectedMissing = value !== undefined && !options.some((option) => option.value === value);
  if (selectedMissing) {
    options.unshift({ value, label: selectedLabel ?? `#${value}` });
  }

  return (
    <Select<number>
      id={id}
      showSearch
      allowClear
      filterOption={false}
      placeholder={placeholder}
      value={value}
      loading={users.isFetching}
      onSearch={setSearch}
      onOpenChange={(open) => {
        if (open) setOpened(true);
      }}
      onChange={(next) => onChange(next ?? undefined)}
      options={options}
      style={{ minWidth: width }}
    />
  );
}
