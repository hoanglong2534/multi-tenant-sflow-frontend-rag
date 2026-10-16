/**
 * Danh sách quyền gom theo nhóm, mỗi nhóm một khối gập mở kèm hộp kiểm cả nhóm và bộ đếm "đã chọn/tổng". Dùng ở trang cấu
 * hình vai trò (chọn quyền), hồ sơ nhân viên và popup gán vai trò (xem quyền hiệu lực, chỉ đọc). Tên quyền hiện tên nghiệp
 * vụ; rê chuột thấy mã kỹ thuật.
 */
import { Checkbox, Collapse, Flex, Tooltip, Typography, theme } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PERMISSION_GROUPS, type PermissionCode } from '@/config/permissions';
import { matchesQuery, splitByMatch } from '@/utils/text/search';

/** Một quyền để hiển thị. */
export interface PermissionEntry {
  /** Mã quyền. */
  code: PermissionCode;
  /** Tên nghiệp vụ theo ngôn ngữ giao diện. */
  name: string;
}

/** Một nhóm quyền để hiển thị. */
export interface PermissionGroupEntry {
  /** Khoá nhóm, ví dụ `organization`. */
  key: string;
  /** Các quyền của nhóm. */
  permissions: PermissionEntry[];
}

/** Props của `PermissionGroupList`. */
interface PermissionGroupListProps {
  /** Các nhóm quyền, theo thứ tự hiển thị. */
  groups: PermissionGroupEntry[];
  /** Mã các quyền đang được chọn. */
  value: readonly PermissionCode[];
  /** Gọi khi người dùng tích hoặc bỏ tích; bỏ trống khi chỉ đọc. */
  onChange?: (codes: PermissionCode[]) => void;
  /** Vô hiệu mọi hộp kiểm (vai trò hệ thống, không có quyền sửa, xem quyền hiệu lực). */
  readOnly?: boolean;
  /** Từ khoá lọc quyền — chỉ hiện quyền khớp, tự mở nhóm có kết quả, tô nổi chỗ khớp. */
  search?: string;
  /** Câu hiện khi không có quyền nào khớp từ khoá. */
  noMatchText?: ReactNode;
}

/**
 * Nhóm quyền dựng từ danh mục cố định trong mã nguồn, tên quyền lấy từ tệp ngôn ngữ — dùng khi chỉ cần hiển thị, không cần
 * gọi máy chủ lấy danh mục.
 */
export function useLocalPermissionGroups(): PermissionGroupEntry[] {
  const { t } = useTranslation('common');
  return PERMISSION_GROUPS.map((group) => ({
    key: group.key,
    permissions: group.codes.map((code) => ({ code, name: t(`permission.${code}`) })),
  }));
}

/** Tên quyền có tô nổi đoạn khớp từ khoá. */
function HighlightedName({ name, search }: { name: string; search?: string }) {
  const { token } = theme.useToken();
  return (
    <>
      {splitByMatch(name, search).map((segment, index) =>
        segment.match ? (
          <mark key={index} style={{ background: token.colorWarningBg, padding: 0 }}>
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

/** Danh sách quyền theo nhóm, chọn được hoặc chỉ đọc. */
export function PermissionGroupList({ groups, value, onChange, readOnly = false, search, noMatchText }: PermissionGroupListProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  // Mặc định mở sẵn nhóm đã có quyền được chọn, gập các nhóm còn lại
  const [openKeys, setOpenKeys] = useState<string[]>(() =>
    groups.filter((group) => group.permissions.some((permission) => value.includes(permission.code))).map((group) => group.key),
  );
  const selected = new Set(value);
  const isSearching = Boolean(search?.trim());
  const visibleGroups = groups
    .map((group) => ({ ...group, permissions: group.permissions.filter((permission) => matchesQuery(search, permission.name)) }))
    .filter((group) => group.permissions.length > 0);

  if (visibleGroups.length === 0) {
    return <Typography.Text type="secondary">{noMatchText}</Typography.Text>;
  }

  const toggleCodes = (codes: PermissionCode[], checked: boolean) => {
    if (!onChange) return;
    const next = new Set(value);
    codes.forEach((code) => (checked ? next.add(code) : next.delete(code)));
    onChange([...next]);
  };

  const items = visibleGroups.map((group) => {
    const fullGroup = groups.find((candidate) => candidate.key === group.key) ?? group;
    const groupCodes = fullGroup.permissions.map((permission) => permission.code);
    const selectedCount = groupCodes.filter((code) => selected.has(code)).length;
    const groupName = t(`permissionGroup.${group.key}`);
    return {
      key: group.key,
      label: (
        <Flex justify="space-between" align="center" gap={token.marginSM}>
          {/* Bấm hộp kiểm nhóm không gập mở khối */}
          <span onClick={(event) => event.stopPropagation()}>
            <Checkbox
              checked={selectedCount === groupCodes.length}
              indeterminate={selectedCount > 0 && selectedCount < groupCodes.length}
              disabled={readOnly}
              onChange={(event) => toggleCodes(groupCodes, event.target.checked)}
              aria-label={t('permissionList.groupToggle', { name: groupName })}
            >
              <Typography.Text strong>{groupName}</Typography.Text>
            </Checkbox>
          </span>
          <Typography.Text type="secondary" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {selectedCount}/{groupCodes.length}
          </Typography.Text>
        </Flex>
      ),
      children: (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: token.marginXS }}>
          {group.permissions.map((permission) => (
            <Tooltip key={permission.code} title={permission.code} placement="topLeft" mouseEnterDelay={0.6}>
              <Checkbox
                checked={selected.has(permission.code)}
                disabled={readOnly}
                onChange={(event) => toggleCodes([permission.code], event.target.checked)}
              >
                <HighlightedName name={permission.name} search={search} />
              </Checkbox>
            </Tooltip>
          ))}
        </div>
      ),
    };
  });

  return (
    <Collapse
      items={items}
      // Đang tìm thì mở mọi nhóm có kết quả; hết tìm thì trả về các nhóm người dùng tự mở
      activeKey={isSearching ? visibleGroups.map((group) => group.key) : openKeys}
      onChange={(keys) => setOpenKeys(Array.isArray(keys) ? keys : [keys])}
      data-testid="permission-groups"
    />
  );
}
